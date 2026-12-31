# Current-head reconciliation — 2026-12-29 (supersedes older status snapshots below)

- Exact candidate commit: `1485b11c38c4d53b083160f998a86525db1a8797` — [commit](https://github.com/alamingazi533/alamingazi533.github.io/commit/1485b11c38c4d53b083160f998a86525db1a8797).
- PR #226 remains OPEN, Draft, and unmerged. No production deployment or live Apps Script/Sheets/Drive mutation.
- Verified on this exact candidate commit:
  - Site Safety Checks run `52452403925`: SUCCESS (job `validate` completed).
  - Workflow Security Policy run `52452403909`: SUCCESS.
  - Edge Worker Candidate Unit Tests run `52452403950`: SUCCESS.
  - DevTools-throttled LCP verification run `52452403948`: SUCCESS.
  - Lighthouse performance audit run `52452403916`: IN PROGRESS at reconciliation; monitored-post LCP comparison was running, mobile/desktop audits and report upload had not yet completed. Do not mark Lighthouse complete until the run concludes.
  - CodeQL run `52452399661`: JavaScript/TypeScript, Python, and Actions jobs all SUCCESS.
- These completed checks are removed from the active work list; their run IDs and commit SHA remain here as evidence. Do not repeat them unless a later commit changes relevant code or a workflow fails.
- Active blockers remain unchanged: F-1183 SSRF/DNS rebinding, F-1195 public question quota identity/origin bypass, F-1209 CacheService durability/atomicity, F-1210 ScriptLock contention; disposable Apps Script/admin integration tests; final safety review. The Worker tests are local unit tests, not deployed Cloudflare or Apps Script integration proof.
- Last reconciled: 2026-12-29.

# Remaining Work — PR #226

## Current-head verification — 2026-12-29 (latest reconciliation)

- Exact PR head: `da31f983534f8ded35f4142a782397497b6eba76`.
- Confirmed on this exact head:
  - Edge Worker Candidate Unit Tests — SUCCESS (run `52449060725`; the immediately preceding duplicate run `52449055844` also passed).
  - Workflow Security Policy — SUCCESS (run `52449060750`).
  - DevTools-throttled LCP verification — SUCCESS (run `52449060783`).
  - Site Safety Checks — IN PROGRESS at last check (run `52449060753`).
  - Lighthouse performance audit — IN PROGRESS at last check (run `52449060784`).
  - Dynamic PR CodeQL analysis — actions and python jobs SUCCESS; javascript-typescript still IN PROGRESS (run `52449055103`).
- The Worker unit suite includes visitor quota isolation, the 15-request rolling-window boundary, expiry, and Durable Object cleanup alarm coverage. These are mocked/local candidate tests, not deployed Cloudflare integration evidence.
- Static checks and lab performance workflows do not validate the separately deployed Apps Script project, live Sheets/Drive/MailApp behavior, DNS rebinding at real egress, or production concurrency.
- PR #226 remains Draft/open/unmerged. F-1183, F-1195, F-1209 and F-1210 remain WARN/OPEN. Isolated Apps Script/admin integration tests and final safety review remain outstanding. No production deployment or live data mutation was performed.

Last reconciled: 2026-12-28
Branch: audit/final-remediation-batch-2026-12-27
PR: #226 (Draft; keep unmerged)
Audit baseline head: `82544820438ab93d49aba79be9d9c707ee25e553` (immediately before this documentation/regression batch)

This file lists unfinished work only. The baseline head's Workflow Security Policy, Site Safety Checks, and Lighthouse Performance Audit all completed successfully. This does not imply Apps Script runtime validation or production readiness. No production deployment, Apps Script deployment, or live data mutation was performed.

## Latest completed evidence at audit baseline

- Exact baseline head `82544820438ab93d49aba79be9d9c707ee25e553`:
  - Workflow Security Policy run 52194914351: SUCCESS.
  - Site Safety Checks run 52194914270: SUCCESS.
  - Lighthouse Performance Audit run 52194914314: SUCCESS.
- Site Safety artifact `site-link-reader-audit` (18010620538; expires 2027-01-11):
  - 439 sitemap URLs and 448 HTML files scanned.
  - Mobile layout: 439 checked, horizontal overflow 0, missing H1 0.
  - Reader audit: 414 generated post/article pages, 341 TOC pages, 2,965 TOC anchors checked, 414 sharebar pages, 833 images with alt, 0 without alt; no reader-audit failures.
  - Link audit: 855 internal links checked, 0 broken/unreachable; 1,534 images checked, 0 broken/unreachable.
  - 427 external links checked: 0 confirmed broken/unreachable, 1 rate-limited response (429, not confirmed broken), 423 redirected; 0 redirect loops and 0 HTTPS downgrades.
  - Privacy runtime audit used a local Chromium/Playwright preview. Apps Script calls were blocked before dispatch to avoid production writes; it is not Apps Script/Sheets/Drive integration validation.
- Lighthouse artifact `lighthouse-performance-reports` (18009882903; expires 2027-01-27): 16 mobile/desktop reports.
  - Home: Performance, Accessibility, Best Practices and SEO all 100 on mobile and desktop.
  - Category pages: Performance 97–100, Accessibility 98 and SEO 100; mobile Best Practices 96–100.
  - Four monitored posts: mobile Performance 80, 100, 100 and 79; desktop Performance 97–100. Accessibility 98 and SEO 100 across these posts.
  - CLS was 0 in all 16 reports.
  - The two lower-scoring mobile posts have simulated LCP 5,432 ms and 5,602 ms, while separate observed Chrome trace LCP is 266 ms and 218 ms. Lighthouse scoring uses simulated LCP; observed trace LCP is a separate metric. These are lab measurements, not CrUX field data.
  - Local main-vs-PR comparison: mobile Performance 72→99 and TBT 1,812→23.5 ms; desktop Performance 100→100. Category comparison scores remained 100, with run-to-run TBT variation.
  - Do not make blind content/image changes based only on simulated LCP; inspect the specific LCP element and repeatable field data first.
- The previous verified baseline `8a38a88bcdeb6f467f09f103751b309d96b4caae` evidence follows for historical comparison; it is not the audit baseline above.

- Previous verified baseline `8a38a88bcdeb6f467f09f103751b309d96b4caae` evidence follows for historical comparison; it is not the current PR head.

- Historical Site Safety artifact:
  - Artifact `site-link-reader-audit` (17992916225; expires 2027-01-10): 439 sitemap URLs and 448 HTML files scanned. Mobile layout: 439 checked, horizontal overflow 0, missing H1 0. Reader audit: 414 generated posts/article pages, 341 TOC pages, 2,965 TOC anchors checked, 414 sharebar pages, 833 images with alt, 0 without alt; failures list empty.
  - Link audit: 855 internal links checked, broken/unreachable 0, rate-limited 0, redirected 0. 1,534 images checked, broken/unreachable 0, rate-limited 0, redirected 0. 427 external links checked: broken/unreachable 0, one rate-limited response (429; not confirmed broken), 421 redirects, redirect loops 0, HTTPS downgrades 0.
  - Privacy runtime audit was a local Chromium/Playwright preview. Apps Script calls were blocked before dispatch to avoid production writes. This is not a complete privacy assurance or Apps Script integration test.
- Previous-baseline Lighthouse artifact `lighthouse-performance-reports` (17992928515; expires 2027-01-26): 16 standalone mobile/desktop reports. Home: mobile Performance 98, Accessibility 100, SEO 100; desktop Performance 100, Accessibility 100, SEO 100. Three category pages: mobile and desktop Performance 100, Accessibility 98, SEO 100. Four monitored posts: desktop Performance 97–100; mobile Performance 80 for posts 015e8dc1 and 53cca926, and 100 for 09196ce8 and 26161bc3. All four posts' standalone reports show Accessibility 98 and SEO 100. CLS was 0 on all category and post reports; home mobile CLS was 0.008.
  - Important metric distinction: the two lower-scoring mobile post reports show simulated LCP 5,421 ms and 5,040 ms, while separate Chrome trace observed LCP is 349 ms and 271 ms. The report explicitly separates simulated scoring LCP from observed trace LCP; do not treat the observed metric as the Lighthouse scoring input.
  - A separate main-vs-PR post comparison in the same artifact reports PR LCP 807–838 ms and Performance score 100 for all four posts, with changes of +2 to +29 ms versus main. These comparison figures use a different comparison profile from the standalone reports above; retain both datasets distinctly and do not merge them into a single claim.
  - Homepage main-vs-PR comparison: mobile Performance 95→99, TBT 217.2→23.0 ms, LCP 1652.0→1651.6 ms, CLS 0; desktop Performance 100→100, TBT 0, LCP 362.4→611.3 ms, CLS 0. Category comparison: all six main/PR device-page runs Performance 100; post comparison scores 100 throughout. Lab data only, not CrUX field-user data.
- The latest summary script now emits separate `lcp_simulated_ms` and `lcp_observed_ms` fields, plus an interpretation string. Its artificial-data unit check passed; the current-head Lighthouse workflow also completed SUCCESS and uploaded the report artifact.
- Earlier targeted LCP investigation found the monitored hero images already preloaded, fetchpriority=high, eager-loaded, responsive, dimensioned, and preconnected. No safe deterministic code-only fix was identified; no blind content/image edits were made.
- Prior-head evidence and artifacts remain in GitHub Actions history; do not present them as current-head evidence.

## Additional completed architecture review — 2026-12-28

- Added `security-fixes/SECURITY-ARCHITECTURE-PROPOSAL-F1183-F1195-F1209.md`.
- The proposal deliberately leaves F-1183, F-1195, and F-1209 open: no proxy/provider, identity system, or durable store is selected without independent review and disposable test evidence.
- It documents connection-time SSRF enforcement, trusted visitor identity, and durable/atomic CAPTCHA and quota state requirements.
- No production behavior, Apps Script deployment, credentials, triggers, Sheets, Drive, or external integrations were changed.
- On candidate head `209798fc5051ee15efb4321431de6a65728e8f5a`, Workflow Security Policy, Site Safety Checks, and Lighthouse Performance Audit all completed SUCCESS. This is CI evidence only, not Apps Script runtime validation.

## Remaining tasks

1. Complete isolated Apps Script runtime tests.
   - CAPTCHA isolated reset and sequential rolling-window harness: PASS (user-reported logs recorded in audit/runtime-evidence/CAPTCHA-LIMITER-SEQUENTIAL-RUNTIME-2026-12-27.md).
   - One 40-attempt concurrent-batch smoke run was observed, but true overlapping multi-execution contention was NOT tested.
   - Disposable 12-trigger ScriptLock contention harness is prepared at security-fixes/ISOLATED-SCRIPTLOCK-CONTENTION-HARNESS.gs. User chose to defer this test because Google displayed an unverified-app/authorization warning. Do not ask the user to grant authorization or run it unless they later explicitly choose to resume.
   - Still required: CacheService early-eviction characterization, CAPTCHA issue/verify integration, pagination, moderation, backup/restore, Drive privacy, and MailApp outbox tests.
   - Use only a disposable Apps Script project and synthetic spreadsheet/files. No production project, applicant data, live triggers, or real recipients.

2. Resolve the four open security WARNs or obtain an explicit, safe risk decision.
   - F-1183: Apps Script fetch cannot guarantee connection-time DNS/IP enforcement. A trusted IP-enforcing proxy is the complete mitigation; disabling arbitrary URL fetching is the safe fallback. No proxy is configured; WARN remains.
   - F-1195: current endpoint has a project-wide, non-atomic CacheService hourly counter; browser localStorage limit is bypassable and not security enforcement. No trustworthy visitor identity exists in this request path. Trusted edge/proxy or authenticated identity system is required for true per-reader quota; WARN remains.
   - F-1209: ScriptCache counters and CAPTCHA one-time-use markers may silently reset on early eviction. Durable atomic storage and isolated quota/load/eviction tests are required; WARN remains.
   - F-1210: safe secondary work was moved outside ScriptLock; atomic writes remain serialized. The user-deferred isolated Apps Script concurrency test is outstanding; WARN remains.

3. Disposable Apps Script/admin integration regression.
   - Still required: pagination, stale-response handling, moderation fingerprint behavior, backup preview/restore safeguards, receipt privacy, Drive permissions, and error/retry states using synthetic records in a separate test project/deployment.
   - No production spreadsheet, Drive folder, applicant uploads, live trigger, or real email recipient may be used.

4. Final evidence reconciliation and production-readiness review.
   - Re-run all required workflows after any subsequent commit.
   - Reconcile each finding against actual test evidence; source assertions and harness preparation are not runtime evidence.
   - Keep PR #226 Draft until runtime tests, security WARN decisions, and the separate backup/integration plan are complete.
   - Any production merge/deployment requires a separate final safety review; preserve live applications, posts, and backups.


5. Candidate source-level API contract review — completed; deployed runtime compatibility remains unverified.
   - Correction to the earlier note: the PR **does include** the full candidate Apps Script source at `security-fixes/Candidate-V6-CAPTCHA-rate-limit.gs`. Its handlers for all five actions were located and compared against the changed `admin.html` requests. This source is a candidate copy; it is not proof that the separately deployed Apps Script project has been updated.
   - `getStatusMessages`: candidate requires admin password, validates offset/limit, caps pages at 200, and returns `messages`, `total`, `nextOffset`, and `hasMore`. UI requests 200-row pages, merges into a temporary map, and only publishes after all pages complete; stale refreshes are ignored.
   - `listScheduledPosts`: candidate requires admin password, caps limit at 100, and returns `posts`, `total`, `nextOffset`, and `hasMore`. UI requests 50-row pages and ignores stale responses. Scheduled publish/delete now resolve a unique stored post ID under ScriptLock rather than trusting the listed row index; fallback row IDs and duplicate IDs fail closed. The scheduled list directs edits to the regular post list until its editor can use stable IDs.
   - `listQuestions` / `questionAction`: candidate returns the six fields used by the UI fingerprint. Mutations re-read under ScriptLock and proceed only when exactly one matching row exists; ambiguous duplicates fail closed.
   - `listBlocked` / `removeBlocked`: candidate normalizes the allowlisted `phone`, `email`, and `txn` values, locks mutation, and removes only one unique match. The UI's leading-apostrophe normalization was corrected in this batch so the displayed value and submitted identity are consistent.
   - `listRevisions`: candidate requires admin password, bounds the post ID, scans at most 3,000 rows in 500-row batches, and returns a `partial` indicator. UI sends the request through the POST `__get` compatibility wrapper and displays the partial-scan notice.
   - The candidate POST wrapper dispatches `{__get:true, params:{...}}` to the same password-checked `doGet_internal` handlers; it also rejects credential-bearing query strings.
   - These are source-to-source checks only. They do **not** verify that the currently deployed Apps Script version contains this candidate, nor do they prove live Sheet behavior, authorization, concurrency, or data correctness.

6. Disposable runtime compatibility tests and final verification.
   - In a separate Apps Script project with synthetic Sheets, verify all five endpoints: empty/single/multi-page responses; invalid offsets/limits; duplicate StatusNotes IDs; 201+ scheduled posts; duplicate and stale question fingerprints; duplicate blocklist entries; missing/partial revision history; expired/invalid admin authentication; and failed middle-page/stale-response behavior.
   - Confirm no action can affect the wrong row after concurrent sheet edits. Scheduled publish/delete now send stable IDs and resolve them under lock; test row shifts, missing IDs, and duplicate IDs. Scheduled-list editing is deliberately redirected to the regular post list pending a stable-ID editor path.
   - Do not connect production spreadsheets, Drive folders, triggers, secrets, applicant uploads, or real email recipients. Do not ask the user to authorize an unverified production app for these tests.
   - Run the full GitHub workflows on the final candidate SHA and reconcile any failures before marking the static batch complete.


## 2026-12-28 — Current-head CI reconciliation

- Exact PR #226 head checked: `d8e11c1b5ae535ad75c059ecf0ab13c8fd379855`.
- Attached workflows on that exact head:
  - Workflow security policy run 52200017731: SUCCESS.
  - Site safety checks run 52200017776: SUCCESS.
  - Lighthouse performance audit run 52200017696: SUCCESS.
- These are GitHub static/site/performance workflow results. They do not execute the separately deployed Apps Script project or prove live Sheets, Drive, MailApp, trigger, authorization, or concurrency behavior.
- PR #226 remains open, Draft, and unmerged. No production Apps Script deployment, live Sheet/Drive mutation, trigger, outbound email, default-branch change, or production deployment was performed.
- The four security WARNs F-1183, F-1195, F-1209, and F-1210 remain open. The disposable Apps Script/admin runtime suite remains outstanding. The user previously deferred the authorization-gated ScriptLock harness; do not ask them to run it unless they explicitly resume it.
- Remaining work continues to be: (1) isolated Apps Script tests using synthetic data only, (2) safe resolution or explicit risk decision for the four WARNs, (3) disposable admin/Sheets/Drive/browser integration regression, and (4) final evidence reconciliation and safety review.
- Note: the PR description contains older/stale head and workflow references in its historical sections. Use the exact head and run IDs above as the latest verified CI evidence; do not treat earlier queued/failed entries as the current status.
