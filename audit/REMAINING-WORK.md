# Active Remaining Work — Post-merge security validation

Last reconciled: 2027-01-01 (Bangladesh time)
PR #226: https://github.com/alamingazi533/alamingazi533.github.io/pull/226 — **MERGED** at `2ce17f2ffbfbf58014cc815ed33bf82fa1185588`.
PR #244: https://github.com/alamingazi533/alamingazi533.github.io/pull/244 — **MERGED** at `b008b2ecc2e9ae5af02fe82064dfc561c392be85`.
PR #250: https://github.com/alamingazi533/alamingazi533.github.io/pull/250 — **MERGED** at `3702f110d07b5929ed84a85545f23f34f2e8961f`.
Default branch: `main`; verified HEAD `3702f110d07b5929ed84a85545f23f34f2e8961f`.

## Latest runtime evidence and active blockers — 2027-01-01

This section supersedes earlier statements below where they conflict. Older entries are retained as historical evidence, not current status.

### F-1195 — isolated Worker → Apps Script POST integration

- A dedicated, no-storage Apps Script receiver was deployed in the isolated test project; its GET smoke test returned the expected isolated-question-bridge-test response.
- The isolated Cloudflare Worker was updated to call that dedicated deployment URL. The deployed Worker retained its EDGE_HMAC_SECRET binding and both Durable Object bindings; deployment completed at 100% traffic.
- A real signed Worker → Apps Script POST using the question-bridge-v1 test sentinel returned HTTP 200 with {success:true,testOnly:true,nonceConsumed:true}. The response included the expected allowed origin.
- Verified: signed POST reached Apps Script, HMAC envelope was accepted, nonce consumption succeeded, and the test-only branch returned before any Sheets/Drive/Gmail handler access.
- Not yet verified: ordinary question persistence, unsigned direct Apps Script bypass rejection at runtime, replay rejection through the deployed public route, and trusted visitor identity/quota behavior. The sentinel test is deliberately no-storage and does not close F-1195.
- No production Apps Script project, Sheet, Drive data, or production deployment was changed.

### F-1210 — actual ScriptLock contention harness

- A disposable, blank Apps Script project was used; the harness made no Sheets, Drive, MailApp, UrlFetchApp, production URL, or user-data calls.
- One measured wave completed 12/12 workers, with 0 lock timeouts, 0 errors, 11 workers waiting at least 50 ms, total measured lock wait 1,237 ms, maximum 331 ms, and average 103 ms. This is actual Apps Script ScriptLock contention evidence, not the synthetic Node model.
- A second wave was collected too early and returned INCOMPLETE_WAIT_AND_COLLECT_AGAIN; it is not a passing repeat and must not be counted as one.
- The harness cleanup function subsequently completed successfully. Do not rerun or recreate the harness unless new evidence shows leftover triggers/properties.
- Disposition: representative lock contention was observed and measured in an isolated runtime. A single wave does not establish production request contention, timeout rate under representative load, or justify removing ScriptLock. Keep code changes conservative; do not mechanically replace ScriptLock with UserLock.

### F-1209 — durable atomic counters

- The isolated Worker contains the SQLite Durable Object counter implementation and fixed-policy authenticated internal route; source/unit tests cover atomic batch behavior and fail-closed policy handling.
- The V6 candidate includes an Apps Script signed bridge and migrated candidate call sites. However, a complete deployed Apps Script → Worker /internal/rate-counter runtime test, SQLite persistence/restart test, and full policy-semantic reconciliation are not established by the question-bridge sentinel test.
- Disposition: candidate implementation only; do not claim F-1209 closed or change production call sites until the separate counter bridge is tested end-to-end in a disposable environment.

### F-1183 — SSRF / DNS rebinding

- Isolated Worker egress remains deliberately disabled and fails closed with egress_disabled_pending_dns_pinning.
- Connection-time destination IP pinning, redirect revalidation, and deployed mixed-answer/rebinding tests are not complete.
- Disposition: keep egress disabled. Do not enable outbound fetch based only on hostname validation or pre-resolution.

### V6 ScriptLock source review — safe disposition

- Review found long critical sections in registration, including Drive upload while the project-wide ScriptLock is held. This lock also protects duplicate recheck and application-row creation.
- Post counters (trackPostView, trackPostClick, likePost) retain ScriptLock around atomic read/modify/write. Existing synthetic tests do not justify weakening this protection.
- No safe production lock rewrite has been demonstrated. Moving uploads outside the lock requires a staged-upload/cleanup design and duplicate-race regression tests; do not implement by simply releasing the lock earlier.
- No Apps Script production source, deployment, properties, triggers, Sheets, or Drive records were changed during this review.

### Current release gate

1. F-1183: OPEN — egress remains disabled.
2. F-1195: PARTIALLY VERIFIED — isolated signed sentinel POST passes; direct-bypass/replay/ordinary question path remain unverified.
3. F-1209: OPEN — deployed durable-counter bridge/runtime persistence still unverified.
4. F-1210: RUNTIME CONTENTION OBSERVED — one valid 12-worker wave; repeat incomplete; no basis for broad lock removal.
5. Production Apps Script changes remain gated on isolated regression coverage and a separate safety review. PR #236 was merged on 2027-01-01 at `c48af67c1ff66e8751a16d20897e55a4579d0071`; its property-contract documentation change does not close any runtime finding.


This file lists unfinished work only. Historical evidence below is retained as audit history; references that say PR #226 is open/unmerged describe earlier states and are superseded by this reconciliation. Do not rerun completed checks unless relevant code changes or a workflow fails.

## Post-merge CI verification — 2026-12-31

All three push workflows on merge commit `2ce17f2ffbfbf58014cc815ed33bf82fa1185588` completed **SUCCESS**:
- Workflow security policy — run `52903676138`.
- DevTools-throttled LCP verification — run `52903676120`.
- Lighthouse performance audit — run `52903676123`.

This is CI/lab verification only; it does not close the four security/runtime findings below.

## Latest candidate regression evidence — 2026-12-31

- Commit `14390f6bf8a31ab1b138c1cc3a2b175e5bd1d596` added `apps-script-question-envelope.test.js`: six source-level tests for signed-envelope acceptance, tampering/stale timestamp/action rejection, nonce consumption, fail-closed Worker errors/redirects, and the direct unsigned `askQuestion` guard.
- Edge Worker Candidate Unit Tests run [52890714918](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52890714918) completed **SUCCESS** on that test commit.
- Commit `ca6ec1ed85027ca5ec6c2b7f18160de095711e57` updates the documented test command to `node --test security-fixes/edge-worker-candidate/*.test.js` and describes the new suite. This docs-only commit has not yet returned a separate workflow run.
- These tests execute extracted Apps Script candidate functions in an isolated Node VM. They are source-level regression tests, not a live Apps Script runtime or deployed Worker→Apps Script integration test. F-1195 therefore remains OPEN.

## Cross-runtime contract checks — 2026-12-31 (latest)

- PR #234 is **MERGED** at `576320d1097985d88bf6d4bfe498b6268051dab2`; verified `main` HEAD equals this merge commit.
- PR #234 added three cross-source regression checks for Worker/V6 envelope canonicalization, UTF-8 body hashing, nonce-consumption MAC/endpoint, and the signed-only fixed Apps Script forwarding contract.
- Exact-head checks: Edge Worker Candidate Unit Tests run `52919014568`, Workflow Security Policy run `52919014463`, Site Safety Checks run `52919014442` all **SUCCESS**. Lighthouse PR run `52919014462` completed after merge; post-merge Lighthouse run `52919445652` and Workflow Security Policy run `52919445674` both **SUCCESS**.
- Read-only Cloudflare source inspection reconfirmed the deployed isolated Worker is still on the older implementation that forwards upstream response text without JSON parsing. The repository candidate already rejects non-JSON Apps Script responses with safe 502 metadata. This is deployment drift; no Worker code or configuration was changed.
- The contract checks are source-level assertions, not an actual cross-runtime POST. The earlier Apps Script self-POST 401 is not evidence of Worker→Apps Script failure. A real deployed Worker→Apps Script `doPost(e)` success, unsigned direct-call rejection, and nonce replay rejection are still not demonstrated. **F-1195 remains OPEN.**
- PRs #231, #232, #233 and #234 are merged; their merge states do not close any of the four runtime security findings.

## Isolated Worker deployment drift check — 2026-12-31

Cloudflare account inspection confirmed the isolated Worker `alamin-security-isolated-20261230` exists and is deployed at 100% on version **11** (`4c4b9af4-f72d-4190-8483-c657bb0efaa9`). The current deployed version's annotation is **"Updated variable: APPS_SCRIPT_URL"**; it retains both SQLite Durable Object exports (`QuestionRateLimiter` and `AtomicRateCounter`) and the question/nonce routes.

A read-only download of the deployed Worker source exposed code drift versus the reviewed repository candidate:
- Deployed `handleQuestion` forwards the upstream response text as JSON without parsing it or validating that the upstream body is JSON.
- The reviewed repository candidate on `main` parses JSON and returns a generic 502 with safe metadata for HTML/auth/error responses.
- The deployed version still uses the fixed Apps Script URL with `redirect: "follow"`; that redirect is expected for the trusted ContentService flow, but the missing JSON validation means an HTML sign-in/error response can be relabelled as JSON.

This is an **isolated test Worker**, not evidence of production website deployment. No Worker version, secret, binding, route, Apps Script deployment, or production data was changed during this read-only check. Do not treat F-1195 as closed. Before another end-to-end test, align the isolated Worker with the exact reviewed candidate, rerun its tests, then verify signed Worker→Apps Script success, unsigned direct bypass rejection, and nonce replay rejection. Keep the current fail-closed release gate.

## Apps Script upstream diagnostic hardening — 2026-12-31

- Commit `bf17a769e126bc4252fcf14c293ea8ccf29a4cfb` changes the Worker question route to reject non-JSON Apps Script responses instead of forwarding HTML as JSON.
- Failure responses now expose only safe metadata: upstream HTTP status, redirect flag, content type, and final hostname. The final redirect URL is deliberately never returned because Google's one-time ContentService URL may contain a sensitive content key.
- Commit `0d1e8748c59bd7b97fba79af523705d1a2585add` adds regression tests for an upstream HTTP 401 HTML response and an HTTP 200 HTML response.
- Commit `dd6eec62936358b3d9ebe59e5ab1a8c8d7cc3ba2` documents the behavior.
- GitHub has not yet returned a workflow run for the latest PR head at reconciliation time. These new tests are therefore **pending CI**, not PASS.
- This is diagnostic hardening, not a fix for an unknown Google deployment/authentication cause. No live Worker, Apps Script deployment, production data, or site route was changed. F-1195 remains OPEN.

## Latest exact-head verification — 2026-12-31

All six workflows attached to the current PR head completed **SUCCESS**:
- Edge Worker Candidate Unit Tests — run [52835041545](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52835041545).
- F-1210 Disposable Post Counter Concurrency — run [52835041481](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52835041481).
- Workflow Security Policy — run [52835041493](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52835041493).
- DevTools-throttled LCP verification — run [52835041440](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52835041440).
- Site Safety Checks — run [52835041501](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52835041501).
- Lighthouse performance audit — run [52835041443](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52835041443); artifact [lighthouse-performance-reports](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52835041443), ID `18275014269`, 31,060,029 bytes, expires 2027-01-29, SHA-256 `e2f85456bc688522d2608a93074483b6ac1cfc66f60bd90d9a0a81627afbbad8`.

### Latest Lighthouse results

- Local homepage comparison (main → PR): mobile Performance **93 → 99**, TBT **295.2 → 60.2 ms**, LCP unchanged **1651.8 ms**; desktop Performance **100 → 100**, LCP **363 → 373.5 ms**.
- Category mobile: alerts **100 → 98** (TBT 58 → 138 ms), monetization **100 → 98** (56 → 147 ms), recovery **100 → 100** (LCP 1119 → 1054 ms). Desktop category scores remained 100.
- Four monitored posts: `015e8dc1` mobile LCP **5465 → 5583 ms** (+118 ms), score 80 unchanged; `53cca926` **5617 → 5598 ms** (-19 ms), score 79 → 78; `09196ce8` and `26161bc3` remained around 0.8 s / score 100.
- Current live lab sample: homepage mobile Performance 97 / Accessibility 96, desktop 100 / 100. Category pages scored 100 Performance and 98 Accessibility on mobile and desktop.
- Current mobile outliers: `015e8dc1` Performance 80 / simulated LCP 5.50 s; `53cca926` Performance 86 / simulated LCP 4.29 s. Their LCP element is the first article image, already high-priority, eagerly discoverable and not lazy-loaded. Do not blindly change image or content based on a single simulated run.
- No `PAGESPEED_INSIGHTS_API_KEY` is configured, so CrUX field data was skipped. These are Lighthouse lab results only.

### F-1210 disposable counter test classification

The passing run explicitly reports `SYNTHETIC_MODEL_AND_STATIC_SOURCE_ONLY`: 80 concurrent modeled calls each for `trackPostView`, `trackPostClick`, and `likePost`, with final model values of 80, plus three static source contracts. It does not execute Apps Script LockService and does not close F-1210.

### Active blockers

1. **F-1183 — SSRF / DNS rebinding:** egress remains disabled and returns 503 before outbound fetch. DNS answer validation/IP pinning and isolated deployed transport tests are not complete.
2. **F-1195 — reader-question identity / direct bypass:** candidate now has six passing source-level Apps Script bridge regression tests, including the direct unsigned `askQuestion` guard and nonce fail-closed behavior. The signed bridge is not deployed; real Worker→Apps Script integration, runtime direct-bypass rejection, nonce replay and trusted identity/quota behavior remain unverified.
3. **F-1209 — durable atomic counters:** current Worker handler consults policy `failClosed` and only permits degraded success for authenticated batches where every policy is explicitly `failClosed:false`; mixed/security-sensitive batches fail closed. Node tests cover these branches. Full Apps Script call-site migration and deployed Apps Script + Cloudflare SQLite integration evidence remain outstanding.
4. **F-1210 — ScriptLock contention:** synthetic counter model passed, but real Apps Script lock wait/hold/timeout and representative concurrent runtime evidence remain outstanding.

### Release gate

PR #226 is already **MERGED** at `2ce17f2ffbfbf58014cc815ed33bf82fa1185588`; its merge status must not be confused with resolution of the four findings. Keep F-1183, F-1195, F-1209, and F-1210 open until their required runtime evidence is complete. Do not enable egress or deploy further Worker/Apps Script changes until the relevant findings are resolved and a separate safety review passes. No production Apps Script deployment, production Sheets/Drive data, secrets, triggers, or unrelated external settings were changed during this validation.

---

## Historical verification — 2026-12-29
Current candidate head: `0d156a19202452ba8fba244990cfcb23eaeb4936`.

All five workflows attached to this exact commit completed **SUCCESS**:
- Site Safety Checks — run [52479157687](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52479157687).
- Workflow Security Policy — run [52479157801](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52479157801).
- Edge Worker Candidate Unit Tests — run [52479157702](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52479157702).
- DevTools-throttled mobile LCP — run [52479157709](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52479157709); artifact [18127365797](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52479157709), SHA-256 `18104b91382a4e3e8650dfe9832bdda47197e78270ba84003d19d92ccfe7770b`.
- Lighthouse mobile/desktop audit — run [52479157691](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52479157691); artifact [18126389031](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52479157691), SHA-256 `85f4fe386a52822598d9a46ad16c7701ee4a290f44d445aa122757480206a0aa`.

Additional report artifacts:
- Site link/reader audit [18127720899](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52479157687), expires 2027-01-12.
- SEO/security audit [18126492859](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52479157687), expires 2027-01-12.

### Latest DevTools-throttled LCP
- Post `015e8dc1`: 4,050 ms; TTFB 629 ms, resource-load delay 148 ms, image download 3,264 ms, render delay 8 ms. The LCP is the Googleusercontent hero image; image-delivery insight estimates ~106 KiB savings. It is already discoverable/high-priority; another preload hint is not indicated.
- Post `53cca926`: 1,901 ms; TTFB 592 ms, resource-load delay 40 ms, image download 1,221 ms, render delay 49 ms.
- These are lab/DevTools-throttled observations, not CrUX field data.

### Other latest audit evidence
- Link audit: 855 internal pages and 1,534 images checked with zero broken/unreachable; 427 external URLs checked, zero broken/unreachable and one rate-limited response. Redirects were classified; no redirect loops or HTTPS downgrades.
- Reader audit: 439 sitemap URLs, zero reader-audit failures.
- SEO structure: BreadcrumbList 415/415; 414/414 indexable posts have inbound static links; zero potential orphan indexable posts.
- Meta descriptions: 415 generated pages; no missing/duplicate descriptions and no social/BlogPosting parity mismatch, but 106 possible mid-word cutoffs at the 155-character boundary remain report-only for content-safe review.
- Privacy runtime: 30 third-party request groups across 14 vendor hosts, zero audit failures. Five Apps Script requests were blocked before dispatch; production Apps Script/Sheets were not contacted.
- All reports are diagnostic only; no content, vendor integration, production setting, Apps Script deployment, Sheet or Drive data was changed.

This supersedes the earlier exact-head workflow list below for current CI status. The four security findings F-1183, F-1195, F-1209 and F-1210 remain WARN / OPEN; green CI and lab reports do not close runtime security blockers. PR #226 remains Draft and unmerged.

## Verified complete on the current head

All five workflows attached to the exact current head completed SUCCESS:

- Site Safety Checks — run [52476371126](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52476371126).
- Workflow Security Policy — run [52476371185](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52476371185).
- Edge Worker Candidate Unit Tests — run [52476371141](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52476371141).
- DevTools-throttled LCP verification — run [52476371253](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52476371253).
- Lighthouse mobile/desktop audit and four-post comparison — run [52476371148](https://github.com/alamingazi533/alamingazi533.github.io/actions/runs/52476371148). Artifact `lighthouse-performance-reports`, ID `18127050501`, 31,866,049 bytes, expires 2027-01-28. SHA-256: `cf0e78a3d072cb1353c3748c7a4ea81d8f4709e2aa70b25e23557bf068652f3c`.

### Current Lighthouse highlights

- Homepage mobile Performance 95, desktop 100; mobile/desktop LCP 1,222 / 337 ms.
- All three monitored category pages score 100 on mobile and desktop.
- Monitored posts: 015e8dc1 mobile 81 / LCP 5,081 ms; 09196ce8 100 / 861 ms; 26161bc3 99 / 816 ms; 53cca926 78 / 5,353 ms. Desktop scores are 98–100.
- Main → PR homepage mobile Performance 77 → 97; TBT 960 → 174 ms; LCP 1,823 → 1,654 ms. Desktop Performance remains 100.
- Four-post mobile Main→PR comparison is mixed: 53cca926 improves by 916 ms, 015e8dc1 regresses by 447 ms, and the other two change by about 20 ms. Do not change images/content based only on simulated lab differences.
- These are Lighthouse lab/simulated results, not CrUX field data. The two slower posts need targeted trace/asset investigation before any visual change.

## Active blockers

### 1. Four security findings — WARN / OPEN

- **F-1183 — SSRF / DNS rebinding:** candidate Worker has local unit-test coverage only. Cloudflare's documented deployed global `fetch()` protections reject direct IP literals and requests resolving to private, loopback, link-local, broadcast or internal Cloudflare ranges. Still needs an isolated deployed test for mixed DNS answers, rebinding, IPv4/IPv6, redirects, timeouts and actual egress behavior.
- **F-1195 — reader-question quota identity / origin bypass:** candidate Worker and SQLite Durable Object are not deployed. Prove the deployed quota survives restarts, enforces cross-location concurrency, rejects nonce replay, and direct Apps Script origin calls cannot bypass edge verification or forge visitor identity.
  - **Frontend routing split confirmed 2026-12-31:** the current `main:site-app.js` reader form still posts `askQuestion` directly to `SCRIPT_URL`. Separately, the Candidate V6 static-page generator (`sgPostExtras`) already reads `EDGE_QUESTION_URL`, sends generated-page questions only to that configured endpoint, and fails closed when it is blank; `likePost` remains on its existing Apps Script URL. This is a source-level candidate path, not proof that the deployed generator has the property configured or that Worker → Apps Script `doPost(e)` succeeds. Keep both frontends unchanged until the isolated end-to-end path, direct-call rejection, nonce replay, response handling and rollback are verified. F-1195 remains OPEN.
- **F-1209 — CacheService durability / atomicity:** CacheService can evict before TTL; the prepared characterization harness can measure ordinary read/write and a simulated miss only. It cannot force or prove real platform eviction. Test a durable atomic alternative with quota, concurrency, cleanup and latency evidence in a disposable Apps Script project.
- **F-1210 — ScriptLock contention:** prepared harness measures lock wait only when executed in a disposable Apps Script project. Real concurrency/hold-time/timeout evidence remains outstanding. Do not replace locks mechanically or weaken cross-user atomicity.

### 2. Isolated Apps Script and admin integration tests

- Use a brand-new disposable Apps Script project and synthetic spreadsheet; never connect production spreadsheet, Drive folder, deployment, properties or credentials.
- Complete the test matrix for pagination/stale responses, moderation fingerprints, backup/restore preview, Drive privacy outcomes, MailApp outbox/retry (stub only), CAPTCHA replay/rate limits, CacheService behavior and ScriptLock concurrency.
- Browser/admin regression against disposable backend remains pending.
- The isolated ScriptLock harness uses time-based triggers. Do not bypass Google's unverified-app warning. If Google blocks authorization, stop and retain the test as blocked/incomplete; no production trigger is involved.

### 3. Cloudflare isolated test prerequisites

Read-only account inventory on 2026-12-29 found:
- Only the existing live Worker `alamin-ai-shortlink`; it was not modified.
- Zero Durable Object namespaces.
- No isolated candidate Worker or SQLite namespace is deployed.
- Cloudflare API documentation lists Workers Scripts Write (or Workers Editor/Admin) for Worker upload/deployment. Workers Scripts Write was absent from the previously selectable permission list. Billing/plan read access remains unverified (Billing API read previously returned 403).
- Do not overwrite the live shortlink Worker, create production routes/DNS, or set secrets/Apps Script properties. Deploy only the separately named candidate after the necessary permissions and plan are verified.

### 4. Final safety review and release gate

- Reconcile every WARN against real isolated runtime evidence; local mocks, static checks and green CI do not close runtime findings.
- Verify a separate Apps Script backup/integration and rollback plan.
- Keep PR #226 OPEN / Draft / unmerged while any WARN, failed/incomplete test, or production-data risk remains.
- Merge/deploy only after all required tests pass and a separate safety review is clean. Preserve live posts, applications, URLs, backups and required external integrations.

## Explicitly out of scope

- Do not disable AdSense/DoubleClick, Analytics, OneSignal, Tawk.to or other required integrations to chase the Lighthouse third-party-cookie warning.
- Do not make blind post-image/content changes based only on simulated LCP.
- Do not modify production Apps Script deployments, Sheets, Drive files, credentials, triggers, external integrations, DNS or live Worker configuration during candidate validation.
