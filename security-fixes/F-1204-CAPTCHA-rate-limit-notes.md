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
- The CAPTCHA guard uses `reserveCaptchaIssue_()`: a ScriptLock-protected rolling 60-second timestamp list, capped at 120 requests. This removes the non-atomic counter race and fixed-bucket boundary burst while cache state remains available.
- No new service, property, trigger, sheet, or paid dependency is added.
- Remaining limitation: ScriptCache may evict the timestamp list early, and the project-wide ScriptLock may contend with unrelated lock users. Lock/cache failures fail closed. See F-1209.
- Cache/rate-limit errors fail closed for CAPTCHA issuance only.
- CAPTCHA signing, validation, one-time consumption, registration, and status lookup logic are otherwise unchanged.

## Trade-off
The rolling window is deployment-wide, not per visitor. ScriptCache may evict the timestamp list early, which can reset the count; the project-wide ScriptLock may contend with unrelated lock users. A 3-second lock timeout fails closed for CAPTCHA issuance. These behaviors require Apps Script runtime testing before production use.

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
