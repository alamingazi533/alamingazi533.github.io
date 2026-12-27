# F-1204: CAPTCHA issuance rate limit (isolated candidate)

## Change
The public `action=getCaptcha` route now calls:

```js
globalRateLimited_("captcha_issue", 120, 60, true)
```

before issuing a signed challenge. If the shared 60-second bucket reaches 120 requests, the route returns:

```json
{"success":false,"error":"captcha_rate_limited","rateLimited":true}
```

## Why this design
- This Apps Script route does not have a dependable client IP available for a safe per-IP key.
- The existing `globalRateLimited_` helper is reused; no new service, property, trigger, sheet, or paid dependency is added.
- Important limitation: this helper uses a non-atomic CacheService get/put counter and fixed time buckets. Concurrent requests can race and requests near a bucket boundary can straddle adjacent buckets; 120/minute is therefore a best-effort ceiling, not a strict hard quota.
- Cache/rate-limit errors fail closed for CAPTCHA issuance only.
- CAPTCHA signing, validation, one-time consumption, registration, and status lookup logic are otherwise unchanged.

## Trade-off
The bucket is deployment-wide, not per visitor. During an unusually high burst, legitimate visitors may also receive a temporary rate-limit response until the next 60-second bucket. The 120/minute threshold is a conservative starting point and should be adjusted only after observing real traffic.

## Verification
- Static route inspection: PASS.
- Node.js syntax check of the locally patched 5,215-line Apps Script candidate: PASS.
- JavaScript parse check of the updated `site-app.js`: PASS.
- Frontend now displays a temporary rate-limit message instead of silently falling back to an unsigned browser-generated challenge; receipt lookup also shows a retry message.
- Follow-up audit: frontend handling PASS (F-1206); non-atomic counter / fixed-bucket limitation WARN (F-1207).
- Apps Script runtime, CacheService behavior under concurrency, browser interaction, and live deployment: NOT TESTED.
- No production Apps Script, Google Sheets, GitHub Pages default branch, or deployment was changed.

## Apply
This branch contains a complete candidate source at `security-fixes/Candidate-V6-CAPTCHA-rate-limit.gs` plus the isolated frontend handling update in `site-app.js`. Review and test both separately before any production upload or deployment.
