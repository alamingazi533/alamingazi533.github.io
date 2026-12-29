# Active Remaining Work — PR #226

Last reconciled: 2026-12-29
PR: https://github.com/alamingazi533/alamingazi533.github.io/pull/226
Branch: `audit/final-remediation-batch-2026-12-27`
Verified candidate head at reconciliation: `0246f9a4f1ce4b3c1175e16c7790819c5cb420f9`

This file lists unfinished work only. Completed workflow evidence and older snapshots are preserved in [REMAINING-WORK-HISTORY-2026-12-29.md](./REMAINING-WORK-HISTORY-2026-12-29.md). Do not rerun completed checks unless relevant code changes or a workflow fails.

## Completed on the verified candidate head

- Edge Worker Candidate Unit Tests — PASS (run 52473072182).
- Workflow Security Policy — PASS (run 52473072195).
- DevTools-throttled LCP verification — PASS (run 52473072238).
- Site Safety Checks — PASS (run 52473072261).
- Lighthouse mobile/desktop audit and four-post comparison — PASS (run 52473072180); 16 HTML/JSON reports plus traces/comparison data uploaded as artifact `lighthouse-performance-reports` (artifact 18125252525).
- Lighthouse artifact is lab data, not CrUX field data. For posts 015e8dc1 and 53cca926, simulated mobile LCP is about 5.6 s, while observed Chrome trace LCP is 312 ms and 227 ms respectively. Their hero images are already discoverable, eagerly loaded and `fetchpriority=high`; post 015e8dc1 has an estimated 106 KiB image-delivery opportunity. Do not make blind image/content changes; validate a concrete optimized asset and its visual quality before adopting it.
- The current post comparison shows regressions in the lab comparison profile for 015e8dc1 and 53cca926. These are not yet confirmed as real-user regressions.
- Current PR remains OPEN / Draft / unmerged. No production deployment or production Apps Script, Sheets, Drive, credentials, triggers or external integrations were changed.

## Active blockers

### 1. Four security findings — WARN / OPEN

- **F-1183 — SSRF/DNS rebinding:** candidate Worker has local unit-test coverage only. Still needs an isolated deployed Worker test for public/private/mixed DNS, rebinding, IPv4/IPv6, redirect and timeout behavior; verify actual egress destination and review privacy/retention.
- **F-1195 — reader-question quota identity/origin bypass:** Worker candidate must be deployed and tested in isolation; prove direct Apps Script origin calls cannot bypass edge verification and clients cannot forge identity. A client-supplied ID/header is not sufficient.
- **F-1209 — CacheService durability/atomicity:** characterize early eviction and test a durable atomic alternative with quota, concurrency, cleanup and latency evidence. Do not migrate production state without separate approval.
- **F-1210 — ScriptLock contention:** measure real lock wait/hold times and concurrent mutation correctness in a disposable Apps Script project. Do not bypass Google's unverified-app warning or weaken locks mechanically.

### 2. Disposable Apps Script and admin integration tests

- Test candidate pagination, moderation fingerprints, backup/restore preview, Drive privacy outcomes, MailApp outbox/retry behavior, CAPTCHA replay/rate limits, CacheService eviction and ScriptLock concurrency using synthetic data in a separate project.
- Run browser/admin regression against a disposable backend. No production Sheets, Drive files, applicant uploads, live triggers or real email recipients.

### 3. Cloudflare test-environment prerequisites

- Billing-plan/read access is not currently verified (Billing API returned 403). Do not create a Worker or Durable Object namespace until the plan and required permissions are confirmed.
- The existing live Worker `alamin-ai-shortlink` must not be overwritten. Use a separate isolated test Worker and namespace only after prerequisites are verified.
- No production DNS, routes, secrets, Worker deployment or Apps Script properties may be changed during candidate tests.

### 4. Final safety review and release gate

- Reconcile each WARN against real deployed-test evidence; local mocks/static assertions are not runtime proof.
- Verify a separate Apps Script backup/integration and rollback plan.
- Keep PR #226 Draft and unmerged while any WARN, failed/incomplete test, or production-data risk remains.
- Merge/deploy only after all required tests pass and the separate safety review is clean. Preserve all live posts, applications, URLs, backups and external integrations.

## Not an approved change

- Do not disable AdSense/DoubleClick, Analytics, OneSignal, Tawk.to or other required integrations to chase the Lighthouse Best Practices cookie warning.
- Do not alter post images or generated content based only on simulated LCP. Any proposed image variant must pass visual comparison and repeatable mobile/desktop Lighthouse checks first.
