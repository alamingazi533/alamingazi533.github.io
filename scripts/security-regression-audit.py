#!/usr/bin/env python3
"""Regression checks for the public admin frontend's security boundaries."""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
admin = (ROOT / "admin.html").read_text(encoding="utf-8")
site = (ROOT / "site-app.js").read_text(encoding="utf-8")
seo_tools = (ROOT / "seo-admin-tools.js").read_text(encoding="utf-8")
gs = (ROOT / "security-fixes/Candidate-V6-CAPTCHA-rate-limit.gs").read_text(encoding="utf-8")
edge_bridge = (ROOT / "security-fixes/edge-worker-candidate/AppsScript-Durable-Counter-Bridge-CANDIDATE.gs").read_text(encoding="utf-8")
checks = []

def check(name, condition, detail):
    checks.append((name, bool(condition), detail))

# F-1209: candidate Apps Script must contain the complete authenticated Durable Counter bridge.
check("Durable Counter bridge exists, pseudonymizes identities, signs fixed-policy requests, and fails closed on transport errors",
    'function consumeDurableCountersStatusCandidate_(entries)' in gs
    and 'function consumeDurableCountersCandidate_(entries)' in gs
    and 'function consumeDurableCounterCandidate_(policyId, identity)' in gs
    and 'EDGE_RATE_COUNTER_URL' in gs
    and 'endpointMatch = /^https:' in gs
    and 'questionMatch = /^https:' in gs
    and 'endpointMatch[1].toLowerCase() !== questionMatch[1].toLowerCase()' in gs
    and 'edge-counter-bucket:v1\\n' in gs
    and 'Utilities.computeHmacSha256Signature' in gs
    and 'followRedirects: false' in gs
    and 'if (code === 429) return "limited"' in gs
    and 'return "unavailable"' in gs,
    "F-1209: every referenced bridge helper must exist; identities must be HMAC-pseudonymized, Worker URL must be same-origin and exact-path, and bridge failures must be explicit")

check("Durable Counter endpoint host rejects IP literals and non-public/reserved hostnames",
    "function edgeCounterHostIsValid_(host)" in gs
    and 'host.indexOf(".") < 1' in gs
    and 'host.endsWith(".localhost")' in gs
    and 'host.endsWith(".local")' in gs
    and 'host.endsWith(".internal")' in gs
    and 'host.endsWith(".test")' in gs
    and 'host.endsWith(".invalid")' in gs
    and 'host.endsWith(".example")' in gs
    and 'edgeCounterHostIsValid_(endpointMatch[1])' in gs
    and 'edgeCounterHostIsValid_(questionMatch[1])' in gs,
    "F-1209/F-1183: Script Properties endpoints must be valid public DNS hostnames, not IPv4/alternate numeric forms or local/reserved names")

check("Standalone Durable Counter bridge applies the same strict endpoint-host validation",
    "host.indexOf(\".\") < 1" in edge_bridge
    and 'host.endsWith(".localhost")' in edge_bridge
    and 'host.endsWith(".local")' in edge_bridge
    and 'host.endsWith(".internal")' in edge_bridge
    and 'host.endsWith(".test")' in edge_bridge
    and 'host.endsWith(".invalid")' in edge_bridge
    and 'host.endsWith(".example")' in edge_bridge
    and '0x[0-9a-f]+' in edge_bridge
    and 'return host.split(".").every' in edge_bridge,
    "F-1209: the standalone copyable bridge patch must reject the same local/reserved and alternate numeric host forms as the integrated candidate")

# Generated public-page templates must retain a semantic main landmark.
# This guards the Apps Script generator; committed static HTML is checked
# separately by the browser regression workflow.
post_fn = gs[gs.find("function sgPostPage(post"):]
cat_fn = gs[gs.find("function sgCatPage("):]
check("Generated Bengali and English post pages include a main landmark",
    'function sgPostPageEn(' in gs
    and '<main id="main-content" class="wrap">' in gs[gs.find("function sgPostPageEn("):gs.find("function sgEnHubPage(")]
    and '<main id="main-content" class="wrap">' in post_fn[:post_fn.find("// ===== ক্যাটাগরি পেজ")],
    "both English and Bengali generated post templates must wrap their primary content in one main landmark")
check("Generated category pages include a main landmark",
    '<main id="main-content" class="wrap">' in cat_fn[:cat_fn.find("function sgHubPage(")],
    "the category page generator must emit a main landmark around its primary content")


check("Bulk SEO editor validates post row indexes before opening the editor",
    "const rowIndex=Number(d.p&&d.p.rowIndex);" in seo_tools
    and "Number.isSafeInteger(rowIndex)||rowIndex<1" in seo_tools
    and "window.startEditPost(rowIndex);" in seo_tools,
    "bulk SEO editor must only open an existing post editor for a positive safe-integer row index")

check("Admin secret-bearing requests are rewritten to POST",
    "new URLSearchParams(query)" in admin
    and "String(k).trim().toLowerCase()" in admin
    and "['password','newpassword','otp']" in admin
    and "method !== 'GET'" in admin
    and "nativeFetch(SCRIPT_URL, postInit)" in admin
    and "body: JSON.stringify({ __get: true, params: params })" in admin
    and "POST ব্যর্থ হলে কখনোই পাসওয়ার্ড/টোকেনসহ GET-এ ফিরে যাওয়া হয় না" in admin
    and "input.url || input.href" in admin,
    "case-insensitive password/newPassword/otp query keys must be moved from GET to POST body; credential-bearing non-GET URLs must be rejected without GET fallback")
check("Admin API requests disable browser caching and referrers",
    "cache: 'no-store', referrerPolicy: 'no-referrer'" in admin,
    "admin fetch wrapper must apply no-store and no-referrer")

check("Admin password failure throttle uses the authenticated durable counter",
    'if (pw === getAdminPassword()) return null;' in gs
    and 'policyId: "admin_password_failure"' in gs
    and 'counterStatus === "limited"' in gs
    and 'counterStatus !== "allowed"' in gs
    and 'error: "temporarily unavailable"' in gs
    and 'cache.get("adm_fail")' not in gs
    and 'cache.put("adm_fail"' not in gs,
    "F-ADMIN-AUTH: correct password must authenticate without being lockout-blocked; incorrect attempts use the fixed durable policy and bridge outages fail closed without CacheService fallback")
check("Admin stores the server-issued token in sessionStorage",
    "sessionStorage.setItem('adminPw', data.token)" in admin
    and "localStorage.setItem('adminPw'" not in admin
    and "sessionStorage.removeItem('adminPw')" in admin,
    "no persistent localStorage copy of the admin token")
check("Login submits the password by POST body",
    "method:'POST'" in admin
    and "params:{action:'login', password:pw, otp:otp || ''}" in admin,
    "login password and optional OTP must be sent in the POST body")

check("Recent visit timestamps are escaped before HTML rendering",
    "esc(v.time)" in admin,
    "recent visit timestamps from the API must be escaped before insertion into HTML")

check("Hourly visit metrics are normalized before HTML rendering",
    "const hourlyCounts = Array.isArray(data.hourly)" in admin
    and "data.hourly.map(visitMetric)" in admin
    and "hourlyCounts.map((n, h) =>" in admin
    and "data.hourly.map((n, h) =>" not in admin,
    "hourly visit values must be numeric before interpolation into chart attributes")

check("Search report metrics are normalized before HTML rendering",
    "const metric = value => { const n = Number(value);" in admin
    and "const position = value => { const n = Number(value);" in admin
    and "c: metric(x && x.c), i: metric(x && x.i)" in admin
    and "d.pages.slice(0, 10)" not in admin
    and "const tr = days.length ?" in admin
    and "days.map(x =>" in admin,
    "API-provided search report counts and positions must be normalized to finite numbers before HTML interpolation")
check("Reader question moderation uses bounded local indexes and stable fingerprints",
    "data-r=\"' + qi + '\"" in admin
    and "const byRow = {}; qs.forEach((q, qi) => { byRow[String(qi)] = q; });" in admin
    and "const r = el.getAttribute('data-r'), q = byRow[r];" in admin
    and "qtime:q.time || ''" in admin
    and "qtext:String(q.question || '')" in admin
    and "qstatus:String(q.status || '')" in admin
    and "method:'POST'" in admin
    and "Number.isSafeInteger(q._safeRow)" not in admin,
    "moderation actions must use a local array index only for UI lookup and submit a bounded record fingerprint, never a sheet row number")

render_requirements = {
    "subscriber email/date": ["esc(s&&s.email)", "esc(s&&s.date || '')"],
    "review name/text/date": ["esc(rev.name)", "esc(rev.text)", "esc(rev.date)"],
    "comment name/text/date": ["esc(c.name)", "esc(c.text)", "esc(c.date)"],
    "post title/content/id": ["const safeTitle = esc(p.title || '')",
                              "const safeShortContent = esc(shortRaw)",
                              "JSON.stringify(String(p.id || ''))"],
    "activity action/date/details": ["esc(x&&x.action||'')", "esc(x&&x.date||'')",
                                     "esc(x&&x.details||'')"],
    "trash type/date": ["esc(x&&x.type)", "esc(x&&x.date)"],
}
for name, needles in render_requirements.items():
    check("Escaped dynamic HTML: " + name, all(n in admin for n in needles),
          "reviewed backend-controlled values must be escaped before innerHTML rendering")

check("Apps manager click/share metrics are normalized before HTML rendering",
    "Number.isSafeInteger(rawClicks)&&rawClicks>=0?rawClicks:0" in admin
    and "Number.isSafeInteger(rawShares)&&rawShares>=0?rawShares:0" in admin
    and "appClicks+' বার ক্লিক · 📤 '+appShares" in admin
    and "(a.clicks||0)" not in admin
    and "(a.shares||0)" not in admin,
    "backend-provided click/share metrics must be non-negative safe integers before HTML interpolation")

check("Apps manager validates icon URLs and avoids backend data in inline handlers",
    "const appId=esc(String(a.id||''))" in admin
    and "iconUrl=safeHttpUrl(a.icon)" in admin
    and 'data-app-action="delete"' in admin
    and "box.querySelectorAll('button[data-app-action]')" in admin
    and "onclick=\"deleteAppManager(" not in admin
    and "onclick=\"editAppManager(" not in admin
    and "onclick=\"toggleAppHidden(" not in admin,
    "app icons must use HTTP(S)-only validation and app actions must read escaped data attributes instead of inline JavaScript")
check("Google indexing actions avoid inline JavaScript handlers",
    'data-google-action="submit"' in admin
    and 'data-google-id="\' + esc(String(id)) + \'"' in admin
    and "button[data-google-action]" in admin
    and "submitToGoogle(button.getAttribute('data-google-id') || '')" in admin
    and 'onclick="markGoogle(' not in admin
    and 'onclick="submitToGoogle(' not in admin,
    "post IDs and slugs must use escaped data attributes and DOM listeners, not inline JavaScript")

check("Scheduled post image URLs are protocol-validated",
    "scheduledImage=safeHttpUrl(thumbSmall(p.imageUrl,180))" in admin
    and "scheduledImage?'<img src=\"'+esc(scheduledImage)" in admin
    and "esc(thumbSmall(p.imageUrl,180))" not in admin,
    "scheduled post thumbnails from backend data must pass the HTTP(S)-only validator before img src insertion")
check("Revenue fee configuration rejects negative, malformed and excessive values",
    "function configuredApplicationFee_()" in gs
    and 'if (!/^\\d{1,7}$/.test(text)) return {value:20, valid:false};' in gs
    and "value > 1000000" in gs
    and "feeConfigValid: feeInfo.valid" in gs
    and "feeConfigValid: feeInfoM.valid" in gs
    and "d.feeConfigValid===false" in admin,
    "revenue calculations must use a bounded non-negative integer fee and visibly disclose fallback to the default")

check("Post-image duplicate scan does not load the full ImageHashes index",
    "fileIdRange.createTextFinder(fid).matchCase(true).matchEntireCell(true)" in gs
    and "let match = finder.findNext(), latest = match;" in gs
    and "hs.getRange(2, 1, hn - 1, 2).getValues()" not in gs,
    "each scan batch must look up only its required file IDs without transferring the complete ImageHashes index into memory")

print("DEBUG question-list checks:", {"bounded_scan": "const maxScanRows = 2000, batchSize = 200;" in gs, "bounded_read": "lq.getRange(startRow, 1, take, 6).getValues()" in gs, "partial_flag": "partial:cursor>1, hasMore:cursor>1" in gs, "admin_notice": "সাম্প্রতিক ২,০০০টি রেকর্ড দেখা হয়েছে" in admin})

check("Question listing scans reverse batches with an explicit partial-result flag",
    "const maxScanRows = 2000, batchSize = 200;" in gs
    and "lq.getRange(startRow, 1, take, 6).getValues()" in gs
    and "partial:cursor>1, hasMore:cursor>1" in gs
    and "সাম্প্রতিক ২,০০০টি রেকর্ড দেখা হয়েছে" in admin,
    "question listing must bound each request's sheet reads and disclose that older questions may remain")

check("Question listing credentials use authenticated POST transport",
    "JSON.stringify({__get:true,params:{action:'listQuestions',password:pwd()}})" in admin
    and "?action=listQuestions&password=" not in admin,
    "question listing must not expose the admin password in the request URL")

check("Link checker rejects obvious local/IP destinations and never follows redirects",
    "const isIpLiteral = /^\\d{1,3}(?:\\.\\d{1,3}){3}$/.test(host) ||" in gs
    and "/^(?:(?:0x[0-9a-f]+|\\d+)(?:\\.(?:0x[0-9a-f]+|\\d+))*)$/i.test(host)" in gs
    and "const authorityMatch = u.match(" in gs
    and "new URL(u)" not in gs
    and 'host.endsWith(".localhost")' in gs
    and 'host.endsWith(".local")' in gs
    and 'host.endsWith(".internal")' in gs
    and "followRedirects: false" in gs
    and "redirectsFollowed:false" in gs,
    "link checker must reject literal IPs/local hostnames and avoid following redirect chains")

link_checker = gs[gs.find('if (p.action === "checkLinks")'):gs.find('if (p.action === "listScheduledPosts")')]
check("Link checker validates malformed authorities and ports before any fetch",
    'urls.slice(0, 8)' in link_checker
    and 'x00' in link_checker and 'x1f' in link_checker
    and 'authority.indexOf("@") >= 0' in link_checker
    and 'authority.charAt(0) === "["' in link_checker
    and '["80","443"].includes(port)' in link_checker
    and '(protocol !== "http" && protocol !== "https")' in link_checker
    and 'destination not allowed' in link_checker
    and link_checker.find('destination not allowed') < link_checker.find('UrlFetchApp.fetch(u'),
    "reject malformed/control-character URLs, userinfo, IPv6 literals, unusual ports and non-HTTP schemes before UrlFetchApp")

check("Link checker keeps DNS rebinding limitation explicit",
    'followRedirects: false' in link_checker
    and 'UrlFetchApp.fetch(u' in link_checker
    and 'getResponseCode()' in link_checker,
    "static URL checks do not establish connection-time DNS/IP enforcement; F-1183 must remain WARN until a trusted IP-enforcing boundary exists")

check("Review-request email uses an atomic reservation before MailApp send",
    'const stateKey = "REVIEW_STATE_" + appId;' in gs
    and 'reservation = "SENDING:" + Date.now() + ":" + Utilities.getUuid();' in gs
    and "if (!lock.tryLock(3000)) return;" in gs
    and "MailApp.sendEmail(applicantEmail, subject, body);" in gs
    and 'props.setProperty("REVIEW_SENT_" + appId, "1");' in gs,
    "concurrent completion requests must reserve one review-email event under ScriptLock before sending")

check("Manual and deferred static sync use atomic owner claims",
    "function claimSyncRun_()" in gs
    and "lock.tryLock(3000)" in gs
    and 'pr.setProperty("SYNC_OWNER", owner)' in gs
    and 'if (pr.getProperty("SYNC_OWNER") !== owner) return false;' in gs
    and "const claim = claimSyncRun_();" in gs
    and "finally { releaseSyncRun_(owner); }" in gs,
    "sync start must atomically claim ownership and only its owner may refresh/release the run")

check("Snapshot and full-sync actions report snapshot/static-sync failures",
    "snapshot published but static sync failed:" in gs
    and 'throw new Error("snapshot publish failed:' in gs,
    "successful snapshot publication must not hide a failed static page sync")

retry_helper_start = gs.find("function queueSyncRetry_(context, error)")
retry_helper_end = gs.find("function scheduleSync_(ms)", retry_helper_start)
retry_helper = gs[retry_helper_start:retry_helper_end] if retry_helper_start >= 0 and retry_helper_end > retry_helper_start else ""
check("Deferred sync records failures and schedules bounded retries",
    'pr.setProperty("SYNC_LAST_ERROR", failure)' in gs
    and 'pr.deleteProperty("SYNC_LAST_ERROR")' in gs
    and 'function queueSyncRetry_(context, error)' in retry_helper
    and 'pr.setProperty("SYNC_RETRY_COUNT", String(retry))' in retry_helper
    and 'if (retry <= 3)' in retry_helper
    and 'scheduleSync_(delay)' in retry_helper,
    "deferred failures must be visible and retried only a bounded number of times")

check("Skipped backup does not refresh actual backup timestamp",
    'prp.setProperty("BACKUP_CHECK_LAST", new Date().toISOString())' in gs
    and 'prp.setProperty("BACKUP_LAST", new Date().toISOString())' not in gs,
    "unchanged checks must not pretend a new backup artifact was created")

check("Missing GitHub ZIP export prevents backup fingerprint from suppressing retry",
    "const zipRequired = !!githubTokenForBackup;" in gs
    and "(!zipRequired || previousZipOk)" in gs
    and 'prp.deleteProperty("BACKUP_FP")' in gs
    and 'prp.setProperty("BACKUP_ZIP_OK", githubZipIncluded ? "1"' in gs,
    "a failed optional ZIP export must be retried on a later unchanged backup run")

check("Static backlog alert reports unavailable hash-map state",
    'alertOnce_("hashmap",' in gs
    and "SG_HASHES_UNAVAILABLE" in gs,
    "the checker must not silently skip backlog detection when the hash map is malformed")

check("Single and bulk status updates notify only on actual transitions",
    "const previousStatus = String(sheet.getRange(rowNum,16).getValue() || \"\");" in gs
    and "const previousStatus=String(sheet.getRange(resolved.row,16).getValue()||\"\");" in gs
    and "let updatedCount=0, changedCount=0;" in gs
    and "if(previousStatus===String(p.status)) return;" in gs
    and "changed:statusChanged" in gs,
    "repeat saves with the same status must not send duplicate status notifications")

check("Activity and application history append/trim operations use a dedicated user lock",
    gs.count("const logLock = LockService.getUserLock();") == 2
    and gs.count("held = logLock.tryLock(5000);") == 2
    and gs.count("logLock.releaseLock()") == 2
    and "AdminActivity log skipped: user lock unavailable" in gs
    and "ApplicationHistory log skipped: user lock unavailable" in gs,
    "both append-and-retention sequences must serialize under a dedicated user lock, report lock failure, and release in finally")

check("Revision history scans bounded reverse batches and reports incomplete scans",
    "const maxScanRows = 3000, batchSize = 500;" in gs
    and "Math.min(batchSize, cursor - 1, maxScanRows - scannedRows)" in gs
    and "hs.getRange(startRow, 1, take, 5).getValues()" in gs
    and "partial:partial,hasMore:cursor>1" in gs
    and "সাম্প্রতিক ৩,০০০টি রেকর্ড পরীক্ষা করা হয়েছে" in admin,
    "revision listing must avoid a full-sheet read and clearly report when its bounded scan may omit older revisions")

check("Revision history credentials are sent through authenticated POST",
    "fetch(SCRIPT_URL, {method:'POST'" in admin
    and "JSON.stringify({__get:true,params:{action:'listRevisions',password:pw,id:p.id}})" in admin
    and "'?action=listRevisions&password='" not in admin,
    "revision history requests must not put the admin token in the URL")

check("Scheduled-post listing is paginated and excludes full post bodies",
    'const offsetText = String(p.offset == null ? "0" : p.offset).trim();' in gs
    and 'const limitText = String(p.limit == null ? "50" : p.limit).trim();' in gs
    and 'limit > 100' in gs
    and 'postSheet.getRange(2, 1, lastRow - 1, 13).getValues()' in gs
    and 'content: r[2]' not in gs[gs.find('if (p.action === "listScheduledPosts")'):gs.find('if (p.action === "getRevenue")')]
    and 'posts:page,total:total,offset:offset,limit:limit,nextOffset:' in gs
    and "apiGet('listScheduledPosts',{offset:requestedOffset,limit:pageSize})" in admin
    and "data-scheduled-page" in admin,
    "scheduled-post responses must be bounded, paged, and omit full content while the admin UI supports page navigation")

check("Admin post image URLs are protocol-validated",
    "const safeImageUrl = safeHttpUrl(p.imageUrl)" in admin
    and "function safeHttpUrl(u)" in admin
    and "const candidate = /^https?:" in admin
    and "parsed.protocol !== 'https:'" in admin,
    "post image URLs must use the HTTP(S)-only validator")

check("Review moderation validates backend row IDs before rendering actions",
    "const row = Number(rev && rev.rowIndex);" in admin
    and "const validRow = Number.isSafeInteger(row) && row > 0;" in admin
    and "function reviewAction(row, status){\n  row = Number(row);\n  if(!Number.isSafeInteger(row) || row < 1 || !['approved','rejected','delete'].includes(status)) return;" in admin,
    "review actions must be rendered and executed only for positive safe-integer row IDs and known statuses")
check("Comment moderation validates backend row IDs before rendering actions",
    "const row = Number(c && c.rowIndex);" in admin
    and "function commentAction(row, status){\n  row = Number(row);\n  if(!Number.isSafeInteger(row) || row < 1 || !['approved','rejected','delete'].includes(status)) return;" in admin,
    "comment actions must be rendered and executed only for positive safe-integer row IDs and known statuses")

check("Admin URLs reject embedded credentials",
    "const parsed = new URL(candidate)" in admin
    and "parsed.username || parsed.password" in admin,
    "HTTP(S) URLs containing embedded usernames or passwords must be rejected before rendering")
check("Public blog output escapes backend text",
    "function blogEscape(s)" in site
    and ".replace(/&/g,'&amp;')" in site
    and ".replace(/</g,'&lt;')" in site
    and ".replace(/'/g,'&#39;')" in site,
    "blog text must use blogEscape")
check("Public blog media URLs reject non-HTTP(S) schemes",
    "function blogSafeUrl(s)" in site
    and "if((u.protocol !== 'https:' && u.protocol !== 'http:') || u.username || u.password) return '';" in site,
    "blog media URLs must reject javascript:, data:, and other schemes")
check("Public blog URLs reject embedded credentials",
    "u.username || u.password" in site,
    "HTTP(S) links and media URLs must not carry embedded username/password credentials")
check("Public Markdown links validate and escape URL attributes",
    ".replace(/(?<!!)\\[([^\\]\\n]+)\\]\\((https?:\\/\\/[^\\s)]+|\\/[^\\s)]*|\\?[^\\s)]*)\\)/g, (m, label, href) =>" in site
    and "blogSafeUrl(href) || '#'" in site
    and not re.search(r"""<a href="\\$2""" , site),
    "Markdown link destinations must pass through the HTTP(S)-only URL validator before HTML insertion")
check("Public Markdown images validate and escape src attributes",
    "const safeSrc = blogSafeUrl(src);" in site
    and "if(!safeSrc) return cap;" in site,
    "Markdown image sources must pass through the HTTP(S)-only URL validator before HTML insertion")
check("Saved post links validate localStorage URLs",
    "const safeSaved = a.map((item, index) => ({item, index})).filter(entry => entry.item && blogSafeUrl(entry.item.u));" in site
    and "blogSafeUrl(entry.item.u)" in site
    and "data-sv=\"' + entry.index + '\"" in site
    and "blogEscape(x.u)" not in site,
    "saved-post href values from localStorage must pass the HTTP(S)-only URL validator")


# Public post navigation links are generated from encoded identifiers, never
# copied from backend-provided URL fields.
search_page = (ROOT / "search.html").read_text(encoding="utf-8")
whats_new = (ROOT / "whats-new.html").read_text(encoding="utf-8")
check("Public home post cards encode post identifiers in local query URLs",
    "const href = '?post=' + encodeURIComponent(p.id);" in site
    and "' + href + '" in site,
    "home post-card destinations must be built from encoded post IDs")
check("Public previous/next links encode post identifiers",
    "'?post=' + encodeURIComponent(p.id)" in site
    and "blogEscape(p.title)" in site,
    "previous/next navigation must use encoded local post identifiers and escaped titles")
check("Search results derive local post paths from sanitized identifiers",
    "function slug(id){return String(id||'').replace(/[^a-zA-Z0-9]/g,'').slice(0,8).toLowerCase()}" in search_page
    and "function urlOf(p){return plain(p.content).length>=300?'p/'+slug(p.id)+'.html':'index.html?post='+encodeURIComponent(p.id)}" in search_page
    and "esc(p.u)" in search_page,
    "search result links must be generated as local paths, not trusted snapshot URL fields")
check("What's-new links derive local post paths from sanitized identifiers",
    "function slug(id){return String(id||'').replace(/[^a-zA-Z0-9]/g,'').slice(0,8).toLowerCase()}" in whats_new
    and "function urlOf(p){return plain(p.content).length>=300?'p/'+slug(p.id)+'.html':'index.html?post='+encodeURIComponent(p.id)}" in whats_new
    and "esc(urlOf(p))" in whats_new,
    "what's-new result links must be generated as local paths, not trusted snapshot URL fields")

dangerous = re.compile(r"\beval\s*\(|\bnew\s+Function\s*\(", re.I)
trash_start = admin.find("// ---------------- Applications Trash / Restore ----------------")
trash_end = admin.find("window.deleteEntry=function", trash_start)
trash_section = admin[trash_start:trash_end] if trash_start >= 0 and trash_end > trash_start else ""
delete_trash_start = trash_section.find("window.deleteTrashForever=function(row){")
restore_trash_start = trash_section.find("window.restoreTrash=function(row){")
delete_trash_fn = trash_section[delete_trash_start:restore_trash_start] if delete_trash_start >= 0 and restore_trash_start > delete_trash_start else ""
restore_trash_fn = trash_section[restore_trash_start:] if restore_trash_start >= 0 else ""
check("Applications Trash validates row IDs before rendering destructive actions",
    "const validRow=Number.isSafeInteger(row)&&row>0;" in trash_section
    and "const actions=validRow?" in trash_section
    and "restoreTrash('+row+')" in trash_section
    and "deleteTrashForever('+row+')" in trash_section
    and "Number(x.rowIndex)" not in trash_section,
    "Trash actions must only be rendered for positive safe-integer row IDs")
check("Applications Trash validates row IDs again at action boundaries",
    "row=Number(row);" in delete_trash_fn
    and "if(!Number.isSafeInteger(row)||row<=0)" in delete_trash_fn
    and "row=Number(row);" in restore_trash_fn
    and "if(!Number.isSafeInteger(row)||row<=0)" in restore_trash_fn,
    "Trash restore and permanent-delete handlers must reject invalid row IDs before confirmation or API calls")

check("No dynamic code execution sinks in admin/public scripts",
    not dangerous.search(admin) and not dangerous.search(site),
    "eval() and new Function() are not permitted")
check("Print receipt escapes dynamic fields before document.write",
    "w.document.write(" in site
    and "blogEscape(d.id)" in site
    and "blogEscape(d.date)" in site
    and "blogEscape(d.status)" in site
    and "const safeName = blogEscape(d.name)" in site,
    "the existing print view uses document.write only with escaped dynamic receipt fields")


# Additional finding-specific source assertions. These deliberately inspect the
# candidate Apps Script source; they do not claim Apps Script runtime coverage.
check("Subscription confirmation validates and normalizes bounded email and rate-limits attempts",
    'globalRateLimited_("confirm_subscription", 12, 60, true)' in gs
    and 'String(p.e || "").trim().toLowerCase()' in gs
    and 'ce.length <= 254' in gs
    and 'subToken_(ce)' in gs,
    "F-1121/F-1123: confirmation must normalize and bound the supplied email before token comparison")
check("Subscription confirmation only transitions pending records",
    'if (String(cv[i][2] || "") === "pending")' in gs
    and 'csh.getRange(i + 1, 3).setValue("confirmed")' in gs,
    "F-1122: only pending subscriber rows may transition to confirmed")
check("Application history endpoint authenticates and caps returned events",
    'if (p.action === "getApplicationHistory")' in gs
    and 'p.password !== getAdminPassword()' in gs
    and 'events:unique.slice(0,100)' in gs,
    "F-1124/F-1125: application history must require admin authentication and cap its event response")
check("Admin activity endpoint authenticates and caps rows",
    'if (p.action === "listAdminActivity")' in gs
    and 'p.password !== getAdminPassword()' in gs
    and 'rows.length<100' in gs,
    "F-1126: admin activity listing must be authenticated and bounded")
check("Blocklist listing authenticates and caps records",
    'if (p.action === "listBlocked")' in gs
    and 'p.password !== getAdminPassword()' in gs
    and 'rows.length < 300' in gs,
    "F-1127: blocklist listing must be authenticated and bounded")
check("Blocklist writes validate types, normalize values, and serialize mutations",
    'if (["phone","email","txn"].indexOf(bt) === -1 || !bval)' in gs
    and 'const bLock = LockService.getScriptLock()' in gs
    and 'const bRemoveLock = LockService.getScriptLock()' in gs
    and 'if (last < 2)' in gs,
    "F-1128/F-1129/F-1130: blocklist mutations must validate allowlisted types and serialize add/remove with current-sheet bounds")
check("Old-application archive excludes active payment states and is bounded and reversible",
    'if (st !== "সম্পন্ন" && st !== "বাতিল") continue;' in gs
    and 'if (pay === "যাচাই হচ্ছে" || pay === "ফেরত প্রক্রিয়াধীন") continue;' in gs
    and 'const batch = targets.slice(0, 80);' in gs
    and 'moveToTrash_("application_archive", row, rv);' in gs
    and 'LockService.getScriptLock()' in gs[gs.find('if (p.action === "archiveOldApps")'):gs.find('// ============ অ্যাডমিন: দুই ধাপের লগইন')],
    "F-1131–F-1136: archive only terminal/non-refund records, cap 80, copy to Trash, and run under authenticated ScriptLock")
check("Google index checker normalizes and caps slugs and rejects empty batches",
    'replace(/[^a-z0-9]/g, "").slice(0, 8)' in gs
    and '.filter(Boolean).slice(0, 25)' in gs
    and 'if (!cSlugs.length)' in gs
    and 'if (!cResp || !cResp.success)' in gs,
    "F-1137/F-1144/F-1146: index checker must sanitize/cap inputs, reject empty batches, and propagate checker failure")
check("Search report force refresh is throttled and payload is bounded before caching",
    'globalRateLimited_("search_report_force_refresh", 1, 600, true)' in gs
    and 'sr.queries.length > 100' in gs
    and 'sr.queries = sr.queries.slice(0, 100)' in gs
    and 'srText.length > 90000' in gs,
    "F-1141/F-1142: forced report refresh must be rate-limited and response arrays bounded")
check("Trash app restore rejects duplicate application IDs",
    'if(matches.length!==1)return jsonOut({success:false,error:matches.length>1?"duplicate trashed application id"' in gs
    and 'row > tr.getLastRow()' in gs,
    "F-1147: application restore must require exactly one matching trashed ID and a valid row")
check("Backup preview is size-bounded and restricted to known sheets",
    'fileSize > 3 * 1024 * 1024' in gs
    and '["Main","Posts","Reviews","Comments","Subscribers","Visits","AdminActivity","Trash"].indexOf(sname) === -1' in gs
    and 'if (p.action === "previewBackupSheet")' in gs
    and 'p.password !== getAdminPassword()' in gs,
    "F-1148/F-1153/F-1154: preview must enforce a size limit, sheet allowlist, and admin authentication")
check("Backup restore verifies manifest integrity and uses bounded staging writes",
    'record.sha256 !== backupSha256Hex_(backupFile.getBlob().getBytes())' in gs
    and 'backupFile.getSize()' in gs
    and 'const tab = "Restore_" + sname + "_"' in gs
    and 'sh.getRange(1, 1, data.length, w).setNumberFormat("@")' in gs
    and 'for (let st = 0; st < data.length; st += 500)' in gs,
    "F-1156–F-1158/F-1165/F-1166: restore must verify selected CSV integrity and stage text-formatted writes in bounded chunks")
check("Backup pruning follows successful verification only",
    'if (check && check.verified === true) pruneOldBackups_(4)' in gs
    and 'if (check && check.verified === true)' in gs,
    "F-1159: old backups must be pruned only after new backup integrity verification succeeds")
check("Status-note listing requires admin auth and enforces bounded pagination",
    'if (p.action === "getStatusMessages")' in gs
    and 'p.password !== getAdminPassword()' in gs
    and 'limit > 200' in gs
    and 'sh.getRange(firstRow, 1, count, 2).getValues()' in gs,
    "F-1188/F-1189: status notes must be authenticated and read in bounded pages")
check("Link-check endpoint limits outbound attempts and disables redirects",
    'urls.slice(0, 8).map(function (u)' in gs
    and 'followRedirects: false' in gs,
    "F-1190: link-check requests must cap attempts and not follow redirects")
check("Bulk applicant-image privacy operation reports partial failures",
    'const result = {attempted:0, changed:0, alreadyPrivate:0, failed:0, failedFolders:0}' in gs
    and 'result.failed++' in gs
    and 'result.failedFolders++' in gs,
    "F-1192: privacy-lock failures must be counted instead of silently reported as success")
check("Visit tracking returns explicit rate-limit and persistence outcomes",
    'counterUpdated: false, logged: false' in gs
    and 'visitLock.tryLock(3000)' in gs
    and 'counterUpdated = true' in gs
    and 'logSaved = true' in gs
    and 'counterUpdated: counterUpdated' in gs
    and 'logged: logSaved' in gs
    and 'partial: counterUpdated !== logSaved' in gs,
    "F-1196/F-1197: visit tracking must not claim persistence when throttled or lock/counter writes fail")
check("Visit analytics rejects future timestamps and normalizes device categories",
    'const ts = r[0] instanceof Date ? r[0] : new Date(r[0]);' in gs
    and 'tsMs > now.getTime() + 60000' in gs
    and 'if (device === "মোবাইল") mobileCount++' in gs
    and 'else if (device === "ডেস্কটপ") desktopCount++' in gs,
    "F-1198–F-1200: malformed/future timestamps and unrecognized device labels must not corrupt analytics")
check("Visit duration updates use a bounded rate limiter and lock",
    'globalRateLimited_("visit_duration_" + vid, 8, 60, true)' in gs
    and 'durationLock.tryLock(3000)' in gs,
    "F-1201/F-1202: duration writes must serialize and be endpoint-rate-limited")
captcha_issue_fn = gs[gs.index('function reserveCaptchaIssue_()'):gs.index('\n}', gs.index('function reserveCaptchaIssue_()')) + 2]
check("CAPTCHA issuance delegates to the fixed durable Worker counter and fails closed",
    'return consumeDurableCounterCandidate_("captcha_issue", "global");' in captcha_issue_fn
    and 'CacheService.' not in captcha_issue_fn
    and 'LockService.' not in captcha_issue_fn
    and 'if (!reserveCaptchaIssue_())' in gs,
    "F-1204/F-1208/F-1209: CAPTCHA issuance must use the fixed 120-per-60-second durable policy; unavailable bridge denies issuance")
check("Receipt recovery uses one atomic durable batch for global and per-application quotas",
    'function reserveReceiptAttempt_(appId)' in gs
    and 'consumeDurableCountersCandidate_([' in gs
    and 'policyId: "receipt_global"' in gs
    and 'policyId: "receipt_application"' in gs
    and 'no cache fallback' in gs,
    "F-1209: both receipt limits must be consumed atomically through the fixed-policy Durable Object bridge")
check("Registration evidence upload validates MIME type and byte size",
    'function validateUpload_(base64Value,fileName,mimeType,maxBytes,allowedTypes)' in gs
    and 'decoded.length>maxBytes' in gs
    and 'sniffImageType_(decoded)' in gs,
    "F-1203: uploaded evidence must be checked against allowed content types and a byte-size ceiling")


check("Follow-up date parser rejects normalized invalid calendar dates",
    'function parseFollowupDate_(value)' in gs
    and 'date.getFullYear() !== year' in gs
    and 'date.getMonth() !== month - 1' in gs
    and 'date.getDate() !== day' in gs
    and 'date.getUTCFullYear() !== year' in gs
    and 'date.getUTCMonth() !== month - 1' in gs
    and 'date.getUTCDate() !== day' in gs,
    "F-1149: date-only and ISO follow-up values must round-trip calendar components and reject normalized invalid dates")
check("Google index status reads and writes serialize under one ScriptLock",
    'if (p.action === "getGoogleStatus" || p.action === "setGoogleStatus")' in gs
    and 'gLock.tryLock(15000)' in gs
    and 'if (!gLocked) return jsonOut({success:false,error:"Google status is busy; try again"});' in gs
    and 'gLock.releaseLock()' in gs,
    "F-1138/F-1139: shared Google index status updates must fail closed when the common writer lock is unavailable")

google_check_start = gs.find('if (p.action === "checkGoogleIndex")')
google_check_end = gs.find('// ============ গুগল সার্চ রিপোর্ট', google_check_start)
google_check_block = gs[google_check_start:google_check_end] if google_check_start >= 0 and google_check_end > google_check_start else ""
google_lock_start = google_check_block.find("try {\n      // Re-read the latest map only after locking")
google_lock_end = google_check_block.find("cLock.releaseLock()", google_lock_start)
google_critical_section = google_check_block[google_lock_start:google_lock_end] if google_lock_start >= 0 and google_lock_end > google_lock_start else ""
check("Google index checker retries external calls before acquiring the project-wide ScriptLock",
    google_check_block.find("// Network retry and wait happen BEFORE acquiring the project-wide lock.") >= 0
    and google_check_block.find("Utilities.sleep(2500)") < google_check_block.find("const cLock = LockService.getScriptLock();")
    and google_lock_start >= 0 and google_lock_end > google_lock_start
    and "UrlFetchApp.fetch(" not in google_critical_section
    and "Utilities.sleep(" not in google_critical_section
    and 'cProps.setProperty("GOOGLE_STATUS"' in google_critical_section,
    "F-1210: checker network calls and retry sleeps must stay outside ScriptLock; re-read/merge/persist the latest map only inside the lock")
publish_start = gs.find("function publishScheduledPosts()")
publish_end = gs.find("// এটা Apps Script এডিটরে", publish_start)
publish_block = gs[publish_start:publish_end] if publish_start >= 0 and publish_end > publish_start else ""
publish_lock_end = publish_block.find("lock.releaseLock()")
publish_after_release = publish_block[publish_lock_end:] if publish_lock_end >= 0 else ""
check("Scheduled-post snapshot work runs after releasing the project-wide ScriptLock",
    publish_start >= 0 and publish_lock_end >= 0
    and "autoSnapshot_()" not in publish_block[:publish_lock_end]
    and "autoSnapshot_()" in publish_after_release
    and publish_after_release.find("autoSnapshot_()") > publish_after_release.find("lock.releaseLock()"),
    "F-1210: keep due-post flag writes atomic, but run cache invalidation and Drive-backed snapshot work after releasing ScriptLock")

post_image_start = gs.find('if (data.action === "updatePostImage")')
post_image_end = gs.find('if (data.action === "addPost")', post_image_start)
post_image_block = gs[post_image_start:post_image_end] if post_image_start >= 0 and post_image_end > post_image_start else ""
post_image_release = post_image_block.find("uLock.releaseLock()")
post_image_after_release = post_image_block[post_image_release:] if post_image_release >= 0 else ""
post_image_lock_start = post_image_block.find("uLock.waitLock(15000)")
post_image_lock_end = post_image_block.find("uLock.releaseLock()")
post_image_prelock = post_image_block[:post_image_lock_start] if post_image_lock_start >= 0 else ""
post_image_critical = post_image_block[post_image_lock_start:post_image_lock_end] if post_image_lock_start >= 0 and post_image_lock_end > post_image_lock_start else ""
check("Post-image payload preparation is outside ScriptLock while duplicate check and file reference remain atomic",
    post_image_lock_start >= 0 and post_image_lock_end > post_image_lock_start
    and "Utilities.base64Decode(" in post_image_prelock
    and "imgDigest_(decoded)" in post_image_prelock
    and "Utilities.newBlob(" in post_image_prelock
    and 'getOrCreateFolder("Blog Post Media")' in post_image_prelock
    and all(term not in post_image_critical for term in ("Utilities.base64Decode(", "imgDigest_(", "Utilities.newBlob(", "getOrCreateFolder("))
    and "imgFindDup_(uHash)" in post_image_critical
    and "folder.createFile(blob)" in post_image_critical
    and 'pSheet.getRange(rowIdx, 5).setValue(f.getId())' in post_image_critical,
    "F-1210: decode/hash/blob/folder preparation before lock; preserve duplicate re-check, Drive create, and Sheet reference write inside the critical section")

check("Post-image cache/snapshot/logging work runs after releasing ScriptLock",
    post_image_release >= 0
    and "autoSnapshot_()" not in post_image_block[:post_image_release]
    and "clearCache(" not in post_image_block[:post_image_release]
    and "autoSnapshot_()" in post_image_after_release
    and post_image_after_release.find("autoSnapshot_()") > post_image_after_release.find("uLock.releaseLock()"),
    "F-1210: keep post-image Drive write and sheet reference update serialized, but move secondary cache/snapshot/log work outside lock")

delete_post_start = gs.find('if (p.action === "deletePost")')
delete_post_end = gs.find('if (p.action === "editPost")', delete_post_start)
delete_post_block = gs[delete_post_start:delete_post_end] if delete_post_start >= 0 and delete_post_end > delete_post_start else ""
delete_post_release = delete_post_block.find("dpLock.releaseLock()")
delete_post_after_release = delete_post_block[delete_post_release:] if delete_post_release >= 0 else ""
check("Post deletion snapshot work runs after releasing ScriptLock",
    delete_post_release >= 0
    and "autoSnapshot_()" not in delete_post_block[:delete_post_release]
    and "autoSnapshot_()" in delete_post_after_release
    and delete_post_after_release.find("autoSnapshot_()") > delete_post_after_release.find("dpLock.releaseLock()"),
    "F-1210: preserve atomic trash move and row deletion; run snapshot after releasing the lock")

edit_post_start = gs.find('if (p.action === "editPost")')
edit_post_end = gs.find('// ============ অ্যাডমিন: ভবিষ্যতে সিডিউল করা পোস্টের তালিকা', edit_post_start)
edit_post_block = gs[edit_post_start:edit_post_end] if edit_post_start >= 0 and edit_post_end > edit_post_start else ""
edit_post_release = edit_post_block.find("epLock.releaseLock()")
edit_post_after_release = edit_post_block[edit_post_release:] if edit_post_release >= 0 else ""
check("Post edit cache invalidation and Drive snapshot run after ScriptLock release",
    edit_post_release >= 0
    and "clearCache(" not in edit_post_block[:edit_post_release]
    and "autoSnapshot_()" not in edit_post_block[:edit_post_release]
    and "clearCache(" in edit_post_after_release
    and "autoSnapshot_()" in edit_post_after_release
    and edit_post_after_release.find("autoSnapshot_()") > edit_post_after_release.find("epLock.releaseLock()"),
    "F-1210: keep post content/revision/notification flag writes atomic; move cache and Drive snapshot work outside ScriptLock")
restore_start = gs.find('if (p.action === "restoreTrash")')
restore_end = gs.find('// ============ গুগল ইন্ডেক্স অটো-চেক', restore_start)
restore_block = gs[restore_start:restore_end] if restore_start >= 0 and restore_end > restore_start else ""
restore_release = restore_block.find("rLock.releaseLock()")
restore_after_release = restore_block[restore_release:] if restore_release >= 0 else ""
check("Trash restore keeps append/delete atomic and moves cache, snapshot, and activity logging after ScriptLock release",
    restore_release >= 0
    and restore_block.find("tr.deleteRow(row)") >= 0
    and restore_block.find("tr.deleteRow(row)") < restore_release
    and "clearCache(" not in restore_block[:restore_release]
    and "autoSnapshot_()" not in restore_block[:restore_release]
    and "logAdminActivity_(" not in restore_block[:restore_release]
    and "clearCache(" in restore_after_release
    and "autoSnapshot_()" in restore_after_release
    and "logAdminActivity_(" in restore_after_release
    and restore_after_release.find("autoSnapshot_()") > restore_after_release.find("rLock.releaseLock()"),
    "F-1210: preserve atomic restore + Trash deletion, but do not hold the project-wide lock for cache, Drive snapshot, or activity log")

registration_lock_start = gs.find("const regLock = LockService.getScriptLock();")
registration_lock_release = gs.find("regLock.releaseLock()", registration_lock_start)
registration_notify_start = gs.find('const to = "alamingazi533@gmail.com";', registration_lock_release)
registration_lock_block = gs[registration_lock_start:registration_lock_release] if registration_lock_start >= 0 and registration_lock_release > registration_lock_start else ""
registration_after_release = gs[registration_lock_release:registration_notify_start] if registration_lock_release >= 0 and registration_notify_start > registration_lock_release else ""
registration_notifications = gs[registration_notify_start:gs.find('return jsonOut({status: "success", appId: data.appId});', registration_notify_start)] if registration_notify_start >= 0 else ""
check("Registration keeps duplicate recheck, private uploads, and row append atomic; notifications run after lock release",
    registration_lock_start >= 0 and registration_lock_release > registration_lock_start
    and "findRegistrationDuplicate_(sheet, data)" in registration_lock_block
    and "file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE)" in registration_lock_block
    and "photoFile.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE)" in registration_lock_block
    and "sheet.appendRow(" in registration_lock_block
    and "createdUploadIds.forEach(function(id)" in registration_lock_block
    and "MailApp.sendEmail(to, subject, body)" not in registration_lock_block
    and "sendTelegramMessage(subject" not in registration_lock_block
    and "MailApp.sendEmail(to, subject, body)" in registration_notifications
    and "sendTelegramMessage(subject" in registration_notifications,
    "F-1210: registration's duplicate check, private Drive uploads, cleanup and append must stay one critical section; email/Telegram notifications must remain outside it")

counter_check = gs.find('function findUniquePostCounterRow_(postSheet, postId)')
counter_check_end = gs.find('// ============ শীট ফর্মুলা ইনজেকশন প্রতিরোধ', counter_check)
counter_helper = gs[counter_check:counter_check_end] if counter_check >= 0 and counter_check_end > counter_check else ""
counter_actions = {}
for action_name, action_end, cell_col in [
    ("trackPostView", 'if (data.action === "trackPostClick")', "10"),
    ("trackPostClick", 'if (data.action === "likePost")', "11"),
    ("likePost", 'if (data.action === "askQuestion")', "7"),
]:
    action_start = gs.find('if (data.action === "' + action_name + '")')
    block = gs[action_start:gs.find(action_end, action_start)] if action_start >= 0 and gs.find(action_end, action_start) > action_start else ""
    counter_actions[action_name] = block
check("Post counter lookup reads only the ID column and fails closed on duplicate identifiers",
    counter_check >= 0
    and 'postSheet.getRange(2, 4, last - 1, 1).getValues()' in counter_helper
    and 'if (found) return {success:false,error:"duplicate post id"};' in counter_helper
    and 'const candidate = storedId || ("r" + rowIndex);' in counter_helper,
    "F-1210: resolve stable and legacy row IDs from only the ID column; reject ambiguous duplicates")
check("Post view/click/like counters keep atomic increment under ScriptLock without full-sheet reads",
    all(counter_actions[name] for name in ("trackPostView", "trackPostClick", "likePost"))
    and all("findUniquePostCounterRow_(postSheet, postId)" in counter_actions[name] for name in ("trackPostView", "trackPostClick", "likePost"))
    and all("getDataRange().getValues()" not in counter_actions[name] for name in ("trackPostView", "trackPostClick", "likePost"))
    and all("getRange(resolved.row, " + col + ")" in counter_actions[name] for name, col in [("trackPostView","10"),("trackPostClick","11"),("likePost","7")])
    and all("lock.releaseLock()" in counter_actions[name] for name in ("trackPostView", "trackPostClick", "likePost")),
    "F-1210: retain serialized read-increment-write and lock release, but avoid loading every Posts column for public counters")

# Secondary audit logging/cache work must not extend the shared project lock.
for action_name, action_end, lock_name, secondary_terms in [
    ("saveApp", 'if (p.action === "setAppHidden")', "saLock", ("clearCache(", "logAdminActivity_(")),
    ("setAppHidden", '// ============ অ্যাডমিন: snapshot.json', "shLock", ("clearCache(", "logAdminActivity_(")),
    ("addBlocked", 'if (p.action === "removeBlocked")', "bLock", ("logAdminActivity_(",)),
    ("removeBlocked", '// ============ অ্যাডমিন: পুরোনো আবেদনের ব্যক্তিগত তথ্য আর্কাইভ', "bRemoveLock", ("logAdminActivity_(",)),
]:
    action_start = gs.find('if (p.action === "' + action_name + '")')
    action_stop = gs.find(action_end, action_start)
    block = gs[action_start:action_stop] if action_start >= 0 and action_stop > action_start else ""
    release = block.find(lock_name + ".releaseLock()")
    after = block[release:] if release >= 0 else ""
    check(action_name + " moves secondary cache/audit work outside ScriptLock",
        release >= 0
        and all(term not in block[:release] for term in secondary_terms)
        and all(term in after for term in secondary_terms)
        and after.find(secondary_terms[-1]) > after.find(lock_name + ".releaseLock()"),
        "F-1210: keep the primary sheet mutation serialized, but move cache invalidation and audit logging after lock release")


for action_name, action_end, lock_name, secondary in [
    ("deleteApp", 'if (p.action === "deleteRow")', "daLock", ("clearCache(", "logAdminActivity_(")),
    ("deleteRow", '// ============', "delLock", ("clearCache(", "logAdminActivity_(")),
]:
    start = gs.find('if (p.action === "' + action_name + '")')
    stop = gs.find(action_end, start)
    block = gs[start:stop] if start >= 0 and stop > start else ""
    release = block.find(lock_name + ".releaseLock()")
    before = block[:release] if release >= 0 else block
    after = block[release:] if release >= 0 else ""
    check(action_name + " preserves Trash atomicity and moves cache/activity work after lock",
        release >= 0
        and "moveToTrash_(" in before and ".deleteRow(" in before
        and all(term not in before for term in secondary)
        and all(term in after for term in secondary),
        "F-1210: keep Trash copy + source deletion atomic; move cache invalidation and activity logging outside ScriptLock")

status_start = gs.find('if (data.action === "updateStatus")')
status_stop = gs.find('// ============', status_start)
status_block = gs[status_start:status_stop] if status_start >= 0 and status_stop > status_start else ""
status_release = status_block.find("uLock.releaseLock()")
status_before = status_block[:status_release] if status_release >= 0 else status_block
status_after = status_block[status_release:] if status_release >= 0 else ""
check("Application status cache and activity work is outside ScriptLock while history remains serialized",
    status_release >= 0
    and "logApplicationHistory_(" in status_before
    and "clearCache(" not in status_before
    and "logAdminActivity_(" not in status_before
    and "clearCache(" in status_after
    and "logAdminActivity_(" in status_after,
    "F-1210: keep application history tied to its row mutation, but release shared lock before cache invalidation and admin activity logging")


status_message_start = gs.find('if (p.action === "setStatusMessage")')
status_message_end = gs.find('if (p.action === "deleteTrash")', status_message_start)
status_message_block = gs[status_message_start:status_message_end] if status_message_start >= 0 and status_message_end > status_message_start else ""
status_message_release = status_message_block.find("smLock.releaseLock()")
status_message_before = status_message_block[:status_message_release] if status_message_release >= 0 else status_message_block
status_message_after = status_message_block[status_message_release:] if status_message_release >= 0 else ""
check("Status-message sheet mutation stays serialized while admin activity logging runs after lock release",
    status_message_release >= 0
    and "sh.appendRow(" in status_message_before
    and "sh.deleteRow(found)" in status_message_before
    and "logAdminActivity_(" not in status_message_before
    and "logAdminActivity_(" in status_message_after
    and status_message_after.find("logAdminActivity_(") > status_message_after.find("smLock.releaseLock()"),
    "F-1210: preserve status-message row mutation under lock; move secondary admin activity logging outside")

delete_trash_start = gs.find('if (p.action === "deleteTrash")')
delete_trash_end = gs.find('// ============', delete_trash_start)
delete_trash_block = gs[delete_trash_start:delete_trash_end] if delete_trash_start >= 0 and delete_trash_end > delete_trash_start else ""
delete_trash_release = delete_trash_block.find("dLock.releaseLock()")
delete_trash_before = delete_trash_block[:delete_trash_release] if delete_trash_release >= 0 else delete_trash_block
delete_trash_after = delete_trash_block[delete_trash_release:] if delete_trash_release >= 0 else ""
check("Permanent Trash deletion stays atomic while activity logging runs after lock release",
    delete_trash_release >= 0
    and "tr.deleteRow(row)" in delete_trash_before
    and "logAdminActivity_(" not in delete_trash_before
    and "logAdminActivity_(" in delete_trash_after
    and delete_trash_after.find("logAdminActivity_(") > delete_trash_after.find("dLock.releaseLock()"),
    "F-1210: keep permanent Trash row deletion serialized; move audit logging outside ScriptLock")

check("Backup folder listing is capped and backup creation actions authenticate",
    'backups: bl.slice(0, 30)' in gs
    and 'if (p.action === "backupNow")' in gs
    and 'if (p.password !== getAdminPassword())' in gs
    and 'if (p.action === "setupDailyBackup")' in gs,
    "F-1152/F-1160/F-1161: backup listing must be bounded and manual/daily-trigger setup endpoints authenticated")
check("Weekly digest limits featured posts, deduplicates valid subscribers, skips pending, and reserves quota",
    'sgEligible(weeklyPosts_())' in gs
    and '.slice(0, 10)' in gs
    and 'const values = getSubscribeSheet().getDataRange().getValues(), seen = {};' in gs
    and 'if (String(values[i][2] || "") === "pending") continue;' in gs
    and '|| seen[em]' in gs
    and 'MailApp.getRemainingDailyQuota() - 5' in gs,
    "F-1169–F-1172: weekly digest must bound featured posts, deduplicate valid recipients, skip pending subscribers, and retain quota margin")
check("Weekly report is sent to the configured administrator address",
    'MailApp.sendEmail(ADMIN_EMAIL' in gs,
    "F-1173: weekly report must use the configured administrator recipient, not a caller-supplied address")
check("Application-source analytics endpoint authenticates and caps ranked output",
    'if (p.action === "appSources")' in gs
    and 'p.password !== getAdminPassword()' in gs
    and '.slice(0, 30)' in gs,
    "F-1174/F-1175: application-source analytics must require admin authentication and cap the ranked response")
check("Legacy CAPTCHA accepts only complete decimal operands and exact integer answers",
    'if (!/^\\d{1,2}$/.test(aText) || !/^\\d{1,2}$/.test(bText) || !/^\\d{1,2}$/.test(answerText)) return false;' in gs
    and 'Number(answerText) !== a + b' in gs,
    "F-1215: legacy CAPTCHA must reject partially numeric and non-integer answer strings")


check("Subscription input enforces a maximum email length",
    'if (email.length > 254 || !emailPattern.test(email))' in gs,
    "F-1119: subscription input must reject email addresses longer than the documented maximum")

check("Subscription creation applies a bounded hourly rate limit",
    'globalRateLimited_("subscribe", 30, 3600)' in gs
    and 'if (globalRateLimited_("subscribe", 30, 3600))' in gs,
    "F-1120: subscription creation must enforce the hourly request limit before writing subscriber data")



check("Old-application archive excludes active and refund-processing payment states",
    'if (pay === "যাচাই হচ্ছে" || pay === "ফেরত প্রক্রিয়াধীন") continue;' in gs,
    "F-1132: applications with payment verification or refund processing must never enter the archive batch")

check("Old-application archive caps each applied batch at 80 rows",
    'const batch = targets.slice(0, 80);' in gs,
    "F-1133: a single archive execution must not process more than 80 applications")

check("Old-application archive copies source row to Trash before clearing personal fields",
    'moveToTrash_("application_archive", row, rv);' in gs
    and 'sheet.getRange(row, 3, 1, 12).clearContent();' in gs,
    "F-1134/F-1135: archive must preserve a Trash copy and retain the Main row while clearing selected personal fields")

check("Old-application archive performs cache invalidation and activity logging after ScriptLock release",
    'archiveResult = archiveOldApps_(dys, String(p.apply || "") === "1");' in gs
    and 'if (archiveResult && archiveResult.success && archiveResult.done > 0)' in gs
    and gs.find('lockA.releaseLock()') < gs.find('clearCache(["cache_getStats", "cache_getHomeData"])', gs.find('if (p.action === "archiveOldApps")'))
    and gs.find('clearCache(["cache_getStats", "cache_getHomeData"])', gs.find('if (p.action === "archiveOldApps")')) < gs.find('logAdminActivity_("archive_old_apps"', gs.find('if (p.action === "archiveOldApps")'))
    and 'clearCache(["cache_getStats", "cache_getHomeData"]);' not in gs[gs.find('function archiveOldApps_'):gs.find('// ============ দুই ধাপের লগইন')],
    "F-1210: preserve atomic Trash/Main writes but move secondary cache and activity work outside the project-wide lock")

check("Unknown Google-index checker verdict preserves existing marker and reports failure",
    'else { cFailed++; cErr = "unknown checker verdict"; }' in gs
    and 'cMap[s] = "indexed"' in gs,
    "F-1143: unknown checker responses must be reported as failures, not treated as a negative indexing verdict")

check("Google-index setter accepts only documented states",
    '[ "indexed", "submitted", "" ]' in gs or '["indexed","submitted",""].indexOf(gState) === -1' in gs,
    "F-1145: Google index status writes must reject unrecognized state values")

check("Status-message endpoint enforces bounded offset and limit pagination",
    'limit < 1 || limit > 200' in gs
    and 'nextOffset:nextOffset < total ? nextOffset : null' in gs,
    "F-1150: status-message listing must return bounded pages with a continuation offset")

check("Backup preview path is read-only and rejects oversized preview files",
    'if (previewOnly && (!isFinite(fileSize) || fileSize > 3 * 1024 * 1024))' in gs
    and 'const csvText = file.getBlob().getDataAsString("UTF-8");' in gs
    and 'return { success:true, backup:String(bname)' in gs,
    "F-1155: preview helper must inspect bounded backup content without modifying spreadsheet state")

check("Backup restore creates a separate text-formatted staging tab in bounded chunks",
    'const tab = "Restore_" + sname + "_" + Utilities.formatDate' in gs
    and 'sh.getRange(1, 1, data.length, w).setNumberFormat("@");' in gs
    and 'for (let st = 0; st < data.length; st += 500)' in gs,
    "F-1157: restore must stage data separately, preserve text formatting, and write in bounded chunks")

check("CAPTCHA issuance endpoint returns an explicit throttling outcome",
    'if (!reserveCaptchaIssue_())' in gs
    and 'error:"captcha_rate_limited", rateLimited:true' in gs,
    "F-1206: frontend/API contract must expose a distinct rate-limited CAPTCHA issuance response")

check("CAPTCHA issuance no longer uses an evictable CacheService rolling window",
    'return consumeDurableCounterCandidate_("captcha_issue", "global");' in captcha_issue_fn
    and 'CacheService.' not in captcha_issue_fn
    and 'LockService.' not in captcha_issue_fn,
    "F-1207/F-1209: issuance quota now delegates to durable edge storage; real deployed DO proof remains required")


# Remaining finding-specific source mappings. These remain static assertions only.
check("Payment-verification email outbox retries failed sends with bounded attempts",
    'function processPaymentEmailOutbox_()' in gs
    and 'state==="PENDING"' in gs
    and 'const dead=claim.attempts>=5;' in gs
    and 'Math.pow(2,claim.attempts-1)*5*60*1000' in gs
    and 'dead?"DEAD":"PENDING"' in gs,
    "F-1140: failed payment-verification email sends must be retried with bounded exponential backoff and a terminal attempt limit")

check("Payment-verification email requires verified status and a validated recipient",
    'if(String(data.paymentStatus)==="ভেরিফাইড")' in gs
    and 'data[21]||"").trim()!=="ভেরিফাইড"' in gs
    and 'if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(recipient))' in gs
    and 'key="payment-verified:"+id;' in gs,
    "F-1180: only verified applications with a valid recipient may enter the deduplicated payment email outbox")

check("Restoring an application invalidates the public-app cache",
    'else if (type === "app") {' in gs
    and 'clearCache(["cache_getPublicApps"]);' in gs,
    "F-1151: a successful application restore must invalidate cached public-app data")

check("Post-image scan enforces a bounded row batch",
    'if (p.action === "scanPostImages")' in gs
    and 'const lim = Math.min(60, Math.max(1, parseInt(p.limit, 10) || 40));' in gs
    and 'const end = Math.min(last, start + lim - 1);' in gs,
    "F-1184: post-image scan must cap each request to at most 60 post rows")

check("Reader-question submission requires signed edge quota and recent duplicate suppression",
    'if (data.action === "askQuestion")' in gs
    and 'function verifyEdgeQuestionEnvelope_(envelope)' in gs
    and 'function consumeQuestionNonceDurably_(timestamp, nonce)' in gs
    and 'edge_nonce_invalid_or_unavailable' in gs
    and 'qsh.getRange(Math.max(2, qlast - 29), 4, Math.min(30, qlast - 1), 1).getValues()' in gs
    and 'if (String(qprev[qi][0]).trim() === aq)' in gs
    and 'globalRateLimited_("askq", 15, 3600)' not in gs,
    "F-1194: hourly quota must be enforced by the trusted Worker Durable Object; Apps Script accepts only a signed, fresh, one-time edge envelope and still suppresses recent duplicates")


# CacheService-backed quotas and CAPTCHA replay markers are temporary, not durable.
check("Reader-question quota is enforced per visitor by the trusted edge Worker",
    'function verifyEdgeQuestionEnvelope_(envelope)' in gs
    and 'data.action !== "askQuestion"' in gs
    and 'edge_auth_required' in gs
    and 'function consumeQuestionNonceDurably_(timestamp, nonce)' in gs
    and 'globalRateLimited_("askq", 15, 3600)' not in gs
    and "askQd_" in site
    and "if(n >= 3)" in site,
    "F-1195: trusted Worker Durable Object enforces the server-side per-visitor hourly quota; browser localStorage remains UX-only and resettable; direct unsigned Apps Script submissions are rejected")

check("Shared endpoint rate limits use fixed durable Worker policies without CacheService fallback",
    'function globalRateLimited_(name, max, windowSec, failClosed)' in gs
    and 'consumeDurableCountersStatusCandidate_([' in gs
    and 'id: "registration_global"' in gs
    and 'id: "status_lookup"' in gs
    and 'id: "visit_duration"' in gs
    and 'status === "limited"' in gs
    and 'status === "allowed"' in gs
    and 'const raw = cache.get(key);' not in gs[gs.index('function globalRateLimited_(name, max, windowSec, failClosed)'):gs.index('function reserveRegistrationIdentityAttempt_')],
    "F-1209: all generic global rate-limit callers must resolve to fixed Durable Object policies; dynamic IDs are HMAC-pseudonymized and outage behavior remains endpoint-specific")

check("TOTP failure and password-reset send quotas use durable counters",
    'policyId: "totp_failure"' in gs
    and 'identity: "admin-totp:" + totpEpoch' in gs
    and 'authProps.setProperty("TOTP_FAILURE_EPOCH", Utilities.getUuid())' in gs
    and 'totpQuota === "limited"' in gs
    and 'totpQuota !== "allowed"' in gs
    and 'policyId: "password_reset_send"' in gs
    and 'identity: "global-reset-code"' in gs
    and 'resetQuota === "limited"' in gs
    and 'resetQuota !== "allowed"' in gs
    and 'otpCache.get("otp_fail")' not in gs
    and 'cacheR.get("reset_sends")' not in gs
    and 'cacheR.put("reset_sends"' not in gs,
    "F-1209: TOTP failures and password-reset sends use atomic durable quotas; successful TOTP rotates a server-side epoch to clear prior failures")

reset_start = gs.find('if (p.action === "resetPassword")')
reset_block = gs[reset_start:reset_start + 5000] if reset_start >= 0 else ""

check("Password-reset OTP failures remain atomic under ScriptLock",
    reset_start >= 0
    and 'locked = resetLock.tryLock(5000);' in reset_block
    and 'props.setProperty("RESET_OTP_TRIES", String(tries + 1));' in reset_block
    and 'if (locked) { try { resetLock.releaseLock();' in reset_block
    and reset_block.find('resetLock.releaseLock()') >= 0
    and reset_block.find('sendTelegramMessage(') >= 0
    and reset_block.find('resetLock.releaseLock()') < reset_block.find('sendTelegramMessage('),
    "F-1209/F-1210: OTP try counter and password change remain serialized; Telegram notification runs after lock release")

check("CAPTCHA replay marker is delegated to durable edge storage",
    'function consumeCaptchaDurably_(nonce)' in gs
    and 'EDGE_CAPTCHA_CONSUME_URL' in gs
    and 'String.fromCharCode(10)' in gs
    and 'UrlFetchApp.fetch(endpoint' in gs
    and 'return consumeCaptchaDurably_(parts[3]);' in gs
    and 'CacheService.getScriptCache().get("capused_" + parts[3])' not in gs
    and 'CacheService.getScriptCache().put("capused_" + parts[3], "1", 21600)' not in gs,
    "F-1209: durable edge replay storage is only a candidate; deployed runtime and failure-mode tests remain required")

check("CAPTCHA replay consumption uses durable edge storage without ScriptLock",
    'function consumeCaptchaDurably_(nonce)' in gs
    and 'function verifyAndConsumeCaptcha_(data)' in gs
    and 'return consumeCaptcha_(data);' in gs
    and 'const lock = LockService.getScriptLock();' not in gs[gs.index('function verifyAndConsumeCaptcha_(data)'):gs.index('// সাধারণ/public ট্রাফিক')],
    "F-1209/F-1210: one-time replay state is moved to the durable edge store; other cache state and lock scopes remain open")

check("CAPTCHA issuance no longer resets when a CacheService key is absent",
    'return consumeDurableCounterCandidate_("captcha_issue", "global");' in captcha_issue_fn
    and 'let times = raw ? JSON.parse(raw) : [];' not in gs,
    "F-1209: CAPTCHA rolling-window state is delegated to durable edge storage; deployed-runtime verification remains open")

receipt_start = gs.find("function reserveReceiptAttempt_(appId) {")
receipt_end = gs.find("\n}", receipt_start)
receipt_code = gs[receipt_start:receipt_end + 2] if receipt_start >= 0 and receipt_end > receipt_start else ""
check("Registration identity and receipt quotas use durable candidate counters",
    'return consumeDurableCounterCandidate_(' in gs[gs.index('function reserveRegistrationIdentityAttempt_(phone, email)'):gs.index('\n}', gs.index('function reserveRegistrationIdentityAttempt_(phone, email)')) + 2]
    and bool(receipt_code)
    and 'consumeDurableCountersCandidate_(' in receipt_code
    and 'receipt_global' in receipt_code
    and 'receipt_application' in receipt_code
    and 'CacheService' not in receipt_code
    and 'LockService' not in receipt_code,
    "F-1209: registration identity and both receipt quotas delegate to durable candidate counters; production rollout/runtime verification remains open")


# Cross-layer request/response contracts for the five admin APIs changed in PR #226.
status_api = gs[gs.find('if (p.action === "getStatusMessages")'):gs.find('if (p.action === "setStatusMessage")')]
status_ui = admin[admin.find("const statusLoadId ="):admin.find("fetchPersistentStats();", admin.find("const statusLoadId ="))]
check("StatusNotes backend and UI agree on bounded pagination and complete-map replacement",
    'p.password !== getAdminPassword()' in status_api
    and 'limit < 1 || limit > 200' in status_api
    and 'messages:map' in status_api and 'total:total' in status_api
    and 'nextOffset:nextOffset < total ? nextOffset : null' in status_api
    and 'hasMore:nextOffset < total' in status_api
    and "'&offset=' + offset + '&limit=200'" in status_ui
    and 'page.hasMore' in status_ui and 'page.nextOffset' in status_ui
    and 'window.__statusMsgs = merged' in status_ui
    and 'window.__statusMsgLoadId === statusLoadId' in status_ui,
    "F-1150: UI must consume the authenticated 200-row backend pages and publish only the fully assembled newest-first map")

scheduled_api = gs[gs.find('if (p.action === "listScheduledPosts")'):gs.find('function configuredApplicationFee_')]
scheduled_ui_start = admin.find('window.loadScheduledPosts=function(offset)')
scheduled_ui = admin[scheduled_ui_start:admin.find('window.editScheduledPost=function', scheduled_ui_start)]
check("Scheduled-post pagination request and response fields match the candidate backend",
    'p.password !== getAdminPassword()' in scheduled_api
    and 'limit > 100' in scheduled_api
    and 'posts:page,total:total,offset:offset,limit:limit,nextOffset:' in scheduled_api
    and 'hasMore:offset + page.length < total' in scheduled_api
    and 'pageSize=50' in scheduled_ui
    and "apiGet('listScheduledPosts',{offset:requestedOffset,limit:pageSize})" in scheduled_ui
    and 'd.total' in scheduled_ui and 'd.hasMore' in scheduled_ui and 'd.nextOffset' in scheduled_ui
    and 'requestId!==scheduledLoadId' in scheduled_ui,
    "scheduled-post list must use 50-row UI pages within the backend's 100-row cap and ignore stale responses")

question_list_api = gs[gs.find('if (p.action === "listQuestions")'):gs.find('if (p.action === "questionAction")')]
question_action_api = gs[gs.find('if (p.action === "questionAction")'):gs.find('if (p.action === "listRevisions")')]
question_ui = admin[admin.find('async function qnCall(op, q)'):admin.find('function qnBtn()', admin.find('async function qnCall(op, q)'))]
check("Reader-question list and fingerprint moderation contracts match",
    'questions: qs' in question_list_api
    and 'time:' in question_list_api and 'postId:' in question_list_api
    and 'postTitle:' in question_list_api and 'question:' in question_list_api
    and 'contact:' in question_list_api and 'status:' in question_list_api
    and 'matches.length !== 1' in question_action_api
    and 'qt === qtime' in question_action_api
    and 'qs === qstatus' in question_action_api
    and 'qtime:q.time ||' in question_ui
    and 'qpost:String(q.postId ||' in question_ui
    and 'qtitle:String(q.postTitle ||' in question_ui
    and 'qtext:String(q.question ||' in question_ui
    and 'qcontact:String(q.contact ||' in question_ui
    and 'qstatus:String(q.status ||' in question_ui
    and 'row:' not in question_ui,
    "question moderation must submit the same six-field fingerprint returned by listQuestions; ambiguous duplicate matches must fail closed")

block_api = gs[gs.find('if (p.action === "removeBlocked")'):gs.find('if (p.action === "archiveOldApps")')]
block_ui_start = admin.find("box.innerHTML=d.rows.map(function(r)")
block_ui = admin[block_ui_start:admin.find("function addBlock()", block_ui_start)]
check("Blocklist removal uses normalized type/value identity and rejects ambiguous matches",
    'const bt = String(p.type || "")' in block_api
    and 'blockNorm_(bt, String(p.value || "").replace(/^\'/, ""))' in block_api
    and 'matches.length !== 1' in block_api
    and 'bRemoveLock.waitLock(15000)' in block_api
    and "data-type=\"'+esc(r.type)+'\"" in block_ui
    and "data-value=\"'+esc(String(r.value).replace(/^'/,''))+'\"" in block_ui
    and "get('removeBlocked',{type:b.getAttribute('data-type'),value:b.getAttribute('data-value')})" in block_ui
    and "data-row" not in block_ui,
    "blocklist removal must identify exactly one normalized entry; UI strips the sheet text prefix and never sends a stale row number")

revision_api = gs[gs.find('if (p.action === "listRevisions")'):gs.find('if (p.action === "checkLinks")')]
revision_action_at = admin.find("action:'listRevisions'")
revision_ui_start = admin.rfind("const response = await fetch(SCRIPT_URL, {method:'POST'", 0, revision_action_at)
revision_ui = admin[revision_ui_start:admin.find("const rv =", revision_ui_start)] if revision_ui_start >= 0 else ""
check("Revision-history UI POST wrapper matches authenticated bounded backend response",
    'p.password !== getAdminPassword()' in revision_api
    and 'postId.length > 100' in revision_api
    and 'const maxScanRows = 3000, batchSize = 500' in revision_api
    and 'partial:partial,hasMore:cursor>1' in revision_api
    and "JSON.stringify({__get:true,params:{action:'listRevisions',password:pw,id:p.id}})" in revision_ui
    and "d && d.partial" in admin,
    "revision UI must use the POST compatibility wrapper and accurately disclose the backend's 3,000-row scan limit")

check("POST compatibility wrapper dispatches legacy read actions through the authenticated backend router",
    'if (data.__get)' in gs
    and 'doGet_internal({parameter: data.params || {}})' in gs
    and 'if (hasSensitiveCredentialQuery_(e))' in gs,
    "admin read actions transported through POST must dispatch to the same password-checked handlers without credential query strings")


post_id_helper = gs[gs.find("function findUniquePostRowByStableId_"):gs.find("// ============ শীট ফর্মুলা ইনজেকশন প্রতিরোধ")]
delete_post_api = gs[gs.find('if (p.action === "deletePost")'):gs.find('if (p.action === "editPost")')]
edit_post_api = gs[gs.find('if (p.action === "editPost")'):gs.find('// ============ অ্যাডমিন: ভবিষ্যতে সিডিউল করা পোস্টের তালিকা')]
scheduled_actions = scheduled_ui
check("Scheduled-post mutations resolve a unique stable ID under ScriptLock instead of trusting stale row indexes",
    'function findUniquePostRowByStableId_' in post_id_helper
    and '/^r\\d+$/.test(id)' in post_id_helper
    and 'if (found) return {success:false,error:"duplicate post id"}' in post_id_helper
    and 'findUniquePostRowByStableId_(postSheet, requestedPostId)' in delete_post_api
    and 'findUniquePostRowByStableId_(postSheet, requestedPostId)' in edit_post_api
    and 'dpLock.waitLock(15000)' in delete_post_api
    and 'epLock.waitLock(15000)' in edit_post_api
    and 'deletedTitle' in delete_post_api,
    "scheduled edit/publish/delete must resolve exactly one real post ID while holding the lock; fallback row IDs and duplicate IDs must fail closed")

check("Scheduled-post UI disables unstable-ID actions and submits stable IDs for mutations",
    "const stableId=String(p.id||'')" in scheduled_actions
    and '!/^r\\d+$/.test(stableId)' in scheduled_actions
    and 'data-id=' in scheduled_actions and 'esc(stableId)' in scheduled_actions
    and "publishPostNow(row,id)" in scheduled_actions
    and "deletePost(row,id)" in scheduled_actions
    and "এডিট: পোস্ট তালিকা থেকে" in scheduled_actions
    and "function publishPostNow(rowIndex, postId)" in admin
    and "function deletePost(rowIndex, postId)" in admin,
    "the scheduled list must not expose row-only actions; users edit from the regular post list until its editor supports stable IDs")


# F-15 — stable Application-ID contract across admin UI and Apps Script backend.
app_id_helper_start = gs.find("function findUniqueMainApplicationRowById_")
app_id_helper_end = gs.find("function isAllowedApplicationStatus_", app_id_helper_start)
app_id_helper = gs[app_id_helper_start:app_id_helper_end] if app_id_helper_start >= 0 and app_id_helper_end > app_id_helper_start else ""
check("Application ID resolver validates IDs and requires exactly one Main-sheet match",
    'sheet.getRange(2, 15, last - 1, 1).getDisplayValues()' in app_id_helper
    and '!/^[A-Za-z0-9_-]{1,100}$/.test(id)' in app_id_helper
    and 'if (found !== 1)' in app_id_helper
    and 'found > 1 ? "duplicate application id" : "application not found"' in app_id_helper,
    "F-15: all application mutations must resolve one unique stable ID from Main column O; missing, malformed, or duplicate IDs fail closed")

status_id_api = gs[gs.find('if (data.action === "updateStatus")'):gs.find('if (data.action === "updatePaymentStatus")')]
payment_id_api = gs[gs.find('if (data.action === "updatePaymentStatus")'):gs.find('if (data.action === "updateFollowup")')]
followup_id_api = gs[gs.find('if (data.action === "updateFollowup")'):gs.find('if (data.action === "submitReview")')]
bulk_id_api = gs[gs.find('if (p.action === "bulkUpdateStatus")'):gs.find('if (p.action === "updateNote")')]
note_id_api = gs[gs.find('if (p.action === "updateNote")'):gs.find('if (p.action === "trackVisit")')]
delete_id_api = gs[gs.find('if (p.action === "deleteRow")'):gs.find('if (p.action === "sendResetCode")')]
check("Status, payment, and follow-up updates use stable Application IDs under ScriptLock",
    'findUniqueMainApplicationRowById_(sheet, data.id)' in status_id_api
    and 'uLock.waitLock(15000)' in status_id_api
    and 'findUniqueMainApplicationRowById_(sheet,data.id)' in payment_id_api
    and 'payLock.waitLock(15000)' in payment_id_api
    and 'findUniqueMainApplicationRowById_(sheet,data.id)' in followup_id_api
    and 'fLock.waitLock(15000)' in followup_id_api
    and 'p.row' not in status_id_api + payment_id_api + followup_id_api,
    "F-15: status/payment/follow-up endpoints must not trust mutable row numbers")

check("Bulk status, private-note, and delete APIs resolve stable IDs and reject ambiguous requests",
    'JSON.parse(String(p.appIds||"[]"))' in bulk_id_api
    and 'new Set(ids).size!==ids.length' in bulk_id_api
    and 'findUniqueMainApplicationRowById_(sheet,id)' in bulk_id_api
    and 'findUniqueMainApplicationRowById_(sheet,p.id)' in note_id_api
    and 'findUniqueMainApplicationRowById_(sheet,p.id)' in delete_id_api
    and 'delLock.waitLock(15000)' in delete_id_api
    and 'p.row' not in bulk_id_api + note_id_api + delete_id_api,
    "F-15: bulk requests must be bounded and duplicate-free; note/delete must resolve exactly one stable ID")

restore_app_api = gs[gs.find('if (p.action === "restoreTrash")'):gs.find('// ============ গুগল ইন্ডেক্স', gs.find('if (p.action === "restoreTrash")'))]
check("Application Trash restore resolves one trashed ID and refuses active-ID collisions",
    'matches.length!==1' in restore_app_api
    and 'findUniqueMainApplicationRowById_(sheet, restoreAppId)' in restore_app_api
    and 'application id already exists' in restore_app_api
    and 'sheet.appendRow(sanitizeRow(payload))' in restore_app_api,
    "F-15: application restore must identify one Trash record and refuse to create duplicate active Application IDs")

check("Admin application controls send stable IDs and disable mutations for legacy rows",
    "const safeAppId = String(row && row.appId || '').trim();" in admin
    and "selectedApplicationIds = new Set();" in admin
    and "saveBtn.addEventListener('click', () => updateStatus(safeAppId" in admin
    and "deleteBtn.addEventListener('click', () => deleteEntry(safeAppId" in admin
    and "noteSaveBtn.addEventListener('click', () => saveNote(safeAppId" in admin
    and "const appIdsJson = JSON.stringify(validIds);" in admin
    and "api('updatePaymentStatus',{id:String(row.appId||''),paymentStatus:ps.value})" in admin
    and "api('updateFollowup',{id:String(row.appId||''),followupDate:v})" in admin
    and "hasStableAppId ? '' : 'disabled" in admin,
    "F-15: UI must key all application mutations and bulk selection by stable ID; legacy rows without IDs remain read-only")

check("Application Trash UI never falls back to mutable row indexes",
    "function restoreTrashById(applicationId)" in admin
    and "type=application&appId=" in admin
    and "x&&x.type==='application'?'<span" in admin
    and "Restore unavailable — Application ID missing" in admin,
    "F-15: application restore must be disabled when a stable ID is missing; row-index restore remains only for non-application Trash types")


followup_date_helper_start = gs.find("function parseFollowupDate_")
followup_date_helper_end = gs.find("function isAllowedApplicationStatus_", followup_date_helper_start)
followup_date_helper = gs[followup_date_helper_start:followup_date_helper_end] if followup_date_helper_start >= 0 and followup_date_helper_end > followup_date_helper_start else ""
followup_post_api = gs[gs.find('if (data.action === "updateFollowup")'):gs.find('if (data.action === "submitReview")')]
followup_get_api = gs[gs.find('if (p.action === "updateFollowup")'):gs.find('// ============ অ্যাডমিন: একসাথে একাধিক এন্ট্রি স্ট্যাটাস আপডেট')]
check("Follow-up datetime contract accepts validated ISO UTC timestamps and legacy date-only values",
    'parseFollowupDate_(raw)' in followup_post_api
    and 'parseFollowupDate_(raw)' in followup_get_api
    and 'Date.UTC(year, month - 1, day, hour, minute, second, millis)' in followup_date_helper
    and 'date.getUTCFullYear() !== year' in followup_date_helper
    and 'new Date(year, month - 1, day)' in followup_date_helper
    and '.toISOString()' in admin,
    "datetime-local UI sends ISO UTC; both POST and compatibility GET routes must accept strictly validated timestamps while retaining date-only compatibility")


cache_harness_path = ROOT / "security-fixes" / "ISOLATED-CACHE-CHARACTERIZATION-HARNESS.gs"
cache_harness = cache_harness_path.read_text(encoding="utf-8") if cache_harness_path.exists() else ""
# Strip comments before checking API references: documentation may name APIs
# that the isolated harness explicitly does not invoke.
cache_harness_code = re.sub(r"/\*[\s\S]*?\*/", "", cache_harness)
cache_harness_code = re.sub(r"^\s*//.*$", "", cache_harness_code, flags=re.MULTILINE)
check("Isolated CacheService harness is namespaced and limited to synthetic cache/property operations",
    bool(cache_harness_code)
    and "ISOLATED_CACHE_CHARACTERIZATION_" in cache_harness_code
    and '"SYNTHETIC_ONLY"' in cache_harness_code
    and "CacheService.getScriptCache()" in cache_harness_code
    and "PropertiesService.getScriptProperties()" in cache_harness_code
    and "cache.remove(key)" in cache_harness_code
    and "isolatedCacheCleanup()" in cache_harness_code
    and "SpreadsheetApp" not in cache_harness_code
    and "DriveApp" not in cache_harness_code
    and "MailApp" not in cache_harness_code
    and "UrlFetchApp" not in cache_harness_code
    and "ScriptApp" not in cache_harness_code,
    "F-1209: executable harness code must use synthetic namespaced state only and must not call production integrations")



# F-1210: keep row-dependent history writes atomic, but release the shared lock before secondary activity logging.
post_payment = gs[gs.find('if (data.action === "updatePaymentStatus")'):gs.find('if (data.action === "updateFollowup")')]
get_payment = gs[gs.find('if (p.action === "updatePaymentStatus")'):gs.find('if (p.action === "updateFollowup")')]
bulk_status = gs[gs.find('if (p.action === "bulkUpdateStatus")'):gs.find('if (p.action === "updateNote")')]
note_update = gs[gs.find('if (p.action === "updateNote")'):gs.find('if (p.action === "trackVisit")')]
post_followup = gs[gs.find('if (data.action === "updateFollowup")'):gs.find('if (data.action === "submitReview")')]
get_followup = gs[gs.find('if (p.action === "updateFollowup")'):gs.find('if (p.action === "bulkUpdateStatus")')]
check("Payment and private-note activity logging runs after ScriptLock release while history remains atomic",
    'paymentActivity="appId="+resolved.id' in post_payment
    and post_payment.find('payLock.releaseLock()') < post_payment.find('logAdminActivity_("payment_status",paymentActivity)')
    and 'paymentActivity="appId="+resolved.id' in get_payment
    and get_payment.find('payLock.releaseLock()') < get_payment.find('logAdminActivity_("payment_status",paymentActivity)')
    and 'paymentSuccess=true' in get_payment
    and get_payment.find('paymentSuccess=true') < get_payment.find('logAdminActivity_("payment_status",paymentActivity)')
    and 'logApplicationHistory_' in post_payment and 'logApplicationHistory_' in get_payment
    and 'noteActivity="appId="+resolved.id' in note_update
    and note_update.find('nLock.releaseLock()') < note_update.find('logAdminActivity_("update_note",noteActivity)')
    and 'noteSuccess=true' in note_update
    and note_update.find('noteSuccess=true') < note_update.find('logAdminActivity_("update_note",noteActivity)')
    and 'logApplicationHistory_' in note_update
    and 'followupActivity="appId="+resolved.id' in post_followup
    and post_followup.find('fLock.releaseLock()') < post_followup.find('logAdminActivity_("followup_update",followupActivity)')
    and 'followupSuccess=true' in post_followup
    and 'followupActivity="appId="+resolved.id' in get_followup
    and get_followup.find('fLock.releaseLock()') < get_followup.find('logAdminActivity_("followup_update",followupActivity)')
    and 'followupSuccess=true' in get_followup,
    "F-1210: secondary activity writes should not extend critical sections; row-index-dependent history stays serialized")
check("Bulk status activity logging is deferred until after the atomic row/history batch",
    'bulkActivities.push(' in bulk_status
    and bulk_status.find('bLock.releaseLock()') < bulk_status.find('bulkActivities.forEach')
    and bulk_status.find('bLock.releaseLock()') < bulk_status.find('clearCache(')
    and 'logApplicationHistory_' in bulk_status
    and 'clearCache(' in bulk_status,
    "F-1210: bulk status rows and row-dependent history remain atomic; activity log runs after release")


# F-1236: static hub/index write failures must remain visible to deferred retry.
sync_start = gs.find("function syncStaticPages_()")
sync_end = gs.find("// পোস্ট বদলালে চুপচাপ চেষ্টা করে", sync_start)
sync_code = gs[sync_start:sync_end] if sync_start >= 0 and sync_end > sync_start else ""
check("Static sync fails closed and preserves retry state when any hub/index write fails",
    bool(sync_code)
    and 'const indexFailures = [];' in sync_code
    and 'if (!ok1) indexFailures.push("posts.html")' in sync_code
    and 'if (!ok2) indexFailures.push("sitemap.xml")' in sync_code
    and 'if (!ok3) indexFailures.push("en.html")' in sync_code
    and 'if (!ok4) indexFailures.push("feed.xml")' in sync_code
    and 'if (!ghPutFile_("c/" + c.slug + ".html"' in sync_code
    and 'if (!indexFailures.length) pr.setProperty("SG_INDEX_SIG", sigNow)' in sync_code
    and 'else pr.setProperty("SYNC_INDEX_FAILURES", JSON.stringify(indexFailures))' in sync_code
    and 'return { ok: false, pending: pendingNow, error: "index update failed: " + indexFailures.join(", ") }' in sync_code,
    "F-1235: any failed hub/sitemap/RSS/category write must return ok:false and must not advance the successful index signature")

# F-1237: deferred sync must schedule bounded retries after static index failure.
deferred_start = gs.find("function runDeferredSync_()")
deferred_end = gs.find("function getAppsSheet_()", deferred_start)
deferred_code = gs[deferred_start:deferred_end] if deferred_start >= 0 and deferred_end > deferred_start else ""
check("Deferred sync converts static-index failure into a bounded scheduled retry",
    bool(deferred_code)
    and 'if (!r || !r.ok) throw new Error("static sync: " + ((r && r.error) || "unknown"))' in deferred_code
    and 'pr.setProperty("SYNC_LAST_ERROR", failure)' in deferred_code
    and 'queueSyncRetry_("runDeferredSync", failure)' in deferred_code
    and 'finally { releaseSyncRun_(owner); }' in deferred_code
    and 'function queueSyncRetry_(context, error)' in retry_helper
    and 'if (retry <= 3)' in retry_helper
    and 'Math.min(5 * 60000 * retry, 30 * 60000)' in retry_helper
    and 'retry limit reached: ' in retry_helper,
    "F-1237: a failed static sync must release its run claim, record the failure, schedule at most three delayed retries, then log exhaustion")

# F-1239: every static-sync retry path must surface scheduling failures and never report false success.
schedule_start = gs.find("function logSyncScheduleFailure_(context, ms, error)")
schedule_end = gs.find("function getAppsSheet_()", schedule_start)
schedule_code = gs[schedule_start:schedule_end] if schedule_start >= 0 and schedule_end > schedule_start else ""
admin_sync_start = gs.find('if (p.action === "adminSyncAll")')
admin_sync_end = gs.find('if (p.action === "publishSnapshot")', admin_sync_start)
admin_sync_code = gs[admin_sync_start:admin_sync_end] if admin_sync_start >= 0 and admin_sync_end > admin_sync_start else ""
check("Retry trigger failures are persisted and logged; fallback sync validates snapshot and static-sync results",
    bool(schedule_code)
    and 'function logSyncScheduleFailure_' in schedule_code
    and 'logAdminActivity_("sync_retry_schedule_failed", detail)' in schedule_code
    and 'function queueSyncRetry_' in schedule_code
    and 'if (!snap || !snap.ok) throw new Error("snapshot:' in schedule_code
    and 'if (!sync || !sync.ok) throw new Error("static sync:' in schedule_code
    and 'queueSyncRetry_("autoSnapshot fallback", err)' in schedule_code,
    "F-1239: fallback must not swallow snapshot/static-sync failures, and trigger creation errors must be persisted/logged")
check("Deferred sync records retry-queue failures and does not silently lose pending work",
    'if (!scheduleSync_(60000))' in schedule_code
    and 'queueSyncRetry_("runDeferredSync", failure)' in schedule_code
    and 'queueSyncRetry_("runDeferredSync pending pages"' in schedule_code
    and 'SYNC_LAST_ERROR' in schedule_code,
    "F-1239: claim, failure, and continuation retry paths must leave an observable error if trigger scheduling fails")
check("Admin Sync All reports partial completion when remaining pages cannot be scheduled",
    bool(admin_sync_code)
    and 'let retryQueued = true;' in admin_sync_code
    and 'if (!retryQueued) {' in admin_sync_code
    and 'retryScheduled:false' in admin_sync_code
    and 'success:false' in admin_sync_code,
    "F-1239: adminSyncAll must not report success when pending pages remain and the retry trigger could not be created")

check("Orphan-page health check reports every unavailable GitHub listing, including 404",
    '} else {\\n          // A 404 is not proof that the directory is empty; it can mean the\\n          // expected path is missing or unavailable. Report every non-200 result.\\n          issues.push("স্ট্যাটিক পেজের তালিকা যাচাই করা যায়নি (GitHub API " + listing.code + "); orphan status অনিশ্চিত");\\n        }'.replace("\\n", "\n") in gs,
    "an unavailable GitHub directory listing must be reported as uncertain; 404 must never be treated as an empty directory")

check("Post-source failures are surfaced by the site health monitor",
    'issues.push("পোস্ট তালিকা যাচাই করা যায়নি; স্ট্যাটিক পেজ ও orphan status অনিশ্চিত")' in gs
    and 'issues.push("পোস্ট তালিকা পড়তে বা parse করতে ব্যর্থ; স্ট্যাটিক পেজ ও orphan status অনিশ্চিত")' in gs
    and 'catch (e4) {\\n    issues.push(' in gs,
    "opsWatch_ must warn when getPosts returns invalid data or throws/JSON parsing fails; it must not silently swallow health-monitor failures")


failed = [item for item in checks if not item[1]]
for name, ok, detail in checks:
    print(f"{'PASS' if ok else 'FAIL'}: {name}")
    if not ok:
        print(f"  {detail}")
print(f"Security regression checks: {len(checks) - len(failed)}/{len(checks)} passed.")
if failed:
    sys.exit(1)
