#!/usr/bin/env python3
"""Read-only security policy checks for GitHub Actions and committed secrets."""
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
WORKFLOWS = ROOT / ".github" / "workflows"
errors = []
warnings = []

def fail(message):
    errors.append(message)

workflow_files = sorted([*WORKFLOWS.glob("*.yml"), *WORKFLOWS.glob("*.yaml")])
if not workflow_files:
    fail("No GitHub Actions workflow files were found.")

for path in workflow_files:
    text = path.read_text(encoding="utf-8")
    label = path.relative_to(ROOT).as_posix()
    if not re.search(r"(?m)^permissions:\s*$", text):
        fail(f"{label}: explicit workflow permissions block is missing.")
    if re.search(r"(?m)^\s*permissions:\s*write-all\s*$", text):
        fail(f"{label}: permissions: write-all is not allowed.")
    if re.search(r"(?m)^\s*pull_request_target\s*:", text):
        fail(f"{label}: pull_request_target is not allowed for this repository CI.")
    for match in re.finditer(r"(?m)^\s*uses:\s*([^\s#]+)", text):
        action = match.group(1)
        if action.startswith("./"):
            continue
        if not re.search(r"@[0-9a-fA-F]{40}$", action):
            fail(f"{label}: action is not pinned to a full commit SHA: {action.split('@')[0]}")
    lines = text.splitlines()
    for i, line in enumerate(lines):
        if re.search(r"(?m)^\s*uses:\s*actions/checkout@", line):
            block = lines[i + 1:i + 12]
            if not any(re.search(r"persist-credentials:\s*false", x) for x in block):
                fail(f"{label}: actions/checkout must set persist-credentials: false.")
    # Secrets may be passed through step/job env, but never interpolated into shell source.
    in_run = False
    run_indent = -1
    for line in lines:
        indent = len(line) - len(line.lstrip())
        if re.match(r"\s*run:\s*(\||>)?\s*$", line):
            in_run, run_indent = True, indent
            continue
        if in_run and line.strip() and indent <= run_indent:
            in_run = False
        if in_run and "${{ secrets." in line:
            fail(f"{label}: a secret is interpolated directly into a run script; pass it via env instead.")

# Scan tracked text files for high-confidence credential formats. Never print matched values.
try:
    tracked = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode().split("\0")
except Exception:
    tracked = []
secret_patterns = [
    ("private-key block", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")),
    ("GitHub token", re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{50,})\b")),
    ("AWS access key ID", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("Slack token", re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{20,}\b")),
    ("Google API key", re.compile(r"\bAIza[0-9A-Za-z_-]{35}\b")),
    ("Google OAuth token", re.compile(r"\bya29\.[0-9A-Za-z_-]{30,}\b")),
]
scanned = 0
for name in tracked:
    if not name:
        continue
    path = ROOT / name
    if not path.is_file() or path.stat().st_size > 2_000_000:
        continue
    try:
        data = path.read_text(encoding="utf-8")
    except (UnicodeDecodeError, OSError):
        continue
    scanned += 1
    for description, pattern in secret_patterns:
        if pattern.search(data):
            fail(f"{name}: possible {description} detected (value intentionally withheld).")

# Dependabot must continue checking GitHub Actions references.
dependabot = ROOT / ".github" / "dependabot.yml"
if not dependabot.exists():
    fail(".github/dependabot.yml is missing.")
else:
    config = dependabot.read_text(encoding="utf-8")
    if "package-ecosystem: github-actions" not in config or "interval: weekly" not in config:
        fail("Dependabot must retain weekly GitHub Actions dependency updates.")

print(f"Audited {len(workflow_files)} workflow file(s) and {scanned} tracked text file(s).")
for message in errors:
    print("FAIL:", message)
for message in warnings:
    print("WARN:", message)
if errors:
    print(f"Workflow security policy: FAILED ({len(errors)} finding(s)).")
    sys.exit(1)
print("PASS: explicit permissions, immutable action refs, checkout credential isolation, safe secret interpolation, high-confidence secret scan, and weekly Actions Dependabot coverage.")
