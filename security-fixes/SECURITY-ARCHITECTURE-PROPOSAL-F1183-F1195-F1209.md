# Security Architecture Decision Proposal — F-1183 / F-1195 / F-1209

Status: proposal only; no provider selected and no runtime or production changes authorized by this document.
Branch: PR #226 candidate branch.
Compatibility: preserve the free-only service preference. Any paid dependency, new external account, credential, or production routing change requires separate approval.

## Executive decision

Do not attempt to close these findings with hostname checks, browser identifiers, CacheService TTLs, or an untested storage substitution. The three findings have different trust/durability requirements:

- F-1183 needs destination-IP enforcement at the actual outbound connection boundary.
- F-1195 needs a server-verifiable visitor identity or trusted edge enforcement; client-controlled identifiers are not sufficient.
- F-1209 needs durable state and a tested atomic update strategy; CacheService is an evictable cache.

Until the prerequisites below are met, retain all three as WARN / OPEN.

## F-1183 — SSRF and DNS rebinding

### Security requirement
The component that opens the outbound connection must enforce the destination policy after DNS resolution and at connection time. It must reject loopback, private, link-local, reserved, and otherwise prohibited address ranges; re-check every redirect; restrict schemes and ports; and prevent DNS rebinding between validation and connection.

### Candidate approaches

| Approach | Security properties | Operational / product implications | Disposition |
|---|---|---|---|
| Trusted egress proxy with connection-time IP checks | Can enforce resolved-IP policy at the actual egress boundary if implemented correctly; redirects must be revalidated there too. | Requires a maintained proxy, secret/authentication between Apps Script and proxy, logging controls, availability limits, and review of data sent through it. A free tier must be verified for limits and terms before selection. | Preferred architecture if a suitable free-compatible service is independently reviewed and approved. |
| Strict hostname allowlist, no arbitrary URLs | Reduces the set of destinations, but does not by itself prove connection-time IP safety if an allowed hostname can resolve unexpectedly. | May restrict the existing admin link-check workflow. | Acceptable only if the actual feature can be redesigned around a small, controlled destination set and the residual DNS risk is documented. |
| Disable outbound URL fetching | Removes this SSRF-capable behavior from the application path. | Removes or degrades the admin link-check feature; requires product-owner approval and a reviewed UI/API fallback. | Safe fallback only after explicit approval of the feature impact. |

### Required validation before closure
1. Threat-model the exact URL-fetch call path and all redirect behavior.
2. Review proxy source/configuration and authentication; do not send production secrets or applicant data.
3. Test public IPv4/IPv6, loopback, RFC1918, link-local, metadata-service ranges, mixed DNS answers, rebinding, redirects, encoded IP forms, and non-HTTP schemes in a disposable environment.
4. Verify the proxy's observed connection destination, not just its preflight DNS result.
5. Confirm free-tier limits, privacy/retention terms, availability, and failure behavior.
6. Keep F-1183 open until tests and a separate safety review pass.

## F-1195 — Public reader-question quota

### Security requirement
Define separate controls for (a) global abuse protection and (b) per-client-IP fairness. The server must derive visitor identity from a trusted source; never trust localStorage, a caller-supplied header, or a freely chosen cookie as proof of identity.

### Candidate approaches

| Approach | Security properties | Operational / product implications | Disposition |
|---|---|---|---|
| Trusted edge/proxy identity | Can provide a server-verifiable client identity if the origin accepts traffic only from the trusted edge and strips/replaces spoofable identity headers. | Requires an edge service, origin protection, header trust configuration, privacy review, and free-tier verification. | Preferred if F-1183 also adopts a suitable trusted edge and the same trust boundary can safely serve both needs. |
| Authenticated account identity | Provides a stable account-level quota key when authentication is already available and verified server-side. | Adds account/login friction and account lifecycle/privacy requirements. | Consider only if an appropriate authentication system already exists or is separately approved. |
| Project-wide global ceiling only | Retains a coarse abuse backstop, but does not provide per-client-IP fairness and can let one actor consume the shared allowance. | No new identity provider; current limit is best-effort due CacheService eviction and non-atomic increments. | Keep temporarily; describe honestly as best-effort, not a per-user quota. |

### Required validation before closure
1. Document the exact identity source and prove clients cannot spoof it by direct origin requests.
2. Confirm the origin cannot be reached through a path that bypasses the trusted edge.
3. Test missing, malformed, spoofed, rotated, and shared-network identities.
4. Define privacy-minimizing retention and avoid logging raw IP addresses or applicant information.
5. Load-test global and per-identity limits with synthetic traffic and verify atomicity/failure modes.
6. Keep F-1195 open until a trusted identity boundary is selected and validated.

## F-1209 — Durable CAPTCHA and quota state

### Security requirement
A one-time CAPTCHA reservation/consumption marker and any security-critical rate-limit state must not silently become permissive because an evictable cache entry disappears. The chosen store must have a documented concurrency strategy and bounded cleanup.

### Disposable experiment matrix

Compare candidate storage strategies without connecting production resources:

1. CacheService baseline — deliberately simulate missing/evicted entries and document reset behavior.
2. ScriptProperties plus ScriptLock — test durability across executions, concurrent read-modify-write correctness, property-size/operation quotas, and project-wide lock contention.
3. Synthetic spreadsheet ledger plus ScriptLock — test atomicity, row growth/cleanup, latency, quotas, and contention. Do not assume a sheet is a database transaction.
4. Optional external durable store — only if a free-compatible service is found and separately approved; document credentials, retention, privacy, availability, and vendor lock-in.

### Required test cases
- Concurrent reservations at the limit boundary; no duplicate successful one-time consumption.
- Missing, malformed, stale, and partially written records.
- Execution termination between reservation and commit.
- Lock timeout and lock release on all error paths.
- Quota exhaustion, storage unavailability, and cleanup failure.
- Recovery after a simulated early cache eviction.
- Latency and lock-wait measurements under low-volume synthetic load.

### Selection criteria
Choose the simplest store that meets the required atomicity and durability while staying within documented Apps Script quotas and the free-service constraint. Do not migrate production state until a disposable experiment passes, a rollback plan exists, and the user separately approves the production migration.

## Shared architecture boundary

A single trusted edge could potentially address both F-1183 (outbound egress enforcement) and F-1195 (visitor identity), but only if its two roles are independently configured and tested. Do not assume that a proxy suitable for one role automatically provides the other. F-1209 remains a separate storage/consistency problem.

### Verified Apps Script origin-bypass constraint — 2026-12-29

The candidate Apps Script source exposes public `doGet(e)` and `doPost(e)` entry points. Each wrapper currently forwards requests to `doGet_internal(e)` or `doPost_internal(e)` after checking only for sensitive credential query parameters. The source does not show an edge-authentication check at these public entry points.

Consequences for F-1195: an edge-supplied visitor header or token is not trustworthy while callers can invoke the Apps Script web-app URL directly. A caller can bypass the edge and submit a forged header unless the origin independently verifies a cryptographic proof that cannot be obtained by browser code, and the deployment/network design prevents or safely rejects direct-origin requests. A shared secret embedded in the public website JavaScript is not a secret and is not an acceptable origin gate.

Consequences for a shared F-1183/F-1195 proxy design: routing browser traffic through an edge does not automatically route Apps Script outbound `UrlFetchApp` traffic through that edge. The egress proxy must be an explicit server-to-server integration, while inbound identity requires a separate authenticated origin boundary. These are two distinct trust paths and must be tested independently.

Required next design gate:
1. Determine whether the Apps Script deployment can be made inaccessible to untrusted direct callers without breaking existing public site/admin functionality.
2. If that cannot be achieved safely, do not claim edge-derived per-visitor identity; keep F-1195 WARN / OPEN or redesign the public question endpoint.
3. Do not put a proxy secret in HTML/JavaScript, public GitHub files, or query strings.
4. Do not change the live deployment or existing public endpoint as part of this design-only work.

## Cloudflare Workers Free technical-fit evaluation — 2026-12-29

A source-only candidate now exists at `security-fixes/edge-worker-candidate/`. Cloudflare Workers Free is a technically plausible experiment, not an approved production dependency or a confirmed security closure.

Official platform documentation currently states:
- Workers Free includes 100,000 requests per day account-wide and 10 ms CPU time per invocation.
- Deployed Workers' global `fetch()` blocks direct IP-literal targets and hostnames resolving to private, loopback, link-local, broadcast, or internal Cloudflare ranges.
- For untrusted URLs, redirects can be rejected or handled manually; this candidate uses manual handling and does not follow user-controlled redirects.
- Cloudflare documents a fail-closed mode for security-critical Worker routes; the question route must not silently bypass the Worker if an account limit is reached.

References (re-check before deployment):
- https://developers.cloudflare.com/workers/platform/limits/
- https://developers.cloudflare.com/workers/runtime-apis/fetch/
- https://developers.cloudflare.com/workers/runtime-apis/request/
- https://www.cloudflare.com/plans/developer-platform-pricing/

Candidate implementation boundaries:
- `/egress` is intended for signed Apps Script-to-Worker calls and returns status/redirect metadata only. It does not follow redirects and cancels response bodies.
- `/api/question` is intended to accept only the reader-question action, derive a pseudonymous visitor key from Cloudflare's edge-provided client IP, and forward a short-lived HMAC envelope to one fixed Apps Script deployment.
- The Apps Script integration is documented separately in `security-fixes/edge-worker-candidate/APPS-SCRIPT-INTEGRATION-PATCH.md`; it is not applied to the production script.
- Worker unit tests cover URL parsing/rejection, HMAC primitives, bounded body reading, secret strength, strict Apps Script upstream validation, a simulated 20-request quota boundary (15 allowed / 5 limited), one-time nonce replay rejection, and signed nonce-consumption endpoint behavior. The latest updated test run must pass before this candidate is treated as tested.
- No Cloudflare account, Worker, secret, route, DNS record, or production configuration was created.

Residual blockers:
1. Cloudflare's documented fetch protections are promising but must be verified in a deployed disposable Worker against mixed DNS answers, rebinding, IPv4/IPv6, redirects, and timeouts.
2. Apps Script must reject unsigned direct `askQuestion` requests and ignore caller-forged visitor fields. The candidate uses a signed body envelope because Apps Script web-app event objects do not expose arbitrary request headers.
3. The per-visitor counter still uses evictable CacheService under ScriptLock in the disposable patch. It is best-effort, can reset after eviction, and adds project-wide lock contention. F-1209 and F-1210 remain separate blockers.
4. Worker Free quotas, fail-closed routing behavior, privacy/retention terms, and origin-bypass controls must be reviewed before any deployment.

## Explicit non-decisions

- No proxy, vendor, database, identity provider, paid plan, or new account is selected.
- No production URL-fetch behavior, reader-question quota, CAPTCHA state, Apps Script properties, Sheets, Drive files, triggers, credentials, or deployments are changed.
- No finding is marked PASS by this proposal.
- PR #226 must remain Draft/unmerged while the findings and runtime tests remain open.

## Exit criteria

A finding may be closed only when its design is approved, the disposable implementation passes the listed tests, evidence is attached to the PR, privacy/security review passes, and the current PR head's required workflows pass. Any production migration remains a separately confirmed action.


## Durable question quota and replay-protection update — 2026-12-29

Cloudflare's current official documentation confirms that SQLite-backed Durable Objects are available on the Workers Free plan. Current published limits are 100,000 Worker requests/day and 10 ms CPU/invocation; Durable Objects Free includes 100,000 requests/day, 5 million SQLite rows read/day, 100,000 rows written/day and 5 GB total SQL storage. Exceeding a Free limit can cause operations to fail. The optimized question flow uses one row insert for quota+nonce reservation and one update for nonce consumption, so the row-write ceiling is below 50,000 full question flows/day before cleanup overhead; a CAPTCHA consume adds one DO request and one row write, reducing the combined ceiling further.

The isolated candidate now contains:
- QuestionRateLimiter, a SQLite-backed Durable Object with one global name. Its serialized critical section enforces at most 15 accepted reader-question requests per HMAC-derived client-IP key in a rolling hour. A single question_requests row stores both the quota timestamp and one-time nonce, minimizing SQLite row writes. This is a network-address abuse limiter, not a verified human identity: shared public IPs share a bucket and changing IPs can create a new bucket.
- A scheduled cleanup alarm that removes expired quota timestamps and one-time nonce records. The alarm is set only when no alarm exists and is rescheduled during cleanup, avoiding an alarm write on every request.
- Random per-request nonces reserved with the quota decision. The signed Apps Script envelope includes the nonce; the Apps Script candidate must call /internal/consume-question using a fresh HMAC signature before dispatch. The Durable Object accepts each nonce once and rejects replay.
- Fail-closed behavior when the Durable Object binding or storage is unavailable. The Worker does not forward the question to Apps Script if quota reservation fails.
- wrangler.toml with a SQLite Durable Object binding and migration. No account, Worker, secret, route, or deployment was created.

The unit harness simulates concurrent reservations and nonce replay, but this is not a real Cloudflare runtime test. The Apps Script patch is documentation only and has not been applied to the candidate Apps Script project or production. F-1195 remains WARN / OPEN until deployed disposable tests prove the SQLite binding, cross-location quota, replay prevention, direct-origin bypass rejection, and end-to-end behavior, and the owner accepts the client-IP fairness limitation or adopts a stronger verified identity. F-1209 and F-1210 remain separate Apps Script blockers.

Official references:
- https://developers.cloudflare.com/durable-objects/platform/pricing/
- https://developers.cloudflare.com/durable-objects/platform/limits/
- https://developers.cloudflare.com/workers/platform/limits/


## CAPTCHA replay marker durable-store candidate — 2026-12-29

The SQLite Durable Object candidate now also stores one-time CAPTCHA nonce usage for the existing 16-hex nonce in the candidate token. Apps Script validates the signed challenge and answer, then calls a signed Worker endpoint to atomically consume the nonce. Duplicate use is rejected; storage or network failure fails closed. The candidate removes the shared ScriptLock around CAPTCHA verification/consumption because the Durable Object serializes the one-time insert.

This is only a partial F-1209 mitigation. CAPTCHA issuance rolling-window state, registration identity attempts, receipt-attempt counters and other CacheService buckets remain evictable or approximate. The Apps Script candidate now depends on EDGE_CAPTCHA_CONSUME_URL and EDGE_HMAC_SECRET; no production properties were added. Deployed Cloudflare SQLite behavior, Apps Script UrlFetchApp authorization, concurrency, error handling, and cleanup still require disposable runtime tests. F-1209 remains WARN / OPEN. The lock change removes one ScriptLock use but does not close F-1210.



## F-1183 Cloudflare transport-boundary review — 2027-01-02

This review uses the current Cloudflare Workers Fetch and Request documentation. It is a platform-capability assessment only; it does not enable egress or claim SSRF closure.

### Confirmed platform behavior

- Deployed Workers global `fetch()` documents automatic rejection of direct IP-literal destinations and hostnames that resolve to private, loopback, link-local, broadcast, or internal Cloudflare IP ranges. This is a valuable platform defense-in-depth control.
- Cloudflare documents `redirect: "error"` to reject redirects, or `redirect: "manual"` to inspect them. An untrusted-URL checker must never use automatic redirect following; each redirect target would need to be parsed and subjected to the full destination policy before a separate request.
- `resolveOverride` is not a general-purpose public-host IP-pinning API. Cloudflare documents that it only takes effect when both the URL hostname and override hostname are within the same Cloudflare zone. It therefore cannot be used to pin arbitrary user-supplied Internet hostnames to a validated public IP.
- The public Workers Fetch API documentation does not provide an API for obtaining and then binding the exact resolved address selected for an arbitrary external hostname to the same outbound connection.

### Security interpretation

Cloudflare's deployed-fetch protections reduce risk, but their documented behavior alone does not demonstrate the stricter acceptance criterion in this finding: independently observe and prove the exact destination IP used by the connection, including mixed A/AAAA answers and DNS answer changes/rebinding. A local mocked fetch test cannot prove this property. Do not infer connection-time pinning from a preflight DNS lookup, a hostname allowlist, or a generic fetch success.

### Decision and next gate

1. Keep `POST /egress` disabled with `egress_disabled_pending_dns_pinning` and HTTP 503. Do not add a fetch fallback.
2. Do not use `resolveOverride` as an arbitrary external-IP pinning workaround.
3. If the existing admin link-check feature must remain, evaluate a separately isolated egress component whose network layer can resolve, validate all A/AAAA answers, connect to a selected validated address without a second DNS lookup, preserve the original TLS SNI/Host identity, and revalidate every redirect before following it. Its operator must provide connection-destination evidence. Review privacy, logging, authentication, free-tier limits, and availability before selecting any provider.
4. If no such free-compatible component can be verified, retain the current fail-closed behavior and document the admin link-check limitation rather than weakening the boundary.
5. A disposable deployed test matrix must cover public IPv4/IPv6, mixed public/private answers, loopback/private/link-local/metadata ranges, DNS answer changes between requests, redirect-to-private and redirect chains, timeouts, malformed answers, and upstream failures. Evidence must identify the actual connected peer address, not only DNS preflight output.
6. Only after the deployed tests and a separate security review pass may a narrowly scoped candidate implementation be considered. Production routing and Apps Script behavior remain unchanged.

Official references reviewed 2027-01-02:
- https://developers.cloudflare.com/workers/runtime-apis/fetch/
- https://developers.cloudflare.com/workers/runtime-apis/request/
- https://developers.cloudflare.com/workers/configuration/compatibility-flags/
