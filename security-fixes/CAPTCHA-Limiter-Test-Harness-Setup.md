# CAPTCHA limiter isolated test harness — setup and use

## Safety
- Use a brand-new, empty Apps Script project created only for testing.
- Do not copy production Script Properties, spreadsheet IDs, OAuth tokens, secrets, triggers, or deployment settings.
- Add only `CAPTCHA-Limiter-Test-Harness.gs` to that test project.
- The harness has no `doGet` or `doPost`, creates no web app, and has no Sheets/Drive/Gmail/network calls.
- It only uses ScriptLock, ScriptCache, Logger, and local time.
- Never paste production secrets into the test project.

## Setup
1. Open Google Apps Script and create a new standalone project named `CAPTCHA limiter isolated test`.
2. Leave its manifest and Script Properties at their defaults; do not connect a spreadsheet.
3. Add a script file and paste the contents of `CAPTCHA-Limiter-Test-Harness.gs`.
4. Save. Select `captchaLimiterTestReset` and click Run; complete the standard authorization prompt for this isolated project.
5. Select `captchaLimiterTestSequential` and click Run. Open the execution log.

## Sequential expected result
The log should report exactly 120 `ALLOWED`, 5 `LIMITED`, and zero lock timeouts/errors. If not, record the output and stop; do not attempt production.

## Concurrent test
1. Run `captchaLimiterTestReset` once.
2. Start three separate editor executions of `captchaLimiterTestConcurrentBatch` close together (each run makes 40 attempts). Use separate browser tabs/windows if needed.
3. Run `captchaLimiterTestInspectState` after all three finish.
4. Expected retained count is 120 if all requests completed within the same 60-second window and cache state was retained. Any `LOCK_TIMEOUT` or count below 120 is a performance/contestion signal; repeat at lower concurrency and preserve each execution log.
5. To test the cap, run one additional batch; accepted reservations should remain at zero for that batch while all 120 prior timestamps are still within the rolling window.

## Cleanup
Run `captchaLimiterTestReset`. Then delete the test Apps Script project if it is no longer needed.

## Limitations
- This harness validates the reservation algorithm in isolation, not the full site's frontend, signed CAPTCHA verification, or interactions with the production app.
- ScriptCache may evict data early. A reset/eviction during testing invalidates a strict cap comparison; record it as inconclusive, not a pass.
- ScriptLock is project-wide. Because this isolated project contains only the harness, it does not reproduce contention from the full application. Full lock-contention testing requires a separate copy of the complete candidate source in another isolated project, followed by careful verification that no production resources are referenced.
- No test has been run by the assistant. The user must run the functions in the new isolated Apps Script project and share the execution logs for interpretation.
