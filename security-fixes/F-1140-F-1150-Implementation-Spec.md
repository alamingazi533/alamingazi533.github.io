# F-1140 / F-1150 implementation specification (isolated candidate)

Status: design-ready; implementation is intentionally gated pending Apps Script runtime test coverage.

## F-1140 — durable payment-verification email outbox

### Required data contract
Create a dedicated `PaymentEmailOutbox` sheet with headers:
`EventKey, AppId, Recipient, ApplicantName, CreatedAt, State, Attempts, NextAttemptAt, LastError, SentAt`.

- Event key is deterministic: `payment-verified:<AppId>`. Never enqueue a second event for the same application/event.
- States: `PENDING`, `SENDING`, `SENT`, `DEAD`.
- Enqueue only on a transition into `ভেরিফাইড`; status update remains successful even if email quota is unavailable.
- A worker claims one eligible row under ScriptLock, marks it `SENDING`, increments Attempts, then releases the lock before calling MailApp.
- On success, mark `SENT`; on failure, return to `PENDING` with bounded exponential backoff. After 5 attempts mark `DEAD`.
- Recover stale `SENDING` claims after a bounded lease (e.g. 15 minutes).
- Check quota before each send; do not consume attempts when quota is below the reserve.
- Install at most one 15-minute time-driven trigger. Trigger setup must be idempotent.
- Worker must re-read the application and verify its current payment state is still `ভেরিফাইড` before sending.
- No recipient or message body is exposed through public endpoints. Admin visibility should show counts only unless a separately authenticated detail view is designed.

### Duplicate-delivery limitation
Apps Script MailApp does not provide an idempotency key or transactional send+sheet update. A crash after MailApp accepts a message but before the row is marked SENT can still cause a duplicate on retry. The implementation must document this at-least-once delivery limitation; it must not claim exactly-once delivery.

## F-1150 — complete StatusNotes pagination

### API contract
Keep existing `getStatusMessages` response compatibility for the first page while adding:
- `offset` (integer >= 0, default 0)
- `limit` (integer 1..200, default 200)
- `messages` (map)
- `nextOffset` (integer or null)
- `hasMore` (boolean)
- `total` (number of data rows)

Use a deterministic newest-first page order. Duplicate AppId rows must resolve consistently: latest UpdatedAt/row occurrence wins. The UI must accumulate pages into a temporary map and replace `window.__statusMsgs` only after all pages succeed. If any page fails, retain the previous map and do not render a partial result. Prevent concurrent refreshes from applying stale responses.

### Required compatibility
- Existing `setStatusMessage` behavior and 500-character limit remain unchanged.
- The admin list must not wait forever: enforce a maximum page count derived from total rows and stop on invalid/non-advancing offsets.
- Preserve user edits in active inputs while pages load.

## Acceptance tests before integration
1. Two concurrent verification updates for one AppId create one outbox event.
2. Repeated verification request after SENT does not enqueue or send again.
3. Quota below reserve defers without incrementing Attempts.
4. MailApp exception schedules backoff; attempts 1..5 then DEAD.
5. Stale SENDING lease recovers; concurrent workers never claim the same live row.
6. Application no longer verified before worker send -> suppress and mark cancelled/dead.
7. Crash between send and SENT update is documented as possible duplicate delivery.
8. Pagination empty, 1, 200, 201, 500, and >500 rows.
9. Duplicate AppId notes resolve to latest note.
10. Failed middle page leaves previous UI map untouched.
11. Concurrent refreshes cannot overwrite newer map with older response.
12. Existing single-page callers continue to receive `success` and `messages`.

## Safety boundary
This spec is stored on the isolated audit branch only. It does not create a sheet, install a trigger, send email, modify production Apps Script/Sheets, or deploy the website. Runtime tests must run in a separate blank Apps Script project with synthetic data before the candidate is eligible for integration.


## F-1221 — Test matrix and operational runbook

### Synthetic test fixture
Use a disposable spreadsheet and synthetic applicant records only. Never copy live applicant names, phone numbers, emails, payment references, or uploaded evidence into the test project.

### Outbox test cases
| Case | Setup | Expected |
|---|---|---|
| Duplicate enqueue | Same AppId verified twice concurrently | One EventKey row |
| Already sent | Existing SENT event | No new event |
| Low quota | Remaining quota at/below reserve | PENDING; Attempts unchanged |
| Send exception | MailApp throws | PENDING with NextAttemptAt |
| Retry exhaustion | Five failed attempts | DEAD |
| Stale claim | SENDING older than lease | Eligible for recovery |
| Changed payment | App no longer verified | Suppress send |
| Crash window | Simulate send accepted, state update fails | Document possible duplicate; no exactly-once claim |

### Pagination test cases
Test row counts 0, 1, 199, 200, 201, 500, 501, 1,000 and 5,000. Include duplicate AppIds with different UpdatedAt values, blank IDs, blank messages, malformed offsets, maximum limits, and a simulated failed middle page. Verify that the client retains its previous complete map until the replacement map is fully loaded.

### Operational safeguards
- Test worker execution manually before installing a time trigger.
- Verify trigger count is exactly one after repeated setup.
- Ensure worker logs never include email address or message body.
- Ensure pagination endpoints require the existing admin authentication check.
- Record execution duration and sheet row counts; stop safely before Apps Script execution limits.
- No bulk email test: send only to a controlled test inbox explicitly configured in the disposable project.
