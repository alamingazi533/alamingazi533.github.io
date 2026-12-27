# Remaining Work — PR #226

Last reconciled: 2026-12-27
Branch: `audit/final-remediation-batch-2026-12-27`
PR: #226 (Draft; keep unmerged)

This file contains only unfinished work. Completed source-mapping work has been removed from this active list.

## Remaining tasks

1. **Run isolated Apps Script runtime tests.**
   - Prepared the execution matrix and isolation safeguards in `security-fixes/ISOLATED-APPS-SCRIPT-RUNTIME-TEST-PLAN.md`; this is preparation only, not runtime evidence.
   - Use a disposable Apps Script project and synthetic spreadsheet only.
   - Cover CAPTCHA issuance/verification, CacheService behavior, ScriptLock contention, pagination, moderation, backup/restore, Drive privacy outcomes, and MailApp retry/deduplication.
   - No production project, production spreadsheet, applicant data, live triggers, or real recipients.

2. **Complete the four open security findings or document a safe accepted-risk decision.**
   - F-1183: DNS/private-IP SSRF boundary in the link checker.
   - F-1195: reader-question quota has no trustworthy per-visitor identity.
   - F-1209: CacheService eviction can reset temporary rate-limit state.
   - F-1210: project-wide ScriptLock contention and missing load/runtime evidence.

3. **Run disposable browser/admin regression.**
   - Verify pagination, stale-response handling, moderation, backup preview/restore safeguards, receipt privacy, and error/retry states against a test deployment.

4. **Fresh CI and final evidence reconciliation.**
   - Run and verify all required workflows on the latest PR head after the five new source assertions.
   - Reconcile every finding against actual test evidence; source assertions are not runtime evidence.
   - Keep PR #226 Draft until all required validation is complete.

5. **Production-readiness review.**
   - Any production merge/deployment requires a separate final safety review; preserve live applications, posts, and backups.
