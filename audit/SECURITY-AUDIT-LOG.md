# Security & Reliability Audit Log

Repository: `alamingazi533/alamingazi533.github.io`  
Project: GitHub Pages + Google Apps Script + Google Sheets  
Audit record initialized: 2026-12-27  
Working branch: `audit/security-review-log-2026-12-27`

## Purpose

Keep an editable, version-controlled record of audit findings so later work can resume from the same point. This file is an audit record only; it does not change application code or production data.

## Audit baseline

- Previous audit sequence recorded through **F-953**.
- Current review source is the candidate V6 Apps Script source and/or the identified PR branch, depending on the individual check.
- Candidate V6 is a review artifact and is **not confirmed as the currently deployed Apps Script source**.
- PR #223 is open/draft and has not been merged, based on the last recorded project state.
- No merge, deployment, Apps Script version creation, or live data mutation is authorized by this log.

## Latest batch summary

| Item | Result |
|---|---:|
| Checks in batch | 2 |
| WARN | 1 |
| PASS | 1 |
| FAIL | 0 reported |

**Detail limitation:** The check names, individual descriptions, and source evidence for this two-check batch were not present in the audit handoff. They must be added when the exact check records are available; no finding IDs or details are inferred here.

## Outstanding findings carried forward

The following are previously recorded concerns. Re-check the source before implementing fixes; repeated observations should not be counted as new unique findings.

### High-priority privacy/security
- OneSignal identity binding uses a public application ID as an external identity; a server-issued, secret-derived push identity was proposed but not implemented.
- Blog image/video uploads rely on caller-supplied MIME information without confirmed file-signature validation; media sharing is public-link based.
- Registration notifications send excessive applicant personal information through Telegram/email.
- Admin activity logging includes full blocklist identifiers.
- Historical application seeding retry may append duplicate placeholder rows after partial failure.

### Reliability and data integrity
- Static/background sync has possible guard, retry, and partial-failure visibility weaknesses.
- Application archive and restore workflows may leave partial state after failures.
- Daily backup trigger replacement can lose the previous trigger if creating the replacement fails.
- Scheduled-post notification state may be marked before successful delivery.
- Telegram/OneSignal response validation has known gaps.
- GitHub snapshot/update flow has SHA validation and concurrent-update concerns.
- Duplicate Drive folder/file names may cause ambiguous selection.
- Restore schema, limits, staging collisions, and cleanup require further verification.
- Visitor counter trimming and cache-based rate limits have concurrency concerns.

### Performance and public API observations
- Public post listing has no confirmed maximum result count.
- Review aggregation scans the full Reviews sheet despite returning a limited number of reviews.
- Trash and subscriber admin listings have no confirmed pagination/result cap.
- Public post GET may run schema helpers that can write/migrate sheet columns.
- Post upload failure may leave orphaned Drive media.

## Audit rules for future entries

1. Continue numbering from **F-954**.
2. Record each check with: ID, title, result (PASS/WARN/FAIL), evidence/source location, impact, confidence, and whether it duplicates an earlier finding.
3. Do not count repeated observations as new unique vulnerabilities.
4. Distinguish static source review from runtime testing.
5. Do not claim candidate V6 is deployed unless deployment is independently verified.
6. Do not modify code, merge PRs, deploy, create Apps Script versions, or change live data unless separately and explicitly requested.
7. Preserve existing posts, applications, and user data.

## Next audit position

Resume at **F-954**. Add the two latest batch check titles and evidence when recovered, then continue with fresh, non-duplicate checks.


## F-954 — Review moderation cache invalidation
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The admin `reviewAction` handler clears both `cache_getReviews` and `cache_getHomeData` after changing a review status or deleting a review. Public `getReviews` uses the corresponding `cache_getReviews` key.
- **Assessment:** The public review list and homepage review aggregate are invalidated after moderation changes, avoiding stale approved-review content until TTL expiry.
- **Runtime status:** Static source review only; not runtime-tested.
- **Duplicate check:** No exact prior finding recorded for this specific cache invalidation behavior.

## F-955 — Post-list cache invalidation on content changes
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The reviewed handlers clear `cache_getPosts` after add/edit/delete, image update, Trash restore, and scheduled publication; these paths also clear `cache_approvedCommentCounts` where relevant. The public `getPosts` endpoint uses `cache_getPosts`.
- **Assessment:** The reviewed post mutation paths invalidate the public post-list cache rather than leaving old post content/status visible for the full cache TTL.
- **Runtime status:** Static source review only; not runtime-tested.
- **Duplicate check:** Distinct check from prior findings about public post filtering and unbounded result size.


### F-1119 — Subscription email input has no explicit maximum length
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `subscribeToBlog` trims and lowercases the supplied email and applies a syntax regex, but the branch contains no maximum-length check before scanning the Subscribers sheet and appending the value.
- **Assessment:** Oversized input can be accepted as a pending subscriber value despite not being a practically usable email address; add a standards-aligned length bound before storage.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1120 — Subscription confirmation requests have no visible rate limit
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The public `confirmSubscription` branch validates the token and then reads the complete Subscribers sheet to locate the email; no rate-limit call appears in this branch.
- **Assessment:** Repeated confirmation requests can repeatedly trigger a full-sheet scan. The token check prevents arbitrary confirmation, but does not bound request volume or scan cost.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1121 — Subscription confirmation normalizes the email before token verification
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `confirmSubscription` converts the supplied email to a trimmed, lowercase string before passing it to `subToken_` and comparing it with the stored subscriber email.
- **Assessment:** Case and surrounding whitespace differences do not create inconsistent token or subscriber lookups.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1122 — Subscription confirmation changes only pending records to confirmed
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The confirmation branch writes `confirmed` only when the matched row's current status equals `pending`; already-confirmed rows are not rewritten or re-notified.
- **Assessment:** Reopening a valid confirmation URL does not repeat the status transition or Telegram notification.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1123 — Subscription confirmation response does not interpolate the supplied email into HTML
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The HTML response uses a fixed success/failure message and applies `escapeForHtmlAttr` to the configured `SITE_URL` link; the caller-supplied email and token are not inserted into the response markup.
- **Assessment:** These request parameters cannot directly inject markup into this confirmation response.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1124 — Application-history retrieval requires the administrator password
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `getApplicationHistory` action compares `p.password` with `getAdminPassword()` and returns a wrong-password response before reading application or history rows.
- **Assessment:** The history endpoint is not exposed as an unauthenticated public lookup.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1125 — Application-history response caps the returned event list
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** After deduplication and sorting, `getApplicationHistory` returns `unique.slice(0,100)`.
- **Assessment:** A single response is limited to at most 100 history events, although the source still scans the underlying history sheets.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1126 — Admin-activity listing requires administrator authentication and caps output
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `listAdminActivity` checks the administrator password and iterates backward only while `rows.length < 100`.
- **Assessment:** The endpoint does not expose the activity log publicly and returns no more than 100 rows per request.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1127 — Blocklist listing requires administrator authentication and caps output
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `listBlocked` checks the administrator password and collects rows only while `rows.length < 300`.
- **Assessment:** The blocklist is not publicly readable through this action, and the response is capped at 300 records.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1128 — Blocklist creation allowlists record types and bounds the note field
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `addBlocked` accepts only `phone`, `email`, or `txn`, rejects an empty normalized value, and truncates the note to 200 characters before appending.
- **Assessment:** Arbitrary blocklist record types and unbounded note text are rejected before storage.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1129 — Blocklist add/remove operations have no visible shared lock
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `addBlocked` performs duplicate scan then append, while `removeBlocked` validates and deletes a row; neither branch acquires a ScriptLock around its read-modify-write sequence.
- **Assessment:** Concurrent administrator actions can race: duplicate additions may both pass the scan, and row-index deletion can target a shifted row if another removal occurs first.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1130 — Blocklist removal validates the requested row against current sheet bounds
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `removeBlocked` parses the requested row and rejects falsy values, rows before 2, and rows greater than `getLastRow()` before reading or deleting.
- **Assessment:** Header and out-of-range row numbers are rejected by this action.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## Latest audit checkpoint
- Audited through **F-1130**.
- Latest batch: **9 PASS, 3 WARN, 0 FAIL**.
- Next check: **F-1131**.
