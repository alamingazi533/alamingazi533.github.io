#!/usr/bin/env python3
"""Read-only security policy checks for GitHub Actions and committed secrets."""
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
WORKFLOWS = ROOT / ".github" / "workflows"
errors = []


def fail(message):
    errors.append(message)


workflow_files = sorted([*WORKFLOWS.glob("*.yml"), *WORKFLOWS.glob("*.yaml")])
if not workflow_files:
    fail("No GitHub Actions workflow files were found.")

for path in workflow_files:
    text = path.read_text(encoding="utf-8")
    label = path.relative_to(ROOT).as_posix()
    lines = text.splitlines()

    # Require every permissions map (workflow- or job-level) to be least-privilege.
    permission_blocks = []
    for index, line in enumerate(lines):
        match = re.match(r"^( *)(?:permissions):\s*(?:#.*)?$", line)
        if not match:
            continue
        indent = len(match.group(1))
        block = []
        for child in lines[index + 1:]:
            if child.strip() and len(child) - len(child.lstrip()) <= indent:
                break
            block.append(child)
        permission_blocks.append("\n".join(block))
    if not permission_blocks:
        fail(f"{label}: explicit permissions block is missing.")
    for block in permission_blocks:
        entries = re.findall(r"(?m)^\s+([a-z_]+):\s*([a-z-]+)\s*(?:#.*)?$", block)
        if not entries or any(value != "read" for _, value in entries):
            fail(f"{label}: permissions must be explicit read-only scopes.")
        if re.search(r"(?m)^\s*(?:write-all|read-all)\s*$", block):
            fail(f"{label}: broad read-all/write-all permissions are not allowed.")
        if any(value == "write" for _, value in entries):
            fail(f"{label}: write permission is not allowed in this repository's CI workflows.")

    if re.search(r"(?m)^\s*pull_request_target\s*:", text):
        fail(f"{label}: pull_request_target is not allowed for this repository CI.")

    for match in re.finditer(r"(?m)^\s*uses:\s*([^\s#]+)", text):
        action = match.group(1)
        if action.startswith("./"):
            continue
        if not re.search(r"@[0-9a-fA-F]{40}$", action):
            fail(f"{label}: action is not pinned to a full commit SHA: {action.split('@')[0]}")

    for index, line in enumerate(lines):
        if re.search(r"(?m)^\s*uses:\s*actions/checkout@", line):
            indent = len(line) - len(line.lstrip())
            block = []
            for child in lines[index + 1:]:
                if child.strip() and len(child) - len(child.lstrip()) <= indent:
                    break
                block.append(child)
            if not re.search(r"(?m)^\s+persist-credentials:\s*false\s*(?:#.*)?$", "\n".join(block)):
                fail(f"{label}: actions/checkout must set persist-credentials: false.")

    # Inspect both inline run commands and YAML block/folded shell scripts.
    for index, line in enumerate(lines):
        match = re.match(r"^(\s*)run:\s*(.*)$", line)
        if not match:
            continue
        indent = len(match.group(1))
        command = [match.group(2)]
        for child in lines[index + 1:]:
            if child.strip() and len(child) - len(child.lstrip()) <= indent:
                break
            command.append(child)
        if re.search(r"\$\{\{\s*secrets\s*\.", "\n".join(command), re.I):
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
    try:
        if not path.is_file() or path.stat().st_size > 2_000_000:
            continue
        data = path.read_text(encoding="utf-8")
    except (UnicodeDecodeError, OSError):
        continue
    scanned += 1
    for description, pattern in secret_patterns:
        if pattern.search(data):
            fail(f"{name}: possible {description} detected (value intentionally withheld).")

# Dependabot must continue checking GitHub Actions references weekly.
dependabot = ROOT / ".github" / "dependabot.yml"
if not dependabot.exists():
    fail(".github/dependabot.yml is missing.")
else:
    config = dependabot.read_text(encoding="utf-8")
    if not re.search(r"(?ms)^\s*-\s*package-ecosystem:\s*['\"]?github-actions['\"]?\s*$.*?^\s+interval:\s*weekly\s*$", config):
        fail("Dependabot must retain weekly GitHub Actions dependency updates.")

print(f"Audited {len(workflow_files)} workflow file(s) and {scanned} tracked text file(s).")
for message in errors:
    print("FAIL:", message)
if errors:
    print(f"Workflow security policy: FAILED ({len(errors)} finding(s)).")
    sys.exit(1)
print("PASS: least-privilege read-only permissions, immutable action refs, checkout credential isolation, safe secret interpolation, high-confidence secret scan, and weekly Actions Dependabot coverage.")
