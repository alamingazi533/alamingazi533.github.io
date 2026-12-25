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
