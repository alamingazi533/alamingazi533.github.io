# Experimental edge worker candidate — F-1183 / F-1195

**Status: local candidate only. Not deployed. Not connected to production. Apps Script envelope verification and fail-closed generated-page routing are implemented in the candidate; real Worker/Apps Script runtime validation remains incomplete.**

## Scope

- `POST /egress`: accepts only a short-lived HMAC-authenticated request from Apps Script, enforces an 8 KiB streamed request-body limit (including when `Content-Length` is missing), validates URL syntax, and deliberately returns HTTP 503 for every destination. It performs **no outbound fetch**, does not resolve DNS, and does not follow redirects until a reviewed DNS-resolution-and-IP-pinning transport exists.
- `POST /api/question`: accepts only the reader-question action, derives a pseudonymous client-IP-derived key from Cloudflare's `CF-Connecting-IP`, checks a durable 15-per-hour client-IP quota in one globally serialized SQLite Durable Object, reserves a random one-time nonce, signs a short-lived envelope, and forwards it to one fixed Apps Script deployment URL.
- The Apps Script candidate verifies the envelope HMAC, timestamp, visitor-key shape, nonce, exact body hash and `askQuestion` action; it then consumes the one-time nonce through `/internal/consume-question` before dispatch. Direct, unsigned `askQuestion` POSTs are rejected.
- `POST /internal/consume-question`: accepts only a fresh HMAC-signed nonce-consumption request from the Apps Script backend and atomically consumes that nonce in the Durable Object; replay attempts are rejected.
- `POST /internal/consume-captcha`: accepts a fresh HMAC-signed CAPTCHA nonce from Apps Script and records it once in the same SQLite Durable Object for the six-hour CAPTCHA validity window.
- `POST /internal/rate-counter`: accepts a signed batch of opaque HMAC-derived bucket keys and fixed policy IDs from the Apps Script counter bridge; limits and windows are resolved by the Worker registry, not supplied by the browser.
- Browser origins are exact allowlist entries. No wildcard CORS.

## Required environment bindings/secrets

- `EDGE_HMAC_SECRET`: high-entropy secret; provision independently in Worker secrets and Apps Script Script Properties. Never commit it.
- The exact current V6 candidate source reads only these Script Properties: `EDGE_HMAC_SECRET`, `EDGE_RATE_COUNTER_URL`, `EDGE_QUESTION_URL`, `EDGE_CAPTCHA_CONSUME_URL`, and `EDGE_QUESTION_CONSUME_URL`. The counter helper requires `EDGE_RATE_COUNTER_URL` and `EDGE_QUESTION_URL` to use the same Worker hostname, plus the shared secret. The generated reader-question page uses `EDGE_QUESTION_URL`; nonce consumption uses `EDGE_QUESTION_CONSUME_URL`; CAPTCHA consumption uses `EDGE_CAPTCHA_CONSUME_URL`. Do not configure undocumented aliases such as `EDGE_EGRESS_URL` or `EDGE_CONSUME_URL`: they are not read by this exact source revision. The egress caller helper is not part of this V6 property contract. Keep all values in Script Properties only; missing configuration must fail closed.
- `APPS_SCRIPT_URL`: exact Apps Script deployment URL; do not place it in a public config file if that is undesirable.
- `ALLOWED_ORIGINS`: exact comma-separated site origins.

## Required Durable Object binding

- `QUESTION_LIMITER`: bind the SQLite-backed `QuestionRateLimiter` class using the included `wrangler.toml` migration. Missing binding fails closed with HTTP 503.
- The Durable Object stores only an HMAC-derived client-IP key, request timestamps, random question nonces and used CAPTCHA nonces; it never stores the raw client IP. This is a network-address abuse limit, not a verified human identity: people sharing a public IP share the quota, and a person whose IP changes may receive a different bucket. It serializes quota checks and writes, allows at most 15 accepted reader questions per client-IP key in a rolling hour, and returns HTTP 429 after the limit. Each signed Apps Script envelope must consume its nonce once through `/internal/consume-question`, so replaying a captured envelope is rejected. CAPTCHA verification similarly consumes its 16-hex token nonce through `/internal/consume-captcha`; duplicate use is rejected without relying on evictable ScriptCache.
- A scheduled alarm removes expired timestamps after an idle hour. Storage errors fail closed. The included unit harness simulates concurrent calls; a real Cloudflare deployment test is still required.

## Security boundaries and unresolved requirements

1. **F-1183 — OPEN / FAIL-CLOSED:** the current `/egress` handler authenticates the request, checks URL syntax, and returns HTTP 503 before any DNS lookup or outbound network call. It does not claim to prevent DNS rebinding by resolving or pinning an IP; it makes egress unavailable. Cloudflare documents that deployed global `fetch()` blocks direct IP literals and hostnames resolving to private/internal ranges, and supports rejecting redirects, but that is not an application-visible IP-pinning contract. Do not remove the 503 guard based only on platform protections. Closure requires a reviewed transport that validates every A/AAAA answer, rejects mixed public/private answer sets, connects to the validated address without a second uncontrolled DNS lookup, preserves TLS SNI/Host validation, and revalidates every redirect hop (or rejects redirects). Test rebinding, mixed answers, IPv4/IPv6, redirects, timeouts and connection failures in an isolated deployed environment. The Apps Script caller also needs its separately reviewed signed-request helper before the route can be enabled.
2. **F-1195:** the candidate Apps Script now verifies the timestamp, HMAC, body hash, visitor-key shape, nonce and action; it also consumes the one-time nonce through the Worker before dispatch and rejects direct unsigned `askQuestion` POSTs. The generated post-page JavaScript now sends `askQuestion` only to the configured `EDGE_QUESTION_URL`; it does not fall back to Apps Script. The separate `likePost` action continues using its existing Apps Script URL. Validate the generated page in an isolated candidate and test the deployed Worker/nonce-consumption path before considering closure.
3. The Worker candidate now includes a SQLite Durable Object quota. This is a candidate mitigation for F-1195, not closure: verify the deployed binding, cross-location concurrency, persistence across restarts, alarm cleanup, quota exhaustion behavior, one-time nonce consumption/replay rejection, and direct Apps Script-origin bypass before marking PASS. The existing Apps Script CacheService counters elsewhere remain separate F-1209 concerns.
4. The Worker is public. The single global Durable Object serializes quota checks across locations but is also a throughput dependency; benchmark expected traffic and monitor free-tier SQLite read/write/request limits. Add abuse monitoring and a tested operational alert path before production use. Do not rely on in-memory Worker state for counters.
5. Apps Script -> Worker egress requests must sign `timestamp + newline + URL` with the same secret. The Apps Script helper is separate and must be tested in a disposable project; do not call `/egress` without it.
6. F-1209's Apps Script counter bridge signs a canonical sorted batch and posts it to `/internal/rate-counter`; its Script Property is `EDGE_RATE_COUNTER_URL`. The Worker resolves fixed limits from `counter-policy.js`. Verify the exact Apps Script candidate reads this same property before testing.
7. The question route follows redirects only to the fixed, validated Google Apps Script deployment URL because Apps Script ContentService may return a Google-hosted redirect. This is distinct from arbitrary user-supplied URL fetching.
8. The question route rejects non-JSON upstream bodies (including HTML sign-in/error pages) and returns only safe diagnostics: upstream HTTP status, redirect flag, content-type and final hostname. It never exposes the final redirect URL because Google's one-time ContentService URL may contain a sensitive content key.

## Tests

Run with Node 22:

```sh
node --test security-fixes/edge-worker-candidate/*.test.js
```

The unit suite includes a simulated 20-request concurrency test that expects exactly 15 accepted requests and 5 rate-limited requests for one visitor. The `apps-script-question-envelope.test.js` suite loads the exact Apps Script candidate functions into an isolated Node VM and checks signed-envelope acceptance, tamper/staleness/action rejection, direct unsigned-question blocking, one-time nonce-consumption request construction, and fail-closed network/redirect behavior. These are source-level regression tests, not a live Apps Script runtime or deployed Worker/Apps Script integration test. The in-memory SQL mock validates candidate logic only; it does **not** replace deployed Cloudflare SQLite/Durable Object integration tests or Apps Script runtime tests.

## Free-tier and operational notes

Cloudflare documents SQLite-backed Durable Objects as available on the Workers Free plan. Current published limits: Workers Free 100,000 requests/day and 10 ms CPU/invocation; Durable Objects Free 100,000 requests/day, 5 million SQLite rows read/day, 100,000 rows written/day, and 5 GB total SQL storage. Each accepted question uses a Durable Object reservation plus a one-time consume (two DO requests and two row writes); a CAPTCHA consume adds one more DO request and one row write. Therefore the practical ceiling is below 50,000 complete question submissions/day without CAPTCHA and below about 33,000/day if every submission also consumes a CAPTCHA, before cleanup overhead. These are platform ceilings, not a target capacity guarantee. Exceeding Free limits can make operations fail, so verify current account usage and expected traffic before deployment. Configure security-critical routing to fail closed; do not use a fail-open bypass for the question endpoint.

## No production actions

No account, zone, DNS route, Worker secret, Apps Script property, deployment, Sheet, Drive file, or live website route was created or modified. The egress endpoint remains deliberately unavailable (HTTP 503) for all destinations.

## F-1209 binding/property reconciliation (current candidate source)

The exact current candidate uses **two separate Durable Object bindings** in `wrangler.toml`:

- `QUESTION_LIMITER` → `QuestionRateLimiter` for reader-question quotas and one-time question/CAPTCHA nonce consumption.
- `RATE_COUNTER` → `AtomicRateCounter` for the signed F-1209 policy-counter bridge.

Both class migrations are declared in the same file (`v1` and `v2`). Do not configure only `QUESTION_LIMITER` when testing F-1209; the Worker returns HTTP 503 if `RATE_COUNTER` is absent. The Apps Script bridge reads exactly `EDGE_RATE_COUNTER_URL` and `EDGE_HMAC_SECRET` from Script Properties. The F-1209 Worker endpoint is exactly `/internal/rate-counter` on the candidate Worker origin. The `EDGE_EGRESS_URL`, `EDGE_CONSUME_URL`, `EDGE_CAPTCHA_CONSUME_URL`, `EDGE_QUESTION_URL`, and `EDGE_QUESTION_CONSUME_URL` names belong to separate helper paths/revisions and are not substitutes for `EDGE_RATE_COUNTER_URL`.

This section is authoritative for the current `wrangler.toml`, `worker.js`, and `AppsScript-Durable-Counter-Bridge-CANDIDATE.gs` files. Bindings and properties remain candidate-only; none should be added to production before the isolated integration and safety reviews pass.


## Main-site reader-question route dependency (verified 2026-12-31)

The main site's current `site-app.js` still submits the reader-question form directly to the Apps Script `SCRIPT_URL` using an unsigned `askQuestion` POST. This is a separate frontend from the generated post-page JavaScript described above. Therefore:

- Do **not** enable the Apps Script direct-unsigned-`askQuestion` rejection on a deployment serving the current main site until `site-app.js` has been migrated to the production Worker `/api/question` route.
- Do **not** point the live site at the isolated test Worker: that Worker forwards only to its isolated Apps Script deployment and is not a production backend.
- The production migration must be coordinated: deploy and validate the production Worker/Apps Script bridge first, update `site-app.js` to send the same JSON question payload to the exact production Worker URL, validate CORS/preflight and success/error response handling, and retain a tested rollback path. Only then may direct unsigned Apps Script question requests be rejected.
- The browser's existing local daily limit is a UX measure only; the server-side Worker quota remains authoritative. The Worker also requires the exact allowed site origin and the configured Durable Object binding.

Until that coordinated migration and an isolated end-to-end test pass, F-1195 remains **OPEN** and the current live frontend and Apps Script route must remain compatible. This is a documented dependency, not evidence that the production route has been migrated.


## F-1209 Durable Object lifecycle test suite

The dedicated Cloudflare Workers Vitest suite is separate from the existing Node mock tests:

```sh
cd security-fixes/edge-worker-candidate
npm install
npm run test:do
```

It uses the local Workers runtime and the actual `AtomicRateCounter` class from this candidate. It verifies (1) a deterministic instance eviction followed by reconstruction, with both replay rejection and quota state preserved in SQLite, and (2) execution of the Durable Object alarm with synthetic expired rows removed. Test objects use unique synthetic names and isolated local storage; no deployed namespace, live account, Apps Script property, or production data is accessed.

A passing Vitest run proves the class lifecycle behavior in the local Workers runtime. It does **not** by itself prove the currently deployed isolated Worker survives a Cloudflare platform restart, nor does it prove requests from separate deployed isolates share the same object. Those remain separate deployed-runtime checks.
