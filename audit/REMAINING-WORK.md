# Remaining Work — PR #226

Last reconciled: 2026-12-27
Branch: `audit/final-remediation-batch-2026-12-27`
PR: #226 (Draft; keep unmerged)

This file contains only unfinished work. When an item is fully completed and its evidence is recorded, remove it from this list rather than retaining it as a completed checkbox.

## Remaining tasks

1. **Map all 92 tracked PASS findings to actual regression assertions.**
   - Identify uncovered findings; add targeted assertions where feasible.
   - Record assertion names and evidence in `audit/92-PASS-VALIDATION-MATRIX.md`.
   - Do not count a static PASS label as runtime evidence.

2. **Run isolated Apps Script runtime tests.**
   - Use a disposable Apps Script project and synthetic spreadsheet only.
   - Cover CAPTCHA issuance/verification, CacheService behavior, ScriptLock contention, pagination, moderation, backup/restore, Drive privacy outcomes, and MailApp retry/deduplication.
   - No production project, production spreadsheet, applicant data, live triggers, or real recipients.

3. **Complete the four open security findings or document a safe accepted-risk decision.**
   - F-1183: DNS/private-IP SSRF boundary in the link checker.
   - F-1195: reader-question quota has no trustworthy per-visitor identity.
   - F-1209: CacheService eviction can reset temporary rate-limit state.
   - F-1210: project-wide ScriptLock contention and missing load/runtime evidence.

4. **Run disposable browser/admin regression.**
   - Verify pagination, stale-response handling, moderation, backup preview/restore safeguards, receipt privacy, and error/retry states against a test deployment.

5. **Final evidence reconciliation and production-readiness review.**
   - Reconcile every finding against actual test evidence.
   - Keep PR #226 Draft until all required validation is complete.
   - Any production merge/deployment requires a separate final safety review; preserve live applications, posts, and backups.

## Removed from this active list (verified complete)

- Current PR-head GitHub Actions: Site Safety Checks, Workflow Security Policy, and Lighthouse Performance Audit all completed successfully for head `d98d579edcef468f22b68532ecc9e373a53e2bc4`.
- Lighthouse mobile and desktop audits, four monitored post LCP comparisons, summary, and report artifact upload completed successfully.
- Security regression audit: 54/54 passed in the completed Site Safety workflow.
- Backup/recovery source-level audit: 12 checks passed in the completed Site Safety workflow.

These completed items are recorded here only as a one-time reconciliation note; future active lists should contain unfinished tasks only.
