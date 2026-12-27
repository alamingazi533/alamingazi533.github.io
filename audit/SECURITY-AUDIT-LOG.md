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

## Latest audit checkpoint
- Audited through **F-958**.
- Latest batch: **0 PASS, 1 WARN, 0 FAIL**.
- Next check: **F-959**.


## F-956 — Admin post-list response has no pagination or result cap
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The password-protected `listPosts` action reads the entire Posts sheet using `getDataRange().getValues()`, iterates every non-empty post row, includes the complete post `content` plus media URLs and metadata in each item, and returns the full array. No page, offset, cursor, maximum result count, or truncation is applied in this handler.
- **Assessment:** This is an authenticated admin endpoint, so it is not a public data-disclosure finding. As the post archive grows, the full content payload and full-sheet scan can increase Apps Script execution time, response size, and admin-panel loading time; sufficiently large responses may become unreliable.
- **Recommendation:** Add bounded server-side pagination (stable ID/cursor preferred over mutable row offsets) and load full post content only when opening an individual post for editing. Preserve current authorization and existing post data.
- **Runtime status:** Static source review only; not runtime-tested. Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct endpoint from F-945 public `getPosts`, F-947 `listTrash`, and F-949 `listSubscribers`; same general performance pattern, but separately scoped admin post-list response.


## F-957 — Comment submission does not verify that the target post exists and is publicly published
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `addComment` handler trims `data.postId`, checks only that it is non-empty, then proceeds through spam/rate/CAPTCHA checks and appends the comment with that supplied ID. The handler does not look up the ID in the Posts sheet or verify that the target post exists, is published, and is not draft/private/scheduled.
- **Assessment:** A caller can submit comments against arbitrary, nonexistent, draft, private, or not-yet-published post IDs. With the default setting, qualifying comments are stored as approved. This can create orphaned or misleading moderation records and trigger administrator email/Telegram notifications for comments that cannot correspond to a publicly available post. Existing CAPTCHA and rate controls reduce automated abuse but do not establish the target post's eligibility.
- **Recommendation:** Before appending, resolve the supplied post ID against the Posts sheet using the canonical post-ID helper and require the post to be currently public/published (not draft/private/future scheduled). Reject invalid targets without writing or notifying. Keep current spam, CAPTCHA, and rate-limit protections.
- **Runtime status:** Static source review only; not runtime-tested. Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-937 public comment-list pagination and F-929/F-939 comment moderation row-boundary checks; this finding concerns comment creation target authorization.


## F-958 — Public comment retrieval does not verify target post visibility
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The public `getComments` action accepts `p.postId`, scans the Comments sheet, and returns every matching row whose comment status is `approved`. The handler does not resolve the post ID against the Posts sheet or verify that the post is currently published and public (not draft/private/future scheduled).
- **Assessment:** If an unpublished or private post ID is known or discovered, its approved comments can be retrieved directly through the public endpoint even though the post itself is excluded from public post listings. This bypasses the intended post visibility boundary for comment content.
- **Recommendation:** Validate the requested post ID against the Posts sheet before returning comments; require an existing, currently published, public post. Return an empty/not-found response for draft, private, invalid, or future-scheduled posts. Preserve the approved-comment filter.
- **Runtime status:** Static source review only; not runtime-tested. Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-957, which concerns creating comments against invalid/unpublished posts. F-958 concerns reading already-approved comments from a non-public post; also distinct from F-937 pagination/result-limit concerns.


## F-959 — Concurrent blog subscription requests can create duplicate email rows
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The public `subscribeToBlog` handler reads the Subscribers sheet, scans existing email values, and then calls `appendRow` when no match is found. No lock or atomic uniqueness check protects the read-then-append sequence.
- **Assessment:** Two overlapping requests for the same email can both observe no existing row and append duplicate pending subscriptions. This can inflate subscriber counts and create repeated confirmation messages or duplicate digest recipients (the digest has an in-memory per-run dedupe, but that does not prevent duplicate stored rows).
- **Recommendation:** Serialize the duplicate-check/append sequence with a script lock and recheck inside the lock; optionally normalize and deduplicate existing rows through a separate, reviewed maintenance process. Do not delete existing rows automatically.
- **Runtime status:** Static source review only; not runtime-tested. Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-72/F-404/F-536 subscriber deletion/duplicate race observations, which concern other subscriber operations; this check is specifically the public subscription create path.

## F-960 — Weekly digest records completion even when delivery is partial or fails
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `sendWeeklyDigest` catches and ignores individual `MailApp.sendEmail` errors, increments `sent` only on successful calls, but writes `DIGEST_LAST = Date.now()` after the loop regardless of how many sends failed or whether any recipient was successfully mailed.
- **Assessment:** A transient MailApp failure or quota/recipient error can leave some confirmed subscribers without the weekly digest, while the five-day suppression marker prevents an immediate retry. The function returns a sent count but does not persist a failed-recipient retry queue or expose per-recipient failures.
- **Recommendation:** Track attempted/success/failed counts and persist a bounded retry state for failures; set the completion marker only according to an explicit partial-delivery policy. Avoid blind full-batch retries that could resend to recipients who already received the digest.
- **Runtime status:** Static source review only; not runtime-tested. Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Related to prior scheduled-notification delivery findings, but this is the weekly email digest path and its own global suppression marker.

## F-961 — Backup restore staging does not validate CSV headers against the selected sheet schema
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `restoreBackupSheet_` verifies the selected file checksum when a manifest exists, parses CSV syntax, pads rows to the widest row, and writes the result into a new staging tab. It does not compare the first row against the expected header schema for the requested sheet before creating/populating the tab. The preview helper reports headers but does not enforce a schema match in the restore handler.
- **Assessment:** A syntactically valid CSV with the wrong sheet's columns or a modified header can be staged as if it were the selected sheet. The workflow does not overwrite the live sheet, which limits immediate impact, but a user may mistake an incompatible staging tab for a restorable backup.
- **Recommendation:** Define expected headers/schema per supported sheet and reject mismatches before creating the staging tab; show the detected and expected headers in the preview. Preserve the current staging-only behavior.
- **Runtime status:** Static source review only; not runtime-tested. Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Related to F-923/F-853 expected-schema warnings, but this entry documents the specific restore staging code path reviewed here; re-check whether those earlier records cover the same function before treating it as a separate remediation item.

## F-962 — Pending TOTP setup secret has no visible expiry
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `totpSetup` generates a secret and stores it as `TOTP_PENDING`; `totpEnable` accepts that stored value when the supplied OTP verifies, then promotes it to `TOTP_SECRET`. In the reviewed setup/enable path, no creation timestamp, expiry check, or time-based cleanup for `TOTP_PENDING` is visible.
- **Assessment:** An abandoned setup secret can remain in Script Properties indefinitely until another setup overwrites it or it is explicitly cleared. This is primarily a security-state hygiene and setup-integrity concern; it is not evidence that the secret is publicly exposed.
- **Recommendation:** Store a pending-secret creation time and enforce a short setup window during enable; clear expired pending state. Keep the active TOTP secret and existing login checks unchanged.
- **Runtime status:** Static source review only; not runtime-tested. Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Related to prior TOTP pending-state/concurrency findings (including F-263/F-266/F-269/F-272/F-645/F-695), but this check is specifically the absence of a pending-secret expiry in the setup-to-enable lifecycle; compare against those earlier scopes before counting as a unique root cause.

## Latest audit checkpoint
- Audited through **F-962**.
- Latest batch: **0 PASS, 4 WARN, 0 FAIL**.
- Next check: **F-963**.


## F-963 — Legacy post IDs are derived from mutable sheet row numbers
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `getPostId(row, rowIndex)` returns the stored ID when present, but for legacy rows with an empty ID column it returns `"r" + rowIndex`. The source comment explicitly describes this as row-index-based compatibility for older posts.
- **Assessment:** A legacy post without a stored ID can receive a different public identifier after rows above it are inserted, deleted, or reordered. Links, comment associations, share URLs, or cached references using the prior `rN` identifier may then point to a different post or stop resolving. This is a content-link stability issue, not evidence of unauthorized access.
- **Recommendation:** During a controlled migration, assign and persist a unique stable ID to every legacy post before relying on it in public URLs. Keep a redirect/alias map for previously issued `rN` links; do not bulk-edit production rows without a backup and explicit approval.
- **Runtime status:** Static source review only; not runtime-tested. Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-151/F-646/F-680/F-701/F-797 static-page slug collision checks; this finding concerns the source post identifier itself for legacy rows.

## F-964 — JSON-LD metadata is embedded in an HTML script context without script-safe escaping
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `renderPostSEOPage` builds `articleSchema` with `JSON.stringify(...)`, then concatenates it directly between the opening `<script type="application/ld+json">` and closing script tag. The serialized JSON is not escaped for the HTML script-data context; standard JSON serialization does not neutralize a literal `</script>` sequence in a stored title, description, or category value.
- **Assessment:** If a post field contains a crafted closing-script sequence, the browser can terminate the JSON-LD script element early and parse following injected markup/script as HTML. The affected fields are sourced from stored post data, so practical exploitability depends on who can write or modify posts; this static finding does not establish that an untrusted public user can author posts. It can also corrupt structured metadata.
- **Recommendation:** Serialize JSON-LD using an HTML-script-safe encoding that escapes at least `<` (for example, replace literal less-than signs with the JSON escape sequence `\\u003c` after JSON serialization). Apply the same context-aware handling to every value inserted into script elements; do not rely on HTML-attribute escaping for script data.
- **Runtime status:** Static source review only; no browser exploit test performed. Candidate V6 is not confirmed as deployed.
- **Duplicate check:** No exact prior finding recorded for JSON-LD script-context escaping; distinct from ordinary HTML attribute escaping in the surrounding meta tags and from comment/post authorization findings.


## F-965 — App share-preview metadata uses context-appropriate HTML attribute escaping
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `renderAppSEOPage_` derives the app preview title and description from stored app fields, then applies `escapeForHtmlAttr` to the title, description, canonical URL, Open Graph title/description/image/URL, and Twitter title/description fields before inserting them into HTML attributes. The app ID is URL-encoded when constructing the destination URL, and the icon field is accepted only when it begins with HTTP(S).
- **Assessment:** The reviewed app share-preview metadata path applies the appropriate attribute escaping and URL encoding to the dynamic values examined. This check does not assess the safety of the remote image host itself.
- **Runtime status:** Static source review only; not runtime-tested. Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-964, which concerns JSON-LD embedded in a script-data context on post previews; this check is limited to app-preview HTML attributes.

## F-966 — Static post-page head metadata escaping
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `sgHead` and `sgHeadEn` apply `sgEsc` to the generated page title, meta description, and canonical URL before inserting them into HTML. The reviewed `sgEsc` helper encodes ampersands, angle brackets, double quotes, and apostrophes.
- **Assessment:** The dynamic head metadata fields reviewed are escaped for their HTML text/attribute contexts, reducing the risk of malformed metadata or markup injection through post titles, descriptions, and canonical values.
- **Runtime status:** Static source review only; not runtime-tested. Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-964's JSON-LD script-data context; this is the static page HTML head metadata path.

## F-967 — Markdown link renderer restricts link schemes
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `sgInline` first HTML-escapes the supplied content, then recognizes Markdown links only when the destination matches an HTTP(S) URL, a root-relative path, or a query-relative path. The link label is therefore escaped before insertion, and the destination grammar does not accept `javascript:`, `data:`, or other arbitrary schemes.
- **Assessment:** The reviewed static-post Markdown link renderer does not directly turn arbitrary script or data schemes into clickable links. External HTTP(S) links receive `rel="noopener"`.
- **Runtime status:** Static source review only; not runtime-tested. Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-802/F-911/F-912 media MIME validation and from application ID-link normalization; this check concerns Markdown links in generated static post content.

## F-968 — FAQ structured data escapes HTML script terminators
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `sgFaqLd` serializes the FAQPage object with `JSON.stringify(...)` and replaces every literal less-than sign with the JSON escape sequence `\\u003c` before embedding the result inside an `application/ld+json` script element.
- **Assessment:** The FAQ structured-data renderer uses script-context-safe escaping for the character that could begin a literal closing script tag. This is separate from the older `renderPostSEOPage` JSON-LD path recorded in F-964, which does not apply the same escaping.
- **Runtime status:** Static source review only; not runtime-tested. Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Not a duplicate of F-964; it verifies a separate FAQPage JSON-LD renderer that already applies the mitigation.

## F-969 — RSS feed XML text fields are escaped
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `sgFeed` passes the generated feed title, each post title, and the post-description excerpt through `sgXml`. The helper encodes ampersands and angle brackets (and also double quotes) before those values are inserted into XML text nodes. Feed links are generated through `sgUrl`, whose slug helper restricts identifiers to alphanumeric characters and truncates them to eight characters.
- **Assessment:** The reviewed dynamic RSS text fields are XML-escaped, so markup characters in post content do not directly break the feed's XML structure. The separate short-slug collision concern remains tracked under earlier audit findings and is not cleared by this check.
- **Runtime status:** Static source review only; not runtime-tested. Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-752's invalid-date fallback and F-753's feed result limit; this check is specifically XML text escaping.

## F-970 — Dynamic sitemap XML location values are escaped and post IDs URL-encoded
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `renderSitemapXml` URL-encodes each post ID when constructing its query URL, then applies `escapeForHtmlAttr` to the resulting `<loc>` text value. That helper encodes ampersands and angle brackets as well as quotes before the value is inserted into the XML document. The other sitemap fields are generated from fixed frequency/priority values and formatted dates.
- **Assessment:** The reviewed dynamic sitemap location values are encoded for URL use and escaped for XML text insertion. This check does not re-verify sitemap reachability, indexing, completeness, or production deployment.
- **Runtime status:** Static source review only; not runtime-tested. Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from earlier sitemap coverage/short-post findings; this check is limited to XML serialization of the generated location values.


## F-971 — Post creation and editing have no server-side text-length limits
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The admin `addPost` action trims and checks only that title/content are non-empty; it does not enforce maximum lengths for title, content, or category before writing. The `editPost` action similarly writes supplied title/content/category values through `sanitizeCell` without server-side length bounds.
- **Assessment:** These are password-protected admin actions, so this is not a public unauthenticated write path. However, an oversized value can exceed Google Sheets cell limits or substantially increase request, sheet, backup, cache, and static-page processing costs. The absence of a server-side limit also means the frontend is not the final validation boundary.
- **Recommendation:** Enforce documented maximum lengths on the server for title, content, and category in both add/edit actions; reject oversized input before creating Drive files or modifying Sheets. Choose limits compatible with the intended post length and existing content; do not truncate existing posts automatically.
- **Runtime status:** Static source review only; not runtime-tested. Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-956, which concerns unbounded admin list responses; this finding concerns unbounded write input size.

## F-972 — Post revision backup errors are silently suppressed
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `savePostRevision_` wraps sheet creation, row append, and history retention cleanup in a catch-all block whose catch body is empty. The `editPost` handler calls this helper before overwriting changed title/content, but the helper does not return a success/failure result and the caller proceeds with the edit.
- **Assessment:** If PostHistory creation or append fails (for example, a Sheets service/quota/permission error), the edit can still succeed without preserving the previous version. The admin may believe revision history is available when that specific change was not backed up.
- **Recommendation:** Make the revision helper return an explicit result and surface/log failure. For content edits, consider stopping the write when the required pre-edit snapshot cannot be saved, or clearly require an explicit override. Do not silently claim a revision was captured.
- **Runtime status:** Static source review only; no induced Sheets failure test performed. Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-56 archive partial-failure and F-857 restore cleanup; this is the post-edit revision-history path.

## F-973 — Stored post revisions are truncated at 45,000 characters
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `savePostRevision_` stores `String(content || "").slice(0, 45000)` in the PostHistory Content column, while the current add/edit handlers do not enforce a 45,000-character maximum for post content.
- **Assessment:** For an existing post longer than 45,000 characters, the saved pre-edit revision omits the tail of the original content. Restoring that revision would therefore not reproduce the complete prior post. The risk is conditional on long posts, but the truncation is explicit in the source.
- **Recommendation:** Either preserve the full prior content within supported storage limits or reject edits that cannot be fully snapshotted; if chunking is required, store and verify all chunks before changing the live post. Do not silently truncate revision data.
- **Runtime status:** Static source review only; not runtime-tested. Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-971's missing input limits and F-972's silent snapshot failure; this check concerns successful-but-incomplete snapshots for long content.

## F-974 — Unrecognized post status values normalize to published
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `normPostStatus_` returns `"draft"` or `"private"` only for those exact normalized values; every other value returns an empty string. In `editPost`, whenever `p.status` is supplied, the result is written directly to the Status column. An empty Status is treated as published by the public post filter.
- **Assessment:** A typo, stale frontend value, or unexpected status string supplied to the authenticated edit action can convert a draft/private post into a publicly visible post instead of rejecting the invalid status. The endpoint requires the admin password, so this is primarily an accidental-publication/data-integrity risk rather than an unauthenticated privilege escalation.
- **Recommendation:** Validate supplied status against an explicit allowlist (for example, draft/private/published) and reject unknown values without changing the row. Preserve the current behavior only for an explicitly selected published state or an intentional empty value.
- **Runtime status:** Static source review only; not runtime-tested. Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-950/F-915 public post filtering checks; those verify the filter, while this finding concerns invalid status input being normalized into the published state.

## F-975 — Public post visibility helper fails closed for invalid stored schedule dates
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `isPostPublished` treats an empty schedule as immediately publishable, validates Date objects, and returns `false` when a non-empty stored schedule value cannot be parsed. Only a valid timestamp at or before the current time is considered published.
- **Assessment:** The public visibility helper does not interpret an invalid non-empty stored schedule value as an already-published post. This reduces accidental exposure when a malformed schedule value is already present in the Posts sheet.
- **Limitation:** This PASS applies only to the helper's handling of stored values. The separate `addPost` input path may still turn an invalid submitted `publishAt` into an empty schedule; the earlier F-914 observation remains relevant to that write path.
- **Runtime status:** Static source review only; not runtime-tested. Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-914, which concerns invalid `publishAt` input during post creation; F-975 checks how the public visibility helper treats malformed values already stored in the sheet.


## F-976 — Blocklist normalization accepts only supported identifier types
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `blockNorm_` handles only `phone`, `email`, and `txn`; unsupported type values return an empty normalized value and are ignored by matching.
- **Assessment:** Unknown blocklist types do not silently become a valid match.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** No earlier audit entry found for this helper's type allowlist.

## F-977 — Blocklist phone normalization strips formatting consistently
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** Phone normalization removes non-digits, requires at least eight digits, and compares the last ten digits.
- **Assessment:** Formatting differences such as spaces and punctuation do not prevent a match. The last-ten-digit convention is a normalization rule, not proof that a phone number is verified.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from registration phone input-length validation; this checks the blocklist comparison normalizer.

## F-978 — Blocklist email normalization is case-insensitive
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** Email values are lowercased and accepted only when they match the helper's basic non-whitespace address pattern.
- **Assessment:** Uppercase/lowercase differences do not bypass an email block entry; malformed values normalize to empty and are not treated as matches.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** No earlier audit entry found for blocklist email normalization.

## F-979 — Blocklist transaction IDs normalize case and whitespace
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** Transaction IDs are uppercased, internal whitespace is removed, and values shorter than four characters are rejected.
- **Assessment:** Case and whitespace formatting differences do not bypass a corresponding transaction-ID block entry.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from application duplicate-transaction detection; this checks the blocklist normalizer.

## F-980 — Blocklist checks both applicant and sender phone fields
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `blockedMatch_` normalizes both `data.phone` and `data.senderNumber` and compares either against phone-type block entries.
- **Assessment:** A matching blocked sender number is not overlooked merely because the applicant phone is different.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** No earlier audit entry found for this specific blocklist field coverage.

## F-981 — Blocklist email entries compare against normalized applicant email
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The helper normalizes the submitted email and compares it for exact equality only with entries whose type is `email`.
- **Assessment:** Email blocks are type-scoped and do not use partial substring matching.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Separate from F-978, which checks normalization; this checks the matching branch.

## F-982 — Blocklist transaction entries compare against normalized transaction ID
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The helper compares normalized submitted transaction ID only against `txn` entries.
- **Assessment:** Transaction blocks use exact normalized equality rather than broad substring matching.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Separate from F-979, which checks normalization; this checks the matching branch.

## F-983 — Single application status update uses an explicit allowed-status list
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `updateStatus` calls `isAllowedApplicationStatus_` and rejects a status not in the allowed set before changing the row.
- **Assessment:** Arbitrary caller-supplied status text is not directly written through this endpoint.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from post status normalization in F-974; this is the application workflow status endpoint.

## F-984 — Single application status update resolves a unique application ID under lock
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `updateStatus` obtains the script lock, resolves the application using `findUniqueMainApplicationRowById_`, and writes only after successful resolution.
- **Assessment:** The action does not rely on a client-supplied mutable row number, and duplicate/missing IDs are not treated as a successful target.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Separate from the status allowlist in F-983; this checks record targeting and serialization.

## F-985 — Payment status update uses an explicit allowed-status list
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `updatePaymentStatus` accepts only the six enumerated payment states and rejects other values before writing.
- **Assessment:** Arbitrary payment-state strings cannot be inserted through this action.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** No earlier audit entry found for this payment-status allowlist.

## F-986 — Payment status update uses a lock and unique application-ID lookup
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The action acquires a script lock and resolves the target through `findUniqueMainApplicationRowById_` before changing the payment-status cell.
- **Assessment:** The update is not targeted by a client-provided row number and concurrent payment-status updates are serialized within this project.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Separate from F-985's value allowlist; this checks record selection and concurrency.

## F-987 — Bulk application status update validates the status allowlist
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `bulkUpdateStatus` rejects any status outside its explicit four-state allowlist before processing IDs.
- **Assessment:** The bulk endpoint does not accept arbitrary status strings.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-983; this verifies the separate bulk endpoint.

## F-988 — Bulk application update caps the requested ID list at 100
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `bulkUpdateStatus` rejects an empty list and any list containing more than 100 IDs.
- **Assessment:** The request has an explicit upper bound on the number of applications it can attempt to update at once.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** No earlier audit entry found for this bulk request-size boundary.

## F-989 — Bulk application update validates each ID's type and basic shape
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** Each item must be a non-empty string, cannot be `N/A`, and cannot exceed 100 characters.
- **Assessment:** Non-string, blank, placeholder, and excessively long ID values are rejected before lookup.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Separate from F-988's list-count cap; this checks each element.

## F-990 — Bulk application update rejects duplicate IDs in one request
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The endpoint compares the normalized ID array length with the size of a `Set` and rejects duplicates.
- **Assessment:** A repeated ID cannot be processed multiple times in one bulk request.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** No earlier audit entry found for duplicate IDs within a bulk request.

## F-991 — Bulk application update resolves every requested ID before the first write
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** Under the script lock, the endpoint builds a complete `resolved` list and returns on any failed lookup before entering the subsequent write loop.
- **Assessment:** A missing or ambiguous ID discovered during preflight does not leave earlier IDs updated in that request. This does not provide rollback if a later write itself fails; the separate partial-write concern remains tracked under F-876.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-876, which concerns failures during the write phase; this checks preflight validation.

## F-992 — Private application note input has a server-side length cap
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `updateNote` converts the supplied note to a string and limits it to 2,000 characters before writing through `sanitizeCell`.
- **Assessment:** The server enforces a bound independently of frontend validation.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from public status-note messaging; this checks the private application-note action.

## F-993 — Private application note update uses authorization, lock, and unique ID resolution
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `updateNote` checks the admin password, obtains the script lock, and resolves the target using `findUniqueMainApplicationRowById_` before writing.
- **Assessment:** The private note endpoint does not accept an arbitrary row number as its target.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Separate from F-992's input-length cap; this checks access control and target selection.

## F-994 — Public statistics response contains aggregate metrics rather than applicant records
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `getStats` returns only solved count, total application count, average response minutes, and visitor count.
- **Assessment:** The public statistics endpoint does not return applicant names, phone numbers, emails, application IDs, or row data in its response object.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from receipt/status privacy checks; this verifies the separate public statistics response.

## F-995 — Public site-settings endpoint returns a fixed display-field allowlist
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `getPublicSiteSettings` constructs a fixed object containing site title, public contact/social links, channel link, and contact email; it does not serialize all Script Properties.
- **Assessment:** Script secrets and unrelated internal properties are not exposed by this endpoint. The listed contact/social fields are intentionally public-facing settings.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Separate from F-906 security-secret exposure checks; this verifies the public settings response's explicit field boundary.


## F-996 — CAPTCHA challenge token is HMAC-signed by a Script Properties secret
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `captchaSign_` computes an HMAC-SHA256 signature using `captchaSecret_`; the secret is generated and stored in Script Properties when absent.
- **Assessment:** The challenge payload cannot be altered without invalidating its signature, assuming the Script Properties secret remains private.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-997 — CAPTCHA tokens enforce a bounded timestamp window
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `checkCaptcha_` rejects tokens older than six hours and tokens timestamped more than one minute in the future.
- **Assessment:** Signed challenges are not accepted indefinitely.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-998 — CAPTCHA answers require a complete decimal value
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `checkCaptcha_` requires one or two decimal digits and exact numeric equality to the signed challenge sum; it does not rely on permissive `parseInt` parsing for signed-token answers.
- **Assessment:** Values with trailing characters or decimal suffixes are rejected.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-999 — CAPTCHA nonce is marked used for the challenge lifetime
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `consumeCaptcha_` writes a `capused_` marker keyed by the signed token nonce for 21,600 seconds, matching the six-hour token validity window.
- **Assessment:** A successfully consumed signed challenge cannot be reused while its marker remains in Cache.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1000 — CAPTCHA verification and consumption execute in one locked section
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `verifyAndConsumeCaptcha_` acquires the script lock, checks the challenge, consumes its nonce before releasing the lock, and returns false on lock/cache errors.
- **Assessment:** Concurrent requests cannot both pass the check-before-consume sequence for the same token; failure is closed.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1001 — Legacy CAPTCHA fallback accepts unsigned reusable arithmetic answers when enabled
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** When no signed token is supplied and Script Properties contains `CAPTCHA_LEGACY=on`, `checkCaptcha_` accepts the sum of caller-supplied `captchaA` and `captchaB` using permissive `parseInt`, without a signed nonce or one-time consumption.
- **Assessment:** This compatibility mode weakens the signed, one-time CAPTCHA protection if enabled. The source only documents it as a legacy fallback; deployment property state was not verified in this audit.
- **Recommendation:** Keep `CAPTCHA_LEGACY` absent/off and remove the fallback after legacy clients are retired.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1002 — Public CAPTCHA issuance endpoint has no visible issuance rate limit
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The public `getCaptcha` action directly calls `issueCaptcha_()` and returns a challenge; no rate-limit check is present in that action.
- **Assessment:** Repeated public requests can trigger repeated Apps Script executions and challenge generation, creating avoidable quota/availability exposure.
- **Recommendation:** Add a conservative issuance limit with abuse-resistant bucketing, while ensuring shared users are not blocked by a single global counter.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1003 — Public application-status lookup applies a per-ID rate limit and fails closed on limiter errors
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `status` action uses a bucket derived from the normalized application ID, allows at most ten attempts per 60-second window, and requests fail-closed behavior from `globalRateLimited_`.
- **Assessment:** Repeated requests for one application ID are throttled, and cache failure does not silently disable this endpoint's limiter.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1004 — Public application-status response masks the applicant name
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The status response uses `maskName_(...)` rather than returning the full stored applicant name.
- **Assessment:** The public status endpoint applies a name-masking step before returning the result.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1005 — Public application-status response does not serialize the full application row
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The response object is explicitly constructed from masked name, date, status, and the associated public status note fields.
- **Assessment:** Phone, email, address, payment identifiers, and the raw Main-sheet row are not included in this response object.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1006 — Receipt recovery requires a signed one-time CAPTCHA
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `getReceipt` action rejects requests without `captchaToken` or when `verifyAndConsumeCaptcha_` fails, before reading and returning receipt data.
- **Assessment:** The receipt recovery path does not rely solely on application ID and phone input.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1007 — Receipt recovery reserves rate-limit capacity atomically before lookup
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `getReceipt` action calls `reserveReceiptAttempt_(rid)` and stops when reservation fails; the helper uses a script lock and documents per-ID and overall hourly limits with fail-closed behavior.
- **Assessment:** Concurrent receipt requests cannot simply bypass the intended reservation sequence through a check-then-write race.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1008 — Admin session tokens are generated from UUID material rather than predictable counters
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `issueAdminToken_` builds the token from two UUID calls, with the `tk_` prefix.
- **Assessment:** The token value is not derived from a sequential identifier or timestamp alone.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1009 — Admin session tokens have a fixed 14-day expiry
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `issueAdminToken_` stores the token expiry as the current time plus 14 days; `isValidAdminToken_` requires the stored expiry to be later than the current time.
- **Assessment:** Session tokens are time-bounded.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1010 — Expired admin tokens are pruned when a new token is issued
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `issueAdminToken_` iterates through the token map and deletes entries whose expiry is earlier than the current time before adding a new token.
- **Assessment:** Expired entries are not intentionally retained indefinitely during normal token issuance.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1011 — Admin token storage has a bounded active-token count
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** Before storing a new token, `issueAdminToken_` removes oldest entries while the existing key count is at least 40.
- **Assessment:** The token map is capped rather than allowed to grow without limit through repeated logins.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1012 — Admin logout revokes the presented session token
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `logout` action calls `revokeAdminToken_(String(rawAuth || ""))`; the helper removes the token from the stored `ADMIN_TOKENS` map.
- **Assessment:** Logout invalidates the presented token in the stored session registry.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1013 — Changing the admin password invalidates all previously issued tokens
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `setAdminPassword` updates `ADMIN_PASSWORD` and deletes the `ADMIN_TOKENS` Script Property.
- **Assessment:** Previously issued session tokens are not retained after password rotation.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1014 — Invalid session-token strings are separated from password brute-force counting
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `authCheckValue_` recognizes the `tk_` prefix and returns a session-expired response for invalid tokens instead of passing them to the password brute-force guard.
- **Assessment:** Expired or malformed session tokens do not increment the wrong-password counter; password attempts continue through the separate guard.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1015 — Backup inspection restricts sheet names to a fixed allowlist
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `backupSheetFile_` permits only Main, Posts, Reviews, Comments, Subscribers, Visits, AdminActivity, and Trash.
- **Assessment:** Arbitrary caller-supplied sheet names are rejected before Drive file lookup.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## Latest audit checkpoint
- Audited through **F-1015**.
- Latest batch: **18 PASS, 2 WARN, 0 FAIL**.
- Next check: **F-1016**.


## F-1016 — Backup root folder is forced to private sharing
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `backupRoot_` sets an existing or newly created root folder to `DriveApp.Access.PRIVATE` with `DriveApp.Permission.NONE` before returning it.
- **Assessment:** The backup root is not intentionally left with link/public sharing by this helper.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1017 — Each newly created backup folder is explicitly private
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `createSiteBackup_` calls `folder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE)` immediately after creating the timestamped backup folder.
- **Assessment:** New backup folders receive an explicit private-sharing setting.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1018 — Backup manifest records SHA-256 digests for files present at manifest creation
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The manifest builder iterates the backup folder's files, reads each blob, and stores its name, byte size, and SHA-256 hex digest.
- **Assessment:** The manifest supports later detection of content/size changes to listed files.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1019 — Backup manifest is written after the backup payload files
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** CSV files and optional posts JSON/GitHub ZIP are created before the manifest enumeration and `backup-manifest.json` creation.
- **Assessment:** The manifest enumeration includes payload files successfully created before it; the manifest itself is not self-listed.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1020 — Malformed manifest entries can break the verifier's error-reporting path
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `verifyBackupFolder_` iterates `manifest.files`; its catch handler also reads `entry.name`. If an entry is null or otherwise lacks a usable object shape, the catch handler can itself throw instead of returning a controlled verification result.
- **Assessment:** A malformed manifest can escape the intended per-file mismatch handling and produce a generic verification failure.
- **Recommendation:** Validate every manifest entry's object shape, filename, integer size, and 64-character hexadecimal digest before iteration; use a safe fallback label in catch handlers.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1021 — SHA-256 manifest detects corruption but does not authenticate the manifest
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The verifier compares each file against a digest stored in the same Drive folder's JSON manifest; no keyed MAC or signature over the manifest is visible.
- **Assessment:** This is useful for accidental corruption detection, but an actor able to modify both a backup file and its manifest could recalculate the digest. It should not be described as tamper-proof authenticity.
- **Recommendation:** Keep backup folders private and restrict Drive editor access; if adversarial tamper evidence is required, authenticate the manifest with a separately protected secret or signing key.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1022 — Automatic backup pruning runs only after a successful verification result
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `dailySiteBackup` calls `pruneOldBackups_(4)` only when the newly created backup returns `verified === true`; otherwise it logs a verification error and retains older backups.
- **Assessment:** The daily cleanup path does not intentionally prune older backups when the new backup fails verification.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1023 — Legacy backups without a manifest remain eligible for staging restore
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `restoreBackupSheet_` logs a legacy-restore activity when no manifest exists, then continues parsing the CSV and creates a staging tab without a checksum comparison.
- **Assessment:** The staging-only design avoids directly overwriting the live sheet, but legacy input is not cryptographically integrity-checked before staging.
- **Recommendation:** Keep legacy restore clearly marked unverified and require an explicit additional confirmation before any later import from that staging tab.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1024 — Restore verifies a present manifest's CSV size and SHA-256 before parsing
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** When a manifest exists, `restoreBackupSheet_` locates the selected CSV record and rejects missing records, size mismatch, or SHA-256 mismatch before calling `csvParse_`.
- **Assessment:** A changed or unrecorded CSV is not silently staged through the manifest-backed restore path.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1025 — CSV parser rejects an unterminated quoted field
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `csvParse_` tracks quote state and throws an error when the input ends while still inside a quoted field.
- **Assessment:** Truncated CSV quoting is rejected rather than silently staged as a completed record.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1026 — CSV parser does not strictly reject misplaced quote characters
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** Outside a quoted field, `csvParse_` treats any quote character as the start of quoted mode, even when it appears after unquoted field text; after a closing quote it also accepts ordinary characters before the delimiter.
- **Assessment:** Malformed CSV such as an unquoted value containing a quote, or text appended immediately after a closing quote, may be parsed into altered field content instead of rejected.
- **Recommendation:** Enforce CSV grammar: quotes may begin only at an empty field, and after a closing quote only a delimiter, record ending, or permitted whitespace may follow.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1027 — CSV parser removes a UTF-8 byte-order mark before parsing
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `csvParse_` removes a leading `\uFEFF` before processing the first field.
- **Assessment:** A BOM-prefixed export does not become part of the first header name during parsing.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1028 — CSV parser correctly handles doubled quote escapes inside quoted fields
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** While in quoted mode, two consecutive quote characters are converted to one literal quote and the parser advances past the escaped pair.
- **Assessment:** Standard CSV-escaped quotation marks are preserved in parsed cell values.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1029 — Missing admin password does not fall back to a fixed default credential
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `getAdminPassword` returns a newly generated UUID-suffixed sentinel when `ADMIN_PASSWORD` is absent, rather than a constant usable password.
- **Assessment:** An unset Script Property does not expose a predictable default admin password.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1030 — Admin password is stored as plaintext in Script Properties
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `setAdminPassword` writes `newPw` directly to the `ADMIN_PASSWORD` Script Property, and `getAdminPassword` reads that value directly for comparisons.
- **Assessment:** The application does not hash the password before storage. Anyone with sufficient Apps Script project/property access may be able to read the stored credential.
- **Recommendation:** Plan a compatibility-safe salted password-hash migration with a one-time legacy conversion; do not change the deployed property format without a tested migration and recovery path.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1031 — Password failure counter updates are serialized with a script lock
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `adminAuthGuard_` acquires the script lock before reading and updating the shared `adm_fail` counter, then releases it in `finally`.
- **Assessment:** Concurrent password failures are less likely to overwrite one another's counter updates.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1032 — Admin password guard fails closed when lock/cache verification fails
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** Lock acquisition failure returns a temporary-unavailable response; exceptions from cache/property/password verification are caught and also return a denial response.
- **Assessment:** A verification infrastructure error does not grant password-based access.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1033 — Correct password is checked before the shared failure threshold is applied
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `adminAuthGuard_` compares the supplied value with `getAdminPassword()` before returning the locked response for a high failure count, and clears the counter after a correct password.
- **Assessment:** An unauthenticated caller cannot permanently lock out the legitimate administrator merely by filling the shared wrong-password counter.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1034 — TOTP configuration-read failure fails closed
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `twoFactorOn_` returns true if reading Script Properties throws; the request flow therefore requires token-based session behavior rather than treating the second factor as disabled.
- **Assessment:** A Script Properties read error does not silently bypass the configured second-factor gate.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1035 — Password-reset issuance requires a signed CAPTCHA token before OTP generation
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `sendResetCode` rejects requests without `captchaToken`, calls `checkCaptcha_` while holding the reset lock, and consumes the challenge before updating reset state or sending the email.
- **Assessment:** The reset flow does not use the optional unsigned legacy CAPTCHA branch when the request omits a token.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## Latest audit checkpoint
- Audited through **F-1035**.
- Latest batch: **15 PASS, 5 WARN, 0 FAIL**.
- Next check: **F-1036**.


## F-1036 — Password-reset OTP has a ten-minute validity window
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `resetPassword` rejects a missing OTP or timestamp and rejects when the creation time is more than ten minutes old.
- **Assessment:** Reset codes are not accepted indefinitely.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1037 — Password-reset OTP is invalidated after five incorrect attempts
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The reset handler checks `RESET_OTP_TRIES`; at five attempts it deletes the OTP, timestamps, and counter before returning expired.
- **Assessment:** The same reset code cannot be guessed without a bounded number of attempts.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1038 — Password-reset OTP comparison uses exact string equality
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The submitted value is converted to a string and compared directly with the saved OTP using strict inequality; it is not parsed as an integer.
- **Assessment:** Prefixes, suffixes, or partial numeric matches are not accepted.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1039 — Successful password reset clears the active reset OTP state
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** After `setAdminPassword(newPassword)` succeeds, the handler deletes `RESET_OTP`, both OTP timestamps, and `RESET_OTP_TRIES`.
- **Assessment:** The same code is not left available for another reset after success.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1040 — Password reset invalidates existing admin session tokens
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The successful reset path calls `setAdminPassword`; that helper deletes `ADMIN_TOKENS` after storing the new password.
- **Assessment:** Previously issued admin sessions are revoked by the reset flow.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1041 — Password-reset OTP is stored in plaintext Script Properties
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The reset flow stores the generated code directly in `RESET_OTP` and later reads it for direct comparison.
- **Assessment:** The short-lived reset secret is readable to principals with sufficient project/property access.
- **Recommendation:** Consider storing a keyed digest of the OTP and compare the submitted value against that digest; retain the existing expiry and attempt limits.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1042 — Password-reset issuance has a project-wide hourly send cap
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** Under the reset lock, `sendResetCode` checks the `reset_sends` cache counter and rejects at five sends in the hour; the counter is incremented before sending.
- **Assessment:** Repeated reset email issuance is bounded by a shared hourly counter.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1043 — Reset-send cache failure does not proceed to issue an OTP
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** Cache access and counter update are inside the reset handler's guarded block; an exception returns a temporary-unavailable response before the OTP email step.
- **Assessment:** A cache read/write error does not intentionally bypass the reset-send limit.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1044 — Password-reset resend reuses the current unexpired code
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** When the current OTP is younger than ten minutes and has fewer than five failed attempts, the resend path reuses it instead of creating a second active code.
- **Assessment:** Multiple recent emails do not create several simultaneously valid reset codes.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1045 — Password-reset resend does not extend the original OTP expiry
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The reuse branch updates the resend cooldown timestamp but preserves `RESET_OTP_CREATED`; reset validation uses the creation timestamp.
- **Assessment:** Repeated resends do not keep one reset code alive indefinitely.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1046 — Password-reset email destination is a fixed administrator address
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The send path passes the constant `ADMIN_EMAIL` to `MailApp.sendEmail`; no request-supplied recipient is used.
- **Assessment:** An anonymous caller cannot redirect the reset code to an arbitrary email address through this action.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1047 — Password-reset code is generated from UUID-derived data, not Math.random
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** New six-digit OTP values are derived from hexadecimal characters of a generated UUID; the source comment explicitly replaces `Math.random`.
- **Assessment:** The reset-code generation path does not rely on the ordinary non-cryptographic `Math.random` API.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1048 — TOTP verification requires exactly six numeric characters after normalization
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `totpVerify_` strips non-digits and rejects unless the resulting code length is exactly six.
- **Assessment:** Short or long numeric values are not accepted as TOTP codes.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1049 — TOTP verification allows the adjacent 30-second time steps
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `totpVerify_` tests the current time step and one step before and after it.
- **Assessment:** The verifier allows the usual small clock-drift window of three 30-second steps.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1050 — TOTP disable requires both an authenticated administrator and a valid TOTP code
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The request passes the common authentication guard; the `totpDisable` action also checks the admin password and verifies the supplied code against the stored TOTP secret before deleting the enabled state.
- **Assessment:** The disable action is not an unauthenticated toggle.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1051 — TOTP setup and enable require the administrator password
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** Both `totpSetup` and `totpEnable` compare the supplied password with `getAdminPassword()` before changing TOTP setup state.
- **Assessment:** An unauthenticated caller cannot initiate or complete TOTP enrollment through these actions.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1052 — TOTP setup secret is returned to the authenticated setup caller
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** After password verification, `totpSetup` returns the generated pending secret and an `otpauth://` provisioning URI in the response.
- **Assessment:** The provisioning secret is disclosed as part of the intended authenticated enrollment flow; the response must remain protected as credential material.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1053 — Public form-stage tracking has no visible per-visitor rate limit
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `trackFormStage` accepts a syntactically valid eight-character hexadecimal visit ID and updates the corresponding visit row, but no rate-limit helper is called in this action.
- **Assessment:** Repeated public requests may cause unnecessary Sheet reads/writes and analytics noise.
- **Recommendation:** Add a conservative rate limit for this analytics action and reject unexpected stage values rather than silently coercing them.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1054 — Public duration tracking caps a submitted duration at four hours
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `trackDuration` clamps the parsed duration to the inclusive range from zero through four hours and only processes a valid eight-character lowercase hexadecimal visit ID.
- **Assessment:** A caller cannot inflate a single recorded session duration without bound through this field.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## F-1055 — Admin post-image retrieval has no visible file-size cap
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `getPostImageData` reads the selected Drive blob in full, base64-encodes all bytes, and returns the complete data URL; no maximum blob size is checked before reading or returning it.
- **Assessment:** An unusually large stored image can create a large response and consume execution memory/time even though the action is admin-authenticated.
- **Recommendation:** Check the Drive file size before reading and enforce a conservative image-response limit, with a clear error for oversized media.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## Latest audit checkpoint
- Audited through **F-1055**.
- Latest batch: **18 PASS, 2 WARN, 0 FAIL**.
- Next check: **F-1056**.


## F-1056 — Failed reset-email delivery leaves the issued OTP and send quota state active
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `sendResetCode` consumes the signed CAPTCHA, increments the hourly send counter, and stores or reuses the OTP before calling `MailApp.sendEmail`. If email delivery throws, the handler returns `email failed` but does not roll back the send counter or clear the stored OTP. A later retry is subject to the cooldown and hourly cap and may reuse the same still-valid OTP.
- **Assessment:** A transient mail failure can report failure to the administrator while leaving a valid reset code and consumed request capacity behind. This is primarily reset-flow reliability and supportability risk; it does not by itself disclose the OTP.
- **Recommendation:** Keep the single active OTP policy, but explicitly record delivery state and provide a controlled retry path; do not silently leave a code usable after a confirmed send failure unless that behavior is intentional and clearly communicated.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-1041–F-1047, which cover OTP storage, rate limits, resend behavior, destination, and generation. This check concerns state consistency after the outbound email operation fails.

## F-1057 — Email-based password reset is blocked while TOTP is enabled
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** Both `sendResetCode` and `resetPassword` call `resetBlockedByTwoFactor_()` before issuing or accepting an email OTP; both return a recovery-required response when the helper reports TOTP is active.
- **Assessment:** An already-issued or newly requested email OTP cannot be used as a fallback to bypass enabled two-factor authentication through these reset actions.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-1050–F-1052, which cover TOTP disable and setup/enable authorization; this checks the password-reset bypass boundary.

## F-1058 — Legacy visitor-count read requires the administrator password
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `getVisitorCount` action compares `p.password` with `getAdminPassword()` and returns a wrong-password response before reading the visit total.
- **Assessment:** The legacy visitor-count endpoint does not expose the aggregate count through an unauthenticated request.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** No exact prior record found for this specific legacy visitor-count action.

## F-1059 — Detailed visitor analytics read requires the administrator password
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `getVisitStats` action checks `p.password` against `getAdminPassword()` and returns before entering the cached analytics calculation when the check fails.
- **Assessment:** The detailed visit/device analytics response is protected by the administrator password check at the action boundary.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-1058: this is the detailed analytics action rather than the legacy aggregate counter.

## F-1060 — Applicant-image retrieval restricts Drive files to designated upload folders
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `adminImage` action requires the administrator password, reads the Drive file's parent folders, and only proceeds when a parent folder is named `Registration Screenshots` or `Applicant Photos`. Its direct-blob fallback is accepted only below 1,500,000 bytes.
- **Assessment:** The endpoint does not act as a general-purpose reader for arbitrary Drive file IDs; it applies a folder allowlist before returning image data.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-1055, which concerns the separate blog-post image retrieval action and its missing size cap.

## F-1061 — Public duration tracking has no visible action-specific rate limit
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `trackDuration` accepts a syntactically valid eight-character lowercase hexadecimal visit ID, caps the submitted duration at four hours, and scans up to the latest 400 visit rows for a match. No rate-limit helper is called in this action.
- **Assessment:** Repeated public calls can cause repeated Sheet reads even when they do not change the stored duration; the per-value cap limits the data range but does not bound request frequency for this endpoint.
- **Recommendation:** Add a conservative action-specific rate limit or inexpensive duplicate-update suppression while preserving the current four-hour cap and visitor-ID validation.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Related to F-1053's missing rate limit on `trackFormStage`, but this is a separate public action with a different row-search and update path. Track both as separate endpoints, while considering one shared analytics rate-limit design.

## F-1062 — Duration tracking only raises the stored duration value
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** After locating the matching visit ID, `trackDuration` writes the submitted duration only when it is greater than the previously stored value.
- **Assessment:** A later smaller or zero duration submission cannot reduce the previously recorded maximum for that visit.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-1054's four-hour upper bound; this check covers monotonic update behavior.

## F-1063 — Form-stage tracking prevents a lower stage from replacing a higher stage
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `trackFormStage` reads the stored stage and writes the submitted stage only when the new value is greater than the previous value.
- **Assessment:** Out-of-order lower-stage events do not roll the recorded funnel progress backward.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-1053's missing rate limit and permissive stage parsing; this checks the monotonic update condition only.

## Latest audit checkpoint
- Audited through **F-1063**.
- Latest batch: **6 PASS, 2 WARN, 0 FAIL**.
- Next check: **F-1064**.


## F-1064 — TOTP state read failure blocks email-based password reset
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `resetBlockedByTwoFactor_()` returns `true` when reading Script Properties throws; both password-reset issuance and completion call this helper before proceeding.
- **Assessment:** A property-service failure cannot silently disable the TOTP reset restriction and permit email-OTP recovery.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** F-1057 covers blocking reset while TOTP is enabled; this check covers the helper's fail-closed behavior when configuration cannot be read.

## F-1065 — Security configuration status returns state indicators, not secret values
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The authenticated `securityConfigStatus` response returns only whether legacy CAPTCHA is enabled, a derived TOTP state, a boolean TOTP-enabled value, and a timestamp. It does not return the CAPTCHA secret, TOTP secret, or pending TOTP secret.
- **Assessment:** The diagnostic endpoint exposes configuration status without directly disclosing stored authentication secrets.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-1052, which reviews the authenticated TOTP setup response and its provisioning secret; this check concerns the separate security-status endpoint.

## F-1066 — TOTP seed generation uses a 160-bit output derived from UUID material
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `randomBase32_()` hashes two UUID values plus the current timestamp with SHA-256, then maps 32 digest bytes to the 32-character Base32 alphabet. Each output character carries five bits, yielding a 160-bit seed.
- **Assessment:** The generated TOTP seed has a 160-bit output space and is not based on a short human-readable phrase or `Math.random`.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-1047, which reviews password-reset OTP generation; this checks the separate TOTP seed generator.

## F-1067 — Visitor counter increment proceeds even when the optional script lock was not acquired
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** In `trackVisit`, the code calls `visitLock.tryLock(3000)` but does not inspect its boolean return value. It then reads and writes `VISITOR_COUNT` regardless; the lock variable remains non-null even when acquisition returns false, and the later release is attempted.
- **Assessment:** Under contention, multiple executions may perform an unlocked read-modify-write and overwrite one another, causing the property-based visitor total to undercount. The endpoint still separately attempts to append a visit row.
- **Recommendation:** Check the `tryLock` result before modifying the shared property. If the lock is unavailable, skip that counter update or use an atomic counter design; keep visit-row logging independent if desired.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-899, which concerns visitor-counter trimming order; this finding concerns concurrent increments in the public `trackVisit` path.

## F-1068 — Emergency TOTP disable helper clears both active and pending TOTP state
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The standalone `disableTwoFactor()` helper deletes `TOTP_ON`, `TOTP_SECRET`, and `TOTP_PENDING`, rather than leaving a pending enrollment secret behind after emergency disable.
- **Assessment:** When invoked by an authorized Apps Script project editor, the recovery helper clears the active and in-progress TOTP configuration together. It is a project-editor recovery function, not an unauthenticated web action.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-1050, which reviews the web action for authenticated TOTP disable; this checks the separate editor-level emergency recovery helper.

## Latest audit checkpoint
- Audited through **F-1078**.
- Latest batch: **4 PASS, 1 WARN, 0 FAIL**.
- Next check: **F-1069**.


## F-1069 — Visitor analytics source field is sanitized against spreadsheet formula injection
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The public `trackVisit` action applies `stripMarkup_` to `p.src`, removes leading formula-triggering characters (`=`, `+`, `-`, `@`, and whitespace), and caps the stored source value at 40 characters before appending it to the Visits sheet.
- **Assessment:** The reviewed source field has explicit formula-prefix neutralization and a bounded stored length before it is written to Sheets.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from prior CSV-export formula-injection findings; this check concerns direct public visit-source ingestion into the Visits sheet.

## F-1070 — Visitor device and location fields are markup-stripped and length-bounded
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `trackVisit` action passes the device field through `stripMarkup_(..., 30)` and the location field through `stripMarkup_(..., 60)` before appending the visit row.
- **Assessment:** These public analytics text fields are normalized and length-limited at the write boundary, reducing markup injection and oversized-cell input.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-1069, which checks the separate source/referrer field and its spreadsheet-formula prefix handling.

## F-1071 — Visitor return-visit flag is restricted to the two expected values
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `trackVisit` action stores `ret` only when the submitted value is exactly `"1"` or `"0"`; all other values become an empty string.
- **Assessment:** Arbitrary caller-supplied strings cannot be persisted in the return-visit flag column through this action.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** No prior check specifically records this field's strict two-value normalization.

## F-1072 — Public visit ID uses only 32 bits, creating a collision risk as the visit log grows
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** Each new visit ID is generated from a UUID with hyphens removed and truncated to the first eight hexadecimal characters, then used as the lookup key by the public duration and form-stage tracking actions.
- **Assessment:** Eight hexadecimal characters provide a 32-bit identifier space. As the number of visits grows, collisions become increasingly plausible; a collision can cause a later duration or form-stage update to match the wrong visit row because the lookup uses this short ID.
- **Recommendation:** Use a longer opaque visit identifier (at least 96–128 random bits) consistently in the Visits sheet and the duration/form-stage endpoints; preserve compatibility for existing rows during migration.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-1053/F-1061 rate-limit observations and F-1062/F-1063 monotonic-update behavior; this concerns identifier collision probability and cross-visit attribution.


## Latest audit checkpoint
- Audited through **F-1072**.
- Latest batch: **3 PASS, 1 WARN, 0 FAIL**.
- Next check: **F-1073**.


## F-1073 — Public review submission has no visible CAPTCHA or honeypot check
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The public `submitReview` handler validates rating/text/name and applies a shared hourly rate limit of ten submissions, then appends the review. No CAPTCHA token verification or honeypot check appears in this handler.
- **Assessment:** The hourly limit reduces volume but does not establish that a submission came from a human; automated clients may still submit low-rate review spam, creating moderation work and triggering notifications.
- **Recommendation:** Add signed CAPTCHA verification/one-time consumption or a server-validated honeypot to review submission, while retaining the current rate limit and pending moderation.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** No prior finding specifically records the public review-submission anti-automation boundary; distinct from comment/question spam controls.

## F-1074 — Reader question endpoint includes a server-side honeypot and input/rate controls
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The public `askQuestion` handler silently accepts-and-drops requests when the honeypot field is populated, requires question text between 10 and 600 characters, applies a 15-per-hour rate limit, filters likely spam, and suppresses duplicate recent questions.
- **Assessment:** The server does not rely solely on the browser's local daily limit; it independently applies multiple checks before storing reader questions.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-1053/F-1061 analytics rate-limit findings and F-957 comment-target validation; this checks the question-submission anti-spam controls.

## F-1075 — Public post-view tracking has a server-side request-rate limit
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `trackPostView` handler rejects empty post IDs and applies `globalRateLimited_("postview", 200, 60)` before acquiring the script lock or scanning/updating the Posts sheet.
- **Assessment:** The view counter endpoint has a server-side per-minute request ceiling before its sheet read/write path; the browser's own tracking behavior is not the only limit.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-945 public post-list result-size concerns and F-1061 visitor-duration rate limiting; this is the separate post-view counter endpoint.

## F-1076 — Review rating parsing accepts numeric prefixes instead of requiring a whole integer
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `submitReview` handler uses `parseInt(data.rating, 10)` and then checks only whether the parsed value is between 1 and 5. Values such as `"5junk"` or `"3.8"` therefore parse to an accepted integer.
- **Assessment:** Malformed client input can be accepted as a valid rating, weakening data integrity and making the stored rating differ from the exact submitted value.
- **Recommendation:** Require a complete integer representation (for example, a strict one-digit 1–5 match) before storing the rating.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from general review length and rating-range checks; this concerns permissive numeric parsing at the public submission boundary.

## F-1077 — Newly submitted reviews are stored as pending moderation items
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** After input and rate-limit checks, `submitReview` appends each new review with the literal status `"pending"`, rather than marking it approved.
- **Assessment:** A newly submitted public review does not automatically enter the approved public review set; it must pass the existing moderation workflow.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-952, which checks the public retrieval cap for approved reviews; this verifies the initial status assigned at submission.

## F-1078 — Public review text and display name have explicit server-side length bounds
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `submitReview` handler rejects empty review text, text longer than 2,000 characters, and names longer than 100 characters before appending the row.
- **Assessment:** The public review endpoint applies bounded text lengths on the server rather than relying only on frontend input attributes.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.
- **Duplicate check:** Distinct from F-1076's permissive rating parsing; this checks the separate review text/name size boundaries.


## Latest audit checkpoint
- Audited through **F-1078**.
- Latest batch: **4 PASS, 2 WARN, 0 FAIL**.
- Next check: **F-1079**.


## Batch F-1079–F-1098 — Public app links and review moderation

### F-1079 — Public app click/share tracking has no visible request-rate limit
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The public `trackAppClick` branch accepts an app ID and updates a counter without calling `globalRateLimited_` or another visible per-client/request ceiling.
- **Assessment:** A caller can inflate click/share statistics and cause repeated Sheet writes. Add a modest server-side rate limit while keeping the counter non-authoritative.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1080 — Public app click tracking does not exclude hidden apps
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `trackAppClick` resolves the supplied ID with `findAppRowById_` and updates its click/share column; unlike `getPublicApps` and `renderAppSEOPage_`, this branch does not check `isAppHidden_`.
- **Assessment:** A hidden app's analytics row can still be changed through the public endpoint if its ID is known. Consider refusing tracking for hidden entries.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1081 — App click/share counter updates are protected by a script lock
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `trackAppClick` obtains `LockService.getScriptLock()`, requires `tryLock(3000)`, performs the counter read-modify-write while holding it, and releases it in `finally`.
- **Assessment:** Concurrent requests do not freely race the same counter update; lock acquisition failure returns an unsuccessful response.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1082 — Public app tracking restricts the counter type to click or share
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The endpoint maps only the exact `t === "share"` value to the share column; all other values select the click column. The client cannot supply an arbitrary sheet column index.
- **Assessment:** The request parameter does not become a dynamic column selector.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1083 — App creation and editing require administrator authentication
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `saveApp` action checks `p.password` against `getAdminPassword()` before reading or changing the Apps sheet.
- **Assessment:** Unauthenticated callers cannot use this action to add or modify download-link records.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1084 — App title has a server-side length cap
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `saveApp` trims the title, limits it to 120 characters, and rejects an empty title.
- **Assessment:** The server enforces a bounded title independently of frontend input attributes.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1085 — App version has a server-side length cap
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `saveApp` trims the version and slices it to 40 characters before storage.
- **Assessment:** Version text is bounded before it reaches the sheet.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1086 — App description has a server-side length cap
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `saveApp` trims the description and slices it to 1,000 characters before storage.
- **Assessment:** Description size is bounded on the server.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1087 — App destination URL is restricted to HTTP(S) and 2,000 characters
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `saveApp` rejects URLs that do not begin with `http://` or `https://` and rejects values longer than 2,000 characters.
- **Assessment:** The stored destination cannot use script or other non-HTTP URL schemes through this action.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1088 — App icon URL is restricted to HTTP(S) and 2,000 characters
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** When an icon URL is supplied, `saveApp` applies the same HTTP(S)-scheme and 2,000-character checks.
- **Assessment:** The icon field is not accepted as an arbitrary non-HTTP URL.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1089 — New app IDs are generated server-side
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** When `saveApp` creates a new record, it writes `Utilities.getUuid()` as the ID rather than accepting a client-provided ID.
- **Assessment:** A caller cannot choose or trivially collide with another app's ID through the create action.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1090 — Editing an app preserves its ID, creation date, and click/share counters
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The edit path updates only columns 2–6 and the updated-at column 8; it does not overwrite ID, created-at, click, hidden, or share columns.
- **Assessment:** Normal metadata edits preserve the record identity and accumulated counters.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1091 — App create/edit operations are serialized with a script lock
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `saveApp` acquires `waitLock(15000)` before looking up the row and performing either the update or append, then releases it in `finally`.
- **Assessment:** Concurrent admin saves are serialized across the Apps sheet mutation.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1092 — Saving an app invalidates the public app-list cache
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** After a successful create or edit, `saveApp` calls `clearCache(["cache_getPublicApps"])`.
- **Assessment:** The public listing is not left relying solely on a stale cached app list after a successful save.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1093 — App visibility changes require administrator authentication
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `setAppHidden` action checks the administrator password before changing the hidden flag.
- **Assessment:** Anonymous requests cannot hide or reveal app entries through this action.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1094 — App visibility changes are protected by a script lock
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `setAppHidden` acquires the script lock before resolving the app row and writing its hidden flag, and releases it in `finally`.
- **Assessment:** Concurrent visibility changes are serialized.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1095 — Changing app visibility invalidates the public app-list cache
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** After writing the hidden flag, `setAppHidden` clears `cache_getPublicApps`.
- **Assessment:** The public list cache is refreshed after hide/show operations.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1096 — Deleting an app moves its record to Trash before deleting the source row
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `deleteApp` requires admin authentication, holds a script lock, reads the record, calls `moveToTrash_("app", ...)`, and only then deletes the Apps sheet row.
- **Assessment:** The action has a recovery copy in Trash before removing the active row; it also clears the public app-list cache.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1097 — Public app listing filters hidden entries, invalid destination schemes, and result count
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `getPublicApps` skips rows marked hidden, skips destinations not beginning with HTTP(S), and stops after 20 returned apps.
- **Assessment:** The public endpoint does not expose hidden app rows through the normal list and has a bounded response count.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1098 — Review moderation action does not validate row bounds or moderation status
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `reviewAction` parses `p.row` with `parseInt` and checks only that it is truthy; it does not require a row of at least 2 and no greater than `reviewSheet.getLastRow()`. For non-delete actions it writes `p.status` directly without an allowlist.
- **Assessment:** A malformed or stale row value could target an unintended row (including the header), and arbitrary status text can be stored. Validate the integer row range and allow only explicit moderation states such as pending/approved/rejected.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## Latest audit checkpoint
- Audited through **F-1098**.
- Latest batch: **17 PASS, 3 WARN, 0 FAIL**.
- Next check: **F-1099**.


## Batch F-1099–F-1118 — Comment moderation, app previews, and subscriptions

### F-1099 — Public comments are auto-approved by default unless a Script Property enables moderation
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `addComment` path sets status to `pending` only when `COMMENTS_REQUIRE_APPROVAL` equals `on`; every other state, including a missing property, sets status to `approved`.
- **Assessment:** A fresh or misconfigured deployment therefore publishes user comments immediately after the filters pass. Set moderation to fail closed by default, or explicitly verify the deployment property.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1100 — Comment submission requires a signed CAPTCHA that is verified and consumed once
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The `addComment` branch calls `verifyAndConsumeCaptcha_(data)` and rejects the request if verification or consumption fails.
- **Assessment:** The comment endpoint does not rely only on a client-side CAPTCHA answer; successful tokens are consumed atomically.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1101 — Comment submission has a honeypot early-rejection check
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** A nonempty `data.hp` returns success before any comment is written.
- **Assessment:** A common automated-form signal is discarded without creating a comment row.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1102 — Comment submissions have a global flood limit
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The endpoint applies `globalRateLimited_("comment", 30, 600)` before the sheet append.
- **Assessment:** The public path is bounded to 30 accepted attempts per ten-minute bucket, subject to the documented best-effort cache limiter.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1103 — Comment author name is capped at 60 characters
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The server trims the submitted name, supplies a generic fallback when blank, and slices the result to 60 characters.
- **Assessment:** The stored/displayed author field is bounded server-side.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1104 — Comment body is capped at 1,000 characters before storage
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The append operation stores `text.slice(0, 1000)`.
- **Assessment:** Oversized comment content cannot expand the stored comment field beyond the explicit limit.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1105 — Comment submission rejects missing post ID or empty comment text
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The endpoint trims the post ID and comment, then returns invalid when either is empty.
- **Assessment:** Blank comment submissions are rejected before persistence.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1106 — Likely spam comments are discarded before persistence
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `isLikelySpamComment(text)` is checked and matching content returns a generic success response without appending a row.
- **Assessment:** The endpoint avoids storing content identified by its spam filter and does not reveal the filter decision to the submitter.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1107 — Comment mutations do not invalidate the cached approved-comment counts
- **Result:** WARN
- **Scope:** Candidate V6 static source review.
- **Evidence:** `getApprovedCommentCounts()` caches counts for 300 seconds. The `addComment` append path and the `commentAction` moderation path do not clear `cache_approvedCommentCounts`.
- **Assessment:** Post-list comment counts can remain stale for up to the cache TTL after a new auto-approved comment is added or a comment is approved/deleted. Clear the count cache after successful mutations.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1108 — Public comment retrieval returns only approved comments
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `getComments` includes a row only when its PostId matches the request and its status is exactly `approved`.
- **Assessment:** Pending and other moderation states are not included in the public response.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1109 — The full comment moderation list requires the administrator password
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `listComments` checks `p.password` against `getAdminPassword()` before reading the comments sheet.
- **Assessment:** Unauthenticated callers cannot retrieve the moderation queue through this action.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1110 — Comment moderation actions require the administrator password
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `commentAction` checks the supplied password before deleting a comment or changing its status.
- **Assessment:** The public interface cannot invoke comment moderation without administrator authentication.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1111 — App share-preview lookup excludes hidden apps
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `renderAppSEOPage_` matches the requested app ID only when `isAppHidden_` is false; otherwise it returns the not-found/home redirect page.
- **Assessment:** A hidden app does not receive a public app-specific share-preview page through this renderer.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1112 — App share-preview metadata is HTML-attribute escaped
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The renderer applies `escapeForHtmlAttr` to title, description, canonical URL, Open Graph values, and Twitter metadata values before concatenating them into HTML.
- **Assessment:** Stored app metadata cannot directly break out of these quoted HTML attributes through this rendering path.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1113 — App share-preview pages explicitly request no indexing
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The generated head includes `<meta name="robots" content="noindex">`.
- **Assessment:** Search crawlers are instructed not to index the intermediate share-preview page.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1114 — App share-preview destination keeps the requested ID inside a fixed site URL
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** The destination is built from the fixed `SITE_URL` plus `?app=` and `encodeURIComponent(appId)`; the requested ID is not used as an arbitrary redirect URL.
- **Assessment:** The redirect destination is constrained to the site's own app route rather than a caller-supplied external destination.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1115 — Public subscription endpoint validates email syntax before storage
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `subscribeToBlog` trims and lowercases the address and rejects it unless it matches the non-whitespace email pattern.
- **Assessment:** Malformed address strings are rejected before a subscriber row or confirmation email is created.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1116 — Public subscription creation has a global hourly limit
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `subscribeToBlog` calls `globalRateLimited_("subscribe", 30, 3600)` before reading or appending subscriber records.
- **Assessment:** The public endpoint has a coarse global cap on subscription attempts; the limiter is best-effort because it uses the script cache.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1117 — Public subscriber count excludes pending, unconfirmed addresses
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `getSubscriberCount` increments only when an email exists and its status is not `pending`.
- **Assessment:** Unconfirmed sign-ups are not represented as confirmed subscribers in the public count.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

### F-1118 — Public subscriber-count response exposes only an aggregate count
- **Result:** PASS
- **Scope:** Candidate V6 static source review.
- **Evidence:** `getSubscriberCount` returns `{success:true, count:count}` and does not include email addresses or subscriber row details.
- **Assessment:** The public count endpoint does not expose the subscriber list or individual email addresses.
- **Runtime status:** Static source review only; Candidate V6 is not confirmed as deployed.

## Latest audit checkpoint
- Audited through **F-1118**.
- Latest batch: **17 PASS, 3 WARN, 0 FAIL**.
- Next check: **F-1119**.
