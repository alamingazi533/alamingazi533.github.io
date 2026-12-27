from pathlib import Path
import re

source = Path("sw.js").read_text(encoding="utf-8")

checks = {
    "unique site-specific cache namespace": 'const CACHE_PREFIX = "alamingazi533-public-site-";' in source,
    "versioned cache uses strict prefix": 'const CACHE_NAME = CACHE_PREFIX + "v7";' in source,
    "old-cache cleanup uses exact namespace": '.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)' in source,
    "admin and sensitive endpoint paths are excluded": bool(re.search(r"admin\\s*\\(\\?:\\.html\\|\\[-/\\]\\)", source)) and all(term in source for term in ("api|private|backup|trash|receipt|application|payment|customer|user")),
    "generated post cache path is constrained": 'const PUBLIC_POST_PAGE = /^\\/p\\/[a-f0-9]{8}\\.html$/i;' in source,
    "JSON caching is limited to manifest": 'filename.toLowerCase() === "manifest.json"' in source,
    "JavaScript caching is explicit allowlist": "PUBLIC_ROOT_ASSETS.test(filename)" in source,
    "private and no-store responses are rejected": bool(re.search(r"private\\|no-store", source)) and "response.status !== 200" in source,
    "opaque responses are rejected": 'response.type !== "basic"' in source,
    "wildcard Vary responses are rejected": 'Vary' in source and r"\\*" in source,
    "cache writes pass through guarded helper": "if (!isCacheableResponse(response)) return;" in source and "await cache.put(request, response.clone());" in source,
    "only own cache is queried": "async function matchOwnCache(request)" in source and "return cache.match(request);" in source,
    "global caches.match is not used": "caches.match(" not in source,
    "query and fragment variants are not persisted": "!url.search && !url.hash" in source,
    "only GET requests are handled": 'if (event.request.method !== "GET") return;' in source,
    "cross-origin requests are bypassed": "if (url.origin !== self.location.origin) return;" in source,
    "OneSignal service worker import remains": 'importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");' in source,
}

failed = [name for name, passed in checks.items() if not passed]
for name, passed in checks.items():
    print(("PASS " if passed else "FAIL ") + name)
print(f"Service-worker cache security checks: {len(checks) - len(failed)}/{len(checks)} passed.")
if failed:
    raise SystemExit("Service-worker cache regression failed: " + "; ".join(failed))
