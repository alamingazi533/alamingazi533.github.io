# 92 PASS Findings — Validation Matrix

Repository: `alamingazi533/alamingazi533.github.io`
Branch: `audit/final-remediation-batch-2026-12-27`
PR: #226 (Draft; do not merge until validation is complete)

## Scope and validation rule

This matrix tracks the 92 original findings classified PASS after excluding the four substantive open WARNs: F-1183, F-1195, F-1209, and F-1210. It does **not** equate a static PASS with runtime validation or production readiness.

Validation stages are separate: (1) candidate source review, (2) automated regression assertions, (3) synthetic tests, (4) disposable Apps Script/Sheets/Drive/MailApp runtime tests, and (5) browser regression. A stage is complete only when its result is recorded with evidence. Production deployment is deliberately outside this matrix until all required tests pass.

## Current aggregate

- Original findings in scope: 96
- Substantive open WARNs excluded: 4
- PASS findings tracked here: 92
- Current candidate has 95 expected executed named source checks (90 literal `check(...)` call sites plus five additional checks from the six-item escaped-HTML loop); the current-head Site Safety workflow passed, including the regression audit, on commit `9cf6ec320a35fc8bcd2ad145640de0d3bb770b12` (run `52086325332`). These are static checks, not a substitute for Apps Script runtime tests.
- Expanded conservative crosswalk: 88 of the 92 PASS findings have directly relevant named-assertion mappings; 4 still need a direct source assertion or explicit alternate-evidence mapping, with 5 additional evidence-only items requiring CI/runtime evidence rather than a source assertion in that script. See `audit/92-PASS-ASSERTION-CROSSWALK.md`.
- The earlier 68/75 run and intermediate 75/82 counts are historical batch snapshots; they are not the current-head result.
- Current-head Workflow Security passed (run `52086325381`) and Lighthouse passed (run `52086325273`); Lighthouse reports were uploaded as artifact `lighthouse-performance-reports`.
- Earlier-head workflow results must not be reused as current-head green checks.
- Runtime/Browser evidence is not presumed from the original PASS label. Each finding must be explicitly verified before closure.

## Finding-by-finding tracker

| Finding | Original issue | Current status | Required closure evidence |
|---|---|---|---|
| F-1119 | Subscription email input has no explicit maximum length | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1120 | Subscription confirmation requests have no visible rate limit | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1121 | Subscription confirmation normalizes the email before token verification | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1122 | Subscription confirmation changes only pending records to confirmed | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1123 | Subscription confirmation response does not interpolate the supplied email into HTML | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1124 | Application-history retrieval requires the administrator password | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1125 | Application-history response caps the returned event list | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1126 | Admin-activity listing requires administrator authentication and caps output | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1127 | Blocklist listing requires administrator authentication and caps output | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1128 | Blocklist creation allowlists record types and bounds the note field | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1129 | Blocklist add/remove operations have no visible shared lock | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1130 | Blocklist removal validates the requested row against current sheet bounds | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1131 | Old-application archiving targets only completed or cancelled applications | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1132 | Old-application archiving excludes payments still under verification or refund processing | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1133 | Each old-application archive run is capped at 80 records | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1134 | Archive operation copies the original application row to Trash before clearing fields | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1135 | Archive operation retains the Main-sheet row while clearing selected personal-data columns | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1136 | Old-application archive action requires admin password and a ScriptLock | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1137 | Google-index checker accepts only normalized short slugs and caps each request at 25 | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1138 | Google-index checker proceeds with shared status update even when lock acquisition fails | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1139 | Manual Google-index status updates are not serialized with concurrent writers | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1140 | Failed payment-verification email has no automatic retry path | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1141 | Search-report refresh can bypass the six-hour cache without a visible refresh limit | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1142 | Search-report payload has no visible upper bound before caching and returning | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1143 | Unrecognized Google-index verdict can erase a previously indexed marker | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1144 | Google-index checker reports overall success even when individual URL checks fail | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1145 | Invalid Google-index state silently deletes an existing marker | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1146 | Empty Google-index batch still calls the external checker | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1147 | Trash restoration of an app does not check for an existing app ID | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1148 | Backup CSV preview reads and parses the entire file without a size or row cap | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1149 | Follow-up date validation accepts calendar dates that JavaScript normalizes | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1150 | Admin status-message listing has no result cap or pagination | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1151 | Restoring an app does not invalidate the public-app cache | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1152 | Backup folder listing caps the returned folder names | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1153 | Backup preview restricts sheet selection to a fixed allowlist | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1154 | Backup preview endpoint requires administrator authentication | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1155 | Backup preview helper performs read-only file inspection | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1156 | Backup restore endpoint authenticates and allowlists the destination dataset | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1157 | Backup restore writes into a new staging tab with text formatting | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1158 | Backup restore writes staged rows in bounded 500-row chunks | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1159 | Daily backup pruning occurs only after the new backup verifies successfully | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1160 | Manual backup creation action requires administrator authentication | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1161 | Daily-backup trigger setup action requires administrator authentication | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1162 | Manual static-sync start guard is not an atomic lock | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1163 | Snapshot publication reports success when the follow-up static sync throws | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1164 | Deferred sync suppresses publication and page-sync exceptions | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1165 | Backup verification checks file size and SHA-256 for every manifest entry | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1166 | Restore verifies the selected CSV against its manifest before parsing | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1167 | Manual full-sync action suppresses snapshot publication failure | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1168 | Skipped duplicate backup refreshes the last-backup timestamp without creating a backup | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1169 | Weekly digest limits the number of newly featured posts | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1170 | Weekly digest deduplicates subscriber email addresses | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1171 | Weekly digest excludes explicitly pending subscribers | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1172 | Weekly digest reserves a margin from the reported daily email quota | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1173 | Weekly report is addressed to the configured administrator email | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1174 | Application-source analytics endpoint requires administrator authentication | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1175 | Application-source analytics response caps its ranked list at 30 entries | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1176 | Alert checker silently skips static-page backlog detection when its hash map is unavailable | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1177 | Failed GitHub ZIP export can be suppressed by the unchanged-backup fingerprint | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1178 | Review-request email deduplication is not atomic with sending | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1179 | Reapplying an unchanged application status still sends another push notification | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1180 | Payment-verification email is gated on a real transition and validated recipient | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1181 | Activity/history log retention trimming is not serialized within the logger helpers | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1182 | Revision listing reads the entire PostHistory sheet to return at most ten matching revisions | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1184 | Post-image duplicate scan limits the number of post rows processed per request | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1185 | Post-image duplicate scan rereads the complete image-hash index on every batch | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1186 | Question listing caps the response at 100 records | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1187 | Revenue calculation accepts a negative configured per-application fee | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1188 | Status-message listing reads and returns every stored status note without a result cap | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1189 | Status-message updates require administrator authentication and bound message length | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1190 | Link-check requests are capped at eight outbound URL attempts | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1191 | Scheduled-post listing returns every future post with full content and no response cap | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1192 | Bulk privacy-lock operation suppresses per-file permission failures and reports success | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1193 | Question moderation mutates row indexes without a ScriptLock | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1194 | Public reader-question submission has a server-side hourly cap and recent duplicate suppression | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1196 | Visit tracking reports success even when throttled or persistence fails | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1197 | Visit counter proceeds after failing to acquire its ScriptLock | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1198 | A malformed visit timestamp can abort the entire analytics response | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1199 | Future-dated visits inflate live and hourly analytics | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1200 | Unvalidated client device labels are counted as desktop visits | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1201 | Concurrent duration updates can overwrite a larger visit duration | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1202 | Public visit duration updates have no endpoint-specific rate limit | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1203 | Registration evidence uploads validate file content and size | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1204 | Public CAPTCHA challenge issuance has no endpoint-specific rate limit | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1205 | Candidate V6 whole-file JavaScript syntax validation | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1206 | Frontend explicitly handles CAPTCHA issuance throttling | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1207 | CAPTCHA issuance throttle inherits a best-effort, non-atomic counter | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1208 | CAPTCHA issuance reservation serializes rolling-window updates | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1211 | Isolated CAPTCHA reservation test harness prepared | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1212 | CI checks are not attached to the latest branch head | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1213 | CI workflow trigger correction verified on PR #224 | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |
| F-1215 | Conditional legacy CAPTCHA path accepts partially numeric answers | Candidate static PASS; final validation pending | Map to regression assertion; run relevant synthetic/runtime/browser tests; record result |

## Batch execution order

1. Run and resolve current-head GitHub Actions checks (`validate`, `workflow-security`, `lighthouse`, and CodeQL analyses).
2. Map every finding to one or more named regression assertions; add missing assertions before relying on a PASS label.
3. Execute pure JavaScript/Python synthetic tests and parse checks in CI.
4. Execute Apps Script/Sheets/Drive/MailApp tests only in a disposable project with synthetic records and a controlled test inbox.
5. Execute browser regression against a disposable/test deployment; verify pagination, stale requests, moderation, backup UI, receipt privacy, and error states.
6. Reconcile each row with evidence and keep PR #226 Draft until all required stages pass.

## Safety constraints

- No live applicant data, production Sheets, Drive permissions, triggers, emails, or Apps Script deployments may be used for test fixtures.
- No claim of exactly-once email delivery; the outbox and review-request flows are at-least-once across the documented crash window.
- No claim of complete SSRF protection while DNS/private-IP enforcement is unresolved.
- Preserve existing posts, applications, and backups. No production changes are authorized by this validation matrix.


## Latest execution snapshot — 2026-12-27

- Current validated commit: `9cf6ec320a35fc8bcd2ad145640de0d3bb770b12`.
- Site Safety: SUCCESS, run `52086325332`.
- Workflow Security: SUCCESS, run `52086325381`.
- Lighthouse: SUCCESS, run `52086325273`; mobile and desktop audits, summary, optional PageSpeed data, and report upload completed. Artifact: `lighthouse-performance-reports` (artifact ID `17967302347`).
- These results apply to the stated commit only. Any subsequent documentation or code commit must receive its own required current-head checks.
- No disposable Apps Script/Sheets/Drive/MailApp runtime test or complete disposable browser/admin regression has been performed.


## Authoritative reconciliation — 2026-12-28

This section supersedes older head/status statements above for the present PR state.

- Current PR head: `163ca67abf38ae024b24c9c919ce7a5553e1a2a3` (documentation-only reconciliation commit).
- Immediately preceding source/code head: `d8e11c1b5ae535ad75c059ecf0ab13c8fd379855`.
- On that source/code head, Workflow Security Policy run `52200017731`, Site Safety Checks run `52200017776`, and Lighthouse Performance Audit run `52200017696` all completed SUCCESS.
- The current documentation-only head has its own checks: Workflow Security Policy run `52209759224` completed SUCCESS; Site Safety Checks run `52209759206` and Lighthouse run `52209759288` were still IN_PROGRESS at the time of this reconciliation. Do not infer their conclusions from the prior code head.
- Static source assertions and GitHub CI are not Apps Script/Sheets/Drive/MailApp runtime or production-browser integration evidence. All runtime/browser stages remain outstanding as described in the remaining-work register.
- Four substantive WARNs remain open: F-1183, F-1195, F-1209 and F-1210. PR #226 remains Draft and unmerged.
- Historical counts and run IDs in earlier sections are retained as historical snapshots; use this section for the latest state until a newer dated reconciliation is added.
