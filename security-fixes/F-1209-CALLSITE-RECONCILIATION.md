# F-1209 call-site reconciliation — exact PR #226 head

Reviewed candidate source at `918f1cb9925d129cb2c7c5e272d9f7260c362058` on 2026-12-30.

## Generic rate-limit call sites

A full-source scan found 15 invocations of `globalRateLimited_` (excluding its declaration). The current candidate maps them as follows:

| Source line | Caller key / shape | Fixed policy |
|---:|---|---|
| 2523 | registration | registration_global |
| 2814 | review | review |
| 2820 | reviewmail | review_mail |
| 2991 | postview | post_view |
| 3012 | postclick | post_click |
| 3067 | askqmail | question_mail |
| 3094 | comment | comment |
| 3104 | commentmail | comment_mail |
| 3216 | applicantmail | applicant_mail |
| 3363 | status_<id> | status_lookup, identity suffix |
| 3564 | confirm_subscription | subscription_confirmation |
| 3589 | subscribe | subscribe |
| 3939 | search_report_force_refresh | search_report_refresh |
| 5145 | visit | visit |
| 5212 | visit_duration_<id> | visit_duration, identity suffix |

The generic helper resolves these to a fixed local map and forwards only the policy ID and identity to the bridge. The caller-provided max/window values are checked against the fixed mapping; the caller does not transmit numeric limits to the Worker.

## Explicit durable call sites

- CAPTCHA issuance: `reserveCaptchaIssue_` → `captcha_issue`.
- Registration identity attempts: `reserveRegistrationIdentityAttempt_` → `registration_identity`.
- Receipt recovery: `reserveReceiptAttempt_` sends `receipt_global` and `receipt_application` together in one bridge batch.
- Incorrect admin-password attempts: `adminAuthGuard_` → `admin_password_failure`.

## Remaining scope — not migrated / not proven

- **TOTP failure is wired to the durable bridge:** in the `login` action, after a failed `totpVerify_`, the code calls `consumeDurableCountersStatusCandidate_` with policy `totp_failure` and identity `admin-totp:<epoch>`. The configured policy is 5 attempts per 600 seconds; a limited result returns `locked`, and an unavailable result returns `temporarily unavailable`. A successful TOTP rotates the epoch, clearing the prior bucket scope. This is static call-site evidence, not a deployed Apps Script integration test.
- **Password-reset send is wired to the durable bridge:** in `sendResetCode`, after CAPTCHA validation/consumption and the existing 60-second cooldown check, the code calls the bridge with policy `password_reset_send` and identity `global-reset-code`. The configured policy is 5 sends per 3600 seconds; limited returns `too many`, unavailable returns `temporarily unavailable`. The existing project ScriptLock protects the surrounding reservation flow. This is static call-site evidence, not a deployed Apps Script integration test.
- `resetPassword` does not use the `password_reset_send` policy: it has a separate OTP-tries counter in Script Properties under the project lock. This distinction should remain explicit; do not claim the OTP verification-attempt counter was migrated.
- The reader-question quota is separately handled by the Worker question limiter; this review does not establish a trusted per-visitor identity for the Apps Script public endpoint. That remains F-1195, not a reason to count `reader_question` as an integrated generic Apps Script counter.
- The source still has five `CacheService.getScriptCache()` references (lines 3938, 4112, 5561, 5678, 5713 in this exact source). They are not all enforcement counters: line 3938 is a search-report response cache; line 4112 and line 5678 require contextual classification before any deletion; lines 5561 and 5713 are cache cleanup/invalidation operations. Do not remove these wholesale.
- The source has 47 `LockService.getScriptLock()` references and two `getUserLock()` references. These protect multiple non-counter sheet, payment, backup, and mutation critical sections. Their presence is not proof that all rate counters still use locks, nor is it authorization to remove locks. F-1210 remains a separate contention/runtime-validation finding.

## Policy behavior caveat — superseded by current Worker head

The earlier static review above was made against an older source head and its statement that the Worker did not consult `failClosed` is stale. At PR head `a6835d901d31d347cfe49b6a21b20905c00cc9ed`, `handleAtomicCounter` computes `mayFailOpen` only when every authenticated request in the batch maps to a policy with `failClosed === false`. Current Worker tests cover low-risk analytics fail-open, sensitive and mixed-batch fail-closed behavior, and failing Durable Object paths. This corrects the Worker-side review only; it does not establish that every Apps Script call site is migrated, deployed, or integration-tested. F-1209 remains WARN / OPEN until those tasks and real isolated Apps Script/Cloudflare runtime tests pass.

## Required next steps

1. Keep the TOTP and password-reset-send mappings as statically verified candidate call sites; add disposable Apps Script integration tests for valid/invalid TOTP, epoch rotation, reset CAPTCHA/cooldown, exact N/N+1 limits, and unavailable Worker behavior.
2. Separately assess the `resetPassword` OTP-tries Script Properties counter. Do not migrate it without confirming lockout semantics, persistence/quota constraints, and recovery behavior.
3. Classify the remaining CacheService reads individually; preserve response caches and cleanup behavior.
4. Add integration tests for every migrated Apps Script call site using a disposable Apps Script project and real Worker/SQLite Durable Object, including exact N/N+1 boundaries, concurrent batches, expiry, replay, unavailable storage, and no CacheService fallback.
5. Resolve the policy outage behavior for each policy and test it.
6. Keep F-1209 WARN/OPEN until the above evidence exists. Static source mapping and Node VM tests do not establish deployed Apps Script integration or production durability.

No production Apps Script, Script Properties, triggers, Sheets, Drive data, Worker routes, or production deployment was changed during this review.
