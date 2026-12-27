# Remaining Work — PR #226

Last reconciled: 2026-12-27
Branch: `audit/final-remediation-batch-2026-12-27`
PR: #226 (Draft; keep unmerged)

This file contains only unfinished work. When an item is fully completed and its evidence is recorded, remove it from this list rather than retaining it as a completed checkbox.

## Remaining tasks

1. **Complete the 92-finding assertion crosswalk.**
   - Expanded crosswalk committed: 77 PASS findings directly mapped; 15 remain without a direct named assertion in `scripts/security-regression-audit.py`.
   - Added 30 targeted source checks across three batches covering subscription confirmation, application history, blocklist, archive safety, index checking, search-report bounds, restore collision handling, backup preview/integrity/staging, status notes, link-check limits, Drive privacy outcomes, visit tracking/analytics/duration, upload validation, CAPTCHA reservation, follow-up date validation, weekly digest/report, and application-source analytics.
   - First expanded CI attempt found seven assertion-pattern mismatches (68/75); corrected those patterns. Await a fresh green run before treating the corrected checks as passing.
   - Keep this task open until the remaining 15 PASS findings are mapped or explicitly documented as requiring a different test type; static assertions are not runtime evidence.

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
