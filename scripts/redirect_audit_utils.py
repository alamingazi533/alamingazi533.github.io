"""Pure helpers for classifying HTTP redirect audit results."""
from urllib.parse import urlsplit

def redirect_diagnostics(source_url, final_url, hops):
    chain = list(hops or [])
    visited = [source_url] if source_url else []
    loop = False
    downgrade = False
    cross_host = False
    for hop in chain:
        source = hop.get("from", "")
        target = hop.get("to", "")
        if source and target:
            if target in visited:
                loop = True
            visited.append(target)
            before, after = urlsplit(source), urlsplit(target)
            if before.scheme.lower() == "https" and after.scheme.lower() == "http":
                downgrade = True
            if (before.hostname or "").lower() != (after.hostname or "").lower():
                cross_host = True
    return {
        "redirect_chain": chain,
        "redirect_count": len(chain),
        "redirect_loop": loop,
        "https_downgrade": downgrade,
        "cross_host_redirect": cross_host,
    }

def is_broken(status, redirect_loop=False):
    # HTTP 429 is a temporary rate-limit response, not a confirmed broken link.
    return bool(redirect_loop) or status == 0 or (status >= 400 and status != 429)
