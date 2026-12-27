# F-1140 Payment Email Outbox — Isolated Runtime Test Runbook

## Scope and safety
Run only in a disposable Apps Script project connected to a disposable spreadsheet. Use synthetic application rows and a controlled test inbox owned by the tester. Never copy production applicant names, emails, phone numbers, transaction IDs, or attachments. Do not deploy this candidate to the live web app for testing.

The candidate creates a sheet named `PaymentEmailOutbox` and a 15-minute time-driven trigger named `processPaymentEmailOutbox_` when a verified-payment notification is first queued. The trigger runs as the script owner and requires Apps Script authorization for Sheets, ScriptApp, and MailApp.

## Synthetic Main sheet fixture
Use the exact Main-sheet column layout from the disposable copy of the project. Create one synthetic row with:
- Column B: `Test Applicant`
- Column F: the controlled test inbox
- Column O: a synthetic unique application ID, e.g. `TEST-OUTBOX-001`
- Column V: payment status `ভেরিফাইড`

Do not use a real applicant record. If the project uses a different Main-sheet header/layout, stop and reconcile it before testing.

## Test sequence
1. Run the candidate in the isolated project and authorize only the requested test-project scopes.
2. Call `enqueuePaymentVerifiedEmail_("TEST-OUTBOX-001")` twice. Expect one deterministic EventKey row, not two.
3. Confirm exactly one `processPaymentEmailOutbox_` trigger exists after repeated enqueue calls.
4. Run `processPaymentEmailOutbox_` manually with available quota. Expect one test email and state `SENT`; run it again and confirm no second email is sent.
5. Set the outbox row back to `PENDING`, lower the quota / use a test stub that reports 30 or fewer remaining messages, and run the worker. Expect state remains `PENDING` and Attempts does not increase.
6. In the isolated project only, force `MailApp.sendEmail` to throw. Expect attempts to increase and the row to return to `PENDING` with a future NextAttemptAt.
7. Repeat controlled send failures until Attempts reaches 5. Expect `DEAD`; no sixth attempt.
8. Set a row to `SENDING` with NextAttemptAt older than 15 minutes. Run the worker; expect lease recovery to `PENDING` and eligibility on the next worker run.
9. Change the synthetic Main row's payment status away from `ভেরিফাইড` before worker execution. Expect notification suppressed and row marked `DEAD`.
10. Call enqueue again for an already verified row after simulating a missing trigger. Expect trigger setup to be retried without creating a duplicate outbox row.
11. Simulate the crash window after MailApp accepts the email but before the outbox is marked `SENT`. Document that lease recovery can send a duplicate; this design is at-least-once, not exactly-once.

## Acceptance and evidence
Record the synthetic row count, outbox state transitions, attempt values, trigger count, test inbox receipt count, and execution logs. Do not include the test inbox address in a public audit log. A successful JavaScript parse is not a substitute for these runtime checks.

## Known behavior
- The worker processes one due message per 15-minute trigger invocation.
- Quota at/below the reserve pauses without consuming an attempt.
- Retry delays use bounded exponential backoff (5, 10, 20, 40, 80 minutes, capped at 6 hours); the 15-minute trigger cadence means actual retry time may be later.
- Five send failures lead to `DEAD`.
- MailApp send and spreadsheet state update are not transactional. A crash between them can produce a duplicate on lease recovery.
