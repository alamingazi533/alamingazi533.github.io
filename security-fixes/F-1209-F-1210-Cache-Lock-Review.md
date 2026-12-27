# F-1209 / F-1210 — Cache Rate-Limit and ScriptLock Review

## Scope
Static review of the isolated Apps Script candidate. This document does not claim CacheService is durable or that Apps Script concurrency has been runtime-tested.

## F-1209 — Cache eviction and counter integrity
### Confirmed behavior and limits
- Apps Script CacheService is an evictable, temporary cache. A rate-limit key can disappear before its requested TTL; a missing key is treated as a fresh window. Therefore CacheService-only limits are best-effort and must not be described as durable abuse prevention.
- `globalRateLimited_` uses a read-then-write counter without a lock. Concurrent requests can observe the same count and undercount. This remains acceptable only for low-risk, coarse traffic shaping; it is not an exact quota.
- Registration's per-phone/email counter was a read-modify-write without a lock, and malformed cached values could become `NaN`, making the comparison ineffective.
### Candidate change
- `globalRateLimited_` now parses counters as safe non-negative integers. Malformed values follow the endpoint's configured fail-open/fail-closed policy rather than persisting `NaN`.
- Added `reserveRegistrationIdentityAttempt_`: the per-identity registration counter is now protected by ScriptLock, validates cached numeric state, and fails closed if lock/cache operations fail.
- The registration per-identity limit is still temporary because cache eviction can reset it. The global registration counter remains best-effort and non-atomic.
### Required future design for a hard limit
A durable quota would require a persistent store with a documented concurrency strategy (for example, a dedicated sheet or database transaction/lock design), bounded cleanup, and measured latency/quota impact. Do not move every public request to Sheets without load testing.

## F-1210 — Project-wide ScriptLock contention
### Confirmed behavior and limits
- `LockService.getScriptLock()` serializes across executions in the entire Apps Script project, not just one endpoint.
- CAPTCHA issue reservation, CAPTCHA verify/consume, receipt-attempt reservation, registration identity reservation, payment outbox operations, visitor counter updates, and other admin/content mutations share this lock namespace.
- Lock timeouts intentionally fail closed for sensitive actions, but bursts in unrelated routes can cause temporary failures. The CAPTCHA issuance reservation also performs cache read/JSON parsing/write while holding the global lock.
### Candidate change
- No broad lock replacement or removal was made. A blind conversion to UserLock/DocumentLock or cache-only updates could weaken cross-user protection or introduce lost updates.
- The new registration identity lock uses a short 2-second acquisition attempt and denies that registration attempt on contention.
### Required future design
- Measure lock wait/timeout rates in an isolated project using synthetic concurrent traffic.
- Classify each critical section by shared resource and required consistency; shorten sections that perform non-critical work.
- Move external calls, email sends, and expensive sheet scans outside locks after an atomic claim/reservation.
- Consider sharding counters by endpoint/key only where the consistency requirement permits it.
- Add bounded telemetry without logging applicant PII or secrets.

## Static/synthetic checks for this batch
- Apps Script candidate JavaScript parse.
- All 42 inline admin script blocks JavaScript parse.
- Synthetic counter checks: global limit sequence 3 allowed then 4th limited; per-identity sequence 3 allowed then 4th denied; malformed global counter fails closed when configured and does not create a NaN counter.
- These checks do not emulate Apps Script CacheService eviction, multi-execution locks, Sheets contention, or real quota behavior. Apps Script runtime/load tests remain pending.

## Safety
Only the candidate branch and audit/test documentation are changed. No live Apps Script project, production Sheet, production cache, trigger, default branch, or deployment is changed.
