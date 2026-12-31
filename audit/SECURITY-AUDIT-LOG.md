# Security & Reliability Audit Log

Repository: `alamingazi533/alamingazi533.github.io`  
Project: GitHub Pages + Google Apps Script + Google Sheets  
Audit record initialized: 2026-12-27  
Working branch: `audit/security-review-log-2026-12-27`

## Purpose

Keep an editable, version-controlled record of audit findings so later work can resume from the same point. This file is an audit record only; it does not change application code or production data.

## Audit baseline

- Previous audit sequence recorded through **F-953**.
- Current review source is the candidate V6 Apps Script source and/or the identified PR branch, depending on the individual check.
- Candidate V6 is a review artifact and is **not confirmed as the currently deployed Apps Script source**.
- PR #223 is open/draft and has not been merged, based on the last recorded project state.
- No merge, deployment, Apps Script version creation, or live data mutation is authorized by this log.

## Latest batch summary

| Item | Result |
|---|---:|
| Checks in batch | 2 |
| WARN | 1 |
| PASS | 1 |
| FAIL | 0 reported |

**Detail limitation:** The check names, individual descriptions, and source evidence for this two-check batch were not present in the audit handoff. They must be added when the exact check records are available; no finding IDs or details are inferred here.

## Outstanding findings carried forward

The following are previously recorded concerns. Re-check the source before implementing fixes; repeated observations should not be counted as new unique findings.

### High-priority privacy/security
- OneSignal identity binding uses a public application ID as an external identity; a server-issued, secret-derived push identity was proposed but not implemented.
- Blog image/video uploads rely on caller-supplied MIME information without confirmed file-signature validation; media sharing is public-link based.
- Registration notifications send excessive applicant personal information through Telegram/email.
- Admin activity logging includes full blocklist identifiers.
- Historical application seeding retry may append duplicate placeholder rows after partial failure.

### Reliability and data integrity
- Static/background sync has possible guard, retry, and partial-failure visibility weaknesses.
- Application archive and restore workflows may leave partial state after failures.
- Daily backup trigger replacement can lose the previous trigger if creating the replacement fails.
- Scheduled-post notification state may be marked before successful delivery.
- Telegram/OneSignal response validation has known gaps.
- GitHub snapshot/update flow has SHA validation and concurrent-update concerns.
- Duplicate Drive folder/file names may cause ambiguous selection.
- Restore schema, limits, staging collisions, and cleanup require further verification.
- Visitor counter trimming and cache-based rate limits have concurrency concerns.

### Performance and public API observations
- Public post listing has no confirmed maximum result count.
- Review aggregation scans the full Reviews sheet despite returning a limited number of reviews.
- Trash and subscriber admin listings have no confirmed pagination/result cap.
- Public post GET may run schema helpers that can write/migrate sheet columns.
- Post upload failure may leave orphaned Drive media.

## Audit rules for future entries

1. Continue numbering from **F-954**.
2. Record each check with: ID, title, result (PASS/WARN/FAIL), evidence/source location, impact, confidence, and whether it duplicates an earlier finding.
3. Do not count repeated observations as new unique vulnerabilities.
4. Distinguish static source review from runtime testing.
5. Do not claim candidate V6 is deployed unless deployment is independently verified.
6. Do not modify code, merge PRs, deploy, create Apps Script versions, or change live data unless separately and explicitly requested.
7. Preserve existing posts, applications, and user data.

## Next audit position

Resume at **F-954**. Add the two latest batch check titles and evidence when recovered, then continue with fresh, non-duplicate checks.


## F-954 — Review moderation cache invalidation
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The admin `reviewAction` handler clears both `cache_getReviews` and `cache_getHomeData` after changing a review status or deleting a review. Public `getReviews` uses the corresponding `cache_getReviews` key.
- **Assessment:** The public review list and homepage review aggregate are invalidated after moderation changes, avoiding stale approved-review content until TTL expiry.
- **Runtime status:** Static source review only; not runtime-tested.
- **Duplicate check:** No exact prior finding recorded for this specific cache invalidation behavior.

## F-955 — Post-list cache invalidation on content changes
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The reviewed handlers clear `cache_getPosts` after add/edit/delete, image update, Trash restore, and scheduled publication; these paths also clear `cache_approvedCommentCounts` where relevant. The public `getPosts` endpoint uses `cache_getPosts`.
- **Assessment:** The reviewed post mutation paths invalidate the public post-list cache rather than leaving old post content/status visible for the full cache TTL.
- **Runtime status:** Static source review only; not runtime-tested.
- **Duplicate check:** Distinct check from prior findings about public post filtering and unbounded result size.


### F-1119 — Subscription email input has no explicit maximum length
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `subscribeToBlog` trims and lowercases the supplied email and applies a syntax regex, but the branch contains no maximum-length check before scanning the Subscribers sheet and appending the value.
- **Assessment:** Oversized input can be accepted as a pending subscriber value despite not being a practically usable email address; add a standards-aligned length bound before storage.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1120 — Subscription confirmation requests have no visible rate limit
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The public `confirmSubscription` branch validates the token and then reads the complete Subscribers sheet to locate the email; no rate-limit call appears in this branch.
- **Assessment:** Repeated confirmation requests can repeatedly trigger a full-sheet scan. The token check prevents arbitrary confirmation, but does not bound request volume or scan cost.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1121 — Subscription confirmation normalizes the email before token verification
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `confirmSubscription` converts the supplied email to a trimmed, lowercase string before passing it to `subToken_` and comparing it with the stored subscriber email.
- **Assessment:** Case and surrounding whitespace differences do not create inconsistent token or subscriber lookups.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1122 — Subscription confirmation changes only pending records to confirmed
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The confirmation branch writes `confirmed` only when the matched row's current status equals `pending`; already-confirmed rows are not rewritten or re-notified.
- **Assessment:** Reopening a valid confirmation URL does not repeat the status transition or Telegram notification.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1123 — Subscription confirmation response does not interpolate the supplied email into HTML
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The HTML response uses a fixed success/failure message and applies `escapeForHtmlAttr` to the configured `SITE_URL` link; the caller-supplied email and token are not inserted into the response markup.
- **Assessment:** These request parameters cannot directly inject markup into this confirmation response.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1124 — Application-history retrieval requires the administrator password
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `getApplicationHistory` action compares `p.password` with `getAdminPassword()` and returns a wrong-password response before reading application or history rows.
- **Assessment:** The history endpoint is not exposed as an unauthenticated public lookup.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1125 — Application-history response caps the returned event list
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** After deduplication and sorting, `getApplicationHistory` returns `unique.slice(0,100)`.
- **Assessment:** A single response is limited to at most 100 history events, although the source still scans the underlying history sheets.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1126 — Admin-activity listing requires administrator authentication and caps output
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `listAdminActivity` checks the administrator password and iterates backward only while `rows.length < 100`.
- **Assessment:** The endpoint does not expose the activity log publicly and returns no more than 100 rows per request.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1127 — Blocklist listing requires administrator authentication and caps output
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `listBlocked` checks the administrator password and collects rows only while `rows.length < 300`.
- **Assessment:** The blocklist is not publicly readable through this action, and the response is capped at 300 records.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1128 — Blocklist creation allowlists record types and bounds the note field
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `addBlocked` accepts only `phone`, `email`, or `txn`, rejects an empty normalized value, and truncates the note to 200 characters before appending.
- **Assessment:** Arbitrary blocklist record types and unbounded note text are rejected before storage.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1129 — Blocklist add/remove operations have no visible shared lock
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `addBlocked` performs duplicate scan then append, while `removeBlocked` validates and deletes a row; neither branch acquires a ScriptLock around its read-modify-write sequence.
- **Assessment:** Concurrent administrator actions can race: duplicate additions may both pass the scan, and row-index deletion can target a shifted row if another removal occurs first.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1130 — Blocklist removal validates the requested row against current sheet bounds
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `removeBlocked` parses the requested row and rejects falsy values, rows before 2, and rows greater than `getLastRow()` before reading or deleting.
- **Assessment:** Header and out-of-range row numbers are rejected by this action.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.


### F-1131 — Old-application archiving targets only completed or cancelled applications
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `archiveOldApps_` skips records unless the application status is exactly `সম্পন্ন` or `বাতিল`.
- **Assessment:** Pending and in-progress applications are excluded from this archive operation.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1132 — Old-application archiving excludes payments still under verification or refund processing
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The archive selector skips rows whose payment status is `যাচাই হচ্ছে` or `ফেরত প্রক্রিয়াধীন`.
- **Assessment:** Applications with those two active payment states are not selected for personal-data archiving.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1133 — Each old-application archive run is capped at 80 records
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** Apply mode processes only `targets.slice(0, 80)` and returns the remaining count.
- **Assessment:** One execution cannot archive more than 80 selected records; further work requires another run.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1134 — Archive operation copies the original application row to Trash before clearing fields
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** For each selected row, `moveToTrash_("application_archive", row, rv)` is called before the Main-sheet fields are cleared.
- **Assessment:** The full original row is first copied into the Trash archive path, providing a recovery copy before the visible personal fields are removed.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1135 — Archive operation retains the Main-sheet row while clearing selected personal-data columns
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The operation labels the existing row `আর্কাইভ করা আবেদন`, clears columns 3–14, 17–18, and 25, and does not call `deleteRow`.
- **Assessment:** The row remains in place for record continuity while selected personal fields are cleared; this does not establish that every possible personal-data field is erased.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1136 — Old-application archive action requires admin password and a ScriptLock
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `archiveOldApps` action checks `p.password` against `getAdminPassword()`, obtains the project ScriptLock, waits up to 20 seconds, and releases it in `finally`.
- **Assessment:** The archive operation is authenticated and serialized against other code paths using the same project lock.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1137 — Google-index checker accepts only normalized short slugs and caps each request at 25
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `checkGoogleIndex` lowercases each supplied comma-separated slug, removes non-alphanumeric characters, truncates each to eight characters, filters empty values, and slices the list to 25.
- **Assessment:** Arbitrary caller-supplied URLs are not forwarded; the checker receives URLs constructed under the fixed site path, with at most 25 normalized slug entries.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1138 — Google-index checker proceeds with shared status update even when lock acquisition fails
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `checkGoogleIndex` branch catches and ignores an error from `cLock.waitLock(20000)`, then continues reading and writing the shared `GOOGLE_STATUS` property and later attempts to release the lock.
- **Assessment:** If lock acquisition fails, concurrent executions can perform overlapping read-modify-write updates and overwrite one another's status changes. The operation should stop or fail closed when the lock is not acquired.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.


### F-1139 — Manual Google-index status updates are not serialized with concurrent writers
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The authenticated `setGoogleStatus` branch reads the complete `GOOGLE_STATUS` property, changes one slug, and writes the whole map without acquiring a ScriptLock.
- **Assessment:** Concurrent manual updates, or a manual update racing with `checkGoogleIndex`, can overwrite another execution's changes. Use a shared lock around the complete read-modify-write sequence.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1140 — Failed payment-verification email has no automatic retry path
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `updatePaymentStatus` sends the applicant email only when the new status is `ভেরিফাইড` and the previous status was not `ভেরিফাইড`. Email errors are logged, but the payment status remains verified; repeating the same status skips the email branch.
- **Assessment:** A quota failure, invalid/missing email, or transient send error can leave the applicant without the verification email, with no retry through the same action. A separate retry mechanism or delivery-state flag is needed.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1141 — Search-report refresh can bypass the six-hour cache without a visible refresh limit
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** Authenticated `getSearchReport` skips the cached result whenever `fresh=1`; no action-specific rate limit or cooldown is visible before the external checker request.
- **Assessment:** Repeated forced refreshes can generate repeated outbound checker/Search Console requests and consume execution or external API quota. Consider a bounded refresh interval even for authenticated requests.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1142 — Search-report payload has no visible upper bound before caching and returning
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `getSearchReport` checks only that `sr.queries` is an array, then serializes and caches the entire `sr` object and returns it without a visible item-count or payload-size cap.
- **Assessment:** An unexpectedly large checker response can exceed cache item limits or increase Apps Script response size and execution cost. Validate and cap the report fields before caching/returning.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1143 — Unrecognized Google-index verdict can erase a previously indexed marker
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** In `checkGoogleIndex`, every result without an `error` increments the success count; only verdict `PASS` sets `indexed`, while any other verdict removes an existing `indexed` entry.
- **Assessment:** A malformed or newly introduced verdict value is treated like a confirmed non-indexed result and can erase a valid saved marker. Explicitly allowlist recognized verdicts and preserve state for unknown values.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1144 — Google-index checker reports overall success even when individual URL checks fail
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `checkGoogleIndex` loop records per-URL errors in `cErr`, but the final response always sets `success:true` after a successful top-level checker response, even when some URL results contain errors or are missing.
- **Assessment:** The admin UI may interpret a partial or empty check as a fully successful run. Return an explicit partial/failure state and distinguish checked, failed, and missing results.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.


### F-1145 — Invalid Google-index state silently deletes an existing marker
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** In `setGoogleStatus`, only `indexed` and `submitted` are stored; every other nonempty state falls through to `delete gMap[gSlug]` and the endpoint still returns success.
- **Assessment:** A malformed or unexpected state value can silently erase a valid indexed/submitted marker instead of rejecting the request. Reject unknown states explicitly and reserve deletion for a distinct intentional action.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1146 — Empty Google-index batch still calls the external checker
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `checkGoogleIndex` converts the supplied slug string to `cSlugs` and caps it, but does not reject an empty result before building an empty URL list and calling `CHECKER_URL`.
- **Assessment:** Empty or fully-invalid input can still consume an external request and Apps Script execution without checking any page. Reject empty batches before the fetch.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1147 — Trash restoration of an app does not check for an existing app ID
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** In `restoreTrash`, the application branch validates its ID and checks for an existing Main-sheet ID, but the `type === "app"` branch directly appends `sanitizeRow(payload)` to the Apps sheet without checking whether the app ID in column 1 already exists.
- **Assessment:** Restoring an app after another record with the same ID has been created can introduce duplicate IDs; lookup and share-preview code may then resolve the first matching row unpredictably. Validate the app ID and reject duplicates under the existing lock.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1148 — Backup CSV preview reads and parses the entire file without a size or row cap
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `inspectBackupSheet_` calls `getBlob().getDataAsString("UTF-8")`, then `csvParse_` and computes the maximum column count across every row; no file-size, row-count, or preview limit is applied before loading and parsing.
- **Assessment:** A very large or unexpectedly expanded backup CSV can consume substantial memory and execution time during an admin preview. Apply a safe size bound or stream/limit preview processing.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1149 — Follow-up date validation accepts calendar dates that JavaScript normalizes
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `updateFollowup` constructs `new Date(raw)` and checks only for an invalid timestamp and year range; it does not round-trip-check the supplied calendar components.
- **Assessment:** Inputs such as an impossible day-of-month may be normalized by the Date parser into a different valid date and then stored, rather than rejected. Parse the expected date format strictly and compare the resulting components.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1150 — Admin status-message listing has no result cap or pagination
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** Authenticated `getStatusMessages` reads all rows from the Status Notes sheet and builds a complete in-memory map of every ID/message pair; no maximum or pagination is visible.
- **Assessment:** As status notes accumulate, each admin load can return an increasingly large payload and scan the entire sheet. Add pagination or a bounded recent-record view.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1151 — Restoring an app does not invalidate the public-app cache
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `restoreTrash` app branch appends the restored row and logs the action, then removes the Trash row; unlike app create/edit/visibility handlers, it does not clear `cache_getPublicApps`.
- **Assessment:** The restored app may remain absent from the public app list until the existing cache expires, creating inconsistent results immediately after a successful restore. Clear the public-app cache after the append.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.


### F-1152 — Backup folder listing caps the returned folder names
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The authenticated `listBackups` action sorts the Drive folder names and returns only `bl.slice(0, 30)`.
- **Assessment:** The admin response is bounded to at most 30 backup names even if the Drive folder contains more.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1153 — Backup preview restricts sheet selection to a fixed allowlist
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `backupSheetFile_` accepts only Main, Posts, Reviews, Comments, Subscribers, Visits, AdminActivity, and Trash before looking up the CSV.
- **Assessment:** The preview helper does not accept arbitrary caller-supplied sheet names or use them as unrestricted Drive file selectors.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1154 — Backup preview endpoint requires administrator authentication
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `previewBackupSheet` action compares the supplied password with `getAdminPassword()` before calling `inspectBackupSheet_`.
- **Assessment:** Backup CSV contents and metadata are not returned through this action to an unauthenticated caller.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1155 — Backup preview helper performs read-only file inspection
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `inspectBackupSheet_` locates the allowlisted CSV, reads its blob as UTF-8, parses it, and returns row/column/header metadata; the helper contains no Drive write, sheet write, or file mutation call.
- **Assessment:** The preview operation itself does not alter the backup file or the live spreadsheet.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1156 — Backup restore endpoint authenticates and allowlists the destination dataset
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `restoreBackupSheet` checks the administrator password, validates the backup folder name against a fixed pattern, and accepts only the eight known sheet names before calling the restore helper.
- **Assessment:** Arbitrary folder names and arbitrary sheet names are rejected at the action boundary.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1157 — Backup restore writes into a new staging tab with text formatting
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `restoreBackupSheet_` creates a new `Restore_<sheet>_<timestamp>` tab and sets the destination range number format to `@` before writing CSV values.
- **Assessment:** This path stages restored data in a separate tab rather than overwriting the source sheet, and text formatting reduces the chance that imported strings are interpreted as spreadsheet formulas. This does not validate the CSV schema.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1158 — Backup restore writes staged rows in bounded 500-row chunks
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The restore helper iterates through the parsed rows in increments of 500 and writes each chunk with `setValues`.
- **Assessment:** The write operation is divided into bounded batches rather than issuing one spreadsheet write for the entire dataset. This does not impose an overall file or row-count limit.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1159 — Daily backup pruning occurs only after the new backup verifies successfully
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `dailySiteBackup` calls `verifyBackupFolder_` after creating a new backup and invokes `pruneOldBackups_(4)` only when `check.verified === true`; otherwise it logs a verification error and retains old backups.
- **Assessment:** A newly created but unverified backup does not trigger deletion of older backup folders through this daily path.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1160 — Manual backup creation action requires administrator authentication
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `backupNow` action compares the supplied password with `getAdminPassword()` before calling `createSiteBackup_()`.
- **Assessment:** The manual backup-creation action is not available through this endpoint without administrator authentication.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1161 — Daily-backup trigger setup action requires administrator authentication
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `setupDailyBackup` action checks the administrator password before calling `setupDailyBackupTrigger_()` and recording the setup activity.
- **Assessment:** A caller cannot enable or replace the daily-backup trigger through this action without administrator authentication.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.


### F-1162 — Manual static-sync start guard is not an atomic lock
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `adminSyncAll` reads `SYNC_RUNNING`, checks whether it is recent, and then separately writes a timestamp; the check-and-set sequence is not protected by ScriptLock or another atomic lock.
- **Assessment:** Two near-simultaneous authenticated requests can both pass the check and start overlapping sync runs. Use an atomic lock or a compare-and-set style guard.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1163 — Snapshot publication reports success when the follow-up static sync throws
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** After `publishSnapshotToGithub_` succeeds, the `publishSnapshot` action wraps `syncStaticPages_` in a catch that ignores the exception; `pend` remains zero and the endpoint returns `success:true`.
- **Assessment:** The caller can receive a successful result even though the static-page sync threw an error. Return a partial-success or warning state when the follow-up sync fails.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1164 — Deferred sync suppresses publication and page-sync exceptions
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `runDeferredSync_` catches and ignores exceptions from both `publishSnapshotToGithub_` and `syncStaticPages_`; if sync throws, `pending` remains zero and the later retry-chain condition does not schedule another attempt.
- **Assessment:** A transient failure can end the deferred chain without a visible retry or recorded failure state. Preserve error status and schedule a bounded retry.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1165 — Backup verification checks file size and SHA-256 for every manifest entry
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `verifyBackupFolder_` iterates over `manifest.files`, finds each named file, reads its bytes, computes SHA-256, and marks the entry mismatched if either its size or digest differs from the manifest.
- **Assessment:** The verifier checks integrity of listed payload files, including non-CSV backup artifacts, rather than checking only that CSV files exist.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1166 — Restore verifies the selected CSV against its manifest before parsing
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `restoreBackupSheet_` finds the manifest record for the selected CSV and compares both recorded size and SHA-256 with the actual file before calling `csvParse_`; mismatch stops the restore.
- **Assessment:** For manifest-backed backups, the selected CSV is integrity-checked before its contents are parsed or staged.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.


### F-1167 — Manual full-sync action suppresses snapshot publication failure
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** In `adminSyncAll`, `publishSnapshotToGithub_()` is wrapped in an empty catch; execution then continues into `syncStaticPages_()`, and the final response can be `success:true` if that later sync reports no error.
- **Assessment:** The action can report a successful full sync even when the snapshot publication step failed. Preserve and report the publication error separately from page-sync status.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1168 — Skipped duplicate backup refreshes the last-backup timestamp without creating a backup
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** When `createSiteBackup_({skipIfSame:true})` finds the stored `BACKUP_FP` unchanged, it sets `BACKUP_LAST` to the current time and returns `{skipped:true, folderName:"", files:[]}` without creating a Drive backup folder.
- **Assessment:** A health display using `BACKUP_LAST` can show a recent backup time even though no new backup artifact was created at that time. Distinguish “last checked/unchanged” from “last backup actually created.”
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.


### F-1169 — Weekly digest limits the number of newly featured posts
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `sendWeeklyDigest` filters eligible posts to those dated within seven days and applies `.slice(0, 10)` before building the email.
- **Assessment:** One digest email cannot include an unbounded number of post entries through this selection path.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1170 — Weekly digest deduplicates subscriber email addresses
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `sendWeeklyDigest` normalizes each address to lowercase and trimmed text, checks a per-run `seen` map, and marks an address seen before attempting delivery.
- **Assessment:** Duplicate rows with the same normalized address are not intentionally sent duplicate copies during one digest run.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1171 — Weekly digest excludes explicitly pending subscribers
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The digest loop skips a subscriber row when its status column equals `pending`.
- **Assessment:** Explicitly pending subscription records are excluded from this weekly email path.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1172 — Weekly digest reserves a margin from the reported daily email quota
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `sendWeeklyDigest` sets its send-loop ceiling to `MailApp.getRemainingDailyQuota() - 5`; if quota lookup throws, it uses a fallback ceiling of 50.
- **Assessment:** When quota lookup succeeds, the digest intentionally stops five messages below the reported remaining quota. This does not guarantee delivery or account for other concurrent mail senders.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1173 — Weekly report is addressed to the configured administrator email
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `sendWeeklyReport` calls `MailApp.sendEmail(ADMIN_EMAIL, ...)`; it does not derive the recipient from request parameters or subscriber rows.
- **Assessment:** The report recipient is fixed by the server-side administrator email configuration in this function.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1174 — Application-source analytics endpoint requires administrator authentication
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `appSources` action compares `p.password` with `getAdminPassword()` and returns a wrong-password response before reading the Main or Posts sheets.
- **Assessment:** The analytics aggregation is not exposed through this action without the administrator password.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1175 — Application-source analytics response caps its ranked list at 30 entries
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** After aggregating source counts and sorting them descending, `appSources` applies `.slice(0, 30)` to the returned list.
- **Assessment:** The response list is capped at 30 source entries, although the aggregation still scans the source column and Posts sheet.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1176 — Alert checker silently skips static-page backlog detection when its hash map is unavailable
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `checkAlerts` catches JSON parsing errors for `SG_HASHES` and sets `hashes` to null; the pending-page calculation and `PENDING_SINCE` handling run only inside `if (hashes)`.
- **Assessment:** If the property is absent or malformed, this check produces no backlog alert and does not report that the comparison data is unavailable. Emit a separate diagnostic when the hash map cannot be loaded.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.


### F-1177 — Failed GitHub ZIP export can be suppressed by the unchanged-backup fingerprint
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** In `createSiteBackup_`, the GitHub `/zipball` export is attempted inside a catch that ignores failures; a ZIP is added only when the response code is 200. The function then proceeds to write the manifest and saves `BACKUP_FP` regardless of whether the ZIP was created. On a later daily run, an unchanged fingerprint returns early with `skipped:true`, so the failed ZIP export is not retried until the fingerprint changes.
- **Assessment:** A backup may be treated as current even though its GitHub site-files ZIP is absent, and the missing export may persist across unchanged daily runs. Track optional export failures separately or include export success in the fingerprint/skip decision.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.


### F-1178 — Review-request email deduplication is not atomic with sending
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `maybeSendReviewRequest` reads `REVIEW_SENT_<appId>`, returns only when that property already exists, sends the email, and writes the property afterward. The caller invokes this helper after releasing the application-status ScriptLock.
- **Assessment:** Two concurrent status-update requests for the same application can both observe the flag as absent before either writes it, then both send a review-request email. The flag reduces ordinary repeat sends but does not provide atomic exactly-once behavior. Protect the check/send reservation with a lock or use an atomic reservation state with a recoverable send result.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.


### F-1179 — Reapplying an unchanged application status still sends another push notification
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `updateStatus` path writes the requested status without comparing it to the existing status, then unconditionally calls `sendStatusPushNotification` after releasing the lock. The `bulkUpdateStatus` path likewise writes the selected status for every requested application and subsequently calls the push helper for every collected row.
- **Assessment:** Repeating an update with the status already stored can send another status-change push even though no state transition occurred. This can create confusing or duplicate notifications for applicants. Compare old and new status and notify only when a real transition occurs.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.


### F-1180 — Payment-verification email is gated on a real transition and validated recipient
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The payment-status handler reads the prior payment status while holding the ScriptLock, writes the new allowlisted status, and releases the lock. It attempts the verification email only when the new status is `ভেরিফাইড` and the prior status was not already `ভেরিফাইড`. The destination is read from the application's email field and checked against a basic email pattern; sending is additionally gated by `mailQuotaOk_(30)`. Concurrent repeated updates are serialized around the prior-status read/write, so only the request that first transitions the row into `ভেরিফাইড` enters the email branch.
- **Assessment:** This is a useful duplicate-notification safeguard for payment verification. It does not guarantee email delivery; the handler returns `emailed:false` when the quota/validation gate is not met or sending fails.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.


### F-1181 — Activity/history log retention trimming is not serialized within the logger helpers
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `logAdminActivity_` appends a record, reads `getLastRow()`, and deletes excess rows above 1,001 without acquiring its own lock. `logApplicationHistory_` performs the same append/count/delete sequence with a 5,001-row ceiling and also has no internal lock. These helpers are invoked from multiple handlers, not all of which hold a common ScriptLock for the full logging operation.
- **Assessment:** Concurrent log writes can interleave with the retention row-count and delete operations. A stale row count can make a trim delete a row range calculated before another execution appended or trimmed, risking removal of newer log entries or inconsistent retention. The helpers also swallow exceptions, so a failed append/trim is not reported to the caller. Consider one shared lock around each append-and-trim sequence and observable failure handling.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.


### F-1182 — Revision listing reads the entire PostHistory sheet to return at most ten matching revisions
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The admin-only `listRevisions` handler reads rows 2 through `PostHistory.getLastRow()` across five columns into memory, then scans backward and stops collecting after ten entries whose post ID matches the requested ID. There is no visible upper bound on rows read or paging/cursor parameter in this handler.
- **Assessment:** The response is capped at ten revisions, but the read cost is not. As revision history grows, even a request for one post can read and transfer the entire history range internally, increasing Apps Script execution time and memory use and potentially causing the revision panel to fail under quota/runtime limits. Use bounded reverse-range batches or an indexed per-post revision lookup.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## Latest audit checkpoint
- Audited through **F-1182**.
- Latest batch: **0 PASS, 1 WARN, 0 FAIL**.
- Next check: **F-1183**.


### F-1183 — Link checker accepts arbitrary HTTP(S) destinations from its request payload
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The admin-only `checkLinks` action parses caller-supplied `p.urls`, takes the first eight values, and accepts any value beginning with `http://` or `https://`. It then makes server-side `UrlFetchApp.fetch` requests with redirects enabled; there is no visible host, IP-range, or destination allowlist.
- **Assessment:** If an administrator is induced to run the checker on attacker-controlled post links, the Apps Script server may be used to probe destinations beyond ordinary public websites, subject to Google UrlFetch network restrictions. Restrict checks to public destinations and reject loopback, private, link-local, and metadata-service addresses after resolving redirects where feasible.
- **Runtime status:** Static source review only; not runtime-tested.

### F-1184 — Post-image duplicate scan limits the number of post rows processed per request
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `scanPostImages` clamps the requested `limit` to a minimum of 1 and maximum of 60, then computes the end row from that bounded value before reading post rows.
- **Assessment:** A single request cannot process an unbounded number of post records; the client must continue with subsequent batches.
- **Runtime status:** Static source review only; not runtime-tested.

### F-1185 — Post-image duplicate scan rereads the complete image-hash index on every batch
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** For each `scanPostImages` request, after limiting post rows to at most 60, the handler reads all rows from row 2 through `ImageHash` sheet `getLastRow()` into memory to rebuild the `known` map. No row cap or paging is applied to this index read.
- **Assessment:** The post scan is batched, but the supporting hash-index read grows without bound and is repeated for every batch. As the index grows, repeated full reads can dominate execution time and memory. Use a bounded/indexed lookup or cache the index with a safe invalidation strategy.
- **Runtime status:** Static source review only; not runtime-tested.

### F-1186 — Question listing caps the response at 100 records
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The authenticated `listQuestions` handler scans backward and stops adding entries when `qs.length` reaches 100.
- **Assessment:** The response payload is limited to at most 100 question records, although the handler still reads the full source range before applying the output cap.
- **Runtime status:** Static source review only; not runtime-tested.

### F-1187 — Revenue calculation accepts a negative configured per-application fee
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** Both `getRevenue` and `getMonthlySummary` parse `FEE_PER_APPLICATION` as an integer and use 20 only when the parsed value is falsy. A negative integer remains truthy and is used directly in the revenue multiplication.
- **Assessment:** An accidental negative Script Property value can produce negative revenue totals and misleading monthly summaries. Validate the configured fee as a non-negative value within an explicit reasonable range before using it.
- **Runtime status:** Static source review only; not runtime-tested.

### F-1188 — Status-message listing reads and returns every stored status note without a result cap
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The admin-authenticated `getStatusMessages` action reads columns 1–2 from row 2 through the complete `StatusNotes` sheet and copies every nonempty ID/message pair into the response map. No pagination, row ceiling, or output cap is visible.
- **Assessment:** As status notes accumulate, one admin request can read and return the entire collection, increasing execution time and response size. Add bounded pagination or a capped result set.
- **Runtime status:** Static source review only; not runtime-tested.

### F-1189 — Status-message updates require administrator authentication and bound message length
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `setStatusMessage` checks the administrator password before mutation and trims/truncates the supplied message to 500 characters before writing. Its read-modify-write sequence is protected by a ScriptLock released in `finally`.
- **Assessment:** Unauthenticated callers cannot use this action to change status notes, and a single message value is bounded before storage.
- **Runtime status:** Static source review only; not runtime-tested.

### F-1190 — Link-check requests are capped at eight outbound URL attempts
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `checkLinks` handler applies `urls.slice(0, 8)` before mapping values to outbound fetch attempts.
- **Assessment:** One request cannot trigger more than eight URL fetch attempts, although the accepted destinations themselves are not restricted to a trusted host list (see F-1183).
- **Runtime status:** Static source review only; not runtime-tested.

## Latest audit checkpoint
- Audited through **F-1190**.
- Latest batch: **3 PASS, 5 WARN, 0 FAIL**.
- Next check: **F-1191**.


### F-1191 — Scheduled-post listing returns every future post with full content and no response cap
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The admin-authenticated `listScheduledPosts` action reads the complete Posts data range, filters future-dated non-draft entries, and adds each matching post's full content to the response. No maximum result count, paging parameter, or content truncation is visible.
- **Assessment:** A large scheduled-post queue can produce a large Apps Script read and response payload, potentially causing slow admin loading or execution/response limits. Return a bounded page and avoid sending full post bodies when the listing only needs titles and scheduling metadata.
- **Runtime status:** Static source review only; not runtime-tested.

### F-1192 — Bulk privacy-lock operation suppresses per-file permission failures and reports success
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The admin-authenticated `lockOldUploads` action iterates files in both designated upload-folder names, but each `setSharing(Access.PRIVATE, Permission.NONE)` failure is caught and ignored. The response still returns `success:true` and only the count of successful changes; it does not report how many files failed or whether every file was processed.
- **Assessment:** The admin UI can report a successful operation even when some applicant images remain shared because permission changes failed. Track attempted, changed, and failed counts and return a partial-failure status so the remaining files can be reviewed and retried.
- **Runtime status:** Static source review only; not runtime-tested.

## Latest audit checkpoint
- Audited through **F-1192**.
- Latest batch: **0 PASS, 2 WARN, 0 FAIL**.
- Next check: **F-1193**.


### F-1193 — Question moderation mutates row indexes without a ScriptLock
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The admin-authenticated `questionAction` handler parses a caller-supplied sheet row, checks that it is within the current `Questions` sheet bounds, and then calls `deleteRow` or writes the status cell directly. No ScriptLock surrounds the bounds check and mutation.
- **Assessment:** Concurrent question deletions or other row insertions/deletions can shift row positions between validation and mutation, so an action may affect a different question than the administrator selected. Use a shared lock and preferably a stable question ID rather than a mutable row number.
- **Runtime status:** Static source review only; not runtime-tested.

## Latest audit checkpoint
- Audited through **F-1193**.
- Latest batch: **0 PASS, 1 WARN, 0 FAIL**.
- Next check: **F-1194**.


### F-1194 — Public reader-question submission has a server-side hourly cap and recent duplicate suppression
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The public `askQuestion` handler applies `globalRateLimited_("askq", 15, 3600)` before reading/writing the Questions sheet, limiting the project-wide bucket to 15 accepted attempts per 60-minute window (subject to the documented best-effort cache counter behavior). It also compares the submitted question against up to the latest 30 stored question texts and returns success without appending an exact trimmed duplicate.
- **Assessment:** The endpoint has server-side throttling and recent duplicate suppression; the browser's localStorage limit is not the sole control. The global cap is shared across visitors, not per visitor.
- **Runtime status:** Static source review only; not runtime-tested.

## Latest audit checkpoint
- Audited through **F-1194**.
- Latest batch: **1 PASS, 0 WARN, 0 FAIL**.
- Next check: **F-1195**.


### F-1195 — Public question-submission quota is shared by every visitor
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The public `askQuestion` handler calls `globalRateLimited_("askq", 15, 3600)`. The helper uses ScriptCache and constructs its key only from the action name and time bucket; it does not include a visitor, session, or post identifier.
- **Assessment:** The 15-per-hour allowance is project-wide. A single visitor or automated source can consume the shared allowance and prevent unrelated readers from submitting questions until the next bucket. Consider a per-visitor limit plus a separate higher global abuse ceiling. The existing cache counter is best-effort and can race, as separately documented in earlier audit findings.
- **Runtime status:** Static source review only; not runtime-tested.

## Latest audit checkpoint
- Audited through **F-1195**.
- Latest batch: **0 PASS, 1 WARN, 0 FAIL**.
- Next check: **F-1196**.


### F-1196 — Visit tracking reports success even when throttled or persistence fails
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** In the public `trackVisit` handler, a rate-limited request throws inside each of two separate `try` blocks; both errors are swallowed. Failures while incrementing `VISITOR_COUNT` or appending/trimming the Visits sheet are also swallowed. Regardless of those outcomes, the handler ends with `jsonOut({success: true, id: newVisitId})`; when logging is skipped or fails, the ID remains an empty string.
- **Assessment:** The caller receives a success response even when the visit was not counted or logged (including rate-limited requests). This can make client-side status and monitoring misleading and hides persistent tracking failures. Return an explicit throttled/partial-failure result and distinguish property count from sheet-log outcome.
- **Runtime status:** Static source review only; not runtime-tested.

## Latest audit checkpoint
- Audited through **F-1196**.
- Latest batch: **0 PASS, 1 WARN, 0 FAIL**.
- Next check: **F-1197**.


### F-1197 — Visit counter proceeds after failing to acquire its ScriptLock
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** In the public `trackVisit` handler, `visitLock` is assigned the ScriptLock object and `visitLock.tryLock(3000)` is called, but its boolean return value is ignored. The code then reads and increments `VISITOR_COUNT` even when the lock was not acquired; the later cleanup attempts to release the lock regardless.
- **Assessment:** Under contention, an execution that times out waiting for the lock can still perform the read-modify-write counter update concurrently with another execution. This can lose increments and defeats the intended serialization. Check the `tryLock` result and skip or retry the property update when acquisition fails.
- **Runtime status:** Static source review only; not runtime-tested.

## Latest audit checkpoint
- Audited through **F-1197**.
- Latest batch: **0 PASS, 1 WARN, 0 FAIL**.
- Next check: **F-1198**.


### F-1198 — A malformed visit timestamp can abort the entire analytics response
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** In the admin `getVisitStats` aggregation loop, each nonempty timestamp cell is converted with `r[0] instanceof Date ? r[0] : new Date(r[0])`. The resulting `ts` is immediately passed to `Utilities.formatDate(ts, tz, "yyyy-MM-dd")` and later used for time arithmetic; no validity check (such as `isNaN(ts.getTime())`) appears before these operations. The recent-visits loop similarly formats the parsed timestamp without validation.
- **Assessment:** A malformed nonempty timestamp in the Visits sheet can cause date formatting/aggregation to throw and prevent the complete cached analytics response, rather than skipping or reporting the bad row. Validate timestamps and isolate invalid records so one damaged row cannot disable the dashboard.
- **Runtime status:** Static source review only; not runtime-tested.

## Latest audit checkpoint
- Audited through **F-1198**.
- Latest batch: **0 PASS, 1 WARN, 0 FAIL**.
- Next check: **F-1199**.


### F-1199 — Future-dated visits inflate live and hourly analytics
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** In the admin `getVisitStats` loop, the hourly chart includes a record whenever `now.getTime() - ts.getTime() <= 30 * 24 * 60 * 60 * 1000`, without requiring the difference to be nonnegative. The `liveNowCount` similarly increments whenever the difference is at most five minutes, also without a lower bound. A timestamp later than the current time therefore satisfies both conditions.
- **Assessment:** A future-dated Visits row can be counted as a current live visitor and included in the last-30-days hourly distribution. This distorts dashboard metrics if a timestamp is accidentally or maliciously set ahead. Require timestamps to be no later than now (with a small documented clock-skew tolerance) and within the intended lower time bound.
- **Runtime status:** Static source review only; not runtime-tested.

## Latest audit checkpoint
- Audited through **F-1199**.
- Latest batch: **0 PASS, 1 WARN, 0 FAIL**.
- Next check: **F-1200**.

### F-1200 — Unvalidated client device labels are counted as desktop visits
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The public `trackVisit` handler accepts `p.device`, applies markup stripping and a 30-character length cap, but does not restrict the value to a known device enum. In admin `getVisitStats`, only exact values `মোবাইল` and `ট্যাবলেট` increment their respective counters; every other value falls through to `desktopCount`.
- **Assessment:** A caller can submit arbitrary device labels (including empty/unknown values) and have them counted as desktop traffic. This can distort device analytics without requiring access to the admin endpoint. Validate against a small server-side allowlist and classify unknown values separately or reject them.
- **Runtime status:** Static source review only; not runtime-tested.

## Latest audit checkpoint
- Audited through **F-1200**.
- Latest batch: **0 PASS, 1 WARN, 0 FAIL**.
- Next check: **F-1201**.

### F-1201 — Concurrent duration updates can overwrite a larger visit duration
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The public `trackDuration` handler finds a visit row, reads its current DurationSec cell, and writes the submitted value only when it is larger. This read-compare-write sequence has no ScriptLock or other atomic update around the cell. Two concurrent requests can both read the same previous value and then write in reverse order, allowing the smaller submitted duration to overwrite the larger one.
- **Assessment:** Visit duration can be underreported under concurrent page-exit/background requests. Serialize the read-compare-write operation (or use a monotonic update mechanism) and keep the existing 4-hour input cap.
- **Runtime status:** Static source review only; not runtime-tested.

## Latest audit checkpoint
- Audited through **F-1201**.
- Latest batch: **0 PASS, 1 WARN, 0 FAIL**.
- Next check: **F-1202**.

### F-1202 — Public visit duration updates have no endpoint-specific rate limit
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The public `trackDuration` handler accepts a syntactically valid eight-character hexadecimal visit ID, clamps the submitted duration to four hours, searches the latest 400 Visits rows, and may write the DurationSec cell. Unlike `trackVisit`, the handler contains no call to `globalRateLimited_` or another visible request limiter.
- **Assessment:** Repeated requests can make the endpoint repeatedly read the Visits ID range and perform writes for a known visit ID, creating avoidable Apps Script/Sheets workload. Add a modest per-visit or per-client limit while preserving legitimate final duration updates.
- **Runtime status:** Static source review only; not runtime-tested.

## Latest audit checkpoint
- Audited through **F-1202**.
- Latest batch: **0 PASS, 1 WARN, 0 FAIL**.
- Next check: **F-1203**.

### F-1203 — Registration evidence uploads validate file content and size
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `validateUpload_` checks the supplied MIME type against the endpoint allowlist, strips the optional data-URL prefix, validates the Base64 character set, decodes the payload, enforces the decoded-byte limit, and calls `sniffImageType_` to confirm the actual file signature is an allowed image type before returning the upload bytes. Registration screenshot and applicant-photo paths use this helper with 5 MiB limits and explicit image allowlists.
- **Assessment:** This registration upload path does not rely on the client MIME label alone and applies both content-type and decoded-size checks before Drive file creation. This PASS applies only to these registration evidence uploads; separate post-media upload paths require their own review.
- **Runtime status:** Static source review only; not runtime-tested.

## Latest audit checkpoint
- Audited through **F-1203**.
- Latest batch: **1 PASS, 0 WARN, 0 FAIL**.
- Next check: **F-1204**.


### F-1204 — Public CAPTCHA challenge issuance has no endpoint-specific rate limit
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The public `doGet_internal` route returns `issueCaptcha_()` for `action=getCaptcha`. `issueCaptcha_` generates two digits, a UUID nonce, a timestamp, and an HMAC-signed token, but neither the route nor the helper calls `globalRateLimited_` or another request limiter. Later CAPTCHA verification/consumption protects protected submissions, but does not limit challenge-generation requests.
- **Assessment:** An unauthenticated caller can repeatedly request fresh challenges and consume Apps Script executions/HMAC work without needing to submit a form. The per-request work is small and this does not bypass CAPTCHA validation, so this is a resource-abuse/availability concern rather than an authentication bypass. Consider a modest issuance throttle that does not block normal visitors.
- **Runtime status:** Static source review only; not runtime-tested.

## Latest audit checkpoint
- Audited through **F-1204**.
- Latest batch: **0 PASS, 1 WARN, 0 FAIL**.
- Next check: **F-1205**.


### F-1205 — Candidate V6 whole-file JavaScript syntax validation
- **Result:** PASS
- **Scope:** Final whole-file static validation of the supplied Candidate V6 Apps Script source; this is a source-integrity check, not a security guarantee.
- **Evidence:** The complete 5,209-line source file was copied unchanged to a temporary `.js` path and parsed with Node.js `--check`. The parser completed successfully with no syntax errors. The source inventory contains 197 top-level function declarations.
- **Assessment:** The supplied source is syntactically parseable as JavaScript. Apps Script service availability, deployment configuration, permissions, live Google Sheets/Drive behavior, and runtime security were not exercised by this check.
- **Runtime status:** Static source review only; not runtime-tested.

## Candidate V6 static-audit completion
- Whole-file static review checkpoint: **F-1205**.
- Latest closing batch (F-1204–F-1205): **1 PASS, 1 WARN, 0 FAIL**.
- Open item: **F-1204** — public CAPTCHA challenge issuance has no endpoint-specific rate limit.
- Next check: **None — this whole-file static-review pass is closed.**
- This closure does not mean every possible runtime or deployment issue is ruled out; live testing remains separate.


### F-1206 — Frontend explicitly handles CAPTCHA issuance throttling
- **Result:** PASS
- **Scope:** Isolated security-fix branch; static review of the public application form and receipt-lookup CAPTCHA flows.
- **Evidence:** The updated `requestServerCaptcha` handler recognizes `captcha_rate_limited` and displays a retry-later message without invoking the browser-generated fallback. The receipt-lookup CAPTCHA refresh path recognizes the same response and displays a clear retry message. Existing successful signed-token handling remains in place.
- **Assessment:** The new backend throttle response is surfaced to both reviewed frontend flows; a throttled response is not mistaken for a valid signed challenge.
- **Runtime status:** Static source review and JavaScript parse check only; browser interaction not runtime-tested.

### F-1207 — CAPTCHA issuance throttle inherits a best-effort, non-atomic counter
- **Result:** WARN
- **Scope:** Isolated security-fix branch; static review of `globalRateLimited_` reused by the new `getCaptcha` guard.
- **Evidence:** The helper performs CacheService `get` followed by `put` without a lock or atomic increment. Its own comment documents that simultaneous requests can race. Two or more concurrent requests may read the same count and overwrite one another, so the configured 120-per-bucket threshold is a best-effort ceiling rather than a strict hard limit. The helper also uses fixed time buckets, so requests around a bucket boundary can be split between adjacent counters.
- **Assessment:** The change materially reduces ordinary repeated challenge issuance, but it should not be described as a strict concurrency-safe quota. A stricter limiter would need a separately assessed atomic reservation design and its lock-contention trade-offs.
- **Runtime status:** Static source review only; CacheService concurrency behavior not runtime-tested.

## Latest remediation checkpoint
- Reviewed remediation branch: `security/f-1204-captcha-rate-limit-2026-12-27`.
- F-1204 mitigation implemented in isolated candidate; F-1206 PASS; F-1207 WARN remains open.
- Production Apps Script, Google Sheets, GitHub Pages default branch, and deployment remain unchanged.
- Next check: evaluate a concurrency-safe CAPTCHA reservation design without changing production.


### F-1208 — CAPTCHA issuance reservation serializes rolling-window updates
- **Result:** PASS
- **Scope:** Isolated remediation candidate; static review of the replacement `reserveCaptchaIssue_` guard.
- **Evidence:** The new reservation acquires `LockService.getScriptLock()` before reading, filtering, checking, and writing the shared CacheService timestamp list. Concurrent CAPTCHA issuance calls therefore cannot both reserve against the same stale list while the lock is held. The implementation enforces a rolling 60-second window with a 120-issuance ceiling while the cache state is retained. Lock acquisition, cache access, or state parsing failure rejects issuance (fail-closed).
- **Assessment:** This removes the earlier non-atomic get/put race in the CAPTCHA limiter's critical section and avoids fixed-bucket boundary bursts. The lock is released in `finally`.
- **Runtime status:** Static source review and whole-file JavaScript parse check only; Apps Script lock/cache concurrency not runtime-tested.

### F-1209 — CAPTCHA rolling-window state depends on evictable ScriptCache and a project-wide lock
- **Result:** WARN
- **Scope:** Isolated remediation candidate; operational trade-off review of `reserveCaptchaIssue_`.
- **Evidence:** The timestamp list is stored in ScriptCache with a 65-second TTL. Apps Script cache entries may be evicted before their requested expiration, which can reset the rolling count early. `LockService.getScriptLock()` is shared across the Apps Script project; static inspection found 35 ScriptLock acquisition sites in this candidate, including long-running admin mutations and existing CAPTCHA/receipt operations. These can contend with CAPTCHA issuance; its 3-second lock timeout fails closed and temporarily rejects a legitimate CAPTCHA request.
- **Assessment:** The reservation is concurrency-safe while the cache entry remains available, but it is not a durable, absolute quota. Monitor lock contention and user-facing throttle errors before production use. A durable property/sheet-backed counter would add write quotas/latency and should be evaluated separately rather than assumed safer.
- **Runtime status:** Static source review only; cache eviction, lock contention, and live traffic behavior not tested.

## Latest remediation checkpoint
- CAPTCHA limiter updated from non-atomic fixed buckets to a lock-protected rolling 60-second reservation (120 requests).
- F-1208 PASS; F-1209 WARN remains open.
- Updated candidate whole-file JavaScript parse check: PASS.
- Production Apps Script, Google Sheets, GitHub Pages default branch, and deployment remain unchanged.
- Next check: review remaining ScriptLock interactions and prepare a non-production runtime test plan.


### F-1210 — Project-wide ScriptLock contention requires isolated runtime validation
- **Result:** WARN
- **Scope:** Static review of all ScriptLock acquisition sites in the isolated candidate and preparation of a non-production runtime test plan.
- **Evidence:** The candidate contains 35 `LockService.getScriptLock()` acquisition sites: 27 use `waitLock` (including waits up to 20 seconds in the inspected source), and 8 use `tryLock`. CAPTCHA issuance now adds another 3-second `tryLock` on this same project-wide lock. Concurrent admin mutations, scheduled publishing, registration, receipt checks, CAPTCHA verification, and other lock-using routes may delay or reject CAPTCHA issuance.
- **Assessment:** Do not claim production readiness based on static checks. A separate test project and deployment are required to measure concurrent issuance, lock timeouts, CAPTCHA success/replay rejection, and impact on unrelated lock-using actions. A detailed test plan was added at `security-fixes/CAPTCHA-rate-limit-runtime-test-plan.md`.
- **Runtime status:** Not performed. No test project or deployment was created; production remains untouched.

## Latest remediation checkpoint
- F-1208 PASS: lock-protected rolling-window reservation by static inspection.
- F-1209 WARN: ScriptCache eviction can reset limiter state early.
- F-1210 WARN: shared ScriptLock contention needs isolated runtime testing.
- Added a reproducible non-production runtime test plan; no live tests were claimed.
- No production Apps Script, Google Sheets, GitHub Pages default branch, or deployment was changed.


### F-1211 — Isolated CAPTCHA reservation test harness prepared
- **Result:** PASS (static review only)
- **Scope:** New standalone test harness and setup guide; no application or production resources.
- **Evidence:** The harness defines only test-prefixed functions, uses a dedicated test cache key, has no `doGet`/`doPost` endpoint, and contains no Sheets, Drive, Gmail, Mail, UrlFetch, or trigger operations. It provides reset, sequential 125-attempt, concurrent 40-attempt batch, and state-inspection functions. JavaScript parse check: PASS. External-service reference scan: PASS — no executable calls found; `UrlFetchApp` appears only in a safety comment.
- **Assessment:** Safe to copy into a brand-new standalone Apps Script test project with no production properties or integrations. The harness does not reproduce the full application's lock contention or verify signed CAPTCHA flows.
- **Runtime status:** Not run. User-side execution in a separate test project is still required; no Apps Script project or deployment was created by this audit.


### F-1212 — CI checks are not attached to the latest branch head
- **Result:** WARN
- **Evidence:** Latest PR head at review time is `8b6b73da0938a32a5583b644cbf5a5959e912dc1`. The Actions runs visible for this branch were created against earlier head `cdcda60104bd1c22ad2b6cac8c84f7f9025763db`: Site safety checks = SUCCESS, Workflow security policy = SUCCESS, PR #224 workflow = SUCCESS, Lighthouse performance audit = IN PROGRESS. A query for workflow runs attached directly to the latest head returned none.
- **Assessment:** These earlier checks cannot be represented as validation of the latest commit, which includes the F-1211 harness/audit updates. Wait for or trigger CI on the current head and verify the resulting run SHA before treating PR checks as current. The latest PR metadata reports open, Draft, unmerged, and mergeable.
- **Runtime status:** No production changes; no deployment.


### F-1213 — CI workflow trigger correction verified on PR #224
- **Result:** PASS
- **Scope:** Added the audit PR base branch to the pull_request branch filters for `.github/workflows/site-validation.yml`, `.github/workflows/workflow-security.yml`, and `.github/workflows/lighthouse-performance.yml`.
- **Evidence:** On PR head `01df6325684180daaefd87f35115c229fc3f5421`, GitHub created two pull-request checks: `workflow-security` and `validate`. Both completed with conclusion `success`. Their associated workflow runs were also confirmed completed successfully.
- **Limitation:** No Lighthouse check was attached to that head at the time of verification; do not report Lighthouse as passed.
- **Safety:** PR #224 remains open, Draft, and unmerged. No production deployment, default-branch change, Apps Script deployment, or Google Sheets mutation was performed.
- **Next:** Confirm the latest head's check set after any further audit-log update; separately investigate why Lighthouse did not attach.


### F-1215 — Conditional legacy CAPTCHA path accepts partially numeric answers
- **Result:** WARN (superseded by F-1216 candidate remediation)
- **Scope:** Candidate V6 Apps Script static source review; conditional compatibility path in `checkCaptcha_`.
- **Evidence:** When `CAPTCHA_LEGACY=on` and no signed `captchaToken` is supplied, the legacy helper compared the answer using `parseInt()`, accepting a valid numeric prefix followed by nonnumeric characters. The legacy branch also lacks the signed nonce and one-time-use marker.
- **Runtime/configuration status:** Static source review only. The live Apps Script property was not inspected; this is not evidence that the legacy mode is enabled in production.
- **Resolution reference:** F-1216 adds strict complete-string validation in the isolated candidate branch. CI/runtime verification remains pending; no production source was changed.

### F-1216 — Final remediation batch 1: CAPTCHA input and visit analytics integrity
- **Result:** PASS (static patch review; CI/runtime verification pending)
- **Branch:** `audit/final-remediation-batch-2026-12-27`
- **Commit:** `d52e1660d43020a50f6990abfb52238ef9ddc5e1`
- **Changes in isolated candidate source only:**
  - F-1215: Legacy CAPTCHA compatibility path now validates the complete challenge operands and answer as decimal digits before numeric comparison; malformed suffixes are rejected.
  - F-1197: Visitor property-counter read/modify/write now proceeds only after successful ScriptLock acquisition.
  - F-1200: Device labels are allowlisted; unknown values are stored as `অজানা` and no longer counted as desktop.
  - F-1201: Visit-duration read/compare/write is serialized with ScriptLock.
  - F-1202: Visit-duration updates receive a per-visit rolling bucket guard (8 requests per 60 seconds).
  - F-1198: Malformed timestamps are skipped in analytics aggregation and recent-visit formatting.
  - F-1199: Future-dated visits (beyond 60 seconds clock-skew tolerance) are skipped and excluded from hourly/live counts.
- **Scope/safety:** Only `security-fixes/Candidate-V6-CAPTCHA-rate-limit.gs` on the isolated branch was changed. No production Apps Script, Google Sheets, default branch, or deployment was changed.
- **Verification:** Source-diff review only at this checkpoint. GitHub CI has not yet been run against this commit; Apps Script runtime, CacheService, LockService, and Sheets concurrency remain untested. These findings are marked mitigated in the candidate, not certified as production-fixed.
- **Remaining caveats:** ScriptCache eviction and project-wide lock contention (F-1209/F-1210) remain operational trade-offs. The public visit counter may not increment when lock acquisition fails, while the visit row is still attempted separately.
- **Next:** Run the isolated PR validation checks, inspect the final diff, then prepare a consolidated closure report listing unresolved WARNs and runtime-only items.

## Finalization checkpoint
- Reviewed audit entries available in this log: **F-1119 through F-1215 (97 entries)**.
- Historical entry counts: **48 PASS, 49 WARN, 0 FAIL** (before this remediation batch; statuses are not a count of currently open issues).
- Candidate remediation batch: **7 finding areas addressed in source; CI/runtime verification pending**.
- Production changes: **none**.
- Final closure is pending CI and remaining WARN triage.

### F-1217 — Final remediation batch 2: subscriptions, index status, restore and bounded admin reads
- **Result:** PASS (static patch review; CI/runtime verification pending)
- **Branch:** `audit/final-remediation-batch-2026-12-27`
- **Candidate source commit before this log entry:** `149cc56c4cdbce07e1fd5c70d34c8de43daa8173`
- **Finding areas addressed in the isolated candidate source:**
  - F-1119: Reject subscription email values longer than 254 characters.
  - F-1120: Rate-limit public confirmation-link requests before the Subscribers sheet scan.
  - F-1129: Serialize blocklist add/remove operations with ScriptLock. Row-index requests can still be stale after an earlier deletion; stable-key removal is a remaining refinement.
  - F-1138: Stop Google-index status mutation when the shared lock cannot be acquired.
  - F-1139: Serialize Google-index manual status reads/writes; accept only `indexed`, `submitted`, or the UI's explicit blank-state removal.
  - F-1141: Limit forced Search Report refresh to one request per ten minutes.
  - F-1142: Limit returned Search Report queries to 100 and reject serialized payloads above 90 KB before caching/returning.
  - F-1143: Preserve existing indexed state for unknown checker verdicts; only explicit `PASS` and `FAIL` update it.
  - F-1144: Report partial/missing per-URL checker results as non-success rather than unconditional success.
  - F-1145: Reject invalid Google-index status values instead of silently deleting state.
  - F-1146: Reject empty/fully-invalid index-check batches before the external checker request.
  - F-1147: Validate restored app IDs and reject duplicates under the existing Trash restore lock.
  - F-1148: Apply a 3 MB cap to backup CSV preview only; full backup verification is not subject to this preview limit.
  - F-1149: Strictly parse and round-trip-check follow-up dates in both request paths.
  - F-1150: Bound the status-message response to the latest 500 sheet rows. This bounds the response but is not yet a full pagination interface; older notes may not appear in the admin response.
  - F-1151: Clear the public-app cache after restoring an app.
- **Scope/safety:** Only the isolated candidate source and this audit log on the audit branch were changed. No production Apps Script, Google Sheets, default branch, or live deployment was changed.
- **Verification:** Static diff review only at this checkpoint. GitHub CI and Node syntax validation are pending. Apps Script runtime, lock contention, CacheService behavior, and UI regression are not yet tested.
- **Remaining items:** F-1140 payment-verification email retry remains unresolved. F-1129 stable-key removal and F-1150 full pagination remain follow-up work. Earlier F-1209/F-1210 ScriptCache eviction and project-wide lock contention caveats remain open.


### F-1218 — Blocklist removal now targets a stable type/value key
- **Result:** PASS (static patch review; CI/runtime verification pending)
- **Branch:** `audit/final-remediation-batch-2026-12-27`
- **Finding addressed:** F-1129 stale row-index removal risk.
- **Change:** The admin blocklist now submits the selected entry's type and normalized value instead of its displayed sheet row number. The Apps Script candidate re-finds the matching entry while holding ScriptLock, requires exactly one match, and only then deletes that current row. Missing or ambiguous matches fail safely and leave the sheet unchanged.
- **Compatibility:** The UI still displays the same blocklist fields; add/list behavior and the Blocklist sheet schema are unchanged. The old row-number-only removal request is intentionally rejected by the new handler.
- **Verification:** Static review of the matched server/UI call contract. GitHub CI and browser/admin regression are pending; Apps Script runtime and concurrent Sheets behavior are not tested.
- **Safety:** Candidate Apps Script and admin HTML changes are confined to this audit branch. No default-branch, production Apps Script, Google Sheets, or deployment changes were made.



### F-1219 — Payment-verification email retry and status-note pagination design review
- **Result:** WARN (investigation complete; no code change made)
- **Branch:** `audit/final-remediation-batch-2026-12-27`
- **F-1140 payment email finding:** The current `updatePaymentStatus` path commits the verified payment status before attempting `MailApp.sendEmail`. A mail quota skip or send exception is caught and logged, while the response returns `emailed:false`; a repeated request to set the same status does not retry because the previous status is already `ভেরিফাইড`. A safe retry needs a durable per-application queue/outbox with a stable idempotency key, bounded attempts, quota-aware scheduled processing, and a visible delivery state. Simply retrying on every admin save could send duplicate emails and is not acceptable.
- **F-1150 pagination finding:** The current `getStatusMessages` endpoint returns only the latest 500 rows as an ID-to-message map. The admin UI currently makes one request and replaces `window.__statusMsgs` with that map; it has no page loop or completion metadata. Full coverage requires a stable page contract (offset/cursor, bounded page size, total/hasMore) and client-side accumulation before rendering, while preserving existing edits and handling duplicate IDs deterministically.
- **Decision:** Do not patch either path in this batch without first defining and reviewing the queue sheet/schema and page contract. The retry change affects customer notifications and could create duplicates; pagination changes the admin data-loading contract. No Apps Script candidate, admin UI, production source, Google Sheets, default branch, or deployment was changed during this review.
- **Next safe implementation:** Build the durable email outbox and pagination contract together in an isolated candidate, add tests for duplicate verification requests, quota exhaustion, retry caps, concurrent workers, page boundaries, duplicate IDs, and large sheets, then run CI and admin regression checks before integration.


### F-1220 — F-1140/F-1150 implementation contract prepared
- **Result:** PASS (design/static contract review); runtime implementation and tests pending.
- Added `security-fixes/F-1140-F-1150-Implementation-Spec.md` on the isolated audit branch.
- F-1140 contract defines a deterministic per-application outbox key, locked claims, quota-aware bounded retries, stale-claim recovery, idempotent trigger setup, and explicit at-least-once delivery caveat. Exactly-once email delivery is not claimed because MailApp send and sheet state update cannot be made transactional.
- F-1150 contract defines bounded newest-first pagination, total/hasMore/nextOffset metadata, duplicate-ID resolution, compatibility, and atomic client-side accumulation.
- Includes 12 acceptance tests covering concurrency, quota, retry exhaustion, stale claims, state changes, duplicate-delivery caveat, page boundaries, duplicate IDs, failed pages, and stale refresh races.
- **No runtime code was changed.** No Apps Script, Google Sheets, production site, default branch, email, or trigger was modified. The design is not yet eligible for merge; implement and test in a separate synthetic Apps Script project first.


### F-1221 — Synthetic test matrix and operational runbook
- **Result:** PASS (test-design review; no runtime execution).
- Expanded the F-1140/F-1150 specification with disposable-project test fixtures, outbox concurrency/quota/retry/crash-window cases, pagination boundary tests through 5,000 rows, duplicate/blank IDs, failed-page atomicity, and operational safeguards.
- Explicitly prohibits copying live applicant data into the test project and prohibits bulk email testing; only a controlled test inbox may be used.
- No runtime code, Apps Script project, Google Sheets, trigger, outbound email, production site, default branch, or deployment was changed.

### F-1222 — StatusNotes pagination implemented in isolated candidate
- **Result:** PASS (static source review, JavaScript parse, and synthetic pagination algorithm tests; Apps Script/Sheets runtime and browser regression pending).
- **Server:** `getStatusMessages` now validates `offset` and `limit` (1–200), returns newest-first pages with `total`, `nextOffset`, and `hasMore`, and resolves duplicate AppIds in favor of the newest row.
- **Admin UI:** Fetches pages sequentially into a temporary map; replaces `window.__statusMsgs` only after all pages succeed. Failed pages retain the previous complete map. A monotonically increasing load ID prevents an older concurrent refresh from overwriting a newer result.
- **Checks:** Apps Script candidate parsed successfully as JavaScript; all 42 inline admin script blocks parsed successfully. Synthetic page algorithm exercised row counts 0, 1, 199, 200, 201, 500, 501, 1,000 and 5,000, including duplicate AppIds; all cases passed.
- **Compatibility:** Existing no-offset callers receive the first newest-first page and retain `success`/`messages`; response now includes pagination metadata.
- **Remaining:** F-1140 durable payment-email outbox is not implemented. Apps Script runtime, actual spreadsheet pagination, admin UI behavior, and full CI remain pending. PR stays Draft/unmerged.
- **Safety:** Only the isolated candidate Apps Script and admin HTML plus audit documentation on this branch changed. No production Apps Script, live Sheets, outbound email, triggers, default branch, or deployment changed.

### F-1223 — Pagination validation regression correction and F-1140 implementation review
- **Result:** PASS (static review only; runtime remains pending).
- A second-pass review found the pagination digit-validation regex had been over-escaped in the generated source. Corrected it to validate ordinary decimal digits for offset and limit.
- Re-reviewed the current payment-verification path: it sends synchronously after the payment update and has no durable retry record. F-1140 remains a substantive runtime change, not a documentation-only completion.
- The attempted outbox patch did not match the full payment block and was not written. No partial outbox code was committed.
- No production Apps Script, live Sheets, triggers, outbound email, default branch, or deployment changed. PR remains Draft/unmerged.
### F-1224 — F-1140 durable payment email outbox implemented in isolated candidate
- **Result:** PASS (static implementation review and JavaScript parse only; Apps Script/Sheets/MailApp runtime tests pending).
- Added a deterministic `payment-verified:<AppId>` outbox record in a dedicated `PaymentEmailOutbox` sheet. Duplicate enqueue requests reuse the existing event; SENT events are not re-sent, and DEAD events require explicit investigation rather than silent requeue.
- Added an idempotent 15-minute time trigger and a worker that claims one due event under ScriptLock, checks quota before consuming an attempt, sends outside the lock, and writes SENT/PENDING/DEAD state afterward.
- Retry policy: maximum five send attempts, bounded exponential backoff, and recovery of SENDING leases older than 15 minutes. The worker re-reads the Main row and suppresses notification if payment is no longer verified.
- Repeated admin saves while payment remains verified retry queue/trigger setup, so a transient enqueue/trigger-authorization failure can be recovered without toggling payment status.
- Changed mail-quota lookup to fail closed when quota cannot be read. Admin UI now reports when payment status saved but notification could not be queued, and labels queued email as queued (not sent).
- **Delivery guarantee:** at-least-once. MailApp send and sheet update are not transactional; a crash after send acceptance but before SENT persistence can cause a duplicate after lease recovery. No exactly-once claim.
- Added `security-fixes/F-1140-Outbox-Test-Runbook.md` with synthetic-only runtime scenarios. No runtime test has been executed.
- JavaScript parse: candidate Apps Script PASS; all 42 inline admin script blocks PASS. Structural assertions confirmed one definition per outbox helper, deterministic dedupe key, quota-before-claim, max-attempt guard, stale lease recovery, payment-state recheck, and trigger deduplication.
- Remaining: execute the isolated Apps Script runtime tests, inspect trigger authorization/behavior, verify actual Main-sheet column mapping in the disposable project, and run CI. PR remains Draft/unmerged.
- Safety: only candidate code, admin UI, and audit/test documentation on this branch changed. No live Apps Script project, production Sheets, outbound email, production trigger, default branch, or deployment changed.

### F-1225 — F-1209/F-1210 CacheService and ScriptLock review/remediation
- **Result:** PASS (static review and isolated synthetic counter checks; Apps Script runtime/load tests pending).
- F-1209: Confirmed CacheService eviction can reset temporary counters, and `globalRateLimited_` remains a best-effort, non-atomic counter. Hardened numeric parsing so malformed values do not become persistent `NaN` counters. Added a short-lock, fail-closed per-phone/email registration counter with safe-integer validation.
- F-1210: Confirmed ScriptLock is project-wide and shared by CAPTCHA, receipt, registration, payment outbox, visitor tracking, and other mutations. Lock contention can cause unrelated sensitive requests to fail closed. No broad lock removal or unsafe lock substitution was attempted.
- Static/synthetic checks: Apps Script candidate parse PASS; all 42 admin inline script blocks parse PASS; global counter allows exactly the configured 3 in a sequential synthetic test then limits the 4th; per-identity counter allows 3 then denies the 4th; malformed global counter correctly fails closed when configured and fail-opens only when configured.
- Added `security-fixes/F-1209-F-1210-Cache-Lock-Review.md` with confirmed limitations, required runtime/load tests, and safer future design direction.
- Remaining: CacheService eviction and global counter races are inherent limitations of this best-effort design; project-wide lock contention requires isolated concurrent Apps Script load testing and measured redesign. No durable hard quota is claimed.
- Safety: only isolated candidate source and audit documentation on this branch changed. No live Apps Script project, production Sheet/cache, trigger, default branch, or deployment changed.

### F-1226 — Blocklist stable-key removal and stale-row safety review
- **Result:** PASS (static source review and isolated normalization/matching logic checks; Apps Script/Sheets concurrency runtime tests pending).
- Confirmed the admin UI submits the block type and displayed canonical value, not the stale row number. The backend normalizes and validates the supplied key, acquires ScriptLock, re-reads the current Blocklist rows while holding the lock, and deletes only when exactly one matching Type/Value pair exists.
- If no match exists, the request returns not found; if duplicate normalized matches exist, it refuses deletion and asks for a refresh. The lock is released in a finally block. Add operations use the same project lock and reject duplicate normalized keys.
- Checked the phone/email/transaction normalization cases and duplicate-key refusal logic with isolated synthetic examples. This does not substitute for actual Google Sheets/LockService concurrency tests.
- **Remaining:** Verify row reorder/stale UI behavior, concurrent add/remove, duplicate legacy rows, and lock contention in a disposable Apps Script project. A production Sheet was not used.
- **Safety:** No source code change was required in this batch because the current candidate already implements stable-key matching under lock. No live Apps Script, Google Sheets, production site, default branch, trigger, email, or deployment was changed.

### F-1227 — Reader-question moderation stale-row race
- **Result:** PASS (static patch review and isolated matching tests; Apps Script/Sheets concurrency runtime tests pending).
- Replaced direct client-supplied row-number mutation with a stable content fingerprint: timestamp, post ID/title, question text, contact, and current status. The admin UI sends the displayed record fields; it no longer asks the server to mutate an arbitrary row number.
- Backend validates the operation and field bounds, acquires ScriptLock, re-reads the current question rows, and mutates only when exactly one full fingerprint match exists. Missing/stale or duplicate matches are refused. Delete and status changes are both protected by the same lock.
- Added fail-safe behavior for malformed requests and lock/Sheet errors. The fingerprint is not a permanent database ID; exact duplicate records intentionally cannot be individually selected and require manual review.
- **Remaining:** Test concurrent moderation, stale UI after row deletion/reorder, duplicate records, and lock contention in a disposable Apps Script project. No live question data was used.
- **Safety:** Candidate backend and admin UI only; no production Apps Script, live Sheets, public site, default branch, trigger, email, or deployment changed.

- **F-1227 follow-up:** The first candidate request transport was corrected before completion: question moderation now uses the existing authenticated POST compatibility shim (`{__get:true, params}`), not a credential-bearing GET URL. This matches the backend rule that rejects sensitive credentials in query strings and also avoids long fingerprint query URLs.
- **Post-patch syntax checks:** Candidate Apps Script parse PASS; all 42 inline admin scripts parse PASS. Synthetic fingerprint checks: unique match, stale/missing match, duplicate match refusal, and stale-status refusal all PASS.

 
### F-1228 — Old applicant-image privacy operation reports partial failures
- **Result:** PASS (static implementation review and synthetic result-state checks; Apps Script/Drive runtime tests pending).
- **Finding addressed:** F-1192. The previous `lockOldUploads` action swallowed each Drive permission exception and always returned `success:true`, so the admin UI could claim completion while files remained shared.
- **Change:** The isolated candidate now reports `attempted`, `changed`, `alreadyPrivate`, `failed`, and `failedFolders`. It catches folder lookup/enumeration and per-file permission errors separately, verifies the sharing access after each attempted permission change, and returns `complete`, `partial`, or `failed`. No file IDs, names, or applicant details are included in the response.
- **Admin UI:** Displays complete/partial/failed distinctly with counts and advises retry after partial failure. A retry is safe: already-private files are counted and skipped; files still shared are attempted again.
- **Synthetic checks:** All-success, partial file failure, all-file failure, empty folder set, and folder enumeration/listing failure result classifications checked. Invalid/missing file and insufficient-permission cases are represented as per-file exceptions; actual Drive behavior is not simulated.
- **Remaining:** Run the test matrix in a disposable Apps Script project with synthetic files and controlled permissions. Confirm folder enumeration behavior, permission-change failures, and retry/idempotency against Drive. No live applicant files were accessed or changed.
- **Safety:** Candidate source, admin UI, and audit documentation only on `audit/final-remediation-batch-2026-12-27`. No production Drive permissions, Apps Script project, Google Sheets, default branch, public site, or deployment changed.

 
### F-1229 — F-1193 closure cross-reference
- **Result:** PASS (static source/UI review and synthetic matching checks; Apps Script/Sheets concurrency runtime tests pending).
- **Original finding:** F-1193 identified row-index-based reader-question moderation without a ScriptLock.
- **Resolution:** The candidate implementation recorded in F-1227 supersedes the old row-index mutation. The backend validates a bounded fingerprint (timestamp, post ID/title, question, contact and current status), acquires ScriptLock, re-reads the Questions sheet, and mutates only a single unique match. Stale/missing and duplicate matches are refused. The admin UI sends these record fields through the authenticated POST shim and no longer sends a sheet row number.
- **Verification:** Re-inspected the current candidate around `questionAction` and the admin request. Confirmed lock acquisition precedes sheet re-read/mutation, and lock release is in `finally`. F-1227 synthetic cases cover unique, stale/missing, duplicate and stale-status matches.
- **Remaining:** Real Sheets row-reorder and concurrent delete/status-change tests remain pending in a disposable Apps Script project. Exact duplicate records intentionally require manual review.
- **Safety:** No production Questions sheet, Apps Script, default branch or deployment changed.

### F-1230 — F-1195/F-1196 public visit-question and analytics follow-up
- **F-1195 result:** WARN (limitation confirmed; no unsafe identity approximation added).
- The public reader-question endpoint still has a project-wide 15-per-hour ceiling. Apps Script Web App code in this deployment does not expose a dependable, privacy-preserving visitor IP or authenticated visitor identity to key a per-visitor quota. A browser-generated/localStorage identifier is client-controlled and trivially resettable, so it would not provide a trustworthy abuse boundary. Keep the global ceiling as a backstop; a reliable per-visitor limit needs a separately designed trusted identity/proxy layer. This remains an open design limitation, not a completed fix.
- **F-1196 result:** PASS (isolated candidate static patch review; runtime pending).
- The trackVisit handler now returns an explicit rateLimited=true and success=false without attempting persistence when the global limit is reached.
- Counter and Visits-sheet persistence outcomes are tracked independently. The response now exposes counterUpdated, logged, and partial; success is true only when at least one persistence path succeeded, and false when both failed. A generated visit ID is returned only when sheet logging succeeded.
- **Regression checks still required:** Apps Script/Properties/Sheets runtime tests for rate-limit, lock timeout, property failure, append failure, each partial-success combination, and both-failed behavior. The static change does not establish that the live deployment contains this candidate.
- **F-1197/F-1198/F-1199 cross-reference:** Candidate mitigations were already recorded under F-1216 (lock acquisition enforced; invalid timestamps skipped; future timestamps beyond 60-second skew excluded). Apps Script runtime and concurrency checks remain pending.
- **Safety:** Candidate branch only. No production Apps Script, live Google Sheets, default branch, public site, or deployment was changed.

### F-1231 — F-1191 scheduled-post listing bounded and paginated
- **Result:** PASS (isolated candidate static implementation; Apps Script/Sheets runtime and browser regression pending).
- The authenticated listScheduledPosts action now validates offset and limit, defaults to 50 records per page, caps limit at 100, and returns total/nextOffset/hasMore metadata.
- The sheet read is narrowed to the first 13 required columns instead of the entire data range. The response no longer includes post body/content; title and category are length-bounded. Future scheduled entries are sorted chronologically before slicing the requested page.
- Admin UI requests one page at a time, renders previous/next navigation, ignores stale overlapping responses, and validates row indexes before enabling edit/publish/trash actions. Existing row-based post action compatibility is retained; those actions remain subject to their own backend validation.
- Added CI regression coverage for pagination bounds, response metadata, omission of full content, and UI page navigation. Existing scheduled-thumbnail HTTP(S) validation remains in place.
- **Limitations:** The handler still scans the scheduled-post metadata rows to calculate the total and chronological ordering; this bounds response size and reduces transferred columns but does not make the sheet scan constant-time. A future indexed schedule store would be needed if post volume grows substantially.
- **Remaining tests:** Apps Script runtime with empty/invalid/large offset and limit, 0/1/50/51/100/101+ scheduled records, ordering and page boundaries; browser tests for next/previous, stale fetches, and edit/publish/trash actions. No runtime result is claimed.
- **Safety:** Candidate branch only. No production Apps Script, live Sheets, default branch, public site, or deployment was changed.


### F-1232 — Security regression audit harness source binding
- **Result:** PASS (CI failure root cause identified and candidate test harness corrected; fresh CI run pending).
- The latest Site Safety job failed before executing the regression assertions because `scripts/security-regression-audit.py` referenced `gs` in the F-1231 scheduled-post pagination checks without loading the isolated candidate Apps Script source. The traceback was a test-harness `NameError`, not an observed application runtime failure.
- Added an explicit UTF-8 read of `security-fixes/Candidate-V6-CAPTCHA-rate-limit.gs` into the harness before its checks. This supplies the source variable required by the existing pagination assertions.
- No application/backend logic changed in this batch. The fix is limited to the candidate branch regression test.
- **Remaining:** A fresh PR workflow must confirm the harness executes and all assertions pass. Apps Script/Sheets runtime and browser tests remain pending.
- **Safety:** Candidate branch only. No default-branch file, live Apps Script project, Google Sheets, public site, trigger, email, or deployment changed.


### F-1233 — F-1181 activity/history log append-and-trim serialization
- **Result:** PASS (isolated candidate static patch review; Apps Script runtime/concurrency validation pending).
- Both `logAdminActivity_` and `logApplicationHistory_` now acquire a dedicated `LockService.getUserLock()` before sheet creation/read, append, and retention trimming. Each helper releases the lock in `finally`, uses a bounded 5-second acquisition attempt, and returns an explicit boolean result. Lock or sheet failures are written to the Apps Script execution log and return false rather than being silently swallowed.
- The dedicated user lock is separate from the project-wide ScriptLock used by mutation handlers. This avoids attempting to reacquire ScriptLock from helpers that are already called inside ScriptLock-protected handlers. The current deployment manifest executes web-app code as the deploying user; triggers also execute under the script owner. Static review found no other UserLock acquisition in the candidate.
- **Remaining:** Test simultaneous logger calls, nested invocation from ScriptLock-held handlers, lock timeout, sheet creation, append failure, and retention trimming in a disposable Apps Script project. Logging remains best-effort: a failed log write does not roll back the primary application action.
- **Safety:** Candidate branch only. No live Sheets, production Apps Script, default branch, or deployment changed.

### F-1234 — F-1182 bounded revision-history scan
- **Result:** PASS (isolated candidate static implementation and regression assertions added; Apps Script/Sheets runtime and browser tests pending).
- Replaced the full PostHistory sheet read with reverse batches of at most 500 rows, capped at 3,000 scanned rows per request, stopping after ten matching revisions. Response includes `scannedRows`, `partial`, and `hasMore` metadata. If the cap is reached before ten matches, the admin panel explicitly warns that older revisions may exist; it does not present the partial list as complete.
- Updated revision-history retrieval to use the authenticated POST compatibility shim, so the admin token is no longer placed in the URL query string.
- Added CI regression assertions for bounded reverse reads, partial-result disclosure, and POST credential transport.
- **Remaining:** Test sparse and dense history, batch boundaries, missing sheet, invalid IDs, partial scans, and restore-to-editor behavior in disposable Apps Script/browser tests. No live PostHistory sheet was read or changed.
- **Safety:** Candidate branch only. No production Apps Script, live Sheets, public site, default branch, or deployment changed.

### F-1235 — F-1183 server-side link-checker SSRF limitation
- **Result:** WARN (open; no unverified SSRF fix claimed).
- Reconfirmed that `checkLinks` accepts administrator-supplied HTTP(S) URLs and uses `UrlFetchApp.fetch` with redirects enabled. A syntactic URL validator alone cannot guarantee that a hostname resolves only to public IP space, and following redirects can move a request to a different destination. Apps Script does not expose a dependable built-in DNS resolution/redirect inspection primitive for enforcing a complete public-IP policy.
- **Decision:** Do not add a superficial hostname regex and label the SSRF issue fixed. A safe implementation needs a trusted external checker with enforced public-destination policy, or a deliberate change to the feature's behavior that stops server-side fetching. Keep this finding open for a separate design decision.
- **Safety:** No change to link-check behavior or external network requests in this batch.


### F-1237 — F-1185 ImageHashes index lookup memory bound
- **Result:** PASS (isolated candidate static implementation and regression assertion; Apps Script/Sheets runtime performance validation pending).
- `scanPostImages` no longer reads every ImageHashes row into a JavaScript array on each 60-post batch. It now builds the set of distinct file IDs needed for the current post batch and uses exact-cell `TextFinder` searches limited to the FileId column, reading only the matching hash cell. When multiple index entries exist for one file ID, the last matching row is used, preserving the previous last-write-wins map behavior.
- Added a CI regression assertion that the batch uses exact TextFinder lookups and does not call the prior full-index `getValues()` read.
- **Trade-off:** The index lookup now performs up to 60 server-side searches per batch. This bounds data transferred into script memory but may have different runtime cost; benchmark against a synthetic large ImageHashes sheet before production integration. Existing fallback MD5 computation and append behavior are unchanged.
- **Remaining:** Test no index, one match, duplicate file IDs, missing/corrupt hash, large index, and scan batch boundaries in a disposable Apps Script project. No live Drive files or ImageHashes sheet were accessed.
- **Safety:** Candidate branch only. No production Apps Script, live Sheets, Drive files, default branch, or deployment changed.


### F-1238 — F-1187 configured application fee validation
- **Result:** PASS (isolated candidate static implementation and regression assertions; runtime/property-value tests pending).
- Added one shared `configuredApplicationFee_()` helper for both `getRevenue` and `getMonthlySummary`. It accepts only non-negative integer text up to seven digits and a maximum of 1,000,000; missing configuration uses the existing default of 20. Negative, malformed, fractional, unsafe, or excessive values fall back to 20 and set `feeConfigValid:false`.
- Both admin responses now expose the configuration-validity flag. Revenue and monthly-summary UI displays a Bengali warning when the fallback is used, avoiding silent misleading totals.
- Added CI assertions for the strict bound, both response flags, and visible admin warning.
- **Remaining:** Verify configured values 0, 20, 1,000,000, negative, decimal, non-numeric, blank, and above maximum in a disposable Apps Script project. No live Script Properties were read or changed.
- **Safety:** Candidate branch only. No production Apps Script, live Script Properties, Sheets, default branch, or deployment changed.


### F-1239 — F-1188 closure cross-reference
- **Result:** PASS (candidate static implementation review; runtime pagination tests remain pending).
- F-1188's unbounded StatusNotes response is addressed by F-1222: the backend validates offset/limit (1–200), returns newest-first pages with total/nextOffset/hasMore, and resolves duplicate AppIds to the newest row. The admin UI accumulates pages into a temporary map and replaces the active map only after every page succeeds; failed pages retain the prior complete map and stale overlapping requests cannot overwrite a newer refresh.
- The pagination regression suite covered synthetic sizes 0, 1, 199, 200, 201, 500, 501, 1,000 and 5,000 with duplicate AppIds. Real Apps Script/Sheets and browser tests remain pending.
- **Safety:** No live StatusNotes sheet, production Apps Script, default branch, or deployment changed.


### F-1240 — F-1185 exact FileId matching correction
- **Result:** PASS (static review and regression assertion updated; runtime tests pending).
- Tightened the F-1185 TextFinder lookup to use both `matchCase(true)` and `matchEntireCell(true)`. Drive file IDs are case-sensitive, so this preserves the prior JavaScript map's exact-key semantics and prevents case-only ID collisions from reusing another file's hash.
- Updated the CI assertion to require case-sensitive matching. No other behavior changed.


### F-1241 — F-1186 question-list full-range read bounded
- **Result:** PASS (isolated candidate static implementation and CI assertions; Apps Script/Sheets and browser runtime pending).
- Replaced the full Questions-sheet read with reverse batches of at most 200 rows, capped at 2,000 scanned rows per request, stopping after 100 newest questions. Response includes `scannedRows`, `partial`, and `hasMore`; the admin UI warns when the 2,000-row scan cap is reached before the end of the sheet.
- Changed question-list retrieval from a credential-bearing GET query to the existing authenticated POST compatibility shim. The question-action fingerprint and ScriptLock mutation behavior are unchanged.
- Added CI assertions for bounded reads, partial-result disclosure, and POST credential transport.
- **Remaining:** Verify 0/1/99/100/101/2,000/2,001+ question rows, ordering, partial state, and actions against refreshed rows in a disposable Apps Script project/browser. No live Questions sheet was read or changed.
- **Safety:** Candidate branch only. No production Apps Script, live Sheets, default branch, or deployment changed.

### F-1242 — F-1183 link-checker destination and redirect hardening (partial)
- **Result:** WARN (meaningful mitigations added; DNS-resolution boundary remains unresolved).
- Link checker uses Apps Script-compatible regular-expression authority parsing; accepts only HTTP(S), rejects embedded credentials, nonstandard ports, literal IPv4/IPv6 addresses (including common numeric shorthand/hex forms), localhost names, and `.local`/`.internal` hostnames. Redirect following is disabled, so a public URL cannot automatically redirect the server-side fetch to another destination. Redirect responses are identified rather than followed. Request count remains capped at eight.
- Added CI assertions for the obvious local/IP rejection and disabled redirects.
- **Residual risk:** A public-looking hostname may resolve to a private or metadata IP, and DNS rebinding/answer changes cannot be reliably prevented with this Apps Script-only implementation. Therefore this does not establish complete SSRF protection and F-1183 remains WARN. Do not treat this as a full SSRF fix. A complete boundary requires a trusted external checker/proxy that resolves and enforces public destination IP policy at connection time, or disabling server-side fetching altogether.
- **Remaining:** Verify V8 URL support and URL edge cases, literal IPv4/IPv6 forms, redirects, and allowed public hosts in a disposable Apps Script project. No outbound fetch was executed during this patch and no live site links were checked.
- **Safety:** Candidate branch only. No production Apps Script, external service, default branch, or deployment changed.


### F-1243 — F-1242 URL parser compatibility correction
- **Result:** PASS (static correction; Apps Script runtime compatibility test pending).
- Replaced the WHATWG `URL` constructor with bounded authority parsing using standard JavaScript regular expressions. Apps Script V8 does not provide a browser DOM environment, so relying on a browser-style URL global would be unsafe without a runtime guarantee. The checker now parses the HTTP(S) scheme and authority itself, rejects userinfo, bracketed IPv6/IP literals, malformed host characters, backslashes/control/whitespace, and nonstandard ports, while continuing to disable redirects.
- Updated the regression assertion to require the Apps Script-compatible parser and prohibit `new URL(u)`.
- **Residual:** Hostname DNS resolution to private/metadata IPs remains unenforceable here; F-1183 remains WARN.


### F-1244 — F-1242 alternate numeric IP notation rejection
- **Result:** PASS (static implementation and regression assertion; runtime URL-fetch behavior pending).
- Expanded the link-checker destination guard to reject numeric-only and hexadecimal/dotted numeric host forms commonly interpreted as alternate IPv4 representations, not just four-part dotted-decimal addresses. The regression suite now requires this guard.
- **Residual:** Hostnames that resolve to private/metadata IPs remain outside the guarantees of this Apps Script-only control. F-1183 remains WARN.


### F-1245 — F-1162 atomic sync ownership claim
- **Result:** PASS (isolated candidate static implementation and CI assertions; runtime validation pending).
- Added a short ScriptLock-protected claim helper with a unique owner token. Manual full sync and deferred sync now atomically check/claim the run; only the owner can refresh/release it. This closes the check-then-set race for these two entry points. Runtime contention/expiry tests remain pending.
- **Safety:** Candidate branch only. No production Apps Script, live Sheets/Drive, default branch, or deployment changed.

### F-1246 — F-1163 snapshot action reports partial failure
- **Result:** PASS (isolated candidate static implementation and CI assertions; runtime validation pending).
- The publishSnapshot action now returns partial failure if snapshot publication succeeds but static-page sync throws or returns !ok; it no longer silently reports success. Runtime endpoint tests remain pending.
- **Safety:** Candidate branch only. No production Apps Script, live Sheets/Drive, default branch, or deployment changed.

### F-1247 — F-1164 deferred sync exposes failures and retries
- **Result:** PASS (isolated candidate static implementation and CI assertions; runtime validation pending).
- Deferred sync now checks both snapshot and page-sync results, records SYNC_LAST_ERROR, clears it after success, and schedules at most three bounded retries with a counter. Trigger scheduling/runtime behavior remains pending.
- **Safety:** Candidate branch only. No production Apps Script, live Sheets/Drive, default branch, or deployment changed.

### F-1248 — F-1167 manual full sync reports snapshot failure
- **Result:** PASS (isolated candidate static implementation and CI assertions; runtime validation pending).
- adminSyncAll now checks the snapshot result and fails the full-sync operation if snapshot publication fails; it no longer swallows the error and continues to report success. Runtime endpoint tests remain pending.
- **Safety:** Candidate branch only. No production Apps Script, live Sheets/Drive, default branch, or deployment changed.

### F-1249 — F-1168 backup timestamp represents a created artifact
- **Result:** PASS (isolated candidate static implementation and CI assertions; runtime validation pending).
- An unchanged backup check now updates BACKUP_CHECK_LAST only; BACKUP_LAST is updated only after a backup folder and manifest are created. Existing health alert continues to use the actual backup timestamp. Drive runtime verification remains pending.
- **Safety:** Candidate branch only. No production Apps Script, live Sheets/Drive, default branch, or deployment changed.

### F-1250 — F-1176 missing static hash map produces an alert
- **Result:** PASS (isolated candidate static implementation and CI assertions; runtime validation pending).
- checkAlerts now emits a throttled diagnostic when SG_HASHES is absent, malformed, or not an object, rather than silently skipping static backlog detection. Runtime alert delivery remains pending.
- **Safety:** Candidate branch only. No production Apps Script, live Sheets/Drive, default branch, or deployment changed.

### F-1251 — F-1177 failed GitHub ZIP export is retried
- **Result:** PASS (isolated candidate static implementation and CI assertions; runtime validation pending).
- Backup skip now requires a successful previous GitHub ZIP whenever a GitHub token is configured. A failed ZIP export removes the backup fingerprint so an unchanged subsequent run will retry the ZIP; backup metadata records ZIP inclusion/error. Drive/GitHub API runtime tests remain pending.
- **Safety:** Candidate branch only. No production Apps Script, live Sheets/Drive, default branch, or deployment changed.

### F-1252 — F-1179 unchanged status saves do not notify again
- **Result:** PASS (isolated candidate static implementation and CI assertions; runtime validation pending).
- Both POST and GET single-status handlers compare the stored status before mutation; bulk updates now collect notification rows only for actual transitions. Reapplying the same status no longer emits another review email or push notification. Browser and Apps Script runtime tests remain pending.
- **Safety:** Candidate branch only. No production Apps Script, live Sheets/Drive, default branch, or deployment changed.

### F-1253 — F-1196 visit-tracking outcome reporting closure
- **Result:** PASS (candidate static implementation; Apps Script/Sheets runtime tests pending).
- F-1230 introduced explicit `rateLimited`, `counterUpdated`, `logged`, and `partial` outcomes for `trackVisit`. A throttled request returns `success:false` without attempting persistence; counter and Visits-sheet persistence are reported independently; overall success is false when both paths fail. This directly addresses the original misleading unconditional-success response.
- Remaining validation is limited to disposable Apps Script/Properties/Sheets runtime cases for each persistence combination and lock timeout. No production data changed.

### F-1254 — F-1204 CAPTCHA issuance throttle closure
- **Result:** PASS (candidate static implementation; CacheService/LockService runtime tests pending).
- The public `getCaptcha` route now calls `reserveCaptchaIssue_` before challenge issuance. The helper uses a ScriptLock-protected rolling 60-second timestamp list and rejects requests after 120 reservations; lock/cache/parse errors fail closed for CAPTCHA issuance. F-1206 frontend handling is already PASS: the public form and receipt lookup display retry guidance and do not treat a throttled response as a valid challenge.
- **Residual limitation:** CacheService may evict state early and project-wide ScriptLock contention can reject legitimate issuance. These are tracked under F-1207/F-1209/F-1210; this is a bounded mitigation, not a durable quota. Apps Script concurrency tests remain pending.


### F-1255 — F-1178 review-request email reservation
- **Result:** PASS (candidate static implementation and CI assertion; Apps Script/MailApp concurrency runtime pending).
- Replaced the non-atomic check-send-set sequence with a short ScriptLock-protected reservation. One concurrent execution writes a unique `SENDING:<timestamp>:<token>` state; other executions return while the reservation is fresh. After MailApp accepts the email, the owner marks the state `SENT` and preserves the legacy `REVIEW_SENT_<AppId>` marker. Send exceptions record a retryable `FAILED` state without blocking the application status update.
- **Delivery limitation:** MailApp send and ScriptProperties update are not transactional. If an execution crashes after MailApp accepts the message but before the SENT marker is saved, a stale SENDING reservation may be retried after 15 minutes and a duplicate email is possible. This is at-least-once behavior, not exactly-once. The concurrency race is mitigated; this crash-window caveat remains documented.
- Added CI assertion for reservation-before-send and legacy sent marker compatibility. Runtime tests must exercise concurrent completion updates, lock timeout, MailApp exception, and stale reservation recovery in a disposable project.
- **Safety:** Candidate branch only. No production ScriptProperties, applicant email, live Sheets, default branch, or deployment changed.


### F-1256 — F-1207 non-atomic CAPTCHA counter closure
- **Result:** PASS (candidate static source review; runtime CacheService/LockService concurrency tests pending).
- The earlier fixed-bucket `globalRateLimited_` counter is no longer the CAPTCHA issuance control. `getCaptcha` uses `reserveCaptchaIssue_`, which obtains ScriptLock before reading and writing the rolling-window timestamp list; concurrent requests cannot overwrite the same stale count while the lock is held. This resolves F-1207's non-atomic get/put race and fixed-bucket boundary issue for CAPTCHA issuance.
- Cache eviction and project-wide lock contention remain separate WARNs under F-1209 and F-1210. No durable-quota claim is made.

### F-1257 — F-1183 residual SSRF boundary remains open
- **Result:** WARN (not fully resolved).
- F-1242 through F-1244 add destination parsing, obvious local/IP rejection, alternate numeric IP rejection, and disable redirects. However Apps Script UrlFetchApp does not expose a reliable connection-time resolved-IP policy here; a public-looking hostname can still resolve or re-resolve to a private/metadata address. The checker is safer but does not provide complete SSRF protection. Keep F-1183 open until a trusted DNS/IP-enforcing proxy is available or server-side URL fetching is removed.

### F-1258 — F-1212 current-head CI attachment restored
- **Result:** PASS for run attachment (workflow outcomes pending).
- GitHub Actions runs are now associated with the current PR head `7126e538934a38e34e98d20af29f0d6b8d5b1594`: Workflow security policy run `52073578382` is queued. Earlier latest-head runs for the immediately preceding commit also included Site Safety and Lighthouse. This resolves the specific “no checks attached to current head” condition; it does not mean the queued workflows have passed. Verify completed conclusions against the final head before considering CI green.


### F-1260 — Explicit CAPTCHA runtime-risk and CI status reconciliation
- **Result:** PASS for static status reconciliation; runtime validation still pending.
- F-1208 remains PASS: the rolling-window reservation is protected by ScriptLock while the cache state is retained. F-1211 remains PASS for the safety/completeness of the isolated harness; the harness has not yet been executed. F-1212's missing-current-head attachment issue is resolved: current PR head is `312b2becac19d3e2d7cd31ae5d009f8468fb4801`, and Site Safety, Workflow Security and Lighthouse runs are attached and queued.
- **Open WARNs retained:** F-1209 (CacheService eviction can reset temporary quota state), F-1210 (project-wide ScriptLock contention needs isolated load/runtime measurement), F-1183 (DNS/private-IP SSRF boundary), and F-1195 (no trustworthy per-visitor identity for question quota). These four are not marked PASS by the general review entry F-1225.
- Queued CI is not green. CAPTCHA harness execution, full Apps Script/Sheets/Drive runtime suite, and browser regression remain separate outstanding validation tasks.


### F-1261 — Open WARN ledger (explicit current state)
- **Result:** WARN (four remaining substantive findings; not closed by static review batches).
- **F-1183:** Link Checker still cannot guarantee connection-time DNS/IP enforcement against private or metadata destinations.
- **F-1195:** Reader-question quota remains project-wide because the current Apps Script request path has no trustworthy per-visitor identity. Client-generated IDs are not a safe substitute.
- **F-1209:** CAPTCHA rolling-window state remains in evictable ScriptCache; early eviction can reset the temporary count.
- **F-1210:** CAPTCHA reservation shares the project-wide ScriptLock with other endpoints; contention can delay or reject legitimate requests. Isolated concurrency/load testing is still required.
- These four are the current open WARNs. F-1208 and F-1211 are PASS for static implementation/harness preparation; runtime execution is separately pending. F-1212 is PASS for current-head CI attachment, but current workflow outcomes remain queued.


### F-1262 — 92-PASS validation matrix established
- **Result:** PASS (tracking artifact created; no finding is closed by this documentation change).
- Added `audit/92-PASS-VALIDATION-MATRIX.md` containing all 92 original PASS findings, with explicit separation between candidate static review, automated regression assertions, synthetic tests, disposable Apps Script/Sheets/Drive/MailApp runtime tests, and browser regression.
- The matrix explicitly excludes the four substantive open WARNs (F-1183, F-1195, F-1209, F-1210) and prevents a static PASS label from being treated as production readiness.
- Current `scripts/security-regression-audit.py` contains 48 named source-level assertions; `scripts/backup-recovery-safety-audit.py` contains 12 source-level safety checks. These are not substitutes for Apps Script runtime tests.
- PR #226 remains Draft and unmerged. Latest head after adding the matrix: `1275ede30a47b54ca3785efe0aba2630c235d967`. At last check, validate, workflow-security, lighthouse, and three CodeQL analyses were attached but queued; no green CI result is claimed.
- **Remaining:** Map all 92 findings to regression coverage; resolve any uncovered cases; obtain green CI; execute disposable runtime and browser tests; record evidence row by row. No production Apps Script, Sheets, Drive, live data, triggers, emails, default branch, or deployment changed.


## F-1263 — 92-PASS validation execution snapshot (2026-12-27)

- Reconciled the validation matrix's assertion inventory: `scripts/security-regression-audit.py` contains 49 named checks (the dynamic HTML family is generated in a loop); `scripts/backup-recovery-safety-audit.py` contains 12 source-level checks.
- Confirmed the current PR head has six attached GitHub Actions checks: site validation, workflow security, Lighthouse, and CodeQL for Python, JavaScript/TypeScript, and Actions.
- At the latest poll all six checks remained queued. No CI pass is claimed and no result is inferred from workflow configuration alone.
- Confirmed the site-validation workflow invokes the broader SEO, performance, service-worker, image, redirect, privacy, accessibility, internal-link, desktop, mobile, and reader-experience scripts.
- The 92-row matrix remains a tracker, not closure evidence. Per-finding test-to-assertion mapping and actual run results are still required.
- Apps Script/Sheets/Drive/MailApp disposable runtime tests and browser runtime validation remain outstanding. The isolated CAPTCHA harness is a procedure/source artifact, not an executed test.
- PR #226 remains Draft and unmerged. No production Apps Script, live Sheets/Drive data, admin panel, default branch, or deployment was changed.


## F-1264 — F-1183 Link Checker SSRF remediation review (2026-12-27)

- **Result:** WARN retained; no unsafe code-only claim or speculative DNS workaround applied.
- Re-read the candidate handler in `security-fixes/Candidate-V6-CAPTCHA-rate-limit.gs` (the `checkLinks` action, approximately lines 4130–4173).
- Existing controls confirmed in source: admin password check; maximum eight URLs per request; HTTP/HTTPS scheme parsing; rejects userinfo, bracketed IPv6, IP-literal/legacy numeric host forms, localhost and common local suffixes; allows only ports 80/443; `followRedirects:false`.
- **Unresolved security boundary:** Apps Script `UrlFetchApp.fetch` does not expose a reliable pre-connect DNS resolution / resolved-IP pinning control to this handler. A hostname that passes string checks may still resolve or re-resolve to a private, loopback, link-local, or cloud-metadata address. Disabling redirects prevents redirect-following but does not solve DNS rebinding or connection-time destination validation.
- **Do not** treat additional hostname regexes, public-DNS lookups performed separately from the fetch, or redirect disabling as a complete SSRF mitigation.
- Safe complete options:
  1. Route checks through a trusted proxy/service that resolves the hostname, rejects all non-global destination IP ranges, pins the validated address for the connection, revalidates every redirect (or disables redirects), and has strict egress controls; or
  2. Disable server-side fetching of arbitrary user-supplied URLs until such a proxy exists.
- A proxy URL/key must be a fixed, administrator-controlled configuration, not supplied by the request. Proxy authentication, quotas, response-size/time limits, and redirect policy also require review.
- No proxy is configured or verified in this task. The link-checker endpoint was **not** disabled because doing so would remove an existing admin feature without an agreed replacement. Therefore F-1183 remains an explicit WARN and is not eligible for PASS or production-readiness closure.
- No production Apps Script, live data, admin feature, deployment, or default branch was changed. PR #226 remains Draft/unmerged.


## F-1195 — Reader-question quota identity and enforcement review (2026-12-27)

- **Result:** WARN retained; no spoofable client identifier was promoted into a security identity.
- Re-read the candidate `askQuestion` handler and its public post-page submission code.
- Server-side behavior observed:
  - `globalRateLimited_("askq", 15, 3600)` applies a project-wide hourly bucket, not a per-reader quota.
  - `globalRateLimited_` uses ScriptCache get/put without a lock around the read-modify-write sequence; simultaneous requests can race and exceed the nominal counter.
  - The same handler checks a honeypot, validates question length, applies spam heuristics, and suppresses exact duplicates among the latest 30 rows.
  - The post-page JavaScript also limits a browser's localStorage key to three submissions per calendar day, but this is client-side only and can be cleared, bypassed, or reset on another browser/device. It is not an abuse-control boundary.
- **Identity finding:** The Apps Script web-app request path does not currently provide a trustworthy per-visitor identity. IP address is not exposed as a dependable authenticated identity; browser-generated/localStorage IDs are attacker-controlled. Contact details are optional and user-supplied, so they cannot safely serve as identity keys.
- **Why no code-only per-visitor fix was applied:** adding a client token, hashing a browser ID, or using optional contact data would create a spoofable identity and falsely imply per-person enforcement. A new project-wide ScriptLock counter could serialize requests but would increase contention across unrelated endpoints and still would not create per-reader identity. It would not close F-1195.
- **Safe options for a true per-visitor quota:** place a trusted edge/proxy in front of the endpoint that supplies a verified client identity and enforces a durable atomic quota; or use a trusted identity provider with authenticated accounts. Both require architecture, privacy, operational, and free-tier/availability review. Do not trust forwarding headers unless the trusted proxy strips inbound copies and sets its own verified value.
- **Interim controls remain defense-in-depth only:** honeypot, input bounds, spam checks, duplicate suppression, browser-side convenience limit, and project-wide server limit. The project-wide CacheService counter is temporary and non-atomic under concurrency; it is not a durable per-reader quota.
- **Decision:** F-1195 remains WARN pending a trusted identity/quota architecture or an explicitly documented accepted-risk decision by the site owner. No new third-party service, paid service, login requirement, or production behavior change was introduced.
- No production Apps Script, live Sheets, applicant data, admin panel, deployment, or default branch was changed. PR #226 remains Draft/unmerged.


## F-1209 — CacheService eviction and rate-limit durability review (2026-12-27)

- **Result:** WARN retained; no claim that CacheService provides durable abuse prevention.
- Reviewed candidate implementations:
  - `globalRateLimited_` stores fixed-window counters in ScriptCache. Cache misses (including early eviction) are treated as a fresh bucket count of zero. The read/modify/write is not atomic, so concurrent requests can also race.
  - `reserveRegistrationIdentityAttempt_`, `reserveReceiptAttempt_`, and `reserveCaptchaIssue_` serialize updates with ScriptLock and fail closed when lock/cache operations throw or lock acquisition fails. Their state still lives only in CacheService; an early eviction or missing key can reset the limit.
  - CAPTCHA one-time-use markers are also cache-backed; an evicted marker may permit a still-valid token to be presented again within its validity period unless another independent control prevents it.
- **Security consequence:** fail-closed handling protects against explicit cache/lock errors, but cannot distinguish a legitimate expired/missing key from an evicted key. Therefore it does not fail closed on silent eviction. A cache-backed counter is a temporary throttle, not a durable quota or one-time-use ledger.
- **No code-only patch applied:** switching these counters to Spreadsheet/PropertiesService without design and runtime testing could introduce write contention, quota exhaustion, partial writes, latency, or a new global outage. PropertiesService is not a transactional counter store. A Sheet-backed ledger would require carefully designed locking, bounded retention, cleanup, quotas, and load tests; it may not be suitable for high-volume public traffic.
- **Safe durable options:** use a trusted external atomic rate-limit store/edge proxy with durable TTL counters, or use a carefully bounded persistent ledger for only the security-critical low-volume actions after isolated Apps Script quota/concurrency tests. For CAPTCHA single-use, use a durable atomic consume operation or shorten token validity and add independent server-side controls; do not treat CacheService as replay-proof under eviction.
- **Operational fallback:** document all CacheService limits as best-effort and retain other independent checks. Do not raise the current limits or claim stronger protection because of this review.
- **Decision:** F-1209 remains WARN pending durable-store design and real isolated runtime/load/eviction evidence. No production code, data, deployment, or feature behavior changed.
- No production Apps Script, live Sheets, applicant data, admin panel, deployment, or default branch was changed. PR #226 remains Draft/unmerged.


## F-1210 — Project-wide ScriptLock contention review (2026-12-27)

- **Result:** WARN retained; production concurrency/load behavior is not yet measured.
- Candidate source inventory found 102 textual `getScriptLock()`, `tryLock()`, or `waitLock()` occurrences (including call-site declarations and acquisition lines; this is not 102 independent critical sections). ScriptLock is project-wide, so unrelated admin and public operations can contend.
- Positive controls observed: many write paths use bounded `tryLock`/ `waitLock` and return a temporary-busy response on acquisition failure; several short critical sections release in `finally`. CAPTCHA reservation and receipt/registration counters deliberately serialize read-modify-write operations.
- **Historical-description correction (2026-12-27):** the earlier entry incorrectly named `checkLinks` as the network-under-lock hotspot. Current candidate-source inspection shows that the relevant handler is `checkGoogleIndex`, not `checkLinks`. In the current candidate, the checker fetch/retry and associated waits occur before ScriptLock acquisition; after acquiring the lock, the handler re-reads the latest `GOOGLE_STATUS`, merges the already-computed results, persists the map, and releases the lock in `finally`. The `checkLinks` handler does not acquire ScriptLock. Its separate DNS-rebinding/private-destination limitation remains tracked under the SSRF finding, not as a lock-contention hotspot.
- Other project-wide lock sections protect shared Sheets and counters; moving them outside the lock without a consistency design risks duplicate IDs, lost updates, duplicate queue claims, or corrupted counters. No blanket lock removal is safe.
- The existing user-reported 40-attempt CAPTCHA batch is a single Apps Script execution and does **not** demonstrate overlapping concurrent executions or project-wide contention. Sequential 120-allowed/5-limited evidence does not establish concurrent correctness or latency.
- **Candidate remediation status:** the `checkGoogleIndex` network retry/wait has since been moved outside ScriptLock in the candidate source. The protected section now re-reads current state, merges the computed delta, persists, and releases in `finally`. This is a source-level observation; it does not establish runtime correctness or eliminate other long critical sections. Do not shorten/remove locks around shared Sheet mutations without endpoint-specific proof.
- **Required isolated tests:** use a disposable Apps Script project and synthetic data only. Run truly overlapping executions (separate executions started near-simultaneously) for CAPTCHA reservation and representative unrelated lock users; record allowed/limited/lock-timeout/error counts, latency, and whether unrelated operations remain responsive. Also test checker timeout/retry without holding the global lock after the proposed refactor. No production project, applicant records, live triggers, or real email recipients.
- **Decision:** F-1210 remains WARN. The identified `checkGoogleIndex` network-under-lock issue is corrected in the candidate source, but no executed regression/runtime test or true overlapping concurrency evidence is available, and other long-running critical sections still require endpoint-specific review. The user deferred the disposable ScriptLock trigger harness after Google authorization warnings; no further authorization is requested. No production Apps Script, live Sheets, applicant data, deployment, or default branch changed. PR #226 remains Draft/unmerged.


### F-1210 remediation candidate — checker retry moved outside ScriptLock (2026-12-27)

- Updated the candidate `checkGoogleIndex` handler so the optional checker retry and its 2.5-second wait occur before acquiring the project-wide ScriptLock.
- The handler now acquires the lock only after checker results are ready, re-reads the latest `GOOGLE_STATUS` property while locked, merges this request's bounded results, persists the merged map, and releases the lock in `finally`.
- Added a source-regression assertion that checks the retry/sleep precedes lock acquisition and that the protected merge/persist section contains no `UrlFetchApp.fetch` or `Utilities.sleep`.
- **Verification boundary:** source was inspected after the edit, but the Python regression script has not been executed in this environment and no Apps Script runtime/concurrent test has run against this candidate change. The prior 40-attempt single-execution smoke test is not concurrency evidence.
- **Status:** targeted candidate remediation implemented; F-1210 remains WARN pending executed static regression checks, isolated Apps Script syntax/runtime tests, true overlapping concurrent executions, and review of any other long-running ScriptLock critical sections. No production deployment or live data changed.


### F-1210 additional remediation candidate — scheduled-post snapshot moved outside ScriptLock (2026-12-27)

- Reviewed another long-running critical section in `publishScheduledPosts`.
- The handler marked due posts as notified while holding the project-wide ScriptLock, then called `clearCache` and `autoSnapshot_` before releasing it. Snapshot work may involve Drive/file operations and does not need to be part of the atomic notification-flag update.
- Moved cache invalidation and `autoSnapshot_` to immediately after the `finally` block releases ScriptLock. The due-post flags remain written under the lock; push/email notifications remain after the snapshot and outside the lock as before.
- Added a source-regression assertion requiring snapshot work to occur after lock release.
- **Verification boundary:** candidate source inspected; regression script not executed here; no Apps Script syntax/runtime/concurrency test has been run. F-1210 remains WARN.
- No production Apps Script, live Sheets, Drive files, triggers, applicant data, or deployment changed. PR #226 remains Draft/unmerged.


### F-1210 additional remediation candidate — post image and post deletion secondary work (2026-12-27)

- Reviewed `updatePostImage` and `deletePost` critical sections.
- In `updatePostImage`, the Drive file creation/sharing and the corresponding post-row reference plus image-hash record remain serialized. Moved cache invalidation, Drive-backed `autoSnapshot_`, and activity logging after lock release.
- In `deletePost`, the Trash record move and sheet row deletion remain serialized to prevent partial mutation. Moved cache invalidation, snapshot creation, and activity logging after lock release.
- Added source-regression assertions for both lock boundaries.
- **Remaining limitation:** post-image Drive create/share still occurs while holding ScriptLock; moving it safely requires a stable post identity and a staged-upload/cleanup design. Registration Drive uploads remain under lock to preserve duplicate recheck + upload + row append consistency. No unsafe lock removal was attempted.
- **Verification boundary:** source-level boundary checks inspected after the edit; Python regression suite not executed; no Apps Script syntax/runtime/concurrency test performed. F-1210 remains WARN.
- No production Apps Script, live Sheets, Drive files, triggers, applicant data, or deployment changed. PR #226 remains Draft/unmerged.


## F-1210 additional remediation candidate — old-application archive secondary work (2026-12-27)

- Reviewed `archiveOldApps_`: the Trash append must precede clearing the corresponding Main-row personal fields, and both mutations must remain protected by the same project-wide ScriptLock to prevent concurrent row shifts or partial ownership changes. The 80-row batch bound remains unchanged.
- Moved only cache invalidation and AdminActivity logging out of the critical section. The handler now captures the archive result while locked, releases ScriptLock in `finally`, then invalidates public stats/home caches and writes the activity log when at least one row was archived.
- Added a source regression assertion for the lock boundary and retained the Trash-before-clear assertion. This is a candidate-source change; CI must execute the assertion before it is considered statically validated.
- No live Apps Script, Sheets, Drive, applicant data, trigger, or deployment changed. F-1210 remains WARN pending current-head CI, isolated runtime and true overlapping-concurrency evidence.

## 2026-12-28 — Admin API contract review and scheduled-post stable-ID safeguard

- Compared the five changed admin request/response paths against the candidate Apps Script source in `security-fixes/Candidate-V6-CAPTCHA-rate-limit.gs`. Corrected the earlier audit note: the PR does contain the candidate handlers; the unresolved boundary is whether the separately deployed Apps Script project matches this candidate.
- Source-level contract review found the five paths aligned: StatusNotes pagination; scheduled-post pagination; reader-question listing and fingerprint moderation; blocklist removal by normalized type/value; revision-history POST wrapper and partial-scan response.
- Corrected the blocklist UI's leading-apostrophe normalization so it submits the same normalized value the backend expects.
- Identified a stale-row hazard in scheduled-post actions. Added a stable-ID resolver that rejects fallback row IDs and duplicate IDs, resolves edit/publish/delete targets while holding ScriptLock, and moved the delete audit title outside the lock's local scope. Scheduled publish/delete now submit the stable post ID; scheduled-list editing is directed to the regular post list until that editor also supports stable IDs.
- Added seven cross-layer API assertions and two scheduled stable-ID assertions to `scripts/security-regression-audit.py`.
- **Verification boundary:** Workflow Security Policy passed on code SHA `b085761a36499aacdf517d0d6d785988603f2fa7`. Site Safety failed on that SHA because a new Python assertion referenced `esc` as a variable (test-script NameError, not an application runtime failure). The assertion was corrected in `91cadeb7b1111235a3969077c34615ce42611dbe`; workflows for that corrected code SHA and the latest docs-only SHA `6fcbf7b1affaf0c1a0eec025130877139903e186` are queued. No current-head Site Safety pass is available yet; do not mark this batch verified until it passes.
- **Runtime boundary:** no disposable Apps Script project was available through the GitHub connection. No production Apps Script deployment, Sheets, Drive files, triggers, applicant data, or outbound messages were touched. Deployed-project compatibility and all isolated runtime tests remain outstanding.
- F-1183, F-1195, F-1209 and F-1210 remain WARN/OPEN. PR #226 remains Draft and unmerged.


## 2026-12-29 — F-1195 durable edge quota and nonce replay candidate

- Confirmed from current Cloudflare documentation that SQLite-backed Durable Objects are available on Workers Free; free usage has separate Worker and Durable Object request/SQLite limits. This corrects the earlier assumption that Durable Objects necessarily require a paid plan.
- Added an isolated QuestionRateLimiter Durable Object to security-fixes/edge-worker-candidate/worker.js, with SQLite-backed rolling-hour request timestamps, one globally named instance, serialized quota operations, a 15-requests/hour cap per HMAC-derived client-IP key, and fail-closed behavior when the binding/storage is unavailable.
- Added one-time random nonce reservation to the quota decision. The signed Apps Script envelope now includes the nonce; a new signed /internal/consume-question route consumes it once. Replays and expired nonces are rejected by the Durable Object.
- Added wrangler.toml with a SQLite Durable Object binding/migration; updated the separate Apps Script integration patch to verify the nonce signature and consume the nonce before dispatch. The Apps Script patch remains documentation only and is not installed.
- Added unit coverage for 20 concurrent requests (expected 15 allowed / 5 limited), nonce one-time consumption, missing-binding fail-closed behavior, and signed nonce-consumption endpoint checks.
- Identity limitation: the key is derived from the Cloudflare edge-provided client IP, not a verified human identity. Shared public IPs share a bucket; changing IPs may create a new bucket. This is an abuse limiter, not proof of per-person fairness. F-1195 remains WARN/OPEN until this limitation is accepted or a stronger identity model is adopted, and deployed tests pass.
- Verification boundary: current Worker candidate code/tests are on the PR branch. The Actions runs for the updated Worker/test head are queued; no PASS is claimed yet. In-memory SQL tests do not prove real Cloudflare SQLite persistence, cross-location concurrency, alarms, or quota behavior.
- No Cloudflare account, Worker, secret, route, DNS record, Apps Script property, deployment, live Sheet/Drive data, trigger, email, or production website route was created or changed. PR #226 remains Draft/unmerged.


## 2026-12-29 — F-1209 CAPTCHA replay marker durable-store candidate

- Extended the same SQLite Durable Object with a six-hour CAPTCHA nonce table and signed /internal/consume-captcha endpoint. Apps Script supplies the existing 16-hex CAPTCHA token nonce plus a fresh HMAC signature; the Durable Object atomically accepts first use and rejects duplicates.
- Updated the isolated Candidate-V6-CAPTCHA-rate-limit.gs: checkCaptcha_ validates token structure, signature, age and answer; consumeCaptcha_ delegates the replay marker to the durable endpoint and fails closed on missing config/network/storage/replay. The candidate no longer treats a missing ScriptCache replay marker as unused.
- Removed the project-wide ScriptLock from verifyAndConsumeCaptcha_ in the candidate. Durable Object one-time insertion now serializes concurrent CAPTCHA consumption, avoiding a network call while holding the shared Apps Script lock.
- Updated scripts/security-regression-audit.py to assert the durable CAPTCHA route and absence of the old capused_ cache marker / CAPTCHA ScriptLock. Added Worker tests for first-use success, replay rejection and signed endpoint authentication.
- **Scope limitation:** CAPTCHA issuance rolling-window state, registration identity attempts, receipt attempts and other globalRateLimited_ buckets still use CacheService. F-1209 remains WARN/OPEN until those paths are separately addressed and real Durable Object + Apps Script runtime tests pass. F-1210 remains WARN; the candidate removes one shared lock use but no complete lock contention measurement exists.
- **Verification boundary:** the current Actions runs for the candidate changes are queued; no new PASS is claimed. No live Apps Script property, production deployment, Sheet/Drive data, trigger, email, Cloudflare account, Worker or route was changed. PR #226 remains Draft/unmerged.


## F-1235 — Fail-closed parsing for OTP-related cache counters — 2026-12-29

Static review found two security-sensitive counters still used permissive `parseInt(value || "0")` parsing:
- TOTP login failure counter `otp_fail`.
- Password-reset send counter `reset_sends`.

A malformed/partially numeric cache value could parse to `NaN`; comparisons such as `NaN >= 5` are false, silently bypassing the intended throttle. Updated the candidate source to accept only canonical non-negative decimal integers within JavaScript's safe-integer range. Missing cache entries still begin at zero because CacheService eviction remains a separate durability limitation; malformed entries now fail closed with a temporary-unavailable response.

Added a source regression assertion to `scripts/security-regression-audit.py`. This is a candidate-only hardening change. It does not make CacheService durable, prove early-eviction behavior, or close F-1209. New-head GitHub Actions validation is pending; no production Apps Script, properties, Sheets, Drive, triggers, email, or deployment changed.


## F-1236 — Static index sync failure reporting and retry signal — 2026-12-29

- Reviewed `syncStaticPages_()` after a prior fix surfaced failures from hub/index writes. The function writes `posts.html`, `sitemap.xml`, optional `en.html`, `feed.xml`, and category pages. Previously, any failed write could be obscured by an overall success result, preventing the caller from reliably treating the sync as incomplete.
- Candidate source now collects failed index paths, advances `SG_INDEX_SIG` only when every index write succeeds, stores `SYNC_INDEX_FAILURES` when any fail, and returns `ok:false` with the failed paths so deferred sync can retry.
- Added a source-regression assertion covering all four named hub/index writes, category-page failures, signature advancement only on full success, failure-state persistence, and the `ok:false` response.
- **Verification boundary:** this is a static source assertion, not a behavioral Apps Script mock/runtime test. It does not yet prove the deferred trigger actually retries, or that transient GitHub API failures recover in a deployed Apps Script runtime. The new PR-head CI run is queued; no PASS is claimed.
- No production Apps Script deployment, GitHub token/property, live Sheets/Drive data, trigger, Cloudflare resource, or production site was changed. PR #226 remains Draft/unmerged.


## F-1237 — Deferred static-sync retry path — 2026-12-29

- Followed syncStaticPages_() failure result through runDeferredSync_(). A false result is converted into an exception, the failure text is stored in SYNC_LAST_ERROR, and the run claim is released in finally.
- The handler increments SYNC_RETRY_COUNT and schedules delayed retries for attempts 1–3 (5, 10, and 15 minutes); after the third retry it records a deferred_sync_failed activity event instead of scheduling indefinitely.
- Added a source-regression assertion covering failure propagation, failure persistence, claim release, the three-retry bound, and retry-exhaustion logging.
- Verification boundary: static source assertion only; no trigger was created and no Apps Script runtime test was run. Scheduling still depends on Apps Script trigger authorization/quota and successful ScriptApp.newTrigger; the helper returns false if scheduling throws. The assertion does not prove that Google executes a scheduled trigger.
- No production triggers, Apps Script deployment, properties, Sheets/Drive data, email, Cloudflare resources, or live site were changed. PR #226 remains Draft/unmerged.

### F-1239 — Retry scheduling failures and swallowed fallback results
- **Finding:** `scheduleSync_()` returned false without recording why; `autoSnapshot_()` swallowed snapshot and static-sync failures in its synchronous fallback; `adminSyncAll` could report success with pending pages even when no continuation trigger was queued.
- **Fix in candidate:** persist and activity-log trigger creation failures; validate snapshot and static-sync result objects in the fallback; route fallback failures through bounded retry accounting; surface claim/continuation scheduling failures; return an explicit partial-failure response from Admin Sync All when pending work cannot be queued.
- **Validation:** added static source regression checks for all three paths. This is source-level coverage only; it does not prove Apps Script trigger authorization/quota or live scheduler execution.
- **Production impact:** none. Candidate code only; no Apps Script deployment, triggers, Sheets, Drive, or live site data changed.


## 2026-12-29 — PR #226 current-head CI verification after Worker test integration

- **Verified commit:** `a4b02abe47d4a309b00c33e00baa373c3ccac30b`.
- **Current-head workflows:** Site safety checks, Edge Worker Candidate Unit Tests, Workflow Security Policy, DevTools-throttled LCP verification, and Lighthouse performance audit all completed successfully.
- **Site Safety detail:** the `Run edge Worker candidate unit tests` step passed, followed by the admin security regression audit and backup/recovery safety audit; all remaining validation steps also passed.
- **Worker test boundary:** the Node.js unit suite uses an in-memory SQLite mock. It verifies candidate logic but does not prove Cloudflare SQLite/Durable Object persistence, cross-location concurrency, alarm execution, real DNS rebinding protection, or actual network egress behavior.
- **Open findings:** F-1183, F-1195, F-1209, and F-1210 remain WARN/OPEN. F-1195 additionally requires the candidate Apps Script integration to be installed and exercised in a separately authorized test deployment; the patch remains candidate-only. F-1209 still includes CacheService-backed counters beyond CAPTCHA replay. F-1210 still requires real Apps Script overlapping-execution and lock wait/hold measurements.
- **Safety:** no production Worker, route, DNS record, Worker secret, Apps Script deployment/property/trigger, production Sheet/Drive data, email, or live site configuration was changed. PR #226 remains Draft and unmerged.


## 2026-12-29 — F-1209 durable counter migration inventory

- Added `security-fixes/F-1209-DURABLE-COUNTER-MIGRATION-CANDIDATE.md` (commit `0995aa867197f0254fcd03a89410df927acc2cbb`).
- Inventory covers CAPTCHA issuance, generic global rate-limit buckets and their call-site policies, registration identity attempts, receipt global/per-application attempts, admin password failures, TOTP failures, and password-reset send throttling. Performance-only response caches are explicitly excluded.
- Defined a signed, allowlisted, atomic SQLite Durable Object counter API contract, privacy constraints, migration order, and required real-runtime/concurrency/expiry/replay/fail-closed tests.
- **Implementation boundary:** this is an inventory and migration contract, not a live handler migration. Existing Worker DO does not yet expose this generic counter API; Apps Script handlers still use CacheService for the listed counters. F-1209 remains WARN/OPEN.
- No production Worker, DO namespace, secret, route, DNS, billing, Apps Script deployment/property/trigger, Sheet/Drive data, or live site changed. PR #226 remains Draft/unmerged.


## 2026-12-29 — F-1209 fixed policy registry candidate

- Added `security-fixes/edge-worker-candidate/counter-policy.js` (initial commit `79e649835aefc320d6fb8836ac7bbe8ccf3996af`; policy-window correction `98be4cdd98fbf660a6afb858ddbf40416c3b5a81`).
- Encoded fixed policy IDs and limits for CAPTCHA issuance, registration global/identity, receipt global/per-application, admin password failures, TOTP failures, password-reset sends, and the named global rate-limit call sites. Corrected auth values against candidate source: TOTP 5 per 600 seconds; password-reset sends 5 per 3600 seconds; admin password failures 10 per 900 seconds.
- The registry is intentionally standalone and is **not imported by worker.js or Apps Script**. It is a policy contract for the next implementation/test batch, not an active rate limiter. Values for global helper policies must be rechecked against every call site before integration; policies must not be browser-selectable.
- **Status:** F-1209 remains WARN/OPEN. No generic signed counter endpoint, Apps Script migration, Durable Object runtime test, or real SQLite concurrency proof exists yet. Existing CacheService counters remain in place.
- No production Worker/DO, secret, route, DNS, billing, Apps Script deployment/property/trigger, Sheets/Drive data, or live site changed. PR #226 remains Draft/unmerged.


## 2026-12-29 — F-1209 atomic Durable Object counter core (candidate only)
- Added `security-fixes/edge-worker-candidate/durable-counter.js` with a serialized SQLite event counter, bounded policy/bucket/request identifiers, per-policy idempotency, rolling-window enforcement, cleanup alarm, and fail-closed storage errors.
- Exported the class from the isolated Worker candidate and added a separate `RATE_COUNTER` Durable Object binding/migration in its Wrangler candidate config.
- Added four F-1209 regression tests to the existing Worker candidate test suite: concurrent limit enforcement, policy/bucket isolation, replay/input validation, and storage-error fail-closed behavior.
- This is a tested-core candidate only. It is NOT connected to a public or Apps Script-facing Worker route, does NOT import or enforce `counter-policy.js`, does NOT migrate any Apps Script CacheService call site, and does NOT prove Cloudflare production SQLite behavior or cross-location concurrency.
- No Apps Script deployment, production Worker deployment, secrets, routes, DNS, Sheets, Drive, or live site data were changed. F-1209 remains WARN pending authenticated bridge integration, exact policy reconciliation, runtime tests, migration/rollback plan, and independent safety review.


## 2026-12-29 — PR #226 current-head CI and F-1209 bridge review

- **Verified commit:** `f6bd298d3a8c65b2acb75f664ce1982680a3e476`.
- **Current-head CI:** Site safety checks, Edge Worker Candidate Unit Tests, Workflow Security Policy, DevTools-throttled LCP verification, and Lighthouse performance audit all completed with **success**.
- **Worker candidate tests:** 36/36 passed, including atomic counter concurrency, policy/bucket isolation, replay/input validation, storage-error fail-closed behavior, and authenticated bridge checks. Tests use an in-memory SQLite mock; they do not prove real Cloudflare Durable Object persistence or cross-location concurrency.
- **F-1209 bridge review:** the authenticated `POST /internal/rate-counter` route resolves fixed limits from the candidate policy registry, rejects unknown policies and malformed/raw bucket identifiers, verifies HMAC, and returns 503 on missing binding/storage errors. The Apps Script caller and its production handler call sites are still not integrated.
- **Policy metadata caveat:** registry entries include `failClosed` flags, but the Worker bridge currently fails closed for every policy and does not read those flags. Do not interpret the flags as active per-policy behavior or introduce fail-open behavior until every call site and fallback contract is reconciled.
- **Remaining evidence:** F-1183 still needs actual runtime/egress and DNS-rebinding evidence; F-1195 needs a separately authorized Apps Script test integration and proof direct endpoint bypass is blocked; F-1209 needs real DO SQLite/restart/concurrency tests and CacheService migration; F-1210 needs real Apps Script overlap and lock wait/hold measurements.
- **Safety boundary:** no production Worker/DO, secret, route, DNS, billing, Apps Script deployment/property/trigger, production Sheets/Drive data, email, or live site configuration was changed. PR #226 remains Draft and unmerged.


## 2026-12-29 — F-1183 outbound egress evidence hardening (candidate only)

- Reviewed current Cloudflare Workers Fetch documentation (updated 2026-12-22). It states that deployed Worker global `fetch()` blocks direct IPv4/IPv6 literals and hostnames resolving to private, loopback, link-local, broadcast, or internal Cloudflare IP ranges. It documents status outcomes including HTTP 530/error 1016 for private/reserved DNS targets and HTTP 409/error 1024 or 1001 for internal Cloudflare ranges. See the official [Workers Fetch documentation](https://developers.cloudflare.com/workers/runtime-apis/fetch/).
- The candidate egress handler already uses `redirect: "manual"`, so a redirect destination is returned for separate review and is not fetched automatically. Existing mocked unit coverage verifies this behavior.
- Hardened failure semantics: an outbound fetch exception (including a runtime DNS/private-address block) now returns HTTP 502 with `success:false`; it can no longer be misreported as a successful URL check with `success:true`.
- Added candidate unit coverage for simulated runtime DNS/network blocking and unusual IPv4/IPv6 literal encodings.
- **Evidence boundary:** mocked tests do not prove Cloudflare's deployed DNS resolution behavior, DNS rebinding resistance across resolution/connection, actual egress destination, or redirect handling in a deployed Worker. The Cloudflare documentation is platform behavior evidence, not an execution receipt for this candidate. A deployed isolated Worker test is still required before F-1183 can be closed.
- No Worker was deployed; no secrets, routes, DNS, billing, Apps Script deployment/properties/triggers, Sheets/Drive data, or production site settings were changed. PR #226 remains Draft/unmerged.


## 2026-12-29 — F-1195 Apps Script envelope verification (candidate only)

- Added verifyEdgeQuestionEnvelope_() to the isolated security-fixes/Candidate-V6-CAPTCHA-rate-limit.gs candidate. It validates the 13-digit fresh timestamp, 64-hex pseudonymous visitor key, 32-hex nonce, bounded raw body, 64-hex HMAC, SHA-256 body hash, canonical HMAC message, and the exact askQuestion action.
- doPost_internal() now rejects unsigned direct askQuestion POSTs. A signed envelope is verified before dispatch; the nonce must then be consumed through the Worker /internal/consume-question endpoint using EDGE_QUESTION_CONSUME_URL and the shared EDGE_HMAC_SECRET. Missing configuration, invalid signature, replay, or unavailable Worker fails closed.
- Added a regression test to the existing Worker candidate test suite that executes the Apps Script verifier with mocked Apps Script Utilities and covers valid signature, direct/unsigned request, altered body, invalid MAC, malformed visitor key, wrong action, and stale timestamp.
- Integration gap: current generated/static post-page JavaScript still posts askQuestion directly to the Apps Script URL. It must be migrated to the Worker endpoint in a separately tested frontend candidate before this backend candidate can work end-to-end. No Worker URL or secret has been invented or embedded.
- Status: F-1195 remains WARN/OPEN. The latest candidate code has not yet passed its new CI run; the test is not yet independently executed in a real Apps Script runtime; no deployed Worker nonce-consumption test or direct-origin bypass proof exists.
- No production Apps Script deployment, Script Properties, triggers, Worker/DO, secrets, routes, DNS, billing, Sheets/Drive data, email, or live site settings were changed. PR #226 remains Draft/unmerged.


### F-1195 follow-up — frontend candidate routing and nonce test

- Follow-up to the earlier progress note: the candidate generator was subsequently changed to read EDGE_QUESTION_URL from Script Properties and send askQuestion only to that Worker endpoint. It shows a service-unavailable message when the setting is empty; it does not fall back to the Apps Script URL. Existing likePost routing remains unchanged.
- Added candidate tests for the Apps Script dispatch rejecting direct unsigned askQuestion requests and for the nonce-consumption helper requiring the exact HTTPS /internal/consume-question path, a signed timestamp/nonce, and redirects disabled.
- A test run exposed a counter-bridge HMAC canonicalization mismatch (literal backslash-n versus newline); the Worker canonical string was corrected. The next complete unit-test run is queued; do not mark it passed until its result is available.
- F-1195 remains WARN/OPEN pending passing CI, generated-page runtime validation, deployed Worker/Apps Script integration, real nonce replay test, and direct-origin bypass proof. No production configuration or data was changed.


## 2026-12-29 — F-1210 refreshed lock inventory (static candidate review)

- Re-scanned the current isolated Candidate-V6 Apps Script file after the recent candidate edits. Current totals: 51 lock acquisition sites (49 ScriptLock, 2 UserLock, 0 DocumentLock), 32 waitLock calls, 19 tryLock calls, and 51 releaseLock calls.
- Observed timeout values across lock calls: 2,000 ms ×1; 3,000 ms ×15; 5,000 ms ×4; 10,000 ms ×3; 15,000 ms ×27; 20,000 ms ×4. Maximum configured wait remains 20 seconds.
- Highest-impact shared ScriptLock users include scheduled publishing (20 s), payment-email outbox enqueue/process (15 s), multiple doPost_internal/doGet_internal mutation paths (10–20 s), approved-comment aggregation (15 s), and application-fee configuration paths (15–20 s). Short fail-closed reservation paths include CAPTCHA issuance (3 s), registration identity (2 s), receipt attempts (3 s), and sync-run coordination (3 s).
- This is source-level counting only. It does not establish lock hold duration, contention frequency, overlap behavior, throughput, or whether every critical section can safely be narrowed. The doPost_internal/doGet_internal line groups include multiple independent branches, not one continuous critical section.
- Disposition: F-1210 remains WARN/OPEN. Next safe step is a controlled, disposable Apps Script test harness that measures acquisition wait/hold time and overlapping execution for representative read, write, and outbox paths; no production execution or lock removal is authorized by this static inventory.
- No production Apps Script deployment, triggers, Sheets/Drive data, Worker, secrets, routes, DNS, billing, or live site settings were changed.


## 2026-12-29 — F-1195 Durable Object request-path concurrency refinement (candidate only)

- Reviewed current Cloudflare Durable Objects guidance: `blockConcurrencyWhile()` is intended primarily for constructor initialization/migrations and should be used sparingly during request handling; synchronous SQLite operations execute atomically without wrapping each request in an additional concurrency block. See [Cloudflare Durable Object rules](https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/).
- Updated `security-fixes/edge-worker-candidate/worker.js`: retained `blockConcurrencyWhile()` for one-time schema initialization only; removed the per-request wrapper around question/CAPTCHA quota SQL operations. The quota count-and-insert and nonce read-and-consume sequences now execute as synchronous SQL operations before any alarm-scheduling await. Cleanup alarm scheduling remains after successful inserts.
- Updated `worker.test.js` to assert the quota's 20-request concurrent test still permits exactly 15 and rejects 5, and that the mock observes only the single constructor initialization call to `blockConcurrencyWhile()`. Alarm scheduling is expected once for each accepted reservation.
- **Verification boundary:** candidate source and regression tests updated; the new PR-head CI run must pass before this refinement is considered test-verified. The test harness uses an in-memory SQLite mock and does not prove deployed Cloudflare behavior, real SQLite persistence, or cross-location concurrency.
- **Status:** F-1195 remains WARN/OPEN pending passing CI, generated-page/runtime validation, separately authorized Worker/Apps Script integration, replay test against the deployed isolated environment, and direct-origin bypass proof.
- **Safety:** candidate branch only. No production Worker, Durable Object, secret, route, DNS, billing, Apps Script deployment/property/trigger, production Sheets/Drive data, email, or live site configuration was changed. PR #226 remains Draft and unmerged.


## F-1210 — Isolated ScriptLock contention runtime evidence (2026-12-30)

- **Environment:** brand-new disposable Apps Script project `Alamin Security Test`; synthetic harness only. No production Apps Script deployment, production spreadsheet, Drive file, email, live URL, or production trigger was used.
- **Harness run ID:** `cd90588a-7585-4998-87c0-e3695e4082e1`.
- **Observed result:** `CONTENTION_OBSERVED`; expected workers 12, observed 12, completed 12, lock timeouts 0, errors 0; 11 workers waited at least 50 ms; total wait 1,295 ms; maximum wait 486 ms; average wait 108 ms.
- **Cleanup:** `isolatedLockTestCleanup` returned `{"status":"CLEANED"}`; only harness-prefixed ScriptProperties and triggers with handler `isolatedLockTestWorker_` were targeted.
- **Interpretation:** PASS for the narrow claim that 12 synthetic executions in the disposable project contended on the same ScriptLock and all completed without timeout/error. This is not a measurement of production traffic or a proof of endpoint-level correctness, lock hold-time impact, or effectiveness of candidate lock-scope changes.
- **Candidate source review:** the current candidate still contains multiple project-wide ScriptLock users; e.g. `publishScheduledPosts` retains its atomic sheet scan/notification-flag update under the lock and moves cache invalidation, snapshot and notifications outside it. Shared-sheet read/modify/write sections must remain atomic unless endpoint-specific concurrency tests prove a safe alternative.
- **Disposition:** F-1210 remains **WARN / OPEN** pending mapping of representative production candidate critical sections to isolated endpoint-level overlap tests, bounded-timeout/failure-path tests, and lock wait/hold measurements for those paths. Do not infer production contention frequency from this synthetic wave. No production data, credentials, deployment, or live integrations were changed.

## 2026-12-30 — F-1209 binding reconciliation and exact-head CI verification

- Reconciled the F-1209 candidate configuration against the exact current source: `wrangler.toml` declares two independent SQLite Durable Object bindings, `QUESTION_LIMITER` for question/CAPTCHA nonces and `RATE_COUNTER` for the atomic security-counter bridge. The Apps Script bridge reads `EDGE_RATE_COUNTER_URL`; its Worker path is `/internal/rate-counter`. The candidate README now documents these exact names and warns against mixing properties from separate helper revisions.
- Documentation-only commit: `e6c428f4b851d40e2c1cf15519e5ea3407d2f735`.
- All five workflows attached to this exact head completed successfully: Edge Worker Candidate Unit Tests (run `52715982107`), Site safety checks (`52715981966`), Workflow security policy (`52715982026`), Lighthouse performance audit (`52715982142`), and DevTools-throttled LCP verification (`52715981962`).
- This CI result verifies the repository's candidate tests and configured checks only. It does not close F-1183 DNS/private-IP SSRF, F-1195 trusted per-visitor identity/direct-origin bypass, F-1209 full migration away from evictable CacheService, or F-1210 production-representative ScriptLock contention. Disposable Apps Script/Sheets/Drive/browser runtime validation remains outstanding.
- PR #226 remains Draft, open, and unmerged. Mergeability is currently true, but no merge or production deployment is authorized by this verification record. No production Apps Script deployment, production data, triggers, Worker routes/secrets, billing, or live integrations were changed.
