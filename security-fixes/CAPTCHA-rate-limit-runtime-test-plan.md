# CAPTCHA issuance limiter — non-production runtime test plan

## Purpose and safety boundary
Validate the isolated candidate's `reserveCaptchaIssue_()` behavior without touching the live Apps Script deployment, production spreadsheet, GitHub Pages default branch, or production triggers.

**Do not run these tests against the production deployment.** Create a separate Apps Script test project and a separate test deployment. Use no production spreadsheet IDs, credentials, secrets, or user data.

## Before testing
1. Make a copy of the candidate code into a new, isolated Apps Script test project.
2. Keep the test project's Script Properties, Cache, triggers, and deployment separate from production.
3. Use a test-only `doGet` route that calls the same reservation function and returns only a generic allowed/limited result and elapsed time. Do not expose cache keys, timestamps, secrets, or internal error text.
4. Confirm the test project has no production spreadsheet IDs or external side effects.
5. Record the deployment version and test time so results can be reproduced.

## Test cases
| ID | Test | Expected result |
|---|---|---|
| RT-01 | Send one request to the test route | First request is allowed. |
| RT-02 | Send repeated requests sequentially, below the threshold | Requests are allowed until the configured cap is reached. |
| RT-03 | Send more than 120 requests inside one rolling 60-second period | No more than 120 reservations should be accepted while the cache state remains present; later requests are limited. |
| RT-04 | Send concurrent requests from multiple clients | Accepted reservations must not exceed the cap while the same cache state remains available; record latency and lock timeouts. |
| RT-05 | Continue requests after 60 seconds from earlier reservations | Earlier timestamps age out and new reservations become allowed. |
| RT-06 | Hold the ScriptLock from a separate test-only function, then call the route | After the 3-second tryLock timeout, the route fails closed with the generic retry response. |
| RT-07 | Exercise a test-only cache-read/write failure path | Reservation fails closed; no challenge is issued. |
| RT-08 | Exercise normal CAPTCHA challenge creation and verification in the isolated project | Valid signed challenge succeeds once; replay is rejected. |
| RT-09 | Run the existing test project's other ScriptLock-using actions while issuing CAPTCHA requests | Measure whether CAPTCHA requests are delayed/rejected and whether unrelated actions regress. |

## Evidence to capture
- Total requests, accepted reservations, limited responses, and request latency.
- Number of concurrent clients and the exact test window.
- Whether any lock timeout occurred.
- Whether the CAPTCHA can still be solved normally and whether replay is rejected.
- Test deployment version and a redacted log. Never include secrets, real applicant data, or production identifiers.

## Pass / stop criteria
- Stop immediately if the test project unexpectedly references production data or causes any external side effect.
- Treat RT-03/RT-04 as failed if accepted reservations exceed 120 within a rolling 60-second period while the cache entry is known to remain present.
- Treat RT-06/RT-07 as failed if the endpoint issues a challenge after lock/cache reservation failure.
- Treat RT-09 as a performance warning if normal operations experience material delay or repeated temporary failures.
- A passing isolated test is not permission to deploy to production. Production rollout requires a separate explicit review and approval.

## Known limits
- ScriptCache entries may be evicted before their requested expiration. A cache eviction can reset the observed count; this design is not a durable hard quota.
- ScriptLock is shared by every execution in this Apps Script project. The candidate contains 35 ScriptLock acquisition sites, including 27 `waitLock` calls (up to 20 seconds in the inspected source). Contention is therefore a real operational risk.
- Apps Script quotas and runtime scheduling may affect results. Repeat tests at low and moderate concurrency; do not infer a hard guarantee from a single run.
- This plan is a procedure only. No Apps Script runtime or live browser test has been performed as part of this audit.
