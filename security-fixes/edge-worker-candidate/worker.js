import { AtomicRateCounter } from "./durable-counter.js";
import { COUNTER_POLICIES } from "./counter-policy.js";
export { AtomicRateCounter };
/**
 * Experimental Cloudflare Worker candidate for F-1183 and F-1195.
 * No secrets or production URLs are included. Do not deploy as-is.
 *
 * Required secrets/config:
 *   EDGE_HMAC_SECRET  - random secret shared with Apps Script Script Properties
 *   APPS_SCRIPT_URL   - exact deployed Apps Script URL (question route only)
 *   ALLOWED_ORIGINS   - comma-separated exact browser origins
 *
 * Routes:
 *   POST /api/question  Browser -> Worker -> signed Apps Script envelope
 *   POST /egress         Apps Script -> Worker -> one public URL, no redirects
 */
const encoder = new TextEncoder();


/**
 * Durable, globally serialized reader-question quota.
 * Stores only the HMAC-derived visitor key and timestamps; never raw IPs.
 * One named Durable Object provides a strict cross-location per-visitor window.
 */
export class QuestionRateLimiter {
  constructor(state) {
    this.state = state;
    this.ready = state.blockConcurrencyWhile(() => {
      state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS question_requests (nonce TEXT PRIMARY KEY, visitor TEXT NOT NULL, issued_at INTEGER NOT NULL, consumed_at INTEGER)"
      );
      state.storage.sql.exec(
        "CREATE INDEX IF NOT EXISTS question_requests_visitor_ts ON question_requests(visitor, issued_at)"
      );
      state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS captcha_used (nonce TEXT PRIMARY KEY, used_at INTEGER NOT NULL)"
      );
    });
  }

  async fetch(request) {
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    let input;
    try { input = await request.json(); }
    catch (_) { return json({ error: "invalid_json" }, 400); }
    const action = String(input?.action || "reserve");
    const nonce = String(input?.nonce || "");
    if (action === "consumeCaptcha" ? !/^[a-f0-9]{16}$/.test(nonce) : !/^[a-f0-9]{32}$/.test(nonce)) {
      return json({ error: "invalid_nonce" }, 400);
    }

    await this.ready;
    const now = Date.now();
    const cutoff = now - 3600000;
    try {
      const sql = this.state.storage.sql;
      if (action === "consumeCaptcha") {
        sql.exec("DELETE FROM captcha_used WHERE used_at <= ?", now - 21600000);
        const used = sql.exec("SELECT used_at FROM captcha_used WHERE nonce = ?", nonce).toArray();
        if (used.length) return json({ error: "captcha_nonce_replayed" }, 409);
        sql.exec("INSERT INTO captcha_used(nonce, used_at) VALUES(?, ?)", nonce, now);
        // SQLite statements run synchronously; schedule cleanup after the atomic write path.
        await this.state.storage.setAlarm(now + 3600000);
        return json({ consumed: true });
      }
      if (action === "consume") {
        const issued = sql.exec(
          "SELECT issued_at, consumed_at FROM question_requests WHERE nonce = ?", nonce
        ).toArray();
        if (!issued.length || issued[0].consumed_at !== null ||
            !Number.isFinite(Number(issued[0].issued_at)) ||
            now - Number(issued[0].issued_at) > 30000 ||
            now < Number(issued[0].issued_at) - 5000) {
          return json({ error: "nonce_invalid_or_replayed" }, 401);
        }
        sql.exec("UPDATE question_requests SET consumed_at = ? WHERE nonce = ?", now, nonce);
        return json({ consumed: true });
      }
      if (action !== "reserve") return json({ error: "invalid_action" }, 400);
      const visitor = String(input?.visitor || "");
      if (!/^[a-f0-9]{64}$/.test(visitor)) return json({ error: "invalid_visitor" }, 400);
      sql.exec("DELETE FROM question_requests WHERE issued_at <= ?", cutoff);
      const rows = sql.exec(
        "SELECT COUNT(*) AS count FROM question_requests WHERE visitor = ? AND issued_at > ?",
        visitor, cutoff
      ).toArray();
      const count = Number(rows?.[0]?.count);
      if (!Number.isSafeInteger(count) || count < 0) {
        return json({ error: "quota_state_unavailable" }, 503);
      }
      if (count >= 15) return json({ allowed: false, remaining: 0 }, 429);
      sql.exec("INSERT INTO question_requests(nonce, visitor, issued_at, consumed_at) VALUES(?, ?, ?, NULL)", nonce, visitor, now);
      // SQLite statements run synchronously and atomically before this scheduling await.
      await this.state.storage.setAlarm(now + 3600000);
      return json({ allowed: true, remaining: 14 - count });
    } catch (_) {
      // Fail closed: quota storage errors must never silently bypass the limit.
      return json({ error: "quota_state_unavailable" }, 503);
    }
  }

  async alarm() {
    const cutoff = Date.now() - 3600000;
    this.state.storage.sql.exec("DELETE FROM question_requests WHERE issued_at <= ?", cutoff);
    this.state.storage.sql.exec("DELETE FROM captcha_used WHERE used_at <= ?", Date.now() - 21600000);
    const rows = this.state.storage.sql.exec(
      "SELECT COUNT(*) AS count FROM question_requests"
    ).toArray();
    const captchaRows = this.state.storage.sql.exec(
      "SELECT COUNT(*) AS count FROM captcha_used"
    ).toArray();
    if (Number(rows?.[0]?.count) + Number(captchaRows?.[0]?.count) > 0) {
      await this.state.storage.setAlarm(Date.now() + 3600000);
    }
  }
}

export async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(String(value)));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(String(secret)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(String(message)));
  return [...new Uint8Array(signature)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a, b) {
  a = String(a || "");
  b = String(b || "");
  if (!/^[a-f0-9]{64}$/i.test(a) || !/^[a-f0-9]{64}$/i.test(b) || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function readTextLimited(stream, limit) {
  if (!stream) return "";
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.byteLength;
      if (total > limit) {
        try { await reader.cancel(); } catch (_) {}
        throw new Error("body_limit_exceeded");
      }
      chunks.push(part.value);
    }
  } finally {
    try { reader.releaseLock(); } catch (_) {}
  }
  const joined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { joined.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(joined);
}

export function isConfiguredSecret(value) {
  return typeof value === "string" && new TextEncoder().encode(value).byteLength >= 32;
}

export function isValidContentLength(value) {
  return /^\d+$/.test(String(value)) && Number(value) <= 8192;
}

export function isFreshTimestamp(timestamp, now = Date.now()) {
  if (!/^\d{13}$/.test(String(timestamp))) return false;
  const age = now - Number(timestamp);
  return Number.isFinite(age) && age >= -5000 && age <= 30000;
}

export function validateAppsScriptTarget(raw) {
  let target;
  try { target = new URL(String(raw)); } catch (_) { return false; }
  return target.protocol === "https:" && target.hostname === "script.google.com" &&
    !target.username && !target.password && !target.port && !target.search && !target.hash &&
    /^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(target.pathname);
}

export function validateDestination(raw) {
  let u;
  try { u = new URL(String(raw)); } catch (_) { return { ok: false, reason: "bad_url" }; }
  if (!["http:", "https:"].includes(u.protocol)) return { ok: false, reason: "scheme" };
  if (u.username || u.password) return { ok: false, reason: "credentials" };
  if (u.port && !["80", "443"].includes(u.port)) return { ok: false, reason: "port" };
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (!host || host.startsWith("[") || host === "localhost" ||
      host.endsWith(".localhost") || host.endsWith(".local") ||
      host.endsWith(".internal") || host === "metadata" ||
      host === "metadata.google.internal") return { ok: false, reason: "host" };
  // Reject dotted IPv4, abbreviated/octal/hex/integer IPv4 forms and non-DNS labels.
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host) ||
      /^(?:0x[0-9a-f]+|\d+)(?:\.(?:0x[0-9a-f]+|\d+))*$/i.test(host) ||
      !/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(host)) {
    return { ok: false, reason: "ip_or_invalid_host" };
  }
  return { ok: true, url: u };
}

function json(data, status = 200, origin = "") {
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  if (origin) {
    headers["access-control-allow-origin"] = origin;
    headers["access-control-allow-methods"] = "POST, OPTIONS";
    headers["access-control-allow-headers"] = "content-type";
    headers["vary"] = "Origin";
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function allowedOrigin(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map(x => x.trim()).filter(Boolean);
  return allowed.includes(origin) ? origin : "";
}

async function handleQuestion(request, env, origin) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, origin);
  if (!isConfiguredSecret(env.EDGE_HMAC_SECRET) || !env.APPS_SCRIPT_URL) return json({ error: "not_configured" }, 503, origin);
  const ip = request.headers.get("CF-Connecting-IP");
  if (!ip) return json({ error: "trusted_edge_ip_unavailable" }, 503, origin);
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null && !isValidContentLength(declaredLength)) {
    return json({ error: "payload_too_large" }, 413, origin);
  }
  let raw;
  try { raw = await readTextLimited(request.body, 8192); }
  catch (_) { return json({ error: "payload_too_large" }, 413, origin); }
  let payload;
  try { payload = JSON.parse(raw); } catch (_) { return json({ error: "invalid_json" }, 400, origin); }
  if (!payload || payload.action !== "askQuestion") return json({ error: "unsupported_action" }, 400, origin);
  if (!validateAppsScriptTarget(env.APPS_SCRIPT_URL)) return json({ error: "invalid_upstream" }, 503);
  const target = new URL(env.APPS_SCRIPT_URL);

  const timestamp = String(Date.now());
  const visitor = await hmacHex(env.EDGE_HMAC_SECRET, "visitor:" + ip);
  const nonce = crypto.randomUUID().replace(/-/g, "").toLowerCase();
  if (!env.QUESTION_LIMITER) return json({ error: "quota_unavailable" }, 503, origin);
  try {
    const limiterId = env.QUESTION_LIMITER.idFromName("global-reader-question-quota");
    const limiter = env.QUESTION_LIMITER.get(limiterId);
    const quotaResponse = await limiter.fetch("https://question-limiter/check", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "reserve", visitor, nonce })
    });
    if (quotaResponse.status === 429) return json({ error: "rate_limited" }, 429, origin);
    const quotaResult = await quotaResponse.json().catch(() => null);
    if (!quotaResponse.ok || !quotaResult || quotaResult.allowed !== true) {
      return json({ error: "quota_unavailable" }, 503, origin);
    }
  } catch (_) {
    return json({ error: "quota_unavailable" }, 503, origin);
  }
  const bodyHash = await sha256Hex(raw);
  const signature = await hmacHex(env.EDGE_HMAC_SECRET, timestamp + "\n" + visitor + "\n" + nonce + "\n" + bodyHash);
  const envelope = { __edge: { timestamp, visitor, nonce, body: raw, signature } };

  try {
    const upstream = await fetch(target.toString(), {
      method: "POST",
      redirect: "follow", // fixed Google Apps Script deployment only; never user-controlled
      headers: { "content-type": "text/plain;charset=utf-8" },
      body: JSON.stringify(envelope),
      signal: AbortSignal.timeout(10000)
    });
    let text;
    try { text = await readTextLimited(upstream.body, 16384); }
    catch (_) { return json({ error: "upstream_response_too_large" }, 502, origin); }

    // Apps Script ContentService may redirect to a Google-hosted response URL.
    // Never expose that URL (it can contain a one-time content key), but retain
    // safe response metadata so an auth page/redirect failure is diagnosable.
    const contentType = String(upstream.headers.get("content-type") || "").toLowerCase();
    const responseHost = (() => {
      try { return new URL(upstream.url).hostname.toLowerCase(); }
      catch (_) { return ""; }
    })();
    let parsed;
    try { parsed = JSON.parse(text); }
    catch (_) {
      return json({
        error: "upstream_invalid_response",
        upstreamStatus: upstream.status,
        upstreamRedirected: upstream.redirected === true,
        upstreamContentType: contentType.split(";")[0].slice(0, 80),
        upstreamHost: responseHost
      }, 502, origin);
    }
    if (!upstream.ok) {
      return json({
        error: "upstream_rejected",
        upstreamStatus: upstream.status,
        upstreamRedirected: upstream.redirected === true,
        upstreamContentType: contentType.split(";")[0].slice(0, 80),
        upstreamHost: responseHost
      }, 502, origin);
    }
    return new Response(JSON.stringify(parsed), {
      status: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        ...(origin ? { "access-control-allow-origin": origin, "vary": "Origin" } : {})
      }
    });
  } catch (_) {
    return json({ error: "upstream_unavailable" }, 502, origin);
  }
}


async function handleQuestionNonceConsume(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!isConfiguredSecret(env.EDGE_HMAC_SECRET) || !env.QUESTION_LIMITER) {
    return json({ error: "not_configured" }, 503);
  }
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null && !isValidContentLength(declaredLength)) {
    return json({ error: "payload_too_large" }, 413);
  }
  let raw;
  try { raw = await readTextLimited(request.body, 4096); }
  catch (_) { return json({ error: "payload_too_large" }, 413); }
  let input;
  try { input = JSON.parse(raw); } catch (_) { return json({ error: "invalid_json" }, 400); }
  const timestamp = String(input?.timestamp || "");
  const nonce = String(input?.nonce || "");
  if (!isFreshTimestamp(timestamp) || !/^[a-f0-9]{32}$/.test(nonce)) {
    return json({ error: "invalid_request" }, 401);
  }
  const expected = await hmacHex(env.EDGE_HMAC_SECRET, timestamp + "\n" + nonce);
  if (!safeEqual(expected, input.signature)) return json({ error: "unauthorized" }, 401);
  try {
    const limiter = env.QUESTION_LIMITER.get(
      env.QUESTION_LIMITER.idFromName("global-reader-question-quota")
    );
    const result = await limiter.fetch("https://question-limiter/consume", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "consume", nonce })
    });
    if (!result.ok) return json({ error: "nonce_invalid_or_replayed" }, 401);
    return json({ consumed: true });
  } catch (_) {
    return json({ error: "nonce_verification_unavailable" }, 503);
  }
}


/**
 * Isolated-test-only nonce reservation bridge.
 * HMAC-authenticated Apps Script caller; never accepts browser requests.
 * Request MAC: timestamp + "\nreserve\n" + visitor + "\n" + nonce
 */
async function handleTestQuestionNonceReserve(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!isConfiguredSecret(env.EDGE_HMAC_SECRET) || !env.QUESTION_LIMITER) {
    return json({ error: "not_configured" }, 503);
  }
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null && !isValidContentLength(declaredLength)) {
    return json({ error: "payload_too_large" }, 413);
  }
  let raw;
  try { raw = await readTextLimited(request.body, 4096); }
  catch (_) { return json({ error: "payload_too_large" }, 413); }
  let input;
  try { input = JSON.parse(raw); } catch (_) { return json({ error: "invalid_json" }, 400); }
  const timestamp = String(input?.timestamp || "");
  const visitor = String(input?.visitor || "");
  const nonce = String(input?.nonce || "");
  if (!isFreshTimestamp(timestamp) ||
      !/^[a-f0-9]{64}$/.test(visitor) ||
      !/^[a-f0-9]{32}$/.test(nonce)) {
    return json({ error: "invalid_request" }, 400);
  }
  const expected = await hmacHex(
    env.EDGE_HMAC_SECRET,
    timestamp + "\nreserve\n" + visitor + "\n" + nonce
  );
  if (!safeEqual(expected, input.signature)) return json({ error: "unauthorized" }, 401);
  try {
    const limiter = env.QUESTION_LIMITER.get(
      env.QUESTION_LIMITER.idFromName("global-reader-question-quota")
    );
    const result = await limiter.fetch("https://question-limiter/reserve-test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "reserve", visitor, nonce })
    });
    const payload = await result.json().catch(() => ({}));
    if (!result.ok) return json(payload, result.status);
    return json({ allowed: payload.allowed === true, remaining: payload.remaining, testOnly: true });
  } catch (_) {
    return json({ error: "quota_unavailable" }, 503);
  }
}

async function handleCaptchaNonceConsume(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!isConfiguredSecret(env.EDGE_HMAC_SECRET) || !env.QUESTION_LIMITER) {
    return json({ error: "not_configured" }, 503);
  }
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null && !isValidContentLength(declaredLength)) {
    return json({ error: "payload_too_large" }, 413);
  }
  let raw;
  try { raw = await readTextLimited(request.body, 4096); }
  catch (_) { return json({ error: "payload_too_large" }, 413); }
  let input;
  try { input = JSON.parse(raw); } catch (_) { return json({ error: "invalid_json" }, 400); }
  const timestamp = String(input?.timestamp || "");
  const nonce = String(input?.nonce || "");
  if (!isFreshTimestamp(timestamp) || !/^[a-f0-9]{16}$/.test(nonce)) {
    return json({ error: "invalid_request" }, 401);
  }
  const expected = await hmacHex(env.EDGE_HMAC_SECRET, timestamp + "\n" + nonce);
  if (!safeEqual(expected, input.signature)) return json({ error: "unauthorized" }, 401);
  try {
    const limiter = env.QUESTION_LIMITER.get(
      env.QUESTION_LIMITER.idFromName("global-reader-question-quota")
    );
    const result = await limiter.fetch("https://question-limiter/consume-captcha", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "consumeCaptcha", nonce })
    });
    if (!result.ok) return json({ error: "captcha_nonce_replayed" }, 409);
    return json({ consumed: true });
  } catch (_) {
    return json({ error: "captcha_nonce_unavailable" }, 503);
  }
}



/**
 * Authenticated Apps Script -> Worker -> Durable Object counter bridge.
 * Browser requests cannot supply policy limits or reach the DO binding.
 * MAC format: timestamp + "\n" + policyId + "\n" + bucketKey + "\n" + requestId
 */
async function handleAtomicCounter(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!isConfiguredSecret(env.EDGE_HMAC_SECRET)) return json({ error: "counter_unavailable" }, 503);
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null && !isValidContentLength(declaredLength)) return json({ error: "payload_too_large" }, 413);
  let raw;
  try { raw = await readTextLimited(request.body, 4096); } catch (_) { return json({ error: "payload_too_large" }, 413); }
  let input;
  try { input = JSON.parse(raw); } catch (_) { return json({ error: "invalid_json" }, 400); }
  const timestamp = String(input?.timestamp || "");
  if (!isFreshTimestamp(timestamp) || !Array.isArray(input?.requests) || input.requests.length < 1 || input.requests.length > 5) {
    return json({ error: "invalid_counter_batch" }, 400);
  }
  const seen = new Set();
  const requests = input.requests.map(item => {
    const policyId = String(item?.policyId || ""), bucketKey = String(item?.bucketKey || ""), requestId = String(item?.requestId || "");
    if (!Object.prototype.hasOwnProperty.call(COUNTER_POLICIES, policyId) ||
        !/^[a-f0-9]{64}$/.test(bucketKey) || !/^[a-f0-9]{32}$/.test(requestId) || seen.has(policyId)) return null;
    seen.add(policyId);
    const policy = COUNTER_POLICIES[policyId];
    return { policyId, bucketKey, requestId, limit: policy.limit, windowSeconds: policy.windowSeconds };
  });
  if (requests.some(item => !item)) return json({ error: "invalid_counter_request" }, 400);
  requests.sort((a, b) => a.policyId.localeCompare(b.policyId));
  const canonical = timestamp + "\n" + requests.map(item =>
    [item.policyId, item.bucketKey, item.requestId].join("\n")
  ).join("\n");
  const expected = await hmacHex(env.EDGE_HMAC_SECRET, canonical);
  if (!safeEqual(expected, input.signature)) return json({ error: "unauthorized" }, 401);
  // Only authenticated, valid low-risk analytics batches may fail open.
  // Security-sensitive or mixed batches always fail closed.
  const mayFailOpen = requests.every(item => COUNTER_POLICIES[item.policyId].failClosed === false);
  const unavailable = () => mayFailOpen
    ? json({ allowed: true, remaining: null, degraded: true })
    : json({ error: "counter_unavailable" }, 503);
  if (!env.RATE_COUNTER) return unavailable();
  try {
    const counter = env.RATE_COUNTER.get(env.RATE_COUNTER.idFromName("global-security-counters"));
    const result = await counter.fetch("https://rate-counter/consume", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "consumeBatch", requests })
    });
    const payload = await result.json().catch(() => ({}));
    if (result.status === 429) return json({ allowed: false, remaining: 0 }, 429);
    // Preserve the Durable Object replay decision; do not disguise a client
    // replay as an infrastructure outage.
    if (result.status === 409 && payload.error === "request_replayed") return json({ error: "request_replayed" }, 409);
    if (!result.ok || payload.allowed !== true) return unavailable();
    return json({ allowed: true, remaining: payload.remaining });
  } catch (_) { return unavailable(); }
}

async function handleEgress(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!isConfiguredSecret(env.EDGE_HMAC_SECRET)) return json({ error: "not_configured" }, 503);
  // Bound the streamed body even when Content-Length is absent or untrusted.
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    if (!isValidContentLength(declaredLength)) {
      return json({ error: "payload_too_large" }, 413);
    }
  }
  let raw;
  try { raw = await readTextLimited(request.body, 8192); }
  catch (_) { return json({ error: "payload_too_large" }, 413); }
  let input;
  try { input = JSON.parse(raw); } catch (_) { return json({ error: "invalid_json" }, 400); }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return json({ error: "invalid_json" }, 400);
  }
  const timestamp = String(input.timestamp || "");
  const url = String(input.url || "");
  if (!isFreshTimestamp(timestamp)) return json({ error: "stale_request" }, 401);
  const expected = await hmacHex(env.EDGE_HMAC_SECRET, timestamp + "\n" + url);
  if (!safeEqual(expected, input.signature)) return json({ error: "unauthorized" }, 401);
  const checked = validateDestination(url);
  if (!checked.ok) return json({ error: "destination_not_allowed", reason: checked.reason }, 400);

  // Fail closed until an egress provider can resolve, validate, and pin the
  // destination IP for the actual connection. A hostname-only check followed
  // by global fetch does not prove DNS-rebinding resistance (for example, nip.io).
  // Keep this route unavailable rather than treating platform fetch behavior as
  // a complete SSRF boundary.
  return json({ success: false, code: 0, error: "egress_disabled_pending_dns_pinning" }, 503);


}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/question") {
      const origin = allowedOrigin(request, env);
      if (request.method === "OPTIONS") {
        if (!origin) return json({ error: "origin_not_allowed" }, 403);
        return new Response(null, {
          status: 204,
          headers: {
            "access-control-allow-origin": origin,
            "access-control-allow-methods": "POST, OPTIONS",
            "access-control-allow-headers": "content-type",
            "access-control-max-age": "600",
            "vary": "Origin"
          }
        });
      }
      if (!origin) return json({ error: "origin_not_allowed" }, 403);
      return handleQuestion(request, env, origin);
    }
    if (url.pathname === "/egress") return handleEgress(request, env);
    if (url.pathname === "/internal/rate-counter") return handleAtomicCounter(request, env);
    if (url.pathname === "/internal/test-reserve-question") return handleTestQuestionNonceReserve(request, env);
    if (url.pathname === "/internal/consume-question") return handleQuestionNonceConsume(request, env);
    if (url.pathname === "/internal/consume-captcha") return handleCaptchaNonceConsume(request, env);
    return json({ error: "not_found" }, 404);
  }
};
