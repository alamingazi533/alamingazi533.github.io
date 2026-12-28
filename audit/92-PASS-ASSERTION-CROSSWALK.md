# 92 PASS Findings — Assertion Crosswalk (Current Status)

Repository: `alamingazi533/alamingazi533.github.io`
Branch: `audit/final-remediation-batch-2026-12-27`
PR: #226 (Draft; unmerged)

## Current authoritative status — 2026-12-27

This section supersedes the historical count snapshots retained in the batch notes below. The current candidate contains **100 expected executed named source checks** (95 prior expected executions plus five new finding-specific assertions). The previous Site Safety pass on commit `9cf6ec320a35fc8bcd2ad145640de0d3bb770b12` covered the earlier 95-check version only; fresh CI for the latest candidate is still pending. The current conservative finding crosswalk now maps **92 of 92 PASS findings** to directly relevant named assertions after adding targeted coverage for F-1140, F-1151, F-1180, F-1184, and F-1194. **5 evidence-only items still require CI/runtime evidence rather than a source assertion in this script**. Do not add these categories together as unique findings: the five evidence-only items are separately tracked validation requirements.

A mapping proves only that a relevant source assertion exists. It does not prove Apps Script runtime, Sheets/Drive/MailApp behavior, concurrency, or browser behavior. Site Safety, Workflow Security, and Lighthouse all completed successfully on the same current commit; Lighthouse run `52086325273` uploaded artifact `lighthouse-performance-reports`. PR #226 remains Draft and unmerged.

## Direct mappings identified

| Finding | Relevant named assertion | Coverage boundary |
|---|---|---|
| F-1176 | Static backlog alert reports unavailable hash-map state | Checks source handling of unavailable/malformed SG_HASHES; does not execute the alert trigger or email delivery. |
| F-1177 | Missing GitHub ZIP export prevents backup fingerprint from suppressing retry | Checks source-level retry guard; does not call GitHub export or Drive. |
| F-1178 | Review-request email uses an atomic reservation before MailApp send | Checks reservation structure; does not test concurrent Apps Script executions or MailApp delivery. |
| F-1179 | Single and bulk status updates notify only on actual transitions | Checks source-level transition guards; does not test push delivery or concurrent sheet edits. |
| F-1181 | Activity and application history append/trim operations use a dedicated user lock | Checks both logger helpers' lock structure; does not test UserLock behavior under load. |
| F-1182 | Revision history scans bounded reverse batches and reports incomplete scans; Revision history credentials are sent through authenticated POST | Checks bounded scan and transport source; does not exercise real PostHistory data or authentication runtime. |
| F-1185 | Post-image duplicate scan does not load the full ImageHashes index | Checks exact TextFinder source path; does not benchmark Drive/Sheets runtime performance. |
| F-1186 | Question listing scans reverse batches with an explicit partial-result flag; Question listing credentials use authenticated POST transport | Checks bounded source read and credential transport; does not test real sheet pagination or auth runtime. |
| F-1187 | Revenue fee configuration rejects negative, malformed and excessive values | Checks validation and UI warning source; does not test all revenue calculation paths against a disposable sheet. |
| F-1191 | Scheduled-post listing is paginated and excludes full post bodies | Checks backend response shape and admin pagination hooks; does not run browser navigation or live sheet paging. |
| F-1193 | Reader question moderation uses bounded local indexes and stable fingerprints | Checks UI fingerprint submission structure; does not test row reordering, duplicate records, or ScriptLock in Sheets. |
| F-1183 (WARN; excluded from the 92 PASS set) | Link checker rejects obvious local/IP destinations and never follows redirects | Checks only obvious destination rejection and redirect policy. It does **not** resolve/enforce DNS destination IPs and therefore does not close the SSRF private-IP/rebinding risk. |
| F-1162 | Manual and deferred static sync use atomic owner claims | Checks source-level owner claim/release; no concurrent runtime test. |
| F-1163, F-1167 | Snapshot and full-sync actions report snapshot/static-sync failures | Checks failure propagation strings/branches; does not run GitHub Pages publication or sync. |
| F-1164 | Deferred sync records failures and schedules bounded retries | Checks bounded retry source logic; does not execute triggers or wait for retries. |
| F-1168 | Skipped backup does not refresh actual backup timestamp | Checks timestamp property distinction; does not create/verify a backup artifact. |

## Other named assertions — no original finding mapped yet

The following checks exist, but the current 92-finding ledger does not establish a direct one-to-one relationship for them. They are useful defense-in-depth checks, not evidence that an arbitrary finding is covered:

- Bulk SEO editor validates post row indexes before opening the editor.
- Admin secret-bearing requests are rewritten to POST.
- Admin API requests disable browser caching and referrers.
- Admin stores the server-issued token in sessionStorage.
- Login submits the password by POST body.
- Recent visit timestamps are escaped before HTML rendering.
- Hourly visit metrics are normalized before HTML rendering.
- Search report metrics are normalized before HTML rendering.
- Escaped dynamic HTML: subscriber email/date; review name/text/date; comment name/text/date; post title/content/id; activity action/date/details; trash type/date.
- Apps manager click/share metrics are normalized before HTML rendering.
- Apps manager validates icon URLs and avoids backend data in inline handlers.
- Google indexing actions avoid inline JavaScript handlers.
- Scheduled post image URLs are protocol-validated.
- Admin post image URLs are protocol-validated.
- Review moderation validates backend row IDs before rendering actions.
- Comment moderation validates backend row IDs before rendering actions.
- Admin URLs reject embedded credentials.
- Public blog output escapes backend text.
- Public blog media URLs reject non-HTTP(S) schemes.
- Public blog URLs reject embedded credentials.
- Public Markdown links validate and escape URL attributes.
- Public Markdown images validate and escape src attributes.
- Saved post links validate localStorage URLs.
- Public home post cards encode post identifiers in local query URLs.
- Public previous/next links encode post identifiers.
- Search results derive local post paths from sanitized identifiers.
- What's-new links derive local post paths from sanitized identifiers.
- Applications Trash validates row IDs before rendering destructive actions.
- Applications Trash validates row IDs again at action boundaries.
- No dynamic code execution sinks in admin/public scripts.
- Print receipt escapes dynamic fields before document.write.

## Historical initial coverage-gap triage (superseded by the current aggregate above)

The named assertions above do not currently establish direct coverage for these original PASS findings, among others:

- F-1119–F-1136: subscription input/confirmation, history authentication/caps, blocklist concurrency/validation, and old-application archive safety.
- F-1137–F-1146: Google-index checker input/state/error handling.
- F-1147–F-1161: restore collision handling, backup preview/restore authentication and staging, backup verification/pruning, and backup trigger authorization.
- F-1165–F-1166: manifest size/hash verification and selected-CSV manifest verification.
- F-1169–F-1175: weekly digest recipient/feature/quota rules and application-source analytics authentication/caps.
- F-1180: payment-verification email transition/recipient gate (the review-request email assertion is not a substitute).
- F-1184: post-image scan row cap.
- F-1188–F-1190: status-note listing cap/auth, link-check attempt cap, and status-note update auth/length.
- F-1192, F-1194, F-1196–F-1208, F-1211–F-1215: applicant image privacy outcomes, reader-question quota/duplicate behavior, visit tracking, CAPTCHA rate limiting/serialization, and related harness/CI/legacy-input findings.

This list is a triage index, not a claim that every listed item is still defective. Candidate source changes may exist; they simply lack a directly mapped named assertion in this script.

## Newly mapped source assertions

| Finding | Assertion name | Coverage boundary |
|---|---|---|
| F-1140 | Payment-verification email outbox retries failed sends with bounded attempts | Checks retry/backoff and terminal attempt source logic; does not send email or execute the trigger. |
| F-1151 | Restoring an application invalidates the public-app cache | Checks the restore branch contains cache invalidation; does not test CacheService behavior. |
| F-1180 | Payment-verification email requires verified status and a validated recipient | Checks verified-state gate, recipient validation, and event-key deduplication; does not test concurrent queue claims or delivery. |
| F-1184 | Post-image scan enforces a bounded row batch | Checks the per-request row cap; does not benchmark Drive/Sheets performance. |
| F-1194 | Reader-question submission applies an hourly cap and recent duplicate suppression | Checks rate-limit and recent-question duplicate guards; does not test cache eviction or concurrent requests. |

These mappings close the five remaining source-mapping gaps; they do not close the separately tracked evidence-only requirements or the four substantive WARNs.

## Required next work

1. Add pure synthetic tests for boundary/state behavior that is not adequately expressed by source assertions.
2. Run the isolated Apps Script/Sheets/Drive/MailApp tests and disposable browser tests separately.
3. Update each finding row with the exact assertion/test name and evidence; do not label all 92 as runtime-validated based on source assertions.

## Current conclusion

- Candidate named source regression checks: 100 expected executions; the five newly added finding-specific assertions have been checked against the exact candidate source, but fresh CI on the latest commit is still pending.
- Directly mapped PASS findings: 92 of 92.
- Remaining source-mapping gaps: 0.
- Additional evidence-only items: 5; source assertions alone cannot close them.
- Apps Script/Sheets/Drive/MailApp runtime validation: not performed.
- Disposable browser/admin regression: not performed.
- The four open substantive WARNs remain F-1183, F-1195, F-1209, and F-1210.
- PR #226 must remain Draft and unmerged.


## Expanded direct mappings added in the next source-assertion batch

The following finding IDs now have a directly relevant named source assertion in the current candidate script:

| Finding(s) | Assertion name |
|---|---|
| F-1121, F-1123 | Subscription confirmation validates and normalizes bounded email and rate-limits attempts |
| F-1122 | Subscription confirmation only transitions pending records |
| F-1124, F-1125 | Application history endpoint authenticates and caps returned events |
| F-1126 | Admin activity endpoint authenticates and caps rows |
| F-1127 | Blocklist listing authenticates and caps records |
| F-1128–F-1130 | Blocklist writes validate types, normalize values, and serialize mutations |
| F-1131–F-1136 | Old-application archive excludes active payment states and is bounded and reversible |
| F-1137, F-1144, F-1146 | Google index checker normalizes and caps slugs and rejects empty batches |
| F-1141, F-1142 | Search report force refresh is throttled and payload is bounded before caching |
| F-1147 | Trash app restore rejects duplicate application IDs |
| F-1148, F-1153, F-1154 | Backup preview is size-bounded and restricted to known sheets |
| F-1156–F-1158, F-1165, F-1166 | Backup restore verifies manifest integrity and uses bounded staging writes |
| F-1159 | Backup pruning follows successful verification only |
| F-1188, F-1189 | Status-note listing requires admin auth and enforces bounded pagination |
| F-1190 | Link-check endpoint limits outbound attempts and disables redirects |
| F-1192 | Bulk applicant-image privacy operation reports partial failures |
| F-1196, F-1197 | Visit tracking returns explicit rate-limit and persistence outcomes |
| F-1198–F-1200 | Visit analytics rejects future timestamps and normalizes device categories |
| F-1201, F-1202 | Visit duration updates use a bounded rate limiter and lock |
| F-1203 | Registration evidence upload validates MIME type and byte size |
| F-1204, F-1208 | CAPTCHA issuance uses a lock-protected rolling-window reservation |

The candidate script now contains 70 literal named `check(...)` call sites plus five additional dynamic checks produced by the six-item escaped-HTML loop, for **75 executed checks** when the loop is expanded. The first run of the expanded batch reported 68/75; seven assertions were corrected to match the actual candidate source. This is a historical batch snapshot; the current 95-check candidate subsequently passed the current-head Site Safety workflow (run `52086325332`).

The crosswalk count is a static source-mapping count, not proof that the mapped behavior works under Apps Script services or in a browser.

## Fourth source-assertion batch

The candidate source now has additional named checks for these finding groups:

| Finding(s) | Assertion name |
|---|---|
| F-1132 | Old-application archive excludes active and refund-processing payment states |
| F-1133 | Old-application archive caps each applied batch at 80 rows |
| F-1134, F-1135 | Old-application archive copies source row to Trash before clearing personal fields |
| F-1143 | Unknown Google-index checker verdict preserves existing marker and reports failure |
| F-1145 | Google-index setter accepts only documented states |
| F-1150 | Status-message endpoint enforces bounded offset and limit pagination |
| F-1155 | Backup preview path is read-only and rejects oversized preview files |
| F-1157 | Backup restore creates a separate text-formatted staging tab in bounded chunks |
| F-1206 | CAPTCHA issuance endpoint returns an explicit throttling outcome |
| F-1207 | CAPTCHA rolling-window limit is a best-effort CacheService counter protected by ScriptLock |

These are source-level assertions only. They do not prove service behavior or concurrency outcomes.

## Third source-assertion batch

Two additional finding-specific source assertions now cover:
 
| Finding | Assertion name |
|---|---|
| F-1119 | Subscription input enforces a maximum email length |
| F-1120 | Subscription creation applies a bounded hourly rate limit |

These checks inspect the candidate Apps Script source only. They do not exercise actual request throttling, cache eviction, or subscriber-sheet writes in Apps Script runtime.

## Second source-assertion batch

Additional direct mappings now present in `scripts/security-regression-audit.py`:

| Finding(s) | Assertion name |
|---|---|
| F-1149 | Follow-up date rejects normalized invalid calendar dates |
| F-1138, F-1139 | Google index status reads and writes serialize under one ScriptLock |
| F-1152, F-1160, F-1161 | Backup folder listing is capped and backup creation actions authenticate |
| F-1169–F-1172 | Weekly digest limits featured posts, deduplicates valid subscribers, skips pending, and reserves quota |
| F-1173 | Weekly report is sent to the configured administrator address |
| F-1174, F-1175 | Application-source analytics endpoint authenticates and caps ranked output |
| F-1215 | Legacy CAPTCHA accepts only complete decimal operands and exact integer answers |

The candidate now has 77 literal `check(...)` call sites and five additional dynamic checks from the six-item escaped-HTML loop, for 82 expected executions. This is a historical batch snapshot; use the current authoritative status at the top of this document for the current-head result.


## Authoritative CI reconciliation — 2026-12-28

- Current PR head: `163ca67abf38ae024b24c9c919ce7a5553e1a2a3` (documentation-only reconciliation commit).
- The immediately preceding source/code head `d8e11c1b5ae535ad75c059ecf0ab13c8fd379855` completed all three relevant workflows successfully: Workflow Security Policy `52200017731`, Site Safety Checks `52200017776`, and Lighthouse Performance Audit `52200017696`.
- On the current documentation-only head, Workflow Security Policy `52209759224` is SUCCESS. Site Safety Checks `52209759206` and Lighthouse `52209759288` were still IN_PROGRESS at the time of this entry. The earlier code-head successes are not represented as current-head results.
- The source candidate is unchanged by the documentation-only commit, but current-head CI is still required for a fully reconciled PR head.
- The 92 direct assertion mappings and 5 evidence-only requirements remain as recorded above; mappings prove source assertion presence only, not runtime correctness.
- F-1183, F-1195, F-1209 and F-1210 remain WARN / OPEN. Disposable Apps Script/Sheets/Drive/MailApp and browser integration tests remain outstanding. PR #226 remains Draft and unmerged.
