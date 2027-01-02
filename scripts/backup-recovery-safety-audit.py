#!/usr/bin/env python3
"""Guardrails for the documented backup and recovery boundary.

This is a source-level safety audit only. It does not verify Drive contents,
Apps Script source backups, scheduled trigger execution, or restore correctness.
"""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
admin = (ROOT / "admin.html").read_text(encoding="utf-8")
workflow = (ROOT / ".github/workflows/site-validation.yml").read_text(encoding="utf-8")
candidate = (ROOT / "security-fixes/Candidate-V6-CAPTCHA-rate-limit.gs").read_text(encoding="utf-8")
test_harness = (ROOT / "security-fixes/backup-restore-tests/BackupRestoreDisposableTest.gs").read_text(encoding="utf-8")

checks = []

def check(name, condition, detail):
    checks.append((name, bool(condition), detail))

backup_ui = admin[admin.find("💾 ডেটা ব্যাকআপ"):admin.find("🛡️ নিরাপত্তা ও রিকভারি")]
recovery_ui = admin[admin.find("🛡️ নিরাপত্তা ও রিকভারি"):admin.find('id="trashPanel"')]
backup_fn_start = admin.find("function backupNow(){")
backup_fn_end = admin.find("\nfunction updateBackupReminder", backup_fn_start)
backup_fn = admin[backup_fn_start:backup_fn_end] if backup_fn_start >= 0 and backup_fn_end > backup_fn_start else ""
daily_start = admin.find("function enableDailyBackup(){")
daily_end = admin.find("\nfunction loadTrash", daily_start)
daily_fn = admin[daily_start:daily_end] if daily_start >= 0 and daily_end > daily_start else ""
restore_start = admin.find("function restoreTrash(row){")
restore_end = admin.find("\nfunction loadAdminActivity", restore_start)
restore_fn = admin[restore_start:restore_end] if restore_start >= 0 and restore_end > restore_start else ""

check(
    "Backup UI clearly excludes Apps Script source files",
    all(term in backup_ui for term in (".gs", "appsscript.json", "স্বয়ংক্রিয়ভাবে থাকে না")),
    "the user must be warned that Drive data backup does not automatically include Apps Script source/manifest files",
)
check(
    "Backup UI explains restore is non-destructive to live data",
    "নতুন Sheet ট্যাবে" in backup_ui and "আসল Sheet নিজে থেকে প্রতিস্থাপন করে না" in backup_ui,
    "restore must be described as creating new Sheet tabs, not silently replacing the live Sheet/site",
)
check(
    "Manual backup requires confirmation and an authenticated session",
    "confirm('Google Drive-এ নতুন CSV ব্যাকআপ তৈরি করবেন?')" in backup_fn
    and "sessionStorage.getItem('adminPw')" in backup_fn
    and "if(!pw)" in backup_fn,
    "manual backup must ask for confirmation and stop when the admin session is absent",
)
check(
    "Local backup history updates only after an export starts",
    "if(r === true){ LS.set(key, Date.now());" in admin
    and "if(!ps.length){ __toast('আগে পোস্ট লোড হতে দিন', 'err'); return false; }" in admin
    and "if(!rows.length){ alert('ডাউনলোড করার মতো কোনো এন্ট্রি নেই।'); return false; }" in admin
    and "return true;" in admin[admin.find("function exportCsv(){"):admin.find("\\nfunction deleteEntry", admin.find("function exportCsv(){"))],
    "empty exports must not update the backup-history timestamp; successful export initiation returns true",
)
check(
    "Backup reports uncertain network outcome without claiming success",
    "ব্যাকআপ সম্পন্ন হয়েছে কি না Drive-এ যাচাই করুন" in backup_fn
    and "d.success" in backup_fn,
    "a network failure must not be presented as a successful backup",
)
check(
    "Local browser storage failure cannot turn a successful Drive backup into a reported network failure",
    "try{localStorage.setItem('lastDriveBackup',String(Date.now()));updateBackupReminder();}catch(storageError)" in backup_fn
    and "try{ last=localStorage.getItem('lastDriveBackup')||''; }catch(storageError)" in admin,
    "backup success must remain successful even when localStorage is blocked or full; reminder display must handle read failures",
)
check(
    "Daily backup setup requires confirmation and prevents duplicate requests",
    "confirm('প্রতিদিনের automatic backup চালু করার অনুরোধ পাঠাবেন?')" in daily_fn
    and "__dailyBackupSetupBusy" in daily_fn
    and "sessionStorage.getItem('adminPw')" in daily_fn,
    "daily trigger setup must be authenticated, confirmed, and guarded against duplicate clicks",
)
check(
    "Trash restore validates row IDs and asks before restoring",
    "Number.isSafeInteger(row)" in restore_fn
    and "row<=0" in restore_fn
    and "confirm('এই আইটেমটি আবার পোস্ট তালিকায় ফিরিয়ে আনবেন?')" in restore_fn,
    "restore action must reject unsafe row identifiers and require an explicit confirmation",
)
check(
    "Emergency site recovery uses reviewed Git history, not one-click rollback",
    "commits/main/" in recovery_ui
    and "actions\"" in recovery_ui
    and "এটি স্বয়ংক্রিয় Restore নয়" in recovery_ui
    and "সরাসরি এক-ক্লিক রিস্টোর চালু করা হয়নি" in recovery_ui,
    "site rollback must remain a reviewed Git operation rather than an unreviewed destructive button",
)
check(
    "Validation workflow has read-only repository permissions",
    bool(re.search(r"(?m)^permissions:\s*\n\s+contents:\s*read\s*$", workflow)),
    "the site validation workflow should retain contents: read only",
)
check(
    "Checkout does not persist Git credentials",
    "persist-credentials: false" in workflow,
    "CI checkout credentials must not remain configured in the workspace",
)
check(
    "Third-party workflow actions are pinned to immutable commit SHAs",
    bool(re.search(r"(?m)^\s+uses:\s*[^#\n]+@[0-9a-f]{40}\s+#", workflow)),
    "external actions should use full commit SHAs rather than mutable tags",
)

check(
    "Backup manifest records per-sheet row/column counts, schema hash, and source revision",
    'sheets:sheetMeta' in candidate
    and 'schemaSha256:backupSha256Hex_' in candidate
    and 'sourceRevision:sourceRevision || null' in candidate,
    "manifest v2 must contain non-sensitive per-sheet schema metadata and the captured Git revision",
)
check(
    "Incomplete backup fails closed before recording backup success",
    'if (missingSheetsAfterUpload.length > 0 || (zipRequired && !githubZipIncluded))' in candidate
    and 'throw new Error("ব্যাকআপ অসম্পূর্ণ—সফল হিসেবে গণ্য করা হয়নি। "' in candidate,
    "a missing required sheet or required GitHub ZIP must not be reported as a successful backup",
)
preview_start = candidate.find('if (p.action === "previewBackupSheet")')
preview_end = candidate.find('if (p.action === "verifyBackup")', preview_start)
preview_action = candidate[preview_start:preview_end] if preview_start >= 0 and preview_end > preview_start else ""
check(
    "Backup preview verifies the selected CSV SHA-256 before exposing preview data",
    "verifyBackupSheetIntegrity_(bname,sname)" in preview_action
    and "integrityVerified:true" in preview_action
    and "x.integrityVerified!==true" in admin,
    "preview must verify manifest + selected file checksum, and the UI must require the verified response",
)
check(
    "Legacy manifest-free backups are blocked from preview and restore",
    'if (!manifestIt.hasNext()) throw new Error("পুরোনো Manifest-বিহীন ব্যাকআপ Preview/Restore বন্ধ' in candidate
    and 'backup_restore_legacy' not in candidate[candidate.find("function restoreBackupSheet_"):candidate.find("// ============ Bing/Yandex", candidate.find("function restoreBackupSheet_"))],
    "legacy backups without a manifest must not proceed through preview or restore",
)
restore_start = candidate.find("function restoreBackupSheet_")
restore_end = candidate.find("// ============ Bing/Yandex", restore_start)
restore_fn = candidate[restore_start:restore_end] if restore_start >= 0 and restore_end > restore_start else ""
check(
    "Legacy backup verification message matches the Preview/Restore block",
    'Preview ও Restore বন্ধ' in candidate
    and 'আলাদাভাবে Preview করা যাবে' not in candidate,
    "the UI/API must not tell users a manifest-free legacy backup can be previewed when that path is blocked",
)
check(
    "Restore re-verifies checksum and allocates a collision-safe staging tab",
    "verifyBackupSheetIntegrity_(bname,sname)" in restore_fn
    and "LockService.getScriptLock()" in restore_fn
    and "ss.getSheetByName(tab)" in restore_fn
    and "Utilities.getUuid()" in restore_fn
    and "ss.insertSheet(tab)" in restore_fn,
    "restore must fail before writing when integrity is uncertain and must never reuse a staging-tab name",
)
check(
    "Whole-backup verification accepts v1/v2 manifests and fails on missing required artifacts",
    "(manifest.version !== 1 && manifest.version !== 2)" in candidate
    and "missingArtifacts.length===0" in candidate,
    "manifest v2 must remain verifiable and any declared missing artifact must keep verification false",
)

check(
    "Disposable runtime test is gated to a named test folder and exact spreadsheet",
    'BACKUP_RESTORE_TEST_MODE' in test_harness
    and 'BACKUP_RESTORE_TEST_FOLDER_ID' in test_harness
    and 'BACKUP_RESTORE_TEST_SPREADSHEET_ID' in test_harness
    and 'BACKUP-RESTORE-TEST-ONLY' in test_harness
    and 'String(ss.getId()) !== expectedSpreadsheetId' in test_harness,
    "runtime test must refuse to run unless both the disposable Drive folder and active spreadsheet IDs match explicit test properties",
)
check(
    "Disposable runtime test covers valid, tampered, partial, legacy, and repeat-restore cases",
    all(term in test_harness for term in [
        'verifyBackupSheetIntegrity_', 'inspectBackupSheet_', 'restoreBackupSheet_',
        'tampered CSV checksum is blocked', 'manifest-declared missing artifact is blocked',
        'manifest-free legacy backup is blocked', 'restore creates separate staging tabs',
        'restored synthetic values match source'
    ]),
    "the manual Apps Script runtime rehearsal must exercise checksum pass/fail, partial and legacy blocking, and isolated staging restore",
)
check(
    "Backup root override cannot silently point to the production backup folder",
    'BACKUP_RESTORE_TEST_FOLDER_ID' in candidate
    and 'BACKUP-RESTORE-TEST-ONLY' in candidate
    and 'DriveApp.getFolderById(String(testFolderId))' in candidate,
    "the optional override must accept only the explicitly named disposable test folder; unset it in production",
)

failed = [item for item in checks if not item[1]]
for name, ok, detail in checks:
    print(f"{'PASS' if ok else 'FAIL'}: {name}")
    if not ok:
        print(f"  {detail}")
print(f"Backup/recovery safety checks: {len(checks) - len(failed)}/{len(checks)} passed.")
print("Scope: source-level guardrails only; no Drive backup or live restore was executed.")
if failed:
    sys.exit(1)

# Recovery copy and rollback remain manual, review-first operations.
