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
Define separate controls for (a) global abuse protection and (b) per-visitor fairness. The server must derive visitor identity from a trusted source; never trust localStorage, a caller-supplied header, or a freely chosen cookie as proof of identity.

### Candidate approaches

| Approach | Security properties | Operational / product implications | Disposition |
|---|---|---|---|
| Trusted edge/proxy identity | Can provide a server-verifiable client identity if the origin accepts traffic only from the trusted edge and strips/replaces spoofable identity headers. | Requires an edge service, origin protection, header trust configuration, privacy review, and free-tier verification. | Preferred if F-1183 also adopts a suitable trusted edge and the same trust boundary can safely serve both needs. |
| Authenticated account identity | Provides a stable account-level quota key when authentication is already available and verified server-side. | Adds account/login friction and account lifecycle/privacy requirements. | Consider only if an appropriate authentication system already exists or is separately approved. |
| Project-wide global ceiling only | Retains a coarse abuse backstop, but does not provide per-visitor fairness and can let one actor consume the shared allowance. | No new identity provider; current limit is best-effort due CacheService eviction and non-atomic increments. | Keep temporarily; describe honestly as best-effort, not a per-user quota. |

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

## Explicit non-decisions

- No proxy, vendor, database, identity provider, paid plan, or new account is selected.
- No production URL-fetch behavior, reader-question quota, CAPTCHA state, Apps Script properties, Sheets, Drive files, triggers, credentials, or deployments are changed.
- No finding is marked PASS by this proposal.
- PR #226 must remain Draft/unmerged while the findings and runtime tests remain open.

## Exit criteria

A finding may be closed only when its design is approved, the disposable implementation passes the listed tests, evidence is attached to the PR, privacy/security review passes, and the current PR head's required workflows pass. Any production migration remains a separately confirmed action.
