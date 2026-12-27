# F-1204: CAPTCHA issuance rate limit (isolated candidate)

## Change
The public `action=getCaptcha` route calls `reserveCaptchaIssue_()` before issuing a signed challenge. The reservation allows at most 120 accepted challenges in a rolling 60-second window while its ScriptCache state remains available. When the limit is reached, it returns:

```json
{"success":false,"error":"captcha_rate_limited","rateLimited":true}
```

## Design
- No dependable client IP is exposed to this Apps Script route, so the limit is deployment-wide rather than per visitor.
- The timestamp list is stored in ScriptCache with a 65-second TTL.
- A ScriptLock protects the read/filter/check/write sequence, removing the earlier non-atomic counter race and fixed-bucket boundary burst while the cache entry is retained.
- Lock acquisition, cache access, or state parsing failure fails closed for CAPTCHA issuance only.
- No new service, property, trigger, sheet, or paid dependency is added.
- CAPTCHA signing, validation, one-time consumption, registration, and status lookup logic are otherwise unchanged.
- `site-app.js` now displays a retry-later message for the rate-limit response in both the application form and receipt lookup. It does not silently fall back to a browser-generated unsigned challenge on this response.

## Remaining trade-offs
- ScriptCache entries may be evicted before their requested expiration, which can reset the rolling count early. This is not a durable absolute quota.
- `LockService.getScriptLock()` is shared across this entire Apps Script project. Static inspection found 35 occurrences of ScriptLock acquisition in the candidate, including admin mutations and existing CAPTCHA/receipt operations. Those flows can contend with CAPTCHA issuance.
- The new reservation waits up to 3 seconds for the lock and fails closed on timeout. During an existing long lock operation, a legitimate visitor may temporarily be unable to load a CAPTCHA.
- The limiter is therefore concurrency-safe within its critical section while cache state is retained, but it is not an absolute quota and may add lock contention. These trade-offs must be tested in a non-production Apps Script deployment before production use.

## Verification
- Static route inspection: PASS.
- Candidate Apps Script full-file JavaScript parse check: PASS.
- Updated `site-app.js` JavaScript parse check: PASS.
- Frontend handling of the throttle response: PASS (F-1206).
- Lock-protected rolling-window reservation logic: PASS by static inspection (F-1208).
- Cache eviction and project-wide lock contention remain WARN (F-1209).
- Apps Script runtime, CacheService eviction/concurrency, lock contention, and live browser interaction: NOT TESTED.
- No production Apps Script, Google Sheets, GitHub Pages default branch, or deployment was changed.

## Apply
The isolated branch contains the candidate source at `security-fixes/Candidate-V6-CAPTCHA-rate-limit.gs`, the frontend handling update in `site-app.js`, and the audit record. Review and test them separately before any Apps Script upload, PR merge, or deployment.
