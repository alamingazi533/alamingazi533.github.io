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

## 2026-12-28 — Safe disposition of the four remaining WARNs

This is a risk-disposition record, not a claim that any WARN has been closed. No candidate code or production configuration was changed.

| Finding | What static review establishes | Safe next step | Why no code-only closure was applied |
|---|---|---|---|
| F-1183 — SSRF / DNS rebinding | The link checker rejects literal IPs, local hostnames, credentials, unusual ports, and does not follow redirects. It still cannot prove the resolved connection IP is public. | Use a trusted fetch proxy that enforces destination IP policy at connection time. Until then, keep the checker restricted to the current admin-only workflow and do not treat the checks as an SSRF-complete boundary. | Hostname allowlists or pre-resolving DNS in Apps Script do not prevent rebinding between validation and connection. Silently disabling the checker would remove an existing admin feature and is not authorized by this review. |
| F-1195 — Shared public question quota | The current 15/hour counter is project-wide, best-effort, and has no trustworthy visitor identity. | Design a layered quota only after selecting a trusted identity source (for example, a trusted edge proxy) and defining a separate global abuse ceiling. | Browser IDs, cookies, and client-supplied headers are forgeable/resettable. Per-post limits alone do not establish per-visitor fairness. Raising/removing the global cap would change abuse exposure without evidence. |
| F-1209 — CacheService eviction | CAPTCHA rolling-window state is serialized while present, but ScriptCache may evict it early. | Evaluate durable state with a documented atomic update strategy and measured Apps Script quota/latency impact in a disposable project. Keep the current fail-closed behavior on observed cache/lock errors. | Replacing CacheService with PropertiesService or Sheets without concurrency and quota tests could introduce lost updates, new bottlenecks, or quota exhaustion. A cache TTL is not a durability guarantee. |
| F-1210 — Project-wide ScriptLock | The lock is shared across all executions in this Apps Script project; source review alone cannot quantify real contention. | Run the prepared contention test only in a disposable Apps Script project after the user explicitly chooses to resume the previously deferred authorization-sensitive test. | Changing ScriptLock broadly to UserLock/DocumentLock or removing locks can break cross-user atomicity. The user previously deferred the isolated trigger harness after Google showed an authorization warning; do not prompt for authorization or run it without a new explicit choice. |

### Current decision

- Keep all four findings **WARN / OPEN**. Do not relabel them PASS based on static assertions, CI success, or this document.
- No production Apps Script, spreadsheet, Drive folder, trigger, mail recipient, or deployment was accessed or changed.
- No new external service, paid service, proxy, database, or identity provider was introduced. Any future proxy/identity design must be free-service-compatible or separately approved before adoption.
- PR #226 remains Draft and unmerged. The paired candidate backend/admin UI must not be deployed independently.
- Next safe engineering work: prepare a proxy/identity architecture proposal and a disposable durable-counter experiment plan; neither requires touching production. Actual platform runtime validation remains blocked until a separate disposable Apps Script environment is available.


## 2026-12-28 — F-1195 and full F-1209 counter-path confirmation

This follow-up records static source facts and strengthens regression checks. It does not simulate Apps Script cache eviction or prove runtime quota behavior.

### F-1195 — Public reader-question quota

- The public `askQuestion` server handler applies `globalRateLimited_("askq", 15, 3600)`: a shared ceiling of 15 submissions per hour for the entire Apps Script project, not 15 per visitor.
- The reader UI additionally checks a browser `localStorage` key and stops after three successful submissions for the browser's local day. This is a convenience/UX guard only: clearing storage, switching browser/profile/device, or changing client state bypasses it.
- No trusted visitor identity is supplied by this Apps Script request path. A client-generated identifier, cookie or custom header is forgeable/resettable and must not be described as a security-grade per-person quota.
- The server helper's counter uses CacheService and an unlocked read-modify-write. Concurrent requests may undercount, and early eviction resets the bucket.
- Decision: retain the existing global ceiling as a temporary best-effort abuse backstop; do not increase or remove it without evidence. Keep F-1195 WARN / OPEN. A true per-visitor quota needs a trusted identity source or trusted edge boundary; none is configured in this project, and no paid service is being introduced.

### F-1209 — All identified cache-backed counter/replay paths

- CAPTCHA replay protection checks `capused_<nonce>` in ScriptCache and stores the marker with a requested six-hour TTL. Early eviction can make a previously consumed token appear unused while its signed token remains within its six-hour age window.
- CAPTCHA issuance rolling-window state treats a missing cache key as an empty list; early eviction resets the 60-second count.
- The shared `globalRateLimited_` helper treats a missing key as zero and increments without a lock.
- Registration per-identity and receipt counters also treat missing keys as zero. Their read-modify-write operations use ScriptLock, but the lock does not prevent CacheService eviction.
- Comments were added beside these code paths to prevent future maintainers from interpreting TTL or locking as durability.
- Regression assertions now check these source semantics. These are static regression guards only; they do not prove that Google evicted a cache entry in a live runtime.
- Decision: keep F-1209 WARN / OPEN. Do not substitute PropertiesService or Sheets blindly; any durable counter experiment must measure atomicity, quota, latency, cleanup and failure behavior in a disposable project first.

### Verification boundary

- This batch changes explanatory comments, audit documentation and static regression assertions only; it does not change rate-limit thresholds or endpoint behavior.
- The baseline Lighthouse, Site Safety and Workflow Security runs all succeeded. Fresh CI must run on the new commit after this batch.
- F-1183 and F-1210 remain WARN / OPEN for the previously recorded reasons. No external proxy, identity service, trigger, live spreadsheet or production Apps Script deployment was added.
