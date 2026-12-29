#!/usr/bin/env python3
"""Regression guards for lazy feature startup and preserved public interactions."""
from pathlib import Path
import subprocess

app = Path("site-app.js").read_text(encoding="utf-8")
qr = Path("receipt-qr-fallback.js").read_text(encoding="utf-8")
html = Path("index.html").read_text(encoding="utf-8")

def require(condition, message):
    if not condition:
        raise SystemExit("FAIL: " + message)

# Only load the relatively heavy QR fallback if the primary QR library is unavailable.
require("function sgQrMatrix" not in app and "function sgQrDataUrl" not in app,
        "QR fallback implementation still inflates the main site-app.js bundle")
require("loadExternalScriptOnce('/receipt-qr-fallback.js','site-receipt-qr-fallback')" in app,
        "receipt flow does not lazy-load the QR fallback")
require("window.SiteReceiptQr = Object.freeze({ dataUrl: sgQrDataUrl });" in qr,
        "lazy QR fallback does not expose the expected API")

# Location data is not fetched on every homepage visit; opening the form starts it.
require("afterFirstPaint(loadGlobalCountries" not in app,
        "country data is still scheduled unconditionally on homepage load")
form_view = app[app.index("function applyRegFormView"):app.index("function revealRegForm")]
require("if(show)" in form_view and "loadGlobalCountries()" in form_view,
        "opening the application form no longer initializes country options")
require("let __countryOptionsLoading = false;" in app,
        "country initialization is missing its duplicate-request guard")
require("if(countrySelect.options.length <= 1) await loadGlobalCountries();" in app,
        "saved application drafts no longer wait for location options")

# Shared excerpts (including dynamic post metadata) must never end on a partial word.
excerpt_start = app.index("function blogExcerpt(")
excerpt_end = app.index("\\n}", excerpt_start) + 2
excerpt_fn = app[excerpt_start:excerpt_end]
node_test = r"""
const cases = [
  ['hello wonderful world', 8, 'hello…'],
  ['hello wonderful world', 5, 'hello…'],
  ['longword next', 4, 'longword…'],
  ['short text', 20, 'short text'],
  ['বাংলা শব্দের পরীক্ষা', 7, 'বাংলা…'],
  ['A😀BCD next', 3, 'A😀BCD…']
];
for (const [input, limit, expected] of cases) {
  const actual = blogExcerpt(input, limit);
  if (actual !== expected) {
    throw new Error(JSON.stringify({input, limit, expected, actual}));
  }
}
"""
subprocess.run(["node", "-e", excerpt_fn + "\\n" + node_test], check=True)
require("const postExcerpt = blogExcerpt(post.content, 155);" in app,
        "dynamic post metadata no longer uses the shared safe excerpt helper")

# Blog data is route-aware and viewport-aware; explicit post/archive URLs remain immediate.
require("const __blogRouteRequested" in app and "if(__blogRouteRequested)" in app,
        "direct post/archive route no longer starts loading immediately")
require("new IntersectionObserver" in app and "rootMargin:'250px 0px'" in app,
        "homepage blog list is not lazy-loaded near its viewport")
require("function loadPosts()" in app and "initBlogRouter();" in app,
        "blog loading/router functions are missing")
refresh = app[app.index("function refreshBlogDataSilently"):app.index("function submitPostComment")]
require("blogViewForRefresh.style.display === 'none'" in refresh,
        "background blog refresh is not gated to an open blog view")

# Statistics/reviews and visit tracking retain their existing behavior.
require("afterFirstPaint(()=>loadHomeData(false),1400);" in app,
        "homepage stats/reviews no longer use deferred combined loading")
require("renderStats(data.stats);" in app and "renderReviews(data.reviews);" in app,
        "combined homepage data no longer renders statistics and reviews")
require("afterFirstPaint(trackVisitWithLocation,2500);" in app,
        "visit tracking no longer waits for a real visitor interaction")
require("function sendVisitDuration()" in app and "window.addEventListener('pagehide', sendVisitDuration)" in app,
        "visit-duration tracking hooks were removed")

# Core interaction handlers remain in the main bundle and public markup.
for needle, label in [
    ("document.getElementById('themeToggleBtn').addEventListener('click'", "theme toggle"),
    ("document.getElementById('langToggleBtn').addEventListener('click'", "language toggle"),
    ("form.addEventListener('submit'", "application form submission"),
    ("function loadPostComments(postId)", "post comments loading"),
    ("function submitPostComment(postId)", "post comment submission"),
    ("if(reviewSubmitBtn)", "review submission"),
    ("function initBlogRouter()", "blog routing"),
    ("window.addEventListener('popstate'", "history routing"),
]:
    require(needle in app, label + " handler missing")

require('id="regForm"' in html and 'id="country"' in html and 'id="reviewSubmitBtn"' in html,
        "application/location/review controls missing from homepage")
require("display=optional" in html, "existing Google Fonts setting changed unexpectedly")

print("PASS: lazy QR chunk, on-demand country data, viewport-aware blog loading, background refresh gating, and core form/theme/language/routing/comments/reviews/visit-tracking contracts.")
