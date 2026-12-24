#!/usr/bin/env python3
"""Guard high-priority loading for the known above-the-fold LCP images."""
from pathlib import Path

expected = {
    "p/09196ce8.html": "fb-advanced-protection-is-on.jpg",
    "p/26161bc3.html": "fb-sent-friend-requests-limit.jpg",
}
for filename, asset in expected.items():
    html = Path(filename).read_text(encoding="utf-8")
    start = html.find("<img ")
    end = html.find(">", start)
    if start < 0 or end < 0:
        raise SystemExit(f"{filename}: first post image is missing")
    image = html[start:end + 1]
    if asset not in image:
        raise SystemExit(f"{filename}: expected first content image is not first")
    for attr in ('loading="eager"', 'fetchpriority="high"', 'decoding="async"', 'width="800"', 'height='):
        if attr not in image:
            raise SystemExit(f"{filename}: first content image missing {attr}")
    if 'loading="lazy"' in image:
        raise SystemExit(f"{filename}: above-the-fold LCP image must not be lazy-loaded")
print("PASS: the two identified above-the-fold post LCP images load eagerly at high priority.")
