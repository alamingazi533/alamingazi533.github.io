# Active Remaining Work — PR #226

Last reconciled: 2026-12-29
PR: https://github.com/alamingazi533/alamingazi533.github.io/pull/226
Branch: `audit/final-remediation-batch-2026-12-27`
Verified candidate head: `d341d13f06930715d51987e16e9ba96aa64a47d9`

This file lists unfinished work only. Completed workflow evidence is preserved in PR comments and [REMAINING-WORK-HISTORY-2026-12-29.md](./REMAINING-WORK-HISTORY-2026-12-29.md). Do not rerun completed checks unless relevant code changes or a workflow fails.

## Latest exact-head verification — 2026-12-29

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
