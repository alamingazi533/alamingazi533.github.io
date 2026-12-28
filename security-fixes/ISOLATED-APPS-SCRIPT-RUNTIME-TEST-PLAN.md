# Isolated Apps Script Runtime Test Plan — PR #226

Status: preparation only. No runtime test has been executed by this document.

## Non-negotiable isolation boundary
- Create a brand-new disposable Apps Script project and a brand-new disposable Google spreadsheet.
- Copy only the candidate source from this PR branch into that project. Do not connect the production spreadsheet, production Drive folders, production web app, production triggers, GitHub deployment, or any production Script Properties.
- Use synthetic records only. Do not copy applicant names, phone numbers, email addresses, transaction IDs, uploaded files, passwords, tokens, CAPTCHA secrets, or other production data.
- Keep outbound integrations disabled. Stub or replace MailApp, UrlFetchApp, Telegram, OneSignal, and any push/email sender during automated tests. Do not send messages to real users.
- Do not install time-driven triggers during the first test pass. Test worker functions manually with mocked services; test trigger creation only in the disposable project after manual review.
- If a test unexpectedly references a production URL, production spreadsheet ID, real recipient, or live credential, stop immediately and discard the test fixture.

## Before execution
1. Confirm the candidate commit SHA and record it in the test log.
2. Create a blank test spreadsheet with synthetic Main and other required sheets. Use only fictitious IDs such as TEST-APP-0001.
3. Add a test-only configuration guard that rejects production spreadsheet IDs, production URLs, and non-test recipient domains.
4. Make a copy of the untouched blank fixture before each destructive restore/backup test.
5. Record test case ID, setup, expected result, observed result, execution time, and sanitized error category. Never log secrets or personal data.
6. Use Apps Script editor executions in the disposable project; do not deploy a web app for the first pass.

## Runtime test matrix

### A. CAPTCHA and CacheService
- Empty state: first valid issuance reservation succeeds.
- Rolling window: 120 reservations may succeed within the configured 60-second window; the next reservation is rejected.
- Expiry: timestamps older than the rolling window are ignored.
- Corrupt cache JSON / non-array state: issuance fails closed.
- Cache read/write exception: issuance fails closed and releases the lock.
- Simulated early eviction: document that the temporary rate limit can reset; this is a known platform limitation, not a passing durability test.
- Global counter: valid sequence reaches the configured limit; malformed, negative, fractional, unsafe-integer and cache-error cases follow the configured fail-open/fail-closed policy.
- Registration identity counter: three allowed reservations then denial; malformed cache, cache exception and lock contention deny safely.
- Never describe CacheService-only controls as durable quotas.

### B. LockService contention
- Hold the project lock in one controlled execution and call each lock-protected reservation from a second execution.
- Verify bounded timeout behavior, fail-closed result for sensitive operations, and lock release after success, early return and exception.
- Record wait duration and timeout count without logging identifiers.
- Test only low-volume synthetic concurrency. Do not run a production load test.
- Confirm that project-wide contention can affect unrelated routes; do not claim this risk is eliminated.

### C. Pagination and stale-response handling
- Test status-note/application-list pagination at 0, 1, 199, 200, 201, 500, 501, 1,000 and 5,000 synthetic rows where the relevant endpoint supports those sizes.
- Include duplicate synthetic AppIds, blank IDs, blank messages, malformed offsets, negative offsets, fractional values, unsafe integers, maximum page size and non-advancing cursors.
- Simulate a failed middle page: the UI must retain the previous complete map and must not publish partial data.
- Simulate two overlapping refreshes: the older response must not overwrite the newer result.
- Confirm existing first-page callers retain their documented response shape.

### D. Reader-question moderation
- Create synthetic question rows with unique, duplicate and stale fingerprints.
- Reorder rows between list and moderation calls.
- Confirm only one unique matching record can be changed; stale or duplicate matches are refused.
- Confirm client-provided row numbers cannot select a different record.
- Verify authentication checks remain in force.

### E. Backup, preview and restore
- Use only synthetic sheets and files in the disposable Drive environment.
- Test valid backup, empty backup, malformed CSV, oversized preview, missing file, duplicate restore, name collision and partial restore failure.
- Confirm preview performs no writes.
- Confirm restore refuses collisions or follows the explicitly documented duplicate-safe behavior.
- Compare before/after row counts and synthetic record hashes. Keep an untouched fixture copy for recovery.
- Never test restore against the production Drive folder or live spreadsheet.

### F. Drive applicant-image privacy
- Use synthetic files created solely for the test.
- Test already-private, successfully changed, permission-denied, missing-file and folder-enumeration-failure outcomes.
- Verify actual resulting permissions rather than trusting attempted-change counts.
- Confirm partial failures are reported and retries skip files already private.
- Do not copy or modify production applicant uploads.

### G. Payment email outbox
- Replace MailApp with a test stub that records calls only; it must never send a real message.
- Test duplicate enqueue, already-SENT, low-quota reserve, send exception, retry backoff, fifth failure to DEAD, stale SENDING lease, changed payment status and concurrent claim attempts.
- Test trigger setup as a separate mocked/idempotency case; do not install a live time trigger until reviewed.
- Simulate acceptance followed by failure to persist SENT. Record the at-least-once duplicate window; do not claim exactly-once delivery.
- Verify logs omit recipient addresses and message bodies.


### B2. Automated isolated ScriptLock contention wave (after first-pass review)
- Harness: `security-fixes/ISOLATED-SCRIPTLOCK-CONTENTION-HARNESS.gs`.
- Use only a brand-new disposable Apps Script project with no production libraries, spreadsheet IDs, credentials, or triggers.
- Review the harness, then paste it as one new `.gs` file in that disposable project. It uses only ScriptProperties, ScriptLock, Utilities.sleep and twelve one-shot time triggers; it does not call Sheets, Drive, MailApp, UrlFetchApp or production endpoints.
- Run `isolatedLockTestStartWave()` once and note the returned run ID. Wait 15 seconds, then run `isolatedLockTestCollect()`. If status is `INCOMPLETE_WAIT_AND_COLLECT_AGAIN`, wait 10 seconds and collect again. If status is `NO_CONTENTION_OBSERVED_RETRY`, repeat the wave once; do not label that as a pass. `CONTENTION_OBSERVED` is evidence only that executions waited on the same disposable ScriptLock; record completed workers, timeouts, total/max/average wait, and candidate SHA.
- Run `isolatedLockTestCleanup()` after collecting evidence. It deletes only triggers whose handler is `isolatedLockTestWorker_` and Script Properties with this harness's two prefixes.
- This harness measures lock contention in the disposable project; it does not test the production application's endpoint-level correctness, CacheService eviction, or live user impact. Those remain separate cases.
- Trigger scheduling is platform-controlled. A completed wave with no measured wait is inconclusive, not a pass. Any timeout/error must be investigated and rerun after correction.
- The assistant cannot execute Apps Script inside the user's Google account from the GitHub connector. The harness is prepared in the PR branch; actual execution logs must be supplied from the disposable Apps Script project before the finding can be marked runtime-verified.

### H. Application-ID administration and follow-up date/time (F-15)
- Use only a new disposable Main sheet and Trash sheet with synthetic records such as `TEST-APP-0001`; do not import production rows or IDs.
- List the synthetic applications, then insert or delete a row above the selected target. Update status, private note, payment status and follow-up by the retained Application ID; confirm only the matching record changes.
- Repeat each mutation with a missing, malformed, `N/A`, and duplicate Application ID. Every ambiguous or invalid request must fail closed and leave all synthetic rows unchanged.
- Bulk-update two valid IDs and confirm only those records change. Then submit a duplicate ID and a list containing one nonexistent ID; the request must be rejected before any record is changed.
- Delete one synthetic application by ID. Confirm its complete payload and ID appear once in Trash and that no other Main row is deleted.
- Restore by Application ID. Confirm exactly one Trash match is restored, the matching Trash item is removed, and an already-active ID or duplicate Trash ID is refused.
- In the admin UI, confirm records without a valid Application ID have status/note/delete/bulk actions disabled. For application Trash records without an ID, confirm Restore is unavailable rather than falling back to a row number.
- Follow-up date/time: test a valid ISO UTC timestamp from the `datetime-local` UI, a legacy date-only value, clearing the field, invalid calendar dates (for example February 30), invalid clock values and unsupported timezone suffixes. Verify the stored Date round-trips to the expected instant.
- Before and after each destructive case, record synthetic row counts and hashes. Keep a pristine fixture copy for reset; never use production applications, Sheets, Drive folders or credentials.

## Evidence and exit criteria
- Publish a sanitized table of PASS / FAIL / BLOCKED per case, including candidate SHA and test environment description.
- A test is PASS only when the expected result is observed in the isolated Apps Script runtime. Static parsing and Node-based mocks are separate evidence categories.
- Mark platform-dependent cache eviction, true multi-execution lock behavior, Drive permissions, Sheets persistence and trigger authorization BLOCKED until tested in the real isolated Apps Script environment.
- Any failure blocks integration of the affected candidate change until fixed and retested.
- Keep PR #226 Draft and unmerged. No production Apps Script deployment, live Sheet/Drive mutation, outbound email, trigger, or site deployment is authorized by this test plan.

### D. Scheduled-post stable-ID actions
- Seed synthetic scheduled posts with unique stored IDs in column D. Request a paginated list and retain one post's ID.
- Insert/delete another synthetic row above the target after listing; publish/delete by the retained ID and confirm the intended post—not the old row occupant—is targeted.
- Duplicate a stored post ID; both edit and delete requests must fail closed without changing either row.
- Use a fallback ID shaped like `r12` or omit the ID; scheduled-list actions must be disabled and the backend stable-ID resolver must reject the request.
- Verify the scheduled-list UI no longer offers row-only Edit; editing remains available through the regular post list until its editor also carries a stable ID.
- Confirm deletion writes the correct synthetic record to Trash and the endpoint returns success after the audit log uses the captured title.
