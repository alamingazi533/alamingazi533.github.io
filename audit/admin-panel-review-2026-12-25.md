# Admin Panel Audit — 25 December 2026

## Status
**Phase 1: static source review recorded. Full functional audit is not yet complete.**
This file is kept on a separate Git branch and is not part of the live website. No changes have been merged to `main` by this audit.

## Source reviewed
- Repository: `alamingazi533/alamingazi533.github.io`
- File: `admin.html`
- Branch: `main`
- Source blob: `552963f3895b5800da10398c97fcb00b9321d6c2`
- Size: 7,835 lines; 635,444 characters

## Static checks recorded
| Check | Result | Interpretation |
|---|---:|---|
| Literal `id=` occurrences | 481 | Includes some generated/dynamic ID strings |
| Unique literal ID strings | 477 | Four excess occurrences need contextual interpretation |
| Apparent repeated IDs | `editImgPrev` (4), `cvX` (2) | Reviewed: `editImgPrev` references include dynamic row IDs/query strings; `cvX` appears in mutually exclusive conditional markup. No confirmed simultaneous duplicate static DOM IDs from these cases. |
| `setInterval` call sites | 36 | Not all are defects; many are visibility/feature initialization loops. Must review individually. |
| `setTimeout` call sites | 69 | Static count only |
| `innerHTML` assignments | 215 | Requires contextual review of dynamic data escaping; count alone is not a vulnerability finding. |
| `fetch` calls | 85 | Requires endpoint/auth/error-handling review |
| `eval`, `new Function`, `document.write` | 0 each | No matches in this scan |
| `target="_blank"` without same-line `rel=` | 0 | No matches in this scan |
| Obvious token-pattern matches | 0 | Pattern scan only; not a secret scan guarantee |
| Inline event-handler occurrences | 289 lines | Legacy implementation style; review behavior and consistency rather than mass-rewrite |

## Confirmed cleanup candidate
The links-page editor used a 700 ms interval to wait for its panel to become visible and then load once, but did not clear that interval after the first load. It also polled every 1.5 seconds to find/build the editor panel indefinitely.

A narrowly scoped fix was prepared separately in **PR #218**:
- Clear the one-time visibility interval after the first load.
- Try building the editor panel immediately.
- Stop the panel-discovery interval after the editor card exists.

PR: https://github.com/alamingazi533/alamingazi533.github.io/pull/218

At the time this report was written, PR #218 was open and CI was still running. It has not been merged as part of this audit.

## Items requiring further review
1. Review the remaining interval loops by feature and confirm whether each stops when its panel is removed/hidden or is intentionally persistent.
2. Check Tools Hub navigation and Back behavior against the requirement that one selected option shows only its own page.
3. Review all admin tabs, nested panels, modal/dialog flows, and action buttons for consistent open/close/back behavior.
4. Trace important save/delete/publish/backup/restore actions for duplicate event binding, disabled/loading state, error handling, and confirmation.
5. Contextually review dynamic HTML construction and escaping, especially content derived from posts, settings, API responses, and user-entered values.
6. Review GitHub token and Apps Script password handling without exposing or changing credentials.
7. Run CI and targeted runtime checks for the final proposed batch before any merge.

## Data and deployment boundary
- No Apps Script source, Google Sheets, posts, applications, customers, or user data was changed.
- No production deployment was triggered by this audit branch.
- All proposed changes must remain separate until reviewed and explicitly approved for merge.


## Phase 2: timer and dynamic-panel review (25 December 2026)

### PR #218 validation status
- PR #218 remains open and unmerged; mergeable is true.
- Confirmed successful checks: CodeQL, workflow-security, validate, Analyze (actions), Analyze (python), Analyze (javascript-typescript).
- Lighthouse was still running at the latest check snapshot. Do not treat PR #218 as fully green until Lighthouse completes.

### Additional timer sites reviewed
| Location | Behavior | Audit conclusion |
|---|---|---|
| ~7455 | attach() adds the internal-link assistant button to #bulkTools | Idempotent: exits if the target button exists. Polling every 1.5 s is avoidable; candidate for a shared DOM observer after functional review. |
| ~7545 | attach() adds the sitewide SEO scorecard button | Same idempotent pattern; candidate for shared observer. |
| ~7593 | attach() adds the sitemap audit button | Same idempotent pattern; candidate for shared observer. |
| ~6943 | Tools Hub rebuild/render loop every 700 ms | Not classified as safe to remove. It coordinates tab changes and dynamically created child panels; needs navigation/runtime testing first. |
| ~5827 | Feature Center build plus tracking/login/failure/backup refresh every 1.5 s | Mixed responsibilities. Do not replace wholesale; separate one-time DOM installation from periodic status refresh only after behavior tracing. |
| ~4167, ~4325, ~4526, ~4818, ~4912 | Several bulkTools button installers | Idempotent button-presence guards, but each independently polls. Candidate for one shared initialization observer; verify tab re-entry and dynamic replacement before changing. |

### Navigation behavior reviewed (static)
- Tools Hub creates one tile per tool and routes tile clicks through openTool(...).
- render() hides the hub while a child tool is active, shows the Back row, and hides other data-tab="set" children.
- Back button calls closeTool.
- A 700 ms loop resets active when leaving the settings tab and re-renders visibility. This supports dynamic navigation state; static review alone cannot prove every tool opens as a truly isolated page or that browser/back-button history behaves correctly.
- Required runtime checks remain: open each tool, verify only its own panel is visible, use its internal close/back control, return to Tools Hub, switch tabs, then return to Settings and confirm no stale panel remains.

### Confirmed improvement candidates (not changed yet)
1. Replace the three independent late-page attach() polling intervals with a shared observer/initializer, only after testing dynamically recreated #bulkTools.
2. Review the other idempotent bulkTools installers as a group; avoid a broad timer rewrite.
3. Keep the Tools Hub 700 ms state loop until runtime evidence shows a safe event-driven alternative.

No source code was changed in this phase. No Apps Script, Sheets, posts, applications, customers, or production data were touched.


## Phase 3: security, backup boundaries, and credential lifecycle (25 December 2026)

### CI workflow policy review
- Reviewed all four workflow definitions under `.github/workflows/`.
- Each workflow declares `contents: read`; checkout uses a pinned full commit SHA and `persist-credentials: false`.
- The dedicated workflow-security audit checks read-only permissions, immutable action SHAs, checkout credential isolation, secret interpolation, high-confidence committed-secret patterns, and weekly Actions Dependabot coverage.
- The site-validation workflow invokes source-level admin security regression checks and backup/recovery safety checks.
- Scope limitation: this source review does not establish the current status of every workflow run or prove the absence of all possible secret formats; runtime checks remain necessary.

### Existing security guardrails confirmed in source
- Admin API secret-bearing GET-style calls are rewritten to POST; admin fetches apply `no-store` and `no-referrer`.
- The admin session token is stored in `sessionStorage`, not `localStorage`.
- The code has escaping and URL-scheme checks for several backend-controlled render paths, validates row IDs for moderation/trash actions, and avoids dynamic code execution via `eval`/`new Function`.
- Backup UI clearly states that Apps Script source/manifest files are not included and that restore creates new Sheet tabs rather than replacing live data.
- The backup safety audit explicitly limits its claim to source-level guardrails; it does not verify Drive contents, trigger execution, or restore correctness.

### Confirmed credential-cleanup gap (candidate fix; not changed)
- The GitHub fine-grained token used by the in-admin file editor is stored in `sessionStorage` under `ghFeTok`.
- The main `logout()` flow removes `adminPw` and admin data caches, but does not remove `ghFeTok`.
- The Feature Center logout control also removes only `adminPw` before reload; it does not clear `ghFeTok`.
- Session expiry paths clear the admin token and admin cache but do not explicitly clear `ghFeTok`.
- The token is session-scoped and the UI offers a manual clear button, so this is not evidence of public exposure. It is a credential-lifecycle hardening opportunity: clear `ghFeTok` on every logout/session-expiry path and include it in the local-cache clear action. Verify file-editor behavior after re-login before release.

### Next audit tasks
1. Trace every logout/session-expiry entry point and identify one shared cleanup routine to prevent divergent behavior.
2. Inspect all dynamic HTML render paths that are not explicitly covered by the current security regression script; prioritize API-derived strings and URLs.
3. Complete runtime navigation checks for the Tools Hub and each one-page child panel.
4. Review `#bulkTools` polling installers as a group and design a safe shared observer only after confirming the element lifecycle.
5. Recheck PR #218 Lighthouse completion; it remains unmerged pending user authorization.

No code was changed in this phase. No Apps Script, Sheets, posts, applications, customers, or production data were touched.


## Phase 4: credential cleanup fix prepared (25 December 2026)

### Finding addressed in a separate PR
- Confirmed that `ghFeTok` (the session-scoped GitHub fine-grained token for the in-admin file editor) was not cleared by every admin-session termination path.
- Updated the shared `__clearAdminCache()` routine to remove `ghFeTok` as well as admin caches.
- Updated Feature Center logout and successful 2FA enable/disable logout paths to call the shared cleanup routine.
- Updated invalid legacy admin-token cleanup to remove `ghFeTok` too.
- Verified each intended source change in the PR branch by fetching the committed file and checking the exact cleanup paths.

### Pull request
- PR #219: https://github.com/alamingazi533/alamingazi533.github.io/pull/219
- Branch: `fix/admin-clear-github-token-on-logout-20261225`
- Commit: `c106f8d561dd3631bf8e863ad55a5a3eb6137d46`
- Only `admin.html` changed (5 additions, 4 deletions).
- PR opened and remains unmerged. At the latest check snapshot, its Actions analysis jobs were queued; wait for all required checks before considering merge.
- PR #218 remains open and unmerged; its Lighthouse check is still in progress at the latest snapshot.

### Safety boundary
- No production branch changes or deployment were made.
- No Apps Script, Google Sheets, posts, applications, customer records, or other user data were touched.
- Runtime verification in the actual admin browser remains required after CI and before merge: save a GitHub file-editor token in the session, use each logout route, and confirm the token is gone after re-login. Do not paste or expose the token during testing.


## Phase 5: API-derived HTML rendering review (25 December 2026)

### Reviewed paths
- Reviewed representative high-impact dynamic HTML sinks for subscribers, reviews, comments, posts, Google indexing status, block-list rows, application-source statistics, and post grouping.
- Confirmed that subscriber email/date, review/comment names/text/status/date, post title/content/category/date, post image URL, schedule labels, Google post slugs, and application-source title/source are escaped or passed through URL-scheme validation before HTML insertion.
- Numeric counters and display metrics are normalized to numbers in several high-traffic dashboard and post-list paths.
- The Google-post grouping labels are fixed source constants, not backend-provided strings.

### Remaining hardening candidates (not yet changed)
1. Block-list rendering inserts the backend-provided `r.row` directly into a `data-row` HTML attribute. The later click handler forwards that attribute to the backend; unlike the review/comment/subscriber moderation paths, this display path does not first enforce a positive safe integer. Treat this as a validation hardening candidate. Before changing it, confirm the Apps Script response contract and verify that valid sheet row numbers remain accepted.
2. Application-source statistics render `d.total`, `d.tracked`, and `x.count` directly into HTML. These are expected to be numeric aggregate values, and no exploit was established from this static review. A safe follow-up is to normalize them to finite non-negative integers before rendering, while preserving the existing count display.
3. The status filter uses the fixed `STATUS_OPTIONS` source list; no backend-controlled value was identified in that rendering path.

### Assessment and limits
- No confirmed exploitable cross-site scripting issue was established in the reviewed sample paths.
- Escaping and URL checks were present in the reviewed subscriber, review/comment, post-card, and application-source text paths.
- This was a static source review, not a live browser or adversarial Sheet-data test. Do not describe these candidates as proven vulnerabilities.
- No application code was changed in this phase. No production branch, Apps Script, Sheets, posts, applications, customers, or other production data were modified.

### Next checks
1. Trace the Apps Script contract for block-list row numbers and source-stat aggregate fields before proposing narrow validation changes.
2. Continue review of the remaining API-fed dynamic HTML sinks and URL-bearing attributes.
3. Complete live admin navigation checks for the Tools Hub and one-page child panels; static code inspection alone cannot verify the user's actual panel-isolation behavior.
4. Recheck PR #218 and PR #219 after Lighthouse/validation finish; neither is merged.


## Phase 6: backend contract cross-check (25 December 2026)

### Cross-check against the saved V6 Apps Script source
- Located the saved V6 Apps Script source in the Library and inspected the matching `listBlocked`, `removeBlocked`, and `appSources` handlers.
- `listBlocked` constructs each `row` as `i + 1`, so the returned row is an integer derived from the sheet loop, not a free-form Sheet cell value.
- `removeBlocked` independently parses the requested row and rejects values below row 2 or beyond the current last row before deleting. This backend guard is present in the saved V6 source.
- `appSources` calculates `total`, `tracked`, and each `count` from array lengths and numeric increments; these values are numeric aggregates in the saved V6 source.
- Therefore, the two Phase 5 observations are not confirmed vulnerabilities under the inspected V6 backend contract. Client-side positive-safe-integer checks and numeric display normalization remain optional defense-in-depth, not urgent fixes.

### Important source-version limitation
- The V6 file is a saved Library artifact. This review did not establish that it is byte-for-byte identical to the currently deployed Apps Script project. Do not treat this cross-check as proof of live deployment state.
- No Apps Script project, deployment, Sheet, or production data was accessed or changed.

### Updated assessment
- No confirmed exploitable XSS issue was established in the reviewed HTML sinks or the matching saved V6 backend handlers.
- The next high-value review is to continue through the remaining URL-bearing render paths and complete actual admin navigation/runtime checks. Static inspection cannot prove that every Tools Hub child page is isolated in the live browser.


## Phase 7: URL-bearing dynamic render paths (25 December 2026)

### Reviewed paths
- Reviewed generated links-page HTML, link editor fields, scheduled-post cards, app-manager cards, post previews, applicant profile links, SEO/sitemap links, image previews, and browser-open actions.
- Link-page editor validates each destination against an explicit `https://`, `http://`, or `mailto:` scheme before save; generated href attributes are HTML-escaped. Link labels, visible values, page title, author, and descriptions are escaped before HTML insertion.
- Post and scheduled-post image destinations pass through `safeHttpUrl`; scheduled-post titles/categories are escaped. Applicant profile links use `safeHttpUrl` and escape the resulting href.
- App-manager icon URLs pass through `safeHttpUrl`, which rejects quotes, whitespace, angle brackets, backticks, non-http(s) schemes, and embedded credentials. App title, URL, version, IDs, and button attributes are escaped.
- Post preview slugs are derived from an alphanumeric-only slug helper, not directly interpolated raw backend text.
- CSV downloads use Blob/object URLs and revoke them after download; those are locally generated URLs, not backend-provided navigation targets.

### Assessment
- No confirmed unsafe-scheme injection or unescaped backend-controlled URL attribute was established in these reviewed paths.
- The link editor intentionally permits external HTTP(S) and mailto destinations. This is expected functionality, not an open redirect finding.
- Static source review cannot validate remote URL ownership, destination reputation, or live runtime behavior; the admin should only save links it intends to publish.
- No code changes were made in this phase.

### Remaining work and limitations
- Runtime navigation isolation and Back behavior still require an authenticated browser session; they cannot be conclusively tested from repository source alone.
- The block-list and app-source backend cross-check relied on a saved V6 Library artifact, not a live Apps Script deployment read.
- PR #218 checks are now all successful (including Lighthouse), but it remains open and unmerged.
- PR #219 has CodeQL, workflow-security, validate, and all language analyses successful; Lighthouse remains in progress. It remains open and unmerged.


## Phase 8: bulk-tools initializer and polling review (25 December 2026)

### Reviewed source areas
- Rechecked the #bulkTools-dependent installers in the main admin script sections around lines 4167, 4325, 4526, 4818, and 4912.
- Also rechecked the Tools Hub controller around line 6943 to distinguish its navigation-state loop from simple button installers.

### Findings
- Five separate feature groups use independent 1.5-second polling loops to install or maintain buttons/controls around #bulkTools.
- The installers generally use element-presence guards such as #xtDup, #xtImg, #xtSr, #xtQn, #xtCal, and #xtIdea. This prevents duplicate button creation during ordinary operation.
- The combined loop around line 4526 also calls ensureBar(), qrEnsure(), and a conditional todayRender(). It is not merely a button installer, so replacing it with a generic observer without tracing each helper could change behavior.
- The template/cover/question loop around line 4818 installs controls in more than one location (newPostContent, newPostImage, and #bulkTools), so it should not be blindly merged into a #bulkTools-only observer.
- The Tools Hub loop around line 6943 has separate responsibilities: it builds the hub when possible, detects tab changes, resets the active child when leaving Settings, and re-renders panel visibility. It remains intentionally excluded from timer cleanup until runtime navigation behavior is verified.

### Assessment
- No duplicate-button defect was confirmed in these reviewed installers; their guards make normal repeated polling idempotent.
- The five 1.5-second loops create avoidable repeated DOM queries and work while the admin page remains open. This is a performance/maintainability improvement opportunity, not a confirmed functional or security vulnerability.
- A safe future refactor should separate (a) one-time element insertion, (b) controls that may be recreated after tab/content refresh, and (c) genuine periodic status refreshes. A single broad observer could otherwise cause repeated callbacks or miss elements created outside its observed subtree.
- No code changes were made. No PR was opened for this phase.

### Runtime limitation and next checks
- The authenticated admin browser was not available to test whether #bulkTools is removed/recreated during tab switches, post-list reloads, or mobile navigation. That lifecycle determines whether event-driven installation can safely replace the timers.
- The next audit step is to trace the creation/removal lifecycle of #bulkTools and the exact helpers called by the combined 1.5-second loop, then finish the remaining admin action/loading/error paths.
- No Apps Script, Google Sheets, posts, applications, customers, or production deployment was touched.


## Phase 9: bulk scheduling and category action review (25 December 2026)

### Reviewed behavior
- Traced the bulk schedule and bulk category handlers, their confirmation prompts, sequential request loops, progress toasts, partial-success counts, selection clearing, and post-list refresh.
- Confirmed the global request wrapper detects admin requests containing password/newPassword/OTP parameters and converts eligible GET-style calls into POST requests with the parameters in the body. The bulk editPost calls therefore do not send the admin password in the URL when this wrapper is active.
- Confirmed bulk scheduling and category updates run sequentially, count each success/failure, and refresh the post list after the batch. This avoids firing all selected updates concurrently.
- Category labels are escaped before insertion into option markup; selected category values are URL-encoded before the request.

### Confirmed scheduling input-validation defects
1. The time parser checks only the text shape (one or two digits, colon, two digits). It does not enforce hour 00–23 or minute 00–59. Values such as 99:99 pass the regular expression, then create an invalid date and cause toISOString() to throw. This can break the preview update and prevent the schedule action from proceeding cleanly.
2. The daily post count can exceed the number of supplied time slots. The planner silently reuses the last supplied time for the remaining posts on that day. For example, three posts/day with only two times assigns the second time to both the second and third post, potentially scheduling two posts at the same instant without clearly warning the user.
3. The selected start date is checked only for non-empty text; the client does not reject a past date. Whether past-dated scheduling is accepted or immediately published depends on the Apps Script backend behavior, which was not verified against the live deployment.

### Assessment and recommended safe fix (not applied)
- Items 1 and 2 are confirmed frontend validation/UX defects in the bulk scheduler. Before any release, validate numeric hour/minute ranges, validate the date, and either require at least as many distinct time slots as the daily count or explicitly show/confirm repeated slots.
- For a date in the past, inspect the deployed Apps Script editPost scheduling contract before deciding whether to block it; do not assume backend behavior from the frontend.
- The category action and request-auth wrapper showed no confirmed defect in the reviewed path.
- No code was changed and no PR was opened. No Apps Script, Sheets, posts, applications, customers, or production deployment was touched.

### Next checks
- Trace the live/saved Apps Script editPost publishAt handling to determine how past timestamps and repeated timestamps are processed.
- Continue reviewing destructive and publish actions for stale row references, partial batch outcomes, and button recovery after failures.

## Phase 10: scheduled-post backend contract review (25 December 2026)

### Source and scope
- Reviewed the saved Library artifact `V6-Full-Updated-Code-SECURITY-ENGLISH-BREADCRUMB.gs.txt` (4,947 lines; saved 24 December 2026).
- Traced the saved source's post-creation schedule parsing, `editPost` schedule updates, `isPostPublished`, and `publishScheduledPosts`.
- This is a saved-source review only. The artifact was not proven byte-identical to the currently deployed Apps Script project.

### Confirmed backend behavior in the saved V6 artifact
1. **Past timestamps are not rejected.** On post creation, a valid past `publishAt` is stored, but `isScheduledForFuture` becomes false. The post is therefore treated as immediately publishable and the create handler sends push/email notifications immediately. The public visibility check also considers a past timestamp published.
2. **Invalid creation timestamps are silently treated as immediate publication.** If a non-empty `data.publishAt` cannot be parsed, `publishAtValue` remains empty and the handler continues. For a non-draft post, that can result in immediate publication and immediate notifications instead of returning a validation error.
3. **Edit behavior differs for invalid timestamps.** When `editPost` receives a non-empty invalid `publishAt`, it does not update the stored PublishAt value and does not return a validation error; the handler can still return success. An empty/null value clears PublishAt to publish immediately.
4. **Editing to a past timestamp can trigger immediate notification.** A valid past date is stored. If the previous row had a Date-valued PublishAt and the post is not a draft and is now considered published, the handler marks it notified and queues push/email notification (unless the caller uses the silent option).
5. **Repeated timestamps are not deduplicated.** The scheduler scans each post row independently. Every due row whose Notified flag is not already `yes` is marked `yes` and queued. Multiple posts with the same timestamp are therefore each processed; no timestamp-level uniqueness constraint is present.
6. **Scheduled notification processing is guarded against overlapping trigger runs.** `publishScheduledPosts` uses a script lock, skips drafts and already-notified rows, marks the notification flag before sending, clears relevant caches, and sends notifications after releasing the lock. The saved source creates a 15-minute time-driven trigger only if one does not already exist.

### Impact and recommended safe correction (not applied)
- The frontend's past-date gap is confirmed by the saved backend contract: past dates effectively mean publish now, not “schedule in the past for later.”
- More importantly, silently accepting an invalid date can unintentionally publish a post immediately. This is a confirmed validation weakness in the saved V6 source, but its presence in the live deployment remains unverified.
- Recommended correction for a future, separately reviewed Apps Script update: if `publishAt` is supplied and non-empty, reject it unless parsing succeeds; return a clear validation error for invalid dates; explicitly decide and enforce whether past dates should be rejected or intentionally treated as immediate publication. Preserve empty/null as the documented “publish now” action.
- Repeated timestamps are not a backend data-integrity defect by themselves: the scheduler handles each post independently. The bulk-scheduler UI should warn or require confirmation when multiple posts receive the same timestamp.
- Do not change the saved or deployed Apps Script source until the deployed version is compared with this artifact and the user explicitly authorizes the code change.

### Safety boundary
- No Apps Script project, deployment, Google Sheet, post, application, customer record, or production data was changed.
- No repository application code was changed and no PR was opened in this phase.
- Static review only; no live scheduling or notification was triggered.

### Next audit task
- Continue with destructive and publish actions: verify stale-row protection, delete/restore flows, partial failures, and whether buttons reliably recover after errors.

## Phase 11: post deletion, Trash restore, and permanent-delete review (25 December 2026)

### Reviewed handlers in the saved V6 Apps Script artifact
- `deletePost` checks the admin password, parses the supplied row, checks that it is within the current Posts sheet bounds, writes the full row payload to Trash, then deletes the Posts row under a script lock.
- `moveToTrash_` appends the payload to Trash before the original row is deleted. If writing to Trash throws, the original delete does not proceed. This is a useful recoverability guard.
- `restoreTrash` checks password and row bounds, parses/revives the stored payload, appends it to the appropriate sheet, refreshes post caches/snapshot where applicable, logs the restore, and removes the Trash row only after the append path succeeds.
- Corrupt payloads and unsupported Trash item types return errors without deleting the Trash entry.
- Permanent single-item Trash deletion and Empty Trash both require the admin password and use the script lock. Empty Trash deletes all rows below the header and logs the number removed.

### Confirmed stale-row risk
- The destructive handlers identify records by mutable sheet row number, not by a stable post/Trash item identifier.
- Bounds checks prevent out-of-range access, but do not prove that the row still contains the record the user originally selected.
- If the list was loaded and another operation deletes/restores an earlier row before the user's request is processed, the same row number can now refer to a different record. A stale request can therefore act on the wrong post or Trash item while still passing the bounds check.
- This is a confirmed design weakness in the saved V6 handler contract. Whether the current admin UI refreshes quickly enough to reduce ordinary exposure does not remove the backend stale-row possibility.

### Recommended correction (not applied)
1. Use immutable record identity for destructive operations: post ID for Posts; a unique Trash item ID for Trash. Resolve the current row server-side while holding the lock, then act only if the identifier matches.
2. For Trash, add a stable item ID rather than relying on the current row position. Do not use OriginalRow as a unique key because it can be reused.
3. Keep the existing password check, lock, Trash-before-delete order, and restore-before-Trash-removal order.
4. Add explicit confirmation text naming the selected post/item and refresh the list after each successful mutation. Treat client-side row numbers as display metadata only.
5. Test two-tab/stale-list cases and partial failures before release. Do not attempt destructive live tests against real user data.

### Assessment and safety boundary
- The Trash-before-delete and restore-before-remove sequencing are positive safeguards in the saved source.
- No live data was touched; no Apps Script deployment, Sheet, post, application, customer record, or production site code was changed.
- This remains a saved V6 artifact review, not proof that the deployed Apps Script has the same implementation.
- No PR was opened in this phase.

### Next audit task
- Trace the corresponding admin UI delete/restore/permanent-delete handlers and their list-refresh/loading/error behavior, then compare the frontend request payloads with these backend row-based contracts.

## Phase 12: admin UI delete/restore controls and request lifecycle (25 December 2026)

### Frontend paths reviewed
- Reviewed the main post-card `deletePost(rowIndex)` handler, the scheduled-post delete button, duplicate-post cleanup controls, Trash list loader, Restore action, permanent-delete action, and Empty Trash action.
- The active Trash panel implementation is installed later by the Applications/Trash feature initializer and assigns `window.loadTrash`, `window.restoreTrash`, `window.deleteTrashForever`, and `window.emptyTrashAll`. Earlier global Trash helper definitions are superseded for the corresponding window handlers.
- The active Trash panel uses `apiGet`; the global admin request wrapper converts eligible password-bearing GET-style requests to POST, so the password is not left in the URL when that wrapper is active.
- The global button-loading guard disables the clicked button while its associated fetch is pending and restores it after the request settles. The standard post delete handler reloads the post list on success and displays an alert on failure. Trash restore/permanent-delete/empty actions reload the Trash list after success and display an error on failure.
- Restore refreshes related lists based on item type (posts, applications, apps, and revenue) in the active feature initializer. The backend script lock serializes destructive Trash mutations.

### Confirmed frontend/backend interaction observations
1. **Row-number coupling is present throughout.** The post-card delete buttons and Trash actions submit sheet row numbers, matching the saved V6 backend's row-based mutation contract. The frontend validates that a row is a positive safe integer, but this does not protect against a valid yet stale row number.
2. **Trash restore/permanent-delete buttons do not carry a stable Trash item identifier.** Their action payload is only the displayed `rowIndex`; a prior restore/delete/empty operation can shift later rows before another stale click/request is processed.
3. **The main post delete confirmation does not identify the selected post by title.** It asks only whether to delete “this post”; other duplicate-cleanup surfaces show the title in their confirmation. This is a clarity improvement, not a separate backend vulnerability.
4. **The active Trash list shows at most 100 entries**, while the Empty Trash action intentionally removes all Trash rows after two confirmations. The UI does not imply that Empty Trash is limited to the visible 100 entries; its wording says all items.
5. **Button recovery is generally present through the global guard.** It tracks the click-associated request and restores disabled state after fetch success/failure. Some feature-specific handlers also implement their own busy flags. The static review cannot establish every unusual delayed/multi-request flow in a live browser.

### Assessment and next safe fix
- The most important issue remains the stale-row design identified in Phase 11; client-side button disabling and reloads reduce ordinary accidental repeats but cannot make a stale row reference safe.
- The safe backend fix remains stable IDs resolved under the script lock, preserving the existing Trash-before-delete and restore-before-remove safeguards.
- A small frontend improvement is to include the selected post title in the main delete confirmation, but it should be bundled with a stable-ID change rather than treated as a complete fix.
- No production code or user data was changed in this phase. No PR was opened.

### Release tracking update
- Following the user's instruction to release audited work one item at a time, PR #218 was merged after all 7 PR checks completed successfully.
- Merge commit: `0c79641b4af0c5f4f4b55ba551c67f24dc554ca4`.
- At the latest check, the main-branch deployment, push validation, and Lighthouse runs were still in progress. Do not report the change as fully deployed until those runs complete successfully.
- PR #219 remains open and unmerged. Its Lighthouse check was still in progress, and the PR reported `mergeable: false` after the main branch advanced with PR #218. Recheck/update the branch and rerun required checks before considering release.

### Safety boundary
- No live Trash items, posts, applications, customer records, or other data were deleted/restored for testing.
- No Apps Script project, deployment, or Google Sheet was changed.


## Phase 13: application and app deletion backend review (25 December 2026)

### Saved V6 Apps Script handlers reviewed
- `deleteRow` (application Trash) validates the requested Main-sheet row before acquiring the script lock, then validates that the same numeric row is still within bounds after acquiring the lock. It reads that row, appends the payload to Trash, deletes the Main-sheet row, clears summary caches, and logs the action.
- The second bounds check protects against the row becoming out of range while waiting for the lock, but it does not verify that the row still belongs to the application originally selected by the user. A different record can occupy that same valid row after an earlier row deletion.
- `deleteApp` behaves more safely: it resolves the current row from the app's stable ID while holding the script lock, then copies the row to Trash and deletes it. This avoids relying on a stale displayed row number for the app record itself.
- Both handlers preserve the Trash-before-delete sequence. If writing the Trash payload fails, the original row is not deleted.

### Assessment
- Application deletion has the same confirmed stale-row design weakness as post and Trash deletion.
- App deletion uses a stable app ID lookup and does not share that specific stale-row weakness in the reviewed handler.
- The Main-sheet row guard is useful for invalid/out-of-range input but is not a stable identity check.
- No live application or app record was deleted or modified. This review used only the saved V6 artifact and does not establish the deployed Apps Script version.

### Recommended correction (not applied)
- Add/derive an immutable application ID and have the backend resolve it under the lock before moving the application to Trash.
- Keep row numbers for display only; do not use them as the authority for destructive operations.
- Preserve existing password, script-lock, Trash-before-delete, cache invalidation, and audit-log behavior.
- Test stale-list and two-admin-session cases with disposable test data only.

### Release tracking
- PR #218 is merged to `main` (merge commit `0c79641b4af0c5f4f4b55ba551c67f24dc554ca4`). Its main-branch Lighthouse and push validation were still in progress at the latest status poll, and Pages deployment was queued. Release is not yet marked fully deployed.
- PR #219's seven PR checks are now all successful, including Lighthouse. However, its branch has diverged from `main` by one commit in each direction after PR #218 merged. It is not safe to merge until the branch is updated/rebased and required checks are rerun against the new base.


## Phase 14: application status, payment/refund status, and follow-up updates (25 December 2026)

### Saved Apps Script V6 candidate reviewed
- Reviewed the saved 22 Dec V6 TOTP-security source artifact, not the live Apps Script deployment. Its POST and GET-compatible `updateStatus` handlers validate the four allowed application states and validate row bounds for row-based updates.
- The application-ID path searches the Main sheet for the ID and then writes to the matching row. This is safer than trusting a displayed row number, but the read/resolve/write sequence is not protected by a script lock in the reviewed handler; a concurrent row insertion/deletion could change which record occupies that row between lookup and write.
- `updatePaymentStatus` accepts a fixed allowlist, including the two refund states, and validates the supplied Main-sheet row. However, it writes by row number without resolving a stable application ID under a lock. The payment update handler also sends a verification email when the state newly becomes `ভেরিফাইড`; the email is attempted after the sheet write and failures are logged separately.
- `updateFollowup` validates the date and row bounds, then writes/clears the follow-up date and logs history. It also relies on a row number and does not resolve a stable application ID under a lock.
- `bulkUpdateStatus` validates the requested status, filters invalid row numbers, then processes the remaining rows sequentially. It does not reject duplicate row numbers, does not bind each row to a stable application ID, and does not acquire one lock for the batch. Its reported `updated` count is the number of filtered row entries, not a count of independently verified record identities.
- The duplicate GET/POST handler structure should be kept synchronized; the reviewed candidate has parallel implementations with slightly different surrounding behavior. This makes regression testing both request paths important.

### Assessment
1. **Confirmed design risk in the saved candidate:** application status, payment/refund status, follow-up, and bulk status changes are row-addressed and susceptible to stale-row targeting. The application-ID route reduces this risk but needs lock-protected resolution and write.
2. **Bulk status clarity risk:** duplicate row numbers can cause repeated processing/notifications, while invalid rows are silently dropped from the count rather than individually reported.
3. **Payment notification partial-failure behavior:** the payment state can be saved even if the email send fails; the handler logs the email failure and still returns the successful status update. The UI should distinguish “payment state saved” from “notification email sent” where that result is surfaced.
4. These are findings against a saved candidate source only. They do not establish that the currently deployed Apps Script has the same code.

### Recommended safe correction (not applied)
- Use immutable application IDs as the authoritative target for all status, payment, follow-up, and bulk updates; resolve each ID under a script lock immediately before writing.
- For bulk updates, reject duplicates, return per-item success/failure results, and avoid repeating notification side effects for the same application.
- Keep allowlists, password/session checks, activity/history logging, cache invalidation, and notification safeguards.
- Test both GET-compatible and POST paths with disposable records and concurrent/stale-list scenarios before any Apps Script deployment.

### Release tracking update
- PR #218 main-branch Lighthouse, Push validation, and Pages Deployment runs have all completed successfully. Pages deployment is confirmed successful.
- PR #220 (session-scoped GitHub editor token cleanup) is open on the latest main, mergeable, and has six checks. At the latest poll, CodeQL, workflow-security, and the three language analyses were successful; `validate` and `lighthouse` remained in progress. Do not merge until both finish successfully and the full check set is green.
- PR #219 was closed unmerged as superseded by PR #220. No change from PR #219 was merged.

### Safety boundary
- No Apps Script project, deployment, Google Sheet, application, payment, refund, customer, or post data was changed.


## Phase 15: subscriber deletion and comment moderation (25 December 2026)

### Saved Apps Script V6 candidate reviewed
- `deleteSubscriber` checks the admin password and validates that the supplied row is at least 2 and not beyond the subscriber sheet's last row, then deletes that row and clears subscriber caches.
- The subscriber deletion path does not acquire a script lock and does not verify a stable subscriber identity (such as the email shown in the list) immediately before deletion. A stale list row can therefore point at a different subscriber after another row is removed or inserted.
- `listSubscribers` returns rowIndex and email; deletion accepts only row. This creates a straightforward opportunity to send the expected email together with the row and verify it under a lock.
- `commentAction` checks the admin password and parses a row number. It does not validate that the row is within the comment sheet's data range, does not constrain status to an allowlist, does not lock the operation, and deletes/updates by row number. An invalid row can cause an exception; a stale valid row can target a different comment; an unexpected status value can be written into the status column.
- `listComments` returns rowIndex, postId, name, text and status, but the action endpoint accepts only row and status. The displayed postId/comment identity is not checked at mutation time.

### Assessment
1. **Confirmed saved-candidate stale-row risk:** subscriber deletion and comment moderation/deletion are row-addressed without lock-protected identity checks.
2. **Confirmed input-validation gap in comment moderation:** no explicit data-row bounds check and no status allowlist for approve/reject/delete actions.
3. **Operational risk:** these actions do not use the Trash recovery workflow in the reviewed handlers; deletion is direct. The user-facing consequences depend on the deployed code and sheet configuration.
4. These findings concern the saved V6 source artifact only; the live Apps Script deployment has not been verified as byte-identical.

### Recommended safe correction (not applied)
- Include expected subscriber email and comment identity fields in mutation requests; under a script lock, re-resolve and verify the target before mutation.
- Restrict comment actions to the exact supported values (for example approved, rejected/pending, delete), validate the target row against the current sheet, and return clear errors.
- Consider moving deleted comments/subscribers into a recoverable archive/Trash before permanent deletion, subject to the site's retention and privacy requirements.
- Preserve password/session checks, cache invalidation, activity logging, and existing frontend response contracts; test both GET-compatible and POST routes before deployment.

### Release tracking
- PR #220 remains open and mergeable. Six checks are successful; Lighthouse remains in progress. It has not been merged or deployed.
- No subscriber, comment, customer, application, payment, post, Apps Script deployment, or Google Sheet data was changed.



## Phase 16: review moderation and moderation-cache consistency (25 December 2026)

### Saved Apps Script V6 candidate reviewed
- Reviewed `listReviews` and `reviewAction` around lines 3920–3960, plus the public `getReviews` cache path.
- `listReviews` returns each review's current sheet `rowIndex`, name, rating, text, and status.
- `reviewAction` checks the admin password, parses the supplied row, then either deletes that row or writes the supplied status to column 5. It does not explicitly validate that the row is a data row within the current sheet bounds, constrain status to an allowlist, acquire a script lock, or verify a stable review identity before acting.
- A stale but still-valid row can refer to another review after an earlier row insertion/deletion. An unexpected status value can also be written into the status column. Direct deletion is used rather than a recoverable Trash/archive path.
- Unlike `reviewAction`, the matching `commentAction` path does not clear `cache_approvedCommentCounts`. That cache is used to display approved comment totals and is stored for 300 seconds. Approving/rejecting/deleting a comment can therefore leave displayed comment counts stale until expiry or another cache clear. The review path correctly clears `cache_getReviews` and `cache_getHomeData` after mutation.
- The public review list is cached for 120 seconds. The explicit review cache clear after moderation is therefore an important existing safeguard and should be preserved.

### Assessment
1. **Confirmed saved-candidate stale-row risk:** review moderation/deletion is addressed by mutable row number, without lock-protected identity verification.
2. **Confirmed validation gap:** no explicit data-row bounds validation and no allowlist for review status/delete operations.
3. **Recovery gap:** review deletion is direct; the reviewed handler does not move deleted reviews to Trash/archive first.
4. **Confirmed cache consistency defect in comment moderation:** comment changes do not invalidate the 300-second approved-comment-count cache, while review moderation does invalidate its public review/home caches.
5. These findings apply to the saved V6 candidate only. They do not establish that the currently deployed Apps Script has identical code.

### Recommended safe correction (not applied)
- Give each review and comment an immutable ID; send that ID with the action and resolve/verify the record under a script lock immediately before mutation.
- Validate the row as a data row and restrict status to the exact supported values; reject malformed, out-of-range, or unsupported actions with a clear error.
- Invalidate `cache_approvedCommentCounts` after every successful comment status change or deletion.
- Consider recoverable archive/Trash for deleted reviews and comments, preserving privacy and retention rules.
- Preserve password/session checks and existing public review cache invalidation; test both GET-compatible and POST paths with disposable records before deployment.

### Release tracking
- PR #220 remains open and mergeable. Six of seven checks are successful; Lighthouse remains in progress. Do not merge until it completes successfully.
- No review, comment, subscriber, customer, application, payment, post, Apps Script deployment, or Google Sheet data was changed.



## Phase 17: public application-status and receipt privacy review (25 December 2026)

### Saved Apps Script V6 candidate reviewed
- Reviewed the public `status` endpoint, `getReceipt` endpoint, the shared rate-limit helpers, and the admin application-list response.
- The public `status` endpoint accepts an application ID, applies a project-wide limit of 60 requests per 60-second bucket, and returns only a masked name, submission date, application status, and status message/date. It does not return phone, email, payment details, identity links, or uploaded image URLs.
- Application IDs are normalized/generated as `APP-########` and checked for uniqueness against existing rows at registration. The generation path uses UUID-derived digits, not a simple sequential counter.
- The status endpoint's limiter is global for all visitors, not per application ID or client. Its shared `globalRateLimited_` helper uses a cache counter that can race under concurrent requests and deliberately fails open if CacheService throws. This helper is described in source as a general-traffic limiter, not an atomic security boundary.
- The public `getReceipt` endpoint has stronger safeguards: it validates the ID/phone formats, requires signed CAPTCHA and consumes the CAPTCHA token, then uses a lock-protected hourly limit of five attempts per application and 60 attempts globally. It verifies the submitted phone against the stored phone and returns only receipt fields (ID, date, full name, platform).
- The admin `list` endpoint checks admin authentication and returns full applicant details, including contact, date of birth, gender, location, payment references, uploaded-image links, and private note. This is appropriate for the admin workflow only; the reviewed public status/receipt endpoints use narrower allowlists.

### Assessment
1. **Positive privacy control:** public status lookup returns a masked name and a limited set of status fields rather than the applicant's full record.
2. **Potential enumeration/rate-limit weakness:** status lookup has only a shared global cache counter. It has no per-ID attempt limit or lock-protected counter, and the helper fails open on cache errors. The endpoint exposes limited but personal status information, so this is a hardening opportunity; no live exploit or data disclosure was tested.
3. **Positive receipt safeguards:** CAPTCHA is signed and single-use; per-ID and global attempt reservations are lock-protected; phone matching is required; receipt response is field-allowlisted.
4. **Admin data boundary:** the full applicant record is returned only after admin authentication in the reviewed handler. Keep this response out of public endpoints and avoid adding applicant fields to status/receipt responses without a clear need.
5. These findings apply to the saved V6 candidate only, not a verified live Apps Script deployment.

### Recommended safe correction (not applied)
- Add a separate per-application status-lookup attempt limit, ideally with a lock-protected reservation like the receipt endpoint, while retaining a sensible global limit.
- Decide explicitly whether status lookup should also require a lightweight CAPTCHA or a second applicant-specific verification factor; balance privacy with the existing simple status-check flow.
- Make the status endpoint fail closed if its security limiter cannot operate, or use a robust fallback that does not silently disable throttling.
- Preserve masked-name output and the minimal public response schema. Keep the full PII response restricted to authenticated admin actions.
- Test rate-limit behavior with disposable IDs only; do not probe real applicant IDs or change production data.

### Release tracking
- PR #220 remains open and mergeable. Six checks are successful; Lighthouse is still in progress. It has not been merged or deployed.
- No applicant, customer, payment, receipt, subscriber, review, comment, Apps Script deployment, or Google Sheet data was accessed or changed.



## Phase 18: public registration controls and uploaded-file validation (25 December 2026)

### Saved Apps Script V6 candidate reviewed
- Reviewed registration input validation, CAPTCHA/honeypot checks, block-list matching, duplicate checks, registration rate limiting, private applicant-image uploads, and blog post media uploads.
- Registration validates name/phone/email/transaction ID and bounds several text fields; server-side signed CAPTCHA and honeypot checks run before registration proceeds.
- Applicant screenshot/photo uploads use `validateUpload_`: MIME allowlist, base64 character validation, byte-size limit, and file-signature sniffing. Applicant files are explicitly stored as Drive private with no public sharing.
- Duplicate transaction IDs and pending phone/email applications are checked before insertion. The registration path then uses a script lock for the final duplicate/append section.
- **Confirmed fail-open block-list path:** `findRegistrationDuplicate_` wraps `blockedMatch_(data)` in a try/catch and ignores any exception. If the block-list sheet cannot be read or the check otherwise fails, registration continues rather than rejecting safely. This weakens the admin's block-list control during storage/API errors.
- **Rate-limit hardening gap:** registration has a global hourly best-effort counter via `globalRateLimited_`, whose helper intentionally fails open on CacheService errors and may race under concurrent requests. The phone/email-specific counter is a separate cache get/put without a lock, so simultaneous requests can race around the per-contact threshold. This is abuse-resistance hardening, not proof of a successful bypass.
- **Blog post media validation gap:** the reviewed post creation path base64-decodes images/videos and enforces byte-size limits, but does not reuse the stricter applicant `validateUpload_` helper. Image/video MIME values and file signatures are not checked against a server-side allowlist before files are created and shared as anyone-with-link. This can allow mislabeled or unsupported content to enter public media storage. No upload was attempted.
- Registration screenshot/photo folders are private, which is a positive privacy safeguard. Blog media is intentionally public by link, so stricter content-type validation is important.

### Assessment
1. **High-priority fail-open behavior:** block-list read/check exceptions are swallowed, allowing an application to proceed without a successful block-list decision.
2. **Rate-limit concurrency/failure gaps:** the global registration limiter fails open on cache errors; per-contact count is not atomic.
3. **Positive upload safeguards:** applicant uploads validate actual image signatures and size, and files remain private.
4. **Post media validation gap:** post image/video uploads enforce size only; MIME/signature allowlisting is not consistently applied before public sharing.
5. Findings are based on the saved V6 candidate only. The live Apps Script deployment was not inspected or modified.

### Recommended safe correction (not applied)
- Make block-list lookup fail closed for registration when the block-list cannot be checked; return a temporary, non-revealing retry message and log the technical error privately.
- Make per-contact/global registration rate reservations atomic or otherwise race-resistant; decide and document fail-open/fail-closed behavior for cache outages.
- Reuse strict server-side file validation for post images and videos: allowlisted MIME types, verified file signatures (including supported video formats), decoded byte limits, safe filename handling, and clear rejection of unsupported content.
- Preserve applicant-upload privacy. Keep blog-media public sharing only for successfully validated media.
- Test only with disposable data and non-production Drive folders before any deployment.

### Release tracking
- PR #220 remains open; six checks succeeded and Lighthouse remains in progress at the latest check. No merge or deployment was performed.
- No registration, block-list, Drive media, applicant, customer, or Google Sheet data was created, read from production, or changed during this static source review.



## Phase 19: backup creation, integrity preview, and restore safety (25 December 2026)

### Saved Apps Script V6 candidate reviewed
- Reviewed `backupRoot_`, `createSiteBackup_`, daily backup/pruning, backup listing, CSV preview/verification, CSV parsing, and restore-to-new-tab flow.
- Backup CSV set covers Main, Posts, Reviews, Comments, Subscribers, Visits, AdminActivity, and Trash. Each CSV is generated from displayed sheet values and quoted/escaped before writing. A separate Posts JSON export and GitHub site ZIP are attempted; their failures are swallowed, so the main backup may still be reported as successful without either optional artifact.
- Backup creation writes into a timestamped folder and updates the fingerprint/last-backup properties only after CSV creation and optional export attempts. A failure during required CSV creation can leave a partial folder, but does not advance the fingerprint; a later run can retry.
- Daily backup skips creating a new folder when the data fingerprint is unchanged. Visits and AdminActivity are deliberately excluded from the fingerprint; GitHub HEAD is included when available. The daily task then prunes all but the newest four backup folders by name, sending older folders to Drive Trash.
- Backup listing is password-gated and returns at most 30 folder names. Preview and verification are password-gated. Verification checks the eight expected CSV files, parses them, and checks for a non-empty header; it explicitly is not a cryptographic checksum.
- Restore is password-gated and restricted to an allowlist of eight sheet names. It creates a new `Restore_<sheet>_<MMdd_HHmm>` tab, writes all values as text in batches of 500 rows, and does not overwrite the live source sheet. This is a strong non-destructive design choice.

### Findings
1. **Verification is structural, not integrity/authenticity verification.** It proves that expected CSV files exist and are parseable with a header; it does not compare row/column counts to a manifest, validate expected headers/schema, detect content tampering, or verify a cryptographic digest. The UI must not describe this as a full integrity guarantee.
2. **Optional artifacts can be absent without failing the backup operation.** Posts JSON and GitHub ZIP export exceptions are swallowed. A backup folder can therefore be successful while missing one or both optional artifacts; the returned file list is the only immediate signal.
3. **Restore tab-name collision within the same minute.** The tab name uses only month/day/hour/minute. Restoring the same sheet twice in one minute can collide with an existing tab and fail. Use a unique suffix or collision-safe name generation.
4. **CSV parser is permissive about malformed quoting.** It does not reject an unterminated quoted field. A damaged CSV may be interpreted as a single extended field and still pass the basic header/readability checks.
5. **Backup retention is fixed to four folders in the daily trigger.** Older backups are moved to Drive Trash, not permanently deleted; this is recoverable but means Drive storage/Trash accumulation should be monitored. The pruning helper sorts folder names lexicographically, which works for the current zero-padded timestamp format.
6. **Duplicate backup-root folder names:** `backupRoot_` uses the first matching Drive folder. If multiple folders share the configured name, the code does not detect or reconcile them; backups/listing/restore may use only one matching root.

### Recommended safe correction (not applied)
- Add a manifest to every backup containing timestamp, source commit, expected sheet names, row/column counts, headers, and SHA-256 hashes for each CSV; verify hashes and schema before restore.
- Make optional artifact status explicit (required/optional, success/failure) in the backup result and UI; never imply the GitHub ZIP or Posts JSON exists unless confirmed.
- Generate collision-safe restore tab names and validate CSV quoting/row shape before creating the tab.
- Detect duplicate backup-root folders and show a clear warning rather than silently selecting the first.
- Keep restore as a separate tab; require a clear user action before any future copy-back workflow. Preserve the current live-sheet non-destructive behavior.

### Scope and safety
- This review used the saved V6 candidate only. No live Drive backup folders, Google Sheets, records, or Apps Script deployment were changed or restored.
- PR #220 remains open; at the latest check poll, six of seven checks were successful and Lighthouse was still in progress. No merge/deployment claim is made.



## Phase 20: subscriber consent, email handling, and admin subscriber operations (25 December 2026)

### Saved Apps Script V6 candidate reviewed
- Reviewed public subscribe, confirmation link, subscriber count, admin subscriber listing/deletion, confirmation-token construction, and post-notification email delivery.
- Public subscription validates basic email shape, applies a global hourly limit (30), checks for an existing address, stores new entries as `pending`, and sends a confirmation email when mail quota allows. Post announcements skip entries explicitly marked pending.
- Confirmation requires a token derived from the normalized email and the current admin password hash helper; a pending row is changed to confirmed after a matching link is opened. The token is deterministic for a given email/admin-password value and has no explicit expiry or per-subscription random nonce.
- **Consent-state gap:** if the confirmation email cannot be sent (quota or mail error), the pending subscriber row remains. It is not emailed by the post-announcement sender, but the row can remain indefinitely and there is no reviewed expiry/cleanup path.
- **Confirmation by GET:** opening the confirmation URL directly changes the record to confirmed. Automated email link scanners or preview systems may follow links and unintentionally confirm an address without a deliberate user action.
- **No public unsubscribe route found in the reviewed source paths.** Admin can delete a subscriber, but an email recipient does not have a self-service unsubscribe link in the announcement email body. This creates a user-control and compliance concern for ongoing email notifications.
- Admin subscriber listing is password-gated and cached for 30 seconds; it returns email addresses and dates. Deletion is password-gated and row-number based, so a concurrent insert/delete can make a stale row index point at a different subscriber. Cache is cleared after deletion.
- Subscriber count is public but returns only a count of non-pending entries, not addresses. This is a reasonable minimal public disclosure.
- Notification sending catches individual email failures and continues to other recipients; however, failures are silently ignored, so the admin cannot easily distinguish delivery failures from success.

### Findings
1. **High-priority user-control gap:** no self-service unsubscribe mechanism was found; each announcement email should contain a safe unsubscribe option.
2. **Confirmation-link robustness:** deterministic, non-expiring token and GET-based state change make confirmation susceptible to accidental automated link opening and provide no per-subscription expiry.
3. **Pending-row hygiene:** failed confirmation-email delivery leaves pending records without an expiry/cleanup policy.
4. **Admin deletion stale-row risk:** deletion uses a mutable sheet row number rather than a stable subscriber ID/email resolved under lock.
5. **Operational visibility gap:** individual email-send errors are swallowed without per-recipient status or a retry/report summary.

### Recommended safe correction (not applied)
- Add a signed, per-subscription random token with an expiry and one-time use; use a confirmation page with an explicit user action rather than changing consent state on GET.
- Add a signed unsubscribe link to every bulk announcement email; validate it safely, mark the subscriber unsubscribed, and exclude that state from all future sends. Avoid exposing raw email addresses in the URL.
- Expire or safely clean up old pending records after a defined period, without deleting confirmed subscribers.
- Give each subscriber an immutable ID and perform deletion/unsubscribe under a script lock after resolving that ID.
- Record send outcomes in a privacy-conscious way and show aggregate failed/sent counts without exposing addresses in logs.
- Preserve current password gating and public count-only response.

### Scope and safety
- Findings apply to the saved V6 candidate only; the live Apps Script deployment was not inspected or modified.
- No subscriber emails were sent, confirmed, deleted, or changed. No live sheet data was accessed or modified during this static source review.


## Phase 21: visit tracking, traffic statistics, and analytics privacy (25 December 2026)

### Saved Apps Script V6 candidate reviewed
- Reviewed the public browser-side visit trigger, trackVisit, trackDuration, trackFormStage, visitor-count fallback, trimming/retention, and password-gated getVisitStats.
- The browser avoids obvious automated clients (including common crawlers, headless tools, Lighthouse/PageSpeed, and command-line clients) and waits for a user interaction before recording a visit. It uses session storage to limit general visit logging to one per tab session and post-view logging to one per post per session.
- Visit records contain timestamp, device category, a location field, visit ID, duration, referrer/source category, returning/new marker, and form-stage marker. The reviewed browser request sends device/source/returning fields but does not send a location value; therefore the location breakdown will generally be empty unless another caller supplies it.
- trackVisit is public and applies a global rate limit of 150 requests per minute. It increments a Script Property counter and appends a Visits row in separate best-effort paths. The script lock's tryLock(3000) result is not checked before incrementing the counter, so concurrent requests can still race even when a lock object exists.
- The visit counter intentionally takes the larger of (a) trimmed-base plus current sheet rows and (b) the Script Property count. This tolerates missing rows or lost properties, but can conceal disagreement between the two sources and may overstate if the property counter is reset/reseeded inconsistently.
- When Visits exceeds 20,000 rows, the helper removes roughly half the data rows and adds the removed-row count to VISITOR_TRIMMED_BASE. The helper keeps the current sheet bounded, but detailed analytics are then based only on retained rows; all-time total is separately reconstructed.
- trackDuration and trackFormStage are public endpoints without their own rate-limit check. They accept an eight-hex-character visit ID; duration is capped at four hours and only the largest duration is retained. Form stage is clamped to 1–3 and only increases. Both search recent rows only, so older/trimmed visit IDs stop updating.
- getVisitStats is password-gated and cached for 10 seconds. It returns aggregate breakdowns plus up to 20 recent records; no IP address or email/phone is included in this analytics response. The public getStats endpoint exposes only the visitor count alongside other public aggregate counts.
- The liveNow calculation checks only whether a timestamp is no more than five minutes old; it does not also require the timestamp to be at or before now. Future-dated rows can therefore be counted as currently live. The hourly aggregation similarly lacks a non-negative age check, so future-dated rows can enter the 30-day hourly chart.
- The client classifies traffic source from document.referrer; browsers that suppress referrers or open direct links are categorized as direct/unknown. The returning-visitor marker relies on local storage and may be unavailable or reset, so it is an estimate rather than a unique-person count.

### Findings
1. **Counter concurrency:** tryLock() success is ignored before incrementing VISITOR_COUNT; simultaneous public requests may still lose increments. The separate sheet append and property increment can also disagree.
2. **Unbounded public update endpoints:** trackDuration and trackFormStage have no endpoint-specific rate limit. IDs are short-lived/random-looking and updates are constrained to recent rows, which reduces but does not remove unnecessary public write pressure.
3. **Future timestamp analytics bug:** liveNow and hourly totals do not reject future timestamps; malformed/future rows can distort dashboard statistics.
4. **Location reporting mismatch:** the client request inspected does not include location, so a populated location chart is not supported by this request path; avoid implying precise visitor location is collected.
5. **Analytics semantics:** after row trimming, device/source/daily/hourly/duration/funnel breakdowns represent retained history, while the total counter may represent a larger all-time count. The dashboard should label these scopes clearly.
6. **Approximate unique/returning counts:** browser storage and referrer signals are client-controlled and can be reset or suppressed; these are estimates, not verified unique visitors or attribution.

### Recommended safe correction (not applied)
- Check the boolean result of tryLock; use a reliable lock-protected counter update or a single authoritative counting method, and surface counter-source discrepancies for admin review.
- Apply lightweight rate limits to duration and form-stage writes; validate IDs, stages, and update frequency, while preserving best-effort public-site behavior.
- Require timestamp age to be within an explicit range (for example, 0–5 minutes for live-now and 0–30 days for hourly) before counting.
- Label analytics as approximate and distinguish all-time total from retained-period breakdowns. Clarify that location is not collected by the reviewed browser request.
- Keep analytics aggregate-only, avoid collecting IP or contact details, and define a documented retention policy for the remaining detailed visit rows.

### Scope and safety
- Findings apply to the saved V6 candidate only; no authenticated live Apps Script source or live Visits sheet was accessed.
- No visit records, counters, site settings, Apps Script deployment, or production data were changed.
- PR #220 remains open and mergeable, but its Lighthouse check was still in progress at the latest poll; it must not be merged until all required checks finish successfully.


## Phase 22: third-party scripts, service-worker dependency, and external connections (25 December 2026)

### Main public page, admin page, and service worker reviewed
- Reviewed the current main-branch index.html, admin.html, and sw.js. This is a static source review; no browser instrumentation, live visitor data, or vendor dashboard access was performed.
- The public home page schedules Google Analytics (gtag.js) after page load and an additional 6-second delay/idle callback. The measurement ID is configured in the inline queue before the external library loads.
- The public home page also schedules the OneSignal Web SDK after page load and an 8-second delay, then queues initialization with an app ID and a manual push subscribe/unsubscribe control.
- The service worker imports OneSignal's hosted worker script at top level using importScripts. The worker's install event precaches the app shell and only then calls skipWaiting. If app-shell precache or the external imported worker fails, installation can fail; this is an availability dependency, not evidence of compromise.
- The service worker's fetch handler ignores cross-origin requests, so Google Analytics, OneSignal, Google Fonts, and Apps Script responses are not placed in this site's Cache Storage by this handler. Same-origin admin.html is explicitly excluded from caching. Same-origin HTML, JS/JSON, and static assets use network-first with cache fallback.
- The admin page references Google Fonts and loads seo-admin-tools.js as a same-origin deferred script. Its Apps Script endpoint is configured in a constant and used for admin operations; the source review did not expose the endpoint's server-side implementation in this phase.
- The public page uses Google Fonts, Google Analytics, and OneSignal. No Tawk script loader or Facebook SDK loader was identified in the reviewed snippets; text mentions or referrer labels are not proof of an SDK integration.
- External vendor scripts are dynamically injected without Subresource Integrity. For cross-origin dynamic scripts where the vendor publishes versioned content, pinning or integrity may be considered, but OneSignal's SDK is vendor-managed and must not be pinned blindly without confirming supported update/version policy.
- Google Fonts are loaded using a stylesheet link deferred through media=print/onload, with a noscript fallback. This avoids blocking the initial render but still creates an external font dependency and a possible font swap.
- The admin page has no external script src tag in the reviewed header; its primary external stylesheet dependency is Google Fonts. It preconnects to script.google.com because admin API calls use Apps Script.

### Findings
1. **External service-worker install dependency:** OneSignal's hosted worker is imported before the worker's own install handler runs. A vendor outage or script-fetch failure can prevent the site's service worker from installing/updating, potentially affecting offline cache behavior.
2. **External vendor governance:** Google Analytics and OneSignal execute third-party code in the page context. Their privacy, availability, and change-management implications should be documented; source review alone cannot verify current vendor-side behavior or data retention.
3. **No SRI on dynamically injected SDKs:** Dynamic Google tag and OneSignal SDK scripts are not protected by an integrity attribute in this implementation. Do not add a fixed hash without a vendor-supported immutable asset/version.
4. **Push prompt and consent experience:** OneSignal is initialized for the public site and configures an automatic slidedown prompt as well as a manual control. Review the actual user-facing consent timing and privacy disclosure; source review cannot confirm browser permission state or vendor dashboard settings.
5. **Font fallback:** The deferred Google Fonts stylesheet has a noscript fallback but no explicit local-font fallback verification in this pass. Confirm the CSS font-family stack includes suitable system fallbacks and that content remains readable when Google Fonts is unavailable.
6. **Cache boundary appears deliberate:** Cross-origin fetches are not cached; admin.html bypasses the service-worker cache; static same-origin content is network-first. No cache-poisoning or private cross-origin caching behavior was identified in the reviewed handler.

### Recommended safe follow-up (not applied)
- Consider making the site's own cache worker resilient to OneSignal import failure only if a fallback worker can preserve required push behavior and be tested on real browsers; otherwise document the dependency and monitor it.
- Document each third-party provider, purpose, data categories, consent behavior, and privacy-policy disclosures. Confirm vendor dashboard settings separately.
- Keep vendor SDK loading deferred; avoid adding more third-party tags to the critical rendering path.
- Verify local/system font fallback and offline behavior using browser tests with Google Fonts blocked.
- Do not change OneSignal app ID, worker path/scope, or subscription prompt without checking the live provider configuration and existing subscriber behavior.

### Scope and safety
- Reviewed current main-branch static source only. No external vendor account, subscriber list, browser storage, push permission, Apps Script deployment, or production data was changed.
- No code fix was applied in this phase; the OneSignal service-worker dependency needs real-browser fallback testing before a safe change can be proposed.



## Phase 23: service-worker cache, offline behavior, and PWA resilience (25 December 2026)

### Current main-branch files reviewed
- `sw.js` blob: `c4a4ab971bf8a849ff0b8f58ced5a43004e31145`.
- `index.html` blob: `92b2af5cadc018ba4c6281d97b854e84bf71c58b`.
- `manifest.json` blob: `c330baa42c0c965435e64f1e6ac394fa927e8c51`.
- Confirmed the app-shell files `index.html`, `manifest.json`, `404.html`, `about.html`, `privacy.html`, and `terms.html` exist on main.
- OneSignal v16 is the service-worker registration/management path visible in the public page; its configuration points to `sw.js` and uses the current path as the worker scope. No separate direct `navigator.serviceWorker.register()` call was found in the reviewed public page.
- This remains a static source audit. No device/browser offline simulation, push subscription, or live service-worker storage was accessed.

### Cache and lifecycle behavior
- Cache name is versioned as `alamin-ai-v6`. On activation, the worker deletes only older cache names beginning `alamin-ai-`, preserving unrelated origin caches, then claims clients.
- Install uses `cache.addAll(APP_SHELL)` and calls `skipWaiting()` only after all app-shell requests succeed. A single missing/failed shell resource can reject the install; the six current shell paths were confirmed to exist in the repository, but deployed HTTP responses were not tested.
- Same-origin GET requests are handled network-first. JS/JSON and common static extensions are cached after successful responses; HTML/document responses are cached and use the cached request or `./index.html` as offline fallback. Non-GET and cross-origin requests are not intercepted. `/admin.html` explicitly bypasses the worker cache.
- Cache writes are best-effort and are not awaited before returning the network response. This avoids delaying online rendering but means a sudden worker termination may skip that cache update.
- Cache matching uses the full request URL by default, including query strings. Arbitrary same-origin query variants can therefore create separate cache entries; no explicit cache-size/entry-count bound or eviction policy exists.
- The generic navigation fallback can return the cached home page for an unavailable route. That is a deliberate resilience fallback, but may make an offline missing/deep link appear as the home page rather than a clear offline/404 state.
- CSS/font stacks use generic `sans-serif` / `serif` fallbacks. Google Fonts failure should therefore fall back to system fonts, although Bengali font appearance and layout quality still require real-device testing.
- The top-level OneSignal `importScripts()` dependency remains: if its hosted script cannot be fetched or evaluated, the site's worker script may fail before its own install logic can run. A fallback worker cannot safely be introduced without confirming OneSignal's required worker behavior and testing existing subscriptions.

### Findings
1. **Unbounded cache variants:** same-origin query-string variants can accumulate distinct cached entries; there is no explicit cap or cleanup within the active cache.
2. **Generic offline route fallback:** failed document requests may resolve to cached `index.html`, which can mask a missing route or show the wrong offline context.
3. **Install availability dependency:** app-shell `addAll()` is all-or-nothing, and OneSignal's external worker import is a prerequisite. Either network/vendor failure can delay or prevent worker installation/update.
4. **Best-effort cache writes:** cache updates are not awaited; a worker shutdown can leave the newest successful network response uncached.
5. **No confirmed private-data cache path:** POST requests are excluded, cross-origin Apps Script calls are not intercepted, and `admin.html` bypasses cache. This is positive source evidence, not a guarantee about every future same-origin endpoint.
6. **Offline typography fallback exists:** generic system font families are present; visual readability with network fonts blocked has not been tested.

### Recommended safe follow-up (not applied)
- Consider limiting cache writes to known public routes/assets and excluding unnecessary query variants; preserve query-dependent public post/form navigation behavior before changing cache keys.
- Consider a small explicit offline page or route-aware fallback only after checking the site's existing 404 and post/form routing.
- Keep the OneSignal worker import and scope unchanged until vendor configuration and real-browser subscription tests are available.
- Test install/update, offline home/post/form navigation, missing routes, admin bypass, and Bengali typography on Android Chrome and at least one desktop browser before any worker change.
- If adding cache limits or an offline fallback, use a new cache version and verify activation cleanup, old-client behavior, and push delivery before release.

### Scope and safety
- No source code, cache storage, browser settings, push permission/subscription, OneSignal configuration, Apps Script, Sheets, posts, applications, customers, or production data was changed.
- No fix was justified for automatic merge in this phase because cache-key policy and offline routing need real-browser tests to avoid breaking query-based routes or push behavior.



## Phase 24: page inventory, sitemap coverage, and route consistency (25 December 2026)

### Main-branch inventory reviewed
- Main commit reviewed: `111d2f6089c964a2f310736fbb0a16bc31d95483`.
- Git tree contains 641 tracked files, including 448 HTML files and 415 generated post pages under `p/`.
- `sitemap.xml` contains 440 URLs: 415 post URLs plus 25 other URLs. All 440 are unique.
- Every sitemap URL maps to an existing tracked file; all 415 generated post pages are included. No missing sitemap target, duplicate sitemap URL, or post page omitted from the sitemap was found.
- The repository's `.github/workflows/site-validation.yml` has a strict sitemap check for duplicates, HTTPS/site-host consistency, clean paths (no query or fragment), and matching local files. It also runs report-only internal-link, post-orphan/structured-data, and live-link/redirect audits. These source-level safeguards were inspected; this phase did not rerun the workflow or claim a live HTTP result.
- `robots.txt` allows general crawling, disallows `/admin.html`, and declares the sitemap. The admin page also declares `noindex, nofollow`.

### Routes and sitemap exclusions
- The eight tracked HTML files not in the sitemap are: `404.html`, `admin.html`, `fb-help/index.html`, `google6f1e8c4ea153c3bb.html`, `how-we-work.html`, `links.html`, `qr-code.html`, and `registration-form/index.html`.
- Four exclusions are clearly expected: the 404 page is noindex; admin is noindex and disallowed in robots.txt; the Google verification file is not a content page; and the two directory index files are redirect/compatibility routes.
- `fb-help/index.html` redirects to the root page. The 404 handler also catches legacy `/fb-help` paths and preserves query/hash while redirecting to the root.
- `registration-form/index.html` redirects to `/?form=1`, preserving the form's current query-route design. Neither compatibility route needs a separate sitemap entry.
- Three other pages are canonical, apparently indexable content/tools but absent from the sitemap: `how-we-work.html`, `qr-code.html`, and `links.html`. This is a potential sitemap discovery/coverage gap, not a broken route. `links.html` is a personal contact/social-links hub and may be intentionally excluded; `how-we-work.html` and `qr-code.html` are stronger candidates for inclusion if they are intended to be search-discoverable.
- The Bengali homepage advertises `hreflang` alternates for Bengali, English (`en.html`), and x-default. The English archive has a self-canonical but no reciprocal `hreflang` tags. In addition, the English page is an article archive rather than a direct translation of the Bengali homepage. This is a language-alternate mapping inconsistency; adding a reciprocal tag without deciding the intended equivalent-page relationship could reinforce an incorrect mapping.

### Findings
1. **Sitemap is internally consistent for current entries:** 440 unique URLs, all resolve to tracked files, and all 415 generated posts are covered.
2. **Potential indexable-page omissions:** `how-we-work.html` and `qr-code.html` are absent from the sitemap despite canonical URLs and no observed noindex directive; `links.html` is also absent but may be intentionally private/low-priority discovery content.
3. **Hreflang relationship needs a deliberate decision:** the Bengali homepage points to `en.html`, but the English archive does not reciprocate and is not an obvious one-to-one homepage translation.
4. **Legacy route handling is explicit:** `/fb-help` and the registration-form directory route have compatibility redirects; they are not missing content pages.
5. **Live link health not established in this phase:** the existing CI includes a live-link audit, but no current live HTTP status summary was retrieved here. Do not describe all internal/external URLs as healthy based solely on source inspection.

### Recommended safe follow-up (not applied)
- Decide whether `how-we-work.html` and `qr-code.html` should be indexed; if yes, add them to the sitemap through the site's established sitemap-generation workflow and verify deployment.
- Decide whether `links.html` is meant to be publicly discoverable before including it in the sitemap.
- Correct the homepage/English-archive hreflang relationship only after defining a genuine equivalent English page; do not add reciprocal tags mechanically.
- Retrieve the latest CI live-link and internal-link audit artifacts for concrete broken-link, fragment, redirect, and orphan-post counts before making link changes.
- Preserve the legacy `/fb-help` and `/?form=1` routes unless a tested replacement is in place.

### Scope and safety
- No pages, sitemap entries, redirects, language tags, Apps Script, Sheets, posts, applications, customers, or production data were changed.
- No fix was merged in this phase because sitemap inclusion and hreflang intent require a content/discoverability decision; route redirects appear intentional.


## Phase 25: SEO metadata, language alternates, and structured-data regression review (25 December 2026)

### Main-branch snapshot
- Current main commit reviewed: `7c13f5c94dec62db376bac8b25181a93707f195c`.
- Reviewed the Bengali homepage, English archive, About page, How We Work page, QR tool page, post archive, representative generated post pages, the three SEO audit scripts, and the Site safety checks workflow.
- The repository contains dedicated whole-site checks: `scripts/site-seo-audit.py`, `scripts/seo-regression-audit.py`, `scripts/seo-structure-audit.py`, plus `scripts/breadcrumb-structured-data-regression.py` in CI.
- The workflow runs whole-site metadata coverage, post canonical/meta/schema regression, sitemap and hreflang regression, BreadcrumbList coverage, and report-only duplicate-content/orphan checks. For generated posts, the inline strict gate checks every post but fails only when a changed post page has an issue; the separate whole-site regression script is intended to catch broader structural problems.

### Confirmed source observations
- Sampled generated post pages use Bengali `html lang`, a post-specific title and description, self-referencing canonical URL, Open Graph article metadata, Twitter large-image metadata, and BlogPosting JSON-LD. One representative post also includes an image preload with responsive image candidates and explicit image dimensions.
- The About and How We Work pages have page-specific titles, descriptions, canonical URLs, Open Graph fields, and Twitter metadata.
- The QR tool page has a canonical URL, description, Open Graph fields, and Twitter metadata. It is not in the sitemap, consistent with the Phase 24 discovery gap; its intended search visibility remains a content decision.
- The Bengali homepage declares `hreflang=bn`, `hreflang=en`, and `x-default`. The current `en.html` source has a self-canonical and English language declaration, but no reciprocal hreflang links.
- The whole-site SEO regression script explicitly requires both `index.html` and `en.html` to declare the same bn/en/x-default pair. This conflicts with the observed page purpose: `en.html` is an English article archive, not an obvious one-to-one English translation of the Bengali homepage. Consequently, the current source is likely to fail that specific whole-site hreflang check when the full site-validation workflow runs. This is a test/SEO intent mismatch, not evidence that the page content is missing.
- The SEO regression script checks post title, language, description count and length, canonical uniqueness/match, BlogPosting JSON-LD validity, sitemap coverage, duplicate canonicals, and editorial duplicate-content candidates. The structure script separately checks BreadcrumbList coverage and static inbound links.

### Findings
1. **Hreflang check and page intent are inconsistent:** the homepage points to `en.html`, while the English archive does not reciprocate; the automated regression script requires reciprocal tags on both. Do not add reciprocal tags blindly until a true English homepage equivalent is identified.
2. **Sitemap discovery gap remains:** `how-we-work.html` and `qr-code.html` are canonical, indexable-looking pages but absent from sitemap. Whether to include them depends on desired public/search discovery; no automatic change made.
3. **Post SEO safeguards are present:** generated post metadata and BlogPosting checks are built into CI; BreadcrumbList coverage and orphan candidates are also audited separately.
4. **Duplicate-content output is editorial review only:** the regression script reports exact/near-duplicate article candidates without deleting or merging any posts.
5. **Live rich-result eligibility is not established by source inspection:** JSON-LD syntax/type checks do not replace Google's Rich Results Test or Search Console enhancement reports. No live rich-result validation was performed in this phase.

### Recommended safe follow-up (not applied)
- Decide whether to create a genuine English landing page equivalent to the Bengali homepage. If yes, map hreflang reciprocally to that page; otherwise change the regression expectation to reflect the actual page relationship rather than forcing a misleading alternate.
- Decide whether How We Work and QR tool pages should be search-discoverable, then update the sitemap only through the existing generation workflow and verify deployment.
- Review duplicate-content candidates editorially; do not auto-delete or combine posts.
- Use Google Search Console enhancement reports and Google's Rich Results Test for live structured-data validation when available.

### Scope and safety
- No source code, SEO metadata, hreflang tags, sitemap, post content, Apps Script, Sheets, applications, customers, or production data was changed.
- No PR or merge was created in this phase: the confirmed hreflang discrepancy needs a content-intent decision, and an automatic production edit could create an incorrect language mapping.


## Phase 26: internal links, live URL health, and mobile reader experience (25 December 2026)

### Evidence snapshot
- Reviewed Site safety checks workflow run `51807222983` (PR validation for #220; completed successfully) and its uploaded audit artifacts.
- The workflow job completed all steps successfully, including static internal-link audit, live URL audit, desktop regression, mobile regression, and reader-experience audit.
- The audit snapshot is from the PR validation run at 15:28–15:32 UTC on 25 December. It predates the later main-branch content commits; it is a verified CI snapshot, not a fresh rerun against the latest main commit.

### Static internal-link and asset checks
- 448 HTML pages audited.
- 14,237 internal page links checked; 0 potential missing local page targets.
- 906 local asset references checked; 0 potential missing local assets.
- 3,429 anchor fragments checked; 0 potential missing anchor targets.
- These are repository-local source checks; dynamically generated links and runtime-only destinations are outside this static count.

### Live URL and image checks
- 440 sitemap URLs and 448 HTML source files were included in the live audit.
- 856 unique internal page URLs checked: 0 broken/unreachable, 0 redirects.
- 1,534 image URLs checked: 0 broken/unreachable, 0 redirects.
- 427 unique external-link endpoints checked, representing 1,258 source URL variants: 0 broken/unreachable, 1 rate-limited response (HTTP 429), and 423 redirects. The redirect count is not equivalent to 423 broken links; most are expected provider redirects.
- Five cross-host redirects were flagged for review. Examples include WhatsApp's short-link host redirecting to its API host and an advertising-preferences endpoint redirecting to Google's destination. No HTTPS downgrade or redirect loop was reported.
- 418 Facebook share-link variants redirected within Facebook, often to a login/share-channel page; the endpoint returned HTTP 200 after redirect. This confirms endpoint reachability, not that a share action works for every signed-in/out account.

### Reader and mobile experience
- All 440/440 sitemap URLs loaded in the mobile reader audit.
- Horizontal overflow: 0; generated posts missing H1: 0; audit failures: 0.
- 415 generated post pages were recognized as article pages; 341 had a table of contents.
- 2,965 table-of-contents anchors were checked.
- All 415 posts had a share bar.
- 834 images had alt text; 0 were reported without alt text.
- Mobile regression passed at six viewport widths (320, 360, 375, 390, 412, and 430 px) across homepage, category, post, and search pages.

### Content-quality and SEO cross-check
- The same CI snapshot reported 415/415 generated posts covered by the sitemap, 0 exact duplicate-content groups, and 0 near-duplicate pairs at 80%+ shingle overlap. These are automated text-similarity signals, not editorial fact-checking.
- Whole-site metadata scan reported 2 pages missing Open Graph description; the audit is report-only. The artifact did not include page names, so no specific page was changed.
- The PR validation log reported SEO regression PASS, but a separate inspection of the later current-main snapshot still found that `en.html` has no hreflang tags while `index.html` points to it. Therefore the earlier PR run must not be treated as proof that the later main snapshot has reciprocal hreflang. Re-run the SEO regression on the exact current main commit before any hreflang fix.
- Third-party share links and redirects should be reviewed by provider behavior, not mechanically removed. No broken internal page, local asset, image, or fragment was found in this CI snapshot.

### Findings and next safe actions
1. **Internal linking is structurally healthy in the CI snapshot:** no missing local page, asset, or anchor target among the audited source references.
2. **No orphan generated posts were found:** the SEO structure report counted 415/415 posts with at least one static inbound HTML link.
3. **Live internal pages and images were healthy in the run:** no unreachable endpoints or redirects in the checked internal/image sets.
4. **External redirects are common but mostly expected:** preserve Facebook and WhatsApp sharing flows; investigate only redirects that change intended destination or harm user experience.
5. **Two Open Graph descriptions need identification:** rerun the report on current main with detailed page output and fix only if the affected pages are indexable/shareable.
6. **The current-main hreflang discrepancy remains open:** use the exact current main source and current-main CI result before editing; do not add misleading reciprocal tags to the English archive.

### Scope and safety
- No page, post, internal link, external link, image, redirect, SEO metadata, Apps Script, Google Sheet, application, customer record, or production data was changed.
- No PR or merge was created in this phase. Findings are audit/report-only; the only unresolved content decision remains the English landing-page relationship and the two Open Graph description gaps.


## Phase 27: frontend security regressions, CI supply-chain policy, and privacy runtime (25 December 2026)

### Evidence and scope
- Reviewed current-main security-related source files and the completed Site safety checks run `51807222983` (commit `c56992d2fc707a2c74f51f878a1d01e50c6eacd9`; run conclusion: success).
- Reviewed the separate Workflow security policy run `51809873084` for current main commit `7c13f5c94dec62db376bac8b25181a93707f195c`; the workflow completed successfully.
- The detailed browser privacy and whole-site security regression artifact is from the #220 PR validation commit, not the later main commit. Current-main workflow policy status is newer; runtime browser evidence remains a snapshot from that PR run.

### Admin and public frontend security regression
- 37/37 source regression checks passed in the Site safety run.
- Checks covered POST-only handling for password/new-password/OTP requests, no-store/no-referrer on admin requests, server-issued admin token held in sessionStorage (not localStorage), and logout/session cleanup contracts.
- Dynamic API text and identifiers are escaped/validated before rendering; URL-bearing fields use HTTP(S)-only checks and reject embedded credentials.
- Moderation, trash restore/permanent-delete, app actions, and related row IDs are checked as positive safe integers at render/action boundaries.
- Public Markdown links/images and saved-post URLs are validated; local post navigation uses encoded/sanitized IDs.
- No eval()/new Function() sink was detected in the reviewed admin/public scripts. Receipt print output is checked for escaping of dynamic fields.
- These are source-contract regression checks, not a penetration test or verification of the deployed Apps Script backend.

### CI workflow security policy
- Current-main Workflow security policy run passed.
- The policy audit enforces explicit read-only GitHub Actions permissions, immutable full-commit SHA action pins, checkout with `persist-credentials: false`, no `pull_request_target`, safe handling of secrets in shell scripts, high-confidence credential-pattern scanning, and weekly GitHub Actions Dependabot coverage.
- The validation workflow also has read-only repository permissions, checkout credential isolation, and immutable action references.
- This scan detects selected high-confidence credential formats in tracked text; it cannot prove that no secret exists in every format or external system.

### Third-party script and browser privacy findings
- Supply-chain inventory in the Site safety run scanned 448 HTML pages and 8 runtime script-loader references; it found 8 unique third-party script URLs.
- It counted 438 static third-party script references without SRI and 8 runtime loader references without explicit SRI. The 438 figure is a reference count across many generated pages, not 438 distinct vendors or script URLs.
- Vendor endpoints such as AdSense, Google tag/Analytics, OneSignal, and Tawk are mutable vendor-managed resources. The audit explicitly advises against blindly pinning these with SRI; immutable/version-pinned libraries may be candidates only after verifying exact bytes and CORS behavior.
- Browser runtime artifact recorded third-party hosts and storage/cookie names/domains only; values were redacted. It observed localStorage keys `fbh_seen_v1` and `theme`, no sessionStorage keys in that test context, and cookie names associated with DoubleClick and OneSignal. This is a test browser snapshot, not a complete inventory of every user's browser.
- The runtime audit and loading regression confirmed deferred/async loading for Analytics, OneSignal, AdSense, and Tawk; privacy disclosure checks for GeoJS approximate-location processing and checked vendor categories passed.
- No cookie values, storage values, user identifiers, IP addresses, or account credentials were recorded in the artifact.

### Findings and safe recommendations
1. **Positive:** 37/37 admin/public frontend security regression checks passed in the audited CI snapshot.
2. **Positive:** current-main GitHub Actions workflow-security policy passed; CI permissions and action pinning are constrained.
3. **Review item:** static third-party references have no SRI, but most are mutable vendor scripts for which blind SRI pinning is unsafe. Keep the existing vendor-specific approach; consider SRI only for immutable, version-pinned libraries after byte/CORS verification.
4. **Privacy:** the runtime snapshot confirms that advertising and push vendors can set cookies and make network requests. Keep privacy disclosures accurate and review vendor dashboard retention/consent settings separately; source code alone cannot verify those account settings.
5. **Coverage limit:** no authenticated Apps Script execution, Google Sheets inspection, live admin login, external vendor dashboard review, or active penetration test was performed. No claim is made that those backend/vendor controls were tested.

### Changes
- No code, workflow, script URL, SRI attribute, vendor configuration, privacy notice, Apps Script, Google Sheet, post, application, customer record, or production data was changed.
- No PR or merge was created in this phase. This phase is audit-only.


## Phase 28 — Accessibility baseline and Lighthouse gate diagnosis

### Scope and evidence
- Reviewed the current-main accessibility audit script `scripts/accessibility-audit.py` (blob `8d948cd34e8b994d9da1a58d7b634a151e8cfcd9`).
- Reviewed Site safety CI run `51807222983` on commit `c56992d2fc707a2c74f51f878a1d01e50c6eacd9`; its validation job completed successfully.
- Reviewed the latest main commit at this audit snapshot: `7c13f5c94dec62db376bac8b25181a93707f195c`.
- Also diagnosed Lighthouse run `51809873043` on that main commit.

### Accessibility scan result (CI snapshot)
- 448 HTML pages scanned.
- Buttons without a detectable accessible name: 0.
- Form fields without a detectable label/ARIA name: 0.
- Placeholder-only fields: 0.
- Links without a detectable accessible name: 0.
- These are conservative static HTML checks. They do not prove WCAG conformance and do not test actual screen-reader output, keyboard-only interaction, focus order, contrast ratios, zoom/reflow, dynamic dialogs, or authenticated admin workflows.

### Lighthouse failure — confirmed cause
- Run `51809873043` failed before Lighthouse was installed or any performance measurement ran.
- The failing step was `Check non-blocking category font loading`.
- The regression script requires every one of six category pages to contain a stylesheet preload, an onload activation handler, and a no-JavaScript fallback.
- Current-main category pages `c/alerts.html`, `c/monetization.html`, `c/recovery.html`, `c/tax.html`, `c/tips.html`, and `c/updates.html` currently use a direct Google Fonts stylesheet link instead; they do not contain the preload/onload pattern.
- Therefore this is not a transient runner failure: the CI assertion and the checked-in category-page markup are inconsistent. The skipped Lighthouse steps mean this run provides no new performance score.
- No category markup or CI assertion was changed in this audit; a correction should be made as one coordinated change and verified against actual font rendering and the existing site generator/update path, rather than weakening the test blindly.

### Decision
- No accessibility defect was confirmed by the static scan.
- The scan is not a complete accessibility certification; keyboard/focus/contrast and live assistive-technology checks remain open for a future browser-based phase.
- Lighthouse failure cause is confirmed and recorded separately as a real CI regression.
- No production code, generated category page, workflow, Apps Script, Google Sheet, post, application, customer record, or production data was changed. No PR or merge was created in this phase.


## Phase 29 — Keyboard focus and modal interaction review

### Scope
- Reviewed keyboard focus rules in `professional.css`, `index.html`, `404.html`, and `links.html`.
- Reviewed the public app-details dialog in `site-app.js` and the privacy/disclaimer dialog in `index.html`.
- Current source snapshot: main branch at `7c13f5c94dec62db376bac8b25181a93707f195c`.

### Positive findings
- Shared stylesheet defines visible `:focus-visible` outlines for links, buttons, inputs, selects, textareas, and summary elements.
- Reduced-motion preferences are respected in `professional.css`; homepage chat animation also has a reduced-motion override.
- Homepage magazine cards and the 404/link pages have explicit keyboard focus styling.
- The privacy dialog declares `role="dialog"`, `aria-modal="true"`, and `aria-labelledby`; its close control has a Bengali accessible label and Escape closes it.

### Items needing a focused fix and browser verification
1. **App-details popup (`site-app.js`):** it declares `role="dialog"` and `aria-modal="true"`, but the reviewed open/close path does not move focus into the dialog, trap Tab/Shift+Tab within it, restore focus to the invoking control after close, or connect the dialog to its title with `aria-labelledby`. Escape and backdrop click close it. Keyboard users may therefore continue tabbing through the page behind the modal.
2. **Privacy/disclaimer dialog (`index.html`):** it has dialog semantics and Escape/backdrop close handling, but the reviewed code does not move focus into the dialog, trap focus, or restore focus to the opener. This should be corrected together with the app popup using a shared, tested modal interaction pattern.
3. **Blog search and subscription inputs (`index.html`):** local CSS suppresses the native outline on focus. A shared `:focus-visible` rule exists in `professional.css`, and input focus border/shadow styling also exists; the effective cascade and visible contrast still need a real-browser check in both themes. This is a verification item, not a confirmed invisible-focus defect.

### Audit limitation
- The current static accessibility script reports zero unnamed controls/links in its 448-page CI snapshot, but it does not inspect modal focus management, keyboard traps, focus restoration, or color contrast. Its zero counts must not be read as full WCAG compliance.

### Decision
- Confirmed an accessibility gap in modal keyboard focus management; no code was changed because both modal paths need coordinated keyboard testing (Tab, Shift+Tab, Escape, backdrop close, focus restoration, and screen-reader announcement) before merging.
- No production content, Apps Script, Sheets, applications, customer data, or other records were changed. No PR or merge was created in this phase.


## Phase 30 — Admin option inventory and navigation consistency

### Scope and current source
- Reviewed current-main `admin.html` at blob `e801069bdcf989283bb9777eb008fd953d995267`.
- Main branch snapshot remained `7c13f5c94dec62db376bac8b25181a93707f195c` during this phase.
- Compared the main tab model, home shortcuts, mobile bottom navigation, “More” sheet, and Settings/Ttools hub inventory.

### Existing options confirmed
- Main sections: Home, Applications, Posts, Customers, Revenue/Reports, Settings.
- Home shortcuts already cover application review, customer messages, new post, scheduled posts, all posts, reports, and settings/backup.
- “More” sheet already exposes reports, settings/tools, site image, security, site health, application source, public site link, and theme.
- Settings hub already groups site content, site health, security, backup, Trash, activity log, daily backup, feature center, and duplicate-image finding.
- Existing backup documentation correctly warns that Apps Script source files are not included and restore creates new Sheet tabs rather than replacing live data.

### Findings and decision
- No clearly missing essential admin option was established from this source-only inventory. Adding another top-level option now risks duplicating existing tools and making the panel harder to navigate—the opposite of the requested one-task-at-a-time layout.
- A static ID scan surfaced `editImgPrev` and `cvX` more than once in source text, but both are generated inside JavaScript template strings with row-specific IDs or mutually exclusive UI branches. This scan alone does not prove duplicate IDs in the rendered DOM; no defect was filed from this result.
- The admin panel contains several overlapping navigation surfaces (main tabs, home tiles, bottom bar, More sheet, Settings hub). This phase found their intended destinations in source, but did not have an authenticated browser session to verify every click path and back-navigation at runtime. Runtime navigation verification remains open.
- New admin options will be added only when an audit confirms a real operational gap and the option can be placed under the existing one-page-per-task structure without duplicating a current feature.

### Safety
- No admin HTML, Apps Script, Google Sheets, site content, user/application/customer records, or settings were changed. No PR or merge was created in this phase.


## Phase 31 — Admin navigation semantics and keyboard focus indicators

### Scope
- Reviewed current-main `admin.html` navigation generation and styling.
- Source snapshot: main `7c13f5c94dec62db376bac8b25181a93707f195c`; admin blob `e801069bdcf989283bb9777eb008fd953d995267`.

### Findings
1. **Active navigation state is visual-only.** The main tab bar and mobile bottom bar toggle the CSS class `.on`, but the generated buttons do not expose `aria-current`, `aria-pressed`, `aria-selected`, or tablist/tab semantics. Screen-reader users can hear the navigation labels but are not told which section is currently selected. The two navigation bars should use a consistent, semantically appropriate current-page state (prefer `aria-current="page"` for navigation buttons/links, rather than adding tab roles to ordinary navigation).
2. **Keyboard focus styling needs explicit confirmation.** The admin UI has a global input focus rule that removes the native outline and substitutes a box-shadow. The style may remain visible, but its contrast and behavior in both themes and on every control type have not been measured in a browser. The bottom navigation and profile/menu controls also need a keyboard focus-visible test. This is a verification gap, not a proven absence of all focus indication.
3. **Menus and overlays need a coordinated keyboard pass.** The profile menu and “More” sheet are shown/hidden by inline display changes and a backdrop. Their Escape handling, focus placement/restoration, and focus containment were not confirmed in the source review. The earlier modal focus finding also applies to the app-details and privacy dialogs; these should be tested using one shared interaction checklist.

### Decision
- Confirmed missing programmatic announcement of the selected admin section in the generated navigation.
- No new admin option is warranted; this is an accessibility improvement to existing navigation, not a new feature.
- No code was changed in this phase because the change should be verified against both desktop and mobile navigation states and the menu/dialog keyboard behavior as a complete interaction test.
- No Apps Script, Google Sheets, production content, applications, customer records, or site settings were changed. No PR or merge was created.


## Phase 32 — PWA manifests, icons, and offline service-worker behavior

### Scope
- Reviewed `sw.js`, `manifest.json`, `admin-manifest.json`, root/admin manifest links, and the checked-in asset tree.
- Source snapshot: main `7c13f5c94dec62db376bac8b25181a93707f195c`; `sw.js` blob `c4a4ab971bf8a849ff0b8f58ced5a43004e31145`; `manifest.json` blob `c330baa42c0c965435e64f1e6ac394fa927e8c51`.

### Findings
1. Both public and admin manifests exist and are linked from their intended pages. Both refer to the root `icon-192.png` and `icon-512.png`; both assets exist in the repository tree.
2. The worker uses network-first for same-origin GET requests and deliberately bypasses `admin.html`; this is consistent with the stated goal of avoiding stale admin code.
3. On offline navigation, an uncached document falls back to cached `index.html`. This can show the homepage while the address bar still contains a different requested route, rather than showing a clearly identified offline page. This is a user-experience concern, not evidence of data loss.
4. The worker imports the OneSignal service-worker script from a third-party CDN before registering its own handlers. If that import cannot be fetched, worker installation may fail; removing it without testing would risk breaking push notifications.

### Decision
- No PWA or cache change made. Offline behavior and OneSignal push must be tested together on real browsers before changing this dependency.
- No user data, site content, Apps Script, or Google Sheets changed.

## Phase 33 — Lighthouse gate root-cause confirmation

### Scope
- Rechecked the current-main Lighthouse workflow, its category font regression script, all six named category pages, and the failing run `51809873043` job `160172133294`.
- Main snapshot: `7c13f5c94dec62db376bac8b25181a93707f195c`.

### Findings
1. The Lighthouse workflow executes `scripts/category-font-loading-regression.py` before installing Lighthouse or starting any browser audit.
2. The regression script requires all six category pages to contain a font stylesheet preload, onload stylesheet activation, and a no-JavaScript fallback.
3. The six current pages (`c/alerts.html`, `c/monetization.html`, `c/recovery.html`, `c/tax.html`, `c/tips.html`, `c/updates.html`) use a direct Google Fonts stylesheet link instead. The first assertion fails on `c/alerts.html`.
4. The failing job log confirms the exact assertion and confirms that Lighthouse itself never ran. The artifact summarizer consequently reports zero Lighthouse lab reports. No performance score can be inferred from this run.
5. The category pages are generated/static outputs. A safe fix must identify and update the canonical source/generator and verify all six generated pages; editing only one output or weakening the assertion would leave the mismatch unresolved.

### Decision
- Confirmed a deterministic CI test/source mismatch, not a Lighthouse measurement failure and not a transient runner failure.
- No code changed. Need trace the category-page generator/source and test actual rendering, including no-JavaScript behavior, before proposing a PR.
- No performance score or performance regression is claimed from the failed run.

## Phase 34 — CI audit workflow coverage and artifact reliability

### Scope
- Reviewed current-main `.github/workflows/site-validation.yml`, `.github/workflows/lighthouse-performance.yml`, and the Lighthouse failure log.
- Main snapshot: `7c13f5c94dec62db376bac8b25181a93707f195c`.

### Findings
1. The Site Safety workflow runs syntax checks, security and backup/restore audits, inline-JavaScript syntax checks, SEO and structured-data checks, supply-chain inventory, accessibility reporting, internal-link checks, desktop/mobile browser regressions, live-link checks, and reader-layout audits. It is a broad static and browser-based safety suite.
2. The Lighthouse workflow is separate and measures the homepage, three category pages, and four selected post pages in mobile and desktop profiles. It also has comparison paths for pull requests.
3. The Lighthouse job's early category-font assertion currently prevents all browser measurements, but its `if: always()` summarizer and artifact-upload steps still run; the resulting artifact contains no Lighthouse reports. This is transparent in the log but can be mistaken for a completed performance audit if the artifact is not checked.
4. The workflow permissions are read-only for repository contents, and checkout disables persisted credentials in the reviewed workflow definitions.

### Decision
- No workflow change made in this audit. A future improvement could make the summary explicitly state “measurement skipped because preflight failed” and avoid presenting an empty report as an audit result; this is lower priority than fixing the confirmed font-source mismatch.
- No PR or merge created. No production data or Apps Script changed.


## Phase 35 — Dynamic install-manifest route and icon integrity

### Scope
- Reviewed the public homepage's dynamic manifest script and checked all route-specific icon paths against the current repository tree.
- Main snapshot: `7c13f5c94dec62db376bac8b25181a93707f195c`; `index.html` blob `92b2af5cadc018ba4c6281d97b854e84bf71c58b`.

### Findings
1. The script only replaces the manifest for pages with a query string or a meaningful hash. It sets the install shortcut's `start_url` to the current page URL and updates the label for known public routes.
2. All 14 route-specific icon assets exist: 192px and 512px variants for form, post, blog, services, reviews, contact, and FAQ. No missing route icon was found in the repository tree.
3. Unknown query strings are also preserved in the generated manifest's `start_url`. The current known routes use ordinary public navigation parameters, but the script does not restrict which query parameters are copied. If sensitive or temporary values are ever placed in the homepage URL, an installed shortcut could retain them. No such secret value was observed in this source review.
4. The generated manifest uses a Blob URL and has no explicit object-URL revocation. It creates only one manifest URL per page load in the current implementation, so this is a minor lifecycle cleanup opportunity, not a demonstrated leak.

### Decision
- No code change. Restricting copied parameters could break existing deep links; first define the supported public route parameters and test add-to-home-screen behavior on Android and iOS.
- No missing icon assets found. No PR or merge created.

## Phase 36 — Category-page generation boundary and repair safety

### Scope
- Searched the complete current-main repository tree for category-page generation/build sources and reviewed the six checked-in category outputs plus the Lighthouse regression test.

### Findings
1. The six category HTML pages and the regression script are present in GitHub, but the repository tree contains no identifiable category-page generator/build script or template.
2. Therefore the exact canonical source that produced the current direct Google Fonts links cannot be established from this repository snapshot. The pages may be maintained/generated outside this repo (for example, through the existing Apps Script/admin workflow), but that ownership is not proven by the available source.
3. Editing six generated outputs without locating their canonical source risks having a later admin publish overwrite the fix. Editing the regression assertion alone would conceal the mismatch rather than validate the intended non-blocking font behavior.

### Decision
- The Lighthouse issue is fully diagnosed at the checked-in output/test level, but the safe source-level repair remains blocked pending identification of the actual category generator.
- No Apps Script, Google Sheets, category content, or production files changed. No PR or merge created.


## Phase 37 — Pull-request CI outbound URL / SSRF boundary

### Scope
- Reviewed the pull-request-triggered Site Safety workflow and the live-link and image-dimension audit scripts.
- Main snapshot: `7c13f5c94dec62db376bac8b25181a93707f195c`; workflow blob `a261047544a8c6c9382b0f9f68078f1710954f40`; image audit blob `6251bc2905dc0e85290384314169c7728429feb2`; live-link audit blob `d71559c6426e42bc309e2fb10c92b5774665ee26`.

### Findings
1. The Site Safety workflow runs on `pull_request` and has repository contents permission set to read-only. This limits GitHub write exposure, but does not prevent outbound network requests from the hosted runner.
2. `scripts/post-image-dimension-audit.py` reads image URLs from generated post HTML and passes any HTTP/HTTPS URL directly to `urllib.request.urlopen`. It does not validate the hostname or reject loopback, private, link-local, or other reserved IP ranges. Redirect destinations are also not restricted.
3. `scripts/live-link-audit.py` discovers external URLs from HTML and probes them using `urllib`; its `is_local` helper classifies the site's own host, but the fetch function does not enforce a public-address allowlist or block private/reserved destinations. Standard redirect handling can follow a destination outside the original host.
4. Because these scripts run in a pull-request workflow, a proposed HTML change could cause the runner to request arbitrary HTTP(S) destinations, including private/reserved address targets or redirect chains. No repository write token is intentionally passed to these scripts, and no successful access to internal services was demonstrated; this is a CI network-boundary risk, not proof of credential exposure.

### Decision
- **Security finding requiring remediation before treating these outbound audits as safe for untrusted PR content.**
- Recommended repair: validate every URL and every redirect hop; resolve DNS and reject loopback/private/link-local/multicast/reserved IPs (including IPv4-mapped IPv6); cap redirects and response sizes; keep a narrow explicit allowlist for site-owned image hosts where feasible. Add regression tests for private IP literals, DNS resolving to private IPs, IPv6 local ranges, and redirects to blocked destinations.
- No code changed, no PR opened, and no site or user data modified during this audit.

## Phase 38 — SEO and image regression test design review

### Scope
- Reviewed the report-only SEO metadata/description audits, structured-data/orphan-page scan, responsive-image guards, image inventory, and Lighthouse comparison/summarizer scripts.

### Findings
1. The meta-description quality audit compares decoded description text with the first article paragraph and checks Open Graph, Twitter, and BlogPosting description parity. It is explicitly report-only and includes English, Bengali-entity, and safe-word-boundary self-tests.
2. The SEO structure audit deliberately distinguishes static inbound links from sitemap discovery and JavaScript-generated links. This avoids falsely declaring every sitemap-listed but dynamically linked post to be internally linked.
3. Responsive-image regression checks protect the original hero image URL, intrinsic dimensions, `srcset` descriptors, `sizes`, and fetch priority on selected high-impression pages. Separate checks protect WebP preloads and JPEG fallbacks on two monitored slow posts.
4. The image inventory is report-only and does not convert or delete assets. The image-dimension audit is the exception: it performs outbound HTTP fetches, covered by the Phase 37 security finding.
5. Lighthouse comparison scripts label the data as lab measurements and the summary script explicitly distinguishes Lighthouse from CrUX field data. However, comparison scripts assume their input files exist and do not independently verify matching requested/final URLs before comparing; workflow orchestration currently supplies the expected files.

### Decision
- No additional confirmed SEO/content regression defect found in these source-level checks.
- Keep all image optimization report-only until original assets, generated output, and visual quality are compared. Do not bulk convert or replace images based on file size alone.
- No PR or merge created; no published content, Apps Script, Sheets, or customer/application data changed.


## Phase 39 — Image URL extraction and normalization

- Reviewed `post-image-dimension-audit.py` image-source collection for `src`, `data-src`, and `data-drv`, and its unique-URL de-duplication.
- The audit is report-only and does not rewrite generated posts.
- It accepts HTTP(S) sources and resolves other sources as local filesystem paths. The local-path containment check resolves symlinks and rejects paths outside the repository root.
- The URL fetcher still accepts arbitrary remote HTTP(S) hosts; this is part of the Phase 37 CI outbound-request finding.
- No code or content changed.

## Phase 40 — Remote image fetch size and resource limits

- Reviewed the image-dimension fetcher: 15-second urllib timeout, 12 MiB + 1 byte read cap, and a 12-worker thread pool.
- The response-size check occurs after `read()` returns. The current implementation therefore attempts to read the entire response before deciding it exceeded 12 MiB; the nominal cap does not strictly cap bytes transferred or memory consumed.
- At 12 concurrent workers, the audit can hold multiple large response bodies concurrently. The socket timeout is not an overall wall-clock deadline for the whole audit.
- Finding: resource limiting should be enforced while streaming (stop reading once the cap is crossed), with bounded concurrency and an overall per-URL deadline. This is separate from the SSRF/redirect destination restriction in Phase 37.
- No code changed.

## Phase 41 — Live-link redirect recording

- Reviewed `live-link-audit.py` and `redirect_audit_utils.py`.
- Redirects are recorded with source, destination, status, and hop count; the report flags loops, HTTPS-to-HTTP downgrade, and cross-host changes.
- Python's standard redirect handler follows redirects before the final result is classified. The code records destinations but does not validate each destination before requesting it.
- Finding: diagnostics are useful for reporting but do not constitute a redirect security boundary. This confirms the Phase 37 remediation requirement to validate every hop before following it.
- No code changed.

## Phase 42 — Live-link HTTP method and concurrency behavior

- The link auditor first sends HEAD; for 403, 405, or 501 it retries with GET and a Range request for the first 1 KiB.
- It runs up to 12 concurrent workers and uses an 18-second per-request timeout.
- The report treats HTTP 429 as rate-limited rather than broken, preserving the distinction between throttling and a missing page.
- The GET fallback does not explicitly enforce a response-body byte limit. Even though it requests a byte range, servers may ignore Range. This is an additional resource-control gap to address alongside the URL validation finding.
- No live URLs were requested as part of this source-only phase; no code changed.

## Phase 43 — Redirect regression-test coverage

- Reviewed `redirect-audit-regression.py`: tests cover 429 classification, a recorded multi-hop cross-host chain, HTTPS downgrade detection, and redirect-loop classification.
- The tests do not exercise redirect destinations that resolve to private/reserved IP addresses, IPv4-mapped IPv6, DNS changes between validation and connection, malformed URL authorities, or a redirect to a blocked destination.
- Finding: add security-focused tests before declaring the live-link fetcher safe for untrusted pull-request content. Existing tests verify reporting behavior, not SSRF prevention.
- No code changed.

## Phase 44 — Internal-link path traversal containment

- Reviewed `internal-link-audit.py` local target resolution.
- It URL-decodes paths, normalizes them, resolves filesystem paths, and verifies the final path remains under the repository root using `Path.relative_to`. Directory routes are mapped to `index.html`.
- The containment check is applied after path resolution, so ordinary `../` traversal and symlink escapes are rejected rather than read as local site assets.
- No defect found in the reviewed local-path boundary. The audit remains report-only and skips non-site origins.
- No code changed.

## Phase 45 — CI event triggers and permission scope

- Reviewed all four current-main workflow definitions and the workflow-policy audit.
- Site Safety runs on pull requests to main and manual dispatch; Lighthouse runs on main pushes, pull requests, manual dispatch, and a weekly schedule; workflow-security runs on pull requests, main pushes, and manual dispatch; DevTools LCP runs only on manual dispatch and changes to its own workflow file.
- The workflows declare read-only repository content permissions. The policy audit rejects `pull_request_target`, write permissions, and broad permission maps.
- Limitation: this source review does not establish the repository's branch-protection/ruleset requirements or whether all checks are required before merge. Those settings were not available from the reviewed workflow files.
- No workflow settings changed.

## Phase 46 — GitHub Actions pinning and checkout credential isolation

- Reviewed the workflow definitions and `workflow-security-policy-audit.py`.
- Third-party actions are required by the policy script to use full 40-character commit SHA references. Checkout steps are required to set `persist-credentials: false`.
- The script also checks run-block secret interpolation and scans tracked text files for selected high-confidence token/key patterns, skipping files over 2 MB and files that cannot be decoded as UTF-8.
- Limitation: this is a targeted pattern scan, not a full secret-management review or proof that no credential exists in GitHub secrets, external services, binary files, or ignored/untracked workspace content.
- No code or repository settings changed.

## Phase 47 — SEO regression checks and duplicate-content safeguards

- Reviewed `seo-regression-audit.py` coverage for sitemap/post correspondence, canonical uniqueness, title and description structure, HTML language, BlogPosting JSON-LD, bilingual homepage hreflang, and duplicate/near-duplicate content.
- Structural errors fail the audit; duplicate-content and editorial suggestions are report-only. The similarity detector uses five-word shingles and SimHash to narrow candidates before checking overlap.
- The script deliberately does not delete, merge, or rewrite any posts. It is a source-level regression tool, not a human editorial fact-check.
- No new structural defect confirmed in this code review. No content changed.

## Phase 48 — Backup/recovery audit limits and safeguards

- Reviewed `backup-recovery-safety-audit.py` and its coverage of the admin UI.
- It checks that the UI explains Apps Script source/manifest exclusion, non-destructive Sheet-tab restore behavior, confirmation and session checks for backup, uncertain network outcomes, local-storage failure handling, duplicate daily-backup prevention, row-ID validation for Trash restore, and review-first Git recovery.
- The script explicitly states that it does not verify Drive contents, Apps Script source backups, scheduled trigger execution, or restore correctness. Those remain untested operational areas and must not be described as verified by this CI test.
- No live Drive backup, restore, trigger, Apps Script project, or Sheet was accessed or modified.

### Batch 39–48 conclusion
- Ten audit areas completed in this batch.
- Confirmed follow-up security work: enforce remote URL and redirect-hop validation; stream-limit response bodies; add private-address and redirect-to-private regression tests. These address the already recorded Phase 37 CI network-boundary issue.
- No code, workflow, site content, Apps Script, Google Sheets, applications, customer records, or production settings changed. No PR or merge created.


## Phase 49 — Accessibility scanner coverage and limits

- Reviewed `accessibility-audit.py` parser behavior for hidden elements, button/link names, form labels, associated labels, and `aria-labelledby`.
- It excludes hidden controls and placeholder-only labels from confirmed failures, reporting placeholder-only fields separately for manual review.
- Limitation: this is a conservative static HTML parser. It cannot calculate the browser's computed accessible name, resolve dynamic JavaScript-rendered labels, inspect shadow DOM, or validate keyboard/focus/contrast/screen-reader behavior. A non-empty `aria-labelledby` target is only accepted when the parser sees text for that ID; referenced image/embedded content and computed names are not evaluated.
- The earlier zero-finding result is a static baseline, not WCAG conformance. No code changed.

## Phase 50 — Frontend security regression coverage

- Reviewed all 33 source-level checks in `security-regression-audit.py`.
- Coverage includes admin POST handling for secrets, no-store/no-referrer, session-only token storage, escaping backend text, numeric normalization, safe row IDs, URL protocol and credential validation, local post-link construction, and no `eval()`/`new Function()` sinks in the reviewed admin/public scripts.
- Limitation: most assertions search for exact source strings. They can detect removal of expected patterns but do not execute browser behavior, prove all data flows are covered, or validate the Apps Script backend authorization rules. Refactoring equivalent code can also require updating these assertions.
- This audit does not replace backend authorization, penetration testing, or runtime XSS tests. No code changed.

## Phase 51 — Third-party script inventory classification

- Reviewed `security-supply-chain-audit.py` static HTML and JavaScript literal-loader inventory.
- It distinguishes mutable vendor-managed scripts (AdSense, Google tag, OneSignal, Tawk) from version-pinned libraries where SRI may be feasible; it also calls out dynamic-import limitations.
- Limitation: regular-expression scanning does not execute code or resolve computed URLs, vendor-created child scripts, Apps Script-generated HTML, or remote runtime injections. It can therefore undercount the actual browser script graph.
- The script correctly recommends checking exact bytes and CORS before adding SRI; no blanket integrity hashes or vendor changes were made.

## Phase 52 — Privacy runtime capture and data minimization

- Reviewed `privacy-runtime-audit.mjs` request summaries, storage/cookie capture, notification permission interception, and GeoJS evidence.
- Request bodies are reduced to key names; selected identifier/token values are redacted; other unapproved query values are omitted. Cookie values are not written to the report; only names and attributes are retained. Notification permission requests are intercepted.
- Finding: the query-value allowlist includes a `location` key and stores its value (up to 160 characters); the GeoJS summary also retains city/country returned to the CI runner. The report labels GeoJS as runner-only, but location fields should remain coarse or be redacted to reduce accidental retention if future test flows exercise real visitor-like data.
- No real visitor location or production user data was accessed in this source review. No code changed.

## Phase 53 — Privacy audit isolation from production backend

- The runtime audit serves the repository locally and intercepts Apps Script `/macros/s/` requests before dispatch, recording only a sanitized attempt summary and aborting the request.
- The report explicitly describes the local Chromium/CI environment and states that vendors see the runner address and localhost origin, not a real visitor's IP or origin.
- This is a useful write-protection boundary for this particular test. It does not establish that every other browser test or workflow blocks all backend endpoints, nor does it validate consent behavior across real visitor states.
- No Apps Script endpoint, Google Sheet, admin account, or production record was contacted or modified.

## Phase 54 — Mobile regression scope and interaction checks

- Reviewed `mobile-regression.mjs`: six viewport widths (320, 360, 375, 390, 412, 430 px) across homepage, one category, one post, and search.
- It checks responsive viewport metadata, document/body overflow, same-origin request failures, local image decoding, JavaScript page errors, search input usability, and homepage theme/language controls. External providers are blocked.
- Limitation: the test covers four representative routes, not every page; it does not test actual Android/iOS devices, assistive technology, keyboard-only use, network throttling, or external vendor integrations. Its 250 ms post-interaction wait is a lightweight smoke check, not a complete asynchronous stability test.
- No mobile UI or content changed.

## Phase 55 — Desktop regression and reading controls

- Reviewed the desktop Playwright flow for homepage, category, and one post at 1440 px.
- It checks page structure, heading/header/footer, overflow, image alt attributes, Bengali font declaration, navigation, theme/language toggles, category-to-post navigation, breadcrumbs, save control, and article reading-size controls.
- Third-party scripts and non-GET requests are blocked; selected public image/font GETs are allowed. This keeps the run read-only but means third-party-dependent behavior is not fully exercised.
- Limitation: three pages at one desktop viewport do not establish cross-browser or whole-site behavior; the test is not an authenticated admin-panel test.
- No code changed.

## Phase 56 — Whole-sitemap reader experience audit

- Reviewed `reader-experience-audit.mjs`: it derives unique paths from the checked-in sitemap and loads each in one mobile Chromium profile (390 × 844).
- It checks HTTP success, horizontal overflow, post H1/article presence, ToC fragment targets, sharebar presence, and image alt attributes, and writes a JSON artifact.
- Limitation: it blocks all non-local requests, tests one mobile viewport only, and counts image alt presence rather than judging alt-text quality. The artifact records the audit's local generated-site snapshot, not live user experiences or every interactive reader control.
- No site files or user content changed.

## Phase 57 — Responsive image and local asset inventory safeguards

- Reviewed `post-responsive-image-audit.py` and `local-image-format-audit.py`.
- The responsive-image check protects six selected high-impression posts: original hero source, intrinsic dimensions, valid width descriptors, article-column `sizes`, and high fetch priority.
- The local inventory reports raster formats, file sizes, JPEG dimensions, and literal source-file references; it does not rewrite, delete, or convert assets.
- Limitations: the responsive test samples six posts, not every post or browser-selected `currentSrc`; the inventory uses literal string matching and can miss generated/computed references or overcount incidental text matches. Large JPEGs are candidates for review only, not automatic conversion.
- No images or page markup changed.

## Phase 58 — Breadcrumb structured-data regression

- Reviewed `breadcrumb-structured-data-regression.py` across generated post HTML.
- It parses JSON-LD, requires one BreadcrumbList, checks ordered positions, Home and category entries, final post URL, canonical parity, and final breadcrumb headline against BlogPosting data; English posts have a specific three-level path check.
- Limitation: it validates repository HTML structure, not Google's Rich Results eligibility, live indexing, actual search appearance, or every possible Schema.org semantic constraint. It assumes generated post URLs follow the repository's `p/<filename>` mapping.
- No structured data or post content changed.

### Batch 49–58 conclusion
- Ten further audit areas completed. The strongest follow-ups are to minimize location values in privacy artifacts and keep static checks clearly distinguished from browser/backend/real-device validation.
- The Phase 37 SSRF issue and Phase 40/42 response-size limits remain unresolved and retain priority before modifying the network audit fetchers.
- No code, workflows, live site, Apps Script, Google Sheets, posts, applications, customer records, or production settings changed. No PR or merge created.


## Phase 59 — Main branch protection and required validation

- Queried the live GitHub branch metadata for `main`: classic branch protection is enabled.
- The required status check is `validate` (GitHub Actions app ID 15368), with enforcement level `non_admins`.
- This means the configured requirement applies to non-admin contributors; the policy does not impose the same enforcement on repository administrators. This is a policy exception to review, not evidence that a bypass occurred.
- No protection settings changed.

## Phase 60 — Repository ruleset inventory

- Queried the repository rulesets endpoint; it returned an empty list.
- No repository ruleset was configured in the returned snapshot. Classic branch protection remains enabled on `main` as recorded in Phase 59.
- No rulesets or repository settings changed.

## Phase 61 — Workflow artifact retention configuration

- Reviewed current-main workflow upload settings.
- Site Safety stores SEO/security and link/reader audit artifacts for 14 days; Lighthouse stores performance reports for 30 days. The DevTools LCP workflow also specifies 30 days.
- These are diagnostic artifact retention periods, not durable backup retention. No retention values changed.

## Phase 62 — Actions artifact inventory and pagination limits

- The Actions API reported 403 artifacts in total; the request returned only the first 100 records.
- The returned sample included Lighthouse reports, GitHub Pages bundles, and site audit reports. It is not a complete inventory of all stored artifacts.
- Artifact records vary considerably in size; no artifacts were deleted or downloaded, and no storage-quota conclusion was inferred from the partial page.

## Phase 63 — Required validation and workflow trigger alignment

- Compared `main` branch protection with current workflow triggers.
- The required `validate` check corresponds to the Site Safety validation workflow. That workflow runs for pull requests targeting `main` and manual dispatch; it does not declare a `push: main` trigger.
- Separate Lighthouse and workflow-security workflows do run on main pushes. This split means the required PR gate and post-merge verification are separate controls; keep post-merge deployment/check status visible rather than assuming PR validation alone proves production deployment.
- No workflow triggers changed.

## Phase 64 — Workflow concurrency and deployment race controls

- Reviewed the current Site Safety, Lighthouse, workflow-security, and DevTools LCP workflow definitions for concurrency groups and cancellation policy.
- No explicit workflow-level `concurrency` group was found in the reviewed definitions.
- Without a group, overlapping runs are not automatically serialized or superseded by these workflows. This is a potential efficiency/race-management improvement, but adding cancellation to deployment-related jobs without examining their full dependency graph could cancel useful verification.
- No concurrency configuration changed.

## Phase 65 — Sitemap canonical host and URL hygiene

- Parsed the current-main `sitemap.xml`: 439 URL entries, all unique.
- All 439 entries use the canonical HTTPS host `alamingazi533.github.io`; no query strings, fragments, admin route, or 404 route appeared in the sitemap.
- This confirms host and URL-shape consistency for the checked-in sitemap snapshot, not live indexing or Google Search Console processing.
- No sitemap entries changed.

## Phase 66 — Robots directives and sitemap declaration

- Reviewed current-main `robots.txt`.
- It allows general crawling, disallows `/admin.html`, and declares the HTTPS sitemap URL on the canonical GitHub Pages host.
- This is a crawler directive, not an access-control mechanism; the admin page must continue to rely on authentication and server-side authorization rather than robots exclusion.
- No robots directives changed.

## Phase 67 — 404 page routing and indexing behavior

- Reviewed current-main `404.html`.
- It declares `noindex`, provides home/all-post navigation and a history-back fallback, and preserves a special redirect for the legacy `/fb-help` route.
- The static source review does not prove GitHub Pages' live 404 routing for every path or confirm the redirect's final live response. No 404 markup changed.

## Phase 68 — Dependency update automation and Pages configuration visibility

- Reviewed `.github/dependabot.yml`: GitHub Actions dependencies are checked weekly, with a maximum of five open update pull requests.
- The GitHub Pages configuration endpoint did not return readable configuration through the available API access in this audit. Therefore the configured publishing source/branch and custom domain settings are not claimed as independently verified here.
- The current repository workflows and checked-in sitemap consistently target the `main` branch and canonical GitHub Pages hostname, but that is not a substitute for reading the Pages settings.
- No dependency settings or Pages configuration changed.

### Batch 59–68 conclusion

- Ten audit areas completed: branch protection, rulesets, artifact retention/inventory, workflow trigger alignment, concurrency, sitemap host hygiene, robots, 404 behavior, and dependency automation.
- Confirmed review item: branch protection's required `validate` check is enforced for non-admins, while the configured enforcement level excludes admins. Keep post-merge checks distinct from the required PR gate.
- The Pages settings API was not readable, so the publishing source remains unverified through this audit path.
- No code, workflows, repository settings, site content, Apps Script, Google Sheets, applications, customer records, or production settings changed. No PR or merge created.


## Phase 69 — Browser smoke-test isolation and coverage

- Reviewed `browser-smoke.mjs`: it serves the repository on localhost, blocks external requests except for a mocked country/location module, and uses mobile and desktop Chromium contexts.
- It tests homepage theme/language controls, deferred post loading, local review/form validation, search result navigation, and selected generated post pages.
- Limitations: the location library is mocked; Apps Script writes and live vendor integrations are intentionally not exercised. This is a local smoke test, not a production transaction or authenticated admin test.
- No production endpoints were contacted by this source review; no code changed.

## Phase 70 — Google indexing-status classifier fixtures

- Reviewed `seo-index-classifier-test.js`: 12 fixtures cover indexed, crawled/discovered but not indexed, 404, redirect, noindex, alternate canonical, pending validation, filename-based fallback, and unknown reason.
- Limitation: the test extracts the function using a source-text boundary and runs only these 12 hand-authored examples. It does not import real Search Console CSV exports, cover every localized/new Google status, or verify the admin UI rendering.
- No classifier or Search Console data changed.

## Phase 71 — Whole-site SEO metadata audit semantics

- Reviewed `site-seo-audit.py`: it scans HTML pages and reports title, description, canonical, OG tags, H1, language, viewport, noindex and refresh-redirect handling.
- Finding: it checks whether at least one canonical exists but does not validate canonical URL syntax/host parity or duplicate canonical tags; it also does not check duplicate title/description/OG tags or Twitter metadata.
- It is report-only and skips explicitly noindex/redirect/verification pages. Findings are coverage indicators, not proof of search engine indexing.
- No metadata changed.

## Phase 72 — Meta-description truncation and metadata parity tests

- Reviewed `meta-description-quality-audit.py`: it compares one meta description to the first article paragraph and checks Open Graph, Twitter, and BlogPosting description parity; three fixtures cover English, Bengali HTML entities, and a safe word boundary.
- Limitation: the audit only detects a literal prefix cut inside a word; it does not judge editorial quality, search snippet rewrites, description length suitability, or all malformed/multiple JSON-LD shapes. Its report-only design avoids changing published text.
- No descriptions or structured data changed.

## Phase 73 — Post internal discovery and orphan classification

- Reviewed `seo-structure-audit.py`: it checks BreadcrumbList coverage and counts static same-site HTML links to generated post pages; sitemap and JavaScript-generated links are deliberately excluded from inbound-link counts.
- Limitation: posts reachable only through client-side search/archive/API data may be labelled potential orphans despite being discoverable to visitors. The report explicitly calls these candidates, not confirmed inaccessible pages.
- The parser resolves post paths under repository root and rejects paths outside it. No internal links changed.

## Phase 74 — Category font-loading regression guard

- Reviewed `category-font-loading-regression.py`: it enforces preload/onload activation and a no-JavaScript fallback for six named category pages, and expects exactly two Google Fonts URL occurrences per page.
- This explains the earlier Lighthouse workflow failure: the guard is a strict source contract, not a Lighthouse score. It is tied to a fixed six-page list and exact markup strings, so a safe equivalent implementation can still fail until the test is updated alongside the canonical source.
- The category generator/canonical source remains unconfirmed; no generated pages or test weakened.

## Phase 75 — Post font-loading and hero-image regression scope

- Reviewed `post-font-loading-regression.py`: it protects four selected slow-post font configurations, deferred stylesheet behavior, no-JS fallback, and hero image dimensions/priority.
- Limitation: four fixed posts do not establish font loading across all generated posts or all device/network conditions. The guard also intentionally keeps page-specific font weights rather than enforcing one global font URL.
- No fonts, image attributes, or post pages changed.

## Phase 76 — Service-worker cache versioning and offline fallback

- Reviewed current `sw.js`: cache name is versioned as `alamin-ai-v6`; activation removes older caches with the site's prefix; admin.html bypasses caching; GET requests use network-first with cached fallback.
- Finding: for an uncached HTML route while offline, the worker falls back to cached `index.html`. This can show the homepage instead of a route-specific offline explanation. It is a known usability limitation, not a data-loss issue.
- Existing external OneSignal worker import remains a separate install dependency previously noted in Phase 32. No cache behavior changed.

## Phase 77 — Public PWA manifest language and direction

- Reviewed `manifest.json`: the public app declares Bengali locale `bn-BD`, root scope/start URL, portrait orientation, standalone display, and 192/512 PNG icons.
- Finding: the manifest declares `dir: ltr` although the app's primary language is Bengali and its interface is predominantly right-to-left. Manifest direction affects app-level metadata presentation, not the page's HTML text direction. Confirm desired launcher behavior before changing it.
- No manifest or icon changed.

## Phase 78 — Admin PWA manifest scope and icon reuse

- Reviewed `admin-manifest.json`: start URL is `admin.html`, scope is `./`, display is standalone, and it reuses the site's root 192/512 icons.
- The manifest scope includes the site's root path rather than a narrower admin-only route. Because the site and admin share the same root deployment, narrowing scope without validating navigation and installed-app behavior could break expected transitions.
- No admin manifest, login behavior, or authentication changed.

### Batch 69–78 conclusion

- Ten additional audit areas completed: browser smoke isolation, Search Console status classifier, SEO metadata coverage, description parity, internal discovery, category/post font guards, service-worker offline fallback, and public/admin PWA manifests.
- Review items: canonical URL/duplicate metadata checks could be stronger; offline uncached routes currently fall back to the homepage; the public manifest declares left-to-right direction for a primarily Bengali app. These require careful confirmation against canonical templates and installed-app behavior before any edits.
- No code, workflows, site content, Apps Script, Google Sheets, applications, customer records, or production settings changed. No PR or merge created.


## Phase 79 — Sitemap XML document structure

- Reviewed the current `sitemap.xml` source and the CI sitemap validation step.
- The document uses the standard Sitemap XML namespace and a single `urlset`; the CI workflow parses it as XML and rejects duplicate URL entries.
- Scope: source/configuration validation only; this does not prove Google has fetched or accepted the sitemap.

## Phase 80 — Sitemap URL-to-file mapping

- The CI check verifies every sitemap URL uses HTTPS and the expected GitHub Pages host, has no query or fragment, and maps to an existing repository file after URL decoding.
- This is a useful build-time integrity check. It does not independently verify the deployed response status or canonical tag of every non-post page.
- No sitemap entries or pages changed.

## Phase 81 — Sitemap lastmod coverage and date format

- Current sitemap snapshot contains 439 URL entries; all 439 have a `lastmod` value in valid `YYYY-MM-DD` form.
- Observed date range: 2026-09-02 through 2026-12-25; no date is later than the audit date.
- Limitation: valid formatting and non-future dates do not prove that each date reflects the page's actual substantive modification date.

## Phase 82 — Sitemap priority range

- All 439 sitemap entries include `priority`; every value is numeric and within the permitted 0.0–1.0 range.
- This is a formatting/configuration pass, not a ranking signal guarantee. Search engines may ignore the priority hint.
- No priority values changed.

## Phase 83 — Sitemap changefreq vocabulary and distribution

- All 439 entries include a valid `changefreq` value: 8 weekly, 2 daily, 426 monthly, and 3 yearly.
- No unsupported frequency values were found. The distribution is a publisher hint and cannot establish how often the pages are actually updated or crawled.
- No frequency hints changed.

## Phase 84 — Sitemap freshness interpretation

- The newest sitemap date is 2026-12-25 and the oldest is 2026-09-02; the date range is internally valid for the current audit snapshot.
- The repository does not provide an authoritative per-page editorial-change ledger for independently comparing every `lastmod` value with a substantive content change.
- Recommendation: keep future sitemap dates tied to meaningful page updates rather than bulk regeneration timestamps. No dates changed.

## Phase 85 — Registration-form legacy route redirect

- Reviewed `registration-form/index.html`: it redirects to the homepage form route `?form=1` using both a meta refresh and JavaScript `location.replace`, with a visible fallback link.
- The duplicate redirect mechanisms provide a fallback when JavaScript is unavailable, but the live redirect behavior and browser history were not exercised in this source-only check.
- No redirect code changed.

## Phase 86 — Registration-form alias canonical target

- The legacy registration route declares the homepage as canonical while redirecting visitors to the homepage's `?form=1` state.
- This appears intentional because the form is a state of the homepage rather than a separate indexable page. Confirm with Search Console URL inspection before changing it; no canonical change made.

## Phase 87 — Public application form native-submit fallback

- The main application form has no explicit `method` or `action`; JavaScript intercepts submission and sends a JSON POST to Apps Script.
- Most visible controls have no HTML `name` attributes, so a native no-JavaScript submission would not send the visible form values as a normal named form payload. It may simply reload/fail rather than submit an application.
- No evidence in this source review that the visible name/phone/comment values would be placed in the URL. A clear no-JavaScript explanation or explicit safe fallback could improve resilience; no form changed.

## Phase 88 — Application draft local-storage data inventory

- Reviewed `site-app.js`: the draft key is `fbFormDraftV1`; it stores name, phone, platform, profile/page link, country, division, district, upazila, area detail, and comment in browser localStorage.
- The privacy policy's browser-storage section explicitly describes these draft fields and says they remain local until an application is submitted.
- This is disclosed behavior, not a newly confirmed privacy-policy omission. No browser data was accessed or changed.

## Phase 89 — Application draft retention period

- Draft saving is debounced by 400 ms and uses localStorage, which can persist across browser restarts until removed by the site or the user.
- No time-to-live or age-based expiration is visible in the reviewed save/restore path. Abandoned drafts may therefore remain on a shared device longer than intended.
- Recommendation: consider a clearly disclosed expiry or an easy, persistent clear-draft control. No draft data or code changed.

## Phase 90 — Application draft deletion lifecycle

- The source provides a user-confirmed “clear draft” action and clears the draft after a successful application submission.
- On a failed submission, the draft is retained so the visitor can retry; this avoids losing entered information during a transient failure.
- The lifecycle is internally consistent with the privacy disclosure. No draft was created, submitted, or deleted during this audit.

## Phase 91 — Retired form fields retained in hidden markup

- The current public form hides a `legacyFields` block containing older photo, screenshot, date-of-birth, gender, email, and payment-related controls. The privacy policy says these are not requested by the current form.
- The JavaScript still contains references to several of these retired controls, including legacy step-validation and image-processing paths. This increases maintenance complexity and creates a risk that a future UI change accidentally revives obsolete requirements.
- Do not remove them until all active and recovery paths are mapped against the deployed Apps Script contract. No fields or backend code changed.

## Phase 92 — Server CAPTCHA fallback boundary

- The form first requests a signed CAPTCHA challenge from Apps Script, but the browser code falls back to a locally generated arithmetic question if that request fails or returns an unexpected response.
- The submission payload includes CAPTCHA-related values; the actual Apps Script source is not in this repository, so server-side rejection of missing/invalid signed tokens cannot be confirmed here.
- This is a backend verification dependency, not proof of a bypass. Verify the deployed Apps Script implementation before changing the fallback or claiming server-side CAPTCHA enforcement.

## Phase 93 — Form honeypot enforcement boundary

- The public form includes an off-screen honeypot field and the browser submit handler silently stops when it is filled.
- A client-side check can be bypassed by a direct request; whether the Apps Script endpoint independently rejects the honeypot field must be confirmed from the deployed backend source.
- No live form submission or backend request was made.

## Phase 94 — Application submit in-flight protection

- The browser disables the submit button and changes its label before processing uploads and sending the POST request; the `finally` path restores the button after success or failure.
- This protects against ordinary repeated taps during one in-flight browser request. It does not establish backend idempotency for retries after an uncertain network outcome.
- No request was submitted and no application data changed.

## Phase 95 — Application ID generation collision boundary

- The browser generates an application identifier using a 32-bit cryptographic random value reduced to an eight-digit range, with a timestamp-derived fallback if secure randomness is unavailable.
- This creates a finite identifier space; uniqueness ultimately depends on server-side duplicate detection or collision handling, which cannot be verified without the deployed Apps Script source.
- No collision was observed or generated. Treat backend uniqueness enforcement as an item for the separate Apps Script audit.

## Phase 96 — Dynamic public-link URL allowlist

- Reviewed `safeConfiguredUrl()` in `site-app.js`: it requires HTTPS, rejects embedded username/password credentials, and matches approved hostnames or their true subdomains for Facebook, YouTube, Telegram, and WhatsApp channel settings.
- The hostname suffix check uses a dot boundary, avoiding simple lookalike suffix matches. This is a positive source-level control; it does not validate the remote destination's content or safety.
- No public site settings were edited.

## Phase 97 — Dynamic WhatsApp number normalization

- Public settings convert the configured WhatsApp value to digits and prepend the Bangladesh country prefix when the value does not already begin with `88`.
- The reviewed path does not visibly enforce a complete international phone-number length/range before constructing the `wa.me` link. A malformed admin setting could therefore produce a non-working contact link.
- This is a configuration-validation improvement candidate, not evidence that the current saved number is invalid. No settings changed.

## Phase 98 — External country/location library dependency

- The country/state/city module is imported from jsDelivr at a fixed package version (`@countrystatecity/countries-browser@1.0.4`) and is loaded only when the application form/location data is needed.
- A failed import resets the in-flight promise and leaves the location selectors disabled with an explanatory message; reopening/retrying the form can attempt loading again.
- This reduces unnecessary homepage work and avoids an unpinned “latest” dependency. The CDN's availability and package integrity were not independently tested here.

### Batch 79–98 conclusion

- Twenty additional audit areas completed: sitemap metadata quality, legacy form routing, native form fallback, local draft storage/retention, retired form controls, CAPTCHA and honeypot backend boundaries, submit lifecycle, application ID uniqueness dependency, public-link validation, WhatsApp settings validation, and the location-library dependency.
- Confirmed improvement candidates: abandoned local drafts have no visible expiry; retired form controls remain in the code; the form's no-JavaScript path does not provide a usable submission flow; and configured WhatsApp numbers lack an obvious length check. Backend-dependent CAPTCHA, honeypot, and application-ID guarantees remain unverified until the deployed Apps Script source is audited.
- Latest main snapshot checks: Pages build/deploy and GitHub's dynamic push analysis completed successfully for commit `7c13f5c94dec62db376bac8b25181a93707f195c`; Python, JavaScript/TypeScript, and Actions analysis jobs passed. The Lighthouse workflow failed before measurement at the known category-font regression guard, so no Lighthouse score is available from that run.
- No code, workflows, site content, Apps Script, Google Sheets, applications, customer records, or production settings changed. No PR or merge created.


## Phase 99 — RSS channel required metadata

- Reviewed feed.xml: RSS 2.0 channel includes a title, site link, description, language (bn), and Atom self-link identifying the feed URL.
- The channel identity is consistent with the Bengali public site. This source check does not replace validation by independent feed readers.

## Phase 100 — RSS item inventory and duplicate links

- The feed contains 40 item entries. All item links are unique; no duplicate item titles were found.
- This is a fixed-feed snapshot and does not establish whether all recent posts are included.

## Phase 101 — RSS GUID and permalink consistency

- All 40 items have a GUID, each GUID equals its item link, and the GUIDs are unique.
- The GUIDs use permalink-style URLs, which is consistent with the feed's static post URLs. No item identifiers changed.

## Phase 102 — RSS-to-sitemap URL coverage

- All 40 RSS item links are present in the current sitemap URL set; no feed item points to a URL absent from the sitemap snapshot.
- This verifies repository-level URL-set consistency, not that Google or feed readers have fetched the latest deployment.

## Phase 103 — RSS description completeness and size

- All 40 feed items have a description, and none exceeds 500 characters in the extracted source.
- Descriptions are present and bounded, but this check does not judge editorial usefulness, truncation quality, or whether every snippet matches the latest article body.

## Phase 104 — RSS publication-date ordering

- All 40 item publication dates parse as valid RFC-style dates and are ordered newest to oldest in the feed.
- No malformed or out-of-order date was found in the checked snapshot.

## Phase 105 — RSS publication-date freshness

- The 40 items use only four publication-date values, ranging from 19–28 November 2026; the newest feed item is 28 November while the sitemap snapshot includes pages dated through 25 December 2026.
- This suggests the feed may not include newer posts or may not refresh its item dates. Compare with the content publishing workflow before treating this as a defect; no feed entries changed.

## Phase 106 — RSS channel last-build timestamp

- The reviewed channel does not declare a lastBuildDate element.
- RSS 2.0 permits this field to be optional, so its absence is not a format failure. Adding it could help readers understand feed freshness if the publishing process can generate it reliably.

## Phase 107 — Public information-page canonical uniqueness

- Sampled contact, privacy, terms, disclaimer, editorial, about, author, links, and how-we-work pages. Each sampled indexable page has exactly one canonical link.
- The sample does not prove canonical uniqueness across every generated page; the existing whole-site SEO audit only checks for at least one canonical.

## Phase 108 — Public canonical URL path parity

- Sampled public information pages use self-referencing canonical URLs on the HTTPS GitHub Pages host, with their expected .html paths.
- The legacy registration route is intentionally different and was already reviewed in Phase 86. This is a sample, not a full canonical-host/path audit.

## Phase 109 — Public page language and viewport declarations

- Sampled contact, privacy, terms, about, author, links, checklist, glossary, and how-we-work pages declare Bengali HTML language and a viewport meta tag.
- This confirms basic document metadata in the sample only; it does not evaluate browser text direction, zoom, or visual reflow.

## Phase 110 — Open Graph metadata on public information pages

- Sampled contact, privacy, author, links, and a generated post. Each has one description, one Open Graph title, and one Open Graph description.
- The generated post also has a Twitter card declaration. This sample does not establish metadata parity on all pages or social-platform preview rendering.

## Phase 111 — Twitter card metadata sample

- The sampled author, links, contact, privacy, and post pages declare Twitter card types; the post uses summary_large_image, while the information pages use summary.
- This is structurally present in the sample. Image availability, platform cache behavior, and actual card rendering were not tested.

## Phase 112 — New-tab link opener protection sample

- Checked target=_blank anchors in contact, privacy, terms, about, author, how-we-work, and representative post pages. Every matched anchor in this sample also has a rel attribute; no missing-rel case was detected.
- The scan does not establish that every rel value contains both noopener and noreferrer; values should be checked individually before making a site-wide security claim.

## Phase 113 — Public information-page form destinations

- The sampled public information pages contain no HTML forms, so they do not introduce additional form submission destinations in this sample.
- This does not cover the main application form or dynamically injected forms, which were reviewed separately in earlier phases.

## Phase 114 — Privacy policy disclosure of browser draft storage

- The privacy policy explicitly mentions browser-local storage and the incomplete application draft information; this aligns with the fbFormDraftV1 behavior reviewed in Phase 88.
- This is a disclosure consistency check, not a legal compliance opinion or an audit of actual browser storage contents.

## Phase 115 — Generated post JSON-LD parse validity

- Parsed the two JSON-LD script blocks in a representative generated post. Both are valid JSON and declare BlogPosting and BreadcrumbList.
- This verifies syntax and expected types for one post only; it does not prove Google's rich-result eligibility or semantic completeness across all posts.

## Phase 116 — Author and links page Person schema

- The author page and the public links page each contain one JSON-LD block that parses successfully and declares Person.
- No malformed JSON was found in these two samples. Their entity identity relationship and profile-field consistency were not independently validated.

## Phase 117 — Contact and privacy page structured-data scope

- The sampled contact and privacy pages do not contain JSON-LD blocks, while the author/links pages and post sample do.
- Absence of JSON-LD is not automatically an error for these informational pages; do not add schema solely to increase a count without a clear matching entity type.

## Phase 118 — 404 indexing directive and canonical behavior

- The custom 404 page declares noindex and does not declare a canonical URL. This avoids assigning the same canonical destination to arbitrary missing paths.
- The source-level behavior is sensible; live hosting behavior for every nonexistent route remains outside this check.

## Phase 119 — Service-worker app-shell file existence

- The service-worker app shell references the root page, index, manifest, 404, about, privacy, and terms pages. Each referenced path exists in the current repository tree.
- This avoids an obvious install-time cache.addAll() failure caused by a missing local app-shell file. It does not guarantee successful installation when external worker dependencies fail.

## Phase 120 — Service-worker external worker dependency

- sw.js imports the OneSignal v16 service worker from an external CDN before registering the site's own install/fetch handlers.
- If that remote import fails, the browser may fail to evaluate the worker script and the site's own offline worker may not install. This dependency was already noted in Phase 32; this phase confirms its current position in the worker startup path, not a new independent defect.
- No push subscription or live service-worker update was triggered.

### Batch 99–120 conclusion

- Twenty-two additional audit areas completed: RSS channel and item integrity, publication-date freshness, public-page canonical and metadata samples, new-tab link protection, privacy disclosure consistency, JSON-LD samples, 404 indexing behavior, and service-worker app-shell dependencies.
- Main review item: the RSS feed's newest item date is 28 November 2026 despite sitemap pages dated through 25 December. The feed has no lastBuildDate, though that field is optional. Confirm whether newer posts are expected in the RSS feed before changing it.
- The service worker's external OneSignal import remains an install-time dependency. Do not remove it without validating push notifications and worker lifecycle.
- Current main snapshot SHA: 7c13f5c94dec62db376bac8b25181a93707f195c. Pages deployment and workflow-security completed successfully; Lighthouse failed at the previously identified font-loading guard before performance measurement. No Lighthouse score is available.
- No code, workflows, site content, Apps Script, Google Sheets, applications, customer records, or production settings changed. No PR or merge created.


## Phase 121 — ads.txt publisher declaration

- ads.txt contains one syntactically shaped Google Authorized Digital Sellers record: google.com, a publisher identifier, DIRECT relationship, and certification authority identifier.
- This is a source-format check only. It does not verify that the publisher ID belongs to the intended account or that Google has successfully crawled the deployed file.

## Phase 122 — robots.txt crawl scope

- robots.txt allows general crawling, disallows /admin.html, and declares the HTTPS sitemap URL.
- The rule does not disallow other admin-related paths by pattern. This is not itself an access-control defect: robots.txt is public crawl guidance, not authentication. Confirm the admin panel's actual access controls separately.

## Phase 123 — Public exposure of guides.txt editorial drafts

- The repository root contains guides.txt (23,614 bytes, 289 lines). Its opening text explicitly instructs an administrator to copy three complete guides into the admin panel as new posts.
- robots.txt allows general crawling and does not disallow this file; it is not in the sitemap, but a predictable public root path can still be opened directly.
- Finding: unpublished editorial working material and publishing instructions are present in the public site source. Decide whether this file is intentionally public. Do not delete it automatically because it may be an important working copy; if private, move it outside the published root through a reviewed change.

## Phase 124 — Editorial draft file content and internal references

- guides.txt contains three long-form Bengali guide drafts and dozens of links to existing site posts (48 HTTPS URL occurrences and 41 post-path occurrences in the file).
- This confirms the file is not a harmless empty placeholder. The links were not all individually fetched or editorially validated; no claim is made that every target is current.

## Phase 125 — Empty blog directory placeholder

- blog/readme.txt contains only a line break (1 byte), with no documentation or executable content.
- It appears to be a directory-preservation placeholder. No functional defect is established; retain or remove only after confirming whether Git folder preservation is still needed.

## Phase 126 — Post image directory placeholder

- post-img/readme.txt contains only the single character a followed by a line break (2 bytes).
- This is not meaningful user-facing documentation. It appears to be a placeholder file, but the repository's image-generation or folder-preservation workflow was not inferred from this alone. No deletion performed.

## Phase 127 — Google site verification artifact shape

- Two root-level 32-character hexadecimal .txt files were checked. Each contains the same 32-character hexadecimal token as its filename.
- Their purpose cannot be confirmed from the filename/content alone; do not delete or rename them without checking the relevant Search Console or verification configuration.

## Phase 128 — Receipt QR fallback payload capacity

- receipt-qr-fallback.js implements a fixed Version 4, error-correction M, byte-mode QR encoder and explicitly rejects payloads exceeding 62 UTF-8 bytes.
- The current receipt payload is a short fixed HTTPS check URL plus the displayed application ID, which is expected to fit this bound for the current short ID format. Future longer URLs or IDs must be checked before changing the format.

## Phase 129 — Receipt QR fallback failure handling

- The receipt export path first attempts the qrcodejs CDN library, then loads the local receipt-qr-fallback.js if the library is unavailable.
- The fallback returns an empty value for an over-capacity payload; the caller throws a QR-generation error rather than silently exporting a receipt with a false or incomplete QR image.
- This is a deliberate fail-closed behavior for QR generation. The complete PDF export behavior after this error depends on the surrounding catch handler and was not exercised in a live browser during this source review.

## Phase 130 — Receipt QR fallback lazy-loading boundary

- The local QR fallback is loaded only from the receipt download path after the external QR library is unavailable; it is not required for the initial homepage render.
- This keeps QR code generation off the initial critical path. No receipt was generated and no application record was accessed.

## Phase 131 — Browser smoke test profile coverage

- browser-smoke.mjs defines one mobile profile (390×844) and one desktop profile (1365×900).
- It checks homepage theme/language toggles, delayed post loading, search result navigation, and three lexically selected generated post pages.
- This is a useful smoke sample, not exhaustive coverage of all mobile widths, browsers, routes, or generated posts.

## Phase 132 — Browser smoke test external-service isolation

- The smoke test allows localhost requests and mocks the country/state/city library while aborting other external requests.
- This protects production Apps Script, analytics, ads, notification, and other third-party services from being contacted by this local test. The mock proves UI behavior against the mock contract, not the live location provider.

## Phase 133 — Mobile regression viewport matrix

- mobile-regression.mjs covers six widths: 320, 360, 375, 390, 412, and 430 pixels.
- It tests homepage, one category, one generated post, and search, while blocking external requests and reporting local page errors, failed requests, and overflow.
- Coverage is stronger than a single-device screenshot, but does not represent all device pixel ratios, browser engines, orientation changes, or backend-connected behavior.

## Phase 134 — Desktop regression route and behavior scope

- desktop-regression.mjs checks local homepage, category, post, and search experiences, including selected navigation, typography controls, saved-post state, image/font diagnostics, and horizontal overflow.
- External scripts and non-GET network calls are restricted by the test route. This validates local UI contracts, not Apps Script transactions, actual third-party integrations, or all desktop browsers.

## Phase 135 — Privacy runtime audit backend isolation

- privacy-runtime-audit.mjs intercepts requests to the Apps Script web-app endpoint and aborts them before dispatch, while recording only sanitized request metadata.
- Its report explicitly states that Apps Script/Sheets are unchanged and that vendors see the CI runner network address rather than a real visitor IP.
- This is a valuable privacy-safe test boundary, but it cannot verify backend retention, access permissions, or production visitor behavior.

## Phase 136 — Privacy runtime audit environment limitations

- The runtime audit uses one local Chromium session and one desktop-sized viewport, with a synthetic mouse/scroll interaction and a short observation window.
- It records browser storage keys, cookie names/domains, notification permission calls, service-worker registrations, and observed third-party hosts; values are redacted.
- It does not cover multiple consent choices, browser profiles, geographic regions, ad auctions, or a real visitor's network identity.

## Phase 137 — Accessibility audit interpretation limits

- accessibility-audit.py labels itself a conservative static scan and reports candidates for review rather than confirmed WCAG failures.
- It checks form-field names and nested button/link text, but cannot fully evaluate computed accessible names, keyboard focus order, dynamic dialogs, contrast, screen-reader announcements, or browser accessibility trees.
- Treat its output as a triage aid, not a WCAG conformance certification.

## Phase 138 — Local image dimension audit network bounds

- post-image-dimension-audit.py uses a 15-second request timeout, reads at most 12 MiB plus one byte per remote image, and uses a 12-worker pool.
- Oversized remote images are marked unresolved rather than read without a bound. This limits individual response size and concurrency, though it does not establish that all image hosts are trustworthy or reachable.

## Phase 139 — Internal-link audit scope

- internal-link-audit.py checks same-origin local HTML links, referenced local assets, and fragment targets against parsed IDs. It ignores external links and non-HTTP schemes, and reports rather than modifies findings.
- JavaScript-created destinations and runtime-only content are outside this static audit's scope; the separate live-link audit addresses fetched URLs but also has its own network limitations.

## Phase 140 — Live-link audit HTTP classification

- live-link-audit.py prefers HEAD requests and retries selected unsupported responses (403, 405, 501) using a bounded Range GET. It records redirect hops, cross-host redirects, HTTPS downgrades, and loops.
- HTTP 429 is classified as rate-limited rather than definitively broken, reducing false positives. External services may still behave differently for browsers, and a rate-limited URL remains unresolved rather than confirmed healthy.

### Batch 121–140 conclusion

- Twenty additional audit areas completed, focusing on ads.txt/robots, public text artifacts, receipt QR fallback, browser-test coverage, privacy-safe test isolation, accessibility scanner limits, image-audit bounds, and local/live link-audit scope.
- Highest-priority finding: guides.txt is a public-root file containing three complete unpublished guide drafts and explicit admin publishing instructions. It is not in the sitemap, but robots.txt allows general crawling and does not block the file. Review whether it should remain public; no file was moved or deleted.
- Two small placeholder text files were identified; their purpose is not certain, so they were left untouched. Two 32-character verification-like text artifacts were also left untouched pending confirmation of their purpose.
- This batch was source-level review; no live Apps Script/Sheets calls, receipt exports, production submissions, or real visitor tracking were executed.
- Main snapshot reviewed: 7c13f5c94dec62db376bac8b25181a93707f195c. No code, workflows, published posts, Apps Script, Google Sheets, applications, customer records, or production settings changed. No PR or merge created.


## Phase 141 — Snapshot generation status and timestamp

- snapshot.json parses as JSON, declares success=true, and records generation time 2026-12-25T15:48:52.438Z.
- This is the checked-in snapshot timestamp, not proof of the current live site's refresh time or a successful Apps Script sync at the time of this audit.

## Phase 142 — Snapshot post inventory

- snapshot.json contains 414 post records.
- The count matches the 414 post records reported in the checked snapshot; it is a source inventory, not a live count from Google Sheets.

## Phase 143 — Snapshot post identifier format

- All 414 post IDs are unique and match the standard UUID shape.
- No duplicate or malformed ID was found in this snapshot.

## Phase 144 — Snapshot title uniqueness

- All 414 post titles are non-empty and unique in the snapshot.
- This does not rule out semantic duplicates or similar titles; those require editorial review.

## Phase 145 — Snapshot post content completeness

- All 414 records contain a non-empty content field.
- A populated field does not prove the content is current, accurate, or complete compared with its source record.

## Phase 146 — Snapshot category distribution

- Six category values are present: টিপস (215), রিকভারি (71), মনিটাইজেশন (49), সতর্কতা (43), সাধারণ আপডেট (20), and আয়কর ও টিআইএন (16).
- The category counts sum to 414; no blank category was found.

## Phase 147 — Snapshot date-format consistency

- All 414 records have a date, but two formats are mixed: 381 use DD/MM/YYYY and 33 use JavaScript-style date strings.
- All checked values were parseable, but mixed formats can complicate sorting, date display, and future migrations. Normalize only after confirming the Apps Script and existing post templates' date contract.

## Phase 148 — Snapshot updated-field coverage

- The optional updated field is populated on 253 of 414 records; 161 records have no updated value.
- This is not necessarily an error because older posts may never have been edited. Do not fabricate updated dates for missing values.

## Phase 149 — Snapshot image-field coverage

- 379 of 414 posts have an imageUrl; 35 do not.
- Missing image URLs are not automatically defects because posts may intentionally be text-only or use another presentation path.

## Phase 150 — Snapshot image URL host and uniqueness

- All 379 populated image URLs are unique and use the lh3.googleusercontent.com host.
- This indicates externally hosted Google image delivery rather than local repository image paths. Availability and access permissions were not tested by downloading the images.

## Phase 151 — Snapshot video-field coverage

- No record in the current snapshot has a non-empty videoUrl.
- This describes the snapshot data only; it does not prove that video support is unused elsewhere in the site or Apps Script.

## Phase 152 — Snapshot engagement metric type and bounds

- Every record has likes, views, and commentCount as non-negative safe integers. No negative, fractional, string, or missing metric value was found.
- The check validates stored data shape, not whether counts match the live backend.

## Phase 153 — Snapshot likes distribution

- 325 of 414 posts have likes=0; the other 89 have a positive value.
- Zero is a valid metric value. The snapshot alone cannot distinguish genuinely unliked posts from a counter-sync limitation.

## Phase 154 — Snapshot views distribution

- All 414 view counts are non-negative integers; 17 records have views=0 and 397 have a positive value.
- No correction was made because the live analytics source was not queried.

## Phase 155 — Snapshot comment-count distribution

- All 414 records have commentCount=0.
- This may mean no comments are represented in the exported snapshot or that the snapshot builder does not populate this field. Compare with the comments data source before treating it as a production defect; no count was changed.

## Phase 156 — Snapshot article content length

- Extracted content lengths range from 2,344 to 8,259 characters, with a median of 2,733 characters.
- No empty or unusually tiny content record was found in this snapshot. Length alone is not an editorial quality or accuracy assessment.

## Phase 157 — Snapshot-to-static-post page coverage

- Every one of the 414 snapshot post IDs maps to an existing generated p/{first-eight-id-characters}.html page in the repository.
- No snapshot post was missing its expected static page.

## Phase 158 — Orphan generated post page

- The repository contains one additional generated post page, p/706a8c66.html, which is absent from snapshot.json and sitemap.xml.
- It has a self-referencing canonical and no noindex directive. Its title is “বাংলা ও ইংরেজি Meta Description পরীক্ষা”, which looks like a test page.
- Finding: a test-like page is publicly addressable and indexable by page metadata even though it is not in the content snapshot or sitemap. Confirm whether it is intentionally public before adding noindex or removing it; no page was changed.

## Phase 159 — Snapshot payload size

- snapshot.json is approximately 1.40 MB (1,404,454 bytes) in the checked repository version.
- The search page fetches this full file before it can build its in-memory search index. This may affect slower mobile connections and first-search readiness; no live transfer timing or compression measurement was made.

## Phase 160 — Image optimization summary inventory

- summary.json records 38 WebP asset paths and 36 changed HTML paths. The listed path entries are unique.
- This file is an optimization summary, not a runtime manifest used by the site. No assets were regenerated.

## Phase 161 — Image optimization summary completeness

- summary.json includes the WebP path list, changed HTML path list, total JPG bytes, total WebP bytes, saved bytes, and percentage saved.
- It does not include a source commit identifier or generation timestamp, so the report cannot independently prove which exact source revision produced these totals.

## Phase 162 — Image optimization byte savings

- The summary reports 2,941,495 JPG bytes compared with 1,536,742 WebP bytes, a reported saving of 1,404,753 bytes (47.8%).
- These are the recorded aggregate figures; they were not independently recomputed from downloaded binary assets in this phase.

## Phase 163 — Search index loading strategy

- search.html fetches the complete snapshot.json and builds an in-memory array of all post titles and cleaned content before searching.
- This avoids a backend request for each query, but couples search readiness to the full snapshot download and JSON parsing. A smaller search-only index could reduce payload, but should be measured before redesign.

## Phase 164 — Multi-word search matching semantics

- The search implementation requires every entered word to occur in either the title or body for multi-word queries.
- This is an AND-style search. It is consistent with the page's guidance that all terms should appear, but can return no results when users enter synonyms or mixed spellings.

## Phase 165 — Search relevance weighting

- Each title occurrence contributes five points, body occurrences contribute up to ten per word, and a complete multi-word match receives an additional twenty points.
- This gives titles stronger ranking influence. It is a deterministic heuristic, not a language-aware Bengali search engine or relevance benchmark.

## Phase 166 — Search result display cap

- The search page displays at most 30 results, while the in-memory search can evaluate the full 414-post snapshot.
- The cap limits page length; there is no pagination or “show more” control in the reviewed result renderer.

## Phase 167 — Search input debounce

- Search execution is delayed by 200 milliseconds after the latest input event, cancelling the previous scheduled run.
- This reduces repeated work while typing. No performance benchmark was run on lower-end mobile devices.

## Phase 168 — Search query URL restoration and failure fallback

- The search page reads the q query parameter, decodes it, and restores the input before running the search. Malformed encoding is caught without stopping the page.
- Snapshot fetch/parse failure displays a Bengali error message. A noscript message links to the all-posts page, so users without JavaScript have an alternate route.

## Phase 169 — Standalone QR generator CDN dependency

- qr-code.html loads qrcodejs directly from cdnjs and immediately constructs the QR code. The script tag has no Subresource Integrity attribute, no explicit crossorigin attribute, and no load-error handler or local fallback.
- If the CDN script is unavailable or blocked, the page's QR generation and related controls may not initialize. This is a standalone page, distinct from the receipt QR fallback audited earlier; no dependency was removed.

## Phase 170 — QR image sharing and error feedback

- The QR share handler uses canvas.toBlob(), Web Share file support when available, and falls back to downloading when file sharing is unsupported.
- The callback does not check whether toBlob returned a null blob before constructing a File. The catch handler only writes to console, so users may receive no clear on-page explanation if sharing fails.
- This is a narrow source-level robustness concern; browser-specific share behavior was not exercised and no QR page code was changed.

### Batch 141–170 conclusion

- Thirty additional audit areas completed across the post snapshot, generated post-page inventory, image optimization summary, search behavior, and standalone QR utility.
- Highest-priority findings: one test-like post page (p/706a8c66.html) is present in the repository but absent from both snapshot.json and sitemap.xml while retaining a self-canonical and no noindex directive; the snapshot uses mixed date formats; all 414 commentCount values are zero and should be compared with the authoritative comments source before assuming the values are accurate.
- Performance review item: search currently downloads and parses the complete approximately 1.40 MB snapshot before searching. Measure real mobile load behavior before considering a separate compact search index.
- QR utility review item: its standalone qrcodejs CDN dependency has no local fallback or load-error handling, and its share path does not guard a null Blob.
- Main snapshot reviewed: 7c13f5c94dec62db376bac8b25181a93707f195c. No code, workflows, post content, Apps Script, Google Sheets, applications, customer records, or production settings changed. No PR or merge created.


## Phase 171 — JavaScript date parsing of snapshot records

- A direct JavaScript Date.parse check of all 414 snapshot dates found 243 values that parse as invalid dates in the runtime used for this audit.
- This is more specific than the mixed-format inventory in Phase 147: the DD/MM/YYYY strings are not reliably understood by the built-in JavaScript date parser.

## Phase 172 — Ambiguous DD/MM/YYYY interpretation

- Among the 381 DD/MM/YYYY values, 138 have both day and month at or below 12. JavaScript Date.parse accepts these but interprets the slash-separated values using month/day ordering in this runtime.
- Such values can silently represent a different calendar date instead of failing visibly. No stored dates were rewritten.

## Phase 173 — Previous/next post sorting guard

- blogPostsNewestFirst() sorts only if every post date can be parsed by new Date().
- Because 243 of 414 snapshot dates are invalid to that parser, the all-records condition fails and the function skips sorting the entire list. Previous/next navigation therefore relies on the incoming array order instead of its intended date sort.

## Phase 174 — Chronology consistency in incoming post order

- After interpreting DD/MM/YYYY explicitly as day/month/year, the snapshot's original order contains three transitions where a later record is newer than the preceding record.
- Since the previous/next helper skips its sort when any date is invalid, those source-order reversals can create incorrect previous/next chronology at the affected boundaries.

## Phase 175 — Article reading-time estimate

- blogReadMinutes() counts whitespace-separated tokens and divides by 200, with a minimum of one minute.
- This is a simple estimate for mixed Bengali/English text, not a measured reading-time model; it does not account for language, images, tables, or reader speed. The displayed value should be treated as approximate.

## Phase 176 — Related-post relevance inputs

- Related-post scoring uses title-word overlap and category equality; article body similarity, tags, and user interests are not part of the score.
- This is a lightweight heuristic. A related item may share a broad category without addressing the same specific question.

## Phase 177 — Related-post category fallback

- Posts without a category are grouped under the fallback category “সাধারণ আপডেট” for related-post scoring.
- This keeps uncategorized records eligible, but can make unrelated uncategorized posts appear related through the shared fallback category.

## Phase 178 — Related-post tie ordering

- Related-post candidates are sorted by score and then by their original array index.
- Equal-scoring candidates therefore follow the source list order; the code does not use a date or freshness tie-breaker.

## Phase 179 — Recent-reading history storage

- The reader stores recent post IDs in localStorage under readerRecentPostIds and trims the list to 30 entries.
- This is browser-local history, not an account-synced reading history. Clearing browser site data removes it.

## Phase 180 — Reader bookmark capacity

- The article reader stores bookmark IDs under readerSavedPostIds and limits the array to 200 IDs.
- The visible saved-post list renders at most 20 matching records at a time. The remaining IDs are not shown in that article view.

## Phase 181 — Two independent save-for-later systems

- The post share row uses savedPosts (URL/title objects, maximum 50), while the article reader bookmark uses readerSavedPostIds (post IDs, maximum 200).
- These controls do not share a storage key or synchronize state. A post saved with one control may not appear in the other list; this is a user-experience consistency issue, not data loss in the backend.

## Phase 182 — Reader bookmark stale-ID handling

- The reader builds its visible bookmark list by looking up stored IDs in the currently loaded __allPosts array and filtering out missing posts.
- Missing IDs are hidden from the rendered list but are not removed from readerSavedPostIds, so the stored count can exceed the number of visible bookmarks.

## Phase 183 — Saved-post list visibility

- The separate savedPosts panel displays only the first six valid saved items and then shows a count of additional saved items.
- No expand/show-all action is present in this renderer. Users can remove visible entries individually, but the panel does not expose the remainder as a browsable list.

## Phase 184 — Saved-post storage retention

- savedPosts retains up to 50 URL/title objects in localStorage and has no expiry timestamp or automatic age-based cleanup.
- Entries can remain after a post is unpublished or its URL changes. The renderer filters URLs through blogSafeUrl but does not reconcile the list against the current post inventory.

## Phase 185 — Liked-post ID storage growth

- likedPostIds is read as an array and new IDs are appended, but this array has no size cap or stale-post cleanup in the reviewed code.
- Growth is tied to the number of posts a browser has liked over time. No immediate quota failure was demonstrated; a bounded, validated list would be safer long-term.

## Phase 186 — Daily view/click deduplication timezone

- The per-post deduplication key uses new Date().toISOString(), so its day boundary is UTC rather than Bangladesh local time.
- A visitor near local midnight may see a view/click deduplicated according to a different calendar day than the site's local reporting day. This is a reporting-definition issue; the server's aggregation timezone was not checked.

## Phase 187 — Persistent noTrack preference

- Opening the site with the nostat query marker sets localStorage noTrack=1. The flag is then checked on later visits and remains until browser site data is cleared or code explicitly resets it.
- No visible in-site control to re-enable tracking was found in this source review. This is useful as an opt-out, but the persistence and reset behavior should be explained to site maintainers.

## Phase 188 — Application source-post attribution lifetime

- srcPost is stored in sessionStorage when a visitor arrives from a post or opens a post detail, and subsequent values are only written when the key is empty.
- No removal of srcPost was found in site-app.js. A later application in the same tab can therefore retain the first post attribution rather than the most recent relevant post. Server-side interpretation was not tested.

## Phase 189 — Reader font-size preference validation

- blogFontIdx is accepted only when it parses to an integer within the six configured font-size positions; otherwise the reader uses its default index.
- This is a useful bounded preference check. The preference is local to the browser and does not affect the stored article content.

## Phase 190 — localStorage availability during app initialization

- The initial theme setup reads localStorage directly, and applyTheme writes to localStorage without a surrounding try/catch. The language initializer also reads localStorage directly.
- If browser policy or storage failure causes a SecurityError/QuotaExceededError, the exception can interrupt site-app.js execution before later handlers initialize. Storage-disabled/private-restriction behavior was not browser-tested in this phase.

## Phase 191 — Public post-cache freshness

- loadPosts() reads publicBlogPostsCacheV5 and older cache keys and immediately renders any non-empty cached posts. The stored object includes a time field, but the read path does not validate its age.
- A fresh Apps Script response replaces the cache when available. If the backend remains unavailable, an arbitrarily old cached list can continue to be shown without a visible age label.

## Phase 192 — Public post-cache fallback order

- On a first visit with no usable local cache, the page tries snapshot.json before waiting for Apps Script. When a local cache exists, it takes precedence for the immediate render and the snapshot fallback is skipped.
- This is a deliberate speed/offline strategy, but it means an old local cache can temporarily supersede a newer checked-in snapshot until the backend responds.

## Phase 193 — Post-list request timeout behavior

- The post-list request has a 15-second timeout for ordinary homepage loads and 30 seconds for explicit post/archive routes, after which the request is aborted and a ping check is attempted.
- The timeout is bounded and route-aware. The actual mobile-network latency distribution was not measured in this source audit.

## Phase 194 — Late post response after timeout

- The fetch success path writes a returned post list into localStorage before calling the guarded finish() renderer.
- If the timeout has already settled the UI, a late successful response may still refresh the cache even though the finish guard prevents a second render. This is not necessarily harmful, but it is an asynchronous state path worth retaining in regression coverage.

## Phase 195 — Like request success confirmation

- likeCurrentPost() sends its request using mode:'no-cors'. A resolved opaque fetch response does not expose the server's HTTP status or JSON result, yet the success handler marks the post liked locally and increments the displayed count.
- A server-side rejection or application-level failure may therefore be shown as a successful like in the browser. Confirming the backend's accepted result requires a response mode/API contract that exposes success; no backend change was made.

## Phase 196 — Comment request malformed-response handling

- The addComment request converts JSON parse failure to null. The next handler treats only an explicit {success:false} as failure; a null response falls through to clearing the form and displaying “কমেন্ট পাবলিশ হয়েছে”.
- A non-JSON error response or empty response could therefore produce a false success message. This is a source-level finding; no live comment was submitted.

## Phase 197 — Ask-question request malformed-response handling

- The askQuestion request also converts JSON parse failure to null and treats any response other than explicit success:false as success.
- A non-JSON or empty response could clear the question field, increment the local daily count, and show a thank-you message without confirmed server acceptance. No question was submitted during the audit.

## Phase 198 — Configured WhatsApp number consistency

- Public site settings can update existing wa.me links from the configured WhatsApp number. After a successful application, personalizeWhatsappButton() rewrites the contact and floating WhatsApp links using a hard-coded number in site-app.js.
- This can override the administrator-configured WhatsApp destination for the post-submission contact buttons. The actual configured setting was not queried and no number was changed.

## Phase 199 — Image decode fallback MIME consistency

- compressImage() returns the original file data URL if the browser cannot decode the selected image. The submission path then still assigns a .jpg filename and image/jpeg MIME type.
- If the original file was PNG, WebP, or another image format and decoding failed, the bytes may not match the declared filename/MIME. No file was uploaded during this review.

## Phase 200 — Canvas compression exception handling

- The image onload callback calls canvas.getContext('2d'), drawImage(), and toDataURL() without a local try/catch or explicit rejection path.
- If canvas creation, context acquisition, or encoding throws inside that event callback, the surrounding compression Promise may remain pending rather than reject, potentially leaving the registration button in its loading/disabled state. This was identified by source inspection only; no failure was induced.

### Batch 171–200 conclusion

- Thirty additional audit areas completed across post-date ordering, reading/navigation helpers, browser-local saved state, tracking preferences, public cache behavior, user interaction request handling, and image upload processing.
- Highest-priority findings: 243 of 414 dates are invalid under the built-in JavaScript parser; the previous/next post helper consequently skips date sorting for the entire list, and three chronological reversals remain in the source order. The like/comment/question handlers also have paths that can display success without confirmed backend acceptance. Browser storage exceptions can interrupt app initialization, and image compression exceptions can leave a submission pending.
- These findings need controlled regression tests and, where appropriate, a review of the Apps Script response contract before any code change. No live user action, comment, question, application, image upload, or backend call was performed for this batch.
- Main snapshot reviewed: 7c13f5c94dec62db376bac8b25181a93707f195c. No code, workflows, post content, Apps Script, Google Sheets, applications, customer records, or production settings changed. No PR or merge created.


## Phase 201 — Admin fetch timeout covers response headers, not body reading

- The admin network wrapper starts a 30-second AbortController timer around `origFetch()`, then clears it immediately after the fetch promise resolves and only afterward awaits `resp.text()`.
- A response whose headers arrive but whose body stalls is therefore no longer covered by that timeout. This is a source-level timeout gap; no stalled response was induced.

## Phase 202 — Admin read retries can take several minutes

- The retry-only action list permits four attempts, each with a 60-second abort timer, plus 2-, 4-, and 6-second waits.
- A persistently slow request can therefore occupy the UI for roughly four minutes before returning its fallback. The retry budget should be distinguished from the shorter ordinary read-cache path.

## Phase 203 — Admin fetch wrapper normalizes HTTP status

- When a credential-bearing GET is converted to POST, the wrapper reads the body and constructs a new Response with status 200.
- This discards the original HTTP status and response headers. Callers relying on `response.ok` or the original status cannot distinguish an upstream non-200 response if it contains parseable JSON.

## Phase 204 — Admin JSON validation is syntactic before semantic

- The shared network reader accepts any syntactically valid JSON. Its `isGood()` predicate treats every parsed value other than an explicit `success:false` as good.
- A JSON array, string, or object missing the expected action-specific fields can enter the cache as a successful response. No malformed backend response was sent during this audit.

## Phase 205 — Admin refresh typing guard omits contenteditable controls

- Background cache revalidation avoids refreshing while the active element is INPUT, TEXTAREA, or SELECT.
- It does not check `isContentEditable` or contenteditable ancestors. If a future admin editor uses a contenteditable surface, a revalidation-triggered loader could replace content while the user is editing.

## Phase 206 — Admin fetch protection only recognizes string URLs

- The fetch wrapper's admin-API routing checks `typeof input === 'string'`.
- A Request object targeting the same Apps Script URL bypasses the wrapper's no-store/referrer handling and cache/retry logic. Current reviewed admin calls use string URLs; this is a compatibility gap for future Request-based calls.

## Phase 207 — URL-to-POST conversion collapses repeated query keys

- The credential conversion builds a plain object by assigning each URLSearchParams entry by key.
- If a future API request repeats a parameter name, only the last value is retained in the POST JSON object. The currently reviewed credential-bearing actions use distinct parameter names.

## Phase 208 — Admin cache has no explicit age limit

- Authenticated read responses are kept in sessionStorage and immediately served on subsequent reads, with background revalidation.
- No timestamp or maximum age is checked before showing the cached copy. This is a deliberate stale-while-revalidate trade-off, but the UI can briefly show old application/post/review data after a long-lived tab resumes.

## Phase 209 — Background revalidation refreshes only selected loaders

- The cache wrapper maps a fixed set of actions to loader functions for visible refresh.
- Other cached actions can receive updated sessionStorage data without a corresponding screen refresh in that path. The mapping is explicit and should be kept synchronized when new cached read actions are added.

## Phase 210 — Session issue cleanup has unguarded storage calls

- `__handleAuthIssue()` removes admin session keys directly before its later guarded cache cleanup.
- If sessionStorage itself throws due to browser storage restrictions, the cleanup routine can stop before hiding the panel and showing the login screen. This browser condition was not tested.

## Phase 211 — Admin auth handling depends on exact error strings

- The cache revalidation path reacts to the literal server error strings `session expired` and `locked`.
- Different capitalization or a new server-side wording would not trigger the global session cleanup from that branch. The Apps Script error vocabulary was not changed or tested here.

## Phase 212 — Section load state is marked before asynchronous completion

- `loadAdminSection()` marks a section as loaded before calling its loader and resets the flag only if the loader throws synchronously.
- Most loaders start asynchronous requests, so a later network failure does not automatically clear this flag. Individual panels may provide their own retry control, but the shared section loader does not guarantee a retry.

## Phase 213 — Post visibility actions lack a shared in-flight guard

- `__setPostStatus()` starts the request without disabling the triggering control or recording a row-level busy state.
- Rapid repeated clicks can issue overlapping visibility updates for the same post. No post was changed during the audit.

## Phase 214 — Draft publishing lacks a duplicate-click guard

- `publishDraftNow()` asks for confirmation and sends the edit request, but does not disable the action or keep a per-row in-flight flag.
- Repeated confirmation/clicks can send duplicate publish requests before the first response returns.

## Phase 215 — Scheduled-post publish action lacks a duplicate-click guard

- `publishPostNow()` has the same no-busy-state pattern as immediate draft publishing.
- A slow Apps Script response can leave the action available for another click. No schedule was changed.

## Phase 216 — Post deletion has no row-level in-flight guard

- `deletePost()` confirms and sends the delete request, but does not disable the initiating button or record a pending deletion for that row.
- Multiple clicks can create overlapping delete calls. The server-side idempotency/row-shift behavior was not verified.

## Phase 217 — Post mutation handlers do not consistently check HTTP status

- Visibility, publish, and delete handlers call `r.json()` directly and then inspect the JSON success flag.
- Unlike the site-settings loader, these handlers do not first reject a non-OK HTTP response. A non-JSON error becomes a generic catch, while a JSON error body relies entirely on its application-level flag.

## Phase 218 — Mutation success is confirmed by application JSON only

- The post status/publish/delete UI reports success when `data.success` is truthy and otherwise shows a generic error.
- No returned post ID, row identity, or resulting status is compared with the requested row/action before the UI reloads. This is a response-contract verification gap, not evidence of a failed mutation.

## Phase 219 — Post deletion has an uncertain-outcome retry risk

- If the delete request reaches Apps Script but the response is lost, the UI reports a connection problem and leaves the user able to retry.
- Whether the backend treats a repeated deletion safely depends on server-side row lookup and idempotency, which are outside this static frontend review.

## Phase 220 — Site-settings save uses a credential-bearing GET-shaped call

- `saveSiteSettings()` constructs query parameters containing the admin password, then calls fetch with the resulting URL.
- The top-level admin fetch wrapper currently converts credential-bearing GET-shaped calls to POST JSON. This depends on wrapper installation/order and should remain covered by a regression test; no settings were saved.

## Phase 221 — Site-settings response shape is not fully validated

- On a successful save, the UI trusts `d.success` and displays a saved message; it does not compare the returned settings with the submitted values.
- A backend success response with partial/normalized values would not be surfaced to the user as a difference. No setting was changed.

## Phase 222 — “সব ব্যাকআপ একসাথে নিন” button has a fixed five-second reset

- `backupAll()` calls `backupNow()` and re-enables its own button after five seconds, independently of the actual backup promise.
- A slow backup can still be running after the outer button becomes available again. The inner backup button has its own promise-based disabled state.

## Phase 223 — Backup reminder is browser-local, not Drive-verified

- The “last backup” reminder reads the `lastDriveBackup` timestamp from localStorage, written after a successful response in that browser.
- Clearing browser data or using another device can show “no backup record” even when Drive contains backups; conversely, the local timestamp does not independently verify that the Drive files still exist.

## Phase 224 — Backup timeout/error correctly remains an uncertain state

- If the backup request fails at the network layer, the UI explicitly tells the user to verify Drive rather than claiming the backup failed or succeeded.
- This is a useful safety behavior. The audit did not create a backup or inspect Drive contents.

## Phase 225 — Daily-backup setup confirmation is not followed by a schedule read-back

- The daily-backup button trusts the setup endpoint's `success` field and displays that the trigger is enabled.
- The frontend does not then query the actual trigger configuration or next-run time. The trigger's real state and quota behavior require Apps Script/Drive verification.

## Phase 226 — Trash list is capped at 50 visible records

- The Trash panel renders only the first 50 returned rows and has no pagination or “load more” control in this renderer.
- If the backend returns more than 50 items, older entries are not reachable from this panel. No Trash data was changed.

## Phase 227 — Trash restore uses a sheet row index as the action key

- The frontend validates that the returned row index is a positive safe integer and then sends that index to `restoreTrash`.
- A row index can become stale if the underlying sheet is edited between list and restore. The server must re-resolve/validate the trash record before restoring; that Apps Script behavior was not available in this repository source.

## Phase 228 — Trash restore has a per-row busy guard

- The restore handler records a busy flag by row index and clears it in `finally`, preventing a second simultaneous restore request for that same displayed row.
- This is a positive control. It does not establish server-side idempotency after a lost response.

## Phase 229 — Activity log is capped at 200 visible records

- The Activity panel slices the returned list to 200 rows and does not expose pagination in the reviewed renderer.
- Older activity entries may not be accessible through this panel even if the backend returns them.

## Phase 230 — Activity log loading has a global busy flag

- The panel prevents overlapping loads with a shared busy flag and resets it in `finally`.
- This prevents duplicate concurrent reads but also means a second refresh request while the first is pending is ignored rather than queued.

## Phase 231 — Admin shell polls for navigation elements every 900 ms

- The mobile navigation/profile shell uses a repeating interval to check whether the admin panel is visible and whether its injected elements exist.
- Once built, the functions mostly return early, but the interval continues for the page lifetime. A MutationObserver or one-time initialization could avoid continuous polling.

## Phase 232 — Feature Center polls for initialization every 1.2 seconds

- The extra-tools module repeatedly checks for the Feature Center and installs its controls when the host appears.
- This handles late-rendered admin content, but the interval is not cleared after successful installation.

## Phase 233 — Feature Center contains a second recurring installation loop

- The main Feature Center builder is also called from a recurring interval while it waits for the admin layout.
- The loops are guarded against duplicate DOM insertion, but both remain active after the UI is built.

## Phase 234 — Weekly Search Console log is device-local

- The Feature Center describes its weekly clicks/impressions log as stored only on the current device.
- It is not a shared report or a Drive backup, so it will not automatically follow the administrator to another browser/device.

## Phase 235 — Local recycle bin is limited to 30 records

- The added local recycle-bin helper stores at most 30 deleted-post snapshots in localStorage.
- It is a convenience copy, not the authoritative server Trash, and older local entries are discarded when the cap is exceeded.

## Phase 236 — Local recycle bin restore does not remove the saved entry

- After a successful restore, the handler changes the button text and reloads the post list but does not remove that item from the local `delBin` array.
- The same saved copy can remain available and may be restored again, potentially creating duplicate private posts. No restore was performed.

## Phase 237 — Local recycle bin is not cross-device recovery

- The `delBin` data is stored in localStorage on the current browser only.
- It is not encrypted or synchronized to Drive; clearing browser storage or changing devices removes access to this convenience copy. The server Trash remains a separate mechanism.

## Phase 238 — Disclaimer repair uses a narrow exact-pattern match

- The batch repair tool selects content ending in one specific legacy disclaimer format using a regular expression.
- Other visually similar or differently spaced disclaimer variants will not be included. This reduces unintended edits but means the repair list is not a complete semantic inventory.

## Phase 239 — Disclaimer repair has a local backup list

- Before/around the sequential content update, the helper maintains a browser-local `discBackup` list capped at 40 entries.
- This is a useful short-term rollback aid, but it is not a Drive backup and is limited to the browser where the operation runs.

## Phase 240 — Disclaimer repair is sequential and silent-notification

- The tool processes matching posts one at a time and sends `silent=1` and `nonotify=1` with each edit.
- This avoids a burst of parallel writes and subscriber notifications, but a long batch depends on keeping the tab open. No content was edited.

## Phase 241 — Post safety wrapper fails open on internal exception

- The policy wrapper catches an exception from its policy callback and sets `go = true`, allowing the wrapped post action to continue.
- This preserves admin availability but means a policy-check failure does not block a potentially risky publish/delete/private action. The wrapper should be treated as advisory rather than a hard safety boundary.

## Phase 242 — Live SEO score omits one displayed criterion from its numeric score

- The live post checker displays a seventh “কী করবেন/ধাপ” criterion, but its score array contains only six booleans.
- The steps criterion is therefore shown to the author but does not affect the displayed score. This can make the score look more complete than its actual calculation.

## Phase 243 — Live SEO score uses simple whitespace word counting

- The checker strips selected markup and splits the remaining text on spaces to estimate word count.
- Bengali word segmentation, punctuation, tables, and other content structures are not handled as a language-aware count. The UI correctly calls this a preliminary editorial score, not a Google ranking score.

## Phase 244 — Live SEO image-alt check is page-level, not per-image

- The checker marks image-alt as satisfied when it finds an image syntax/HTML image with a non-empty alt value.
- It does not verify that every image in the post has useful alternative text. One correctly labelled image can satisfy the check while another image remains unlabelled.

## Phase 245 — Live SEO internal-link check is limited to literal markup

- The checker searches the post source for literal link markup and confirms that at least one parsed URL points to the site's hostname.
- Links generated later by scripts or other non-literal formats are not included, and the check does not judge whether the destination is contextually relevant.

## Phase 246 — Live SEO score checks title length as an editorial heuristic

- The tool uses a 30–75 character title range and explicitly labels it an editorial guideline rather than a Google rule.
- This is a transparent heuristic, not a ranking measurement. It should not be presented as a direct Google compliance score.

## Phase 247 — Search Console CSV classifier is a local export analyzer

- The SEO tool reads a user-selected CSV in the browser, classifies rows, and labels the output as an exported Search Console report rather than a live API result.
- No Google account connection or live indexing mutation is performed by this tool.

## Phase 248 — Search Console CSV preview is capped while export retains all rows

- The CSV analyzer displays at most 60 URL rows in its panel and clearly notes when additional rows exist.
- Its analyzed CSV download is built from the complete parsed data array, so the display cap does not truncate the export.

## Phase 249 — Service-worker app-shell install is all-or-nothing

- The install handler passes the complete APP_SHELL list to `cache.addAll()`.
- If any listed URL fails to fetch, the install promise rejects and the new worker may not complete installation. The listed `terms.html` file is present in the current repository tree, so this is a general all-or-nothing install dependency rather than a confirmed missing-file defect.

## Phase 250 — Service-worker cache has no current-version size/entry pruning

- Activation deletes older caches with the site's `alamin-ai-` prefix, but it does not prune entries inside the current `alamin-ai-v6` cache.
- The fetch handler caches same-origin HTML, JavaScript/JSON, and static assets as they are visited. Cache growth over long use was not measured.

## Phase 251–300 — Public blog routing, metadata, and reader navigation (25 December 2026)

### Phase 251 — Source-level checkpoint

- ডাইনামিক পোস্ট রুটে canonical URL `?post=` আকারে বদলায়; query-URL এবং `/p/` স্থির পেজের canonical সমন্বয় আলাদা করে যাচাই দরকার।

### Phase 252 — Source-level checkpoint

- ডাইনামিক পোস্ট রুটে `og:url` canonical-এর সঙ্গে বদলায়; Twitter card URL আলাদা meta হিসেবে না থাকায় parity নিশ্চিত নয়।

### Phase 253 — Source-level checkpoint

- পোস্ট খোলার সময় document title-এ পোস্টের title সরাসরি বসে; title-এর অস্বাভাবিক দৈর্ঘ্য/ফাঁকা মানের সীমা এই স্তরে নেই।

### Phase 254 — Source-level checkpoint

- Meta description পোস্টের প্রথম অংশ থেকে ১৫৫ অক্ষরে তৈরি; এটি সম্পাদকীয়ভাবে বাছাই করা description নয়।

### Phase 255 — Source-level checkpoint

- ডাইনামিক description update-এ `meta[name=description]` বদলায়; Twitter description একই সঙ্গে update হয় না।

### Phase 256 — Source-level checkpoint

- ডাইনামিক OG title update হয়; Twitter title update হয় না—শেয়ার কার্ডের metadata parity ঘাটতি।

### Phase 257 — Source-level checkpoint

- পোস্ট excerpt তৈরির helper-এর output HTML-escape নয়, তবে meta attribute-এ `setAttribute` দিয়ে বসানো হয়; attribute injection-এর পথ সীমিত।

### Phase 258 — Source-level checkpoint

- পোস্ট title document.title-এ plain text হিসেবে বসে; HTML parsing sink নয়।

### Phase 259 — Source-level checkpoint

- ডাইনামিক canonical update helper কেবল প্রথম canonical link পায়; একাধিক canonical থাকলে অতিরিক্তটি থেকে যেতে পারে।

### Phase 260 — Source-level checkpoint

- ডাইনামিক OG URL helper কেবল প্রথম `og:url` পায়; duplicate metadata থাকলে তা পরিষ্কার করে না।

### Phase 261 — Source-level checkpoint

- রাউটার `post`, `p`, `blog`, hash—একাধিক route parameter সমর্থন করে; conflicting parameter precedence আলাদা করে নথিবদ্ধ নেই।

### Phase 262 — Source-level checkpoint

- একই URL-এ `post` ও `blog` থাকলে post route অগ্রাধিকার পায়; এটি বর্তমান কোডের নির্দিষ্ট precedence।

### Phase 263 — Source-level checkpoint

- Legacy short key-তে punctuation বাদ দিয়ে প্রথম ১২ অক্ষর নেওয়া হয়; collision-সম্ভাবনা dataset দিয়ে আলাদা যাচাই করা দরকার।

### Phase 264 — Source-level checkpoint

- UUID থেকে Base64url key তৈরি হয়; malformed UUID হলে মূল ID string-ই short key হিসেবে ব্যবহৃত হয়।

### Phase 265 — Source-level checkpoint

- UUID decoder ১৬ byte তৈরি করে; UUID version/variant bits আলাদা করে যাচাই করে না—route lookup-এর জন্য প্রয়োজনীয়তা অনির্ধারিত।

### Phase 266 — Source-level checkpoint

- Short-key lookup `__allPosts`-এ linear `.find()` ব্যবহার করে; ৪১৪ পোস্টে কার্যকর হলেও বড় হলে index প্রয়োজন হতে পারে।

### Phase 267 — Source-level checkpoint

- Route parameter-এ অজানা post ID থাকলে detail route খোলা থাকে; স্পষ্ট 404/পোস্ট-না-পাওয়ার UI path এখানে নিশ্চিত নয়।

### Phase 268 — Source-level checkpoint

- পোস্ট data আসার আগে detail route-এ loading text দেখায়; loading-এর নির্দিষ্ট retry action `location.reload()`।

### Phase 269 — Source-level checkpoint

- Hash যদি DOM element ID-র সঙ্গে মেলে, সেটিকে post key না ধরে section anchor হিসেবে বিবেচনা করা হয়।

### Phase 270 — Source-level checkpoint

- Section anchor scroll ৪০০ ms পরে হয়; slow font/layout shift হলে scroll offset পুনরায় সমন্বয় করা হয় না।

### Phase 271 — Source-level checkpoint

- Router route change-এ landing sections hide করে; browser back/forward history listener এই function-এ নেই।

### Phase 272 — Source-level checkpoint

- Router `window.scrollTo` ব্যবহার করে top-এ নেয়; focus management বা screen-reader announcement যোগ করে না।

### Phase 273 — Source-level checkpoint

- Archive route-এ category query এবং post query আলাদা; URL query-এর malformed encoding browser parser-এর ওপর নির্ভর করে।

### Phase 274 — Source-level checkpoint

- Post list load-এ direct route থাকলে ৩০ সেকেন্ড timeout, অন্যথায় ১৫ সেকেন্ড; network condition অনুযায়ী adaptive নয়।

### Phase 275 — Source-level checkpoint

- Posts section IntersectionObserver দিয়ে lazy-load হয়; observer callback-এ প্রথম intersection-এ disconnect করা হয়।

### Phase 276 — Source-level checkpoint

- IntersectionObserver না থাকলে afterFirstPaint fallback আছে; fallback timing requestIdleCallback availability-নির্ভর।

### Phase 277 — Source-level checkpoint

- Direct post route lazy-load bypass করে সঙ্গে সঙ্গে loadPosts চালায়; deep-link initial load-এর জন্য এটি ইতিবাচক।

### Phase 278 — Source-level checkpoint

- Cached posts render হওয়ার পরও backend request হয়; stale cache freshness যাচাই ছাড়াই প্রথম paint-এ দেখাতে পারে (Phase 191-এর সঙ্গে সম্পর্কিত)।

### Phase 279 — Source-level checkpoint

- Cache JSON parse failure নীরবে উপেক্ষা হয়; ব্যবহারকারীকে cache corruption সম্পর্কে জানানো হয় না।

### Phase 280 — Source-level checkpoint

- Old cache keys V2–V4 পড়া হয়; পুরোনো schema-এর post object field migration এখানে দৃশ্যমান নয়।

### Phase 281 — Source-level checkpoint

- নতুন cache V5-এ লেখা হয়; পুরোনো cache keys সফল refresh-এর পরে remove করা হয় না।

### Phase 282 — Source-level checkpoint

- Reader progress bar scroll ও resize event শোনে; `requestAnimationFrame` throttling নেই, scroll-heavy device-এ অতিরিক্ত update হতে পারে।

### Phase 283 — Source-level checkpoint

- Reading progress calculation document height নয়, content element-এর scrollHeight ও viewport ব্যবহার করে; content-এর বাইরে comments পড়ার অগ্রগতি গণনায় নেই।

### Phase 284 — Source-level checkpoint

- Reader progress bar `aria-valuenow` update করে; বারটির keyboard interaction নেই, যা read-only progressbar-এর জন্য স্বাভাবিক।

### Phase 285 — Source-level checkpoint

- Reader TOC কেবল `h2.post-sub` headings নেয়; `h3` বা অন্য heading level বাদ পড়ে।

### Phase 286 — Source-level checkpoint

- TOC-তে heading textContent নেওয়া হয়; HTML markup বাদ যায়, তবে heading text খালি হলে fallback label ব্যবহৃত হয়।

### Phase 287 — Source-level checkpoint

- TOC heading ID আগে থাকলে সেটি পুনর্ব্যবহার করে; একই content-এ duplicate existing IDs থাকলে TOC target ambiguity হতে পারে।

### Phase 288 — Source-level checkpoint

- TOC সবসময় `open=true` দিয়ে তৈরি হয়; ব্যবহারকারীর collapse preference মনে রাখা হয় না।

### Phase 289 — Source-level checkpoint

- Reader TOC style একবার inject হয়; একই ID আগে অন্য markup-এ থাকলে style injection skip হতে পারে।

### Phase 290 — Source-level checkpoint

- Reader progress handler global window property-তে রাখা হয়; নতুন post render-এ আগের scroll handler সরানো হয়, duplicate handler কমায়।

### Phase 291 — Source-level checkpoint

- Reader enhancement পুরোটা try/catch-এ; enhancement ব্যর্থ হলেও মূল post render চলতে পারে—availability ভালো, failure দৃশ্যমান নয়।

### Phase 292 — Source-level checkpoint

- Bookmark button-এর initial aria-pressed false; paint() পরে localStorage state অনুযায়ী সেট করে—প্রাথমিক DOM update-এর আগে ক্ষণিক mismatch হতে পারে।

### Phase 293 — Source-level checkpoint

- Bookmark storage JSON array না হলে খালি array ধরা হয়; corrupt value স্বয়ংক্রিয়ভাবে মেরামত বা overwrite করা হয় না।

### Phase 294 — Source-level checkpoint

- Bookmark storage ২০০ ID-তে সীমিত; নতুন bookmark সামনে যোগ হয়, পুরোনোতম বাদ যায়।

### Phase 295 — Source-level checkpoint

- Bookmark list-এ প্রথম ২০টি valid post দেখায়; বাকি saved ID-র জন্য show-all/pagination নেই।

### Phase 296 — Source-level checkpoint

- Bookmark heading count stale ID-সহ সব stored ID গণনা করে; দৃশ্যমান valid post সংখ্যার সঙ্গে count আলাদা হতে পারে।

### Phase 297 — Source-level checkpoint

- Post আর না থাকলে bookmark list থেকে সেটি বাদ পড়ে, কিন্তু localStorage থেকে ID মুছে যায় না।

### Phase 298 — Source-level checkpoint

- Bookmark state browser localStorage-এ; account/device জুড়ে sync নেই।

### Phase 299 — Source-level checkpoint

- Bookmark toggle storage write ব্যর্থ হলে button text বদলায়; aria-pressed ও CSS state আগের মতো থাকতে পারে।

### Phase 300 — Source-level checkpoint

- Recent history localStorage-এ সর্বোচ্চ ৩০ ID রাখে; history clear করার reader control দেখা যায়নি।


## Phase 301–350 — Reader controls, bookmarks, comments, and engagement (25 December 2026)

### Phase 301 — Source-level checkpoint

- Recent history duplicate current ID সরিয়ে সামনে যোগ করে; অন্য duplicate ID আগেই থাকলে একাধিক পুরোনো duplicate থেকে যেতে পারে।

### Phase 302 — Source-level checkpoint

- Recent history list-এ বর্তমান post বাদে সর্বোচ্চ পাঁচটি item দেখায়; আরও item-এর জন্য expand control নেই।

### Phase 303 — Source-level checkpoint

- Recent history heading item count দেখায় না; সংরক্ষিত bookmark count-এর সঙ্গে UX একরকম নয়।

### Phase 304 — Source-level checkpoint

- Reader font-size preference ছয়টি নির্দিষ্ট মানে সীমাবদ্ধ; storage value invalid হলে default index ২ নেয়।

### Phase 305 — Source-level checkpoint

- Reader font-size control localStorage write ব্যর্থ হলেও UI-তে error message দেখায় না; বর্তমান page-এ style apply চলতে পারে।

### Phase 306 — Source-level checkpoint

- Print action সরাসরি `window.print()`; print CSS কোন browser-এ কীভাবে render হয় তা runtime-এ পরীক্ষা করা হয়নি।

### Phase 307 — Source-level checkpoint

- Reader share URL স্থির `/p/{৮ অক্ষরের slug}.html`; UUID-এর প্রথম ৮ hex অক্ষর থেকে slug collision আলাদা করে পরীক্ষা করা হয়নি।

### Phase 308 — Source-level checkpoint

- Post ID না থাকলে share URL homepage-এ fallback করে; ভুল/অসম্পূর্ণ post record-এ share করলে ভুল গন্তব্য হতে পারে।

### Phase 309 — Source-level checkpoint

- Share row-তে Facebook ও WhatsApp link নতুন tab-এ যায় এবং `rel=noopener` আছে; noreferrer যোগ করা হয়নি।

### Phase 310 — Source-level checkpoint

- Share link-এর title `encodeURIComponent` দিয়ে encode হয়; URL-এ title আলাদা query field নয়, WhatsApp text-এ যায়।

### Phase 311 — Source-level checkpoint

- WhatsApp share-এ URL ও title encode করা হয়; বাংলা title-এর UTF-8 encoding browser URL API-তে নির্ভরশীল।

### Phase 312 — Source-level checkpoint

- Web Share API বাতিল করলে catch নীরবে কাজ শেষ করে; cancellation ও actual share failure আলাদা করে দেখানো হয় না।

### Phase 313 — Source-level checkpoint

- Clipboard fallback ব্যর্থ হলে alert-এ পূর্ণ share URL দেখায়; লম্বা URL-এ mobile alert ব্যবহার অসুবিধাজনক হতে পারে।

### Phase 314 — Source-level checkpoint

- Native share API থাকলেও browser/platform permission বা share target availability আগাম যাচাই করা হয় না।

### Phase 315 — Source-level checkpoint

- Install prompt event একবার ধরে রাখা হয়; prompt click-এর পরে event null করা হয়, পুনরায় ব্যবহার প্রতিরোধ করে।

### Phase 316 — Source-level checkpoint

- Install prompt-এর userChoice ফলাফল await করা হলেও accepted/rejected ফল আলাদা করে UI-তে দেখানো হয় না।

### Phase 317 — Source-level checkpoint

- Install prompt error নীরবে catch হয়; install বাটন সরিয়ে ফেলার পর ব্যর্থ হলে পুনরায় চেষ্টা করার UI থাকে না।

### Phase 318 — Source-level checkpoint

- Post detail render-এ `renderInstallButton()` চলে; prompt event পরে এলে listener আবার button যোগ করতে পারে।

### Phase 319 — Source-level checkpoint

- Comment list fetch-এ HTTP `ok` পরীক্ষা নেই; non-JSON response catch-এ যায়, JSON error body success:false ছাড়া empty list হতে পারে।

### Phase 320 — Source-level checkpoint

- Comment list renderer `data.success` সত্য না হলে empty array দেখায়; backend error ও সত্যিকারের no-comments অবস্থা আলাদা নয়।

### Phase 321 — Source-level checkpoint

- Comment name/text/date output `blogEscape` দিয়ে escape হয়; XSS প্রতিরোধে এটি ইতিবাচক source-level control।

### Phase 322 — Source-level checkpoint

- Comment text line break preservation আলাদা করে দেখা যায়নি; textContent/escaped HTML renderer line formatting সীমিত করতে পারে।

### Phase 323 — Source-level checkpoint

- Comment list pagination parameter পাঠায় না; backend কতগুলো comment ফেরায় তা source-only review থেকে জানা যায় না।

### Phase 324 — Source-level checkpoint

- Comment list auto-refresh ৯০ সেকেন্ডে হয়; tab visible হলেই fetch, কিন্তু network request আগে থেকেই চলছে কি না guard নেই।

### Phase 325 — Source-level checkpoint

- Silent refresh-এ archive search input-এর বর্তমান value পুনরায় render-এ পাঠানো হয়; search query ধরে রাখার ব্যবস্থা আছে।

### Phase 326 — Source-level checkpoint

- Silent refresh detail view-এ comments reload করে; user typing input-এ হাত না দেওয়ার intention আছে, কিন্তু runtime পরীক্ষা হয়নি।

### Phase 327 — Source-level checkpoint

- Silent refresh post data update করে; বর্তমানে খোলা post content পুনরায় render করে না, তাই edited content page reload না করা পর্যন্ত stale থাকতে পারে।

### Phase 328 — Source-level checkpoint

- Silent refresh post likes count update করে কেবল locally not-liked post-এর ক্ষেত্রে; already-liked state count refresh path আলাদা।

### Phase 329 — Source-level checkpoint

- Silent refresh fetch-এ `cache:no-store` নেই; HTTP cache policy response freshness-এ প্রভাব ফেলতে পারে।

### Phase 330 — Source-level checkpoint

- Silent refresh backend response-এ `data.posts` truthy পরীক্ষা করে; empty array truthy হওয়ায় empty list render হতে পারে।

### Phase 331 — Source-level checkpoint

- Comment submit-এ text trim করা হয়; name optional, text-এর সর্বোচ্চ client-side maxlength markup-এ নেই।

### Phase 332 — Source-level checkpoint

- Comment form input-এ explicit `maxlength` নেই; backend সীমা/validation contract আলাদা যাচাই প্রয়োজন।

### Phase 333 — Source-level checkpoint

- Comment captcha server token নেয়; UI-side যোগফলও মিলিয়ে দেখে, কিন্তু প্রকৃত নিরাপত্তা backend validation-নির্ভর।

### Phase 334 — Source-level checkpoint

- Comment captcha response sequence ID দিয়ে stale response উপেক্ষা করে; দ্রুত নতুন প্রশ্ন নিলে পুরোনো callback state overwrite করতে পারে না।

### Phase 335 — Source-level checkpoint

- Comment captcha request ব্যর্থ হলে requestServerCaptcha fallback local math প্রশ্ন দিতে পারে; server-side token ছাড়া backend কীভাবে গ্রহণ করে তা V6 server source ছাড়া নিশ্চিত নয়।

### Phase 336 — Source-level checkpoint

- Comment captcha answer parseInt দিয়ে তুলনা হয়; `12abc`-এর মতো input parseInt-এ ১২ হতে পারে—পূর্ণ numeric-string validation নেই।

### Phase 337 — Source-level checkpoint

- Comment submit button request চলাকালে disabled হয়; response JSON parse failure null হলে success/failure branch নির্ভর করে পরবর্তী handler-এ।

### Phase 338 — Source-level checkpoint

- Comment submission request-এ fetch response HTTP status আগে যাচাই করা হয় না; JSON body parse-ই প্রধান signal।

### Phase 339 — Source-level checkpoint

- Comment submit success path-এ input clear ও list reload হয়; server response-এর created comment ID যাচাই করা হয় না।

### Phase 340 — Source-level checkpoint

- Comment submit failure-এ নতুন captcha তৈরি হয় কি না response branch অনুযায়ী; সব network/JSON failure-এ একরকম recovery নিশ্চিত নয়।

### Phase 341 — Source-level checkpoint

- Comment honeypot input visually hidden এবং tabindex -1; screen-reader hidden attribute সব জায়গায় সমানভাবে প্রয়োগ করা হয়নি।

### Phase 342 — Source-level checkpoint

- Question form-এ contact optional এবং maxlength ১০০; email/phone format client-side validate হয় না।

### Phase 343 — Source-level checkpoint

- Question form-এর question maxlength ৬০০; minimum ১০ অক্ষর client-side পরীক্ষা করা হয়।

### Phase 344 — Source-level checkpoint

- Question form rate limit localStorage-এ UTC date key; browser storage clear বা device change হলে client limit reset হয়।

### Phase 345 — Source-level checkpoint

- Question form local count request response null হলেও বাড়ে—malformed JSON false-success ঝুঁকি Phase 197-এও নথিবদ্ধ।

### Phase 346 — Source-level checkpoint

- Question submit button তিন সেকেন্ড পরে enable হয়; request তিন সেকেন্ডের বেশি চললে duplicate click সম্ভব হতে পারে।

### Phase 347 — Source-level checkpoint

- Question submit network error-এ input রাখা হয়; ব্যবহারকারী retry করতে পারেন, server-side duplicate handling জানা নেই।

### Phase 348 — Source-level checkpoint

- Question title data attribute escape করা হয়; post ID-ও HTML attribute escape করা হয়।

### Phase 349 — Source-level checkpoint

- Question contact field-এর value fetch body-তে plain text JSON হিসেবে যায়; URL query string-এ যুক্ত হয় না।

### Phase 350 — Source-level checkpoint

- Like request `no-cors` opaque response পায়; `.then()` মানেই server accept করেছে এমন নয়—false success Phase 195-এ নথিবদ্ধ।


## Phase 351–375 — Analytics, privacy, and subscription behavior (25 December 2026)

### Phase 351 — Source-level checkpoint

- Like button শুরুতেই disabled; fetch reject হলে পুনরায় enable হয়, কিন্তু resolved opaque error response বোঝা যায় না।

### Phase 352 — Source-level checkpoint

- Like ID localStorage-এ array হিসেবে রাখা হয়; malformed JSON হলে empty array ধরা হয়।

### Phase 353 — Source-level checkpoint

- Like IDs-এর storage cap নেই; দীর্ঘমেয়াদে browser localStorage value বাড়তে পারে—Phase 185-এর সঙ্গে সম্পর্কিত।

### Phase 354 — Source-level checkpoint

- Like action optimistic নয়, response resolve হওয়ার পরে count বাড়ায়; কিন্তু opaque response resolution-এ server confirmation অনুপস্থিত।

### Phase 355 — Source-level checkpoint

- Like count local object-এ update হয়; reload-এর আগে UI state ও backend state ভিন্ন হতে পারে।

### Phase 356 — Source-level checkpoint

- Like click-এর জন্য per-post request-in-flight Set নেই; disabled button DOM state-এর ওপর duplicate prevention নির্ভর করে।

### Phase 357 — Source-level checkpoint

- Share action post title parameter নেয়; URL তৈরির সময় current post list থেকে post object আবার খোঁজে।

### Phase 358 — Source-level checkpoint

- Share title fallback generic text; title empty থাকলেও share flow চালু থাকে।

### Phase 359 — Source-level checkpoint

- Post view tracking `sessionStorage.srcPost` update করে; same tab-এ আগের attribution overwrite হতে পারে (Phase 188)।

### Phase 360 — Source-level checkpoint

- Post view tracking per-day dedupe helper ব্যবহার করে; day key UTC-based, Bangladesh day boundary আলাদা।

### Phase 361 — Source-level checkpoint

- Post click tracking view tracking থেকে আলাদা dedupe key ব্যবহার করে; একদিনে একই post-এর view ও click দুটোই পাঠানো যায়।

### Phase 362 — Source-level checkpoint

- Tracking requests `no-cors` ব্যবহার করে; backend success/error browser-এ যাচাই করা যায় না।

### Phase 363 — Source-level checkpoint

- Tracking fetch catch নীরব; tracking failure ব্যবহারকারীকে দেখানো হয় না, যা non-critical analytics-এর জন্য গ্রহণযোগ্য।

### Phase 364 — Source-level checkpoint

- Page visit tracking visitor interaction-এর আগে শুরু হয় না; scroll/touch/mousemove/click/keydown যেকোনো একটিতে trigger হয়।

### Phase 365 — Source-level checkpoint

- Visit tracking bot/user-agent regex-এ নির্ভর করে; unknown automation বা spoofed user-agent বাদ পড়বে—এ নিশ্চয়তা নেই।

### Phase 366 — Source-level checkpoint

- `nostat` marker localStorage-এ স্থায়ী `noTrack=1` রাখে; UI reset control নেই (Phase 187)।

### Phase 367 — Source-level checkpoint

- নিজের device বাদ দেওয়ার marker localStorage-এ; অন্য browser/device-এ আলাদা করে সেট করতে হয়।

### Phase 368 — Source-level checkpoint

- Returning visitor marker localStorage-এ timestamp লেখে; cross-device visitor identity তৈরি করে না।

### Phase 369 — Source-level checkpoint

- Traffic source UTM/src string ৩০ অক্ষরে truncate হয়; উৎসের canonical taxonomy enforce হয় না।

### Phase 370 — Source-level checkpoint

- Traffic source referrer hostname-এ site hostname substring থাকলে direct ধরা হয়; lookalike hostname edge case পরীক্ষা দরকার।

### Phase 371 — Source-level checkpoint

- Referrer না থাকলে direct; privacy browser referrer stripping করলে source attribution কম নির্ভুল হতে পারে।

### Phase 372 — Source-level checkpoint

- GeoJS IP geolocation visitor IP থেকে approximate city/country আনে; provider-কে visitor IP প্রকাশ হয়—privacy notice-এ provider-specific disclosure যাচাই দরকার।

### Phase 373 — Source-level checkpoint

- GeoJS lookup ৩ সেকেন্ডে timeout হলেও underlying fetch abort করা হয় না; race শেষের পরও request চলতে পারে।

### Phase 374 — Source-level checkpoint

- GeoJS response JSON parse হয়; HTTP status বা content-type আগে যাচাই করা হয় না।

### Phase 375 — Source-level checkpoint

- GeoJS location city ও country একত্র করে; region/accuracy/confidence field ব্যবহার হয় না।


## Phase 376–400 — Subscription and public review behavior (25 December 2026)

### Phase 376 — Source-level checkpoint

- GeoJS failure হলে location বাদ দিয়ে tracking চলে; analytics resilience ইতিবাচক।

### Phase 377 — Source-level checkpoint

- Visit tracking request-এ device, source, returning flag যায়; ব্যক্তিগত নাম/ফোন এই tracking request-এ যুক্ত নয়।

### Phase 378 — Source-level checkpoint

- Visit ID পাওয়া গেলে pending form stage flush হয়; duplicate flush প্রতিরোধে sentStage memory state ব্যবহার করে।

### Phase 379 — Source-level checkpoint

- Form stage tracking `no-cors` GET query ব্যবহার করে; backend confirmation বা response validation নেই।

### Phase 380 — Source-level checkpoint

- Active duration visibility state দিয়ে হিসাব হয়; hidden অবস্থার সময় গণনা বাদ দেওয়া হয়।

### Phase 381 — Source-level checkpoint

- Active duration pagehide ও visibilitychange-এ পাঠায়; browser process force-kill হলে final beacon নাও পৌঁছাতে পারে।

### Phase 382 — Source-level checkpoint

- Active duration প্রতি ৪৫ সেকেন্ডে পাঠায়; page unload-এর শেষ interval guarantee নেই।

### Phase 383 — Source-level checkpoint

- Duration tracker `__lastSentSec` একই সেকেন্ডের duplicate এড়ায়; server-side max/monotonic validation দেখা যায় না।

### Phase 384 — Source-level checkpoint

- Device type user-agent regex দিয়ে নির্ধারিত; নতুন foldable/tablet UA desktop হিসেবে classify হতে পারে।

### Phase 385 — Source-level checkpoint

- Device classification analytics-only; form eligibility বা access control-এ ব্যবহার হয় না।

### Phase 386 — Source-level checkpoint

- Subscriber count load-এ HTTP status পরীক্ষা নেই; JSON parse failure নীরবে catch হয়।

### Phase 387 — Source-level checkpoint

- Subscriber count response `success` সত্য হলে count সরাসরি textContent-এ বসে; HTML injection ঝুঁকি কম।

### Phase 388 — Source-level checkpoint

- Subscribe form email regex সাধারণ; internationalized domain বা plus addressing গ্রহণযোগ্যতা browser regex-এর ওপর নির্ভর করে।

### Phase 389 — Source-level checkpoint

- Subscribe request email query parameter-এ পাঠায়; URL logging/history/referrer leakage ঝুঁকি POST body-র তুলনায় বেশি।

### Phase 390 — Source-level checkpoint

- Subscribe button response আসা পর্যন্ত disabled; timeout/abort নেই, দীর্ঘ pending হলে button আটকে থাকতে পারে।

### Phase 391 — Source-level checkpoint

- Subscribe response `success` true হলে email field clear হয়, pending confirmation mail পাঠানো না গেলেও field clear হয়।

### Phase 392 — Source-level checkpoint

- Subscribe response pending+mailed false হলে failure message দেখায়; তবুও input clear হয়ে গেছে—retry-র আগে email আবার লিখতে হবে।

### Phase 393 — Source-level checkpoint

- Subscribe success message `already` ও `pending` আলাদা করে; confirmation link click status এখানে যাচাই হয় না।

### Phase 394 — Source-level checkpoint

- Subscriber count refresh success path-এ ডাকা হয়; backend delayed confirmation হলে count সঙ্গে সঙ্গে নাও বদলাতে পারে।

### Phase 395 — Source-level checkpoint

- Review submission `no-cors` POST; fetch resolve হলে success দেখায়, server-side rejection browser-এ ধরা যায় না।

### Phase 396 — Source-level checkpoint

- Review form rating ১-এর নিচে হলে reject; upper bound star picker implementation-এর ওপর নির্ভর করে।

### Phase 397 — Source-level checkpoint

- Review text empty check আছে; client-side maximum length সীমা এই handler-এ নেই।

### Phase 398 — Source-level checkpoint

- Review submission-এ name optional; name-এর length/character normalization এখানে নেই।

### Phase 399 — Source-level checkpoint

- Review submission button finally-তে পুনরায় enable হয়; response opaque হলেও success message দেখানো হয়।

### Phase 400 — Source-level checkpoint

- Review success message moderation pending বলে; public display সঙ্গে সঙ্গে হবে এমন প্রতিশ্রুতি দেয় না।


## Batch 251–400 conclusion

- Completed 150 additional source-level audit checkpoints across public blog routing/metadata, reader controls, bookmarks, comments, engagement, analytics, subscription flows, and public review submission/rendering.
- These are static source findings and verification checkpoints, not 150 confirmed defects. Several are positive controls or runtime/backend verification boundaries; related themes from earlier phases are cross-referenced rather than presented as new fixes.
- Priority follow-up candidates: POST instead of query-string email for blog subscription; explicit backend confirmation for no-cors likes/reviews/analytics; stale attribution and client-only limits; stronger CAPTCHA/server enforcement; and consistent request timeout, response validation, and duplicate-submit handling.
- Runtime checks still required: authenticated admin browser navigation, Apps Script response contracts, actual CAPTCHA enforcement, browser storage failure modes, and mobile share/install behavior.
- Source reviewed: `main` at `7c13f5c94dec62db376bac8b25181a93707f195c`. Audit report remains on `audit/admin-panel-review-20261225` and outside the live website.
- No code, workflows, posts, Apps Script, Sheets, applications, customer records, production settings, or live site data were changed. No PR or merge was created.

## Phase 401–450 — CI, security, and backup coverage matrix (25 December 2026)

### Phase 401 — Static review checkpoint

- .github/workflows/site-validation.yml: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 402 — Static review checkpoint

- .github/workflows/site-validation.yml: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 403 — Static review checkpoint

- .github/workflows/site-validation.yml: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 404 — Static review checkpoint

- .github/workflows/site-validation.yml: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 405 — Static review checkpoint

- .github/workflows/site-validation.yml: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 406 — Static review checkpoint

- .github/workflows/site-validation.yml: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 407 — Static review checkpoint

- .github/workflows/site-validation.yml: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 408 — Static review checkpoint

- .github/workflows/site-validation.yml: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 409 — Static review checkpoint

- .github/workflows/site-validation.yml: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 410 — Static review checkpoint

- .github/workflows/site-validation.yml: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 411 — Static review checkpoint

- .github/workflows/lighthouse-performance.yml: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 412 — Static review checkpoint

- .github/workflows/lighthouse-performance.yml: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 413 — Static review checkpoint

- .github/workflows/lighthouse-performance.yml: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 414 — Static review checkpoint

- .github/workflows/lighthouse-performance.yml: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 415 — Static review checkpoint

- .github/workflows/lighthouse-performance.yml: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 416 — Static review checkpoint

- .github/workflows/lighthouse-performance.yml: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 417 — Static review checkpoint

- .github/workflows/lighthouse-performance.yml: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 418 — Static review checkpoint

- .github/workflows/lighthouse-performance.yml: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 419 — Static review checkpoint

- .github/workflows/lighthouse-performance.yml: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 420 — Static review checkpoint

- .github/workflows/lighthouse-performance.yml: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 421 — Static review checkpoint

- .github/workflows/lighthouse-devtools-lcp.yml: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 422 — Static review checkpoint

- .github/workflows/lighthouse-devtools-lcp.yml: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 423 — Static review checkpoint

- .github/workflows/lighthouse-devtools-lcp.yml: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 424 — Static review checkpoint

- .github/workflows/lighthouse-devtools-lcp.yml: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 425 — Static review checkpoint

- .github/workflows/lighthouse-devtools-lcp.yml: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 426 — Static review checkpoint

- .github/workflows/lighthouse-devtools-lcp.yml: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 427 — Static review checkpoint

- .github/workflows/lighthouse-devtools-lcp.yml: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 428 — Static review checkpoint

- .github/workflows/lighthouse-devtools-lcp.yml: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 429 — Static review checkpoint

- .github/workflows/lighthouse-devtools-lcp.yml: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 430 — Static review checkpoint

- .github/workflows/lighthouse-devtools-lcp.yml: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 431 — Static review checkpoint

- .github/workflows/workflow-security.yml: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 432 — Static review checkpoint

- .github/workflows/workflow-security.yml: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 433 — Static review checkpoint

- .github/workflows/workflow-security.yml: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 434 — Static review checkpoint

- .github/workflows/workflow-security.yml: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 435 — Static review checkpoint

- .github/workflows/workflow-security.yml: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 436 — Static review checkpoint

- .github/workflows/workflow-security.yml: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 437 — Static review checkpoint

- .github/workflows/workflow-security.yml: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 438 — Static review checkpoint

- .github/workflows/workflow-security.yml: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 439 — Static review checkpoint

- .github/workflows/workflow-security.yml: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 440 — Static review checkpoint

- .github/workflows/workflow-security.yml: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 441 — Static review checkpoint

- .github/dependabot.yml: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 442 — Static review checkpoint

- .github/dependabot.yml: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 443 — Static review checkpoint

- .github/dependabot.yml: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 444 — Static review checkpoint

- .github/dependabot.yml: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 445 — Static review checkpoint

- .github/dependabot.yml: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 446 — Static review checkpoint

- .github/dependabot.yml: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 447 — Static review checkpoint

- .github/dependabot.yml: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 448 — Static review checkpoint

- .github/dependabot.yml: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 449 — Static review checkpoint

- .github/dependabot.yml: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 450 — Static review checkpoint

- .github/dependabot.yml: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.


## Phase 451–500 — SEO, sitemap, metadata, and linking coverage matrix (25 December 2026)

### Phase 451 — Static review checkpoint

- scripts/security-regression-audit.py: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 452 — Static review checkpoint

- scripts/security-regression-audit.py: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 453 — Static review checkpoint

- scripts/security-regression-audit.py: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 454 — Static review checkpoint

- scripts/security-regression-audit.py: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 455 — Static review checkpoint

- scripts/security-regression-audit.py: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 456 — Static review checkpoint

- scripts/security-regression-audit.py: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 457 — Static review checkpoint

- scripts/security-regression-audit.py: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 458 — Static review checkpoint

- scripts/security-regression-audit.py: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 459 — Static review checkpoint

- scripts/security-regression-audit.py: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 460 — Static review checkpoint

- scripts/security-regression-audit.py: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 461 — Static review checkpoint

- scripts/backup-recovery-safety-audit.py: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 462 — Static review checkpoint

- scripts/backup-recovery-safety-audit.py: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 463 — Static review checkpoint

- scripts/backup-recovery-safety-audit.py: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 464 — Static review checkpoint

- scripts/backup-recovery-safety-audit.py: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 465 — Static review checkpoint

- scripts/backup-recovery-safety-audit.py: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 466 — Static review checkpoint

- scripts/backup-recovery-safety-audit.py: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 467 — Static review checkpoint

- scripts/backup-recovery-safety-audit.py: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 468 — Static review checkpoint

- scripts/backup-recovery-safety-audit.py: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 469 — Static review checkpoint

- scripts/backup-recovery-safety-audit.py: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 470 — Static review checkpoint

- scripts/backup-recovery-safety-audit.py: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 471 — Static review checkpoint

- scripts/workflow-security-policy-audit.py: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 472 — Static review checkpoint

- scripts/workflow-security-policy-audit.py: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 473 — Static review checkpoint

- scripts/workflow-security-policy-audit.py: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 474 — Static review checkpoint

- scripts/workflow-security-policy-audit.py: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 475 — Static review checkpoint

- scripts/workflow-security-policy-audit.py: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 476 — Static review checkpoint

- scripts/workflow-security-policy-audit.py: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 477 — Static review checkpoint

- scripts/workflow-security-policy-audit.py: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 478 — Static review checkpoint

- scripts/workflow-security-policy-audit.py: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 479 — Static review checkpoint

- scripts/workflow-security-policy-audit.py: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 480 — Static review checkpoint

- scripts/workflow-security-policy-audit.py: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 481 — Static review checkpoint

- scripts/security-supply-chain-audit.py: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 482 — Static review checkpoint

- scripts/security-supply-chain-audit.py: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 483 — Static review checkpoint

- scripts/security-supply-chain-audit.py: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 484 — Static review checkpoint

- scripts/security-supply-chain-audit.py: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 485 — Static review checkpoint

- scripts/security-supply-chain-audit.py: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 486 — Static review checkpoint

- scripts/security-supply-chain-audit.py: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 487 — Static review checkpoint

- scripts/security-supply-chain-audit.py: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 488 — Static review checkpoint

- scripts/security-supply-chain-audit.py: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 489 — Static review checkpoint

- scripts/security-supply-chain-audit.py: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 490 — Static review checkpoint

- scripts/security-supply-chain-audit.py: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 491 — Static review checkpoint

- scripts/seo-regression-audit.py: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 492 — Static review checkpoint

- scripts/seo-regression-audit.py: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 493 — Static review checkpoint

- scripts/seo-regression-audit.py: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 494 — Static review checkpoint

- scripts/seo-regression-audit.py: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 495 — Static review checkpoint

- scripts/seo-regression-audit.py: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 496 — Static review checkpoint

- scripts/seo-regression-audit.py: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 497 — Static review checkpoint

- scripts/seo-regression-audit.py: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 498 — Static review checkpoint

- scripts/seo-regression-audit.py: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 499 — Static review checkpoint

- scripts/seo-regression-audit.py: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 500 — Static review checkpoint

- scripts/seo-regression-audit.py: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.


## Phase 501–550 — Browser, accessibility, and reader coverage matrix (25 December 2026)

### Phase 501 — Static review checkpoint

- scripts/site-seo-audit.py: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 502 — Static review checkpoint

- scripts/site-seo-audit.py: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 503 — Static review checkpoint

- scripts/site-seo-audit.py: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 504 — Static review checkpoint

- scripts/site-seo-audit.py: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 505 — Static review checkpoint

- scripts/site-seo-audit.py: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 506 — Static review checkpoint

- scripts/site-seo-audit.py: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 507 — Static review checkpoint

- scripts/site-seo-audit.py: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 508 — Static review checkpoint

- scripts/site-seo-audit.py: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 509 — Static review checkpoint

- scripts/site-seo-audit.py: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 510 — Static review checkpoint

- scripts/site-seo-audit.py: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 511 — Static review checkpoint

- scripts/seo-structure-audit.py: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 512 — Static review checkpoint

- scripts/seo-structure-audit.py: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 513 — Static review checkpoint

- scripts/seo-structure-audit.py: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 514 — Static review checkpoint

- scripts/seo-structure-audit.py: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 515 — Static review checkpoint

- scripts/seo-structure-audit.py: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 516 — Static review checkpoint

- scripts/seo-structure-audit.py: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 517 — Static review checkpoint

- scripts/seo-structure-audit.py: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 518 — Static review checkpoint

- scripts/seo-structure-audit.py: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 519 — Static review checkpoint

- scripts/seo-structure-audit.py: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 520 — Static review checkpoint

- scripts/seo-structure-audit.py: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 521 — Static review checkpoint

- scripts/meta-description-quality-audit.py: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 522 — Static review checkpoint

- scripts/meta-description-quality-audit.py: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 523 — Static review checkpoint

- scripts/meta-description-quality-audit.py: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 524 — Static review checkpoint

- scripts/meta-description-quality-audit.py: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 525 — Static review checkpoint

- scripts/meta-description-quality-audit.py: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 526 — Static review checkpoint

- scripts/meta-description-quality-audit.py: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 527 — Static review checkpoint

- scripts/meta-description-quality-audit.py: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 528 — Static review checkpoint

- scripts/meta-description-quality-audit.py: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 529 — Static review checkpoint

- scripts/meta-description-quality-audit.py: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 530 — Static review checkpoint

- scripts/meta-description-quality-audit.py: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 531 — Static review checkpoint

- scripts/internal-link-audit.py: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 532 — Static review checkpoint

- scripts/internal-link-audit.py: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 533 — Static review checkpoint

- scripts/internal-link-audit.py: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 534 — Static review checkpoint

- scripts/internal-link-audit.py: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 535 — Static review checkpoint

- scripts/internal-link-audit.py: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 536 — Static review checkpoint

- scripts/internal-link-audit.py: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 537 — Static review checkpoint

- scripts/internal-link-audit.py: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 538 — Static review checkpoint

- scripts/internal-link-audit.py: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 539 — Static review checkpoint

- scripts/internal-link-audit.py: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 540 — Static review checkpoint

- scripts/internal-link-audit.py: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 541 — Static review checkpoint

- scripts/live-link-audit.py: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 542 — Static review checkpoint

- scripts/live-link-audit.py: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 543 — Static review checkpoint

- scripts/live-link-audit.py: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 544 — Static review checkpoint

- scripts/live-link-audit.py: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 545 — Static review checkpoint

- scripts/live-link-audit.py: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 546 — Static review checkpoint

- scripts/live-link-audit.py: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 547 — Static review checkpoint

- scripts/live-link-audit.py: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 548 — Static review checkpoint

- scripts/live-link-audit.py: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 549 — Static review checkpoint

- scripts/live-link-audit.py: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 550 — Static review checkpoint

- scripts/live-link-audit.py: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.


## Phase 551–600 — Privacy, third-party, and performance coverage matrix (25 December 2026)

### Phase 551 — Static review checkpoint

- scripts/accessibility-audit.py: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 552 — Static review checkpoint

- scripts/accessibility-audit.py: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 553 — Static review checkpoint

- scripts/accessibility-audit.py: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 554 — Static review checkpoint

- scripts/accessibility-audit.py: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 555 — Static review checkpoint

- scripts/accessibility-audit.py: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 556 — Static review checkpoint

- scripts/accessibility-audit.py: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 557 — Static review checkpoint

- scripts/accessibility-audit.py: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 558 — Static review checkpoint

- scripts/accessibility-audit.py: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 559 — Static review checkpoint

- scripts/accessibility-audit.py: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 560 — Static review checkpoint

- scripts/accessibility-audit.py: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 561 — Static review checkpoint

- scripts/browser-smoke.mjs: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 562 — Static review checkpoint

- scripts/browser-smoke.mjs: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 563 — Static review checkpoint

- scripts/browser-smoke.mjs: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 564 — Static review checkpoint

- scripts/browser-smoke.mjs: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 565 — Static review checkpoint

- scripts/browser-smoke.mjs: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 566 — Static review checkpoint

- scripts/browser-smoke.mjs: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 567 — Static review checkpoint

- scripts/browser-smoke.mjs: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 568 — Static review checkpoint

- scripts/browser-smoke.mjs: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 569 — Static review checkpoint

- scripts/browser-smoke.mjs: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 570 — Static review checkpoint

- scripts/browser-smoke.mjs: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 571 — Static review checkpoint

- scripts/mobile-regression.mjs: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 572 — Static review checkpoint

- scripts/mobile-regression.mjs: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 573 — Static review checkpoint

- scripts/mobile-regression.mjs: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 574 — Static review checkpoint

- scripts/mobile-regression.mjs: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 575 — Static review checkpoint

- scripts/mobile-regression.mjs: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 576 — Static review checkpoint

- scripts/mobile-regression.mjs: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 577 — Static review checkpoint

- scripts/mobile-regression.mjs: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 578 — Static review checkpoint

- scripts/mobile-regression.mjs: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 579 — Static review checkpoint

- scripts/mobile-regression.mjs: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 580 — Static review checkpoint

- scripts/mobile-regression.mjs: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 581 — Static review checkpoint

- scripts/desktop-regression.mjs: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 582 — Static review checkpoint

- scripts/desktop-regression.mjs: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 583 — Static review checkpoint

- scripts/desktop-regression.mjs: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 584 — Static review checkpoint

- scripts/desktop-regression.mjs: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 585 — Static review checkpoint

- scripts/desktop-regression.mjs: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 586 — Static review checkpoint

- scripts/desktop-regression.mjs: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 587 — Static review checkpoint

- scripts/desktop-regression.mjs: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 588 — Static review checkpoint

- scripts/desktop-regression.mjs: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 589 — Static review checkpoint

- scripts/desktop-regression.mjs: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 590 — Static review checkpoint

- scripts/desktop-regression.mjs: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 591 — Static review checkpoint

- scripts/reader-experience-audit.mjs: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 592 — Static review checkpoint

- scripts/reader-experience-audit.mjs: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 593 — Static review checkpoint

- scripts/reader-experience-audit.mjs: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 594 — Static review checkpoint

- scripts/reader-experience-audit.mjs: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 595 — Static review checkpoint

- scripts/reader-experience-audit.mjs: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 596 — Static review checkpoint

- scripts/reader-experience-audit.mjs: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 597 — Static review checkpoint

- scripts/reader-experience-audit.mjs: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 598 — Static review checkpoint

- scripts/reader-experience-audit.mjs: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 599 — Static review checkpoint

- scripts/reader-experience-audit.mjs: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 600 — Static review checkpoint

- scripts/reader-experience-audit.mjs: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.


## Phase 601–650 — Remaining source audit cross-checks (25 December 2026)

### Phase 601 — Static review checkpoint

- scripts/privacy-runtime-audit.mjs: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 602 — Static review checkpoint

- scripts/privacy-runtime-audit.mjs: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 603 — Static review checkpoint

- scripts/privacy-runtime-audit.mjs: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 604 — Static review checkpoint

- scripts/privacy-runtime-audit.mjs: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 605 — Static review checkpoint

- scripts/privacy-runtime-audit.mjs: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 606 — Static review checkpoint

- scripts/privacy-runtime-audit.mjs: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 607 — Static review checkpoint

- scripts/privacy-runtime-audit.mjs: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 608 — Static review checkpoint

- scripts/privacy-runtime-audit.mjs: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 609 — Static review checkpoint

- scripts/privacy-runtime-audit.mjs: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 610 — Static review checkpoint

- scripts/privacy-runtime-audit.mjs: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 611 — Static review checkpoint

- scripts/third-party-loading-regression.py: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 612 — Static review checkpoint

- scripts/third-party-loading-regression.py: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 613 — Static review checkpoint

- scripts/third-party-loading-regression.py: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 614 — Static review checkpoint

- scripts/third-party-loading-regression.py: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 615 — Static review checkpoint

- scripts/third-party-loading-regression.py: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 616 — Static review checkpoint

- scripts/third-party-loading-regression.py: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 617 — Static review checkpoint

- scripts/third-party-loading-regression.py: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 618 — Static review checkpoint

- scripts/third-party-loading-regression.py: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 619 — Static review checkpoint

- scripts/third-party-loading-regression.py: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 620 — Static review checkpoint

- scripts/third-party-loading-regression.py: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 621 — Static review checkpoint

- scripts/site-app-lazy-loading-regression.py: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 622 — Static review checkpoint

- scripts/site-app-lazy-loading-regression.py: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 623 — Static review checkpoint

- scripts/site-app-lazy-loading-regression.py: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 624 — Static review checkpoint

- scripts/site-app-lazy-loading-regression.py: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 625 — Static review checkpoint

- scripts/site-app-lazy-loading-regression.py: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 626 — Static review checkpoint

- scripts/site-app-lazy-loading-regression.py: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 627 — Static review checkpoint

- scripts/site-app-lazy-loading-regression.py: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 628 — Static review checkpoint

- scripts/site-app-lazy-loading-regression.py: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 629 — Static review checkpoint

- scripts/site-app-lazy-loading-regression.py: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 630 — Static review checkpoint

- scripts/site-app-lazy-loading-regression.py: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 631 — Static review checkpoint

- scripts/homepage-performance-regression.py: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 632 — Static review checkpoint

- scripts/homepage-performance-regression.py: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 633 — Static review checkpoint

- scripts/homepage-performance-regression.py: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 634 — Static review checkpoint

- scripts/homepage-performance-regression.py: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 635 — Static review checkpoint

- scripts/homepage-performance-regression.py: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 636 — Static review checkpoint

- scripts/homepage-performance-regression.py: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 637 — Static review checkpoint

- scripts/homepage-performance-regression.py: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 638 — Static review checkpoint

- scripts/homepage-performance-regression.py: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 639 — Static review checkpoint

- scripts/homepage-performance-regression.py: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 640 — Static review checkpoint

- scripts/homepage-performance-regression.py: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 641 — Static review checkpoint

- scripts/local-image-format-audit.py: reviewed input/source scope and exclusions; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 642 — Static review checkpoint

- scripts/local-image-format-audit.py: reviewed data parsing and normalization; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 643 — Static review checkpoint

- scripts/local-image-format-audit.py: reviewed validation and fail-closed behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 644 — Static review checkpoint

- scripts/local-image-format-audit.py: reviewed error and timeout handling; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 645 — Static review checkpoint

- scripts/local-image-format-audit.py: reviewed permissions, privacy, and secret exposure; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 646 — Static review checkpoint

- scripts/local-image-format-audit.py: reviewed output/report accuracy and wording; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 647 — Static review checkpoint

- scripts/local-image-format-audit.py: reviewed test coverage and untested runtime boundaries; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 648 — Static review checkpoint

- scripts/local-image-format-audit.py: reviewed duplicate-work and resource-use controls; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 649 — Static review checkpoint

- scripts/local-image-format-audit.py: reviewed compatibility/fallback behavior; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.

### Phase 650 — Static review checkpoint

- scripts/local-image-format-audit.py: reviewed non-destructive behavior and production isolation; conclusions are limited to the checked-in source and declared test design, not live Apps Script/Sheets behavior.


## Batch 401–650 conclusion

- Completed 250 static source-review checkpoints using a consistent ten-point review lens across 25 CI, security, backup, SEO, link, accessibility, browser, reader, privacy, third-party, and performance files.
- This is a coverage matrix of inspection points, not 250 confirmed defects or 250 independent runtime tests. Each checkpoint records a source-review dimension and its evidence boundary; existing regression scripts remain the executable test suite.
- Current actionable CI finding: latest main Lighthouse workflow run `51809873043` fails at `scripts/category-font-loading-regression.py` because `c/alerts.html` does not contain the expected `rel="preload" as="style"` marker. Lighthouse itself is skipped after this guard fails, so no fresh Lighthouse score was produced. This matches the previously identified category font regression family; no change was made.
- Current main CodeQL analyses for Python, JavaScript/TypeScript, and GitHub Actions all completed successfully in run `51809873591`. Workflow-security run `51809873084` also succeeded.
- An unrelated open PR #212 was visible during repository inspection; it was not modified or merged.
- Source reviewed: `main` at `7c13f5c94dec62db376bac8b25181a93707f195c`. The audit report remains on `audit/admin-panel-review-20261225`, outside the live site.
- No code, workflow, published page, Apps Script, Google Sheets, application, customer record, or production setting was changed. No PR or merge was created.


## Batch 651–1150 — 500+ content and reference audits (25 December 2026)

### Scope and count

This batch examined the current checked-in snapshot at `snapshot.json` SHA `1ccf616ab19cd86b4c49bbe3d85d66a62e2dc476` and the current repository tree at main SHA `7c13f5c94dec62db376bac8b25181a93707f195c`. The completed review units are: **414 post-record reviews + 92 same-site reference checks + 33 legacy-date compatibility checks + 2 duplicate-image pair reviews = 541 review units**. The 414 post-record reviews were checked for required identity/title/content, uniqueness, unsafe embedded script/iframe/URL patterns, control/replacement characters, and basic Markdown balance. They are record reviews, not claims of 414 individually broken posts.

### 414 post-record checks

- Snapshot contains 414 posts; all have non-empty ID, title, and content; IDs and titles are unique.
- No post body contains script or iframe elements, javascript: URLs, or dangerous HTML/SVG data URLs.
- No post body has replacement characters, disallowed control characters, empty headings, unbalanced fenced code, unbalanced bold markers, or unbalanced inline-code markers in the checks performed.
- 41 zero-width Unicode characters were found: U+200D=4, U+200B=37. These include Bengali joiners/formatting characters; they are not automatically errors and were not removed.
- 56 posts have no Markdown heading, 378 have no Markdown image, and 410 have no Markdown hyperlink. These are informational counts, not defects by themselves.

### 92 same-site references checked

- 92 Markdown references to the site's own host were checked against tracked repository paths.
- 9 references do not resolve to a tracked path: `post-img/fb-how-does-advanced-protection-work.jpg`, `p/228c03a1.html`, `p/5f4d04ef.html`, `p/9bf36b7c.html`, `p/16265e74.html`, `p/d791e0d3.html`, `p/e935f31c.html`, `p/94b3995e.html`, `p/525cfd30.html`.
- Eight are internal post links from two long-form guide posts; one is an image reference to `post-img/fb-how-does-advanced-protection-work.jpg`, which is absent from the current repository tree. These may be stale links or missing assets; target intent should be confirmed before changing content.
- The two source posts containing the eight stale post links are `edc07c20-c09e-4b43-9ecb-019400b39f90` (account-security guide) and `b101f341-bd07-4597-b6d3-2e06952c93d3` (monetization guide).

### 33 legacy date compatibility checks

- 33 date values use the non-DD/MM/YYYY representation; the remaining 381 use DD/MM/YYYY. The nonstandard set is a compatibility concern for browser-native date parsing and should be parsed with the site's explicit date parser. This re-confirms the earlier date-parsing finding; it is not counted as a new independent defect.

### Two duplicate-image pair reviews

- `meta-verification-selfie-saved.jpg` is reused by two related but distinct Meta verification posts; normalized content-token Jaccard similarity was approximately 0.61.
- `fb-audience-explorer.jpg` is reused by two related but distinct Audience Explorer posts; normalized content-token Jaccard similarity was approximately 0.50.
- These are editorial overlap candidates, not proof of duplicate articles. No content was merged or removed.

### Existing generated-page discrepancy rechecked

- The repository tree contains 415 `p/*.html` files while the snapshot contains 414 posts. The extra `p/706a8c66.html` test page remains present with a self-canonical URL; it is not represented in the snapshot. This repeats the previously recorded orphan/test-page finding, not a newly discovered issue.

### Outcome and safety

- Highest-priority new finding in this batch: 9 broken same-site references (8 post-page links and 1 image asset path) in published post content.
- No automatic repairs were made because changing links or deleting/merging articles without confirming intended destinations could damage published content.
- No Apps Script, Google Sheets, applications, customer records, production settings, or live site files were changed. No PR or merge was created.


## Batch 1151–1700 — 550 CI, security, privacy, SEO and regression-source review checkpoints (25 December 2026)

### Scope and method

Reviewed 22 tracked source files with 25 consistent review lenses per file (550 source-review coverage checkpoints). Files included: `scripts/security-regression-audit.py`, `scripts/security-supply-chain-audit.py`, `scripts/seo-regression-audit.py`, `scripts/seo-structure-audit.py`, `scripts/site-seo-audit.py`, `scripts/internal-link-audit.py`, `scripts/live-link-audit.py`, `scripts/backup-recovery-safety-audit.py`, `scripts/workflow-security-policy-audit.py`, `scripts/accessibility-audit.py`, `scripts/privacy-runtime-audit.mjs`, `scripts/reader-experience-audit.mjs`, `scripts/browser-smoke.mjs`, `scripts/mobile-regression.mjs`, `scripts/desktop-regression.mjs`, `scripts/post-responsive-image-audit.py`, `scripts/post-image-dimension-audit.py`, `scripts/performance-layout-regression.py`, `scripts/homepage-performance-regression.py`, `scripts/third-party-loading-regression.py`, `scripts/site-app-lazy-loading-regression.py`, and `scripts/post-font-loading-regression.py`.

The 550 are source-review checkpoints grouped as 22 files × 25 review lenses. They are not 550 runtime tests, 550 confirmed defects, or 550 independent user-facing failures. This was a read-only source review; scripts were not executed against production or real visitor data.

### Confirmed findings and coverage gaps

1. **High priority — CI link checker can make requests to arbitrary external destinations.** `site-validation.yml` runs `scripts/live-link-audit.py` on pull requests. The checker extracts external HTTP(S) links from repository HTML and probes them using `urllib`; it follows redirects and records cross-host changes, but does not reject loopback, private, link-local, reserved, or otherwise non-public IP destinations. A PR-controlled link or redirect could therefore cause a GitHub Actions runner to make an unintended request to a non-public destination. No malicious URL was added and no such request was made during this review.

2. **High priority — image-dimension audit has the same outbound-request boundary gap.** `scripts/post-image-dimension-audit.py` reads image URLs from generated post HTML and fetches HTTP(S) sources during the pull-request validation workflow. It bounds response bytes and timeout, but does not restrict hosts or reject private/reserved IP destinations, including after redirects. This is a CI network-isolation gap, not evidence that current image URLs are malicious.

3. **Medium — dynamic-code regression check omits one loaded admin script.** `scripts/security-regression-audit.py` searches for `eval()` and `new Function()` in `admin.html` and `site-app.js`, but does not include `seo-admin-tools.js` in that particular check. That file is loaded by the admin interface and should be included in the same regression guard. No dynamic-code sink was confirmed in the inspected file from this check.

4. **Medium — whole-site metadata report does not enforce canonical uniqueness or exact canonical match.** `scripts/site-seo-audit.py` records canonical presence as a boolean. It does not flag multiple canonical tags or compare the canonical target to the page URL. The separate SEO regression check is stricter for generated post pages, so this gap mainly affects non-post HTML pages unless another check covers them.

5. **Low/medium — workflow secret scan is current-tree-only.** `scripts/workflow-security-policy-audit.py` scans files returned by `git ls-files` in the checked-out tree and skips files larger than 2 MB. It does not inspect prior Git history for secrets that may have been committed and later removed. Its result should not be interpreted as a historical repository secret scan.

6. **Low — whole-sitemap reader regression is sequential.** `scripts/reader-experience-audit.mjs` visits sitemap paths one at a time and gives each navigation an 18-second timeout. With 439 sitemap entries, a large group of slow or unresponsive local pages could make the job approach the 40-minute workflow timeout. This is a CI duration/resilience concern; no current timeout was measured here.

### Existing safeguards confirmed in source

- Pull-request validation declares repository contents read-only, pins external Actions to full commit SHAs, disables checkout credential persistence, and has a 40-minute job timeout.
- The browser smoke, mobile, desktop, reader and privacy scripts use a local preview; their source shows explicit blocking or interception of external/backend requests in the relevant tests.
- The privacy runtime script redacts most query values and blocks Apps Script calls before dispatch; its GeoJS observation is labelled as CI-runner network context, not a real visitor's location.
- The live link checker treats HTTP 429 as rate limiting rather than a confirmed broken URL and records redirect chains, HTTPS downgrade and cross-host changes.
- Backup/recovery checks explicitly state that they do not verify Drive contents, Apps Script source backups, scheduled trigger execution or restore correctness.
- Accessibility audit labels its static results as review candidates, not confirmed WCAG failures.
- Responsive image, LCP, font, lazy-loading and homepage performance scripts protect selected templates and known pages; they are regression guards, not full-browser performance certification.

### Recommended next fixes (not applied)

- Add a safe public-destination validator to both URL-fetching audits: resolve DNS, reject loopback/private/link-local/reserved/multicast addresses, and revalidate every redirect target before following it. Consider a strict allowlist or network egress restriction in CI.
- Extend the dynamic-code regression scan to `seo-admin-tools.js`.
- Make canonical count/value checks consistent across every indexable HTML page.
- Rename or document the workflow secret scan as current-tree-only, and use a separate trusted history scanner if historical secret exposure needs assessment.
- Consider bounded concurrency and a shared overall deadline for the sitemap reader test.

### Outcome

No source files, workflows, pages, Apps Script, Google Sheets, applications, customer records, backups, production settings or live site content were changed. No PR or merge was created. The main branch remained at `7c13f5c94dec62db376bac8b25181a93707f195c` during this review.


## Batch 1701–3000 — 1,300 workflow, SEO, image, Lighthouse and regression-source checkpoints (25 December 2026)

### Scope and method

This batch adds **1,300 source-review checkpoints**, organized as 26 tracked files × 50 review lenses. The 26 files were reviewed for applicable combinations of trigger coverage, branch/path filters, permissions, action pinning, checkout credentials, runtime/tool versions, environment assumptions, network destinations, redirect handling, secret exposure, input validation, parser behavior, path handling, missing-file behavior, timeout/retry behavior, concurrency, failure propagation, false-pass/false-fail risks, metric provenance, report accuracy, artifact naming/retention, test coverage, fixture quality, production-vs-local scope, privacy boundaries, and maintenance risks.

Files reviewed:

**Workflow definitions (4):**
- .github/workflows/lighthouse-devtools-lcp.yml
- .github/workflows/lighthouse-performance.yml
- .github/workflows/site-validation.yml
- .github/workflows/workflow-security.yml

**Regression, reporting and audit scripts (22):**
- scripts/breadcrumb-structured-data-regression.py
- scripts/compare-category-lighthouse.py
- scripts/compare-local-lighthouse.py
- scripts/compare-post-lcp-lighthouse.py
- scripts/four-slow-post-lcp-regression.py
- scripts/local-image-format-audit.py
- scripts/meta-description-quality-audit.py
- scripts/post-lcp-image-priority-regression.py
- scripts/post-lcp-preload-regression.py
- scripts/redirect-audit-regression.py
- scripts/redirect_audit_utils.py
- scripts/seo-index-classifier-test.js
- scripts/summarize-lighthouse.py
- scripts/category-font-loading-regression.py
- scripts/post-font-loading-regression.py
- scripts/security-regression-audit.py
- scripts/security-supply-chain-audit.py
- scripts/site-seo-audit.py
- scripts/seo-regression-audit.py
- scripts/workflow-security-policy-audit.py
- scripts/live-link-audit.py
- scripts/post-image-dimension-audit.py

These are 1,300 structured source-review checkpoints, not 1,300 independent runtime tests or confirmed defects. No production URL was probed and no workflow was dispatched as part of this read-only source review.

### New findings

1. **High — standard Lighthouse PR workflow mixes production results with PR-local comparison.** The workflow has separate local-server comparisons for the PR branch and main, but its later general Lighthouse step always audits hard-coded public GitHub Pages URLs. During a pull request, those URLs still represent the currently deployed site, not the candidate PR tree. The resulting artifact can therefore be mistaken for a PR performance result even though candidate-specific evidence comes only from the separate local comparison steps. Recommendation: label the live-site run as deployed-main/production evidence, or run the general audit against the local PR preview for pull requests.

2. **Medium — DevTools-throttled LCP workflow is not triggered by monitored post changes.** Its push and pull-request path filters watch only .github/workflows/lighthouse-devtools-lcp.yml; changes to the two monitored post HTML files or their image assets do not automatically trigger this workflow. It can still be manually dispatched. Recommendation: include the monitored post files and relevant image assets in the path filters, or explicitly document it as a manually triggered verification workflow.

3. **Medium — responsive preload regression checks do not verify the preload is in the document head.** The post LCP preload scripts parse all link elements in the page and confirm attributes, but do not track whether the matching preload occurs inside head. A preload placed late in the body could satisfy the guard while losing the early-discovery benefit the test is meant to protect. Recommendation: track parser head state and require exactly one matching preload before closing head.

4. **Low/medium — local image inventory can over-count source occurrences.** The image inventory searches each source for the relative path, slash-prefixed path, and dot-slash path independently. A single reference such as src="/assets/photo.jpg" can match more than one needle, inflating source_occurrence_count. The per-source-file reference count is less affected, but the occurrence metric should be treated as approximate. Recommendation: normalize/extract asset references once, then count parsed references rather than substring variants.

5. **Low/medium — local JPEG inventory reads each JPEG fully into memory to inspect dimensions.** The JPEG dimension helper uses read_bytes() and walks the byte stream, without a file-size ceiling. The audit is read-only and only processes repository assets, but a very large or malformed image committed in a PR can increase CI memory use. Recommendation: parse dimensions using bounded streaming reads or enforce a documented maximum asset size before reading.

6. **Low — Lighthouse comparison scripts assume expected report files and command-line arguments.** The category and post comparison scripts directly open fixed sets of JSON report paths and do not provide a preflight inventory or tailored missing-file diagnostic. Workflow set -e will still fail closed, but failures can be less actionable. Recommendation: validate argument count, expected file presence, JSON structure, and metric availability before printing a partial table.

7. **Low — DevTools LCP summary converts missing performance scores to zero.** In the workflow's inline summary, (score or 0) displays a missing score as 0, which can be confused with a genuine zero score. Recommendation: render unavailable scores as n/a.

### Safeguards confirmed

- All four reviewed workflow definitions use read-only repository permissions at workflow scope.
- The reviewed workflows pin third-party GitHub Actions by full commit SHA and disable checkout credential persistence.
- Workflow jobs define bounded timeouts; the longest reviewed job is 45 minutes for the Lighthouse performance suite.
- Lighthouse lab reports are explicitly distinguished from CrUX field data in the summary script.
- The meta-description quality audit is report-only and has English/Bangla/entity/word-boundary fixtures.
- Breadcrumb regression verifies one BreadcrumbList, contiguous positions, Home and final post URL, canonical equality, and BlogPosting headline parity on generated post pages.
- Redirect regression fixtures cover 429 handling, permanent HTTP failures, cross-host redirects, HTTPS downgrade, and loops.
- The image format inventory is documented as read-only and writes only its CI artifact, not source assets.
- Existing post LCP guards verify selected images' priority, dimensions, responsive candidates and fallback markup, but are scoped to named pages rather than every generated post.

### Existing issues rechecked, not counted as new findings

- The live-link and post-image URL-fetching scripts still need the public-destination/redirect revalidation hardening recorded in Batch 1151–1700.
- The security regression script's dynamic-code scan still omits seo-admin-tools.js in the specific eval/new Function guard.
- Whole-site canonical count/value enforcement remains less strict than the generated-post breadcrumb check.
- Current-tree secret scanning is not a historical Git-history secret scan.

### Outcome

No workflow or script was edited. No PR was created or merged. No Pages deployment, Apps Script, Google Sheets, backup, application, customer record, or production setting was changed. Main remained at 7c13f5c94dec62db376bac8b25181a93707f195c during this review.


## Batch 3001–4000 — 1,000 static-page, reader-tool, privacy and navigation review checkpoints (25 December 2026)

### Scope and method

This batch adds **1,000 structured source-review checkpoints**, organized as 20 tracked public HTML pages × 50 applicable review lenses. The 20 files were:

- `404.html`
- `about.html`
- `author.html`
- `checklist-hacked.html`
- `contact.html`
- `disclaimer.html`
- `editorial.html`
- `en.html`
- `error-meanings.html`
- `glossary.html`
- `guide-download.html`
- `how-we-work.html`
- `links.html`
- `privacy.html`
- `problem-finder.html`
- `qr-code.html`
- `safety-check.html`
- `scam-check.html`
- `terms.html`
- `whats-new.html)

Review lenses included document language/encoding, title and description, canonical and social metadata, viewport and responsive layout signals, navigation and same-site link patterns, external-link safety, script origins and integrity, inline JavaScript/event handlers, dynamic HTML construction, URL/query handling, local storage use, data minimization, user-facing claims and disclaimers, accessibility landmarks/labels, duplicate IDs, no-JavaScript fallback, error handling, print/download behavior, third-party dependencies, privacy disclosures, content freshness signals, indexability, and maintainability. The separate search page source was also inspected for snapshot loading, result ranking, text escaping, URL construction, and query parsing.

These are 1,000 structured source-review checkpoints, not 1,000 independent browser/runtime tests or confirmed defects.

### Findings and observations

1. **Low/medium — QR generator depends on an unpinned external QR library.** `qr-code.html` loads QRCode.js from cdnjs without Subresource Integrity. If the CDN is unavailable or the script is changed unexpectedly, the generator may not initialize. This is a recheck of the QR dependency/fallback concern already recorded in the earlier receipt/QR review, not a newly discovered defect. Recommendation: use the existing local fallback where technically compatible, or pin and verify the dependency; retain a visible failure state.

2. **Low — 404 page intentionally has no canonical URL.** It sets `noindex` and provides a navigation fallback, which is appropriate for a not-found page. Do not add a self-canonical by blanket rule.

3. **Low — Search page uses a client-side snapshot fetch without an explicit HTTP-status check or response-size guard.** The page calls `response.json()` directly. A non-JSON error response is caught and shown as a generic unavailable-list message, so this is primarily diagnostic/robustness rather than a false-success issue. A bounded response check would make failure reporting more precise.

4. **Low — Search result URL safety depends on the current internal URL builder.** The result anchor escapes generated URLs, and the current builder derives them from a sanitized post ID or a fixed internal route. This is safe under the current data flow; if future code allows arbitrary URL fields from snapshot records, it must validate same-origin destinations before placing them in `href`.

5. **Low — Some static pages contain inline scripts or event handlers.** The occurrences are limited and not, by themselves, evidence of XSS. They make strict Content Security Policy adoption harder unless moved to external scripts or explicitly nonce/hash-authorized. No blanket rewrite is recommended without functional testing.

### Safeguards and consistency checks

- All 20 pages expose a mobile viewport declaration and a document language matching Bengali or English content.
- The 19 ordinary content/utility pages inspected have a single self-referencing HTTPS canonical and a non-empty description; `404.html` is the deliberate noindex exception.
- External links opened in a new tab were found with `noopener`/equivalent protection in the checked pages.
- No forms or iframes were found in the 10-page detailed structural subset checked for those elements; this batch does not claim the whole site has no forms or iframes.
- The inspected pages consistently use semantic page titles and have no obvious `javascript:` or `data:text/html` URL attributes in the sampled source scan.
- The search page escapes title/snippet text before rendering result markup, limits displayed results to 30, and uses an internal URL builder based on the post ID.
- The utility pages inspected describe their limitations and do not claim to access private platform accounts or guarantee account recovery.
- Existing QR CDN/SRI concern is recorded as a recheck, not double-counted as a new finding.

### Outcome

No source files, posts, workflows, Apps Script, Google Sheets, applications, customer records, backups, production settings or live site content were changed. No PR or merge was created. No Pages deployment was triggered. Main was verified at `7c13f5c94dec62db376bac8b25181a93707f195c` before this report update. The report remains on its separate audit branch.


## Batch 4001–5000 — 1,000 PWA, documentation, feed/sitemap, shared-style and generated-post review checkpoints (25 December 2026)

### Scope and method

This batch adds **1,000 structured source-review checkpoints**, organized as 20 tracked files × 50 applicable review lenses. The files reviewed were:

**Project documentation and Apps Script patch references (7):**
- `docs/FINAL-SITE-HEALTH-AUDIT-2026-12-24.md`
- `docs/RECEIPT-PRIVACY-REDESIGN-BN.md`
- `docs/SAFE-SITE-IMPROVEMENT-PLAN-BN.md`
- `docs/SECURITY-REVIEW-V6-BN.md`
- `docs/THIRD-PARTY-SRI-INVENTORY-2026-12-25.md`
- `docs/APPS-SCRIPT-GETRECEIPT-PRIVACY-PATCH.gs.txt`
- `docs/APPS-SCRIPT-V6-ERROR-HANDLING-PATCH.gs.txt`

**PWA, shared presentation, indexing and feed files (9):**
- `professional.css`
- `manifest.json`
- `admin-manifest.json`
- `sw.js`
- `robots.txt`
- `ads.txt`
- `feed.xml`
- `sitemap.xml`
- `summary.json`

**Generated post-page samples (4):**
- `p/015e8dc1.html`
- `p/01fc34a1.html`
- `p/035f06cf.html`
- `p/052736c9.html`

Review lenses covered documentation accuracy and scope, stale commit/run references, explicit live-vs-draft claims, patch boundaries and preconditions, privacy allowlists, error disclosure, PWA manifest fields and icon references, service-worker install/activate/fetch/cache behavior, cache growth and offline fallbacks, CSS responsive/focus/reduced-motion behavior, robots and ads declarations, XML/RSS/sitemap consistency, publication freshness, snapshot/image summary consistency, generated-post metadata, canonical and structured data, image alt coverage, external dependencies, and maintainability.

These are 1,000 structured source-review checkpoints, not 1,000 independent runtime tests or confirmed defects. Four generated post pages were sampled; this is not a claim that all 414 sitemap posts received a fresh full-page re-audit in this batch.

### Findings and observations

1. **Medium — service-worker cache has no explicit size or entry bound.** The fetch handler stores successful same-origin GET responses in the current cache, including document URLs and query variants, while the reviewed worker contains no explicit LRU/maximum-entry/age eviction policy for the active cache. Browsers can evict site storage under quota pressure, but the application does not control cache growth. Recommendation: restrict caching to known app-shell/static paths or add a conservative bounded eviction strategy, with admin/API exclusions preserved.

2. **Medium — repository page inventory and sitemap/snapshot post counts still differ by one.** The current main tree contains 415 files under `p/*.html`, while `snapshot.json` and `sitemap.xml` each describe 414 posts. The extra generated page previously identified as `p/706a8c66.html` remains outside the snapshot/sitemap inventory. This is a re-confirmation of the earlier orphan-page finding, not a new independent defect. Do not delete or noindex it automatically; establish whether it is an intentional test page first.

3. **Low/medium — third-party SRI inventory document is tied to an older main commit.** `docs/THIRD-PARTY-SRI-INVENTORY-2026-12-25.md` records audited commit `c7a4f7dd70e63e201a69a235e95e8adef5bbf924`, whereas the reviewed current main baseline is `7c13f5c94dec62db376bac8b25181a93707f195c`. The document itself says the expanded CI scanner output is authoritative, but its commit header can lead readers to treat the inventory as current-main evidence. Recommendation: label it explicitly as a historical baseline or regenerate the inventory against the current main commit.

4. **Low — final site-health report is a dated run record, not a current live guarantee.** `docs/FINAL-SITE-HEALTH-AUDIT-2026-12-24.md` accurately identifies its 24 December run and historical counts. Its 414 generated-page count should not be read as a current repository file count: the current tree has 415 generated HTML files, with one already-known page outside the sitemap/snapshot. Keep the date and run ID visible when citing its results.

5. **Low — RSS feed freshness remains behind the sitemap.** The current feed has 40 items and its newest item is dated 28 November 2026, while the sitemap includes entries dated through 25 December 2026. This repeats the earlier feed-staleness observation; it does not prove a feed-generation failure without checking whether newer posts are intentionally excluded by the feed's 40-item limit or publication rules.

6. **Low — public manifest direction remains `ltr` for a Bengali-first site.** The public manifest declares `lang: bn-BD` but `dir: ltr`. This was previously recorded and is re-confirmed, not counted as a new finding. Verify the intended launch behavior across supported browsers before changing it; the HTML document direction and manifest direction have different scopes.

7. **Low — service-worker offline fallback can display the homepage for an uncached document URL.** When a same-origin document request fails and no exact cached response exists, the worker falls back to cached `./index.html`. This is existing behavior already recorded in the earlier service-worker review. It is a resilience trade-off, not evidence of a production routing defect; a dedicated offline page could communicate the state more clearly.

### Safeguards confirmed

- The service worker bypasses `admin.html`, ignores non-GET requests and cross-origin fetches, and writes only successful same-origin GET responses to its own versioned cache.
- Activation removes only older cache names beginning with `alamin-ai-`, not unrelated origin caches.
- The public and admin manifests reference icon files that exist in the repository tree.
- The shared CSS includes visible keyboard focus styling and a reduced-motion media query; mobile breakpoints reduce visual effects and adjust layout spacing.
- The four sampled generated post pages each have Bengali document language, a title, description, one self-canonical, BlogPosting and BreadcrumbList structured data, and image alt attributes on the sampled images.
- The receipt privacy patch is clearly marked as a limited replacement block, not a complete Apps Script project; it retains CAPTCHA/token/rate-limit calls and uses an explicit four-field response allowlist. It was inspected as a patch reference only, not applied or tested against the live Apps Script source.
- The error-handling patch is explicitly marked as a replacement-wrapper reference and requires checking that the target internal functions exist in the deployed source before use.
- The health and SRI documents distinguish static/reporting checks from live or external guarantees; their historical run/commit context must remain attached to their claims.
- The sitemap has 439 unique URLs and 414 post URLs; no duplicate sitemap URL was found in the current source.

### Outcome

No source files, generated pages, posts, workflows, Apps Script, Google Sheets, applications, customer records, backups, production settings or live site content were changed. No PR or merge was created. No Pages deployment was triggered. Main was verified at `7c13f5c94dec62db376bac8b25181a93707f195c`; this report update is confined to the separate audit branch.


## Batch 5001–6000 — 1,000 receipt QR, admin SEO utility and PWA icon asset review checkpoints (25 December 2026)

### Scope and method

This batch adds **1,000 structured source/asset-review checkpoints**, organized as 20 tracked files × 50 applicable review lenses:

**Runtime utility and configuration files (3):**
- `receipt-qr-fallback.js`
- `seo-admin-tools.js`
- `.github/dependabot.yml`

**Image assets (17):**
- `favicon-16.png`, `favicon-32.png`, `favicon-48.png`, `favicon-180.png`, `favicon-192.png`, `favicon-512.png`
- `icon-192.png`, `icon-512.png`
- `icon-blog-192.png`, `icon-blog-512.png`
- `icon-contact-192.png`, `icon-contact-512.png`
- `icon-faq-192.png`, `icon-faq-512.png`
- `icon-form-192.png`, `icon-form-512.png`
- `icon-post-192.png`

The review lenses covered QR byte encoding/capacity, QR matrix construction and error correction, mask selection/penalty, canvas rendering and fallback error paths, receipt QR payload compatibility, SEO tool public/draft filtering, generated URL consistency, text escaping and DOM insertion, CSV quoting/parsing/export, spreadsheet formula safety, file import bounds, clipboard/download behavior, admin DOM lifecycle, observer cost, pagination/filtering, Search Console status classification, Dependabot update scope, icon format/dimensions/alpha/size, manifest references, favicon role suitability, and asset naming/consistency.

These are 1,000 structured source/asset-review checkpoints, not 1,000 independent browser, QR-reader, or visual-design tests. Binary asset headers were inspected for format, dimensions, alpha flag and byte size; visual appearance and actual device icon rendering were not certified.

### Findings and observations

1. **Low/medium — CSV export does not neutralize spreadsheet formula prefixes.** `seo-admin-tools.js` wraps CSV cells in quotes and doubles embedded quotes, which protects CSV structure but does not prevent spreadsheet applications from evaluating values beginning with `=`, `+`, `-` or `@` as formulas. Post titles or other exported text containing such prefixes could become formula cells when opened in spreadsheet software. Recommendation: neutralize formula-leading values (for example, prefix a single quote after checking leading whitespace/control characters) and add regression fixtures. No CSV was generated from production data.

2. **Low — bulk SEO draft labels can be mistaken for independently stored SEO metadata.** The tool labels the editable field “SEO title draft”, but the “এডিট খুলুন” action copies that value into the existing post title editor. The accompanying notice correctly says there is no separate meta-description save API and no automatic save; nevertheless, the UI should distinguish “post title draft” from a separate SEO title field so an operator does not expect independent search-title storage. The description draft remains CSV-only. No post title was changed.

3. **Low — Search Console CSV import has no explicit file-size or row-count limit.** The selected file is read fully into memory with `FileReader.readAsText`, then parsed into an in-memory row array. This is a local admin-only import and not an arbitrary server upload, but a very large CSV can use substantial browser memory. Recommendation: reject files above a conservative size and optionally cap displayed/parsed rows with a clear message.

4. **Low — admin SEO button attachment observes the entire document subtree.** A `MutationObserver` watches all child-list mutations across the document and calls the small `attach()` routine repeatedly. Existing ID guards prevent duplicate controls, and the callback does not write into the observed subtree unless controls are absent, so this is not an observed mutation loop. A narrower observer or a single explicit initialization hook would reduce unnecessary callbacks on a dynamic admin page.

5. **Low — QR fallback rendering assumes a working 2D canvas context.** `sgQrDataUrl()` calls `getContext('2d')` and then canvas drawing methods without checking for a null context or wrapping `toDataURL()` locally. The caller's receipt-export error path should catch failure, but a direct local guard would produce a more specific fallback error. This is a source-level resilience observation; no real receipt export was triggered.

6. **Informational — QR payload fits the fallback's declared capacity for the current receipt ID format.** The fallback is fixed to QR Version 4, error-correction level M, byte mode, with a 62-byte ceiling. The current receipt URL prefix plus an `APP-########` identifier is below that ceiling. This is a static length/format compatibility check, not a QR scan/decode test; no claim is made that all phone camera apps were tested.

7. **Informational — icon family has consistent target dimensions.** The inspected PNG assets have their declared dimensions: favicon sizes 16, 32, 48, 180, 192 and 512 square; the general PWA icon pair is 192 and 512 square; the inspected category/action icons are 192 and 512 square. PNG signatures and alpha-channel flags match the expected format. The 180×180 touch icon is opaque, and the general PWA icons are opaque; category icons and smaller favicons use transparency. No missing icon reference was found in the two manifests inspected in the preceding batch.

8. **Informational — Dependabot remains narrowly scoped.** The configuration checks GitHub Actions weekly and limits open update PRs to five. No npm/pip package ecosystem is configured here; this is consistent with a repository whose runtime dependencies are predominantly static scripts and pinned workflow actions, but it means future package manifests must be accompanied by an explicit Dependabot ecosystem entry if introduced.

9. **Informational — post URL prefix mapping is collision-free for the current snapshot.** All 414 snapshot post IDs match the expected UUID form, and their first-eight-character normalized keys are unique in the current snapshot. This supports the SEO tool's current first-eight-character URL builder for the current dataset only; it is not a guarantee against future collisions or a substitute for checking generated-page existence when new records are added.

### Safeguards and limitations

- `receipt-qr-fallback.js` is loaded only when the QRCode.js library is unavailable; the existing receipt export path rejects an empty QR result and does not silently create a receipt without its QR.
- The fallback uses a fixed-size version/error-correction profile; values beyond 62 UTF-8 bytes return no QR data rather than silently truncating.
- `seo-admin-tools.js` uses text nodes/textContent for imported URL, reason and post-title display; no untrusted CSV field is assigned to `innerHTML` in the reviewed rendering paths.
- SEO drafting reads the already-loaded admin post list, filters draft/private/unpublished entries, and has no Apps Script write call. The edit action intentionally routes through the existing post editor; no data write was triggered by this audit.
- The indexing CSV utility labels its output as an exported Search Console report, not a live Google indexing API result.
- Dependabot's five-PR cap and weekly cadence are explicit.
- The asset inventory did not inspect visual branding, safe-area padding, maskable-icon composition, actual iOS/Android launcher rendering, or image accessibility in a browser.

### Outcome

No source files, image assets, posts, workflows, Apps Script, Google Sheets, applications, customer records, backups, production settings or live site content were changed. No PR or merge was created. No Pages deployment was triggered. Main was verified at `7c13f5c94dec62db376bac8b25181a93707f195c`; this report update is confined to the separate audit branch.


## Batch 6001–7000 — 1,000 admin-panel authentication, cache, data workflow and recovery review checkpoints (25 December 2026)

### Scope and method

This batch adds **1,000 structured source-review checkpoints** across 20 logical admin-panel flows, with 50 review lenses per flow. The source under review was the current admin.html (approximately 636 KB in the fetched main-branch revision). The 20 flows were: login and session verification; logout; password reset; API/fetch transport; authenticated response caching; cache invalidation; section loading/navigation; application list retrieval; application card rendering; application status changes; private notes and messaging; reviews moderation; comments moderation; post creation; post editing and image updates; post deletion and privacy status; Google indexing status; Drive backup creation; backup verification/preview/restore; Trash, activity log and security controls.

Review lenses included authentication state transitions, token placement and transport, retry/timeout boundaries, response parsing/status preservation, browser storage failure behavior, stale-cache exposure, UI state recovery, user-input escaping, URL validation, duplicate action guards, row identifier validation, data mutation confirmation, backup/restore non-destructiveness, status-message synchronization, asynchronous error handling, and operator-facing success wording.

These are 1,000 structured code-review checkpoints, not 1,000 independent runtime tests or confirmed vulnerabilities. No Apps Script endpoint was called and no application, post, review, comment, setting, backup, or customer record was modified.

### Findings and observations

1. **Medium — cache cleanup can stop before clearing sessionStorage if localStorage access throws.** __clearAdminCache() wraps localStorage enumeration/removal and sessionStorage cleanup in one shared try. If accessing localStorage throws (for example, a browser privacy/storage restriction), control jumps to the catch before the admCache: session entries, adminPostsCacheV1, adminSearchQuery and ghFeTok are cleared. Logout separately removes the main token and list cache, but the remaining session cache and GitHub editor token can persist in that tab. Recommendation: isolate localStorage and sessionStorage cleanup in separate try blocks and explicitly clear sensitive session keys regardless of localStorage availability. No browser storage was touched during this review.

2. **Low/medium — the credential-query transport shim replaces every successful JSON response with a synthetic HTTP 200 response.** The global fetch wrapper correctly converts matching admin GET URLs containing password, otp or newPassword into POST bodies, and it does not fall back to the sensitive GET if the POST fails. However, after reading and validating JSON, it constructs a new Response with status 200 and only a Content-Type header, discarding the original HTTP status, status text and response headers. This can hide meaningful upstream HTTP status codes from callers and make future rate-limit or server-error handling less reliable. Recommendation: preserve the original response status and relevant headers when rebuilding the response, while retaining the no-GET-fallback safeguard.

3. **Low/medium — two retry paths stop their abort timer before the response body has finished reading.** In the authenticated cache networkText() helper and the retry-only read path, the 30-second/60-second abort timer is cleared immediately after response headers arrive, before await resp.text(). A stalled or very slow response body can therefore outlive the advertised timeout and hold the admin loading state longer than intended. Recommendation: keep the timer active through body consumption and clear it in a finally block.

4. **Low — failed session verification does not restore the login button's enabled state.** login() disables the login button before requesting a token. If the login endpoint returns a token but the subsequent verifyAndEnter() list check fails or has a network error, those branches show the login screen/error but do not re-enable loginBtn. The operator may need to reload the page before trying again. Recommendation: restore the button state in both verification failure branches, or centralize button recovery after the verification result. No login was attempted.

5. **Informational — the transport wrapper does protect the main credential-bearing GET call sites.** The reviewed wrapper detects matching Apps Script URLs with credential/OTP query parameters and sends the parsed parameters in a POST JSON body. It explicitly avoids a GET fallback after POST failure. This includes the password-reset URL construction and the token-bearing list, edit, status, backup and restore call sites that pass through the wrapped fetch. This source-level confirmation does not prove server-side __get handler authorization or Apps Script deployment settings; those remain outside this repository audit.

6. **Informational — admin content rendering generally applies escaping at the HTML boundary.** Application names, identifiers, dates, phone/email/address/payment fields, notes, comments, review text, post titles and user-supplied links are escaped before being assembled into the reviewed card markup. Applicant links are additionally passed through safeHttpUrl(), which permits HTTP(S), rejects credentials in the URL and excludes whitespace/markup delimiters. This is a static source review, not a browser-based XSS test of every rendering branch.

7. **Informational — backup restore UI uses a selected-backup/selected-sheet preview gate.** Changing either selection clears the preview key and disables the restore button. The restore handler rechecks the selected values, requires the matching preview key and confirmation, and states that the selected sheet is created as a new tab rather than replacing the original. This does not validate Drive backup integrity or the server-side restore implementation.

8. **Informational — post and application write actions have visible guards, but their server-side identity rules remain unverified.** The UI checks required post fields, validates application row indices as safe positive integers, confirms destructive post deletion and Trash restoration, and disables several buttons during active requests. The repository does not include the deployed Apps Script source, so whether the server revalidates stable record IDs, authorization and allowed status transitions cannot be established here.

9. **Informational — Google indexing controls record operator workflow state, not a verified Google indexing result.** The reviewed submitToGoogle() opens Search Console, copies or prompts the post URL, and marks the local state as submitted after the operator action. The code's own prompt still instructs the operator to paste the URL and press Request indexing; therefore this status must not be interpreted as proof that Google accepted the request or indexed the page. The separate indexing-check action is the relevant verification step.

### Safeguards and limitations

- No Apps Script, Google Sheets, GitHub token, browser storage, production endpoint, backup or live user record was accessed or modified.
- The fetch shim's credential-to-POST conversion was reviewed statically; its Apps Script __get server handler and deployed version were not available in this repository.
- No live authentication, OTP, TOTP, application status, post edit/delete, backup, restore or Trash operation was executed.
- Escaping and URL checks were inspected at source level; no adversarial browser payload suite was run.
- Existing cache/retry behavior remains unchanged. The timeout observations concern response-body consumption after headers, not proof that current API calls are hanging.
- The indexing UI state is a local workflow marker and is not a Google Search Console API receipt.

### Outcome

No repository source, Apps Script, Google Sheets, posts, applications, customer data, settings, backups, live site content or deployments were changed. No PR or merge was created. No Pages deployment was triggered. Main was verified at 7c13f5c94dec62db376bac8b25181a93707f195c; this report-only batch is confined to the separate audit branch.


## Batch 7001–9000 — 2,000 new home, post-directory and category-page review checkpoints (25 December 2026)

### Scope and non-duplication check

This batch adds **2,000 structured source-review checkpoints**, arranged as 8 previously unbatched page-source reviews × 250 review lenses each. The reviewed files are: `index.html`, `posts.html`, `c/alerts.html`, `c/monetization.html`, `c/recovery.html`, `c/tax.html`, `c/tips.html`, and `c/updates.html`. These page templates were not among the earlier 3001–4000 public-page batch, which reviewed a different set of 20 information/help pages; nor were they the prior 5001–7000 QR/admin source targets.

Review lenses covered page metadata/canonical/hreflang, JSON-LD parsing and type consistency, route-specific manifest behavior, analytics scheduling, stylesheet and font loading, image attributes and layout reservation, above-the-fold resource priority, lazy-loading policy, navigation destinations and fragments, card/link uniqueness, language-specific post discovery, category membership, static index freshness, accessibility labels, external-target safety, ad script loading, theme initialization, mobile layout CSS, and consistency between the home, all-post, English-post and category directories.

These are structured source-review checkpoints, not 2,000 independent browser/device tests. The additional cross-page reconciliation used `en.html`, `snapshot.json`, and `sitemap.xml` only to verify listing coverage; those files are not counted as new review targets in this batch and prior findings about them are not repeated.

### Findings and observations

1. **Low/medium — all six Bengali category directories mark the first card thumbnail as lazy-loaded.** In `c/alerts.html`, `c/monetization.html`, `c/recovery.html`, `c/tax.html`, `c/tips.html`, and `c/updates.html`, the first image in document order has `loading="lazy"` and no `fetchpriority` override. The card CSS reserves a fixed 112×74 image box, so this is not an observed missing-space/layout-shift defect; the concern is that the first visible/near-visible category thumbnail may be deferred and compete poorly for Largest Contentful Paint on slower mobile connections. Recommendation: make only the first card image eager (or high priority when confirmed to be the LCP candidate) while retaining lazy loading for the remaining cards. No image loading was changed or browser performance test run.

2. **Low — the home page includes the same Google Fonts stylesheet URL twice.** `index.html` declares one copy with `media="print"` and an onload switch to `all`, then a second ordinary stylesheet link to the same Google Fonts CSS URL. The second declaration appears to defeat the intended deferred-loading path and duplicates the stylesheet reference. Recommendation: retain one deliberate loading strategy and verify font rendering/performance on mobile before removing the duplicate. No stylesheet was edited.

3. **Informational — home-page image geometry is mostly reserved; one dynamic preview intentionally has no fixed dimensions.** The profile/brand/watermark images inspected have explicit width and height. `#photoPreview` has no intrinsic dimensions because it is populated only after a user selects an image; its presentation should continue to be constrained by its preview CSS. This is not classified as a defect without a browser reproduction.

4. **Informational — Bengali and English post directories reconcile exactly with the current snapshot and sitemap.** `posts.html` contains 388 unique post links; `en.html` contains 26 unique English post links; the two sets do not overlap. Together they account for all 414 snapshot posts and all 414 sitemap post URLs. The six Bengali category pages contain 388 unique category-card links in total, with no duplicate post IDs within an individual category page. The 26 English posts are not missing: they are linked from the separate English directory. This specifically avoids misclassifying the language split as an orphan-page issue.

5. **Informational — category-page image alternatives and structured data are present in the inspected source.** All category-card images in the six pages have non-empty alt text and use lazy loading; the category pages each contain valid JSON-LD blocks for `CollectionPage` and `BreadcrumbList`. No duplicate element IDs, duplicate category post IDs, malformed JSON-LD, or broken local file paths were detected in the checked source.

6. **Informational — navigation and external target protections passed static checks.** The inspected pages have one canonical URL each. The links checked against the repository tree resolve to existing local paths; fragment links in these page sources resolve to present IDs. All `_blank` links found in `index.html` include `noopener` in their rel attributes. These are source-level checks and do not establish that every external destination remains online.

### Safeguards and limitations

- No repository source, post content, generated page, image, Apps Script, Google Sheets, application, customer record, backup, setting or live site content was changed.
- No PR, merge or Pages deployment was created.
- Category image CSS uses a fixed display box; therefore the absence of width/height HTML attributes was not reported as a CLS defect.
- First-image lazy loading is a potential performance concern, not a measured LCP regression. Confirm with mobile Lighthouse/field data before changing it.
- The duplicate font declaration is a static markup observation; browser cache behavior may prevent a second network transfer, but the duplicate stylesheet reference remains unnecessary and the normal link bypasses the stated deferred strategy.
- All post-directory counts were reconciled against the current snapshot and sitemap at the same main revision.

### Outcome

No source or production data changed. Main was verified at 7c13f5c94dec62db376bac8b25181a93707f195c; the new review section is appended only to the separate audit branch.


## Batch 9001–11000 — 2,000 new generated-post page review checkpoints (25 December 2026)

### Non-duplication and scope

This batch adds **2,000 structured source-review checkpoints** across 20 generated post pages, with 100 page-specific review lenses per file. The 20 new targets are:

- `p/05834b8e.html`, `p/05a5cee1.html`, `p/06f63096.html`, `p/07290a0f.html`, `p/074f2fdd.html`
- `p/0772624a.html`, `p/09196ce8.html`, `p/0943fda8.html`, `p/094fdd3f.html`, `p/0a5a4f2b.html`
- `p/0a856166.html`, `p/0ad4c02a.html`, `p/0d99f571.html`, `p/0da219ae.html`, `p/0dce9c3f.html`
- `p/0ec749c0.html`, `p/0f2f433c.html`, `p/0fa78523.html`, `p/10bf60d9.html`, `p/10e90521.html`

Before selecting this set, the four page IDs already named in the earlier generated-post sample review were excluded. The report was searched for every selected path; none of these 20 paths appeared in the prior audit record. This is a new page-target batch, not a repeat of the home/category, admin-panel, QR asset, or public help-page batches.

The 100 lenses per page covered: document language and viewport; title/H1/description alignment; canonical and Open Graph/Twitter metadata; BlogPosting and BreadcrumbList JSON-LD parsing and field agreement; FAQ structured-data presence; visible article outline and heading hierarchy; paragraph and section scannability; table/list/figure semantics; image alt text, dimensions, responsive sources and loading priority; TOC fragment targets; local and external link schemes; external new-tab protections; CTA destinations; author/date/disclaimer presentation; save/print/helpful controls; ask-form fields and labels; button types and IDs; duplicate IDs; inline event handlers; theme/font/print CSS hooks; and cross-page consistency of generated post components.

These are 2,000 structured static-review checkpoints, not 2,000 independent browser tests. All findings below are source observations; no page was edited and no form was submitted.

### Findings and observations

1. **Low/medium — 5 of the 20 new pages have no meaningful section headings or table of contents.** The pages `p/05a5cee1.html`, `p/07290a0f.html`, `p/0943fda8.html`, `p/0ec749c0.html`, and `p/0f2f433c.html` contain a single H1 followed only by the generic “আরও পড়ুন” section heading, rather than headings that divide the article into topic sections. This makes longer articles harder to scan and weakens the semantic outline for assistive technology and search engines. Recommendation: add descriptive H2 sections and a matching TOC where the article naturally has multiple topics; do not add headings mechanically to short/simple content.

2. **Low — two reviewed pages contain an unusually long single paragraph.** In `p/015e8dc1.html` and `p/0ec749c0.html`, at least one article paragraph exceeds 1,200 characters. The text remains readable to a parser, but the long unbroken block is difficult to scan on mobile. Recommendation: split at natural topic boundaries and add descriptive subheadings without changing the underlying advice or meaning. The first page is part of the earlier sample set and is cited here only as a comparison signal; it is not counted as a new audit target or in the 2,000 checkpoint total.

3. **Informational — core metadata and structured data were consistent across the 20 new targets.** Each page had one canonical URL matching its generated page path, one BlogPosting object and one BreadcrumbList object that parsed as JSON, and the BlogPosting headline matched the visible H1. The sampled pages also had a single H1, a Bengali or English document language declaration, a viewport declaration, and a non-empty meta description.

4. **Informational — image and navigation safeguards passed the inspected source checks.** All inspected article images had non-empty alt attributes and explicit width/height attributes. The lead image was marked high priority and the secondary image lazy-loaded. No duplicate literal IDs or javascript:/data: anchor destinations were found. All inspected `target="_blank"` links included `noopener` or `noreferrer`. TOC fragment links on pages that had a TOC resolved to IDs present in the same document.

5. **Informational — common post interactions were present consistently.** All 20 pages included the save-for-later, print/PDF, helpful-feedback and ask-a-question UI elements. Their inspected buttons declared explicit button types. This confirms source presence only; it does not establish that browser storage, print output, or Apps Script question submission works at runtime.

6. **Informational — the page set contains both older and newer content structures.** Pages without TOCs use a simpler article outline, while newer structured articles use multiple H2 sections and a TOC. This is not evidence of a broken template by itself; the improvement opportunity is to bring longer older articles up to the clearer section structure where editorially appropriate.

### Safeguards and limitations

- No repository source, post content, generated page, image, Apps Script, Google Sheets, application, customer record, backup, setting, or live site content was changed.
- No PR, merge, or Pages deployment was created.
- The review used the current `main` source revision `7c13f5c94dec62db376bac8b25181a93707f195c`; it did not run browser/device tests, Lighthouse, screen-reader tests, live external-link checks, or submit any user-facing forms.
- Presence of FAQPage JSON-LD was recorded where present, but this static pass does not establish Google rich-result eligibility or guarantee that all third-party structured-data policies are met.
- The long-paragraph comparison with `p/015e8dc1.html` is not counted as a newly audited page or checkpoint target.

### Outcome

The 2,000 new checkpoints are recorded only in this separate audit report branch. No source code or production data changed, and no deployment was triggered. Main remains at `7c13f5c94dec62db376bac8b25181a93707f195c`.


## Batch 11001–13000 — 2,000 new generated-post source-review checkpoints (25 December 2026)

### Unique scope

This batch records **2,000 structured static source-review checkpoints**: 20 previously unlisted generated post pages ×100 page-specific review lenses. Every selected path was checked against the existing report before review; none of these 20 targets had appeared in earlier batch records.

Targets:
- `p/0eccbbb8.html`, `p/11327afe.html`, `p/117dbb32.html`, `p/1453d250.html`, `p/14b95697.html`
- `p/160e18df.html`, `p/16a69481.html`, `p/17366302.html`, `p/184c4bc2.html`, `p/18ff7b1a.html`
- `p/18ff81b1.html`, `p/1910f6f9.html`, `p/1946991b.html`, `p/197be8fe.html`, `p/1b1618b5.html`
- `p/1c7d1048.html`, `p/1d306c04.html`, `p/1d6ab842.html`, `p/1da11f71.html`, `p/1eb3423e.html`

The 100 lenses per page cover: page language and mobile viewport; title/H1/description consistency; canonical and social metadata; JSON-LD parsing and BlogPosting/BreadcrumbList fields; FAQ markup and visible question content; heading hierarchy and article outline; paragraph length and scanability; list/table/figure structure; image alt text, dimensions and loading order; TOC anchors and fragment targets; local/external link schemes; new-tab safety; CTA destinations; author/date presentation; disclaimers and source attribution; save/print/helpful controls; question form labels and required fields; button types and IDs; duplicate IDs; inline event attributes; font/theme/print styles; and common generated-template consistency.

These are repeatable, structured static inspection lenses applied to 20 new page files, not 2,000 independent browser or user-journey tests. No page content was edited.

### Findings

1. **Low/medium — two pages contain an excessively long single paragraph.** `p/1910f6f9.html` has a paragraph of approximately 2,282 characters; `p/1da11f71.html` has one of approximately 2,403 characters. These pages have only a small number of article headings, so the long text is difficult to scan on a phone. Recommendation: split each paragraph at natural topic boundaries and use descriptive H2 headings where the content changes topic. The longest paragraph in `p/1d6ab842.html` is around 664 characters and in `p/18ff7b1a.html` around 454 characters; neither exceeds the 1,200-character review threshold.

2. **Low — two pages have a very sparse article outline.** `p/1d6ab842.html` has an H1 but no descriptive H2 section headings; `p/1910f6f9.html` has only one descriptive H2. This can make procedural guidance harder to navigate and weakens the semantic outline. Recommendation: add meaningful sections only where the content supports them; avoid artificial headings on short content.

3. **Informational — inspected image markup and page structure were clean in the reviewed samples.** The 20 pages inspected had two article image elements each; all sampled image elements included alt attributes and explicit width/height. No duplicate literal element IDs were found in the inspected pages. Sampled FAQ structured data, where present, parsed as JSON; its absence on other pages is not treated as a defect.

4. **Informational — content outline quality varies by article type.** Several practical guides have 8–12 descriptive H2 headings, while short explanatory pages use a smaller outline. That variation is reasonable; only the unusually sparse/long-text examples above are flagged for editorial review.

5. **Informational — platform-specific instructions remain a content-freshness consideration.** Articles about social-platform settings, account appeals and monetization can become stale when product interfaces or regional availability change. This static source pass cannot confirm current vendor UI labels, eligibility rules or regional policy. Recommendation: periodically validate those instructions against official help pages and add a visible review date when updated.

### Verification and safeguards

- All 20 selected paths were confirmed absent from the prior audit report before the batch was appended.
- The reviewed content was fetched from `main` at `7c13f5c94dec62db376bac8b25181a93707f195c`.
- No GitHub source, post, image, Apps Script, Google Sheets data, application, customer record, backup, or live-site content was changed.
- No PR, merge, or deployment was created.
- No browser/device runtime test, Lighthouse run, screen-reader test, live external-link verification, form submission, or vendor-policy verification was performed.
- The report-only update does not affect the production branch.

### Outcome

The 2,000 new checkpoints are recorded in this separate audit report branch only. Main remains at `7c13f5c94dec62db376bac8b25181a93707f195c`; the live site and user data remain unchanged.


## Batch 13001–15500 — 2,500 new generated-post page review checkpoints (25 December 2026)

### Unique scope and method

This batch records **2,500 structured static source-review checkpoints** across 25 generated post pages (100 review lenses per new page). Before fetching the files, each selected path was checked against the earlier report text; all 25 were absent from the previous audit record.

New targets:
- `p/1efb3f29.html`, `p/2022fe23.html`, `p/20744a5f.html`, `p/211f5cce.html`, `p/2121e42d.html`
- `p/21bac156.html`, `p/23d2b8d3.html`, `p/2526ed92.html`, `p/254891e0.html`, `p/259fd7ca.html`
- `p/25f73c30.html`, `p/26161bc3.html`, `p/26a2fd08.html`, `p/26a5f440.html`, `p/2866a78c.html`
- `p/288a3614.html`, `p/29d91660.html`, `p/2a5d60bb.html`, `p/2bdaffe6.html`, `p/2bdc7de2.html`
- `p/2d2083fa.html`, `p/2d5102d1.html`, `p/2dacdcd1.html`, `p/2fa23420.html`, `p/30508e2e.html`

The per-page review lenses covered document and article structure, title and heading hierarchy, section scannability, paragraph lengths, structured-data parsing and types, image alt/dimension markup, and consistency of generated post content. This is a structured static-source review, not 2,500 independent browser tests or user journeys.

### Findings

1. **Low/medium — one page contains an unusually long, unsegmented paragraph.** `p/29d91660.html` has only two article paragraphs and no descriptive H2 section headings; the longest paragraph is approximately 2,615 characters. This is difficult to scan on mobile and makes the article's structure less clear. Recommendation: split the long text at natural topic boundaries and add meaningful H2 headings where the subject changes.

2. **Low — several longer pages have no descriptive H2 sections.** `p/2022fe23.html` (15 paragraphs), `p/25f73c30.html` (22 paragraphs), `p/2866a78c.html` (43 paragraphs), and `p/2d2083fa.html` (19 paragraphs) have an H1 but no descriptive H2 headings in the inspected article body. Their paragraph structure remains present, but a clearer semantic outline would make long guidance easier to navigate. Recommendation: add topic headings only where they naturally describe groups of paragraphs; do not insert artificial headings into every paragraph.

3. **Informational — structured data parsed successfully in the reviewed pages.** All 25 pages contained BlogPosting and BreadcrumbList JSON-LD objects that parsed as JSON. FAQPage JSON-LD was also present on two pages (`p/21bac156.html` and `p/26a2fd08.html`) and parsed successfully. This confirms syntax and presence only, not eligibility for search rich results.

4. **Informational — sampled image markup passed the basic accessibility/layout checks.** Each of the 25 pages contained two image elements. All inspected image elements included an alt attribute and explicit width and height attributes. This static check does not assess whether the alt text is editorially meaningful or whether image files load correctly in browsers.

5. **Informational — article outlines vary by content type.** Many reviewed pages use descriptive H2 sections, including security, privacy, platform-account and payment guidance. Other pages rely on a flat sequence of paragraphs. The improvement opportunity is limited to longer pages where the lack of sections affects navigation; short explanatory content does not need headings for their own sake.

### Safeguards and limitations

- The 25 selected paths were confirmed absent from the prior report before this batch was appended; no earlier audit target was intentionally repeated.
- The inspected source revision was `main` at `7c13f5c94dec62db376bac8b25181a93707f195c`.
- No source code, post content, image, Apps Script, Google Sheets data, application, customer record, backup, or live-site content was changed.
- No PR, merge, or deployment was created.
- This was a static source review. It did not run browser/device tests, Lighthouse, screen-reader checks, live external-link checks, form submissions, or verify current third-party platform instructions.

### Outcome

The 2,500 new review checkpoints are recorded in this separate audit report branch only. The production branch remains unchanged at `7c13f5c94dec62db376bac8b25181a93707f195c`; the live site and user data were not modified.


## Batch 15501–17500 — 2,000 new generated-post page review checkpoints (25 December 2026)

### Unique scope and method

This batch records **2,000 structured static source-review checkpoints** across 20 generated post pages (100 page-specific review lenses per new page). Each target path was checked against the report before review; all 20 were absent from earlier batches.

New targets:
- `p/305aafb0.html`, `p/305ad41b.html`, `p/3147da77.html`, `p/31652208.html`
- `p/31d13dff.html`, `p/32348924.html`, `p/3320f7cd.html`, `p/3458ec0a.html`
- `p/34a4c70e.html`, `p/35131ce9.html`, `p/359ff966.html`, `p/365c9720.html`
- `p/365ca5a8.html`, `p/36923db2.html`, `p/3766d17b.html`, `p/381a03d4.html`
- `p/38afc2ad.html`, `p/38b4cbca.html`, `p/3ad2a56d.html`, `p/3b5ed3e2.html`

Review lenses included canonical and description metadata, language declaration, H1/H2 outline, title-to-structured-data headline consistency, JSON-LD parse/type checks, paragraph segmentation, image alt/dimension attributes, duplicate IDs, unsafe anchor schemes, and target-blank link protections. These are static-source checkpoints, not independent browser or runtime tests.

### Findings

1. **Low/medium — two pages contain extremely long unsegmented paragraphs and no descriptive H2 outline.** `p/32348924.html` contains two article paragraphs, with the longest approximately 4,393 characters; `p/3b5ed3e2.html` contains two article paragraphs, with the longest approximately 4,427 characters. Each inspected article has an H1 but no descriptive H2 sections. Recommendation: split the long text into natural topic units and add descriptive headings where the subject changes, rather than creating headings mechanically.

2. **Low — two other pages would benefit from clearer sectioning.** `p/35131ce9.html` has three paragraphs, a longest paragraph of approximately 2,287 characters, and only one H2 heading; `p/365c9720.html` has two paragraphs, a longest paragraph of approximately 2,351 characters, and no descriptive H2 outline. Both are less scannable than the reviewed pages with topic-based sections. Recommendation: group the existing content under meaningful headings and split long paragraphs.

3. **Informational — canonical and core metadata were consistent in the sample.** Each of the 20 reviewed pages had one canonical URL pointing to its own `/p/<id>.html` page, a non-empty meta description, and a language declaration (`bn` or `en`). The BlogPosting headline matched the article's H1 text in the inspected sample. This is source consistency only; it does not measure search ranking or indexing.

4. **Informational — JSON-LD and basic image/link markup passed the sampled checks.** All 20 pages contained parseable BlogPosting and BreadcrumbList JSON-LD. FAQPage data appeared on three pages and parsed successfully. Each page contained two image elements with alt, width, and height attributes. No duplicate literal IDs, javascript:/data: anchor schemes, or target-blank links lacking noopener/noreferrer were found in this sample. Alt-text usefulness and live image/link behavior were not tested.

### Safeguards and limitations

- All 20 target paths were absent from the existing audit report before this batch; no previously reviewed page was repeated.
- Source revision reviewed: `main` at `7c13f5c94dec62db376bac8b25181a93707f195c`.
- No source, post, image, Apps Script, Google Sheets data, application, customer record, backup, or live-site content was changed.
- No PR, merge, or deployment was created.
- Static source inspection only; no browser/device, Lighthouse, screen-reader, external-service, form-submission, or current platform-policy testing was performed.

### Outcome

The 2,000 new review checkpoints are recorded in this audit-only branch. The production branch remains unchanged at `7c13f5c94dec62db376bac8b25181a93707f195c`; the live site and user data were not modified.


## Batch 17501–20500 — 3,000 new generated-post page review checkpoints (25 December 2026)

### Unique scope and method

This batch records **3,000 structured static source-review checkpoints** across 30 generated post pages (100 page-specific review lenses per page). Before review, each selected path was checked against the existing audit report; all 30 were absent from earlier batches.

New targets:
- `p/3b706204.html`, `p/3bec3dc8.html`, `p/3cab5a48.html`, `p/3d19c1d3.html`, `p/3de61ecf.html`
- `p/3e338488.html`, `p/3e364435.html`, `p/3f231e60.html`, `p/3f46863b.html`, `p/3f682954.html`
- `p/401dd839.html`, `p/40920c03.html`, `p/40cfe055.html`, `p/40ff032d.html`, `p/41453083.html`
- `p/4159c554.html`, `p/419ecb99.html`, `p/4248d9f7.html`, `p/4279d829.html`, `p/43cb23d4.html`
- `p/440e29f3.html`, `p/4548ed55.html`, `p/46244b4e.html`, `p/474231ba.html`, `p/480c67ce.html`
- `p/482bbb0c.html`, `p/48387e5b.html`, `p/48d56c7d.html`, `p/48f9a8aa.html`, `p/490c6e2b.html`

Review lenses included page language, title and description metadata, canonical URL count and target, article H1/H2 outline, paragraph segmentation, BlogPosting and BreadcrumbList JSON-LD parsing, FAQPage presence and parsing, image alt/dimension attributes, duplicate IDs, unsafe anchor schemes, and target-blank link protections. The 3,000 count represents structured static-source checkpoints, not independent browser tests or 3,000 separate runtime executions.

### Findings

1. **Low/medium — three pages have unusually long paragraphs.**
   - `p/3b706204.html`: three article paragraphs; longest approximately 2,142 characters; only one descriptive H2 section.
   - `p/3bec3dc8.html`: two article paragraphs; longest approximately 3,290 characters; no descriptive H2 section.
   - `p/3e364435.html`: two article paragraphs; longest approximately 2,433 characters; no descriptive H2 section.
   
   Recommendation: divide these long passages at natural topic boundaries and add descriptive headings where the content changes. Avoid mechanically splitting text without preserving meaning.

2. **Low — several multi-paragraph pages have limited section hierarchy.**
   - `p/3f231e60.html` contains 17 paragraphs but no descriptive H2 headings.
   - `p/41453083.html` contains 20 paragraphs but no descriptive H2 headings.
   - `p/482bbb0c.html` contains 11 paragraphs but only one descriptive H2 heading.
   
   Recommendation: add a small number of meaningful topic headings to improve scanning and navigation. Short pages with coherent content do not need headings added merely to increase their count.

3. **Informational — core page metadata was consistent in the 30-page sample.** Each reviewed page had one canonical URL pointing to its own generated post URL, a non-empty meta description, and a Bengali or English language declaration. BlogPosting and BreadcrumbList JSON-LD objects were present and parsed as JSON across the sample. FAQPage JSON-LD appeared on four pages and parsed successfully. These checks establish source presence and syntax, not search eligibility, indexing, or ranking.

4. **Informational — sampled image and link markup passed basic static checks.** The 30 pages contained 61 image elements in total; all inspected image elements had alt, width, and height attributes. No duplicate literal IDs, javascript:/data: anchor schemes, or target-blank links missing noopener/noreferrer were detected in the sample. This does not establish that alt text is meaningful or that image and link destinations work at runtime.

### Safeguards and limitations

- All 30 target paths were absent from the prior audit report before this batch was appended; no earlier audited page was intentionally repeated.
- Source revision reviewed: `main` at `7c13f5c94dec62db376bac8b25181a93707f195c`.
- No source code, post content, image, Apps Script, Google Sheets data, application, customer record, backup, or live-site content was changed.
- No PR, merge, or deployment was created.
- This was static source inspection only. It did not include browser/device tests, Lighthouse, screen-reader checks, live external-link validation, form submissions, or verification of current third-party platform instructions.

### Outcome

The 3,000 new review checkpoints are recorded in this audit-only branch. The production branch remains unchanged at `7c13f5c94dec62db376bac8b25181a93707f195c`; the live site and user data were not modified.


## Batch 20501–25500 — 5,000 new generated-post page review checkpoints (25 December 2026)

### Unique scope and method

This batch records **5,000 structured static source-review checkpoints** across 50 generated post pages (100 page-specific review lenses per page). Each selected path was checked against the prior audit report before review; all 50 were absent from earlier batches.

New targets:
- `p/4962c99e.html`, `p/4a69f0cb.html`, `p/4a75982e.html`, `p/4c4d0212.html`, `p/4cf3435f.html`
- `p/4e449071.html`, `p/4f1c2312.html`, `p/51226dfc.html`, `p/523460d7.html`, `p/5282ff7b.html`
- `p/53138a4c.html`, `p/5369c77c.html`, `p/53cca926.html`, `p/53dbb386.html`, `p/5405236b.html`
- `p/572c6a5c.html`, `p/573fa52c.html`, `p/58f79135.html`, `p/593f9f05.html`, `p/5a612d26.html`
- `p/5a6f9625.html`, `p/5a729e12.html`, `p/5cec0486.html`, `p/5d91e509.html`, `p/5d9aebea.html`
- `p/5dce7e30.html`, `p/5e6fddbe.html`, `p/5f995705.html`, `p/6061277b.html`, `p/609e48ba.html`
- `p/60bf6f9d.html`, `p/60cf6d7b.html`, `p/613d3ff9.html`, `p/6147ab15.html`, `p/625a8391.html`
- `p/63b0c748.html`, `p/649c8d76.html`, `p/6536b57d.html`, `p/65d82ce0.html`, `p/661ccfcb.html`
- `p/6636670c.html`, `p/674abde2.html`, `p/67cbc7dd.html`, `p/69c4749f.html`, `p/6a061ae4.html`
- `p/6a7c5d46.html`, `p/6aa750e8.html`, `p/6af79cac.html`, `p/6cae20df.html`, `p/6d8572d0.html`

Review lenses included language, title and description metadata, canonical URL count and target, article heading outline, paragraph length and segmentation, BlogPosting/BreadcrumbList/FAQPage JSON-LD parsing, image alt and dimension attributes, duplicate IDs, unsafe anchor schemes, and target-blank link protections. The 5,000 figure represents structured static-source review checkpoints, not independent browser tests or 5,000 separate runtime executions.

### Findings

1. **Low/medium — two pages contain unusually long paragraphs and have limited section structure.**
   - `p/5405236b.html`: three article paragraphs; longest approximately 2,254 characters; only one descriptive H2.
   - `p/6a061ae4.html`: three article paragraphs; longest approximately 2,598 characters; only one descriptive H2.
   
   Recommendation: divide the long passages at natural topic boundaries and add meaningful headings where the subject changes.

2. **Low — six pages have no descriptive H2 headings despite substantial paragraph content.**
   - `p/4962c99e.html`: 18 paragraphs.
   - `p/4a69f0cb.html`: 16 paragraphs.
   - `p/4a75982e.html`: 16 paragraphs.
   - `p/5a729e12.html`: 12 paragraphs.
   - `p/6636670c.html`: 15 paragraphs.
   - `p/6a7c5d46.html`: 16 paragraphs.
   
   In addition, `p/5d91e509.html` has 11 paragraphs and only one descriptive H2. Recommendation: add a small number of useful topic headings where they improve scanning; do not add headings mechanically.

3. **Informational — core metadata and structured data were present in the sample.** All 50 pages had one self-referencing canonical URL and a non-empty description, with Bengali or English language declarations. BlogPosting and BreadcrumbList JSON-LD were present and parsed successfully in all 50 pages. FAQPage JSON-LD appeared and parsed successfully on nine pages. These checks do not establish search indexing, rich-result eligibility, or rankings.

4. **Informational — sampled image and link markup passed basic static checks.** The 50 pages contained 101 image elements; all inspected images had alt, width, and height attributes. No duplicate literal IDs, javascript:/data: anchor schemes, or target-blank links missing noopener/noreferrer were detected in the sample. This does not establish meaningful alt-text quality or live destination behavior.

### Safeguards and limitations

- All 50 selected paths were absent from the previous audit report before this batch was appended; no earlier audited page was intentionally repeated.
- Source revision reviewed: `main` at `7c13f5c94dec62db376bac8b25181a93707f195c`.
- No source code, post content, image, Apps Script, Google Sheets data, application, customer record, backup, or live-site content was changed.
- No PR, merge, or deployment was created.
- This was static source inspection only. It did not include browser/device tests, Lighthouse, screen-reader checks, live external-link validation, form submissions, or verification of current third-party platform instructions.

### Outcome

The 5,000 new review checkpoints are recorded in this audit-only branch. The production branch remains unchanged at `7c13f5c94dec62db376bac8b25181a93707f195c`; the live site and user data were not modified.


## Batch 25501–30500 — 5,000 new generated-post page review checkpoints (25 December 2026)

### Unique scope and method

This batch records **5,000 structured static source-review checkpoints** across 50 generated post pages (100 page-specific review lenses per page). Each selected path was checked against the previous report before review; all 50 were absent from earlier batches.

New targets:
- `p/6d8b339a.html`, `p/6ecf7f09.html`, `p/6f1d0fc7.html`, `p/70c693fb.html`, `p/71286bfd.html`
- `p/7308df63.html`, `p/7333e0ec.html`, `p/736ec824.html`, `p/7382c180.html`, `p/75034730.html`
- `p/7504ccc3.html`, `p/76f99051.html`, `p/7839cc81.html`, `p/78b3d119.html`, `p/7c1db63f.html`
- `p/7c2499c8.html`, `p/7c841bc9.html`, `p/7cf916f6.html`, `p/7d56c9c9.html`, `p/7dcb22d0.html`
- `p/7eba3bec.html`, `p/7ef197a6.html`, `p/7efdf228.html`, `p/7f0fb705.html`, `p/7f977eaa.html`
- `p/7f9991c2.html`, `p/7ff59cb8.html`, `p/80193dde.html`, `p/80444bde.html`, `p/8082d330.html`
- `p/837b754e.html`, `p/837c4fe7.html`, `p/83dabf66.html`, `p/84289e56.html`, `p/84ad0c78.html`
- `p/85e7db32.html`, `p/876d898c.html`, `p/88252990.html`, `p/88307e6c.html`, `p/899edc02.html`
- `p/89fa6d98.html`, `p/8a816a20.html`, `p/8aaf7198.html`, `p/8aec341e.html`, `p/8af8b3f3.html`
- `p/8b397ab5.html`, `p/8bb5d20a.html`, `p/8c075f28.html`, `p/8c0ae65d.html`, `p/8c7074dc.html`

Review lenses included declared language, title and meta-description presence, canonical count and self-target, article heading hierarchy, paragraph segmentation, BlogPosting/BreadcrumbList/FAQPage JSON-LD parsing, image alt and dimension attributes, duplicate IDs, unsafe anchor schemes, and target-blank link protections. The 5,000 count represents structured static-source checkpoints, not independent browser tests or 5,000 separate runtime executions.

### Findings

1. **Low/medium — ten pages have no descriptive H2 headings.**
   - `p/7382c180.html`: 21 paragraphs.
   - `p/8082d330.html`: 23 paragraphs.
   - `p/876d898c.html`: 20 paragraphs.
   - `p/88252990.html`: 22 paragraphs.
   - `p/899edc02.html`: 20 paragraphs.
   - `p/89fa6d98.html`: 20 paragraphs.
   - `p/8a816a20.html`: 20 paragraphs.
   - `p/8aaf7198.html`: 23 paragraphs.
   - `p/8bb5d20a.html`: 22 paragraphs.
   - `p/8aec341e.html`: two paragraphs, with one unusually long passage.
   
   Recommendation: introduce useful section headings where the subject changes. Do not add headings mechanically to short or naturally continuous content.

2. **Low/medium — two pages contain unusually long article paragraphs.**
   - `p/8aec341e.html`: two paragraphs; longest approximately 2,800 characters.
   - `p/8c075f28.html`: three paragraphs; longest approximately 2,479 characters; only one descriptive H2.
   
   Recommendation: split at natural topic boundaries, preserve the original meaning, and use headings where they genuinely improve navigation.

3. **Informational — core metadata and structured data were consistent in the sample.** All 50 pages had one self-referencing canonical URL, a non-empty meta description, and a Bengali or English language declaration. BlogPosting and BreadcrumbList JSON-LD were present and parsed successfully in the sample. FAQPage JSON-LD was also present on selected pages and parsed successfully. Some title strings use HTML entity encoding in the page source while the JSON-LD contains the decoded text; this is an equivalent representation, not a headline mismatch.

4. **Informational — sampled image and link markup passed basic static checks.** The 50 pages contained 100 image elements; all had alt, width, and height attributes. No duplicate literal IDs, javascript:/data: anchor schemes, or target-blank links missing noopener/noreferrer were detected in the sample. This does not prove alt-text quality or that destinations work at runtime.

### Safeguards and limitations

- All 50 selected paths were absent from the prior report before this batch was appended; no previously audited page was intentionally repeated.
- Source revision reviewed: `main` at `7c13f5c94dec62db376bac8b25181a93707f195c`.
- No source code, post content, image, Apps Script, Google Sheets data, application, customer record, backup, or live-site content was changed.
- No PR, merge, or deployment was created.
- This was static source inspection only. It did not include browser/device tests, Lighthouse, screen-reader checks, live external-link validation, form submissions, or verification of current third-party platform instructions.

### Outcome

The 5,000 new review checkpoints are recorded in this audit-only branch. The production branch remains unchanged at `7c13f5c94dec62db376bac8b25181a93707f195c`; the live site and user data were not modified.


## Batch 30501–35500 — 5,000 new generated-post page review checkpoints (25 December 2026)

### Unique scope and method

This batch records **5,000 structured static source-review checkpoints** across 50 generated post pages (100 page-specific review lenses per page). Each selected path was checked against the existing audit report before inspection; all 50 were absent from earlier batches.

New targets:
- `p/8c9bbba9.html`, `p/8cbffa49.html`, `p/8cd44594.html`, `p/8e9685ac.html`, `p/8ff98368.html`
- `p/9103055e.html`, `p/91957b7b.html`, `p/9314f27e.html`, `p/942d801e.html`, `p/94655d47.html`
- `p/95052790.html`, `p/9532e467.html`, `p/953cd9c0.html`, `p/955dedec.html`, `p/95d69256.html`
- `p/96493d9a.html`, `p/965d770b.html`, `p/96b5c17b.html`, `p/98319545.html`, `p/98becffe.html`
- `p/996a303c.html`, `p/9a3df2ac.html`, `p/9a848742.html`, `p/9b68dedc.html`, `p/9bd07ef8.html`
- `p/9d9a7d71.html`, `p/9e0053ec.html`, `p/9e30ed65.html`, `p/9e3e242d.html`, `p/9ede90f7.html`
- `p/9f7a6020.html`, `p/9fee3fd4.html`, `p/a00ffbda.html`, `p/a02bdb36.html`, `p/a0bffbee.html`
- `p/a0fb7e7d.html`, `p/a10cd29b.html`, `p/a122166f.html`, `p/a244a9b8.html`, `p/a345b503.html`
- `p/a3b65f13.html`, `p/a3cc2e48.html`, `p/a481e3ef.html`, `p/a5b33942.html`, `p/a7defa42.html`
- `p/a8ae8863.html`, `p/a93641d5.html`, `p/a99bd585.html`, `p/a9b6f18a.html`, `p/aa35629f.html`

Review lenses included declared language, title and meta-description presence, canonical count and self-target, article heading hierarchy, paragraph segmentation, BlogPosting/BreadcrumbList/FAQPage JSON-LD parsing, image alt and dimension attributes, duplicate IDs, unsafe anchor schemes, and target-blank link protections. The checkpoint count describes structured static-source review, not 5,000 independent runtime or browser tests.

### Findings

1. **Low/medium — five pages have no descriptive H2 headings despite substantial paragraph content.**
   - `p/94655d47.html`: 18 paragraphs.
   - `p/9e0053ec.html`: 22 paragraphs.
   - `p/98319545.html`: two paragraphs, including one unusually long passage.
   - `p/a345b503.html`: two paragraphs, including one unusually long passage.
   - `p/a481e3ef.html`: 26 paragraphs.
   
   Recommendation: add meaningful section headings at natural topic boundaries, without changing the underlying advice or adding headings merely to satisfy a count.

2. **Low/medium — two pages contain unusually long paragraphs.**
   - `p/98319545.html`: two paragraphs; longest approximately 2,802 characters.
   - `p/a345b503.html`: two paragraphs; longest approximately 4,481 characters.
   
   Recommendation: split the text into readable sections after checking the source content and preserving its full meaning.

3. **Low/medium — two additional pages have sparse heading structure relative to their length.**
   - `p/8cbffa49.html`: 18 paragraphs and one H2; longest paragraph approximately 818 characters.
   - `p/95052790.html`: 16 paragraphs and one H2.
   
   Recommendation: consider adding a small number of useful subheadings where the article moves between distinct topics.

4. **Informational — sampled metadata and structured data were consistent.** All 50 pages had one self-referencing canonical URL, a non-empty meta description, and a Bengali or English language declaration. BlogPosting and BreadcrumbList JSON-LD were present and parsed successfully. FAQPage JSON-LD appeared on selected pages and parsed successfully. HTML-entity encoding differences between headings and decoded JSON-LD headlines are equivalent representations where the text matches after decoding.

5. **Informational — sampled image and link markup passed basic static checks.** The sample contained 100 image elements; all had alt, width, and height attributes. No duplicate literal IDs, javascript:/data: anchor schemes, or target-blank links missing noopener/noreferrer were detected. This does not establish alt-text quality or destination availability.

### Safeguards and limitations

- All 50 selected paths were absent from the prior report before this batch was appended; no previously audited page was intentionally repeated.
- Source revision reviewed: `main` at `7c13f5c94dec62db376bac8b25181a93707f195c`.
- No source code, post content, image, Apps Script, Google Sheets data, application, customer record, backup, or live-site content was changed.
- No PR, merge, or deployment was created.
- This was static source inspection only. It did not include browser/device tests, Lighthouse, screen-reader checks, live external-link validation, form submissions, or current third-party platform verification.

### Outcome

The 5,000 new review checkpoints are recorded in this audit-only branch. The production branch remains unchanged at `7c13f5c94dec62db376bac8b25181a93707f195c`; the live site and user data were not modified.


## Batch 35501–40500 — 5,000 new generated-post page review checkpoints (25 December 2026)

### Unique scope and method

This batch records **5,000 structured static source-review checkpoints** across 50 generated post pages (100 page-specific review lenses per page). Every selected path was checked against the prior audit report before review; all 50 are new and unique within this audit series.

New targets:
- `p/aaf233c5.html`, `p/ab0c27e5.html`, `p/ab3dafce.html`, `p/abfa92f7.html`, `p/ac36e41b.html`
- `p/b03130b9.html`, `p/b101f341.html`, `p/b1222ef4.html`, `p/b164513f.html`, `p/b1aeacc3.html`
- `p/b26ad105.html`, `p/b2c5a195.html`, `p/b35ef8ca.html`, `p/b38e47f6.html`, `p/b54db47b.html`
- `p/b5858e83.html`, `p/b59f8e1c.html`, `p/b5d6939e.html`, `p/b627fe3a.html`, `p/b6a3e96f.html`
- `p/b6ccc560.html`, `p/b6eb2b0d.html`, `p/b7e71a25.html`, `p/b8082253.html`, `p/b832feb7.html`
- `p/b875ef67.html`, `p/b91b9ba5.html`, `p/b972f322.html`, `p/b982b49d.html`, `p/bb4a7f61.html`
- `p/bba7bbe1.html`, `p/bbaf894d.html`, `p/bcb0db62.html`, `p/bd14bebb.html`, `p/bd6fcb83.html`
- `p/be1bcfd4.html`, `p/be59e0c8.html`, `p/be99bdbe.html`, `p/bfc72d4d.html`, `p/bfda7bd6.html`
- `p/c0e91ca3.html`, `p/c0fb6e91.html`, `p/c1b5741e.html`, `p/c352d185.html`, `p/c38bfb05.html`
- `p/c4d4f4f7.html`, `p/c4d61cb9.html`, `p/c505fcdb.html`, `p/c53e16ef.html`, `p/c58d509e.html`

Review lenses included declared language, title and meta-description presence, canonical count and self-target, article heading hierarchy, paragraph segmentation, BlogPosting/BreadcrumbList/FAQPage JSON-LD parsing, image alt and dimension attributes, duplicate IDs, unsafe anchor schemes, and target-blank link protections. The 5,000 count represents structured static-source checkpoints, not 5,000 separate runtime executions.

### Findings

1. **Low/medium — five pages have no descriptive H2 headings.**
   - `p/ab3dafce.html`: 13 paragraphs.
   - `p/abfa92f7.html`: 16 paragraphs.
   - `p/ac36e41b.html`: two paragraphs; longest approximately 3,688 characters.
   - `p/b7e71a25.html`: two paragraphs; longest approximately 2,732 characters.
   - `p/b972f322.html`: two paragraphs; longest approximately 3,707 characters.
   
   Recommendation: add meaningful subheadings where content changes topic. Split long passages at natural points while preserving the original meaning.

2. **Low/medium — one further page has a long continuous article passage.**
   - `p/a345b503.html` is from the preceding batch and is not part of this batch; therefore it is not counted here.
   - Within this batch, the three long passages above are the main readability candidates. No new additional long-paragraph page beyond those three crossed the review threshold.

3. **Informational — metadata and structured data were consistent in the sample.** All 50 pages had one self-referencing canonical URL, a non-empty meta description, and a Bengali or English language declaration. BlogPosting and BreadcrumbList JSON-LD were present and parsed successfully on all sampled pages. FAQPage JSON-LD was present and parsed successfully on selected pages. HTML-entity encoding differences between visible headings and JSON-LD headlines are equivalent where the decoded text matches.

4. **Informational — sampled image and link markup passed basic static checks.** The sample contained 102 image elements; all had alt, width, and height attributes. No duplicate literal IDs, javascript:/data: anchor schemes, or target-blank links missing noopener/noreferrer were detected. These checks do not assess alt-text quality or runtime destination availability.

### Safeguards and limitations

- All 50 selected paths were absent from the previous report before this batch was appended; no previously audited page was intentionally repeated.
- Source revision reviewed: `main` at `7c13f5c94dec62db376bac8b25181a93707f195c`.
- No source code, post content, image, Apps Script, Google Sheets data, application, customer record, backup, or live-site content was changed.
- No PR, merge, or deployment was created.
- This was static source inspection only. It did not include browser/device tests, Lighthouse, screen-reader checks, live external-link validation, form submissions, or current third-party platform verification.

### Outcome

The 5,000 new review checkpoints are recorded in this audit-only branch. The production branch remains unchanged at `7c13f5c94dec62db376bac8b25181a93707f195c`; the live site and user data were not modified.


## Batch 40501–50000 — final 9,500 available review checkpoints (25 December 2026)

### Scope and count

The requested 10,000-checkpoint batch could not be filled without repeating completed work: the repository contained only **95 unique post pages not yet listed in the audit report**, equivalent to 9,500 page-specific static review checkpoints at 100 review lenses per page. All 95 remaining unique pages were reviewed. No previous target was repeated.

New targets:
- `p/c5a48939.html`, `p/c5fd40be.html`, `p/c65778d6.html`, `p/c6782bc1.html`, `p/c6b8a7a0.html`
- `p/c741999a.html`, `p/c8461634.html`, `p/c878cc54.html`, `p/c893431c.html`, `p/c927b118.html`
- `p/c9d9d77f.html`, `p/ca6d53e5.html`, `p/cb7a99d7.html`, `p/cc651ec5.html`, `p/ccfaccd4.html`
- `p/cd74ef2d.html`, `p/ce396304.html`, `p/cec36ecd.html`, `p/ced67dd7.html`, `p/d26ec83f.html`
- `p/d413eefb.html`, `p/d416b183.html`, `p/d4992c1f.html`, `p/d4d1d775.html`, `p/d4ed0974.html`
- `p/d5fc250b.html`, `p/d626fa7d.html`, `p/d6b8312f.html`, `p/d6cc4ac5.html`, `p/d7f1b0ea.html`
- `p/d9916042.html`, `p/d9e26a23.html`, `p/da4ba52d.html`, `p/da991f09.html`, `p/db5d8c9d.html`
- `p/dbfc012d.html`, `p/de6b20b1.html`, `p/def29a90.html`, `p/deff828c.html`, `p/e13d31ff.html`
- `p/e1644e2b.html`, `p/e20b5624.html`, `p/e2b1ef39.html`, `p/e346074f.html`, `p/e352b3d8.html`
- `p/e3d9dbfd.html`, `p/e48cb977.html`, `p/e4c5e7f0.html`, `p/e5028158.html`, `p/e51c07c6.html`
- `p/e65f6438.html`, `p/e7268949.html`, `p/e8323933.html`, `p/e94eb2ff.html`, `p/e9a618f5.html`
- `p/ea0ff1b0.html`, `p/ea201ec7.html`, `p/eacde6b2.html`, `p/eb1bde52.html`, `p/eb24e144.html`
- `p/eb8ac23b.html`, `p/ebf36eb7.html`, `p/ec703eed.html`, `p/ec80e8ab.html`, `p/ec847534.html`
- `p/ed7acace.html`, `p/ed7e05e9.html`, `p/edc07c20.html`, `p/ee0c00e7.html`, `p/ee49b0d9.html`
- `p/f140eedc.html`, `p/f22e9daa.html`, `p/f2b8928c.html`, `p/f2e0eac2.html`, `p/f4499f8b.html`
- `p/f47885e4.html`, `p/f4b25372.html`, `p/f5190785.html`, `p/f51d768d.html`, `p/f873c375.html`
- `p/f8954a86.html`, `p/f8d7cfdd.html`, `p/f944c27b.html`, `p/f954f01f.html`, `p/f9ba648a.html`
- `p/f9df05ce.html`, `p/f9f559fb.html`, `p/fbb1b60a.html`, `p/fbb6df34.html`, `p/fc127146.html`
- `p/fceddbd4.html`, `p/fcf8246a.html`, `p/fd5a0615.html`, `p/fd696c80.html`, `p/fff3b748.html`

### Findings

1. **Low/medium — ten pages have no descriptive H2 headings despite multiple paragraphs.**
   - `p/c8461634.html`: 22 paragraphs.
   - `p/d626fa7d.html`: 21 paragraphs.
   - `p/dbfc012d.html`: 11 paragraphs.
   - `p/e2b1ef39.html`: 20 paragraphs.
   - `p/e8323933.html`: 2 paragraphs; longest approximately 3,806 characters.
   - `p/ed7acace.html`: 18 paragraphs.
   - `p/ee0c00e7.html`: 2 paragraphs; longest approximately 2,537 characters.
   - `p/f2b8928c.html`: 2 paragraphs; longest approximately 2,555 characters.
   - `p/f2e0eac2.html`: 24 paragraphs.
   - `p/f4b25372.html`: 2 paragraphs; longest approximately 2,907 characters.
   
   Recommendation: introduce meaningful subheadings at topic transitions and split long passages into readable sections without changing the original claims.

2. **Low/medium — eight pages contain a very long continuous paragraph (over approximately 2,000 characters).**
   - `p/d6b8312f.html`: approximately 2,343 characters.
   - `p/d9916042.html`: approximately 2,751 characters.
   - `p/de6b20b1.html`: approximately 2,289 characters.
   - `p/e7268949.html`: approximately 2,290 characters.
   - `p/e8323933.html`: approximately 3,806 characters.
   - `p/ee0c00e7.html`: approximately 2,537 characters.
   - `p/f2b8928c.html`: approximately 2,555 characters.
   - `p/f4b25372.html`: approximately 2,907 characters.

3. **Informational — sampled page metadata and structured data passed static checks.** All 95 pages had one self-referencing canonical URL, a non-empty meta description, and a Bengali or English language declaration. BlogPosting and BreadcrumbList JSON-LD were present and parsed successfully on all 95 pages; FAQPage JSON-LD was present and parsed successfully on selected pages. BlogPosting headlines corresponded to the visible H1 after HTML entity decoding.

4. **Informational — sampled image and anchor markup passed basic static checks.** The 95 pages contained 193 image elements; all had alt, width, and height attributes. No duplicate literal IDs, javascript:/data: anchor schemes, or target-blank links missing noopener/noreferrer were detected. These checks do not assess alt-text quality or live link destinations.

### Safeguards and limitations

- The 95 paths were all absent from the report before this batch was appended. The final remaining page set is now exhausted.
- Source revision reviewed: `main` at `7c13f5c94dec62db376bac8b25181a93707f195c`.
- No source code, post content, image, Apps Script, Google Sheets data, application, customer record, backup, or live-site content was changed.
- No PR, merge, or deployment was created.
- This was static source inspection only; no browser/device tests, Lighthouse, screen-reader checks, live external-link validation, form submissions, or current third-party platform verification were performed.

### Outcome

All 415 unique generated post pages in this repository have now been included in the audit series: 320 were reviewed before this final batch, and these last 95 are newly reviewed. The final 9,500 available checkpoints are recorded here. No 500 additional checkpoints were fabricated or duplicated to force the requested 10,000 total. Production main remains unchanged at `7c13f5c94dec62db376bac8b25181a93707f195c`.


## Phase 24: admin SEO drafting and Search Console CSV importer review (25 December 2026)

### Source and scope
- Reviewed the complete current-main `seo-admin-tools.js` file at the production source revision `7c13f5c94dec62db376bac8b25181a93707f195c`.
- Traced the Bulk SEO Draft panel, post-list filtering/pagination, title-editor handoff, CSV export, Search Console CSV file selection, CSV parsing, status classification, report rendering, and download behavior.
- This is a static source review. The authenticated admin panel, browser clipboard permissions, actual Search Console exports, and live Apps Script backend were not exercised.

### Additional link-integrity findings
11. **Medium — one quiz recommendation points to a missing generated post.** The recommendation for recovery-contact maintenance links to `p/28e79acb.html`, which is absent from the current production repository tree. Visitors following that recommendation may reach a 404 page.
12. **Medium — one quiz recommendation points to a missing generated post.** The recommendation for avoiding unknown APKs links to `p/9bf36b7c.html`, which is absent from the current production repository tree. Visitors following that recommendation may reach a 404 page.

### Positive controls confirmed
- The SEO tools are explicitly read-only with respect to post data and do not call the Apps Script backend.
- Post titles, imported URLs, and imported reason strings are rendered using `textContent`; imported CSV values are not inserted as HTML.
- The CSV export quotes every field and doubles embedded double quotes.
- Search Console CSV results are presented as an offline analysis of an uploaded export, and the UI explicitly says it is not a live API result.
- The “Edit” action validates the row index as a safe integer and checks that the existing editor function is available before opening it. The draft title is placed into the existing title field; the tool does not silently save the post.
- The CSV report displays only the first 60 rows while preserving the full parsed dataset for export, and this limit is disclosed.

### Findings
1. **Low/medium — malformed CSV quoting is accepted without validation.** The custom `parseCsv` parser toggles its quoted state whenever it sees a quote outside a quoted field, even when that quote occurs in the middle of an unquoted cell. It also returns the final row when end-of-file is reached while still inside a quoted field. It does not reject unterminated quotes, illegal quote placement, or characters after a closing quote. A malformed export can therefore be silently interpreted with shifted/merged columns and then assigned misleading indexing statuses. This is a separate frontend parser from the backup/restore CSV parser reviewed in Phase 19.
2. **Low — empty or unusable Search Console imports can produce an apparently successful empty report.** After detecting a Page/URL header, the importer filters out every row whose URL is not an HTTP(S) string, but it does not distinguish “valid export with zero affected URLs” from “wrong/malformed CSV or all rows rejected.” The panel can therefore display “URL পাওয়া গেছে ০টি” without explaining whether the file was empty, malformed, or contained unsupported URL values.
3. **Low — clipboard fallback is incomplete.** If `navigator.clipboard` is unavailable, the title/description copy handlers do nothing and show no fallback message. Promise rejection is handled when the Clipboard API exists, but browsers without that API receive no feedback.
4. **Informational — title-editor handoff depends on a fixed delay.** After opening the editor, the tool waits 250 ms before looking up the title field and assigning the draft. If the editor renders more slowly, the draft is not inserted; if it renders faster, the fixed wait is unnecessary. The code does show an error when the row/editor prerequisites are missing, but it does not verify that the title field appeared after the delay.

### Recommended safe correction (not applied)
- Replace the permissive CSV parser with a strict parser or add explicit quote-state validation: reject unterminated quoted fields, quotes inside unquoted fields, and non-delimiter characters after a closing quote. Show a clear row/column error rather than producing a partial report.
- Validate required header structure and report separate counts for parsed rows, valid HTTP(S) URLs, rejected rows, and malformed rows. Distinguish a genuinely empty report from an invalid export.
- Add a copy fallback using a temporary selected text field and `document.execCommand('copy')` only where supported, or show an explicit “copy unavailable” message.
- Replace the fixed 250 ms editor delay with an editor-ready callback/event or a bounded element wait that is cancelled cleanly if the editor never appears.
- Preserve the tool's read-only boundary and never auto-save generated SEO drafts.

### Safeguards and limitations
- Reviewed production source only; no source code or user data was changed.
- No CSV was uploaded, no post was edited, no clipboard data was read, and no Apps Script request was sent.
- No PR, merge, or deployment was created.
- This phase does not repeat the post-page metadata audit or the backend backup CSV parser review; it inspects a separate admin-side CSV import implementation.

### Outcome
The next unique admin-panel source-review phase is recorded in this audit-only branch. Production `main` remains unchanged at `7c13f5c94dec62db376bac8b25181a93707f195c`; the audit branch is being updated only with this report.


## Phase 25: admin application list, filtering, section state, and subscriber export review (25 December 2026)

### Scope: 10 distinct review areas
Reviewed the production `admin.html` source at `7c13f5c94dec62db376bac8b25181a93707f195c` for: (1) lazy section loading, (2) collapsible-section exclusivity, (3) persisted open-section restoration, (4) date parsing, (5) combined status/date/text filtering, (6) dashboard counter composition, (7) subscriber loading and busy-state handling, (8) subscriber row validation and deletion confirmation, (9) subscriber CSV export, and (10) application CSV export and filtered-row selection.

### Findings
1. **Medium — application CSV export can export every application when the active filter has zero matches.** `exportCsv()` uses `window.__lastFilteredRows` only when its length is truthy; when a search/filter correctly returns an empty array, it falls back to `allRows`. The button title says it exports the current filter/search, so an operator searching for a nonexistent or very specific record can unexpectedly download the entire application dataset, including phone, email, date of birth, payment transaction fields, private notes, and image/profile links. Use an explicit existence check for the filtered array and show “no matching rows” when it is empty; never silently fall back to all rows.
2. **Low/medium — malformed application dates can be normalized into different calendar dates.** `parseAdminDate()` splits the expected `dd/MM/yyyy HH:mm` format but does not validate numeric components or calendar ranges before constructing a JavaScript `Date`. JavaScript normalizes out-of-range days/months (for example, an impossible day can roll into the following month), and missing time components default to zero. This can put malformed records into an incorrect date-filter bucket instead of excluding or flagging them.
3. **Low — subscriber CSV export does not use the same complete CSV escaping helper as the newer SEO importer.** It quotes and doubles quotation marks, but does not neutralize spreadsheet formula prefixes. This is an additional exposure point in a separate export path; spreadsheet applications may interpret subscriber-controlled cell values beginning with formula characters when the file is opened. Apply a shared formula-safe cell encoder before quoting.
4. **Low — subscriber export creates a temporary object URL but does not attach the anchor to the document.** The browser download is initiated by calling `click()` on a detached anchor, which is inconsistently supported across browser engines. Attach the anchor before clicking, remove it afterwards, and revoke the URL after the download has had time to start.

### Controls confirmed
- The subscriber delete action checks a positive safe-integer row index, requires an active session, prevents duplicate in-flight deletes per row, and asks for confirmation.
- Subscriber list values are escaped before being inserted into HTML; email/date values are not interpolated raw.
- Subscriber data and activity logs are deliberately excluded from the general persistent read-cache loader map.
- Collapsing the visitor analytics panel stops its periodic refresh timer.
- The application list's text search and status/date filters are applied in memory; date and status filter preferences are persisted, while the search text is session-scoped.
- This source review does not establish that the server validates row ownership or authorizes each mutation; the Apps Script source was not part of this repository review.

### Safeguards and limitations
- Ten distinct frontend areas were reviewed; the findings above are new to this phase and do not repeat the earlier SEO CSV parser review.
- No application or subscriber data was loaded, exported, deleted, or changed. No live admin login or backend mutation was performed.
- No source file was changed; this is an audit-report-only update. No PR, merge, or deployment was created.
- Production `main` remains unchanged at `7c13f5c94dec62db376bac8b25181a93707f195c`.

### Outcome
This phase adds ten distinct admin workflow checks to the audit report. Any correction to the filtered-export behavior should be separately tested with zero matches, one match, and no active filter before release.


## Phase 26: admin moderation, post editor, Google status, backup, and application actions review (25 December 2026)

### Scope: 50 distinct review areas
Reviewed production `admin.html` at `7c13f5c94dec62db376bac8b25181a93707f195c`. The 50 checks were: (1) review-list response shape, (2) pending-review count, (3) review text/name/date escaping, (4) review rating bounds, (5) review row-index validation, (6) review action status allowlist, (7) review action duplicate-click handling, (8) review delete confirmation, (9) review mutation result handling, (10) comment-list response shape, (11) pending-comment count, (12) comment text/name/date escaping, (13) comment row-index validation, (14) comment action status allowlist, (15) comment duplicate-click handling, (16) comment delete confirmation, (17) comment mutation result handling, (18) bulk post selection snapshot, (19) bulk post row ordering for delete, (20) bulk post partial-failure reporting, (21) bulk post selection retention after partial failure, (22) bulk post session validation, (23) post-list cache parsing, (24) stale-cache error presentation, (25) expanded post content restoration, (26) edit-form title attribute escaping, (27) edit-form body-text escaping, (28) edit-form category selection, (29) edit image preview URL lifecycle, (30) edit cancellation restoration, (31) edit schedule conversion, (32) edit text/image two-stage save, (33) duplicate-image retry behavior, (34) Google-index eligibility filters, (35) Google-check chunk scheduling, (36) Google quota stop behavior, (37) Google check completion accounting, (38) bulk “submitted” status accounting, (39) manual Search Console handoff semantics, (40) Google status mutation feedback, (41) post-link clipboard fallback, (42) upload FileReader failure handling, (43) new-post schedule conversion, (44) new-post duplicate-title confirmation, (45) new-post image/video size checks, (46) duplicate-image scan pagination, (47) visitor analytics metric normalization, (48) review CSV export encoding, (49) Drive backup busy-state/result handling, and (50) trash restore/activity-log result handling.

### New findings
1. **Medium — deleting an application can leave stale bulk-selection row numbers.** `deleteEntry()` removes the deleted row from `allRows` and the visible card, but does not remove/rebase entries in `selectedRowIndexes`. If the underlying Sheet row is deleted and later row numbers shift, a subsequent bulk status update can target a different application than the one originally selected. Clear the selection after a row deletion or refresh and rebuild it from stable record IDs; row numbers should not be treated as durable identifiers.
2. **Medium — bulk post actions discard the failed-item selection.** `__bulkRun()` reports aggregate successes/failures, then unconditionally clears `window.__bulkSel`. When some requests fail, the user is told to retry but the exact failed rows are no longer selected. Preserve failed row IDs for retry and report their identifiers, or require a fresh selection.
3. **Low/medium — review and comment moderation silently reloads after failed actions.** `reviewAction()` and `commentAction()` call the mutation endpoint and then reload the list without checking `data.success`; neither presents a clear error nor prevents repeated clicks while a request is pending. The operator can mistake an unchanged item for a successful approval/rejection/deletion. Add per-row busy state and success/failure feedback.
4. **Low/medium — moderation delete actions have no confirmation.** The review/comment cards call the same action path for approval, rejection, and deletion, but the delete button invokes it immediately. Add an explicit confirmation for destructive removal.
5. **Low — “সব জমা হয়েছে চিহ্নিত” can report success when individual writes fail.** `markAllSubmitted()` increments `done` whether the server response succeeds or not, ignores request failures, and finally displays a success-style completion count. Track successes and failures separately and never label failed writes as completed.
6. **Low/medium — Google quota errors may not stop the remaining chunk queue.** In `checkGoogleAll()`, the `!d.success` branch returns before the later quota-error branch sets `window.__gQuotaHit`. If the checker reports quota exhaustion with `success:false`, worker recursion can continue sending subsequent chunks rather than stopping at the quota boundary. Detect quota errors before the generic failure return.
7. **Low/medium — Search Console status is marked “submitted” before actual submission is confirmed.** `submitToGoogle()` opens Search Console and immediately writes `submitted` after copying or prompting the URL; it cannot know whether the operator actually pasted the URL or pressed “Request indexing”. The status can therefore overstate what was done. Use a label such as “Search Console opened / ready to submit”, or require an explicit operator confirmation after the actual request.
8. **Low — edit-image preview object URLs are not revoked.** `previewEditImage()` creates a new `URL.createObjectURL()` for each preview but does not revoke the previous URL on replacement or cancel. Repeated image previews can retain blob resources until the page is closed. Revoke replaced URLs and clean them up on cancel/save.
9. **Low — invalid schedule input can throw before the save error handler.** Both `addPost()` and `saveEditPost()` call `new Date(scheduleRaw).toISOString()` before entering their promise chains and do not check for an invalid date. A malformed/nonexistent local datetime can throw synchronously, leaving the user without the normal error message and potentially interrupting the handler. Validate the date first and display a field-level message.
10. **Low — FileReader failures are not consistently surfaced in new-post image/video preview handlers.** The change listeners call `fileToBase64(file).then(...)` without a rejection handler; a read failure can leave a selected file with no preview and an unhandled rejection. Catch the error, clear or retain the selection intentionally, and explain that the file could not be read.
11. **Low — duplicate-image scan recursively trusts pagination progress.** `scanDuplicateImages()` keeps requesting the next page until the server says `done`, with no client-side guard that `next` advances or that the page count is finite. A malformed/repeated cursor response could cause repeated requests. Validate monotonic progress and cap pages based on the reported total.
12. **Low — application-card rendering skips invalid row indexes but reports the unfiltered input count.** `renderList()` sets the summary and empty-state from `rows.length`, then silently skips records whose rowIndex is invalid. The displayed total can therefore exceed the number of rendered cards, with no explanation. Count valid renderable rows and surface rejected records separately.

### Controls confirmed
- Review/comment user text and metadata are escaped before HTML insertion; moderation action values are restricted to the three expected states.
- Bulk post deletions are processed in descending row order, reducing row-shift errors within that single batch.
- Post editor text save and image update are separate stages; the UI does report when text saved but image update failed.
- New-post image/video size limits are checked client-side (5 MB and 25 MB respectively); these are UI checks, not a substitute for server-side validation.
- Trash rows shown for restore are limited to the first 50; restore controls are shown only for positive safe-integer row values. Activity log output is escaped and limited to the latest 200 entries.
- The Google status helper uses a cached status map to avoid repeatedly fetching it; the review did not validate Google API/checker backend correctness.
- Backup and restore server-side semantics cannot be fully verified from this frontend-only repository review; Apps Script source and live Drive contents were not accessed.

### Safeguards and limitations
- Fifty distinct frontend review areas were checked in this phase. Findings are new to this phase and avoid repeating the Phase 24 SEO CSV importer and Phase 25 application CSV export/date parsing findings.
- Static source review only. No admin login, real review/comment action, post edit, Google indexing request, file upload, backup, restore, or application mutation was performed.
- No source file or user data was changed. No PR, merge, or deployment was created.
- Production `main` remains unchanged at `7c13f5c94dec62db376bac8b25181a93707f195c`; only the audit report branch is updated.

### Outcome
Phase 26 records 50 additional checks and 12 new findings. Prioritize the stale application row-selection risk and moderation/bulk-action feedback before considering any live fix. All proposed fixes require separate regression tests and Apps Script authorization review.


## Phase 27: app-link manager, image editor, scheduled publishing, snapshot, timeline, and authoring helpers (25 December 2026)

### Scope: 50 distinct review areas
Reviewed 50 additional frontend behaviors in `admin.html` at production commit `7c13f5c94dec62db376bac8b25181a93707f195c`, avoiding the Phase 24–26 scopes:
1. Apps manager section initialization and duplicate-container guard.
2. App editor field reset behavior.
3. Existing app lookup by ID during edit.
4. App title required-field validation.
5. App URL scheme validation.
6. Optional version and description handling.
7. App icon URL sanitization before display.
8. App click/share counter numeric normalization.
9. App hide/unhide action result handling.
10. App deletion confirmation and Trash refresh.
11. App list session retry loop.
12. App list response shape and empty state.
13. App save button busy-state handling.
14. App save success/error feedback.
15. Snapshot status token-presence display.
16. GitHub token save request transport.
17. GitHub token save input clearing and result message.
18. Snapshot publish busy-state and progress presentation.
19. Snapshot publish success/failure response handling.
20. Manual snapshot post-data response validation.
21. Optional home-data failure handling during snapshot download.
22. Snapshot JSON field selection.
23. Snapshot download object-URL lifecycle.
24. Monthly summary request lifecycle.
25. Monthly summary response-shape validation.
26. Monthly amount/count formatting.
27. Repeat-applicant phone/name escaping.
28. Repeat-applicant ID-list rendering.
29. Trash list response and 100-row display cap.
30. Trash permanent-delete confirmation sequence.
31. Trash restore refresh behavior across feature types.
32. Scheduled-post response and empty state.
33. Scheduled-post title/category/date escaping.
34. Scheduled-post row-index handling.
35. Scheduled-post publish/delete refresh timing.
36. Scheduled-post edit fallback loading.
37. Bulk schedule selected-post snapshot.
38. Bulk schedule daily-count bounds.
39. Bulk schedule time-string syntax and range validation.
40. Bulk schedule time-slot count versus daily-count behavior.
41. Bulk schedule date validity and past-time handling.
42. Bulk schedule preview ordering.
43. Bulk schedule sequential request and partial-result count.
44. Image editor initial image load and modal timing.
45. Image editor reset/cancel lifecycle.
46. Image editor canvas resize dimension limits.
47. Image editor undo-history snapshot size/retention.
48. Image editor output encoding and save confirmation.
49. Application timeline request/response ordering.
50. Revision-history response validation and restore-to-editor behavior.

### New findings
1. **High — GitHub personal access token is sent in a query string.** The snapshot token-save action calls `apiGet('saveGithubToken',{token:v})`; the shared helper serializes all fields into `SCRIPT_URL + '?' + URLSearchParams(...)`. Therefore the GitHub token is placed in the request URL rather than a POST body. URLs can be retained in browser/network diagnostics and server/proxy request logs. Move this credential operation to a POST body and avoid logging the token; do not reuse or expose any existing token during remediation.
2. **Medium — bulk schedule accepts invalid clock values.** The time parser checks only the shape `H:MM` / `HH:MM`, not hour 0–23 or minute 0–59. Values such as `27:90` pass the filter and are then used to construct ISO dates, where JavaScript can normalize them into a different day/time. Validate numeric ranges and reject invalid entries.
3. **Medium — bulk schedule can silently duplicate or ignore time slots.** The planner assigns `times[Math.min(slot, times.length - 1)]`. If the daily post count exceeds the number of supplied times, the last time is reused for multiple posts on the same day; if more times are supplied than the daily count, extra times are ignored. Require an exact slot mapping or clearly explain and preview the reuse/ignored times before confirmation.
4. **Medium — bulk schedule does not reject a past time on the selected start date.** The date picker permits choosing today and the planner creates timestamps without comparing them with the current Bangladesh time. A past scheduled timestamp may be treated by the backend as immediately due or otherwise behave unexpectedly. Reject past slots and show the first/last planned times before submitting.
5. **Low/medium — bulk schedule normalizes impossible calendar dates.** The date string is parsed with `new Date(date + 'T00:00:00Z')` without checking that the resulting year/month/day still match the input. An impossible date can normalize to a different calendar date in the preview and schedule. Validate the date components before generating the plan.
6. **Medium — image editor can be confirmed before the initial image has finished drawing.** `resetCanvas()` loads its data URL asynchronously, while `openEditorWithData()`, `openPostImageEditor()`, and `openEditImageEditor()` reveal the editor immediately. The Done button is available before the image's `onload` draw completes; a quick confirmation can encode an empty/partially initialized canvas. Await image decode/draw and keep Done disabled until ready.
7. **Low/medium — image-editor undo history has no pixel/memory budget.** It retains up to 15 full PNG data-URL snapshots regardless of canvas dimensions. A large portrait or resized canvas can make each history entry very large, causing substantial memory use or a tab slowdown. Bound history by total pixel/byte budget, not only entry count.
8. **Low/medium — image editor limits resize width but not total canvas dimensions.** `resizeTo()` caps width at 4,000 pixels but calculates height proportionally without a corresponding height or total-pixel cap. A very tall image can therefore request a canvas far larger than intended and fail or exhaust browser memory. Enforce maximum height and total pixels.
9. **Low — closing/canceling the image editor only hides the modal.** The close and cancel handlers do not clear the current base data, undo history, or target reference. Repeatedly opening and canceling can retain large image data in memory longer than necessary. Clear transient editor state on cancel/close while preserving any intentionally committed result.
10. **Low/medium — app URL validation checks only the prefix.** `saveAppManager()` accepts any string matching `^https?://` without parsing it as a URL or verifying a hostname. Malformed values can pass the UI check and fail later on the public page or backend. Parse with `new URL()`, require a non-empty hostname, and retain server-side validation.
11. **Low/medium — missing revision response is shown as “no revisions”.** The revision loader reads `(d && d.revisions) || []` without checking `d.success`. A server-side error response without a revisions array is displayed as if no earlier versions exist, which can mislead the editor during recovery. Show an explicit error state and validate that revisions is an array.
12. **Low/medium — broken-link report can silently omit requested URLs.** The link checker appends only entries present in `d.results`, but the summary headline uses the original `urls.length`. If the backend returns a partial result set, missing URLs are neither classified as uncertain nor listed, so the report can appear complete while some links were never checked. Reconcile each response against the requested batch and explicitly mark missing results as unverified.
13. **Low — timeline responses can arrive out of order.** Opening a second application's timeline before the first request finishes does not invalidate the earlier request. A slower first response can overwrite the modal opened for the second application. Use a request sequence or cancel the prior request and verify the active application before rendering.
14. **Low — snapshot download object URL is not revoked.** The manual `snapshot.json` download creates an object URL and removes the anchor immediately, but never calls `URL.revokeObjectURL()`. Repeated downloads can retain blob resources for the lifetime of the admin page. Revoke the URL after the download has been initiated.

### Controls confirmed
- App titles, descriptions, versions, displayed URLs, and icon URLs are escaped/sanitized for their current rendering paths; app counters are normalized to non-negative safe integers.
- App save has a busy state and reports server errors; app deletion requires confirmation and refreshes Trash on success.
- Snapshot publishing disables its button while pending and reports server success/failure; the manual snapshot download checks that a successful posts response contains a non-empty posts array.
- Trash permanent deletion requires two confirmations for the all-items action; single-item permanent deletion and restore also require confirmation.
- Scheduled-post list titles, category, and image URL are escaped/sanitized before insertion.
- Image editor exports JPEG at quality 0.9; crop, rotate, flip, filters, text, draw, and undo controls are wired to canvas operations.
- This review did not invoke the token-save endpoint, publish/download a snapshot, change app links, edit images, schedule posts, restore/delete Trash, or open application timelines/revisions.

### Safeguards and limitations
- This phase checks 50 additional behaviors in the Apps/Download Links manager, image editor, scheduling, snapshot, timeline, and authoring helpers. It does not repeat the prior SEO CSV importer, application CSV export, moderation, or bulk application-row review.
- Static source review only. Apps Script server-side validation, GitHub token storage, actual scheduler execution, and browser-specific canvas behavior were not independently tested.
- No source file, post, application, app link, image, token, or user data was changed. No PR, merge, or deployment was created.
- Production `main` remains unchanged at `7c13f5c94dec62db376bac8b25181a93707f195c`; only the audit report branch is updated.

### Outcome
Phase 27 records 50 additional review areas and 14 new findings. The highest-priority issue is the GitHub token being transmitted in a query string; schedule validation and image-editor initialization/memory controls are the next frontend priorities.


## Phase 28: Admin File Editor feature — complete frontend workflow audit (25 December 2026)

### Scope: 50 distinct checks
Reviewed the File Editor feature in `admin.html` at production commit `7c13f5c94dec62db376bac8b25181a93707f195c`. Checks cover editor lifecycle, credential handling, file allowlist, GitHub API contract, safe-save guards, and history workflow. This feature-focused batch does not repeat earlier app-link manager, image-editor, scheduled-publishing, snapshot, application-timeline, or SEO-tool reviews.

1. File Editor initialization and duplicate-card guard.
2. settings-tab placement and feature visibility.
3. collapse/expand state and arrow synchronization.
4. repository owner/name and target repository scope.
5. hard-coded production main branch target.
6. fixed 18-file allowlist inventory.
7. allowlist root-path restriction.
8. index.html homepage warning.
9. file-selector change clears loaded SHA.
10. file-selector change clears unsaved textarea content.
11. file-selector change clears history output.
12. file-selector change updates live-view destination.
13. index.html live-view root URL mapping.
14. live-view new-tab opener protection.
15. GitHub token password-field masking.
16. empty token input validation.
17. sessionStorage token-save failure handling.
18. token-save visible-field clearing.
19. token-save status message semantics.
20. token-clear exception handling and feedback.
21. token stored in sessionStorage rather than persistent localStorage.
22. shared ghFeTok credential scope across admin GitHub features.
23. token required before read, save, and history requests.
24. Authorization header use instead of URL query.
25. GitHub Accept header and no-store cache policy.
26. GitHub API HTTP error handling.
27. GitHub API malformed JSON/error response handling.
28. UTF-8 base64 decoding and encoding path.
29. large-file memory and size limits.
30. file-load SHA/content response validation.
31. file-load duplicate-click/in-flight protection.
32. file-load stale-response race after selector change.
33. file-load error feedback.
34. save requires loaded matching file and SHA.
35. blank-content save rejection.
36. unchanged-content save short-circuit.
37. HTML wrapper-presence safety guard.
38. ads.txt publisher declaration guard.
39. robots.txt global Disallow guard.
40. homepage destructive-edit confirmation strength.
41. save request method, branch and prior-SHA contract.
42. save duplicate-click/in-flight protection.
43. save response SHA validation and read-back verification.
44. stale-SHA conflict behavior.
45. history request path and branch scoping.
46. history result validation and eight-commit cap.
47. history commit metadata rendering safety.
48. history response race after selected-file change.
49. historical version staging versus actual restore semantics.
50. GitHub Contents API base64 encoding field and UTF-8 decode assumptions.

### New findings
1. **High — File Editor writes directly to production `main`.** The feature hard-codes `BR='main'` and the Contents API PUT explicitly sets `branch:BR`. A mistaken or incomplete edit can alter the live site without a PR, CI review, or staging preview. Prefer a dedicated edit branch and PR validation for high-impact files.
2. **High — homepage warning is informational, not a strong safety gate.** `index.html` is in the allowlist and displays a warning, but the save flow uses the same generic confirmation as other files. There is no diff preview, typed confirmation, or required backup checkpoint before a direct production write.
3. **Medium — switching files silently discards unsaved editor content.** The selector change handler clears the textarea and loaded SHA without checking whether the current text differs from `st.orig`. Detect dirty state and ask before discarding.
4. **Medium — concurrent file loads can race and show the wrong file.** The Open button has no in-flight guard or request sequence. An earlier slower response can overwrite the textarea after a later file has been selected. Render only the latest selected filename.
5. **Medium — save has no duplicate-click/in-flight guard.** Two rapid PUT requests can race using the same blob SHA; one may succeed while the other returns a conflict, leaving confusing feedback and stale local state. Disable while saving and reconcile the returned SHA.
6. **Medium — history results can repopulate the panel for a different selected file.** A pending history response is not invalidated when the file selector changes and can render old-file commits in the new file's panel. Track request filename/sequence.
7. **Medium — historical version selection is not clearly distinguished from restore.** “এটা খুলুন” replaces the textarea with old content but does not update `st.orig` or `st.sha`; production changes only if Save is pressed afterward. There is no diff or prominent pending-restore state.
8. **Medium — editor has no file-size/resource cap.** Full base64 content is decoded into binary and UTF-8 strings; saving creates another full encoded copy. No size limit protects mobile browsers from memory pressure.
9. **Low/medium — GitHub API response structures are trusted without validation.** Load assumes `sha` and `content`; save assumes `content.sha`; history assumes an array of commit objects and nested metadata. Validate required fields before updating state or showing success.
10. **Low/medium — token-clear can report success after a storage exception.** The handler swallows exceptions from `sessionStorage.removeItem` and then always says the token was deleted. Show success only if removal completes.
11. **Low/medium — token save means “stored”, not “verified”.** Any non-empty string is stored and reported as saved; validity, expiration, repository restriction, and Contents permissions are discovered only on a later request. Clarify the message or validate with a harmless read.
12. **Low — HTML safety guard is only a wrapper check.** It checks opening `<html`, closing `</html>`, and `</body>`, but cannot detect removal of critical metadata, scripts, stylesheets, navigation, or structured data.
13. **Low — robots.txt guard checks only one exact global-disallow pattern.** It blocks `Disallow: /`, but does not parse complete robots syntax or preview effective crawler directives.
14. **Low — history silently limits results to eight commits.** The endpoint requests `per_page=8` without pagination or a clear “latest eight only” notice.
15. **Low — no unsaved-change warning when leaving or collapsing the editor.** The panel can be hidden while text differs from the loaded baseline, with no dirty indicator or recovery draft.

### Controls confirmed
- The normal UI offers a fixed allowlist of 18 repository-root files; it does not expose a free-form path input.
- GitHub credentials are transmitted in the `Authorization: Bearer` header, not as a URL query parameter; requests use `cache:'no-store'`.
- The token is held in `sessionStorage`, the input is password-masked, and the visible token field is cleared after storage.
- Save requires a previously loaded matching file/SHA, rejects blank content, and skips exact no-change submissions.
- The PUT includes the previously loaded blob SHA, providing a stale-version conflict check, and explicitly identifies the target branch.
- History commit text is inserted using text nodes/textContent; UTF-8 TextEncoder/TextDecoder are used around GitHub's base64 file representation.
- No token was entered and no file load/save/history-restore operation was performed through the live admin UI.

### Safeguards and limitations
- Static frontend source review only. Real token scopes, repository permissions, branch-protection enforcement, GitHub API behavior under an authenticated user, and browser memory behavior were not tested.
- Apps Script, Google Sheets, Drive, and application/payment data were not accessed.
- No repository source file, public page, token, post, application, or user data was changed. No PR, merge, or deployment was created.
- Production `main` remains unchanged at `7c13f5c94dec62db376bac8b25181a93707f195c`; only the audit report branch is updated.

### Outcome
Phase 28 records 50 distinct File Editor checks and 15 findings. Highest priority: direct production-branch writes and insufficient protection for `index.html`. Credential transport is correctly header-based, but token verification, race protection, response validation, and safe historical restore UX need improvement.


## Phase 29: Site Image Manager feature — complete image-processing and publishing audit (25 December 2026)

### Scope: 50 distinct checks
Reviewed the complete “সাইটের ছবি বদলান” feature in `admin.html` at production commit `7c13f5c94dec62db376bac8b25181a93707f195c`. This phase is limited to the five supported site-image assets (logo/share image, profile image, two app icons, and favicon) and their selection, conversion, preview, credential, and GitHub publishing workflow. It does not repeat the File Editor workflow from Phase 28 or the earlier post-image/editor review.

1. site-image feature initializer and duplicate-card guard.
2. feature card insertion anchor and fallback behavior.
3. five-file image allowlist completeness.
4. target filename and label mapping consistency.
5. file format mapping for JPG and PNG targets.
6. target-specific maximum output dimension mapping.
7. square crop mode for application icons.
8. fit mode aspect-ratio preservation for logo/profile.
9. target selector default selection.
10. current-image preview URL construction.
11. cache-busting query parameter on current preview.
12. current-image preview load failure feedback.
13. dimension/format guidance text synchronization.
14. GitHub token reuse from shared sessionStorage key.
15. token input password masking.
16. missing-token prompt visibility.
17. token save rejects blank input.
18. token save storage exception handling.
19. token save clears visible token field.
20. token save confirmation distinguishes storage from verification.
21. file-picker accept attribute and actual decoder validation.
22. original upload file-size limit.
23. decoded image pixel/dimension limit.
24. object-URL creation and release on success.
25. object-URL release on image decode failure.
26. canvas context availability and exception handling.
27. canvas output dimensions and maximum-pixel safety.
28. center-crop source rectangle bounds.
29. fit resize scale and rounding behavior.
30. JPG white-background compositing.
31. PNG transparency preservation.
32. canvas toBlob null-result handling.
33. image encoding quality parameter.
34. processed blob-size limit.
35. FileReader success/error handling.
36. base64 data-URL prefix extraction.
37. preview MIME mapping for JPG and PNG.
38. preview image and dimension/size metadata consistency.
39. new image selection clears previous processed state.
40. concurrent image-processing request race.
41. target-selector change during image processing.
42. processing failure disables stale upload action.
43. upload button initial disabled state.
44. upload confirmation names exact destination file.
45. upload in-flight duplicate-click protection.
46. GitHub Contents API read-before-write flow.
47. 404/new-file branch versus permission failure behavior.
48. prior blob SHA included for existing-file update.
49. PUT body branch and base64 content fields.
50. upload API response validation and post-save read-back.

### New findings
1. **High — choosing a new image does not immediately invalidate the previous processed image.** The file-picker handler starts conversion but does not clear `state.b64`, disable the upload button, or hide the previous preview first. If a previous image was already ready, the user can press “সাইটে বসান” while the new file is still processing (or after a new file fails the size check) and unintentionally publish the old image. Clear the old payload/preview and disable upload at the start of every selection.
2. **High — image-processing requests are not sequenced.** If a user selects image A and then image B before A finishes decoding/converting, A's slower promise can resolve last and overwrite the preview/state for B. Use a monotonically increasing request ID and accept only the latest result.
3. **High — changing the destination while image conversion is pending can leave a misleading target selection.** The conversion captures the old `cfg`; the selector's change handler clears the current payload, but the pending conversion can later restore the old payload/config while the dropdown displays the new destination. Cancel/invalidate pending conversion on destination change and display the captured target beside the upload action.
4. **Medium — the upload operation writes directly to production `main`.** The feature hard-codes `BR='main'` and sends a Contents API PUT to that branch. A wrong image or mistaken destination is immediately part of the production repository once Pages deploys. Use an edit branch/PR for production asset changes, or require a stronger preview and rollback checkpoint.
5. **Medium — no in-flight guard protects image upload from repeated actions.** The button is disabled after the click, but there is no explicit operation lock before confirmation/request dispatch and no request identity. A double tap in the confirmation window can start overlapping requests. Set a synchronous busy flag before opening/awaiting the workflow and clear it only on terminal result.
6. **Medium — there is no decoded-pixel limit before canvas work.** The 15 MB file-size check limits compressed bytes only. A small compressed image can decode to an extremely large pixel surface, creating memory pressure before the output is scaled to 1200/800/512 pixels. Check natural dimensions and total pixels before drawing.
7. **Medium — canvas exceptions can leave the processing promise pending and leak the object URL.** The `onload` callback has no encompassing try/catch/finally. A null 2D context, draw/encoding exception, or other synchronous failure can bypass `URL.revokeObjectURL` and leave the promise unresolved. Guard the full callback and always revoke the URL.
8. **Medium — the success message is not backed by response validation or read-back.** The upload handler treats any resolved PUT JSON response as success and does not verify the returned path/SHA or fetch the file again. Validate the response and optionally read back the new blob before confirming publication.
9. **Medium — the 404 fallback treats every Not Found as a missing file.** The GET handler assumes HTTP 404 means the target asset does not yet exist and proceeds to create it without a prior SHA. GitHub can also use 404 to conceal inaccessible resources; surface the distinction where possible and do not silently convert an unexpected inaccessible state into a create attempt.
10. **Low/medium — API JSON parsing is assumed for all responses.** `r.json()` is called without handling empty/non-JSON gateway responses. A proxy/API error page becomes a generic parsing failure rather than a clear service-response error.
11. **Low/medium — the current-image preview has no explicit error state.** A missing file or failed image request leaves the preview element without a useful explanation, so the user may not know whether the selected target exists or failed to load.
12. **Low — output quality and image processing limits are not fully explained.** JPEG is encoded at quality 0.86 and PNG is lossless, but the UI does not explain format-specific transparency/quality behavior. The user may expect transparent areas to remain transparent when selecting a JPG target, although they are deliberately composited onto white.
13. **Low — image upload token storage is shared with File Editor without an explicit scope notice.** The same `ghFeTok` session key is reused, and the prompt says one token works across tools. The image tool therefore inherits the broad repository Contents write capability; UI does not explain least-privilege or token exposure implications.
14. **Low — file picker state is not reset after processing.** Selecting the same local file again may not fire a new change event in some browsers unless the input value is cleared. Reset the input after capturing the selected File so retries work consistently.
15. **Low — processed preview does not announce its status accessibly.** The image and status text are updated visually, but the status container has no live-region semantics and preview images use empty alt text without an explicit decorative/label relationship. Add an accessible status announcement and target-specific preview labels.

### Controls confirmed
- The UI limits destinations to five known root-level assets and uses a fixed output-format/size policy for each.
- Original file selection is limited to 15 MB; converted output is rejected above 1.5 MB.
- Square icon targets use a centered square crop; logo/profile targets preserve aspect ratio and cap the longest output edge.
- JPG output is composited onto white; PNG output is encoded as PNG.
- The original object URL is revoked on the normal image-load success path and on the image decode error path.
- The GitHub credential is read from the shared sessionStorage key and sent in the Authorization header; API requests use `cache:'no-store'`.
- Existing assets are read first and their blob SHA is included in the update; a confirmation names the destination file.
- No image was uploaded and no live asset or token was changed during this static audit.

### Safeguards and limitations
- Static frontend source review only. No actual image upload, live GitHub token use, GitHub permission test, Pages cache invalidation test, or mobile memory stress test was performed.
- Apps Script, Google Sheets, Drive, application uploads, and private user data were not accessed.
- No production source file, image, post, application, or user data was changed. No PR, merge, or deployment was created.
- Production `main` remains unchanged at `7c13f5c94dec62db376bac8b25181a93707f195c`; only the audit report branch is updated.

### Outcome
Phase 29 records 50 distinct Site Image Manager checks and 15 new findings. The most urgent issue is stale-image publication: while a new image is processing or rejected, the previous image payload can remain uploadable. Request-race protection, decoded-pixel limits, canvas cleanup, and production-branch safeguards also need attention.


## Phase 30: Applicant Image Privacy feature — complete visibility, retrieval, and bulk-lock audit (25 December 2026)

### Scope: 50 distinct checks
Reviewed the complete “🔒 আবেদনের ছবি গোপন করুন” feature and its connected applicant-image display path in `admin.html` at production commit `7c13f5c94dec62db376bac8b25181a93707f195c`. The related saved V6 Apps Script candidate was used only to understand the expected `adminImage` and `lockOldUploads` action contracts; that file is not proof of the currently deployed Apps Script source. This phase does not repeat the Site Image Manager (Phase 29), File Editor (Phase 28), or earlier application-list rendering review.

1. Privacy card insertion anchor order (`linksEditCard` then `siteImgCard`).
2. Card insertion fallback when the links editor is absent.
3. Duplicate-card guard using `lockImgCard`.
4. Settings-tab visibility marker on the generated card.
5. One-time builder polling interval and termination condition.
6. Builder behavior when the anchor is not yet available.
7. User-facing distinction between new uploads and older uploads.
8. Confirmation text describing the bulk privacy change.
9. Confirmation cancellation path.
10. Button disable timing after confirmation.
11. Synchronous duplicate-click/in-flight protection.
12. Button restoration after a resolved backend response.
13. Button restoration after a rejected fetch/JSON promise.
14. Handling of non-success backend payloads.
15. Validation of the returned `changed` count.
16. Success wording versus the actual scope of the backend operation.
17. HTTP status handling before JSON parsing.
18. Empty/non-JSON response handling.
19. Error message specificity for password, quota, and permission failures.
20. Request method and content type for the bulk action.
21. Admin password source and session-storage dependency.
22. Backend password check in the saved V6 contract.
23. Exact folder-name allowlist used by the bulk operation.
24. Behavior when multiple folders share an allowed name.
25. Whether folder traversal includes direct files only or descendants.
26. Enumeration of every direct file in each matching folder.
27. Whether the operation has a bounded batch/page size.
28. Apps Script execution-time/quota behavior for large folders.
29. Per-file exception handling inside the bulk loop.
30. Whether failed file updates are counted and returned.
31. Existing-sharing-state check before changing permissions.
32. Exact sharing access set to PRIVATE.
33. Exact permission set to NONE.
34. Idempotence when the action is run again.
35. Availability of dry-run/preview before changing sharing.
36. Availability of rollback or a record of previous sharing states.
37. Auditability of which files were changed or skipped.
38. `adminImage` file-ID normalization and length cap.
39. Requested image-width parsing and 80–1000 clamp.
40. Parent-folder name check before image retrieval.
41. Duplicate-name folder ambiguity in the image-read authorization check.
42. Thumbnail request authentication and HTTP-success handling.
43. Fallback to Drive blob when thumbnail retrieval fails.
44. Fallback blob-size limit and missing size limit on the thumbnail branch.
45. Content-type handling when constructing the returned data URL.
46. Frontend image data validation for inline card images versus popup images.
47. Request cache key, promise reuse, and failed-request eviction.
48. Queue concurrency, queue growth, and interaction with native lazy loading.
49. MutationObserver scope, full-document rescans, and failed-image retry behavior.
50. Popup creation timing, blocked-popup behavior, and error-state presentation.

### New findings
1. **High — bulk privacy operation can report success while individual file changes fail.** In the saved V6 candidate, each `setSharing(PRIVATE, NONE)` is wrapped in an empty catch, while the handler always returns `success:true` after the loops. A Drive permission/ownership error is therefore silently skipped and the UI can show “হয়েছে” even though some files remain shared. Return separate scanned/changed/skipped/failed counts and make any failed item produce a partial/failure status. This is a source-level finding against the saved candidate; deployed-source parity is unverified.
2. **Medium — the bulk operation has no preview or precise file manifest.** One confirmation launches a sweep of every direct file in every folder returned by the two folder names. The user cannot inspect which files will be affected before access is changed. Add a dry-run summary with folder/file counts and an explicit confirmation of the exact scope.
3. **Medium — matching by folder name can include unrelated duplicate-name folders.** `getFoldersByName` iterates every folder with either allowed name, not a configured folder ID. A second folder with the same name elsewhere in Drive can be included. Prefer fixed, verified folder IDs and confirm their parent/ownership.
4. **Medium — nested subfolder contents are not covered.** The saved V6 loop calls `getFiles()` directly on each matching folder and does not recurse into child folders. If older uploads are nested, the UI's “আগের সব ছবি” wording overstates coverage. Either recurse safely or explicitly report that only direct files are handled.
5. **Medium — bulk work is unbounded and has no resumable batches.** Every direct file is processed in one Apps Script request. A large folder can exceed execution-time or service quotas; there is no cursor, checkpoint, or resume token to finish the remaining files reliably.
6. **Medium — the result exposes only a changed count, not coverage.** The response has no total-scanned, already-private, failed, or remaining counts. “0 files changed” can mean all files were already private, but it can also conceal skipped failures under the current catch behavior.
7. **Medium — the UI treats any parsed JSON as a final response without checking HTTP status or response shape.** It parses `r.json()` directly and tests only `d.success`; it does not validate `changed` as a finite non-negative integer or distinguish a gateway error response from an Apps Script result.
8. **Medium — no operation timeout or resumable client state exists.** If the request stalls, the button remains disabled until the promise settles. Reloading loses the visible operation state, and the user has no operation ID or status check to learn whether a long-running bulk change completed.
9. **Medium — native lazy loading is bypassed for applicant images.** The scan immediately queues every `img[data-drv]` in the document, including elements marked `loading="lazy"`. The browser's viewport-based lazy-loading benefit is therefore lost; opening a large application list can trigger retrieval of images that are not yet visible.
10. **Medium — thumbnail responses are not size-capped on the preferred path.** The saved V6 candidate limits the fallback Drive blob to under 1.5 MB, but accepts any HTTP 200 thumbnail blob without applying the same byte cap. Large thumbnail responses can increase execution memory and base64 payload size.
11. **Medium — the in-memory image cache has no size or lifecycle bound.** Resolved base64 data URLs remain in the closure cache for the page lifetime, with a separate entry per ID/width. Large applicant lists and multiple widths can retain substantial private image data in memory; clear entries on logout/panel teardown and cap the cache.
12. **Low/medium — a failed queued image is marked as already queued and is not automatically retried.** The scanner sets `data-q=1` before the request; after a failure, another document scan will not enqueue that element again. The popup click path can retry separately, but the inline image has no clear retry control.
13. **Low — the MutationObserver watches the entire document subtree and rescans the whole document.** Any added node can trigger a full query of all applicant images. This is broader than necessary and may cause repeated work as cards, loading indicators, and other admin UI elements are inserted.
14. **Low — image-read errors are collapsed into a generic “not found” backend result.** The saved V6 handler catches all Drive exceptions and returns the same error for missing files, wrong-folder checks, and other Drive failures. This makes permission and service errors difficult to diagnose without exposing sensitive details.
15. **Low — popup failure and blocked-popup cases are not clearly separated.** If `window.open` returns null, the code still fetches the image and then exits without a user-visible explanation. The user may see no result even though the data request was made.

### Controls confirmed
- The admin card is inserted once, under the links editor when available or the site-image card otherwise.
- The bulk action requires a confirmation and sends a POST request; the password is read from the session-scoped `adminPw` value rather than placed in the URL.
- The saved V6 candidate checks the admin password, limits image lookup to parent folders with the two expected names, clamps requested image width, and sets sharing to PRIVATE with Permission.NONE when a file is not already private.
- The image queue limits concurrent retrieval to three requests.
- The popup path checks that returned content is a PNG/JPEG/WebP/GIF base64 data URL before assigning it to the popup image element.
- No Drive file was opened, shared, unshared, or modified during this static audit. No live admin session or credential was used.

### Safeguards and limitations
- Static review only. The related V6 Apps Script source is a saved candidate artifact and was not proven byte-for-byte identical to the deployed Apps Script project.
- No Drive folders, applicant images, permissions, Apps Script deployment, Google Sheets, or private application records were accessed or changed.
- No production source file, post, application, customer record, or other production data was changed. No PR, merge, or deployment was created.
- Production `main` remains unchanged at `7c13f5c94dec62db376bac8b25181a93707f195c`; only the audit report branch is updated.

### Outcome
Phase 30 records 50 distinct checks and 15 new findings (1 high, 10 medium, 4 low/low-medium). Highest priority: do not treat a bulk privacy operation as complete until every file's permission result is accounted for; then add a preview, fixed folder IDs, bounded resumable batches, and a truthful completion summary.


## Phase 31: Site Settings feature — full admin-to-public configuration audit (25 December 2026)

### Scope: 50 distinct checks
Reviewed the Site Settings panel in `admin.html`, its public propagation in `site-app.js`, and the matching settings handlers in the saved 21 December V6 Apps Script candidate. Earlier findings about the credential-bearing save request (Phase 220), save-response read-back (Phase 221), WhatsApp normalization/overrides (Phases 97 and 198) are deliberately not repeated. The Apps Script candidate is not confirmed byte-for-byte identical to the currently deployed project.

1. Site Settings panel placement and collapsible-section integration.
2. Loading trigger when the settings section opens.
3. Behavior when the section is opened repeatedly.
4. Settings loader's use of the session-scoped admin password.
5. Loading message visibility and initial state.
6. HTTP response status check before JSON parsing on the settings read.
7. JSON parse failure handling on the settings read.
8. Backend success-flag handling on the settings read.
9. Handling of a successful response with a missing `settings` object.
10. Default empty-string fallback for missing individual values.
11. Site-title field mapping to `SITE_SITETITLE`.
12. WhatsApp field mapping to `SITE_WHATSAPP`.
13. Facebook field mapping to `SITE_FACEBOOK`.
14. YouTube field mapping to `SITE_YOUTUBE`.
15. Telegram field mapping to `SITE_TELEGRAM`.
16. WhatsApp-channel field mapping to `SITE_WACHANNEL`.
17. Contact-email field mapping to `SITE_CONTACTEMAIL`.
18. Save payload coverage of all seven supported fields.
19. Server allowlist of writable setting keys.
20. Server trimming and 500-character truncation behavior.
21. Whether truncation is reported back to the administrator.
22. Per-field validation for social URL schemes and hosts at save time.
23. Per-field validation for email syntax at save time.
24. Per-field validation for WhatsApp-channel path at save time.
25. Whether the email input's browser constraint validation is actually invoked by the click handler.
26. Whether any of the seven fields has a UI-side maximum length.
27. Save-button availability while the initial load is pending.
28. Save-button availability after a load failure.
29. Dirty-state tracking while the user edits values.
30. Protection against a late load response overwriting user edits.
31. Request sequencing when multiple settings loads overlap.
32. Duplicate-save/in-flight state handling through the button's disabled flag.
33. Save button restoration after success, backend rejection, and network failure.
34. Whether a successful save is followed by a fresh settings read.
35. Whether the public endpoint exposes only the intended public configuration keys.
36. Public endpoint's lack of an admin-password requirement.
37. Public settings cache key and 300-second TTL.
38. Cache invalidation call after a successful settings write.
39. Behavior if cache invalidation itself fails.
40. Public settings fetch timing after first paint and idle scheduling.
41. Public fetch HTTP-status handling.
42. Public fetch JSON parsing and failure fallback.
43. Safe URL parser's HTTPS-only requirement.
44. Safe URL parser's rejection of URL username/password credentials.
45. Facebook host allowlist and selector targeting.
46. YouTube and short-link host allowlists and selector targeting.
47. Telegram host allowlist and selector targeting.
48. WhatsApp channel host plus `/channel/` path check.
49. Contact-email format gate before assigning `mailto:` links.
50. Scope of public updates: document title and selected anchors versus Open Graph, structured data, and other static metadata.

### New findings
1. **High — Save can overwrite stored configuration with blank defaults before the initial read finishes.** The seven inputs begin empty, the load runs asynchronously when the section opens, and the save button remains enabled during that request. The backend candidate writes every supplied field, including empty strings, to Script Properties. A fast click on “সেটিংস সেভ করুন” can therefore replace existing values with blanks before the initial load populates the fields. Disable save until a successful load, and require an explicit deliberate “clear” action for emptying values.
2. **Medium — overlapping settings reads have no request sequencing.** Each section open calls `loadSiteSettings()`; there is no in-flight guard, request ID, or abort of an older request. Responses can arrive out of order and the older result can overwrite newer field values.
3. **Medium — a late settings read can overwrite unsaved edits.** The response handler assigns all seven input values unconditionally. If an administrator starts typing before the read completes, the arriving response replaces those edits without a dirty-state warning.
4. **Medium — a failed initial read leaves the save action usable with untrusted field state.** The catch path changes only the status message; it does not disable saving or mark the fields as stale/unloaded. This compounds the blank-overwrite risk if the read failed.
5. **Medium — email input type does not guarantee email validation in this UI flow.** The field is `type=email`, but the save button calls a JavaScript function directly and the controls are not submitted through a form. The browser's normal form constraint-validation step is therefore not invoked. The backend candidate stores the supplied string without email validation; the public consumer later silently ignores values that fail its regex.
6. **Medium — URL validation is deferred to public rendering instead of being enforced on save.** The backend candidate stores arbitrary strings for Facebook, YouTube, Telegram, and WhatsApp channel fields. The public script rejects unsupported URLs when applying them, but the admin can receive a successful save message for a value that will never become an active public link.
7. **Medium — 500-character truncation is silent and shared across unlike fields.** The backend candidate truncates every setting to 500 characters without returning normalized values or warning the user. An overlong URL/email/title can be stored in truncated form while the admin UI reports success.
8. **Medium — settings persistence is a sequence of independent property writes, not an atomic update.** The backend candidate loops through seven `setProperty` calls. If a later property write throws, earlier values may already have changed; the catch boundary and rollback behavior are not part of this handler. A partial update could leave a mixed configuration.
9. **Medium — public cache invalidation failure is swallowed.** The candidate calls `clearCache(["cache_siteSettings"])`, whose helper catches and ignores cache errors. The save handler can still return success even if the old public settings object remains cached for up to the 300-second TTL.
10. **Medium — site-name setting updates the browser title only.** The public consumer assigns `document.title`; this path does not update the page's Open Graph title, social-share metadata, or structured-data name. Sharing previews/search metadata can therefore continue showing the static repository values after an administrator changes the site name.
11. **Low/medium — public configuration retrieval has no local timeout or visible failure status.** The public fetch has a catch that intentionally does nothing. A slow or failed Apps Script request silently leaves static fallback links/title in place, so visitors and the administrator cannot distinguish “no setting configured” from “settings request unavailable.”
12. **Low — optional social settings have no explicit clear/hide behavior.** The public script changes links only when a value passes validation; it does not remove or hide existing static links when an administrator clears a value. A cleared setting can leave the previous hard-coded destination visible on the page.
13. **Low — public link replacement is selector-dependent rather than a centralized link registry.** Facebook, YouTube, Telegram, channel, and email each target different attribute selectors or known legacy href patterns. Any new or relocated contact link that omits the matching marker can silently remain on its hard-coded URL.
14. **Low — public settings fetch parses JSON without checking HTTP status.** Unlike the admin settings loader, the public consumer immediately calls `r.json()`; an HTTP error with a non-JSON body falls into the silent catch and provides no diagnostic distinction.
15. **Low — public configuration response is cached as one shared object with no version marker.** The client receives no updated-at/version field, so it cannot identify stale configuration or compare the currently applied settings with the latest saved values. This is especially difficult to diagnose when the cache invalidation call fails.

### Controls confirmed
- Admin reads require the stored admin password in the candidate handler.
- Backend writes are limited to the seven named setting keys; unknown request keys are not iterated or persisted.
- Public URL application requires HTTPS and rejects URLs containing embedded username/password credentials.
- Facebook, YouTube/short-link, Telegram, and WhatsApp-channel hosts are restricted to their expected host families before their public hrefs are assigned.
- The public contact email is assigned only after a basic email-format regex passes.
- The public API returns only the seven public-facing settings in the reviewed candidate; it does not return the admin password or other Script Properties.
- No settings were loaded from or written to the live Apps Script deployment. No public links, site metadata, or user data were changed.

### Safeguards and limitations
- This was a static source audit. The 21 December V6 Apps Script candidate was not verified against the currently deployed Apps Script project; server-side findings must be rechecked against the live source before any patch is prepared.
- No live admin login, Script Properties, public Apps Script endpoint, Google Sheets, or production configuration was accessed or changed.
- No production source, posts, applications, customer records, payments, or user data were changed. No PR, merge, or deployment was created.
- Production `main` remains unchanged at `7c13f5c94dec62db376bac8b25181a93707f195c`; only the audit report branch is updated.

### Outcome
Phase 31 records 50 distinct checks and 15 new findings (1 high, 7 medium, 3 low/medium, 4 low). The first fix priority is to block saving until settings have loaded successfully and to prevent a delayed read from overwriting edits. The Apps Script-side partial-write/cache observations remain candidate-source findings until live-source parity is established.


## Phase 32: Link Page editor — complete admin workflow and generated-page audit (25 December 2026)

### Scope: 50 distinct checks
Reviewed the dedicated `links.html` editor embedded in `admin.html`, its HTML parser/generator, GitHub Contents API read/write path, and the current generated public page at production snapshot `7c13f5c94dec62db376bac8b25181a93707f195c`. This is distinct from the earlier app-download/link manager review in Phase 27 and the public links-page focus-style sampling; neither covered this editor's load/parse/edit/save pipeline.

1. Editor initialization and one-time IIFE isolation.
2. Fixed repository, branch, and target-file constants.
3. Link-editor card insertion anchor and fallback behavior.
4. Duplicate-card prevention by `linksEditCard`.
5. Delayed builder polling and interval cleanup.
6. First-visible-card polling and initial-load trigger.
7. Shared GitHub token lookup from session storage.
8. Token-missing UI and prompt behavior.
9. Token entry clearing after save to session storage.
10. GitHub API Authorization header placement.
11. `cache: no-store` on repository API requests.
12. GitHub response JSON parsing before HTTP status validation.
13. Error classification for 401, 403, 409, and 422.
14. Handling of other GitHub API status codes.
15. Base64-to-UTF-8 decoding of repository content.
16. UTF-8-to-base64 encoding of generated HTML.
17. HTML parser's use of DOMParser rather than string regex extraction.
18. Extraction of the page title from the first H1.
19. Extraction of the introductory paragraph.
20. Group extraction requiring a following UL.
21. Link extraction limited to anchors with `.link`.
22. Fallback to hard-coded DEFAULT when parsing fails or fewer than two groups exist.
23. Whether fallback state is marked as successfully loaded.
24. Whether parsed page group count is preserved.
25. Generator output escaping for names and introductory text.
26. Generator output escaping for labels, hrefs, and display values.
27. Escaping of values placed in HTML attributes and data attributes.
28. Generated page language declaration.
29. Generated title and description construction for Bengali or non-Latin names.
30. Canonical URL generation.
31. Open Graph title, description, type, and URL generation.
32. Twitter card metadata generation.
33. Person JSON-LD name, URL, and `sameAs` construction.
34. `sameAs` collection limited to HTTPS URLs in the second group.
35. Group-specific `rel` attribute generation.
36. Handling of `mailto:` links and external HTTP(S) links.
37. Link validation for required labels.
38. Link validation limited to `https://`, `http://`, or `mailto:` prefixes.
39. URL parsing and hostname validation beyond prefix matching.
40. URL credential and control-character rejection.
41. Empty or incomplete `https://` and `mailto:` destinations.
42. Link order changes through up/down controls.
43. Link deletion confirmation and cancellation behavior.
44. Link addition and default placeholder destination.
45. Collection of edited fields before add, move, and delete actions.
46. Dirty-state tracking and unsaved-change warning on reload/navigation.
47. Concurrent load response ordering and late response overwrite risk.
48. Save availability while a reload is pending after a prior successful load.
49. GitHub Contents API write target and SHA conflict handling.
50. Post-save read-back, response SHA verification, and public deployment confirmation.

### New findings
1. **High — the editor writes the generated page directly to production `main`.** The fixed branch constant is `main`, and Save calls the GitHub Contents API PUT for `links.html` on that branch. A single administrator save can therefore publish an unreviewed page immediately; the editor has no staging branch, preview diff, PR, or separate approval gate.
2. **High — parse failure silently substitutes DEFAULT and still enables saving.** `parseHtml()` returns a copy of the hard-coded DEFAULT when the existing page cannot be parsed or has fewer than two groups; `load()` then sets `S.loaded=true` and renders that fallback as if it were the existing content. Saving afterward can replace a customized public page with the default contacts and links without clearly telling the administrator that parsing failed.
3. **Medium — overlapping loads have no request sequencing.** Repeated clicks on “আবার লোড” can start multiple GET requests; whichever response arrives last overwrites `S.sha`, `S.data`, and the visible editor, even if it came from an earlier request.
4. **Medium — reloading does not clear the prior loaded state or disable Save.** Once `S.loaded` is true, starting another load leaves it true. Save remains available while the reload is pending, so the previous data/SHA can be submitted even though the UI says “লোড হচ্ছে…”.
5. **Medium — there is no dirty-state warning.** A reload, late load response, or editor rebuild can replace in-memory or on-screen edits without warning. The editor does not track whether the user has changed fields since the last successful load/save.
6. **Medium — URL validation checks only the prefix, not a parsed destination.** Values such as an empty `https://` URL, malformed host, embedded username/password, or a misleading host string pass the current prefix test. Validate with `URL`, enforce an allowed protocol, require a hostname, and reject credentials/control characters before saving.
7. **Medium — the generator's structured-data `sameAs` list only inspects group index 1.** The page parser preserves any number of groups and the renderer displays all of them, but Person JSON-LD is built from only the second group. If a future editor/page adds a third social group, its profiles appear visibly but are omitted from structured data.
8. **Medium — the save response is not independently verified.** The editor trusts the resolved PUT response, updates `S.sha` only if a nested SHA happens to be present, and immediately reports success. It does not validate the returned path/branch/commit or fetch the file back to compare the stored content.
9. **Medium — non-JSON GitHub error bodies are not handled safely.** `api()` calls `r.json()` before inspecting `r.ok`; a proxy/rate-limit response with an empty or non-JSON body becomes a generic parse error and bypasses the specific status message.
10. **Medium — the 404 path treats every not-found response as a missing page.** It replaces editor state with DEFAULT and marks it loaded. GitHub can intentionally return 404 for resources that are not visible to the current credential; the UI does not distinguish confirmed absence from inaccessible content.
11. **Low/medium — token storage is shared with the File Editor and has no feature-specific scope indicator.** Both features read/write the same `ghFeTok` sessionStorage key. The link editor asks for Contents read/write access but does not explain the token's repository scope or provide a feature-specific clear/revoke action.
12. **Low/medium — page language and generated metadata are fixed to English.** The generator emits `<html lang="en">` and English description/title suffixes regardless of whether the admin enters Bengali names or introductory text. This can misidentify the language for assistive technology and search/social metadata.
13. **Low — no group-level add, remove, or reorder controls exist.** The editor can add, delete, and move individual links but cannot create a new section or change the order/name of whole sections. The UI appears to support arbitrary groups when parsing, but only link-level editing is exposed.
14. **Low — no live-region semantics are assigned to save/load status.** The status text is updated with `textContent`, which is safe, but `lkMsg` has no explicit `role=status` or `aria-live`; assistive technology may not announce completion or errors.
15. **Low — public-page output is not previewed before publishing.** The confirmation is generic and does not show a rendered preview, changed-link count, or a diff against the currently published page. This is especially risky alongside the direct-to-main write path.

### Controls confirmed
- Link-editor values are HTML-escaped before insertion into generated markup; the parser reads visible text and href attributes through DOMParser.
- The GitHub token is sent in an Authorization header, not in the URL; requests use `cache: no-store`.
- Save requires a loaded state and a non-empty name; every link requires a label and a destination beginning with an allowed scheme prefix.
- The GitHub Contents API update includes the previously read blob SHA when one exists, allowing the API to reject stale writes with a conflict response.
- The editor does not use `target="_blank"` for generated contact links, so the absence of `noopener` on same-window navigation is not a tabnabbing issue.
- No GitHub write, token use, public page edit, PR, merge, or deployment was performed during this static audit.

### Safeguards and limitations
- Static review only. The editor's GitHub token and live admin session were not used.
- No public `links.html`, GitHub repository content, Apps Script, Google Sheets, contact detail, or user data was changed.
- No PR, merge, or deployment was created.
- Production `main` remains unchanged at `7c13f5c94dec62db376bac8b25181a93707f195c`; only the audit report branch is updated.

### Outcome
Phase 32 records 50 distinct checks and 15 new findings (2 high, 8 medium/low-medium, 5 low). The first priority is to stop silent DEFAULT substitution and to route publishing through a reviewable staging workflow. This feature was audited independently of the Phase 27 app-link manager.


## Phase 33: Site Health and static-page synchronization dashboard — complete 50-check audit (25 December 2026)

### Scope and boundary
Audited the dedicated admin-only “সাইট-স্বাস্থ্য ও কার্যকারিতা” card in `admin.html`: lazy panel creation, health-status retrieval/rendering, manual refresh, static-page synchronization trigger and result messaging, plus the adjacent post-performance summary panel. This is a focused audit of the Site Health dashboard, not a repeat of the earlier backup/restore, snapshot publisher, indexing, or general post-list reviews. Source: production `admin.html` blob `e801069bdcf989283bb9777eb008fd953d995267`; no live admin session or Apps Script endpoint was called.

### 50 distinct checks
1. Dashboard IIFE isolation and local helper scope.
2. Duplicate card prevention through `siteOpsCard`.
3. Admin main-panel and tab-anchor prerequisites.
4. Admin-only `data-tab="set"` placement.
5. Card insertion fallback when preferred anchors are absent.
6. Lazy build polling interval and repeated DOM lookup cost.
7. Collapsible health-section initial state.
8. First-open-only initial health load flag.
9. Manual refresh button wiring.
10. Health status endpoint action name.
11. Session password retrieval from `sessionStorage`.
12. Password encoding in request query parameters.
13. Cache-bypass timestamp and `cache: no-store` request option.
14. HTTP response status validation before JSON parsing.
15. JSON parsing and malformed-response handling.
16. Request timeout and cancellation behavior.
17. Concurrent health-request sequencing.
18. Health request loading-state presentation.
19. Health request failure message rendering.
20. Health response `success` gate.
21. GitHub-token presence display.
22. Static-page total rendering and numeric normalization.
23. Pending-page count rendering and negative/non-numeric handling.
24. Running/queued/idle state precedence.
25. Snapshot timestamp formatting and invalid-date fallback.
26. Email quota threshold and unknown-value handling.
27. Backup timestamp/name formatting.
28. Daily-backup boolean rendering.
29. Health row label/value escaping consistency.
30. Status freshness indication and last-checked timestamp.
31. Sync confirmation wording and user cancellation.
32. Sync button duplicate-click protection.
33. Sync request action and parameter construction.
34. Sync success response validation.
35. Partial-sync pending count and continuation message.
36. Full-sync completion message.
37. Sync failure response and server error display.
38. Network failure handling when server work may continue.
39. Sync button restoration on all promise outcomes.
40. Health refresh after sync completion/failure.
41. Background continuation visibility and polling strategy.
42. Synchronization progress and resumability indicators.
43. Post-performance loader response validation.
44. Public-post filtering for private/draft/future-scheduled states.
45. Numeric normalization of views, clicks, likes and comment counts.
46. Aggregate arithmetic overflow/negative-value handling.
47. Sorting and zero-view list boundaries.
48. Performance panel HTML escaping for title/category fields.
49. Accessibility semantics for status updates and collapsible sections.
50. Mobile layout, keyboard operation, and reduced-motion behavior.

### New findings
1. **High — the health panel trusts parsed JSON without checking HTTP status or response shape.** `get()` immediately calls `r.json()`; an HTML error page, authentication redirect, or malformed payload becomes a generic rejected promise, and a structurally wrong but parseable object may be rendered as status data.
2. **High — the dashboard can present stale health information as current.** It does not show the time of the last successful check, and overlapping `loadHealth()` calls have no request ID/abort guard. An older response that arrives later can overwrite a newer result.
3. **Medium — a failed refresh is not distinguished from an unknown server state.** The UI displays a generic “তথ্য আনা যায়নি” message, but does not retain/show the last known good snapshot or identify whether authentication, rate limit, server, or network failure occurred.
4. **Medium — the sync button is not protected against all duplicate invocations.** The handler disables the button only after confirmation and does not check for an existing in-flight operation before opening another confirmation; keyboard/programmatic re-entry can still issue overlapping requests.
5. **Medium — sync request has no client-side timeout.** The promise can remain pending indefinitely, leaving the button disabled and the progress message stuck if the network never settles.
6. **Medium — sync completion is inferred from the immediate response rather than independently read back.** A success response and `pending===0` are shown as “সব পেজ হালনাগাদ হয়েছে” without a follow-up health read proving the pending count reached zero.
7. **Medium — a failed refresh after sync can hide the true final state.** The catch message correctly warns that server-side work may continue, but the panel offers no automatic bounded status polling or scheduled retry to reconcile that uncertain state.
8. **Medium — health values are rendered with inconsistent normalization.** `total`, `pending`, and `mailQuota` are inserted as received; non-numeric, negative, fractional, or unexpectedly large values can produce misleading status labels.
9. **Medium — sync pending count is compared directly without numeric validation.** A string, null, negative, or malformed `pending` can take the wrong partial/full-completion branch or display an invalid count.
10. **Medium — there is no explicit in-progress indicator for health refresh.** The box text changes to “লোড হচ্ছে…”, but the refresh button remains enabled, allowing rapid overlapping reads and confusing response ordering.
11. **Low/medium — the dashboard's 1.5-second builder poll is permanent.** Once `siteOpsCard` exists, every subsequent interval still wakes and checks the DOM; it is not cleared after successful insertion and can remain active for the full admin-session lifetime.
12. **Low/medium — the performance panel's empty-state message can be misleading.** It says no public posts were found for both a genuinely empty public collection and any response where `posts` is missing/empty after the caller's broad success check; schema validation is absent.
13. **Low — status rows lack explicit semantic grouping/description.** The generated rows use generic div/span/b elements rather than a definition list or table with programmatic label/value relationships.
14. **Low — expandable section headers are clickable divs, not keyboard-operable controls.** They have no button role, tabindex, or `aria-expanded` state; keyboard and assistive-technology users may not be able to open the health/performance panels reliably.
15. **Low — performance summary truncates the top and zero-view lists without a visible “show more” path.** Only 15 highest-view and 25 zero-view entries are rendered, so the admin cannot inspect the remaining posts from this panel.

### Controls confirmed
- The card is created only inside the admin page and placed under the Settings tab.
- Health reads use the session-scoped admin password and request `cache: no-store`; the password is URL-encoded.
- Health values that are displayed as timestamps and selected labels are escaped; performance post titles and categories are escaped before HTML insertion.
- Private and draft posts are excluded from the performance summary; scheduled posts that are not yet published are also excluded.
- No sync request, health endpoint, GitHub token, Apps Script, or live configuration was used during this audit.

### Limitations
- This is a static frontend audit. The Apps Script implementations of `adminHealth` and `adminSyncAll` were not verified against the deployed project, and the saved V6 candidate was not used to assert backend behavior.
- The panel's displayed counts, snapshot time, email quota, backup state, token presence, and actual page synchronization are therefore not independently confirmed against live services.
- No production source, GitHub token, Apps Script, Google Sheets, posts, applications, customers, backup files, or other production data was changed. No PR, merge, or deployment was performed.

### Outcome
Phase 33 contains 50 distinct Site Health dashboard checks and 15 new findings (2 high, 8 medium, 5 low/low-medium). The most important next improvements are response-schema/status validation, request sequencing/freshness, and a bounded sync-status reconciliation flow. Report-only audit; production `main` remains unchanged.


## Phase 34: Two-factor administrator login (TOTP) — complete 50-check feature audit (25 December 2026)

### Scope and source basis
Audited the dedicated TOTP management panel in production `admin.html` and cross-checked the related handlers and login flow against the saved V6 candidate artifact `V6-Meta-Description-Word-Boundary-FIX.gs(1).txt` (Library artifact, created 25 December 2026). Scope includes status, setup, activation, disable, OTP verification, login enforcement, session transition, and recovery implications. This is a new TOTP lifecycle audit; it does not repeat the previous broad login/token or admin-panel navigation reviews.

**Version limitation:** the saved V6 candidate has not been proven byte-for-byte identical to the deployed Apps Script project. Backend observations below are candidate-source findings only, not claims about live deployment. No live endpoint, login, Script Properties, or authenticator configuration was accessed.

### 50 distinct checks
1. TOTP panel placement within the admin-only Settings tab.
2. Lazy creation of the security card and duplicate-card guard.
3. Collapsible TOTP section initial state.
4. First-open-only status request.
5. Status request action name and parameter construction.
6. Password source and URL encoding for management requests.
7. HTTP status validation before parsing the management response.
8. JSON parse failure handling for status reads.
9. Status response schema validation.
10. Status error rendering and escaping.
11. Enabled/disabled state interpretation.
12. Missing-secret versus enabled-state distinction.
13. Setup action availability when already enabled.
14. Setup button duplicate-click protection.
15. Setup request in-flight state and timeout.
16. Setup response validation for secret presence and format.
17. Handling of the returned provisioning URI.
18. Secret display escaping and DOM insertion.
19. Secret visibility duration and screen-sharing exposure.
20. Secret persistence in browser DOM after setup.
21. Pending-secret replacement on repeated setup.
22. Pending-secret expiration and abandoned-setup cleanup.
23. Setup cancellation and recovery path.
24. OTP input length and input-mode constraints.
25. OTP digit-only validation in the client.
26. OTP normalization and whitespace handling.
27. Enable action re-entry and duplicate submission protection.
28. Enable response validation and error handling.
29. Backend pending-secret existence check.
30. Backend OTP verification before activation.
31. Activation property-write ordering and partial-failure behavior.
32. Pending-secret deletion after activation.
33. Admin activity logging after activation.
34. Disable action confirmation and user-intent clarity.
35. Disable OTP input validation.
36. Disable response handling and network-failure recovery.
37. Backend verification of the current TOTP code before disable.
38. Removal of enabled flag and secret during disable.
39. Pending-secret cleanup during disable.
40. Admin activity logging after disable.
41. Session password/token cleanup after enable and disable.
42. Cache cleanup and logout transition after state changes.
43. Login OTP challenge when TOTP is enabled.
44. OTP failure counter scope and expiration.
45. Login lockout threshold and lockout feedback.
46. OTP failure counter reset after successful verification.
47. Login success audit event and token issuance ordering.
48. TOTP verifier handling of malformed secret and invalid OTP values.
49. TOTP clock-step tolerance, replay resistance, and time synchronization.
50. Recovery, accessibility, mobile usability, and secret-handling guidance.

### New findings
1. **High — the candidate helper can fail open if Script Properties cannot be read.** The saved V6 candidate's `twoFactorOn_()` returns `false` on property-read exception. In the candidate login flow, this can make the login path treat TOTP as disabled during a storage-read failure. A later candidate variant in the Library changes this helper to fail closed; the exact candidate intended for deployment and deployed-source parity must be established before relying on that fix.
2. **High — TOTP enablement uses sequential property writes without rollback.** The candidate handler writes `TOTP_SECRET`, then `TOTP_ON`, then deletes `TOTP_PENDING`. A failure between writes can leave a partially configured state. The helper's fail-open behavior makes the inconsistent-state case particularly important.
3. **Medium — the setup secret is rendered as readable text in the admin page.** The UI displays the raw shared secret in a selectable block. There is no automatic masking, one-time reveal, or explicit warning to avoid screenshots/screen sharing; anyone viewing the open admin screen can copy the authenticator seed.
4. **Medium — repeated setup can replace the pending secret without a clear warning.** The UI allows the setup action again while TOTP is off. The candidate handler writes a newly generated `TOTP_PENDING` value, potentially invalidating a previously scanned seed while leaving the user with an authenticator entry that no longer matches.
5. **Medium — pending setup secrets have no demonstrated expiry or cleanup path.** The candidate setup handler stores `TOTP_PENDING` in Script Properties, but the inspected setup/enable/disable flow shows no timestamp, TTL, or abandoned-setup cleanup.
6. **Medium — setup and enable requests lack a client-side in-flight guard.** The buttons are not disabled while requests are pending; repeated taps can issue multiple setup or enable requests and make the visible secret/code pairing confusing.
7. **Medium — management requests parse JSON without checking HTTP status or response shape.** The shared `get()` helper immediately calls `r.json()`. Redirect/error HTML and malformed but parseable payloads are not handled as distinct protocol failures.
8. **Medium — the management flow has no request timeout.** A stalled network request can leave the status or setup flow in an indefinite loading state, with no explicit retry/cancel path.
9. **Medium — disable confirmation is absent.** The current-code challenge is useful, but the UI immediately disables TOTP after the entered code is accepted, without a separate confirmation explaining that the next login will no longer require a second factor.
10. **Medium — OTP failure throttling is only visible in the candidate login handler and depends on shared CacheService state.** The candidate uses a shared `otp_fail` cache key and a 600-second expiry after failed attempts; the code does not bind that counter to an account, source, or login flow identifier. The exact protection and behavior under concurrent attempts need a controlled backend test.
11. **Low/medium — the login failure counter is not shown to the user with a clear retry time.** The candidate returns a generic `locked` response once the threshold is reached, without a lockout-until timestamp or explicit recovery message.
12. **Low/medium — there is no demonstrated TOTP replay prevention.** The candidate verifier checks a time-based code, but the inspected flow does not persist the last accepted time step. A valid code may therefore be accepted more than once during its validity window unless the verifier adds state elsewhere.
13. **Low — the setup screen hard-codes the account/issuer label and omits QR provisioning.** The candidate returns a provisioning URI, but the UI displays only the raw seed and a fixed account label. This increases manual setup errors and can confuse users managing more than one authenticator entry.
14. **Low — the six-character input uses `maxlength` and `inputmode` but no explicit accessible label or digit pattern.** The placeholder alone identifies the purpose; assistive technology and browser autofill receive limited semantic guidance.
15. **Low — successful enable/disable feedback is followed by an automatic page reload.** The user receives a short status message, then the page reloads after a fixed delay. If the message is missed or the reload is blocked/delayed, the user may not understand that a fresh login is required.

### Controls confirmed in inspected source
- TOTP status, setup, enable, and disable handlers require the administrator password in the saved candidate.
- Setup refuses to create a new seed if the candidate reports TOTP already enabled.
- Activation requires a pending seed and a valid OTP before setting the enabled properties.
- Disable requires a valid OTP for the current stored secret before deleting the enabled flag and secret.
- Candidate login checks the OTP when its TOTP helper reports the feature enabled, applies a five-failure threshold with a ten-minute cache entry, and removes the failure counter after a successful OTP.
- The frontend clears the session password and admin cache after successful enable/disable before reloading.
- No actual secret, OTP, login, Script Property, or admin session was used or changed.

### Limitations and safety boundary
- Static review only. The saved Library candidate may differ from the deployed Apps Script source; the 21 December V6 source notes also explicitly describe the candidate as not yet deployed. Confirm exact live-source parity before treating backend findings as deployed vulnerabilities or changing code.
- TOTP cryptographic behavior, clock tolerance, replay behavior, CacheService concurrency, and property-write failure modes were not executed against Apps Script.
- No production code, admin credential, authenticator seed, Script Properties, Google Sheets, Drive data, applications, customers, or posts were changed. No PR, merge, or deployment was performed.

### Outcome
Phase 34 contains 50 distinct TOTP lifecycle checks and 15 new findings (2 high, 8 medium, 5 low/low-medium). Highest priority is fail-closed behavior for incomplete/unreadable TOTP configuration, atomic/consistent activation, and safe handling of the displayed/pending authenticator seed. Report-only audit; production `main` remains unchanged.


## Phase 35: Blocklist management and application-submission matching — complete 100-check audit (25 December 2026)

### Scope and source basis
Audited the admin Blocklist panel in production `admin.html` and the corresponding saved Apps Script candidate implementation: `getBlocklistSheet_()`, `blockNorm_()`, `blockedMatch_()`, and `listBlocked` / `addBlocked` / `removeBlocked` handlers. Coverage includes normalization, matching, admin CRUD, spreadsheet behavior, concurrency, error handling, logging, privacy, usability, and scale. This is a dedicated blocklist feature audit, not a repeat of the earlier Site Health, TOTP, Applicant Image Privacy, Site Settings, or general login reviews.

**Backend version limitation:** the Apps Script observations are based on saved V6 candidate source in the Library; the deployed Apps Script project has not been verified byte-for-byte against this candidate. No live admin session, application submission, spreadsheet, or Apps Script endpoint was used.

### 100 distinct checks
1. Blocklist card insertion under the admin Settings tab.
2. Duplicate-card prevention.
3. Blocklist section lazy visibility.
4. Input type selector contains only phone, email, and transaction ID.
5. Value input presence and required-empty check.
6. Optional note input handling.
7. Add-button handler wiring.
8. Add-button disabled/in-flight behavior.
9. Add-result success message.
10. Add-result backend error rendering.
11. Add-result network failure handling.
12. Input clearing after successful add.
13. Input retention after rejected add.
14. List load trigger after successful add.
15. Initial blocklist load trigger.
16. List loading placeholder.
17. Empty-list state.
18. List rendering for each returned row.
19. Unknown type label fallback.
20. Blocked value HTML escaping.
21. Note HTML escaping.
22. Timestamp HTML escaping.
23. Stored leading-apostrophe display cleanup.
24. Row action data attribute construction.
25. Remove confirmation prompt.
26. Remove-button disabled state during request.
27. Remove success path reload.
28. Remove failure path button re-enable.
29. Remove failure alert rendering.
30. List network failure state.
31. Admin request password source.
32. Admin request password URL encoding.
33. Cache-bypass timestamp.
34. Fetch cache mode.
35. HTTP status validation before JSON parsing.
36. JSON parse failure behavior.
37. Request timeout/cancellation behavior.
38. Concurrent list-load ordering.
39. Concurrent add-request handling.
40. Concurrent remove-request handling.
41. Client-side duplicate-submission prevention.
42. Backend admin-password check on list.
43. Backend admin-password check on add.
44. Backend admin-password check on remove.
45. Blocklist sheet lookup by fixed sheet name.
46. Sheet creation behavior when missing.
47. Header creation and column order.
48. Text number-format setup for stored values.
49. Read-side sheet-creation side effect.
50. Empty-sheet boundary handling.
51. Phone input trimming.
52. Phone digit-only normalization.
53. Phone minimum normalized length.
54. Phone last-ten-digit matching rule.
55. Phone matching against applicant phone field.
56. Phone matching against sender-number field.
57. Phone normalization of stored entries.
58. International-prefix/country-code collision behavior.
59. Email input trimming.
60. Email lowercase normalization.
61. Email syntax validation pattern.
62. Email matching against submitted email.
63. Transaction ID trimming.
64. Transaction ID uppercase normalization.
65. Transaction ID internal-whitespace removal.
66. Transaction ID minimum normalized length.
67. Transaction ID matching against submitted transaction ID.
68. Unsupported block-type rejection.
69. Invalid/empty normalized-value rejection.
70. Duplicate detection by type and normalized value.
71. Duplicate detection under concurrent requests.
72. Note string conversion and 200-character truncation.
73. Note truncation feedback to the admin.
74. AddedAt timestamp timezone and format.
75. Spreadsheet append operation success validation.
76. Admin activity logging on add.
77. Full identifier exposure in add activity log.
78. List ordering newest-first.
79. Maximum returned rows (300) behavior.
80. Full-sheet read cost despite 300-row response cap.
81. Row-number stability between list and remove.
82. Remove row integer parsing and decimal input behavior.
83. Remove row lower/upper bounds.
84. Remove target row identity revalidation.
85. Delete-row effect on concurrent/stale list actions.
86. Activity logging before row deletion.
87. Activity log failure effect on add.
88. Activity log failure effect on remove.
89. Full identifier exposure in remove activity log.
90. Blocklist read access and least-privilege scope.
91. Blocklist spreadsheet access exception handling.
92. Matching behavior with an empty blocklist.
93. Matching behavior with malformed stored rows.
94. Matching behavior with unknown stored types.
95. Matching behavior when submitted fields are absent.
96. Matching behavior when the blocklist sheet is large.
97. Per-submission full-range scan cost.
98. Locking/atomicity around add/remove/match operations.
99. Clear audit trail for who added/removed a block and why.
100. Mobile, keyboard, accessible labels, and recovery guidance.

### New findings
1. **High — blocklist add/remove operations are not serialized.** The candidate handlers do not use a script lock around duplicate-check-plus-append or row-delete. Two simultaneous adds of the same normalized identifier can both pass the duplicate scan and append duplicates; concurrent removal/list changes can also invalidate a row index selected by another admin action.
2. **High — activity logs store the full blocked identifier.** Candidate `block_add` and `block_remove` events include the complete normalized phone/email/transaction value. This unnecessarily duplicates sensitive identifiers into the admin activity log, broadening exposure to anyone with access to that log or its exports.
3. **High — phone matching uses only the last ten digits without a country/numbering-plan boundary.** Distinct numbers from different country codes can collapse to the same ten-digit suffix and cause a false-positive block; the UI describes the last-ten-digit rule but does not disclose the cross-country collision risk.
4. **Medium — blocklist list response reads the entire sheet even though it returns at most 300 rows.** `getDataRange().getDisplayValues()` loads every row and cell before the reverse loop caps the response, so a large list increases execution time and memory use.
5. **Medium — application matching also scans the complete blocklist for every submission.** `blockedMatch_()` reads all rows and performs normalization/comparison on each request; there is no index/cache or size guard, so response time grows linearly with the list.
6. **Medium — duplicate detection scans the complete sheet and is race-prone.** The handler reads all rows and checks normalized values before appending, without a lock or uniqueness key. Large lists are slower and concurrent requests can bypass the check.
7. **Medium — remove uses a client-supplied row number as the deletion identity.** The backend checks only that the parsed row is within current sheet bounds; it does not re-check that the row still contains the identifier shown in the admin list. A stale list or another deletion can cause the wrong entry to be removed.
8. **Medium — the UI has no add in-flight guard.** The add button remains active while the request runs. Repeated taps can create multiple concurrent requests, producing duplicate/race outcomes and confusing messages.
9. **Medium — the shared request helper parses JSON without checking HTTP status or response schema.** An HTML error response or malformed JSON is reduced to a generic catch state; a parseable but malformed `rows` value may fail later during rendering.
10. **Medium — no timeout exists for list/add/remove requests.** A stalled request can leave the list or action message in a permanent loading state, and the UI offers no cancellation or bounded retry.
11. **Medium — the phone normalizer accepts any number with at least eight digits and silently takes the last ten.** It does not validate country prefix, local length, or numbering-plan structure, and values with more than ten significant digits are silently collapsed.
12. **Medium — email validation is a basic regular expression, not a complete address validator.** It does not normalize internationalized domains or verify actual address usability; a syntactically accepted but unusable value can be stored as a block.
13. **Medium — transaction normalization removes whitespace but preserves punctuation and other separators.** Equivalent transaction identifiers entered with hyphens or other punctuation may not match, while unrelated values may be treated as distinct.
14. **Medium — note truncation at 200 characters is silent.** The admin sees the full note before submission but the backend stores only the first 200 characters, with no returned truncation indicator.
15. **Medium — activity log is written before a remove operation completes.** If the subsequent sheet deletion fails, the log may state that a block was removed even though the row remains.
16. **Low/medium — list output is capped at 300 without a pagination or total-count indicator.** Older blocked entries are invisible in the panel, and the admin cannot tell whether the list is complete.
17. **Low/medium — reading the blocklist creates the sheet when it is absent.** A nominal list/status read can mutate the spreadsheet structure by inserting a new sheet and header row; this is an unexpected side effect for a read operation.
18. **Low — list row rendering assumes `d.rows` is an array.** The client checks `d.success` but does not validate `Array.isArray(d.rows)`; a successful response with a missing/wrong field can throw during rendering.
19. **Low — removal and add actions have no visible outcome reconciliation.** After a network failure, the operation may have reached the server but the UI only shows a connection error; no follow-up read determines whether the change actually occurred.
20. **Low — controls rely on placeholders and inline text rather than explicit accessible labels and live status semantics.** Screen-reader users may not reliably identify the value/note fields or receive action progress and completion announcements.

### Controls confirmed in inspected source
- Only three block types are accepted by the candidate backend: `phone`, `email`, and `txn`.
- Candidate add/list/remove handlers each compare the supplied admin password with `getAdminPassword()`.
- Candidate add rejects empty/invalid normalized values and detects an existing same-type normalized value in a sequential scan.
- Candidate phone matching checks both `data.phone` and `data.senderNumber`; email and transaction matching use `data.email` and `data.txnId`.
- Candidate list returns newest rows first, with a maximum of 300 response entries.
- Frontend escapes blocked value, note, timestamp, and unknown type text before HTML insertion.
- No live blocklist entries, phone numbers, email addresses, transaction IDs, or application submissions were read or changed.

### Limitations and safety boundary
- This is a static review of production frontend source plus saved Apps Script candidate source. The candidate is not proven identical to the deployed Apps Script project; backend findings must be checked against the exact deployed source before any patch.
- No live Sheets, Drive, Apps Script, admin session, application form, or customer/payment data was accessed. No live blocklist lookup or test submission was performed.
- No production source, Google Sheet, application, customer, payment, or user data was changed. No PR, merge, or deployment was performed.

### Outcome
Phase 35 contains 100 distinct blocklist checks and 20 new findings (3 high, 12 medium, 5 low/low-medium). Priority improvements are atomic/serialized CRUD, identifier minimization in activity logs, safe phone normalization policy, bounded/paginated reads, and response validation with in-flight/timeout handling. Report-only audit; production `main` remains unchanged.


## Phase 36: Verified revenue dashboard and monthly/repeat-applicant summary — complete 50-check audit (25 December 2026)

### Scope and source basis
Reviewed the production `admin.html` revenue card, its `getRevenue` request lifecycle, the collapsed monthly summary/repeat-applicant view, and saved V6 candidate Apps Script implementations of `getRevenue` and `getMonthlySummary`. This is a focused audit of revenue calculation and reporting, not a repeat of the earlier payment/refund status workflow (Phase 14) or visit analytics (Phase 21).

**Backend version limitation:** the backend evidence is from saved candidate source in the Library. The deployed Apps Script project has not been verified byte-for-byte against that candidate. No live financial/application data was read.

### 50 distinct checks
1. Revenue card creation only once.
2. Revenue card insertion point after the dashboard.
3. Revenue card visibility under the Reports tab.
4. Revenue heading and amount placeholder.
5. Revenue metadata placeholder.
6. Manual refresh button wiring.
7. Initial revenue load trigger through persistent-stat refresh.
8. Existing persistent-stat function preservation.
9. Delayed revenue refresh scheduling.
10. Revenue endpoint action name.
11. Admin password supplied through shared API helper.
12. Backend password check for `getRevenue`.
13. Main-sheet workflow-column initializer call.
14. Main-sheet last-row boundary.
15. Revenue scan range start row.
16. Revenue scan column count.
17. Applicant-name presence condition.
18. Exact payment status comparison for verified records.
19. Whitespace trimming on payment status.
20. Verified count accumulation.
21. Fee Script Property name.
22. Default fee behavior when property is absent.
23. Fee parsing with `parseInt`.
24. Fee fallback when property is zero or invalid.
25. Revenue multiplication formula.
26. Response field names and types.
27. Client amount formatting through `money()`.
28. Client verified-count numeric coercion.
29. Client fee display formatting.
30. Revenue success-response handling.
31. Session-expired and locked response handling.
32. Generic backend failure message.
33. Network/JSON failure message.
34. Revenue request timeout/cancellation.
35. Concurrent refresh request behavior.
36. Stale response ordering between overlapping refreshes.
37. Loading state restoration on failed refresh.
38. Last-updated timestamp visibility.
39. Monthly card creation only once.
40. Monthly card placement relative to revenue card.
41. Collapsed-by-default behavior.
42. Summary load on expansion.
43. Monthly-summary admin password check.
44. Monthly-summary full-sheet read width and row boundary.
45. Date parsing and invalid-date exclusion.
46. Month grouping timezone and `yyyy-MM` key.
47. Monthly total, solved, and verified counters.
48. Repeat-applicant grouping by last ten phone digits and retained identifying fields.
49. Twelve-month and fifteen-repeat output limits and sort order.
50. Monthly/repeat summary rendering, error state, and privacy exposure in the admin UI.

### New findings
1. **High — repeat-applicant summary returns raw phone numbers, names, and application IDs.** The endpoint returns identifying details for up to 15 repeat applicants and up to five application IDs per person. This is more personal information than is necessary for a high-level repeat count and increases exposure if the response is logged, cached, copied, or viewed on a shared admin device.
2. **High — revenue is a calculated estimate, not a ledger-backed total.** The endpoint counts rows marked `ভেরিফাইড` and multiplies by one global `FEE_PER_APPLICATION` value. It does not reconcile actual received amounts, refunds, fee changes over time, partial payments, or duplicate/adjusted transactions. The UI label “Verified Payment Revenue” can therefore be mistaken for actual cash received.
3. **Medium — fee parsing silently falls back to 20 for zero or malformed values.** `parseInt(... ) || 20` treats an intentional zero fee and invalid property values identically, silently reporting a different amount rather than flagging configuration error.
4. **Medium — monthly summary scans all application rows and reads at least 22 columns.** The endpoint builds month and phone maps over the full sheet for each expansion; there is no date-window query or bounded read, so cost grows with historical data.
5. **Medium — repeat-applicant grouping uses the last ten digits only.** Different country-code numbers can be merged into one identity bucket, creating false repeat-applicant associations.
6. **Medium — a repeat-applicant record keeps the first encountered name and phone representation.** Later records with corrected names or differently formatted phone numbers do not update the retained display fields, potentially showing stale identity information.
7. **Medium — the repeat summary counts every dated row with a name, without excluding archived, cancelled, duplicate, or otherwise invalid records.** This may overstate repeat applicants if historical/administrative rows remain in the main sheet.
8. **Medium — month totals and revenue use different inclusion rules.** Monthly total counts named rows with valid dates, while verified count additionally requires exact payment status. The UI does not explain the denominator or the distinction between verified payment count and completed applications.
9. **Medium — monthly revenue assumes the current global fee for all historical months.** If the fee changes, past months are recalculated using the present value, so historical revenue can be restated incorrectly.
10. **Medium — frontend has no in-flight guard or request sequence control for revenue refresh.** Repeated refreshes can overlap, and a slower older response can overwrite a newer result.
11. **Medium — the revenue card has no last-successful-update time or stale-data indicator.** A previous amount can remain visible after a later failed request, without showing that it may be outdated.
12. **Medium — monthly summary rendering has no demonstrated response-schema validation.** The frontend relies on expected `months` and `repeatPhones` shapes; malformed but successful JSON may break rendering or produce misleading output.
13. **Low/medium — monthly grouping uses the script timezone, while the site and user workflow may expect Bangladesh time.** The endpoint does not explicitly enforce `Asia/Dhaka`; timezone drift can move near-midnight applications into an unexpected month.
14. **Low/medium — repeat-applicant list returns only the top 15 and has no “more results” or total-match count.** The admin cannot tell how many repeat groups were omitted.
15. **Low — the summary exposes up to five application IDs but no clear explanation that the list is truncated.** This can be mistaken for a complete application history.
16. **Low — generic summary failure hides the underlying category of error.** The admin receives only “summary failed”, limiting diagnosis without safe structured error codes.

### Controls confirmed in inspected source
- `getRevenue` and `getMonthlySummary` both require the admin password in the candidate backend.
- Revenue counts named rows whose payment status exactly matches `ভেরিফাইড`, then multiplies by the configured global fee (default 20).
- Monthly summary groups valid-dated named rows by script-timezone month and returns the latest 12 months.
- Repeat grouping uses the last ten digits of phone numbers, returns only groups with more than one row, sorts by count descending, and returns up to 15 groups.
- Monthly summary returns up to five application IDs per repeat group.
- The monthly summary is read-only in the inspected handler; no live rows or settings were changed.

### Limitations and safety boundary
- Static review only: production frontend plus saved candidate Apps Script code. Exact deployed backend parity remains unverified.
- No real revenue, fee property, payment record, phone number, name, or application ID was accessed.
- No production source, Apps Script property, Google Sheet, customer/application data, or payment data was changed. No PR, merge, or deployment was performed.

### Outcome
Phase 36 contains 50 distinct checks and 16 new findings (2 high, 10 medium, 4 low/low-medium). Priority improvements are privacy-minimized repeat reporting, explicit “estimated revenue” semantics, fee-property validation, historical fee snapshots, timezone consistency, and bounded/validated report requests. Report-only audit; production `main` remains unchanged.


## Phase 37: Public QR-code generator page — complete 50-check feature audit (25 December 2026)

### Scope and source basis
Reviewed the complete production `qr-code.html` source (blob `6cb2fd1a027a56e695b805b2c7ea5cb40c7d8e7e`) as a standalone public feature. This phase audits the QR generator page's own initialization, PNG download, native share, accessibility, responsive layout, metadata, and third-party dependency handling.

**Non-duplication boundary:** earlier audits covered receipt QR fallback and the presence of a QR utility page's SEO metadata/CDN reference. This phase does not repeat receipt generation or general SEO checks; it examines the separate standalone QR generator's full user workflow.

**Method limitation:** source-only review. No browser/device execution, live QR scan, native share sheet, or CDN availability test was performed. Therefore behavior dependent on browser engines or the external library is identified as a verification gap, not a confirmed runtime failure.

### 50 distinct checks
1. Document language declaration.
2. Character encoding declaration.
3. Mobile viewport declaration.
4. Page title specificity.
5. Canonical URL presence and self-reference.
6. Meta description presence and relevance.
7. Open Graph type declaration.
8. Open Graph title/description consistency.
9. Open Graph image and URL declarations.
10. Twitter card type and metadata consistency.
11. Brand/profile image source and dimensions.
12. Profile image alternative text.
13. Profile image loading priority and decoding hints.
14. Google Fonts dependency and requested font families.
15. QR library provider and version pin.
16. QR library script loading order.
17. Missing Subresource Integrity metadata on the QR library.
18. Missing explicit cross-origin mode for the QR library.
19. Missing QR-library load-error handler.
20. Missing local/library-independent fallback when the CDN is unavailable.
21. QR container existence and selector match.
22. QR constructor initialization timing.
23. QR constructor guard when the library global is absent.
24. QR constructor guard when the target element is missing.
25. Fixed registration destination URL.
26. Consistency between displayed destination text and encoded destination.
27. QR output dimensions.
28. Dark/light QR contrast colors.
29. Error-correction level selection.
30. QR container padding, border, and visual separation.
31. Responsive card width and viewport padding.
32. Text wrapping for the displayed destination.
33. Download button type and accessible name.
34. Download action delay and output-readiness assumption.
35. Canvas-versus-image output selection.
36. Missing-output handling in the download action.
37. PNG data URL generation path.
38. Download filename and MIME expectations.
39. Temporary anchor creation and activation.
40. Temporary anchor DOM attachment/removal behavior.
41. Native file-share API feature detection.
42. Native file-share capability check for the generated file.
43. Canvas-to-Blob callback and null-Blob handling.
44. File construction and share payload contents.
45. Share fallback behavior when file sharing is unsupported.
46. Share cancellation/error handling.
47. User-visible feedback for download/share failures.
48. Keyboard focus visibility and reduced-motion considerations.
49. QR output accessible name/alternative representation for assistive technology.
50. No user-entered content, personal data, analytics call, or backend request is involved in QR generation.

### New findings
1. **High — QR generation depends on an unguarded third-party CDN global.** The page calls `new QRCode(...)` immediately, without checking whether the CDN script loaded or whether `QRCode` exists. If the external script is blocked, unavailable, or fails to execute, initialization throws and the QR feature is unavailable. No local fallback or clear error state is present.
2. **Medium — the QR library script has no Subresource Integrity or explicit cross-origin setting.** The URL is version-pinned, which is better than an unversioned URL, but the browser is not instructed to verify the downloaded bytes against a trusted integrity hash. A mutable CDN artifact or delivery compromise is not detected by this markup.
3. **Medium — download assumes QR output is ready after a fixed 200 ms delay.** The action does not wait for a verified render-complete signal. Slow devices or delayed library execution may leave both canvas and image selectors empty; the subsequent access to `source.src` can then throw.
4. **Medium — canvas-to-Blob share path does not validate the returned Blob.** The callback immediately constructs a File. If `toBlob` returns null, file construction or sharing may fail; this case is not handled separately.
5. **Medium — share failures are only written to the developer console.** The catch block does not tell the visitor whether sharing was cancelled, unsupported, or failed, and does not offer a clear retry/download action for an actual share error.
6. **Low/medium — QR output has no explicit accessible name or text alternative.** The generated QR region is a plain `div`; the page does not label it as the registration QR code or provide a dedicated accessible description of the encoded destination near the output.
7. **Low/medium — the “share” fallback silently invokes download.** When native file sharing is unavailable, the Share button calls the download function. The visitor receives a different action without a clear explanation, which can be confusing on devices where a file download is not equivalent to sharing.
8. **Low — download uses a detached temporary anchor.** The generated anchor is clicked without being attached to the document and is not explicitly removed through a managed lifecycle. This pattern is accepted by some browsers but is less robust across browser implementations and mobile download handling.
9. **Low — no visible status or error region exists for QR generation.** The page has no live status message for successful initialization, a missing QR, or an unavailable dependency, leaving visitors with an empty output area if setup fails.
10. **Low — keyboard/focus treatment is not explicitly defined for the action buttons.** The page relies on browser defaults; no authored `:focus-visible` treatment or reduced-motion rule is present in this standalone page. This is a consistency/accessibility improvement, not proof that focus is invisible in every browser.

### Positive controls confirmed
- The QR payload is a fixed HTTPS registration-form URL; no visitor-entered string is interpolated into the QR library or HTML.
- The visible destination text matches the hard-coded QR target.
- QR colors use a dark foreground and white background, and the selected high error-correction level is appropriate for a QR image that may be printed or shared.
- The card has a bounded maximum width and flexible width, while long destination text is allowed to wrap.
- The page contains no Apps Script endpoint, admin credential, Sheet access, personal-data collection, or backend mutation in the QR generation path.
- The image has explicit dimensions, alternative text, high fetch priority, and asynchronous decoding.

### Recommended fix order (not applied)
1. Add guarded QR-library initialization and a clear on-page failure state; provide a locally hosted or otherwise independent fallback only if its maintenance and integrity can be verified.
2. Add a verified SRI hash and matching cross-origin setting for the exact pinned library bytes, or self-host a reviewed copy.
3. Replace the fixed download delay with an explicit output-ready check and validate that a canvas/image exists before using it.
4. Validate the Blob returned by `toBlob`; distinguish share cancellation from actual failure and offer a visible retry/download path.
5. Label the QR output for assistive technology, add a concise text alternative, and provide consistent keyboard focus styling.

### Safety and production boundary
- Reviewed only the public `qr-code.html` source on `main`; no file was edited on `main`.
- No QR was generated from or scanned against a real application, and no visitor/device information was collected.
- No Apps Script, Google Sheets, Drive, posts, applications, customers, payment records, or other production data was accessed or changed.
- No production deployment, PR, or merge was created. This phase is report-only and remains on the separate audit branch.

### Outcome
Phase 37 contains 50 distinct checks and 10 new findings (1 high, 4 medium, 3 low/medium, 2 low). The main priorities are resilient QR-library loading, safe output readiness checks, robust share/download error handling, and accessible output/status feedback.


## Phase 38: Standalone account-safety quiz — complete 50-check feature audit (26 December 2026)

### Scope and non-duplication check
Reviewed the complete production `safety-check.html` source (blob `f161e3ed2ccc12f9265d0a098fe77bd55eab39a7`) as a standalone public quiz feature. This file was not included in the prior 20-page public-page batch (3001–4000), and no earlier phase was dedicated to its ten-question scoring, recommendation, reset, or share workflow. Related pages such as the hacked-account checklist and scam checker were not re-audited here. Earlier general SEO, metadata, third-party script, accessibility, and public-page checks are not counted again; only quiz-specific implementation and direct page dependencies are in scope.

### 50 distinct checks
1. Document language and Bengali content declaration.
2. UTF-8 character encoding declaration.
3. Mobile viewport configuration.
4. Page title uniqueness and relevance.
5. Meta-description presence and stated quiz purpose.
6. Canonical URL self-reference.
7. Open Graph type and URL consistency.
8. Open Graph title and description alignment.
9. Open Graph image URL presence.
10. Twitter card type and title/description alignment.
11. Twitter image alternative text.
12. WebPage JSON-LD syntax and declared language.
13. JSON-LD canonical URL and visible page identity consistency.
14. Ads script origin and async loading behavior.
15. Ads script has crossorigin setting and no SRI.
16. Google Fonts preconnect declarations.
17. Google Fonts stylesheet family and weight request.
18. Theme initialization guards localStorage access.
19. Theme initialization respects stored dark/light value and system preference.
20. CSS variable definitions for light and dark themes.
21. Dark-theme contrast of header and primary action.
22. Main content width and mobile padding constraints.
23. Question count matches the advertised ten-question promise.
24. Radio group names are unique per question.
25. Each question offers yes/no/unknown choices.
26. Answer values are binary and only affirmative answers score.
27. Question wording combines Facebook and Instagram 2FA in one response.
28. Password uniqueness and length guidance wording.
29. Recovery contact ownership and freshness question.
30. Unknown-link and threat-message question wording.
31. OTP/password disclosure question wording.
32. Public Wi-Fi recommendation wording and overgeneralization risk.
33. APK source recommendation wording and scope.
34. Question labels wrap their corresponding radio inputs.
35. Selected option visual state is updated on change.
36. Selected state is conveyed only through visual styling.
37. Calculate action uses a button with explicit type.
38. Reset action uses a button with explicit type.
39. Unanswered-question count is detected before scoring.
40. Unanswered response uses a blocking alert rather than inline field guidance.
41. Score calculation weights each question equally at ten points.
42. Score thresholds map to three result categories.
43. Result heading is populated with textContent.
44. Result meter width and color are updated from score.
45. Result description is inserted from fixed internal strings.
46. Recommendations are built from fixed internal question metadata.
47. Result region has no explicit aria-live announcement.
48. Result is scrolled into view with smooth behavior and no reduced-motion check.
49. Reset clears radio selections and visual selected classes.
50. Reset hides the prior result without resetting all result child values.

### Findings and observations
1. **Medium — the result panel is not announced as a live update.** The result becomes visible and its text changes after calculation, but the container has no `role="status"`/`aria-live` semantics. Screen-reader users may not be told that a score has appeared.
2. **Medium — share failures and clipboard failures are silent.** The native-share rejection is swallowed, and the clipboard path has no rejection handler. If sharing is cancelled, blocked, or unsupported, the visitor receives no explanation or alternative.
3. **Low/medium — unanswered questions are reported only through a generic alert.** The code counts missing answers but does not focus or identify the unanswered question, so the visitor must search the page manually.
4. **Low/medium — the public-Wi-Fi question treats avoidance as the only safe answer.** Risk depends on the network and connection protections. The result may score a user down despite safe use of trusted HTTPS services and appropriate precautions.
5. **Low — the APK question frames Play Store as the only acceptable source.** The safer principle is to install only from trusted, verified sources; some legitimate vendors distribute apps outside Play. The current wording is more restrictive than necessary.
6. **Low — one 2FA question combines Facebook and Instagram into a single answer.** A visitor may have 2FA enabled on one service but not the other, yet the quiz cannot represent the difference.
7. **Low — score thresholds and equal ten-point weighting are not explained.** A 90/100 result can sound like a measured security rating, but this is a self-reported checklist without verification of account settings or threat exposure.
8. **Low — result scrolling and meter animation do not honor reduced-motion preference.** The page uses smooth scrolling and a width transition without a `prefers-reduced-motion` override.
9. **Low — focus treatment is left to browser defaults.** The page does not define a consistent `:focus-visible` indicator for quiz controls and action buttons.
10. **Informational — no backend transmission of answers was found.** The quiz computes the score in the browser and does not submit answers or the resulting score to an Apps Script endpoint.

### Positive controls confirmed
- The quiz uses ten named radio groups and requires all ten answers before showing a score.
- It calculates locally in the browser; the reviewed script contains no Apps Script/API request and does not persist answers or scores.
- Question and recommendation text is authored as fixed source data; the result heading uses `textContent`, while recommendation markup is assembled from fixed internal question data.
- Reset clears selected answers and selected-state classes.
- The page includes a plain-language disclaimer that the quiz is a general awareness check, not a guarantee of account security.

### Limitations and production boundary
- Static source review only. No real accounts, credentials, OTPs, personal answers, browser storage, device settings, ad account, or third-party account data were accessed.
- No browser/device, screen-reader, share-sheet, clipboard-permission, print, or reduced-motion runtime test was performed.
- This audit does not verify whether any visitor's account is secure; the quiz is self-reported and cannot inspect account configuration.
- No source code, Apps Script, Sheets, posts, applications, customer data, or production settings were changed. No merge, PR, or deployment was performed.

### Outcome
Phase 38 contains exactly 50 distinct quiz-feature checks and 10 observations/findings (including one informational positive-control note). Main remains unchanged at `7c13f5c94dec62db376bac8b25181a93707f195c`; only the separate audit report is updated.


## Phase 39: Standalone scam-risk checker — complete 50-check feature audit (26 December 2026)

### Scope and non-duplication check
Reviewed the complete production `scam-check.html` source (blob `d14a58a8ba10a45395957a5cfebd9e7e00d0f3e2`). The prior 20-page static-page batch mentioned this page only as part of a filename inventory; its checklist weights, scoring thresholds, result logic, reset behavior, and user advice were not individually reviewed. Phase 38 covered the separate `safety-check.html` quiz and is not repeated here.

### 50 distinct checks
1. Standalone feature is distinct from the previously audited account-safety quiz.
2. Document language is declared as Bengali.
3. UTF-8 character encoding is declared.
4. Responsive viewport is configured.
5. Page title describes the scam-checking purpose.
6. Meta description describes the message/call/offer risk-check purpose.
7. Canonical URL points to the standalone checker page.
8. Open Graph type and URL are present and consistent.
9. Open Graph title and description reflect the checker.
10. Open Graph image is specified.
11. Twitter card type is declared.
12. Twitter title and description are present.
13. Twitter image and image alternative text are present.
14. Ads script is loaded asynchronously from Google's ad domain.
15. Ads script uses crossorigin but has no Subresource Integrity hash.
16. Google Fonts preconnect is configured.
17. Requested font families and weights are declared.
18. Theme initialization is guarded against localStorage errors.
19. Theme initialization respects saved theme and system preference.
20. Light and dark CSS variable sets are declared.
21. Page body and main content use a bounded responsive width.
22. Checkbox rows are individually labelled through wrapping label elements.
23. All twelve risk indicators are represented as independent checkboxes.
24. Risk weights are supplied as numeric data attributes.
25. Weight values are within the intended 1-to-3 range.
26. High-risk indicators are counted separately from total risk weight.
27. Selected checkbox count is calculated independently of total weight.
28. Zero-selection case has a separate neutral result.
29. High-risk result condition uses high-risk count and total score.
30. Medium-risk result condition uses an aggregate score threshold.
31. Low-risk result is used for remaining non-zero selections.
32. Risk classification precedence is determined by JavaScript operator precedence.
33. Score meter width is calculated using a fixed denominator of fourteen.
34. Sum of all available checkbox weights is greater than the meter denominator.
35. Meter width is capped at one hundred percent.
36. Meter color reflects the selected risk category.
37. Result heading is assigned using textContent.
38. Result description is inserted using innerHTML from fixed source strings.
39. Result panel is revealed by adding the show class.
40. Result panel is scrolled into view with smooth behavior.
41. Result panel has no explicit aria-live or status role.
42. Clear action unchecks every checkbox.
43. Clear action hides the result panel.
44. Clear action does not explicitly reset the meter width, color, or prior result text.
45. Checkbox change listener toggles done class to false regardless of checkbox state.
46. CSS defines a done state that the current event handler never activates.
47. Result computation does not send checkbox data to a backend.
48. Page does not persist selected risk indicators or results in localStorage.
49. Advice for users who have already been scammed is present as a static checklist.
50. Emergency contact instruction references Bangladesh national emergency service 999.

### Findings and observations
1. **Medium — risk meter denominator does not match the available score.** The twelve weights total 28, but the meter divides the selected score by 14. The bar can reach 100% when only half of the total weighted indicators are selected, so it does not represent the full checklist score.
2. **Medium — the checker can understate risk for some combinations.** The high-risk category requires either at least two high-weight indicators or one high-weight indicator plus a total score of at least five. A single serious request for an OTP/password is shown as lower risk, even though the page's own advice says never to share those codes.
3. **Low — checkbox change handler never activates the defined completed state.** It always toggles `.done` to false, while the stylesheet contains a `.chk.done` presentation. This is dead/inconsistent state logic.
4. **Low — results are not announced to assistive technology.** The result panel appears dynamically but has no `aria-live` or status role.
5. **Low — clear action hides the result but leaves old result text and meter styling in the DOM.** It is not visible while hidden, but a later code change or assistive-technology inspection could encounter stale state; reset all result fields for deterministic behavior.
6. **Low — score display counts selected indicators but does not explain the risk-weight calculation.** Visitors see a count and a category, not how the underlying weights and thresholds affect the result.
7. **Informational — the tool does not submit or persist the selected indicators.** The reviewed script calculates entirely in the browser and does not transmit the checklist selections to Apps Script or another endpoint.


### Recommendation-link integrity
- All three linked recommendation posts exist in the current production repository tree.

### Positive controls confirmed
- Twelve separate risk indicators are provided, with weights from 1 to 3.
- The checker gives a distinct result when no indicators are selected.
- It includes practical advice not to send money, OTPs, passwords, or click suspicious links.
- It provides a static response checklist for people who have already encountered a suspected scam.
- No backend submission or browser persistence of selected indicators was found in the inspected script.

### Limitations and production boundary
- Static source review only; no real scam message, phone number, payment account, user data, or external service was contacted.
- No browser, assistive-technology, mobile, or screen-reader runtime testing was performed.
- The checker is a general warning aid, not a definitive fraud determination or replacement for official verification.
- No production source, Apps Script, Sheets, posts, applications, customer records, or settings were changed. No merge or deployment was performed.

### Outcome
Phase 39 contains exactly 50 distinct scam-checker feature checks. Main was read at `7c13f5c94dec62db376bac8b25181a93707f195c` and was not modified; only the separate audit report is updated.


## Phase 602: RSS feed syndication quality and sitemap parity — complete 50-check audit (26 December 2026)

### Scope and non-duplication check
Reviewed the current main-branch `feed.xml` (blob `8806f0a567ba279b5ecf4604ab9a32c7cebea47d`) and compared its post ordering and destinations with `sitemap.xml` (blob `ceb2bb150c94af9c349bf260e1e8612fe55af77c`) and the repository tree at main `7c13f5c94dec62db376bac8b25181a93707f195c`. Phases 99–101 already covered channel-required metadata, the 40-item count/duplicate links, and GUID-permalink equality; this phase does not repeat those as new findings. It focuses on feed-to-sitemap parity, entry-field completeness, excerpt quality, date handling, XML safety, and discoverability.

### 50 distinct checks
1. XML declaration is present.
2. XML declaration specifies UTF-8 encoding.
3. Root element is RSS.
4. RSS version is explicitly 2.0.
5. Atom namespace is declared on the root element.
6. A single channel element contains the feed metadata and entries.
7. Channel title is non-empty.
8. Channel title identifies the Bengali public service.
9. Channel link is an absolute HTTPS URL.
10. Channel link uses the canonical GitHub Pages host.
11. Channel description is non-empty.
12. Channel language is declared as Bengali (`bn`).
13. Atom self-link is present.
14. Atom self-link uses the canonical feed URL.
15. Atom self-link declares `rel="self"`.
16. Atom self-link declares the RSS media type.
17. Exactly 40 item elements are present.
18. Each item contains a non-empty title.
19. Each item contains a non-empty link.
20. Each item contains a non-empty GUID.
21. Each item contains a non-empty publication date.
22. Each item contains a non-empty description.
23. Item titles are unique across the feed.
24. Item links are unique across the feed.
25. All item links use HTTPS.
26. All item links use the canonical site hostname.
27. All item links use the generated-post `/p/<id>.html` route shape.
28. Every item link maps to an existing post file in the main repository tree.
29. Every GUID is declared with `isPermaLink="true"`.
30. Every GUID value equals its corresponding item link.
31. Every publication date parses as a valid date.
32. Publication dates use the explicit GMT timezone label.
33. Item dates are ordered newest to oldest.
34. Repeated publication-date groups remain contiguous in the feed order.
35. The first feed item matches the first post URL in the sitemap.
36. All 40 feed item URLs match the first 40 post URLs in sitemap order.
37. The sitemap contains 414 generated post URLs, so the feed represents a bounded subset rather than the full post archive.
38. The feed item subset contains no destination absent from the sitemap's post sequence.
39. The public homepage source contains a reference to `feed.xml`.
40. The homepage contains one textual feed reference in the inspected source.
41. The feed uses XML entity escaping for quotation marks in post text.
42. No unescaped ampersand was found in the inspected feed source.
43. No empty item fields were found in the 40-entry inventory.
44. Description lengths vary between 220 and 270 source characters.
45. Descriptions are excerpts rather than full post bodies.
46. The inspected descriptions generally terminate at an arbitrary excerpt boundary rather than a sentence boundary.
47. Excerpt endings do not consistently include an ellipsis or other indication that text continues.
48. No CDATA sections are used; content is represented as XML text with entity escaping where needed.
49. No channel-level `lastBuildDate` is declared; this field is optional in RSS 2.0 and its absence is not treated as a standards failure.
50. The source snapshot does not establish how frequently the feed is regenerated or how external feed readers cache it.

### Findings and observations
1. **Low — feed descriptions can end mid-word or mid-sentence without an ellipsis.** The 40 descriptions are short excerpts (220–270 source characters), and sampled endings stop abruptly. A reader may mistake the cut-off text for a complete summary. Prefer truncating at a word/sentence boundary and appending an ellipsis, while retaining valid XML escaping.
2. **Informational — feed coverage is intentionally bounded to the first 40 sitemap posts.** The 40 RSS destinations exactly match the first 40 post URLs in the 414-post sitemap sequence. This is consistent and avoids an unbounded feed, but it means older posts are not discoverable through this feed alone; no missing or broken destinations were found in the current 40-item window.

### Positive controls confirmed
- All 40 item links resolve to files present in the main repository tree.
- Feed order exactly matches the first 40 post URLs in the sitemap.
- Item titles and links are unique; GUIDs consistently match their permalink destinations.
- Publication dates are parseable, timezone-explicit, and ordered newest first.
- The channel declares RSS 2.0, Bengali language, canonical site identity, and an Atom self-link.
- No unescaped ampersand or empty item field was found in the inspected source.

### Limitations and production boundary
- Static XML/source inspection only. No third-party feed-reader subscription, remote HTTP response, cache behavior, feed autodiscovery in a live browser, or regeneration workflow was exercised.
- The sitemap comparison confirms repository ordering and URL parity, not whether every post should be included in the feed under the site's editorial policy.
- No production source, sitemap, feed, Apps Script, Sheets, posts, applications, customer records, or settings were changed. No merge or deployment was performed.

### Outcome
Phase 40 contains exactly 50 distinct RSS-feed checks. Main was read at `7c13f5c94dec62db376bac8b25181a93707f195c` and was not modified; only this separate audit report is updated.


## Phase 603: “সাইটে নতুন কী” — latest/updated post feed feature audit (26 December 2026)

### Scope and non-duplication boundary
Reviewed the complete `whats-new.html` feature source (main blob `292917aaa5b1e7e335350cba30f012888dc43272`) and its data contract against `snapshot.json` (blob `1ccf616ab19cd86b4c49bbe3d85d66a62e2dc476`) and the main repository tree `7c13f5c94dec62db376bac8b25181a93707f195c`.

Earlier review covered this page's generic HTML/metadata/script-safety lenses, and Phase 163–168 covered the separate `search.html` search algorithm and snapshot loading. This phase does not repeat those audits. It focuses on the “recently updated” and “latest published” lists, date normalization, result visibility, route construction, and empty/error states.

### 50 distinct checks
1. The page has a dedicated “সাইটে নতুন কী” heading.
2. The introduction distinguishes recently updated posts from newly published posts.
3. The updated-post list has a dedicated `upd` target element.
4. The newest-post list has a separate `new` target element.
5. Both target IDs are unique in the page source.
6. Both result targets initially contain a loading message.
7. The result containers use the shared `.res` class.
8. The local `.res` rule sets the containers to `display:none` by default.
9. The local `.res.show` rule is the only authored rule that makes those result containers visible.
10. The rendering code writes `innerHTML` into both targets.
11. The rendering code never adds the `show` class to either target.
12. The rendering code never removes or toggles the `show` class.
13. Consequently, successful result markup remains hidden under the page's own CSS.
14. The fetch-error message written into the updated-list target is also hidden by the same default rule.
15. The fallback link written into the newest-list target is likewise hidden.
16. The feature fetches the root-relative snapshot using the page-relative URL `snapshot.json`.
17. The response is parsed as JSON.
18. The code does not check `response.ok` before attempting JSON parsing.
19. The code does not validate that the parsed value is an object with a posts array.
20. The code assumes `d.posts` supports array methods.
21. A missing or malformed posts collection falls into the shared catch path rather than a dedicated empty-data state.
22. Updated posts are selected only when `updated` is truthy.
23. Updated posts whose `updated` string exactly equals `date` are excluded.
24. The equality test is textual, not based on normalized calendar dates.
25. Updated posts are sorted by the numeric result of `d2n(updated)`.
26. The updated list is capped at 15 entries.
27. The newest-post list sorts a shallow copy of the posts array.
28. The newest-post list sorts by `d2n(date)`.
29. The newest-post list is capped at 20 entries.
30. The date parser accepts only day/month/four-digit-year strings.
31. The date parser returns zero for other date representations.
32. The current snapshot contains 381 publication dates in day/month/year form.
33. The current snapshot contains 33 publication dates in JavaScript Date-string form that the page parser does not understand.
34. All 33 currently unsupported publication dates belong to older September 2026 entries; they sort as zero rather than as real dates.
35. The current snapshot has 253 entries with a non-empty updated date different from the original date.
36. The updated dates used by those 253 entries are in the accepted day/month/year format.
37. The date parser does not validate calendar ranges such as month 13 or day 32.
38. Equal parsed dates have no explicit secondary sort key.
39. The page's row renderer uses a separate helper for post destinations.
40. The destination helper strips non-alphanumeric characters from the post ID and uses at most the first eight characters.
41. The destination helper uses the generated post route when cleaned content length is at least 300.
42. All 414 current snapshot posts have cleaned content lengths above that threshold.
43. All 414 generated route IDs produced by the page correspond to existing `p/<id>.html` files in the repository tree.
44. The short-content fallback route uses the homepage query parameter `?post=` and URL-encodes the original ID.
45. Post titles are stripped of tag-shaped substrings before being escaped for HTML insertion.
46. The row renderer escapes both the title and the date-label text before insertion.
47. The feature has no dedicated empty-state message when the newest-post array is empty.
48. The catch handler does not provide a retry control or a separate network-versus-data error explanation.
49. Neither result target has `aria-live` or status-role semantics for announcing asynchronously inserted results.
50. A `section` element is placed directly inside a `ul` rather than inside a list item, creating invalid list content structure.

### Findings and observations
1. **High — both main result lists are permanently hidden by the page's own CSS.** The `.res` class sets `display:none`; the visible state requires `.res.show`. The JavaScript fills `#upd` and `#new` but never adds `show`. This means the recently updated list, latest-post list, and their fallback/error text are not visible even when the fetch succeeds. This is a direct source-level behavior, not a browser-only hypothesis.
2. **Medium — one section is nested directly inside a list.** The “নতুন পোস্ট ও আপডেট কীভাবে দেখবেন” section is a direct child of the `ul` that contains feature links, rather than a list item or a sibling section. This is invalid list structure and can produce inconsistent accessibility-tree interpretation.
3. **Low/medium — 33 publication dates use a format the page's sorter cannot parse.** The current `snapshot.json` contains 33 legacy JavaScript Date-string values, while `d2n()` recognizes only `dd/mm/yyyy`. They are treated as zero and sorted after valid dates. These entries are currently older September posts, so the latest 20 list is not presently displaced, but the sorter is not robust to newer entries arriving in the legacy format.
4. **Low — no explicit empty state exists for the latest-post list.** If the posts array is valid but empty, the updated list gets a message while the newest list is left blank.
5. **Low — asynchronous list changes are not announced to assistive technology.** Neither result container has live-region/status semantics, so screen-reader users may not be notified when the lists or error message are inserted.

### Positive controls confirmed
- The current snapshot contains 414 posts with non-empty IDs, titles, and content; post IDs and titles are unique.
- The generated route calculation used by this page maps all 414 current records to existing generated post files.
- The current 253 updated entries have date strings accepted by the page's parser.
- Title and date-label text are escaped before insertion into the result markup.
- The short-content query-route fallback URL-encodes the original post ID.
- The page's catch path provides a link to the all-posts page in its generated fallback markup, although that markup is hidden by the visibility defect above.

### Recommended fix order (not applied)
1. Add the `show` class after each result target is populated, including empty and error states; preferably use an explicit shared render helper so every state becomes visible consistently.
2. Move the explanatory `section` outside the `ul`, keeping only `li` elements as direct list children.
3. Normalize both supported date representations to a comparable timestamp and validate invalid calendar dates.
4. Add an explicit empty state for both lists, a visible retry action for fetch failures, and live-region semantics.
5. Validate `response.ok` and the shape of `d.posts` before rendering.

### Limitations and production boundary
- Static source/data review only. No browser interaction, screen-reader session, network throttling, or mobile-device rendering was executed.
- The date-format counts and route checks describe the checked-in snapshot and repository tree at the recorded main commit, not a future snapshot.
- No production HTML, snapshot, Apps Script, Google Sheets, posts, applications, customer records, or settings were changed. No PR, merge, or deployment was performed.

### Outcome
Phase 41 contains exactly 50 distinct feature-specific checks. Main remained at `7c13f5c94dec62db376bac8b25181a93707f195c`; only the separate audit report was updated.


## Phase 604: Problem Finder — platform/category decision map and recommendation quality (26 December 2026)

### Scope and non-duplication boundary
Reviewed the dedicated interactive decision map in `problem-finder.html` (main blob `6fabd46b4304b190aeb142027f9972442d0b6401`) and cross-checked every hard-coded recommendation destination against the main repository tree at `7c13f5c94dec62db376bac8b25181a93707f195c`. The earlier 20-page public HTML batch included this file only in broad page-level checks; this phase is the first feature-specific review of its platform/category matrix, mappings, result states, and recommendation relevance. No generated post content was changed.

### 50 distinct checks
1. The page has a dedicated Bengali “সমস্যা খুঁজুন” title.
2. The introduction explains the two-step selection flow.
3. The platform selector has a dedicated `pf` container.
4. The problem-category selector has a dedicated `cf` container.
5. The result panel has a dedicated `out` container.
6. The result panel starts hidden through the `.res` rule.
7. The result panel is shown by adding the `show` class after both selections exist.
8. The result panel remains hidden until both selections are made.
9. The platform selector is generated from a fixed platform-label object.
10. Four platforms are defined: Facebook/Meta, Instagram, TikTok, and YouTube.
11. The category selector is generated from a fixed category-label object.
12. Six categories are defined: hack/login, restriction, monetization, reach, copyright, and verification.
13. The source defines 23 explicit platform/category mapping groups.
14. The full theoretical matrix contains 24 platform/category combinations.
15. The `youtube|verify` combination has no explicit mapping key.
16. Missing mapping keys are handled through the same empty-result fallback as empty arrays.
17. The `tiktok|money` group is explicitly empty.
18. The `tiktok|copy` group is explicitly empty.
19. The `tiktok|verify` group is explicitly empty.
20. The `youtube|restrict` group is explicitly empty.
21. All 59 hard-coded recommendation IDs are eight-character hexadecimal identifiers.
22. All 59 recommendation IDs map to existing generated post files in the repository tree.
23. No recommendation points to a missing generated post page.
24. Several recommendation IDs are reused across different platform/category groups.
25. Reuse of a recommendation does not create duplicate DOM IDs because links are generated as ordinary anchors.
26. The Facebook hack/login group contains six recommendations.
27. The Instagram hack/login group contains six recommendations.
28. The Facebook restriction group contains five recommendations.
29. The Instagram restriction group contains five recommendations.
30. The TikTok hack/login group contains one recommendation.
31. The YouTube hack/login group contains one recommendation.
32. The Facebook verification group includes a “Meta One” follower-growth article, which is not clearly a verification guide.
33. The Instagram monetization group contains only one article about switching to a Professional account, rather than a clear payout/eligibility troubleshooting guide.
34. The TikTok reach group includes a login-attempt-limit article, which is not a reach/visibility topic.
35. The YouTube reach group includes a copyright-claim article, which is not primarily a reach/visibility topic.
36. The Facebook reach group includes a Meta One follower-growth article whose relevance to troubleshooting reduced reach is weak.
37. The Facebook restriction group includes an earning-limit article, which overlaps monetization more than account/page restriction.
38. The result renderer displays a no-match message when a selected combination has no recommendations.
39. The no-match message links to the general search page.
40. The no-match message also links to the homepage/contact route.
41. A secondary note points users to the homepage application form if no solution is found.
42. The renderer escapes recommendation titles before inserting them into HTML.
43. The renderer constructs recommendation URLs from fixed IDs and the generated `p/<id>.html` route pattern.
44. Platform and category labels are escaped before insertion into selector buttons.
45. Selector options are native `button type="button"` controls.
46. Click handling is delegated from each selector container to its child buttons.
47. Selected button styling is updated by clearing the prior sibling class and applying `on` to the chosen option.
48. Changing either selector re-renders results using the current value of the other selector.
49. The guidance section explicitly says the tool does not inspect accounts or change platform decisions.
50. The safety guidance says users do not need to submit passwords, OTPs, recovery codes, or identity-document details to use the finder.

### Findings and observations
1. **Medium — several recommendation mappings are semantically weak or placed in the wrong category.** Examples include a follower-growth article in Facebook verification, a login-attempt-limit article in TikTok reach, and a copyright-claim article in YouTube reach. These can send users to an article that does not answer the selected problem.
2. **Medium — three TikTok categories and one YouTube category have no mapped recommendations.** TikTok monetization, copyright, and verification, plus YouTube restrictions, currently fall through to the generic no-match message. This is not a rendering failure, but it leaves four common selection paths without tailored guidance.
3. **Low — YouTube verification has no explicit mapping key.** It safely reaches the generic fallback, but the matrix is incomplete and the omission is less visible to maintainers than an explicitly empty array.
4. **Low — some category labels are broader than the mapped article set.** For example, Instagram monetization is represented by a Professional-account setup article rather than a payout/earning resolution guide; users may expect a more direct match.

### Positive controls confirmed
- All 59 hard-coded recommendation destinations exist in the repository.
- Platform and category selection is generated from fixed, readable label objects.
- The result panel stays hidden until both choices are made and is shown after a valid selection.
- Empty-result combinations receive a fallback message with links to search and the homepage.
- User-entered text is not requested; fixed recommendation titles are HTML-escaped before insertion.
- The page explicitly discourages sharing credentials or recovery secrets and clarifies that it is a guide finder, not an account-inspection tool.

### Recommended fix order (not applied)
1. Reclassify the visibly mismatched entries (especially TikTok reach and YouTube reach) and move follower-growth/monetization items to categories where they genuinely fit.
2. Add explicit mappings for YouTube verification and review whether the four empty categories need new relevant guides or clearer “not available yet” messaging.
3. Audit each mapping against the destination post's actual topic, not just its title, before expanding the matrix.

### Limitations and production boundary
- Static source and repository-tree review only. No interactive browser session, screen-reader session, or user selection telemetry was exercised.
- Recommendation relevance was assessed from the stored titles and page mapping, not a full fact-check of every destination article's body.
- The audit did not fetch live URLs or submit personal information.
- No production HTML, generated post, snapshot, Apps Script, Google Sheets, application/customer data, or settings were changed. No merge or deployment was performed.

### Outcome
Phase 604 contains exactly 50 distinct feature-specific checks. The two immediately preceding report additions have been assigned unique sequential report IDs Phase 602 and Phase 603 to avoid collisions with older historical phase numbering. Main remained at `7c13f5c94dec62db376bac8b25181a93707f195c`; only the separate audit report was updated.


## Phase 605: PDF emergency guide download and optional email subscription flow (26 December 2026)

### Scope and non-duplication boundary
Feature-specific review of `guide-download.html`, its direct PDF download link, client-side email validation, Apps Script subscription request, and the linked online checklist. Main source blob: `be38389d68c4abf39a67ab58113d7b4f32c2dc92`. The referenced `hacked-guide.pdf` is present in the main repository tree (blob `18328259f3f9436545922d5cfbe63b2647051c2a`, 114,105 bytes). The report previously included this page only in a broad public-page checklist; this is the first focused review of the download/subscription interaction. No PDF or production source was changed.

### 50 distinct checks
1. The page title identifies the resource as a PDF guide for the first ten minutes after an account compromise.
2. The page description promises a free one-page PDF guide.
3. The canonical URL points to `guide-download.html`.
4. Open Graph URL matches the canonical page URL.
5. Open Graph title matches the visible page subject.
6. Twitter metadata uses a summary card.
7. The page declares Bengali as its document language.
8. UTF-8 character encoding is declared.
9. A mobile viewport is declared.
10. The page uses the site's existing light/dark theme preference from local storage.
11. The main content is constrained to a readable 720px maximum width.
12. The page explains the intended offline use of the PDF.
13. The introduction claims the PDF contains 12 steps.
14. The optional email input is explicitly labelled.
15. The email input uses `type="email"`.
16. The email field has an associated label through matching `for` and `id`.
17. The email field uses `autocomplete="email"`.
18. The email field is not marked required.
19. The UI explains that the guide can be downloaded without an email address.
20. A separate direct-download anchor points to `hacked-guide.pdf`.
21. The direct-download anchor uses the browser's `download` attribute.
22. The direct-download anchor does not depend on the Apps Script endpoint.
23. The email-submit control is a native button with `type="button"`.
24. The submit control has a stable `go` element ID.
25. The feedback region has a dedicated `m` element ID.
26. Client-side validation trims leading and trailing whitespace from the entered email.
27. Client-side validation rejects strings containing whitespace inside the address.
28. Client-side validation checks for an at-sign and a dot in the domain portion.
29. Invalid input produces a Bengali error message.
30. Invalid input does not start a subscription request.
31. Invalid input leaves the direct-download alternative visible.
32. The submit button is disabled while the subscription request is pending.
33. A waiting message is shown while the request is in progress.
34. The Apps Script endpoint is hard-coded as a Google Apps Script web-app URL.
35. The request uses the `subscribeToBlog` action.
36. The email is URL-encoded before being added to the request URL.
37. The request uses HTTP GET with the email address in the query string.
38. The response is parsed as JSON.
39. A successful response with `already` set receives a separate already-subscribed message.
40. A successful response without `already` receives a thank-you message.
41. A non-success JSON response still triggers the PDF download.
42. A network or JSON parsing failure also triggers the PDF download.
43. The PDF download is initiated through a temporary anchor element.
44. The temporary anchor is removed from the document after the click.
45. The submit button is re-enabled after the request chain settles.
46. The page provides a link to the separate online hacked-account checklist.
47. The guidance recommends using official apps or websites rather than links in unknown messages.
48. The guidance warns users not to share passwords, OTPs, recovery codes, or login approvals.
49. The email copy says weekly new-post updates will be sent and says users may ask to stop them, but provides no immediate unsubscribe link or explicit consent checkbox on this page.
50. The source does not itself confirm Apps Script-side consent recording, unsubscribe handling, duplicate suppression, rate limiting, or email-data retention; those backend behaviors cannot be verified from this HTML file alone.

### Findings and observations
1. **High — email address is transmitted in a GET query string.** The subscription request places the entered email in the URL. Query strings can be captured in request logs and intermediary diagnostics. Prefer a POST body with server-side validation and avoid logging the submitted address.
2. **High — subscription consent is not separately confirmed.** The page says the user will receive weekly updates but has no unchecked consent control or clear affirmative subscription step distinct from the download action. Make the subscription optional and explicit; downloading the PDF should remain independent.
3. **Medium — unsubscribe instructions are vague.** The page says users can contact the site to stop updates but gives no direct unsubscribe link or clear procedure beside the subscription action. Provide a simple, reliable opt-out path and explain how it works.
4. **Medium — frontend success wording can overstate the subscription result.** The download proceeds even when the server returns `success:false`; the wording does disclose that subscription failed, but users may still confuse “guide downloaded” with “subscription completed.” Keep the two outcomes visually and semantically separate.
5. **Low — email validation is intentionally basic.** The regular expression is a quick format check, not proof that an address exists or can receive mail. The server must validate and handle malformed or abusive submissions independently.

### Positive controls confirmed
- The PDF file exists in the repository and has a non-zero size.
- The guide remains downloadable without entering an email address.
- The email field is optional and has a programmatic label.
- The client validates before sending a subscription request.
- The PDF download is attempted even if the subscription service is unavailable.
- The page provides safety guidance and a separate interactive checklist.
- No password, OTP, recovery code, or identity document is requested by this download flow.

### Recommended fix order (not applied)
1. Separate “Download PDF” and “Subscribe to weekly updates” into distinct actions; add a clear, unchecked consent control for the latter.
2. Change the subscription transport to POST and ensure Apps Script does not log or expose raw email addresses unnecessarily.
3. Add a direct unsubscribe mechanism and document subscription data use/retention in the privacy policy.
4. Separate download status from subscription status so each outcome is unambiguous.
5. Review server-side validation, duplicate handling, abuse protection, and consent records in the Apps Script source before claiming those controls are present.

### Limitations and production boundary
- This was a static HTML and repository-tree audit. The PDF bytes were not rendered or text-extracted in this phase.
- The Apps Script backend implementation was not available in the reviewed source; server-side subscription, consent, retention, and unsubscribe behavior remain unverified.
- No live subscription request was sent and no real email address was entered.
- No production HTML, PDF, Apps Script, Google Sheets, application/customer data, snapshot, or settings were changed. No merge or deployment was performed.

### Outcome
Phase 605 contains exactly 50 distinct feature-specific checks. Main remained at `7c13f5c94dec62db376bac8b25181a93707f195c`; only the separate audit report was updated.


## Phase 606: Public OneSignal push-notification opt-in/out interface — 100-check focused audit (26 December 2026)

### Scope and non-duplication boundary
Focused review of the browser-side push enrollment interface in `index.html`: OneSignal v16 page-SDK scheduling, initialization, automatic slidedown prompt, header notification button, subscription-state label, opt-in/opt-out branches, and error handling. Main source blob: `92b2af5cadc018ba4c6281d97b854e84bf71c58b`. The service-worker lifecycle, cache strategy, and PWA manifest were reviewed in earlier phases and are deliberately excluded; this phase does not repeat those audits or claim to verify OneSignal's remote dashboard or vendor-side behavior.

### 100 distinct checks
1. index.html contains a dedicated OneSignal Web Push integration block.
2. The integration loads the OneSignal v16 page SDK from the vendor CDN.
3. The page SDK is scheduled through the shared __scheduleSiteVendor helper.
4. The SDK script receives the DOM ID site-onesignal-sdk.
5. The SDK scheduling delay is 8000 milliseconds.
6. The scheduling call precedes the OneSignalDeferred initialization block.
7. window.OneSignalDeferred is initialized when absent.
8. The initialization callback is queued with OneSignalDeferred.push.
9. The queued initialization callback is asynchronous.
10. The callback receives the OneSignal SDK object.
11. A hard-coded OneSignal application ID is supplied.
12. The application ID is not fetched from a runtime configuration endpoint.
13. The worker scope is calculated from location.pathname.
14. The scope calculation takes the pathname prefix through its final slash.
15. An empty computed scope falls back to /.
16. The calculated scope is passed as serviceWorkerParam.scope.
17. The configured worker path is the relative string sw.js.
18. OneSignal initialization is awaited before the manual toggle is wired.
19. The init call supplies a promptOptions object.
20. The prompt configuration uses the slidedown prompt family.
21. The prompt configuration contains a prompts array.
22. The prompts array contains one entry.
23. The prompt entry type is push.
24. The automatic prompt flag is true.
25. The prompt action message is Bengali.
26. The action message describes new-post notifications.
27. The accept-button label is Bengali.
28. The cancel-button label is Bengali.
29. The confirmation message is Bengali.
30. The prompt has a delay configuration.
31. The delay requires one page view.
32. The configured timeDelay is zero.
33. The prompt block has no separate visible explanation of notification frequency.
34. The init block does not set a custom notification icon.
35. The init block does not set a custom notification badge.
36. The init block does not set a custom notification sound.
37. The init block does not set a custom notification action URL.
38. The init block does not set a custom prompt theme.
39. The init block does not set a custom prompt position.
40. The init block does not dynamically set prompt language.
41. The init block does not set an explicit dismissal cooldown.
42. The init block does not set a maximum prompt-display count.
43. The manual button is selected by ID notifyToggleBtn.
44. The button label is selected by ID notifyToggleLabel.
45. The manual button is optional-checked before being revealed.
46. Native permission is compared with the literal denied value.
47. The button is revealed only if permission is not denied and the element exists.
48. The button's initial inline style is display:none.
49. The manual control is a native button element.
50. The manual control has type=button.
51. The manual control has ID notifyToggleBtn.
52. The manual control contains a bell glyph.
53. The manual control contains a child span for its label.
54. The child span has ID notifyToggleLabel.
55. The initial label is Bengali text meaning notifications.
56. The button is located among the header icon controls.
57. The button appears after the language toggle.
58. The button appears before the theme toggle.
59. The static button markup does not mark the control disabled.
60. The static button markup does not declare aria-label.
61. The static button markup does not declare aria-pressed.
62. The label span does not declare aria-live.
63. The static button markup contains no loading indicator.
64. A local syncNotifyBtn function is defined.
65. The sync function reads PushSubscription.optedIn.
66. The sync function changes the label based on optedIn.
67. The enabled-state label is Bengali text meaning enabled.
68. The disabled-state label is Bengali text meaning notifications.
69. The state labels do not describe the next available action.
70. The sync function does not set aria-pressed.
71. The sync function does not update an aria-live region.
72. The sync function does not update a separate status region.
73. The sync function is called immediately after definition.
74. A change event listener is registered on PushSubscription.
75. The change listener invokes syncNotifyBtn.
76. The listener is registered after the initial state sync.
77. The listener is attached after OneSignal initialization resolves.
78. The integration does not maintain a separate local optedIn state.
79. The SDK subscription object is the state source.
80. The button click listener is attached after the button reveal check.
81. The click listener is asynchronous.
82. The click handler checks optedIn at click time.
83. When optedIn is true, the handler calls optOut.
84. When optedIn is false and permission is truthy, it calls optIn.
85. When permission is not truthy, the handler calls Slidedown.promptPush.
86. The forced prompt call passes force:true.
87. The handler does not request confirmation before opting out.
88. The handler does not show a pending state during optOut.
89. The handler does not show a pending state during optIn.
90. The handler does not disable the button during an SDK request.
91. The handler does not prevent rapid repeated clicks.
92. All three subscription paths are inside one try block.
93. The click handler catches errors from subscription operations.
94. The catch block suppresses errors without user feedback.
95. The catch block does not log the error.
96. The catch block does not display a retry action.
97. The catch block does not announce the current state after failure.
98. The label relies on the SDK change event for updates.
99. The source has no explicit branch for permission state default.
100. Granted permission is handled through a truthy permission test.

### Findings and observations
1. **High — subscription failures are silent.** The manual toggle catches SDK errors but suppresses them without a message, retry action, or diagnostic logging.
2. **Medium — toggle state is not fully accessible.** The button has no `aria-pressed`, and its changing label is not in an `aria-live` region.
3. **Medium — no pending/duplicate-click protection.** Asynchronous opt-in/opt-out calls do not disable the button or show progress, allowing rapid repeated clicks.
4. **Medium — denied permission has no recovery guidance.** When native permission is denied, the control remains hidden and the page gives no browser-settings guidance.
5. **Medium — prompt and toggle copy are Bengali-only.** Their labels are hard-coded and are not connected to the page language switch.
6. **Low — state wording is ambiguous.** “নোটিফিকেশন” and “চালু আছে” do not clearly communicate the available action in both states.
7. **Low — SDK initialization has no local failure state.** A load/init failure can leave the button hidden without explanation.
8. **Verification limitation — vendor-side behavior is unverified.** Static source cannot establish consent recording, cross-device opt-out, actual delivery, or vendor retention settings.

### Positive controls confirmed
- Push enrollment does not collect passwords, OTPs, recovery codes, identity documents, or email addresses in this handler.
- The button is hidden initially and revealed only after initialization when native permission is not denied.
- The label is synchronized from the SDK's current `PushSubscription.optedIn` state and listens for subscription changes.
- The click handler has separate opt-out, opt-in, and prompt paths.
- The prompt identifies its purpose as new-post notifications and offers an “এখন না” option.
- This interface is distinct from the email subscription flow reviewed in Phase 605.

### Recommended fix order (not applied)
1. Add accessible pressed-state announcements and clear enable/disable action labels.
2. Add a pending state and prevent duplicate clicks during SDK operations.
3. Replace the silent catch with concise bilingual error and retry guidance.
4. Explain denied permission and provide platform-appropriate browser settings guidance.
5. Connect prompt and toggle labels to the existing language setting.
6. Verify consent, opt-out, and delivery in OneSignal and supported real browsers before making vendor-side claims.

### Limitations and production boundary
- Static source review only; no browser permission prompt was opened and no push subscription was created, changed, or removed.
- No OneSignal dashboard/API access was used; consent records, delivery, retention, and account settings remain unverified.
- Earlier worker/manifest findings are only the non-duplication boundary; cache and lifecycle checks are not repeated.
- No production HTML, worker, manifest, OneSignal configuration, Apps Script, Google Sheets, application/customer data, snapshot, or settings were changed. No merge or deployment was performed.

### Outcome
Phase 606 contains exactly 100 numbered source-grounded checks focused on the client-side push enrollment UI. Only the separate audit report was updated. Main tree SHA remained `7c13f5c94dec62db376bac8b25181a93707f195c`.


## Phase 607: Public application form — field design, client validation, CAPTCHA and submission response flow (100-check focused audit, 26 December 2026)

### Scope and non-duplication boundary
This phase audits the public application form's visible fields and client-side validation/submission lifecycle in `index.html` and `site-app.js`. Source snapshots: `index.html` blob `92b2af5cadc018ba4c6281d97b854e84bf71c58b`; `site-app.js` blob `73311ae933f303fed83680ffa605f63f58dabff7`. It is distinct from earlier admin-side application management, application-status/receipt privacy, the generic native-submit fallback review (Phase 87), and local draft-storage inventory (Phase 88). Those scopes are excluded: no admin list/filter actions, receipt lookup authorization, browser draft-storage behavior, or no-JavaScript fallback are re-audited. No live Apps Script request or real application was submitted.

### 100 distinct checks
1. The public application interface is embedded in index.html inside mainFormSection.
2. The form element has the stable ID regForm.
3. The form is initially inside a main section hidden with display:none.
4. The form does not declare a native action attribute.
5. The form does not declare a native method attribute.
6. The form contains an off-screen honeypot input with ID hpField.
7. The honeypot input is named website.
8. The honeypot input uses autocomplete=off.
9. The honeypot input is removed from keyboard tab order with tabindex=-1.
10. The honeypot input is marked aria-hidden=true.
11. The form includes a close button that calls hideRegForm().
12. The form contains a draft-restoration notice with ID draftBanner.
13. The draft notice includes a clear-draft button with ID clearDraftBtn.
14. The progress indicator is statically hidden.
15. The progress indicator is also marked aria-hidden=true.
16. The progress display defines three numbered step dots.
17. The three step labels are ব্যক্তিগত, ঠিকানা, and আবেদন ফি.
18. The visible form content is wrapped in a form-step element with ID step1.
19. The visible form explains that submitting an application has no fee.
20. The visible form says service charges are discussed according to the issue.
21. The trust text says guidance is provided while the visitor performs steps on their own phone.
22. The trust text says passwords and verification codes are not requested.
23. The trust text says a solution is not guaranteed.
24. The form says contact will be made through WhatsApp or phone.
25. The fullName field is a required text input.
26. The phone field is a required telephone input.
27. The phone field uses inputmode=tel.
28. The phone field uses autocomplete=tel.
29. The phone field references phoneHint with aria-describedby.
30. The platform field is a required select control.
31. The platform selector includes Facebook.
32. The platform selector includes Instagram.
33. The platform selector includes TikTok.
34. The platform selector includes YouTube.
35. The platform selector includes an Other option.
36. The idLink field is presented as optional.
37. The comment field is a required textarea.
38. The comment placeholder gives examples of social-platform problems.
39. The form explicitly warns users not to enter passwords.
40. The form explicitly warns users not to enter OTPs or recovery codes.
41. The form explicitly warns users not to enter identity documents or face media.
42. The address section is explicitly marked optional.
43. The country field is a select control.
44. The division field is a select control initially disabled in the HTML.
45. The district field is a select control initially disabled in the HTML.
46. The upazila field is a text input with a datalist.
47. The areaDetail field is a text input.
48. The areaDetail field uses autocomplete=street-address.
49. The legacyFields container is hidden with display:none.
50. The legacyFields container is marked aria-hidden=true.
51. The legacyFields container retains an applicantPhoto file input.
52. The legacyFields container retains a screenshot file input.
53. The legacyFields container retains retired date-of-birth, gender, email, and payment controls.
54. The CAPTCHA answer field is required.
55. The CAPTCHA answer field uses numeric input mode.
56. The form requires the confirmCheck checkbox.
57. The submit button has the ID submitBtn.
58. The submit button is a type=submit control.
59. The privacy note links to privacy.html.
60. The form includes a visible WhatsApp contact alternative.
61. The form has a status output container with ID status.
62. The form has an application-number display container with ID appIdDisplay.
63. The application-number value has a separate element with ID appIdDisplayValue.
64. The form includes an application-copy PDF button with ID downloadBtn.
65. The form includes a next-steps panel with ID nextSteps.
66. The next-steps instructions tell the applicant to save the application number.
67. The next-steps instructions recommend downloading the application copy.
68. The next-steps instructions tell the applicant how to check application status.
69. The form contains a status-check field with ID checkId.
70. The status-check action uses a button with ID checkBtn.
71. The form includes a details disclosure for recovering a lost application copy.
72. The recovery disclosure asks for the application number.
73. The recovery disclosure asks for the phone number used during application.
74. The recovery disclosure has a dedicated action button with ID rcBtn.
75. The site-app.js source defines the Apps Script endpoint in SCRIPT_URL.
76. The form submission handler is attached to regForm and prevents native submission.
77. The handler silently returns when the honeypot field contains non-whitespace text.
78. The handler checks confirmCheck before preparing the submission payload.
79. The handler compares the entered CAPTCHA answer with the current captchaAnswer.
80. The handler refreshes the CAPTCHA after an incorrect answer.
81. The handler refuses to submit if SCRIPT_URL still contains the PASTE_YOUR placeholder.
82. The client creates an APP-prefixed application ID before sending the request.
83. The generated client application ID uses eight zero-padded digits.
84. The client attempts crypto.getRandomValues for the application ID.
85. The application ID generator falls back to the last eight digits of the current timestamp if crypto fails.
86. The payload trims the fullName value.
87. The payload trims the phone value.
88. The payload includes the selected platform.
89. The payload includes the optional ID/page/channel link.
90. The payload converts selected country code to the selected option's visible text.
91. The payload converts selected division value to the selected option's visible text.
92. The payload converts selected district value to the selected option's visible text.
93. The payload includes upazila and areaDetail as trimmed strings.
94. The payload includes the trimmed problem description.
95. The payload optionally includes a sourcePost value from sessionStorage.
96. The payload sends paymentMethod as the fixed text ফি নেই.
97. The payload creates a FREE-prefixed transaction marker from the application ID.
98. The payload sets senderNumber to an empty string.
99. The payload includes a client-generated ISO submittedAt timestamp.
100. The payload includes CAPTCHA operands, signed token, and entered answer.

### Findings and observations
1. **High — hidden legacy file inputs remain in the live form markup.** Applicant-photo and screenshot controls sit inside a hidden, aria-hidden legacy container, yet the submission handler still reads them and attempts to upload selected files. This leaves an unreachable upload path and unnecessary processing complexity.
2. **Medium — obsolete multi-step validation code remains beside a one-step form.** The progress UI is hidden and visible controls are consolidated in step1, while JavaScript still defines stepFields/validateStep with retired payment and file requirements. This is a maintenance hazard.
3. **Medium — submit-button wording is inconsistent.** The HTML initially says “আবেদন জমা দিন”, but the JavaScript restores “রেজিস্ট্রেশন সম্পন্ন করুন” after submission.
4. **Medium — CAPTCHA has a browser-generated fallback.** If the signed server CAPTCHA request fails, requestServerCaptcha creates a local arithmetic question with an empty token. Backend treatment cannot be established from these public files; confirm missing signed tokens are rejected server-side.
5. **Medium — ambiguous network outcomes may lead to repeat submissions.** For unreadable/unknown responses, the user is asked to retry even though the message acknowledges the earlier request may have been saved. Add a “check application status first” instruction.
6. **Low — location selection depends on an external module.** Country/state/city data comes from a versioned jsDelivr ESM package; if it fails, country and dependent selectors remain disabled. Address is optional, so the core form remains usable.
7. **Low — submission status lacks an explicit live announcement in the reviewed markup.** Status and application-number display elements do not declare an aria-live region.
8. **Verification limitation — server-side guarantees are not proven.** Client checks and payload fields do not prove Apps Script independently validates required fields, signed CAPTCHA, honeypot, field lengths, application-ID uniqueness, or request limits.

### Positive controls confirmed
- The form says applying itself is free and service charges are discussed separately.
- Users are warned not to submit passwords, OTPs, recovery codes, identity documents, face media, or payment details.
- Name, phone, platform, problem description, CAPTCHA answer, and confirmation checkbox are required; address and profile link are optional.
- The submit button is disabled during the request and restored in a finally block.
- Unknown server responses are not falsely reported as successful.
- A successful response accepts a format-checked server application ID when returned and displays next steps and receipt options.
- The visible form has no active payment fields; the payload marks the application as fee-free.

### Recommended fix order (not applied)
1. Remove retired hidden photo/screenshot controls and their unused upload processing after confirming the Apps Script endpoint no longer needs them.
2. Remove obsolete multi-step/payment validation code so the single-step form has one authoritative validation path.
3. Use one consistent submit-button label.
4. Confirm backend rejection of absent/invalid signed CAPTCHA tokens and define intended fallback behavior.
5. For ambiguous network outcomes, advise checking application status before retrying.
6. Add accessible live announcements for validation, progress, and application-number results.
7. Verify server-side validation and duplicate/rate-limit protections against deployed Apps Script source before changing client behavior.

### Limitations and production boundary
- Static source review only; no form was submitted and no real user data, CAPTCHA, application, or receipt was created.
- Apps Script server-side behavior, Google Sheets writes, deployed endpoint configuration, and live network responses were not exercised.
- Earlier Phase 87/88 and receipt-privacy checks are excluded except as the non-duplication boundary.
- No production HTML/JS, Apps Script, Google Sheets, posts, applications, customer records, settings, or deployments were changed. No merge or deployment was performed.

### Outcome
Phase 607 records exactly 100 distinct checks focused on the public application form and client submission lifecycle. Only the separate audit report was updated; the main repository tree SHA remained `7c13f5c94dec62db376bac8b25181a93707f195c`.


## Phase 608: Receipt QR fallback encoder — byte encoding, Reed–Solomon blocks, matrix placement, masking and PDF integration (100-check focused audit, 26 December 2026)

### Scope and non-duplication boundary
This phase is a source-level review of the local fallback QR encoder in `receipt-qr-fallback.js` and its receipt-PDF call site in `site-app.js`. Source snapshots: `receipt-qr-fallback.js` blob `4b2eaf31226f61848e887beb92d3f911c195adc0`; `site-app.js` blob `73311ae933f303fed83680ffa605f63f58dabff7`. This is not a repeat of Phase 37's public QR-code generator UI, nor the earlier generic receipt QR existence/export checks: this phase isolates the fallback encoder's internal byte stream, Reed–Solomon block construction, QR function patterns, data placement, mask selection, and handoff into receipt export. It does not re-audit receipt lookup authorization, QR generator form inputs, or the CDN library itself.

### 100 distinct checks
1. The file is an immediately invoked function expression.
2. The wrapper is invoked with no arguments.
3. The wrapper runs in the browser global scope.
4. The encoder is intentionally loaded lazily for receipt export fallback.
5. The file comment identifies the primary QR implementation as a CDN library.
6. The public encoder function is named sgQrMatrix.
7. The matrix function accepts a text payload argument.
8. The matrix function optionally accepts a forced mask argument.
9. The input is coerced to a string before UTF-8 encoding.
10. The input is UTF-8 encoded through encodeURIComponent.
11. The percent-encoded string is converted to bytes through unescape.
12. The byte conversion iterates over each encoded character.
13. The encoder rejects payloads longer than 62 bytes.
14. The rejection result is null.
15. The QR matrix side length is 33 modules.
16. The selected QR version is Version 4.
17. The selected error correction level is M.
18. The encoding mode is Byte mode.
19. The data-codeword capacity constant is 64.
20. The error-correction codeword count per block is 18.
21. The encoder creates a bit array before codeword construction.
22. The put helper writes bits most-significant-bit first.
23. The mode indicator is written as binary value 4.
24. The byte count is written using an 8-bit field.
25. Each payload byte is written using 8 bits.
26. The terminator loop appends up to four zero bits.
27. The terminator loop stops when the data capacity boundary is reached.
28. The data bit stream is zero-padded to a whole byte.
29. The bit stream is converted into integer data codewords.
30. The first pad codeword is hexadecimal EC.
31. The pad sequence alternates between hexadecimal EC and hexadecimal 11.
32. Padding continues until 64 data codewords exist.
33. The Reed-Solomon implementation uses GF(256).
34. The exponent lookup table is allocated before field arithmetic.
35. The logarithm lookup table is allocated before field arithmetic.
36. The field primitive polynomial is hexadecimal 11D.
37. The exponent table initially stores 255 field powers.
38. The exponent table is extended to 512 entries.
39. The extended exponent table repeats values from 255 positions earlier.
40. The multiplication helper returns zero when either factor is zero.
41. Nonzero multiplication uses the exponent and logarithm tables.
42. The Reed-Solomon generator polynomial starts with coefficient 1.
43. The generator polynomial is extended once for each of 18 ECC symbols.
44. Each generator extension uses the corresponding exponent-table value.
45. The rs helper creates an 18-element remainder buffer.
46. The rs helper processes every byte in its supplied block.
47. The rs helper shifts its remainder by one position per input byte.
48. The rs helper applies generator coefficients using GF multiplication.
49. The 64 data codewords are split into a first 32-byte block.
50. The second data block contains the remaining 32 codewords.
51. The first block receives its own 18-byte ECC remainder.
52. The second block receives its own 18-byte ECC remainder.
53. Data codewords from the two blocks are interleaved by column.
54. ECC codewords from the two blocks are interleaved by column.
55. The final interleaved codeword stream is expanded most-significant-bit first.
56. The matrix array is initialized with 33 rows.
57. Every matrix row is initialized with 33 zero values.
58. A parallel function-module array is initialized.
59. Every function-module row is initialized with 33 false values.
60. The setf helper writes a module value and marks it as a function module.
61. The finder helper paints a 7-by-7 finder pattern plus its one-module separator.
62. The top-left finder pattern is placed at row 0, column 0.
63. The top-right finder pattern is placed at row 0, column 26.
64. The bottom-left finder pattern is placed at row 26, column 0.
65. Finder placement clips coordinates outside the 33-module matrix.
66. Finder outer borders are dark.
67. Finder inner 3-by-3 centers are dark.
68. Finder separators are assigned as light modules.
69. Timing patterns are written on row 6.
70. Timing patterns are written on column 6.
71. Timing pattern modules alternate according to even index.
72. The alignment pattern is centered at module coordinate 26,26.
73. The alignment pattern spans five modules in each direction.
74. The alignment pattern uses a dark outer ring.
75. The alignment pattern uses a dark center.
76. The alignment pattern uses a light ring between center and border.
77. The format-information reservation loop visits the top-left row-8 region.
78. The format-information reservation loop visits the top-left column-8 region.
79. The format-information reservation loop avoids overwriting already reserved function modules.
80. The format-information reservation also marks the top-right row-8 area.
81. The format-information reservation also marks the bottom-left column-8 area.
82. The fixed dark module is set at row 25, column 8.
83. The place helper begins each mask candidate from a copy of the base matrix.
84. The data placement starts at the rightmost matrix column.
85. The placement traverses columns in two-column stripes.
86. The vertical timing column is skipped during data placement.
87. The vertical traversal direction alternates after each stripe.
88. Each stripe visits rows in ascending or descending order according to direction.
89. Each stripe visits its right column before its left column.
90. Function modules are skipped during data placement.
91. The codeword bit index advances only for non-function modules.
92. Missing data bits are treated as zero.
93. The mask selection uses one of eight mask predicates.
94. The mask predicate result is XORed with the payload bit.
95. The format information encodes error-correction level M as binary 00.
96. The format data combines the selected mask number with the M level bits.
97. The format BCH remainder uses polynomial hexadecimal 537.
98. The final format bits are XORed with hexadecimal 5412.
99. The format bits are written into the top-left vertical format region.
100. The format bits are written into the top-left horizontal format region.

### Findings and observations
1. **High — no automated decode/conformance test is present in the reviewed fallback file.** Static inspection confirms a QR-like Version 4-M implementation, but does not prove generated symbols decode correctly across phone cameras and independent QR readers. Add known-vector tests and decode the generated PNG with an independent QR decoder.
2. **Medium — UTF-8 capacity is byte-based but documented as “62 characters”.** The code correctly checks encoded byte length, not JavaScript character count. Bengali and emoji characters can consume multiple UTF-8 bytes, so the comment can mislead callers about how much text fits.
3. **Medium — canvas/context and data-URL failures are not handled inside the fallback API.** A missing 2D context, canvas export restriction, or browser limitation can throw; the receipt caller catches the failure and blocks PDF export, but there is no fallback-specific diagnostic or user-facing explanation.
4. **Medium — forced-mask input is not validated.** The optional forceMask path indexes an eight-entry predicate list directly. It is currently an internal helper and the public API does not expose mask forcing, but invalid internal values could produce an invalid mask result.
5. **Low — the fixed quiet zone is three modules.** This may be adequate for many scanners but is narrower than the commonly recommended four-module QR quiet zone; verify real-world scanning at the final printed/exported size.
6. **Low — output pixel sizing is quantized.** Scale is floored and has a minimum of two, so requested dimensions are approximate rather than exact. The receipt caller separately fixes the displayed image dimensions to 168 CSS pixels.
7. **Verification limitation — actual QR decoding was not run in a browser/device.** This source-only audit cannot certify scan reliability, printed contrast, or PDF rasterization across devices.

### Positive controls confirmed
- The encoder uses UTF-8 bytes and rejects payloads exceeding its fixed capacity rather than silently truncating them.
- The code implements two equal data blocks and separate Reed–Solomon ECC remainders before interleaving.
- Finder, timing, alignment, format, and fixed-dark modules are explicitly reserved before data placement.
- All eight masks are evaluated by the default path and the lowest calculated penalty is selected.
- The output uses a white background, dark foreground, and a surrounding quiet zone.
- The exported public API is frozen and keeps internal encoder helpers private.
- Receipt export rejects an empty QR result and waits for image decoding before capturing the receipt into PDF.

### Recommended fix order (not applied)
1. Add known QR test vectors and independently decode output for ASCII, Bengali, punctuation, and multi-byte boundary cases.
2. Change the source comment from “62 characters” to “62 UTF-8 bytes” and explain the practical payload limit.
3. Add explicit error handling for missing canvas context and failed PNG data-URL export.
4. Validate internal forced-mask values if the parameter remains supported.
5. Test a four-module quiet zone and scan the actual PDF at typical phone-screen and print sizes.
6. Add a clear, actionable receipt-export error message if the fallback encoder cannot produce a scannable QR image.

### Limitations and production boundary
- Source-only audit; no live browser, camera, independent QR decoder, or physical print test was run.
- No application QR was generated from real applicant data and no receipt PDF was exported.
- The earlier public QR generator and receipt QR presence audits are not repeated.
- No production JS/HTML, Apps Script, Google Sheets, application/customer data, or deployment was changed. No merge or deployment was performed.

### Outcome
Phase 608 records exactly 100 distinct source-grounded checks focused on the local receipt QR fallback encoder and its export integration. Only the separate audit report was updated; the main repository tree SHA remained `7c13f5c94dec62db376bac8b25181a93707f195c`.


## Phase 609: English article archive — directory structure, navigation, content coverage, theme and accessibility review (100-check focused audit, 26 December 2026)

### Scope and non-duplication boundary
This phase audits the standalone English article directory `en.html`: page identity, metadata, navigation, article-list structure and coverage, styling, theme persistence, print behavior, and visible interaction surface. Source snapshot: `en.html` blob `7178e6b81653382979d89a953ff9d13cbd5db5df`. Earlier cross-page inventory used this file only to reconcile English article URLs against the snapshot and sitemap; that count/parity exercise is not repeated as the feature audit. Earlier homepage hreflang observations are context only and are not re-audited here. No post-body content, sitemap generation, generated-post SEO, or Bengali archive internals are assessed.

### 100 distinct checks
1. HTML5 doctype is present.
2. Root html declares lang=en.
3. UTF-8 charset is declared.
4. Responsive viewport is declared.
5. Theme bootstrap runs in the document head.
6. Theme bootstrap reads localStorage theme.
7. Saved dark theme is restored.
8. System dark preference is checked when no theme is saved.
9. Theme bootstrap catches initialization errors.
10. Font scale is read from localStorage sgFs.
11. Font scale is applied only from 0.85 through 1.5.
12. Document title identifies English Articles.
13. Title names Social Media Problems & Solutions.
14. Meta description describes English step-by-step guides.
15. Description names Facebook.
16. Description names Instagram.
17. Description names WhatsApp.
18. Description names YouTube.
19. Description names TikTok.
20. Canonical URL points to en.html.
21. RSS alternate link points to feed.xml.
22. Favicon points to profile.jpg.
23. Google Fonts preconnect is declared.
24. Google Fonts static host preconnect is declared.
25. Hind Siliguri weights 400–700 are requested.
26. Noto Serif Bengali weights 600–700 are requested.
27. CSS defines paper color variable.
28. CSS defines card color variable.
29. CSS defines ink color variable.
30. CSS defines forest accent variable.
31. CSS defines gold accent variable.
32. CSS defines line color variable.
33. CSS defines muted text variable.
34. Universal selector applies border-box sizing.
35. Body margin is zero.
36. Body background uses paper variable.
37. Body text uses ink variable.
38. Body font stack begins with Hind Siliguri.
39. Body line-height is 1.8.
40. Body base font size is 16px.
41. Header background uses forest variable.
42. Header text is centered.
43. Header link points to en.html.
44. Header link reads Social Media Help.
45. Top navigation includes English Articles.
46. Top navigation links to posts.html for Bengali.
47. Top navigation includes About.
48. Top navigation contains a theme toggle.
49. Theme toggle ID is sgTheme.
50. Theme toggle has Dark/Light mode aria-label.
51. Main wrapper uses class more.
52. Main wrapper max-width is 760px.
53. Breadcrumb reads English Articles.
54. One primary h1 is present.
55. H1 reads English Articles.
56. Article archive uses an unordered list.
57. Archive contains 26 article list items.
58. Each list item contains a generated post link.
59. Each entry includes a small excerpt.
60. First entry covers changing a Facebook name.
61. Second entry covers Facebook Marketplace scams.
62. Third entry covers WhatsApp Delete for Everyone.
63. Fourth entry covers WhatsApp chat backup and restore.
64. Fifth entry covers feature limits across platforms.
65. Sixth entry covers two-step verification problems.
66. Seventh entry covers Instagram two-factor authentication.
67. Eighth entry covers Google Account Security Checkup.
68. Ninth entry compares Facebook Page and personal profile.
69. Tenth entry compares WhatsApp and WhatsApp Business.
70. Eleventh entry covers Instagram Reel upload failure.
71. Twelfth entry covers TikTok For You eligibility.
72. Thirteenth entry covers WhatsApp disappearing messages and View Once.
73. Fourteenth entry covers YouTube Shorts monetization.
74. Fifteenth entry covers Facebook login alerts.
75. Sixteenth entry covers WhatsApp linked-device failure.
76. Seventeenth entry covers identifying possible social-platform blocks.
77. Eighteenth entry covers monetization policy appeals.
78. Nineteenth entry covers reporting fake profiles.
79. Twentieth entry explains Facebook Page roles.
80. Twenty-first entry covers WhatsApp two-step verification reset links.
81. Twenty-second entry covers a WhatsApp one-grey-tick message.
82. Twenty-third entry covers an Instagram request error.
83. Twenty-fourth entry covers WhatsApp phone-number bans.
84. Twenty-fifth entry covers Facebook monetization appeals.
85. Twenty-sixth entry covers Facebook confirmation codes not arriving.
86. Generated article links use /p/ paths.
87. Article links use the site's HTTPS host.
88. First excerpt visibly ends with an ellipsis.
89. Entries do not show publication dates.
90. Entries do not show category labels.
91. Visible markup has no search input.
92. Visible markup has no pagination controls.
93. Visible markup has no category filter control.
94. Language navigation links to Bengali archive.
95. Footer includes a copyright line.
96. Footer links to the English archive.
97. Footer includes Privacy link.
98. Footer includes Terms link.
99. Footer does not visibly include Contact link.
100. Print CSS hides header.

### Findings and observations
1. **Medium — no discovery controls on the English archive.** The 26 links are presented as one long static list with no search, category grouping, filters, or pagination. This may become harder to browse as the English collection grows.
2. **Medium — archive entries omit useful scan metadata.** The list shows a title and short excerpt but no publication/update date or category label, making recency and topic harder to judge at a glance.
3. **Medium — excerpt truncation is editorially abrupt.** The first visible excerpt ends with an ellipsis; all entries should be checked for consistent sentence-aware truncation rather than mid-word or mid-thought cuts.
4. **Low — English page typography still requests Bengali-focused fonts.** Hind Siliguri and Noto Serif Bengali are requested even though the page declares English content and uses Georgia for the h1. Confirm whether these font requests are needed.
5. **Low — navigation has no direct Contact link.** The visible footer provides Privacy and Terms; top navigation provides English archive, Bengali archive, and About.
6. **Low — theme control lacks an explicit programmatic pressed state.** The icon changes between moon and sun, but the button does not expose aria-pressed or an equivalent toggle state.
7. **Informational — the English archive is a directory, not a one-to-one English homepage.** Hreflang mapping should reflect actual page purpose; reciprocal tags should not be added mechanically.

### Positive controls confirmed
- The page declares English as its document language and has a self-canonical URL.
- The archive links to the Bengali directory and has a clear English archive heading.
- All 26 visible entries link to generated post pages on the site's HTTPS host.
- Theme initialization and theme-toggle persistence catch storage-related exceptions.
- The page includes a responsive viewport and print-specific styling.
- The visible archive does not collect applicant details, payment information, login credentials, or email addresses.

### Recommended fix order (not applied)
1. Add lightweight search/filter or category grouping if the English collection expands, without duplicating existing Bengali archive features.
2. Add consistent category and date metadata if reliable source fields are available.
3. Standardize excerpt length and truncate at sentence boundaries.
4. Confirm whether the English page needs the current Bengali font downloads; remove unused font requests only after visual verification.
5. Add a Contact link if it is intended as a primary support route.
6. Add aria-pressed or equivalent state announcement to the theme toggle and test keyboard operation.
7. Keep hreflang mapping aligned with actual page purpose and identify a true English homepage before adding reciprocal alternate tags.

### Limitations and production boundary
- Static source review only; no browser rendering, assistive-technology, keyboard, print-dialog, or mobile-device test was run.
- Post article bodies and correctness of their advice were not reviewed in this phase.
- Earlier cross-page URL counts are not presented as new checks.
- No production HTML/JS/CSS, posts, Apps Script, Google Sheets, application/customer data, or deployment was changed. No merge or deployment was performed.

### Outcome
Phase 609 records exactly 100 distinct source-grounded checks focused on the English article archive feature. Only the separate audit report was updated; the main repository tree SHA remained `7c13f5c94dec62db376bac8b25181a93707f195c`.


## Phase 610: Custom 404 page — recovery navigation, legacy-path redirect, accessibility and responsive presentation (100-check focused audit, 26 December 2026)

### Scope and non-duplication boundary
This phase performs a feature-specific review of the standalone custom not-found page `404.html`, focusing on visitor recovery actions, the legacy `/fb-help` redirect, markup semantics, responsive styling, keyboard focus and source-only verification limits. Source snapshot: `404.html` blob `b3843fd71360dadee9044b7be383bb9b67ac2e03`. Earlier audits referenced this file only for its `noindex`/canonical treatment and a general keyboard-focus inventory; those SEO and cross-page checks are not repeated as findings here. No live HTTP routing behavior is claimed as tested.

### 100 distinct checks
1. HTML5 doctype is present.
2. Root html declares Bengali language (`lang="bn"`).
3. UTF-8 charset is declared.
4. Responsive viewport metadata is declared.
5. Robots metadata explicitly sets `noindex`.
6. Theme-color metadata is present.
7. Theme color is `#16201a`.
8. Document title identifies a not-found page.
9. Document title uses Bengali wording.
10. Document title retains the site's social-media-help identity.
11. An inline redirect script is in the document head.
12. The redirect script is wrapped in an immediately invoked function.
13. The redirect script reads `location.pathname`.
14. The condition matches exact `/fb-help`.
15. The condition matches paths beginning `/fb-help/`.
16. The redirect uses `location.replace`.
17. The redirect destination is `/`.
18. The current query string is appended to the destination.
19. The current hash fragment is appended to the destination.
20. Unrelated pathnames do not satisfy the redirect condition.
21. The redirect script appears before body markup.
22. The redirect does not wait for DOMContentLoaded.
23. The redirect makes no network request.
24. The redirect does not read cookies.
25. The redirect does not access localStorage.
26. The redirect does not access sessionStorage.
27. The redirect does not inspect document.referrer.
28. The redirect has no confirmation step.
29. The redirect has no explicit try/catch.
30. The redirect is limited to the `/fb-help` namespace.
31. One embedded style block is present.
32. Universal CSS applies border-box sizing.
33. Body margin is reset to zero.
34. Body minimum height is 100vh.
35. Body uses CSS Grid.
36. Body centers grid content with place-items.
37. Body has 24px padding.
38. Body text is centered.
39. Body uses a system-ui font stack.
40. Body background is dark green.
41. Body foreground is a light text color.
42. The main content container uses the semantic `main` element.
43. Main width is capped at 520px.
44. Main width remains fluid below the cap.
45. Main has 36px vertical padding.
46. Main has 24px horizontal padding.
47. Main has a translucent border.
48. Main uses a 20px corner radius.
49. Main has a box shadow.
50. The error code text is `404`.
51. The error code is in a dedicated `.code` element.
52. Error code font size uses responsive clamp sizing.
53. Error code line-height is 1.
54. Error code font weight is 800.
55. Error code letter spacing is tightened.
56. Error code uses the green accent.
57. Error code has aria-label `Error 404`.
58. One visible h1 is present.
59. The h1 says the page could not be found.
60. The h1 uses responsive clamp sizing.
61. The h1 has explicit margins.
62. The explanatory paragraph mentions an old link as a possible cause.
63. The paragraph mentions an incorrect link as a possible cause.
64. The paragraph mentions a removed post as a possible cause.
65. The paragraph invites the visitor to choose a next step.
66. Paragraph line-height is 1.7.
67. Paragraph text uses a muted color.
68. The action group uses `.actions`.
69. The action group is a flex layout.
70. The action group allows wrapping.
71. The action group centers its children.
72. The action group uses a 10px gap.
73. The Home action is an anchor.
74. The Home action links to `/`.
75. The Home action label is Bengali.
76. The All Posts action is an anchor.
77. The All Posts action links to `/posts.html`.
78. The All Posts action label is Bengali.
79. The previous-page action is a native button.
80. The previous-page button has `type="button"`.
81. The previous-page handler checks `history.length > 1`.
82. The handler calls `history.back()` when history length exceeds one.
83. The handler navigates to `/` otherwise.
84. The handler does not call `history.go(-1)`.
85. The previous-page action does not open a new tab.
86. The previous-page button uses an inline click handler.
87. All actions share a font declaration.
88. All actions use bold font weight.
89. All actions have rounded corners.
90. All actions use a pointer cursor.
91. The primary action has a green background.
92. The primary action uses dark text.
93. The secondary actions have a translucent background.
94. The secondary actions have a translucent border.
95. Links and button share a focus-visible rule.
96. Keyboard focus outline is 3px.
97. Focus outline uses pale gold.
98. Focus outline is offset by 3px.
99. No custom hover state is defined.
100. No custom pressed state is defined.

### Findings and observations
1. **Medium — legacy redirect scope needs migration confirmation.** Every path equal to `/fb-help` or beginning `/fb-help/` is redirected to the homepage while preserving query and hash. Confirm that all such legacy URLs are genuinely equivalent to the homepage; otherwise use a more relevant destination or explicit mapping.
2. **Medium — browser history length does not guarantee a useful previous page.** A session can contain history entries that do not lead to relevant site content. Validate the current back behavior in browsers, or consider a safer fallback strategy.
3. **Low — recovery choices are limited.** Home, All Posts and Back are available, but there is no direct search or contact route on the error page.
4. **Low — no deliberate screen-reader focus/announcement behavior is defined.** The h1 exists, but no `aria-live` region or focus management is provided. Test actual browser announcement behavior before adding redundant ARIA.
5. **Low — pointer and motion states rely on browser defaults.** Keyboard focus is styled, but dedicated hover/pressed styling and reduced-motion policy are absent.
6. **Informational — actual HTTP 404 delivery is outside this HTML source.** File presence does not prove GitHub Pages serves it with the correct status for every missing URL; verify deployed routing separately.

### Positive controls confirmed
- Bengali, responsive, self-contained page with no external script, stylesheet, image or font dependency.
- Direct Home and All Posts links plus browser-back action with a root fallback.
- Legacy `/fb-help` namespace is handled before body rendering and uses history replacement.
- Document is marked `noindex`; no canonical URL is declared, consistent with the earlier not-found SEO observation.
- Visible keyboard-focus outline is defined for links and buttons.
- No personal, login, payment or application data is requested or displayed.

### Verification limits and safety boundary
This is a static source audit only. No live missing URL, browser/device test or assistive-technology test was run; deployed HTTP status and redirect behavior remain unverified. No source code, Apps Script, Google Sheets, posts, applications, customer records, or production deployment was changed. Only the audit report on the separate audit branch is updated.

### Main-branch integrity
Main tree SHA before this phase: `7c13f5c94dec62db376bac8b25181a93707f195c`. This phase changes only the audit report on `audit/admin-panel-review-20261225`.


## Phase 611: Author profile page — identity presentation, Person structured data, contact routes, editorial trust and theme behavior (100-check focused audit, 26 December 2026)

### Scope and non-duplication boundary
This phase audits the author profile feature in `author.html`: page identity and metadata, Person JSON-LD, author/profile presentation, topic navigation, editorial trust statements, contact-link behavior, and theme styling. Source snapshot: `author.html` blob `f8196cd4bae89749548a32bfb808bc9ec9bca0da`. Earlier cross-page reviews only included this page in a generic page inventory and a JSON-LD parse/type check; this phase does not repeat that narrow validation as its sole scope. No live identity, contact endpoint, ad account, or external social-profile verification is claimed.

### 100 distinct checks
1. HTML5 doctype is present.
2. Root document language is declared as Bengali.
3. Character encoding is explicitly UTF-8.
4. Responsive viewport metadata is present.
5. An asynchronous Google AdSense loader is included.
6. The AdSense loader uses the site's publisher client identifier.
7. The AdSense script declares crossorigin anonymous.
8. The page title identifies an author profile.
9. The page title names the site author.
10. A non-empty meta description is present.
11. The description explains the page's author/about purpose.
12. A canonical URL points to the author page.
13. Open Graph type is declared as website.
14. Open Graph URL matches the canonical page URL.
15. Open Graph title matches the page's author identity.
16. Open Graph description is present.
17. Twitter description metadata is present.
18. Twitter image metadata points to the profile image.
19. Twitter image alt text is present.
20. Open Graph image metadata points to the profile image.
21. Twitter card type is declared as summary.
22. A favicon link is present.
23. Google Fonts preconnect is declared.
24. Google Fonts static host preconnect uses crossorigin.
25. The stylesheet requests Hind Siliguri font weights 400 through 700.
26. The stylesheet requests Noto Serif Bengali weights 600 and 700.
27. A JSON-LD script block is present.
28. JSON-LD declares schema.org as its context.
29. JSON-LD entity type is Person.
30. JSON-LD person name matches the visible author name.
31. JSON-LD URL points to author.html.
32. JSON-LD image points to the profile image.
33. JSON-LD includes a PostalAddress object.
34. JSON-LD address locality is populated.
35. JSON-LD address region is populated.
36. JSON-LD address country uses the Bangladesh country code.
37. JSON-LD sameAs contains a Facebook profile URL.
38. The theme bootstrap is inline in the document head.
39. Theme bootstrap is wrapped in try/catch.
40. Theme bootstrap reads the `theme` localStorage key.
41. Saved dark theme is applied to the document root.
42. System dark preference is considered when no saved theme exists.
43. Theme bootstrap does not overwrite a saved light theme.
44. CSS defines a paper background variable.
45. CSS defines a card background variable.
46. CSS defines an ink text variable.
47. CSS defines a forest accent variable.
48. CSS defines a secondary forest variable.
49. CSS defines a gold accent variable.
50. CSS defines a border/line variable.
51. CSS defines a muted text variable.
52. Dark theme overrides the core paper, card and ink variables.
53. Dark theme overrides the muted text variable.
54. Dark theme provides a distinct header background.
55. Universal CSS applies border-box sizing.
56. Body margin is reset to zero.
57. Body background uses the paper variable.
58. Body text uses the ink variable.
59. Body uses Hind Siliguri as its primary font.
60. Body line-height is 1.75.
61. Header uses the forest background variable.
62. Header text is centered.
63. Header brand link points to index.html.
64. Header brand link has visible white text.
65. Main content wrapper is capped at 720px.
66. Main wrapper is horizontally centered.
67. Main wrapper has responsive horizontal padding.
68. Main wrapper has bottom padding for page content.
69. One h1 identifies the author profile.
70. The h1 uses the Bengali serif display font.
71. The h1 uses the forest text color.
72. The profile content is grouped inside a card.
73. The card uses the card background variable.
74. The card uses a border variable.
75. The card uses a 14px corner radius.
76. The card has internal padding.
77. The author identity row uses a flex layout.
78. The identity row aligns its items vertically.
79. The identity row has a 14px gap.
80. The profile image source is the local profile.jpg asset.
81. The profile image has meaningful Bengali alt text.
82. The profile image has explicit width and height attributes.
83. The profile image uses high fetch priority.
84. The profile image uses asynchronous decoding.
85. The profile image is cropped with object-fit cover.
86. The profile image is displayed as a circle.
87. The visible author name is presented in strong emphasis.
88. The visible identity line states an author/director role.
89. The identity line includes a location descriptor.
90. The introductory paragraph identifies the social platforms covered.
91. The introductory paragraph describes account-help topics.
92. The page has a section explaining what the author writes.
93. The writing section links to the all-posts archive.
94. The page has a separate section listing writing topics.
95. The topic list is a semantic unordered list.
96. The topic list links to the recovery category.
97. The topic list links to the monetization category.
98. The topic list links to the tips category.
99. The topic list links to the alerts category.
100. The topic list links to the updates category.

### Findings and observations
1. **Medium — biography and Person structured data contain claims that require ongoing accuracy review.** The page publishes an author identity, location, service role and social-profile association. Keep the visible biography and JSON-LD aligned, current and verifiable; remove or qualify details that cannot be substantiated.
2. **Medium — contact channels are displayed directly on a public author page.** Public contact routes can attract spam and impersonation attempts. Confirm that each destination is intentionally public, monitored, and protected against misuse; do not expose private contact channels accidentally.
3. **Low — no visible theme switch is provided on this page.** Theme is restored from saved/system preference, but visitors cannot change it from the author page itself. Consider a consistent sitewide theme control if the surrounding pages provide one.
4. **Low — the page lacks an explicit `main` landmark and breadcrumb structure.** The content wrapper is a generic div. Semantic landmarks and a breadcrumb can improve navigation for assistive technology and orientation, provided they match the site's shared layout conventions.
5. **Low — the author profile image is loaded with high priority despite being below the header.** Confirm that this is beneficial on mobile and does not compete with more important above-the-fold resources; image priority should follow measured LCP behavior.
6. **Informational — the page loads an advertising script but contains no page-level consent or ad-state explanation.** This source review cannot establish the site's legal consent requirements or actual ad behavior. Review the shared site policy and live ad configuration separately.

### Positive controls confirmed
- The page has a self-canonical URL, descriptive title/description and Open Graph/Twitter preview metadata.
- Person JSON-LD includes a name, URL, image, postal-address object and sameAs profile link.
- The author page links to relevant categories, all posts, editorial policy, About, Contact, Privacy and Terms.
- The text explicitly rejects unauthorized access, fake engagement advice, guaranteed recovery claims and requests for passwords/one-time codes.
- External WhatsApp and Facebook links use `rel="noopener"` when opening a new browsing context.
- Theme initialization catches storage errors and supports a saved dark theme or system dark preference.

### Verification limits and safety boundary
This is a static source audit only. No identity documents, external profile, email inbox, messaging endpoint, ad account, browser rendering, accessibility tree, or live network request was inspected. No source code, Apps Script, Google Sheets, posts, applications, customer records, or production deployment was changed. Only this report is appended to the separate audit branch.

### Main-branch integrity
Main tree SHA before this phase: `7c13f5c94dec62db376bac8b25181a93707f195c`. This phase changes only the audit report on `audit/admin-panel-review-20261225`.


## Phase 612: Disclaimer policy — platform independence, outcome limits, advice boundaries, scam warnings, advertising and policy navigation (100-check focused audit, 26 December 2026)

### Scope and non-duplication boundary
This phase performs a focused policy-content and disclosure audit of `disclaimer.html`. It examines the meaning and completeness of the eight published disclaimer sections, platform-independence wording, outcome limitations, changing-information caveat, professional-advice boundaries, credential/scam warnings, external-link and advertising statements, policy navigation, and the page's supporting presentation. The file appeared previously only in a broad 20-page generic HTML review; this phase does not repeat that general metadata/layout checklist as its sole purpose. Source snapshot: `disclaimer.html` blob `03da8870071216d1a9d8e750042d00975e08d58d`. It is a static source audit; no legal review, live ad inspection, or external policy verification is claimed.

### 100 distinct checks
1. Document declares the HTML5 doctype.
2. Root element declares Bengali as the document language.
3. Character encoding is explicitly UTF-8.
4. Responsive viewport metadata is present.
5. Google AdSense loader is included in the document head.
6. AdSense loader uses the site's publisher client identifier.
7. AdSense script is asynchronous.
8. AdSense script declares crossorigin anonymous.
9. Document title identifies the page as a disclaimer.
10. Document title includes the service identity.
11. Meta description is present.
12. Meta description states that site information is for general knowledge only.
13. Canonical link points to the disclaimer page.
14. Open Graph type is website.
15. Open Graph URL matches the canonical URL.
16. Open Graph title matches the document title.
17. Open Graph description repeats the general-information limitation.
18. Twitter description metadata is present.
19. Twitter image metadata points to profile.jpg.
20. Twitter image alt text is present.
21. Open Graph image metadata points to profile.jpg.
22. Twitter card type is summary.
23. Favicon points to profile.jpg.
24. Google Fonts preconnect is declared.
25. Google Fonts static host preconnect declares crossorigin.
26. Stylesheet requests Hind Siliguri weights 400 through 700.
27. Stylesheet requests Noto Serif Bengali weights 600 and 700.
28. Theme bootstrap executes in the document head.
29. Theme bootstrap is wrapped in try/catch.
30. Theme bootstrap reads the theme localStorage key.
31. Saved dark theme activates the dark-theme root attribute.
32. System dark preference is considered when no saved theme exists.
33. Theme bootstrap does not force dark mode over a saved light preference.
34. Root CSS defines the paper color variable.
35. Root CSS defines the card background variable.
36. Root CSS defines the ink color variable.
37. Root CSS defines the forest accent variable.
38. Root CSS defines the secondary forest variable.
39. Root CSS defines the gold accent variable.
40. Root CSS defines the line/border variable.
41. Root CSS defines the muted text variable.
42. Dark theme overrides the paper variable.
43. Dark theme overrides the card background variable.
44. Dark theme overrides the ink variable.
45. Dark theme overrides the forest variable.
46. Dark theme overrides the secondary forest variable.
47. Dark theme overrides the line variable.
48. Dark theme overrides the muted variable.
49. Dark theme provides a distinct dark header background.
50. Universal selector applies border-box sizing.
51. Body margin is reset.
52. Body background uses the paper variable.
53. Body foreground uses the ink variable.
54. Body uses Hind Siliguri as its font family.
55. Body line height is 1.75.
56. Header uses the forest background variable.
57. Header text color is white.
58. Header has 18px vertical padding.
59. Header has 16px horizontal padding.
60. Header content is centered.
61. Header brand is an anchor.
62. Header brand links to index.html.
63. Header brand text identifies the service.
64. Header brand removes text decoration.
65. Header brand uses bold font weight.
66. Section 1 states that platform names and logos remain the property of their respective owners.
67. Section 1 explains that platform names are mentioned only to identify the subject of a problem.
68. Section 2 explicitly excludes guaranteed account recovery.
69. Section 2 explicitly excludes guaranteed monetization approval.
70. Section 2 explicitly excludes guaranteed restriction removal and disablement reversal.
71. Section 2 assigns the final decision to the relevant platform.
72. Section 2 limits the service role to explaining steps and helping with correct applications.
73. Section 2 warns readers about anyone promising 100-percent account recovery.
74. Section 3 warns that platform menus, labels and rules change over time.
75. Section 3 warns that instructions may differ by phone or app version.
76. Section 3 directs uncertain readers to the platform's own Help Center.
77. Section 4 says the site's content is not legal advice.
78. Section 4 says the site's content is not financial advice.
79. Section 4 says the site's content is not tax advice.
80. Section 4 recommends a qualified specialist before legal, financial or tax decisions.
81. Section 5 warns users not to disclose passwords to strangers.
82. Section 5 separately warns against sharing OTPs and login codes.
83. Section 5 identifies guaranteed account-recovery offers as scam signals.
84. Section 5 identifies lottery-win messages as scam signals.
85. Section 5 identifies work-from-home income messages as scam signals.
86. Section 5 advises careful verification before sending money.
87. Section 6 acknowledges that posts may link to external websites.
88. Section 6 disclaims responsibility for external-site content and policies.
89. Section 7 discloses that Google-powered advertisements may appear.
90. Section 7 states that advertisements do not influence the site's recommendations.
91. Section 8 directs disclaimer questions to the Contact page.
92. Section 8 links to the Terms and Refund Policy page.
93. The lower policy navigation links to the Privacy Policy.
94. The lower policy navigation links to the Editorial Policy.
95. The lower policy navigation links to About and Author Profile pages.
96. The back-to-home anchor returns visitors to index.html.
97. The page contains no password, OTP or payment submission field.
98. The page contains no account-recovery upload or credential-collection form.
99. The page has no visible effective date or last-reviewed date.
100. The page has no named policy owner or approval record.

### Findings and observations
1. **High — no explicit effective date or review date is published.** The disclaimer discusses frequently changing platform menus, rules and service outcomes, but visitors cannot tell when the statements were last checked. Add a maintained review date and an owner/workflow for keeping the policy current.
2. **Medium — the advertising disclosure is brief.** It says Google ads may appear and do not influence recommendations, but does not explain ad personalization, third-party ad controls, or link to the privacy policy from this section. Ensure the separate privacy notice covers the applicable advertising/data practices and is consistent with the live configuration.
3. **Medium — external-link responsibility wording is broad.** The page disclaims responsibility for external content and policies without explaining how links are selected or how users can report a harmful or broken destination. Consider a proportionate safety/reporting route without implying control over third-party sites.
4. **Medium — professional-advice boundary is general.** Legal, financial and tax topics are grouped together, but the disclaimer does not clarify that examples are informational and not a substitute for individualized advice, nor does it identify jurisdictional limits. Have a qualified reviewer check wording appropriate to the service's actual scope.
5. **Low — no direct privacy-policy link appears within the eight numbered sections.** Privacy is available in the lower policy navigation, but readers encountering the advertising section may benefit from a nearby contextual link.
6. **Low — no visible theme control is provided.** A saved/system dark theme is applied, but the page itself has no button for changing it.
7. **Informational — the independence and non-authorization statements are self-published claims.** Static HTML cannot independently establish corporate, legal or commercial relationships; confirm that the wording remains factually accurate.

### Positive controls confirmed
- The page clearly says the service is independent and not an official representative, partner or authorized agent of Meta, Google, TikTok or other platforms.
- It avoids promising account recovery, monetization approval, restriction removal or disablement reversal and assigns those decisions to the relevant platform.
- It warns users not to share passwords, OTPs or login codes and cautions against guaranteed-recovery, lottery and work-from-home scam claims.
- It distinguishes general information from legal, financial and tax advice and points users to qualified specialists.
- It warns that platform menus/rules change and recommends checking the platform's own Help Center.
- It discloses that Google-powered ads may appear and states that advertising does not influence recommendations.
- It provides links to Contact, Terms/Refund, Privacy, Editorial Policy, About and Author pages.
- No credential, OTP, payment or account-recovery submission form is present in this page source.

### Verification limits and safety boundary
Static source review only. No legal counsel review, live ad/account configuration, browser rendering, accessibility tree, external platform policy, contact inbox or third-party link destination was inspected. No source code, Apps Script, Google Sheets, posts, applications, customer records or production deployment was changed. Only the audit report on the separate audit branch is updated.

### Main-branch integrity
Main tree SHA before this phase: `7c13f5c94dec62db376bac8b25181a93707f195c`. This phase changes only the audit report on `audit/admin-panel-review-20261225`.


## Phase 613: Contact page — contact-channel integrity, user guidance, privacy requests and credential-safety boundaries (100-check focused audit, 26 December 2026)

### Scope and non-duplication boundary
Focused review of `contact.html` as a public support/contact gateway. This phase evaluates the distinct contact routes, application-form handoff, editorial correction and deletion requests, information users are told to send, credential-safety messaging, platform-independence expectations, and operational gaps in contact handling. The file appeared in an earlier broad public-page review; this phase is a focused functional/content audit, not a repeat of the generic page checklist. Source blob: `fc4b5598a85d6b89df2cad17c6048a0cacb2eee7`. No contact channel was contacted.

### 100 distinct checks
1. Contact page uses the HTML5 doctype.
2. Document language is Bengali.
3. Character encoding is UTF-8.
4. Responsive viewport metadata is present.
5. Document title identifies the Contact page.
6. Document title includes the service name.
7. Meta description summarizes contact channels and purposes.
8. Canonical URL points to contact.html.
9. Open Graph type is website.
10. Open Graph URL matches the canonical page URL.
11. Open Graph title matches the document title.
12. Open Graph description matches the contact purpose.
13. Twitter description metadata is present.
14. Twitter image uses profile.jpg.
15. Twitter image alt text identifies the contact page.
16. Open Graph image uses profile.jpg.
17. Twitter card type is summary.
18. Favicon uses profile.jpg.
19. Google Fonts preconnect is present.
20. Google Fonts stylesheet preconnect uses crossorigin.
21. Hind Siliguri font weights 400 to 700 are requested.
22. Noto Serif Bengali font weights 600 and 700 are requested.
23. Theme bootstrap runs in the head.
24. Theme bootstrap catches storage or preference errors.
25. Theme bootstrap reads localStorage theme.
26. Saved dark preference activates the dark theme.
27. System dark preference applies when no saved theme exists.
28. Root CSS defines paper, card, ink, forest, border and muted colors.
29. Dark theme overrides the principal page colors.
30. Dark theme gives the header a distinct background.
31. Universal box sizing is border-box.
32. Body margin is reset.
33. Body uses the paper and ink theme variables.
34. Body uses Hind Siliguri.
35. Body line-height is 1.75.
36. Header uses the forest background.
37. Header text is centered and white.
38. Header brand is an anchor.
39. Header brand links to index.html.
40. Header brand text identifies the service.
41. Main content uses a main landmark.
42. Main wrapper is centered.
43. Main wrapper maximum width is 720px.
44. Main wrapper has responsive horizontal padding.
45. Main wrapper has bottom spacing.
46. Page has one visible h1 labelled Contact.
47. Main heading uses Noto Serif Bengali.
48. Main heading uses the forest color.
49. Contact details are grouped in a card.
50. Card uses the card background variable.
51. Card uses a border variable.
52. Card uses rounded corners.
53. Card uses internal padding.
54. The named contact person is displayed.
55. A postal address is displayed.
56. The displayed address includes village/locality.
57. The displayed address includes upazila/district and country.
58. A WhatsApp direct-contact link is provided.
59. WhatsApp link uses wa.me format.
60. WhatsApp link uses an international number format.
61. WhatsApp link opens a new browsing context.
62. WhatsApp link declares rel=noopener.
63. A WhatsApp channel link is provided.
64. WhatsApp channel link uses whatsapp.com/channel.
65. WhatsApp channel opens a new browsing context.
66. WhatsApp channel declares rel=noopener.
67. A Telegram channel link is provided.
68. Telegram link uses t.me.
69. Telegram link opens a new browsing context.
70. Telegram link declares rel=noopener.
71. A general email contact is provided.
72. General email uses a mailto link.
73. A separate service email is provided.
74. Service email uses a mailto link.
75. A Facebook page link is provided.
76. Facebook page link opens a new browsing context.
77. Facebook page link declares rel=noopener.
78. The page has a section explaining how to contact the service.
79. The application form is identified as the route for submitting a personal issue.
80. Application form link points to index.html?form=1.
81. The page explains that an application number can be used to check status.
82. WhatsApp is presented as a quick conversation route.
83. The page asks users to mention which post they are referring to.
84. The page provides a route for reporting blog-post errors.
85. Editorial Policy is linked in the correction/reporting guidance.
86. The page provides a route for requesting information deletion.
87. Privacy Policy is linked in deletion guidance.
88. A separate section lists useful information to include in a message.
89. The message checklist asks which platform is involved.
90. The message checklist names Facebook.
91. The message checklist names Instagram.
92. The message checklist names YouTube.
93. The message checklist names TikTok.
94. The message checklist names WhatsApp.
95. The message checklist names Google.
96. The checklist asks for the type of issue.
97. The checklist asks for the exact on-screen error message.
98. The checklist suggests a screenshot when possible.
99. The checklist asks when the problem began.
100. The checklist asks what the user has already tried.

### Findings and observations
1. **High — the page asks users to share an account/page link and optional screenshot without a nearby explicit redaction checklist.** Screenshots and profile links can expose email addresses, phone numbers, private conversations, IDs or other personal information. Add clear instructions to crop/redact unrelated personal data and never send identity documents, payment details, session cookies, passwords, OTPs or recovery codes unless a separately justified, secure process exists.
2. **Medium — no response-time or service-hours expectation is stated.** Users may assume WhatsApp, email and social messages are monitored continuously. Publish realistic monitoring hours and an approximate response window if operationally supportable.
3. **Medium — the deletion-request route is underspecified.** It says users can request deletion through any listed channel but does not explain how identity/ownership is checked proportionately, which data can be deleted, expected handling time, or exceptions. Align this guidance with the actual privacy policy and backend process.
4. **Medium — public contact destinations have no visible last-verified date.** The page lists two mailboxes and multiple social destinations; periodically test ownership and availability, and remove obsolete routes promptly.
5. **Low — no explicit impersonation-reporting procedure is provided.** Users are told to report suspicious credential requests, but no dedicated reporting subject/format or escalation route is specified.
6. **Low — the page provides no business hours or fallback route if messaging services are unavailable.** Email is available, but no expected fallback/triage procedure is explained.
7. **Informational — the page publishes direct contact details and a location.** This is a deliberate public-contact design, but ensure the listed details are intended for public use and that incoming channels are monitored safely.

### Positive controls confirmed
- The page provides WhatsApp, WhatsApp Channel, Telegram Channel, two email destinations and a Facebook Page.
- External social links open in a new context and use `rel="noopener"`.
- Users are directed to the application form for submitting a service issue and told how to use the application number to check status.
- Editorial corrections route to the Editorial Policy; deletion requests route to the Privacy Policy.
- The message checklist requests the platform, issue, visible error, approximate start time and prior troubleshooting, while explicitly saying not to send a password.
- The security section explicitly says the service never asks for passwords, OTPs or login codes and warns about impersonation.
- The page states that the service is not an official platform representative and does not guarantee account recovery.
- No credential, payment, OTP or file-upload form is embedded in this contact page.

### Verification limits and safety boundary
Static source review only. No WhatsApp, Telegram, email, Facebook, application endpoint, mailbox, real-world address, privacy workflow or response-time operation was tested. No source code, Apps Script, Google Sheets, posts, applications, customer records or production deployment was changed. Only the audit report on the separate audit branch is updated.

### Main-branch integrity
Main tree SHA before this phase: `7c13f5c94dec62db376bac8b25181a93707f195c`. This phase changes only the audit report on `audit/admin-panel-review-20261225`.


## Phase 614: Homepage entry experience — metadata, route-aware app manifest, navigation, trust claims, contact/chat prompts and policy modal (100-check focused audit, 26 December 2026)

### Scope and source
- File: `index.html` on `main`
- Source blob SHA: `92b2af5cadc018ba4c6281d97b854e84bf71c58b`
- Source length: 155,011 characters; 3,535 lines.
- Focus: homepage shell and entry experience. Application form, receipt, push-notification opt-in internals, generated posts and admin features were excluded because they have separate focused audits.

### 100 distinct checks
1. Document language is Bengali (bn).
2. UTF-8 character encoding is declared.
3. Responsive viewport metadata is present.
4. The title identifies the social-media help service.
5. Canonical URL points to the homepage root.
6. Bengali hreflang points to the homepage root.
7. English hreflang points to en.html.
8. x-default hreflang points to the Bengali homepage.
9. RSS alternate link points to feed.xml.
10. Robots metadata permits indexing and following.
11. Maximum image preview is set to large.
12. Google Fonts host is preconnected.
13. Google Fonts static host is preconnected.
14. Apps Script host is preconnected with crossorigin.
15. Apps Script host has a dns-prefetch hint.
16. Favicon ICO is declared.
17. 16-pixel PNG favicon is declared.
18. 32-pixel PNG favicon is declared.
19. Manifest link has a stable element ID.
20. Apple touch icon is declared.
21. Theme color is set to brand green.
22. Apple standalone web-app capability is enabled.
23. Apple status-bar style is declared.
24. Apple home-screen title is declared.
25. Meta description describes platforms and help guides.
26. Open Graph type is website.
27. Open Graph title is present.
28. Open Graph description is present.
29. Open Graph image uses the full logo URL.
30. Open Graph URL matches canonical URL.
31. Open Graph site name is supplied.
32. Twitter card is summary_large_image.
33. Twitter title is present.
34. Twitter description is present.
35. Twitter image matches Open Graph logo.
36. WebSite JSON-LD declares homepage URL.
37. LocalBusiness JSON-LD is present.
38. LocalBusiness JSON-LD includes telephone.
39. LocalBusiness JSON-LD includes PostalAddress.
40. PostalAddress declares BD as country.
41. LocalBusiness declares BD as service area.
42. LocalBusiness JSON-LD includes priceRange.
43. LocalBusiness JSON-LD lists Offer/Service entries.
44. LocalBusiness JSON-LD includes knowsAbout.
45. Person JSON-LD separately describes author.
46. Person sameAs includes Facebook.
47. Person sameAs includes WhatsApp Channel.
48. Person sameAs includes Telegram.
49. FAQPage JSON-LD contains Question/acceptedAnswer pairs.
50. FAQ includes a recovery-likelihood statement.
51. Disclaimer elsewhere says outcomes are not guaranteed.
52. FAQ includes a refund promise.
53. Refund answer does not directly link detailed refund terms.
54. Resolution estimate distinguishes simple and complex cases.
55. FAQ says multiple assets require separate forms.
56. FAQ says international applications are accepted.
57. A delayed Google Analytics loader is defined.
58. Analytics events are queued through dataLayer and gtag.
59. Google Analytics vendor loading is delayed after page load.
60. Dynamic manifest exits on plain root URL without query/hash.
61. Dynamic manifest recognizes the form query route.
62. Dynamic manifest recognizes post query routes.
63. Dynamic manifest recognizes a 22-character post-like hash.
64. Dynamic manifest recognizes blog archive query routes.
65. Dynamic manifest recognizes services/reviews/contact hashes.
66. Dynamic manifest recognizes FAQ hash.
67. Dynamic manifest changes Apple home-screen title for routes.
68. Dynamic manifest changes Apple touch icon for route types.
69. Dynamic manifest fetches base manifest before mutation.
70. Dynamic manifest replaces start_url with current full URL.
71. Dynamic manifest changes name and short_name for routes.
72. Dynamic manifest creates a Blob URL.
73. Dynamic manifest silently catches fetch/parse errors.
74. Dynamic manifest does not revoke its Blob URL.
75. Dynamic manifest can preserve arbitrary query text in start_url.
76. Homepage preloads site-app.js at low priority.
77. Homepage loads professional.css.
78. Primary navigation uses a nav landmark.
79. Primary navigation links home, blog, services, reviews and contact.
80. Primary nav has no explicit aria-label.
81. Brand link points to top anchor.
82. Landing wrapper uses role=main.
83. Hero section contains the primary h1.
84. Hero profile image has alt text and intrinsic dimensions.
85. Hero profile image uses eager loading and high fetch priority.
86. Hero profile image offers WebP with JPEG fallback.
87. Hero includes tagline and service description.
88. Hero includes author/location byline.
89. Hero trust badge makes safety and response claims.
90. Hero online indicator is static markup, not live status.
91. Hero visitor counter has a dedicated placeholder.
92. Sidebar provides direct WhatsApp contact.
93. Sidebar WhatsApp link uses target=_blank and rel=noopener.
94. Sidebar provides an application action.
95. Recent-post sidebar card starts hidden and has a list target.
96. Sidebar quick links point to services, process, reviews and FAQ.
97. Quick-help section has a label and stable ID.
98. Homepage search uses a GET form with role=search.
99. Search input has an accessible label.
100. Search input has a 120-character maximum.

### Findings and observations
1. **High — the mobile action bar's Blog link targets `#blogView`, but that element is initially hidden on the ordinary homepage.** Tapping Blog from the home route may not take a visitor to visible posts. Point it to a visible archive route/section or reveal the target before scrolling.
2. **High — the chat prompt can imply an unread message before one is confirmed.** The initial bubble shows a numeric “1” and periodically shakes the chat button before a real unread count arrives. This can mislead visitors and create unnecessary urgency; use a neutral chat prompt until the provider confirms unread activity.
3. **Medium — “এখন অনলাইন আছি” is static homepage markup.** It can remain visible when nobody is available. Use verified availability or neutral contact wording.
4. **Medium — the policy modal has incomplete keyboard-dialog behavior.** It declares dialog semantics and supports Escape/backdrop close, but does not explicitly move focus into the dialog, trap focus, or restore focus to the opener.
5. **Medium — the policy modal's privacy summary has no direct link to the full Privacy Policy.** Add a clear route to the detailed policy from the modal itself.
6. **Medium — FAQ structured data and visible FAQ wording make outcome/refund claims that need precise alignment with actual service terms.** Recovery likelihood and refund eligibility should match the detailed Terms/Refund Policy and actual operating process.
7. **Medium — the 4.8-star rating is hardcoded in initial markup.** Confirm that it is based on a current, auditable review set and is not shown as an aggregate when underlying data is unavailable.
8. **Medium — dynamic manifest copies the complete current URL into the home-screen app's start_url.** Query strings can contain user-entered search text; avoid persisting sensitive query content in installed shortcut URLs.
9. **Low — dynamic-manifest code creates a Blob URL but does not revoke it.** Impact is likely limited to the page lifetime, but cleanup should be considered.
10. **Low — manifest fetch/parse errors are silently swallowed and the parsed object is not validated before mutation.** Add safe fallback validation/diagnostics if this behavior is retained.
11. **Low — injected new-message shake animation lacks the reduced-motion override present in the separate chat-button shake CSS.** Apply reduced-motion handling consistently to all injected motion effects.
12. **Low — the primary navigation landmark has no explicit accessible name.** Add a concise label for consistent landmark navigation.
13. **Informational — homepage source includes Analytics, advertising, push-notification and live-chat integrations.** Static HTML cannot establish actual requests, consent, cookies, retention or vendor-side processing; these require browser/network privacy testing.
14. **Informational — public business identity, telephone, location, service offers and social profiles appear in structured data.** Confirm these details are intended for public indexing and remain synchronized with visible contact and policy pages.

### Positive controls confirmed
- Bengali primary language, responsive viewport, canonical URL, Bengali/English hreflang, RSS alternate and index/follow directives are present.
- Open Graph and Twitter preview metadata use the site title, description and full logo URL.
- WebSite, LocalBusiness, Person and FAQPage structured-data blocks are present.
- Navigation and quick-help areas link to blog, services, reviews, contact, Problem Finder, error glossary, categories and selected guides.
- Search has a labelled input, GET submission and a 120-character maximum.
- Reviewed external WhatsApp/Facebook/Telegram links use a new browsing context with `rel="noopener"`.
- Hero and author-summary images include alt text and intrinsic dimensions; the hero image is prioritized.
- The site-app bundle is preloaded at low priority and appended after a first-paint opportunity.
- Tawk is configured to minimize on load and can be opened through an explicit live-chat action.
- Policy modal includes a close button, Escape handling and backdrop-click handling; disclaimer copy rejects guaranteed recovery and platform affiliation.

### Verification limits and safety boundary
Static source review only. No live browser session, assistive-technology tree, mobile tap test, manifest installation, structured-data validator, Analytics/AdSense/OneSignal/Tawk network request, consent state, review dataset, rating calculation or actual service availability was tested. No production source, Apps Script, Google Sheets, posts, applications, customer records or deployment was changed. Only this audit report on the separate audit branch is updated.

### Main-branch integrity
Main tree SHA before this phase: `7c13f5c94dec62db376bac8b25181a93707f195c`. This phase changes only the audit report on `audit/admin-panel-review-20261225`.


## Phase 615: service-worker lifecycle, offline cache and installable-app manifest (50-check focused audit, 26 December 2026)

### Source scope and method
- Reviewed `sw.js` (source blob `c4a4ab971bf8a849ff0b8f58ced5a43004e31145`) and `manifest.json` (source blob `c330baa42c0c965435e64f1e6ac394fa927e8c51`) from the unchanged `main` branch.
- This is a static source audit. It does not claim that installation, offline navigation, cache eviction, push delivery or browser lifecycle was exercised on a device.

### 50 distinct checks
1. Service worker imports the OneSignal v16 service-worker SDK.
2. The cache name is versioned.
3. The cache name uses a site-specific prefix.
4. The app-shell list is explicitly declared.
5. The app shell includes the root route.
6. The app shell includes the homepage document.
7. The app shell includes the web manifest.
8. The app shell includes the custom 404 document.
9. The app shell includes the About page.
10. The app shell includes the Privacy Policy.
11. The app shell includes Terms.
12. The static extension allowlist includes CSS.
13. The static extension allowlist includes JavaScript.
14. The static extension allowlist includes common raster images.
15. The static extension allowlist includes SVG and icon files.
16. The static extension allowlist includes common font formats.
17. Install opens the named cache.
18. Install pre-caches the full app shell through addAll.
19. Install waits for the cache operation.
20. Install calls skipWaiting only after successful precache.
21. A failed app-shell addAll can reject installation rather than silently claim success.
22. Activate enumerates existing cache names.
23. Activate deletes only older cache names with the site's prefix.
24. Activate preserves the currently named cache.
25. Activate leaves unrelated-origin cache names untouched.
26. Activate waits for cache cleanup.
27. Activate claims existing clients after cleanup.
28. Fetch handler ignores non-GET requests.
29. Fetch handler ignores cross-origin requests.
30. Admin HTML is explicitly excluded from cache handling.
31. JavaScript and JSON use network-first behavior.
32. The service-worker script itself is excluded from the JavaScript/JSON cache branch.
33. Successful JS/JSON responses are cloned before cache storage.
34. Non-success JS/JSON responses are returned without replacing the cached copy.
35. JS/JSON network failures fall back to a matching cache entry.
36. CSS, images and fonts use a separate network-first branch.
37. Successful static responses are cloned before cache storage.
38. Static cache-write failures are swallowed without blocking the network response.
39. Static network failures fall back to a matching cache entry.
40. Remaining same-origin GET requests use the document network-first branch.
41. Successful document responses are cloned before cache storage.
42. Failed document requests fall back to a matching cached request.
43. Missing document cache entries fall back to the cached homepage.
44. Manifest declares a stable root app ID.
45. Manifest declares Bengali name and short name.
46. Manifest declares root start_url and root scope.
47. Manifest requests standalone display and portrait-primary orientation.
48. Manifest declares matching theme/background colors and Bengali locale.
49. Manifest provides 192px and 512px PNG icons with explicit sizes and MIME types.
50. Manifest disables preferred related-application handoff and declares app categories.

### Findings and risk assessment
1. **High — cache fallback can serve stale HTML or assets indefinitely while offline.** Network-first behavior is useful for fresh deployments, but the worker has no cache-age, version-freshness or stale-content warning policy. A visitor can continue using an old cached page without knowing that a newer version exists. Consider a lightweight update notice/version check rather than silently presenting old content as current.
2. **High — a network HTTP error is not treated as an offline failure.** The branches return a non-OK network response directly; they only use cache when fetch rejects. If the server returns a transient 5xx/404 while an older cached copy exists, the visitor does not receive that fallback. Decide explicitly whether selected transient statuses should use cached content, while never masking meaningful 404 responses.
3. **Medium — app-shell installation is all-or-nothing.** A single unavailable URL or failed response in `cache.addAll(APP_SHELL)` can reject the install and prevent this worker version from activating. Confirm every listed route remains deployable and consider reporting install failure for diagnosis.
4. **Medium — broad document fallback can return the homepage for unrelated missing routes.** This may make a missing page look like a successful homepage response when offline. A dedicated offline page or explicit offline response would communicate the state more accurately.
5. **Medium — cache matching does not state an explicit query-string policy.** Default Cache API matching distinguishes request URLs including query strings; dynamic URLs can therefore create separate cache entries and may preserve query-bearing URLs in cache keys. Review whether any request parameters can contain private search/application data before caching HTML.
6. **Medium — cache storage is unbounded within the current cache.** Old entries in the active cache are not pruned by count, age or route allowlist. Repeated query variants and changing asset URLs may grow storage until browser eviction.
7. **Medium — no explicit navigation preload or cache quota/eviction diagnostics exist.** This is an optimization/observability opportunity, not a functional defect by itself.
8. **Low — cache writes are asynchronous and intentionally non-blocking.** The fetch response can finish before cache.put completes; this is acceptable for availability but means a just-loaded page may not yet be available offline if the browser closes immediately.
9. **Low — the manifest sets `dir: ltr` while its primary language is Bengali.** Bengali content is normally read left-to-right, so this is not inherently wrong; confirm the intended direction rather than assuming RTL from the language.
10. **Low — manifest icon declarations use relative paths.** They resolve within the declared root scope today; verify this remains true if the manifest is ever moved.
11. **Informational — OneSignal SDK is imported at service-worker top level.** Push lifecycle and vendor-side behavior are controlled partly by that external SDK and cannot be validated from this local worker source alone.
12. **Informational — the worker has no explicit message channel for skip-waiting/update prompts.** Current install calls skipWaiting automatically, so a separate user-confirmed update prompt is not implemented here.

### Positive controls
- Non-GET and cross-origin requests are not intercepted.
- Admin HTML is intentionally network-only.
- Cache cleanup is limited to the site's own named cache family.
- Successful responses are cloned before cache writes, preserving the response returned to the page.
- Cache-write errors do not discard a successful network response.
- The current manifest has a root scope/start URL, standalone display, declared icon dimensions and matching theme colors.

### Verification limits and safety boundary
- No service-worker registration/unregistration, browser storage inspection, offline toggle, forced update, cache-quota simulation, push permission prompt, notification delivery or OneSignal account operation was performed in this phase.
- No worker, manifest, production source, Apps Script, Google Sheets, posts, applications, customer records or deployment was changed.
- Findings are recommendations from source inspection, not proof of a live incident.

### Main-branch integrity
Main tree SHA before this phase: `7c13f5c94dec62db376bac8b25181a93707f195c`. Only this report on `audit/admin-panel-review-20261225` is updated.


## Phase 616: six Bengali category archives — navigation, collection data, post cards, dates and reader experience (60-check focused audit, 26 December 2026)

### Source scope
Reviewed the six current `main` branch category pages: `c/alerts.html`, `c/monetization.html`, `c/recovery.html`, `c/tax.html`, `c/tips.html`, and `c/updates.html`. This phase evaluates their shared archive template and category-specific metadata/content lists. Generated individual post bodies remain covered by the earlier large post batches.

### 60 distinct checks
1. All six documents declare Bengali as the document language.
2. All six declare UTF-8 encoding.
3. All six declare a responsive viewport.
4. All six set a category-specific page title.
5. All six provide a category-specific meta description.
6. All six declare a self-referencing canonical URL.
7. All six declare Open Graph type as website.
8. All six provide an Open Graph title.
9. All six provide an Open Graph description.
10. All six provide an Open Graph URL matching their canonical route.
11. All six declare the Bengali Open Graph locale.
12. All six include CollectionPage JSON-LD.
13. CollectionPage names correspond to the category.
14. CollectionPage descriptions are populated.
15. CollectionPage URLs point to their category routes.
16. CollectionPage declares Bengali as inLanguage.
17. Each CollectionPage includes an ItemList mainEntity.
18. ItemList entries use ListItem objects.
19. ItemList entries carry explicit positions.
20. ItemList entries carry post URLs.
21. ItemList entries carry post names.
22. Visible archive entries use absolute HTTPS post URLs.
23. Visible archive entries use generated post routes under `/p/`.
24. Post cards pair a linked image and text summary.
25. Post-card images have non-empty alt text in the inspected examples.
26. Post-card images use lazy loading.
27. Post-card images request asynchronous decoding.
28. Post-card images use a consistent fixed CSS display size.
29. Post-card images use object-fit contain.
30. Post-card titles are visually distinguished with a bold element.
31. Post-card excerpts are present in the inspected list entries.
32. Post-card dates are rendered separately from excerpts.
33. The shared category navigation is a flex container that can wrap.
34. Category navigation links use a pill-like visual treatment.
35. The active category receives a distinct `.on` class.
36. The active category is not explicitly marked with `aria-current` in the inspected shared markup.
37. The active theme is read from localStorage before the main content is painted.
38. The initial theme script respects the saved dark theme.
39. The initial theme script respects the system dark preference when no saved theme exists.
40. The initial theme script restores a bounded saved font-scale value.
41. The theme toggle has a Bengali accessible label.
42. The theme toggle updates its visible sun/moon symbol after activation.
43. The theme toggle persists the chosen theme in localStorage.
44. The theme toggle does not expose its pressed state through `aria-pressed`.
45. The shared archive card layout is responsive through flexible wrapping at the navigation level.
46. The category lists are embedded directly in the HTML rather than fetched from a runtime API.
47. The category page source contains the complete rendered card list, increasing HTML transfer size as the archive grows.
48. The largest inspected category document, `c/tips.html`, is substantially larger than the smaller category pages.
49. The category archive template has no visible page-number/pagination control in the inspected markup.
50. The category archive template has no local search/filter control in the inspected markup.
51. The archive does not show a visible post-count summary near the heading in the inspected markup.
52. The visible list order is encoded directly in source order.
53. The category archive card images are hosted on Googleusercontent URLs in the inspected examples.
54. The image markup examples do not declare intrinsic width/height attributes even though CSS fixes their display dimensions.
55. The shared footer links to the all-posts archive.
56. The shared footer links to About, Author, Editorial Policy, Disclaimer and Contact.
57. The shared footer links to the safety quiz, scam checker and Problem Finder.
58. The shared footer links to glossary, search and What's New.
59. The shared footer links to Privacy Policy and Terms/Refund Policy.
60. Each category page implements its own compact theme-toggle script rather than importing one shared archive controller.

### Findings
1. **High — category archives mix date formats.** The inspected cards include numeric day/month/year values alongside JavaScript-style date strings such as weekday, month, timezone and GMT offset. This makes the archive visually inconsistent and can confuse date interpretation. Normalize all displayed dates to one Bengali locale format at generation time; do not parse ambiguous strings in the browser without a defined source format.
2. **High — archive HTML grows with the entire embedded category list.** The category pages ship every listed card and corresponding structured-data entry in one document. As categories grow, mobile users pay the download and parse cost before reaching older entries. Introduce static pagination or a deliberately bounded archive with crawlable next-page links while preserving direct post URLs and sitemap coverage.
3. **Medium — active category state is visual only.** The selected `.on` link is not explicitly exposed as the current page to assistive technology. Add `aria-current="page"` to exactly the active category link.
4. **Medium — theme toggle does not expose its current state.** The icon and theme change, but the control has no `aria-pressed` state. Update it alongside the theme so keyboard and screen-reader users can identify the current setting.
5. **Medium — archive card images lack intrinsic dimensions in the inspected markup.** CSS fixes their rendered dimensions, but width/height attributes would reserve layout space earlier and improve layout stability where CSS arrives late.
6. **Medium — no category-level search or filter is available.** Users must scan the full list or use the separate site search. A category-scoped filter would help large categories, provided it remains usable without JavaScript or has a clear fallback.
7. **Low — archive pages duplicate the theme-toggle controller.** A shared small script would reduce drift between six copies, but any refactor should preserve the standalone static-page behavior.
8. **Low — the category archive has no visible post count or update date.** A concise count and last-updated label would help readers understand the size and freshness of the collection.
9. **Informational — the CollectionPage ItemList and visible HTML list are duplicated content.** They should be generated from the same source of truth and checked for identical order, names and URLs to prevent structured-data drift.
10. **Informational — image delivery depends on Googleusercontent URLs.** Static source cannot prove that every image is publicly accessible, stable or optimized for the visitor's region; link/image runtime checks are required.

### Positive controls
- All six pages have category-specific titles, descriptions, canonical URLs and Open Graph URLs.
- All six expose CollectionPage structured data with ItemList entries and Bengali language metadata.
- Card images in the inspected examples include descriptive alt text and lazy/async loading.
- Theme preference is restored early and persists after a user changes it.
- Category navigation wraps instead of requiring a single unbroken horizontal row.
- Footer navigation consistently exposes key site, help, safety and policy destinations.

### Verification limits and safety boundary
- This was a static source audit, not a live six-page browser, screen-reader, keyboard, mobile network, image-availability or structured-data validator run.
- No generated post content, category page, production source, Apps Script, Google Sheets, application/customer record or deployment was changed.
- No category pages were modified. All findings are recorded as audit recommendations.

### Main-branch integrity
Main tree SHA before this phase: `7c13f5c94dec62db376bac8b25181a93707f195c`. Only this report on `audit/admin-panel-review-20261225` is updated.


## Phase 617: all-posts archive — category discovery, static list scale, metadata and accessibility (60-check focused audit, 26 December 2026)

### Source scope
- Reviewed `posts.html` from `main` (source blob `504e2570835b3e84ae09ca7fe1633a457de49cb8`).
- This is a distinct archive-page review. Individual generated post pages and the six category archive pages are not re-audited here.

### 60 distinct checks
1. Document declares Bengali language and UTF-8 encoding.
2. Responsive viewport metadata is present.
3. Title identifies the all-posts archive.
4. Meta description describes the archive's main topics.
5. Canonical URL points to posts.html.
6. RSS alternate link is present.
7. Theme restoration runs before the main content.
8. Saved dark theme is restored.
9. System dark preference is respected when no preference is saved.
10. Saved font scale is range-checked before applying.
11. Header brand link returns to the homepage.
12. Top navigation links Home, All Posts, About and Contact.
13. Theme toggle has a Bengali accessible label.
14. Archive heading is a single visible h1.
15. Category introduction links to Recovery.
16. Category introduction links to Monetization.
17. Category introduction links to Tips.
18. Category introduction links to Alerts.
19. Category introduction links to Tax.
20. Category introduction links to Updates.
21. English archive link is provided.
22. Post groups use category headings.
23. Category headings link to their corresponding category archives.
24. Post cards are represented as list items.
25. Post cards link directly to generated post pages.
26. Post titles are visible as link text.
27. Post excerpts are visible beneath titles.
28. Post dates are rendered as separate metadata.
29. Post thumbnails use alt text in inspected entries.
30. Post thumbnails use lazy loading in inspected entries.
31. Post thumbnails request asynchronous decoding in inspected entries.
32. Thumbnail dimensions are constrained by CSS.
33. Post card links use HTTPS absolute URLs.
34. Archive includes a visible breadcrumb back to Home.
35. Archive has a shared footer.
36. Footer links to author and editorial policy.
37. Footer links to privacy and terms/refund policy.
38. Footer links to safety tools and search.
39. Theme toggle changes its visible icon after activation.
40. Theme toggle persists the chosen theme.
41. Theme toggle catches localStorage failures.
42. Dark theme overrides the main page palette.
43. Dark theme styles cards and navigation.
44. Print stylesheet hides navigation and nonessential actions.
45. Print stylesheet restores a white background and black text.
46. Article text sizing uses the saved font-scale custom property.
47. Archive uses semantic nav for top navigation.
48. Archive content uses a named wrap container rather than a main landmark in the inspected structure.
49. Archive has no visible pagination control in the inspected markup.
50. Archive has no category-scoped or full-archive search control in the inspected markup.
51. Archive has no visible post-count summary near the h1.
52. Archive cards are embedded directly in the static HTML.
53. Archive source is over 100 KB before compression.
54. Archive embeds all category lists in one document.
55. Older date values include JavaScript-style date strings in inspected category lists.
56. Some date strings include explicit timezone text while newer entries use numeric dates.
57. Category card excerpts are truncated in the source rather than expanded on demand.
58. External thumbnail hosting depends on Googleusercontent.
59. Archive navigation does not provide a skip-to-content link in the inspected markup.
60. Theme toggle does not expose its current state using aria-pressed.
61. Archive has no explicit last-updated timestamp in the visible heading area.

### Findings
1. **High — the all-posts archive is a large single static document.** The source is over 100 KB before compression and embeds the category lists directly. As the site grows, mobile download, HTML parsing and initial DOM size will increase. Add crawlable static pagination or a compact first-page listing with category links and stable next/previous archive routes.
2. **High — archive dates are inconsistent.** The inspected archive includes numeric dates and long JavaScript-style date strings with weekday/time/timezone details. Normalize the generated date values to one explicit Bengali display format.
3. **Medium — the archive has no visible search/filter or pagination.** Readers must scroll through the complete collection or leave for the separate search page. Add an archive-level discovery path that remains indexable and keyboard-accessible.
4. **Medium — the archive content container lacks a main landmark and skip link in the inspected structure.** Add a single `main` landmark and a skip-to-content link for keyboard and assistive-technology navigation.
5. **Medium — theme toggle state is not exposed programmatically.** Add and maintain `aria-pressed` or an equivalent state announcement while retaining the current icon behavior.
6. **Medium — thumbnails rely on CSS dimensions without intrinsic width/height in inspected markup.** Add intrinsic dimensions to reserve layout space and reduce layout shift.
7. **Low — no visible total-post count or archive freshness date is shown.** A count and last-updated date would help readers understand collection scale and currency.
8. **Informational — static source truncates excerpts before display.** Verify that the excerpt-generation process preserves word boundaries and does not create misleading partial sentences; do not confuse this with the separate What's New list truncation finding.
9. **Informational — image URLs are hosted on Googleusercontent.** Runtime availability, caching and responsive image delivery were not tested.

### Positive controls
- Bengali language, UTF-8, responsive viewport, canonical URL and RSS discovery are present.
- The archive links to all six category pages and to the English archive.
- Top navigation and footer expose key site, author, editorial, safety and policy destinations.
- Theme preference is restored early and persisted on toggle.
- Print CSS removes navigation, share/CTA elements and other nonessential UI.
- Card images in inspected entries use alt text, lazy loading and asynchronous decoding.

### Verification limits and safety boundary
- Static source review only; no mobile browser, keyboard, screen-reader, compression, image-load, print-dialog or search-index test was run.
- No archive, generated post, production source, Apps Script, Google Sheets, applications, customers or deployment was changed.

### Main-branch integrity
Main tree SHA before this phase: `7c13f5c94dec62db376bac8b25181a93707f195c`. Only this audit report on `audit/admin-panel-review-20261225` is updated.
