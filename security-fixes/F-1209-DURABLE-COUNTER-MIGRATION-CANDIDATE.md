# F-1209 — Durable rate-counter migration candidate

Status: **candidate design / inventory only; not deployed and not yet wired into public handlers**.

This file records the exact CacheService-backed security counters found in
`security-fixes/Candidate-V6-CAPTCHA-rate-limit.gs` and the safe migration
contract. It deliberately does not replace CacheService calls mechanically:
the existing Worker Durable Object currently exposes question-quota and
one-time CAPTCHA/question nonce operations, not a generic signed counter API.

## Counter inventory

| Counter / helper | Candidate source location | Current purpose / limit | Risk from early eviction | Priority |
|---|---:|---|---|---|
| `captcha_issue_recent_v1` | `reserveCaptchaIssue_()`, ~1354 | CAPTCHA issuance rolling window: 120 per 60 seconds | Window can reset early | High |
| `globalRateLimited_(name,...)` | ~1379; shared by many handlers | Registration 60/hour; review 10/hour; review mail 10/hour; post view 200/min; post click 200/min; reader question 15/hour; comment 30/10min; question mail 5/hour; applicant mail 30/hour; status lookup 10/min (fail-closed); subscription confirmation 12/min (fail-closed); subscribe 30/hour; visit 150/min; visit-duration per visitor 8/min (fail-closed); search-report forced refresh 1/10min (fail-closed) | Missing bucket becomes zero; non-atomic read-modify-write can lose increments | High for abuse/security endpoints; lower for analytics |
| `reg_rl_<identity-hash>` | `reserveRegistrationIdentityAttempt_()`, ~1404 | 3 identity attempts / 10 minutes | Missing key resets identity throttle | High |
| `receipt_all_<hour>` + `receipt_id_<hour>_<appId>` | `reserveReceiptAttempt_()`, ~1428 | 60 total and 5 per application ID / hour | Missing key resets receipt throttle | High |
| `adm_fail` | `adminAuthGuard_()`, ~222 | 10 incorrect admin-password attempts / 15 minutes | Eviction resets password-failure lockout | High |
| `otp_fail` | TOTP login handler, ~3152 | TOTP failure lockout | Eviction resets failure state | High |
| `reset_sends` | password-reset handler (search exact key) | Password-reset send throttling | Eviction resets send throttle | High |

Non-security caches such as `cache_approvedCommentCounts`, `cachedJsonOut()`
and other response caches are intentionally excluded; they are performance
caches, not enforcement counters.

## Required durable API contract

Extend the existing `QuestionRateLimiter` Durable Object with a generic
atomic operation, rather than creating one Durable Object per counter:

- Input: `action=consumeCounter`, opaque `bucketKey` (HMAC-derived; never raw
  email, phone, application ID, IP, or password), integer `limit`,
  integer `windowSeconds`, unique request nonce, timestamp, and HMAC signature.
- Validate the signature and freshness in the Worker before forwarding. Do not
  accept caller-selected limits or arbitrary bucket names from an untrusted
  browser; the Apps Script integration must select a fixed server-side policy
  identifier from an allowlist.
- In one serialized SQLite transaction/critical section: remove expired events
  for that bucket, count events in the active window, reject at limit, otherwise
  insert the event and return remaining quota.
- Enforce strict bounds on key length, policy ID, limit, window, request body,
  nonce format and timestamp. Fail closed on missing binding, invalid
  signature, malformed stored state, SQL error or unavailable storage.
- Add a unique nonce/replay table so signed requests cannot be replayed to
  consume or bypass quota inconsistently.
- Add bounded cleanup via Durable Object alarm and indexes on
  `(bucket_key, occurred_at)`; define retention separately for each policy.
- Keep visitor identity pseudonymous (HMAC); do not store raw identifiers.
- Do not return bucket keys, HMACs, IPs or application identifiers in logs.

## Migration mapping

1. Migrate `reserveCaptchaIssue_()` to policy `captcha_issue` (120/60s).
2. Migrate `reserveRegistrationIdentityAttempt_()` to
   `registration_identity` (3/600s), keyed by HMAC(phone|email).
3. Migrate `reserveReceiptAttempt_()` to two policies:
   `receipt_global` (60/3600s) and `receipt_application` (5/3600s),
   keyed with an HMAC of the application ID.
4. Replace `globalRateLimited_()` only after every call site is classified
   into a fixed policy registry. Do not allow a public caller to choose
   `name`, `max`, `windowSec`, or `failClosed`.
5. Migrate `adm_fail`, `otp_fail`, and `reset_sends` in a separate auth
   change after confirming the exact password-reset send path and preserving
   the current lockout semantics. Never send passwords or OTP values to the
   Worker; send only a purpose-specific HMAC bucket key and event metadata.

## Acceptance tests before considering F-1209 closed

- Atomic concurrent boundary tests for every policy (limit N: exactly N allowed,
  N+1 rejected) using real SQLite Durable Object storage, not only an in-memory
  mock.
- Two simultaneous locations/isolates and retry/replay tests.
- Expiry boundary tests, clock-skew tests, alarm cleanup tests and restart /
  persistence tests.
- Missing binding, bad signature, stale timestamp, duplicate nonce, malformed
  request and SQLite failure all fail closed for protected endpoints.
- Apps Script tests prove every migrated handler uses the durable result and
  cannot fall back to CacheService on error.
- Regression tests prove non-security response caches remain unchanged.
- Load tests measure DO serialization/latency and confirm unrelated requests
  remain responsive.
- Privacy review confirms only HMAC-derived keys and minimum event metadata
  are stored, with documented retention.

## Explicit non-goals / safety boundary

- Do not deploy a Worker, create a Durable Object namespace, configure secrets,
  routes, DNS, or billing as part of this candidate.
- Do not edit production Apps Script, Script Properties, triggers, Sheets,
  Drive, or applicant data.
- Do not remove ScriptLock from existing Apps Script critical sections as a
  substitute for durable counters.
- Do not mark F-1209 resolved from static inspection or mock tests alone.

**Current finding:** F-1209 remains WARN/OPEN. The existing durable CAPTCHA
replay marker is a partial remediation; the counters above still depend on
CacheService. This inventory is the implementation contract for the next
isolated code-and-test batch.


## Authenticated Worker bridge candidate (2026-12-29)
- Worker route: `POST /internal/rate-counter` (candidate only).
- Authentication: HMAC-SHA256 over the exact UTF-8 canonical string `timestamp + "\\n" + policyId + "\\n" + bucketKey + "\\n" + requestId`, using the candidate shared secret. Timestamp freshness is limited by the existing Worker helper (30 seconds old / 5 seconds future).
- Allowed policy IDs and numeric limits are resolved inside Worker from `counter-policy.js`; the caller cannot choose limits/windows or fail-open behavior.
- Bucket keys must be 64-character lowercase hex pseudonyms; request IDs must be 32-character lowercase hex random nonces. Raw email, phone, IP, application ID, or other identifiers are rejected by shape validation and must never be sent to this endpoint.
- Worker invokes only the internal `RATE_COUNTER` binding; it does not expose the Durable Object binding to browsers. The Durable Object itself performs atomic count-and-insert and returns fail-closed storage errors.
- Tests added for a valid signed call with fixed policy resolution, invalid MAC, unknown policy, and raw identifier rejection.
- Apps Script integration remains intentionally absent: no live handler call sites were edited. Before integration, implement server-side HMAC pseudonym generation with a separately scoped purpose string, request nonce generation, and signed POST transport; verify the exact current Apps Script property/secret handling and response semantics. Never put the shared secret in browser code.
- The route remains publicly addressable but cryptographically gated. This is not a production-ready authorization boundary until secret provisioning, rotation, replay behavior, abuse monitoring, and Apps Script caller verification are reviewed.


## 2026-12-30 — Candidate implementation reconciliation (exact PR head f9093118)

The earlier “inventory only / not wired” statements above are historical and are superseded for the current PR candidate by the implementation review below. This does **not** mean F-1209 is production-closed.

### Current candidate wiring verified

- Apps Script candidate now has a signed batch bridge: `consumeDurableCountersStatusCandidate_()` reads `EDGE_RATE_COUNTER_URL` and `EDGE_HMAC_SECRET`, accepts only fixed allowlisted policy IDs, derives purpose-scoped opaque HMAC bucket keys, creates unique request IDs, signs a canonical timestamped batch, disables redirects, and returns only `allowed`, `limited`, or `unavailable`.
- Worker route `POST /internal/rate-counter` verifies the signature/freshness, resolves fixed numeric policy values from `counter-policy.js`, rejects unknown policies/raw identifiers, and calls the private `RATE_COUNTER` binding. The Durable Object performs bounded atomic count-and-insert operations in SQLite and fails closed on storage errors.
- Candidate Apps Script call sites now use the durable bridge for CAPTCHA issuance; registration global and identity attempts; receipt global and per-application attempts; the fixed `globalRateLimited_()` policies (registration, review/mail, post view/click, question/comment/applicant mail, status lookup, subscription confirmation, subscribe, visit, visit-duration, and search-report refresh); admin password failures; TOTP failures; and password-reset sends.
- A source scan of the exact candidate found the remaining ScriptCache reads/writes are performance response caching (`searchReport`, approved comment counts, `cachedJsonOut`) plus cache invalidation/cleanup. No active `capused_`, `captcha_issue_recent_v1`, `reg_rl_`, `receipt_all_`, `receipt_id_`, `otp_fail`, or `reset_sends` enforcement counter remains. The `adm_fail` occurrence is cleanup after successful password reset, not an active limiter.
- Low-risk analytics policies preserve their prior fail-open behavior only when the durable bridge is unavailable; security-sensitive policies fail closed. Unknown or mismatched policy calls are rejected rather than letting callers select their own limit/window.

### Candidate tests and residual requirements

- The current Worker suite contains coverage for concurrent atomic boundaries, policy/bucket isolation, replay and malformed inputs, storage failure, fixed-policy signed bridge behavior, fail-open analytics policy behavior, stale MAC requests, exact rolling-window expiry, alarm cleanup, batch atomicity/rollback, and Apps Script bridge request signing.
- The latest exact-head CI for `f9093118b077b1deb42a41310a59a88da2162987` passed all five workflows (Worker unit tests, workflow security policy, site safety, Lighthouse, and throttled LCP verification).
- These are candidate/unit and source-level checks. Real Cloudflare SQLite Durable Object restart/persistence, deployed cross-isolate concurrency, alarm behavior, and disposable Apps Script execution/property wiring have not yet been proven end-to-end. Verify policy values against every handler's legacy semantics and validate all failure modes before production migration.
- No production Worker, Apps Script deployment, Script Properties, CacheService, Sheets, Drive, secrets, triggers, DNS, or live website was changed.

**Disposition: F-1209 remains WARN / OPEN pending disposable deployed Durable Object + Apps Script runtime validation and separate safety review.**
