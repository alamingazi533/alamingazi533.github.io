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
