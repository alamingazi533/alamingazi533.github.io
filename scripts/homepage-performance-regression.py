#!/usr/bin/env python3
"""Guard homepage font stability, reserved image geometry and correct loading priority."""
from pathlib import Path

html = Path("index.html").read_text(encoding="utf-8")
js = Path("site-app.js").read_text(encoding="utf-8")
active_fonts = [
    line for line in html.splitlines()
    if "fonts.googleapis.com/css2" in line and 'rel="stylesheet"' in line
    and "media=" in line
]
if len(active_fonts) != 1 or "display=optional" not in active_fonts[0]:
    raise SystemExit("Homepage must keep one deferred Google Fonts stylesheet with display=optional")
if "fonts.gstatic.com" not in html or 'rel="preconnect"' not in html:
    raise SystemExit("Google Fonts asset preconnect is missing")
if ".top-action-bar{" not in html or "min-height:36px" not in html or "line-height:20px" not in html:
    raise SystemExit("Homepage action bar must reserve a stable 36px row before the profile image")
if ".big-visit-count .bvc-num" not in html or ".stats-bar .stat-num" not in html:
    raise SystemExit("Dynamic homepage counters must reserve stable numeric geometry")
if not ('class="profile-pic"' in html and 'width="150"' in html and 'height="150"' in html
        and 'loading="eager"' in html and 'fetchpriority="high"' in html):
    raise SystemExit("The above-the-fold profile image must keep reserved dimensions and high priority")
if "function magMedia(p, sizes)" not in js:
    raise SystemExit("Magazine card helper must support responsive size hints")
mag_media = js[js.index("function magMedia(p, sizes)"):js.index("function magLink(p)")]
if 'loading="lazy"' not in mag_media or 'width="1200" height="675"' not in mag_media:
    raise SystemExit("Below-the-fold magazine images must be lazy-loaded and reserve their 16:9 geometry")
if 'fetchpriority="high"' in mag_media or 'loading="eager"' in mag_media:
    raise SystemExit("Below-the-fold magazine images must not outrank the actual above-the-fold content")
if not all(x in mag_media for x in ("=w320 320w", "=w640 640w", "=w960 960w", "=w1200 1200w")):
    raise SystemExit("Googleusercontent magazine images must expose responsive width candidates")
print("PASS: homepage fonts, header/counter geometry, image sizing and loading priority.")

# Live chat remains user-triggerable while its heavy widget waits until after
# the initial homepage render window.
if "window.__loadTawk = loadTawk" not in html:
    raise SystemExit("Tawk user-triggered loader hook is missing")
if "window.__loadTawk();" not in html:
    raise SystemExit("Live chat button no longer triggers Tawk loading")
if "},12000);" not in html:
    raise SystemExit("Tawk initial-load delay is missing")
if "requestIdleCallback(loadTawk,{timeout:3000})" not in html:
    raise SystemExit("Tawk idle-load fallback is missing")
print("PASS: Tawk is deferred but remains available on explicit chat request.")

# FAQ answer text uses dedicated high-contrast colors in both themes.
if "--faq-text:#59513F;" not in html or "--faq-text:#C7C1AE;" not in html:
    raise SystemExit("FAQ answer contrast tokens must be defined for light and dark themes")
faq_css = html[html.index(".faq-a{"):html.index(".faq-item.open .faq-a{")]
if "color:var(--faq-text);" not in faq_css:
    raise SystemExit("FAQ answers must use the dedicated accessible text color")
print("PASS: FAQ answer text uses theme-aware contrast colors.")

# Landing-page section headings also need theme-aware accessible contrast.
if "#landingBottom .section-label{color:var(--faq-text);}" not in html:
    raise SystemExit("Landing section headings must use the accessible theme-aware text color")
print("PASS: landing section headings use theme-aware contrast colors.")

# Load the main application bundle without making its execution a prerequisite
# for the browser's first render opportunity. The preload keeps it available
# quickly after the first paint; the load-event path covers browsers without RAF.
if '<link rel="preload" as="script" href="site-app.js?v=25" fetchpriority="low">' not in html:
    raise SystemExit("site-app.js must be preloaded at low priority")
if '<script src="site-app.js?v=25"' in html:
    raise SystemExit("site-app.js must not execute as a parser/defer script")
loader_start = html.find("function startSiteApp()")
loader_end = html.find("</script>", loader_start)
if loader_start < 0 or loader_end < 0:
    raise SystemExit("post-first-paint site-app loader is missing")
loader = html[loader_start:loader_end]
for required in (
    "if(started) return;",
    "script.src = 'site-app.js?v=25';",
    "script.async = true;",
    "document.body.appendChild(script);",
    "window.requestAnimationFrame(function(){",
    "window.requestAnimationFrame(startSiteApp);",
    "window.addEventListener('load', startSiteApp, {once:true});",
):
    if required not in loader:
        raise SystemExit(f"site-app first-paint loader contract missing: {required}")
print("PASS: site-app.js is preloaded at low priority and executes after a first-paint opportunity.")

