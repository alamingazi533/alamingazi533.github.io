# Experimental edge worker candidate — F-1183 / F-1195

**Status: local candidate only. Not deployed. Not connected to production.**

## Scope

- `POST /egress`: accepts only a short-lived HMAC-authenticated request from Apps Script, enforces an 8 KiB streamed request-body limit (including when `Content-Length` is missing), fetches a public HTTP(S) URL, does not follow redirects, and cancels the response body after reading headers.
- `POST /api/question`: accepts only the reader-question action, derives a pseudonymous visitor key from Cloudflare's `CF-Connecting-IP`, signs a short-lived envelope, and forwards it to one fixed Apps Script deployment URL.
- Browser origins are exact allowlist entries. No wildcard CORS.

## Required environment bindings/secrets

- `EDGE_HMAC_SECRET`: high-entropy secret; provision independently in Worker secrets and Apps Script Script Properties. Never commit it.
- `APPS_SCRIPT_URL`: exact Apps Script deployment URL; do not place it in a public config file if that is undesirable.
- `ALLOWED_ORIGINS`: exact comma-separated site origins.

## Security boundaries and unresolved requirements

1. **F-1183:** the egress worker relies on Cloudflare's documented global-fetch protection against direct IP literals and DNS answers resolving to private, loopback, link-local, broadcast, or internal Cloudflare addresses. It uses manual redirect handling and never follows a redirect. The Apps Script caller still needs a separately reviewed signed-request helper and replacement of its current direct `UrlFetchApp.fetch` call. A deployed Worker test must verify actual behavior for mixed DNS answers, rebinding attempts, redirects, IPv4/IPv6 and timeouts.
2. **F-1195:** the browser cannot forge the signed visitor envelope, and direct Apps Script calls must be rejected for `askQuestion` unless the envelope verifies. Apps Script web-app event objects do not expose arbitrary request headers reliably, so the signature is carried in a JSON body envelope. The Apps Script candidate must verify timestamp, HMAC, body hash, and action before dispatch, then attach the verified visitor key internally. The existing site JavaScript must send only `askQuestion` through this Worker.
3. The worker's HMAC proves that the envelope was created by this Worker; it does not itself implement a durable per-visitor quota. Existing CacheService eviction and non-atomic global counters remain separate F-1209/F-1195 concerns. Do not mark F-1195 PASS until the per-visitor quota is atomic, tested, and the direct-origin bypass test passes.
4. The Worker is public. Rate limiting and abuse monitoring at the edge must be evaluated before production use. Do not rely on in-memory Worker state for counters.
5. Apps Script -> Worker egress requests must sign `timestamp + newline + URL` with the same secret. The Apps Script helper is not included in this Worker-only candidate; do not call `/egress` without it.
6. The question route follows redirects only to the fixed, validated Google Apps Script deployment URL because Apps Script ContentService may return a Google-hosted redirect. This is distinct from arbitrary user-supplied URL fetching.

## Tests

Run with Node 22:

```sh
node --test security-fixes/edge-worker-candidate/worker.test.js
```

These are pure unit tests for URL validation and signing primitives. They do **not** replace deployed Cloudflare integration tests or Apps Script runtime tests.

## Free-tier and operational notes

Cloudflare's published Workers Free limits include 100,000 requests/day and 10 ms CPU per invocation (account-wide). Configure security-critical routing to fail closed; do not use a fail-open bypass for the question endpoint. Re-check current limits and terms before deployment.

## No production actions

No account, zone, DNS route, Worker secret, Apps Script property, deployment, Sheet, Drive file, or live website route was created or modified.
