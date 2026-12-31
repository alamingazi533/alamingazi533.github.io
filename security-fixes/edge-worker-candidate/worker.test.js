import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import crypto from "node:crypto";
import assert from "node:assert/strict";
import worker, { hmacHex, safeEqual, validateDestination, validateAppsScriptTarget, sha256Hex, readTextLimited, isValidContentLength, isFreshTimestamp, isConfiguredSecret, QuestionRateLimiter } from "./worker.js";

function makeQuestionLimiterBinding(status = 200) {
  return {
    idFromName(name) {
      assert.equal(name, "global-reader-question-quota");
      return name;
    },
    get() {
      return {
        async fetch() {
          return new Response(JSON.stringify({ allowed: status === 200 }), { status });
        }
      };
    }
  };
}

function makeMemoryDurableObjectState() {
  const requests = new Map();
  const captchaUsed = new Map();
  let queue = Promise.resolve();
  let alarmAt = null;
  let alarmWrites = 0;
  let blockCalls = 0;
  const sql = {
    exec(statement, ...args) {
      if (statement.startsWith("CREATE TABLE") || statement.startsWith("CREATE INDEX")) {
        return { toArray: () => [] };
      }
      if (statement.startsWith("DELETE FROM question_requests WHERE issued_at <=")) {
        for (const [nonce, value] of requests) if (value.issued_at <= args[0]) requests.delete(nonce);
        return { toArray: () => [] };
      }
      if (statement.startsWith("SELECT issued_at, consumed_at FROM question_requests")) {
        const value = requests.get(args[0]);
        return { toArray: () => value ? [{ issued_at: value.issued_at, consumed_at: value.consumed_at }] : [] };
      }
      if (statement.startsWith("UPDATE question_requests SET consumed_at")) {
        const value = requests.get(args[1]);
        if (value) value.consumed_at = args[0];
        return { toArray: () => [] };
      }
      if (statement.startsWith("INSERT INTO question_requests")) {
        if (requests.has(args[0])) throw new Error("duplicate_nonce");
        requests.set(args[0], { visitor: args[1], issued_at: args[2], consumed_at: null });
        return { toArray: () => [] };
      }
      if (statement.startsWith("SELECT COUNT(*) AS count FROM question_requests WHERE visitor")) {
        return { toArray: () => [{ count: [...requests.values()].filter(x => x.visitor === args[0] && x.issued_at > args[1]).length }] };
      }
      if (statement.startsWith("SELECT COUNT(*) AS count FROM question_requests")) {
        return { toArray: () => [{ count: requests.size }] };
      }
      if (statement.startsWith("DELETE FROM captcha_used WHERE used_at <=")) {
        for (const [nonce, value] of captchaUsed) if (value <= args[0]) captchaUsed.delete(nonce);
        return { toArray: () => [] };
      }
      if (statement.startsWith("SELECT used_at FROM captcha_used WHERE nonce")) {
        const value = captchaUsed.get(args[0]);
        return { toArray: () => value === undefined ? [] : [{ used_at: value }] };
      }
      if (statement.startsWith("INSERT INTO captcha_used")) {
        if (captchaUsed.has(args[0])) throw new Error("captcha_nonce_duplicate");
        captchaUsed.set(args[0], args[1]);
        return { toArray: () => [] };
      }
      if (statement.startsWith("SELECT COUNT(*) AS count FROM captcha_used")) {
        return { toArray: () => [{ count: captchaUsed.size }] };
      }
      throw new Error("unexpected_sql");
    }
  };
  return {
    requests,
    captchaUsed,
    get alarmWrites() { return alarmWrites; },
    get blockCalls() { return blockCalls; },
    blockConcurrencyWhile(callback) {
      blockCalls++;
      const next = queue.then(callback);
      queue = next.catch(() => {});
      return next;
    },
    storage: {
      sql,
      async getAlarm() { return alarmAt; },
      async setAlarm(value) { alarmAt = value; alarmWrites++; }
    }
  };
}

test("destination validation allows ordinary public HTTP(S) hostnames", () => {
  assert.equal(validateDestination("https://example.com/path").ok, true);
  assert.equal(validateDestination("http://example.org:80/").ok, true);
});

test("destination validation rejects non-web schemes, credentials and unusual ports", () => {
  for (const url of ["file:///etc/passwd", "ftp://example.com", "https://user:pass@example.com", "https://example.com:8443"]) {
    assert.equal(validateDestination(url).ok, false, url);
  }
});

test("destination validation rejects literal, abbreviated and local destinations", () => {
  for (const url of [
    "http://127.0.0.1", "http://10.0.0.1", "http://127.1",
    "http://2130706433", "http://0x7f000001", "http://localhost",
    "http://a.local", "http://a.localhost", "http://metadata.google.internal",
    "http://0.0.0.0", "http://169.254.169.254", "http://172.16.0.1",
    "http://192.168.1.1", "http://255.255.255.255",
    "http://[::]", "http://[::1]", "http://[fc00::1]",
    "http://[fe80::1]", "http://[::ffff:127.0.0.1]"
  ]) assert.equal(validateDestination(url).ok, false, url);
});

test("HMAC signature is stable and compared safely", async () => {
  const sig = await hmacHex("test-only-secret", "timestamp\nvisitor\nbodyhash");
  assert.equal(sig.length, 64);
  assert.equal(safeEqual(sig, sig), true);
  assert.equal(safeEqual(sig, "0".repeat(64)), false);
  assert.equal(safeEqual(sig, "short"), false);
});

test("body hashing changes when request content changes", async () => {
  assert.notEqual(await sha256Hex('{"action":"askQuestion"}'), await sha256Hex('{"action":"askQuestion","question":"different"}'));
});

test("bounded stream reader accepts small bodies and rejects oversized bodies", async () => {
  const small = new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode("small")); controller.close(); } });
  assert.equal(await readTextLimited(small, 10), "small");
  const large = new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode("0123456789")); controller.close(); } });
  await assert.rejects(() => readTextLimited(large, 5), /body_limit_exceeded/);
});

test("egress request body limit is enforced by the same bounded stream reader", async () => {
  const withinLimit = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("x".repeat(8192)));
      controller.close();
    }
  });
  assert.equal((await readTextLimited(withinLimit, 8192)).length, 8192);

  const overLimit = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("x".repeat(4096)));
      controller.enqueue(new TextEncoder().encode("y".repeat(4097)));
      controller.close();
    }
  });
  await assert.rejects(() => readTextLimited(overLimit, 8192), /body_limit_exceeded/);
});


test("egress content-length validation accepts decimal byte counts only", () => {
  assert.equal(isValidContentLength("0"), true);
  assert.equal(isValidContentLength("8192"), true);
  assert.equal(isValidContentLength("8193"), false);
  assert.equal(isValidContentLength("-1"), false);
  assert.equal(isValidContentLength("8x"), false);
});

test("egress timestamp validation accepts only fresh 13-digit millisecond timestamps", () => {
  const now = 1800000000000;
  assert.equal(isFreshTimestamp(String(now), now), true);
  assert.equal(isFreshTimestamp(String(now - 30000), now), true);
  assert.equal(isFreshTimestamp(String(now - 30001), now), false);
  assert.equal(isFreshTimestamp(String(now + 5000), now), true);
  assert.equal(isFreshTimestamp(String(now + 5001), now), false);
  assert.equal(isFreshTimestamp("not-a-timestamp", now), false);
  assert.equal(isFreshTimestamp("123", now), false);
});


test("Apps Script upstream must be the exact HTTPS deployment origin and path", () => {
  assert.equal(validateAppsScriptTarget("https://script.google.com/macros/s/AbCd_123/exec"), true);
  for (const url of [
    "http://script.google.com/macros/s/AbCd_123/exec",
    "https://user@script.google.com/macros/s/AbCd_123/exec",
    "https://script.google.com:8443/macros/s/AbCd_123/exec",
    "https://script.google.com.evil.example/macros/s/AbCd_123/exec",
    "https://script.google.com/macros/s/AbCd_123/exec?next=https://evil.example",
    "https://script.google.com/macros/s/AbCd_123/dev",
    "not a URL"
  ]) assert.equal(validateAppsScriptTarget(url), false, url);
});


test("egress handler authenticates timestamp and URL, then fails closed pending DNS pinning", async () => {
  const originalFetch = globalThis.fetch;
  let outboundCalls = 0;
  let outboundOptions;
  globalThis.fetch = async (_url, options) => {
    outboundCalls++;
    outboundOptions = options;
    return new Response(null, {
      status: 302,
      headers: { location: "https://redirect.example/private-target" }
    });
  };
  try {
    const secret = "test-only-secret-with-sufficient-length";
    const timestamp = String(Date.now());
    const url = "https://example.com/";
    const signature = await hmacHex(secret, timestamp + "\n" + url);
    const good = await worker.fetch(new Request("https://worker.test/egress", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ timestamp, url, signature })
    }), { EDGE_HMAC_SECRET: secret });
    assert.equal(good.status, 503);
    assert.deepEqual(await good.json(), {
      success: false,
      code: 0,
      error: "egress_disabled_pending_dns_pinning"
    });
    // The route authenticates first, then fails closed without any network call.
    assert.equal(outboundCalls, 0);
    assert.equal(outboundOptions, undefined);

    const bad = await worker.fetch(new Request("https://worker.test/egress", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ timestamp, url, signature: "0".repeat(64) })
    }), { EDGE_HMAC_SECRET: secret });
    assert.equal(bad.status, 401);
    assert.equal(outboundCalls, 0, "invalid signatures must never trigger outbound fetch");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("egress handler rejects private destinations before outbound fetch", async () => {
  const originalFetch = globalThis.fetch;
  let outboundCalls = 0;
  globalThis.fetch = async () => {
    outboundCalls++;
    return new Response(null, { status: 200 });
  };
  try {
    const secret = "test-only-secret-with-sufficient-length";
    const timestamp = String(Date.now());
    const url = "http://127.0.0.1/admin";
    const signature = await hmacHex(secret, timestamp + "\n" + url);
    const response = await worker.fetch(new Request("https://worker.test/egress", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ timestamp, url, signature })
    }), { EDGE_HMAC_SECRET: secret });
    assert.equal(response.status, 400);
    assert.equal(outboundCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("egress handler does not attempt DNS/network fetch until destination pinning exists", async () => {
  const originalFetch = globalThis.fetch;
  let outboundCalls = 0;
  globalThis.fetch = async () => {
    outboundCalls++;
    throw new TypeError("simulated runtime DNS/private-address block");
  };
  try {
    const secret = "test-only-secret-with-sufficient-length";
    const timestamp = String(Date.now());
    const url = "https://public-looking.example/";
    const signature = await hmacHex(secret, timestamp + "\n" + url);
    const response = await worker.fetch(new Request("https://worker.test/egress", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ timestamp, url, signature })
    }), { EDGE_HMAC_SECRET: secret });
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      success: false,
      code: 0,
      error: "egress_disabled_pending_dns_pinning"
    });
    assert.equal(outboundCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("egress rejects unusual IPv4 encodings and IPv6 literals before fetch", () => {
  for (const url of [
    "http://127.0.0.1", "http://127.1", "http://2130706433",
    "http://0x7f000001", "http://0177.0.0.1", "http://[::1]",
    "http://[::ffff:127.0.0.1]", "http://[fc00::1]", "http://[fe80::1]"
  ]) {
    assert.equal(validateDestination(url).ok, false, url);
  }
});

test("F-1183 DNS-rebinding-style public hostnames never trigger outbound fetch while pinning is unavailable", async () => {
  const originalFetch = globalThis.fetch;
  let outboundCalls = 0;
  globalThis.fetch = async () => { outboundCalls++; throw new Error("outbound fetch must remain disabled"); };
  try {
    const secret = "test-only-secret-with-sufficient-length";
    for (const url of ["http://127.0.0.1.nip.io/private", "https://127.0.0.1.sslip.io/metadata", "https://public-looking.example/rebind"]) {
      assert.equal(validateDestination(url).ok, true, url);
      const timestamp = String(Date.now());
      const signature = await hmacHex(secret, timestamp + "\n" + url);
      const response = await worker.fetch(new Request("https://worker.test/egress", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ timestamp, url, signature })
      }), { EDGE_HMAC_SECRET: secret });
      assert.equal(response.status, 503, url);
      assert.deepEqual(await response.json(), { success: false, code: 0, error: "egress_disabled_pending_dns_pinning" });
    }
    assert.equal(outboundCalls, 0, "DNS-rebinding candidates must never reach fetch");
  } finally { globalThis.fetch = originalFetch; }
});
test("question handler sends a signed POST envelope to the fixed Apps Script URL and follows its ContentService redirect", async () => {
  const originalFetch = globalThis.fetch;
  let requestedUrl = "";
  let requestOptions = null;
  globalThis.fetch = async (url, options) => {
    requestedUrl = String(url);
    requestOptions = options;
    return new Response(JSON.stringify({ success: true }), {
      status: 200, headers: { "content-type": "application/json" }
    });
  };
  try {
    const deployment = "https://script.google.com/macros/s/AbCd_123/exec";
    const response = await worker.fetch(new Request("https://worker.test/api/question", {
      method: "POST",
      headers: {
        "Origin": "https://alamingazi533.github.io",
        "CF-Connecting-IP": "203.0.113.10",
        "content-type": "application/json"
      },
      body: JSON.stringify({ action: "askQuestion", question: "test" })
    }), {
      EDGE_HMAC_SECRET: "test-only-secret-with-sufficient-length",
      APPS_SCRIPT_URL: deployment,
      ALLOWED_ORIGINS: "https://alamingazi533.github.io",
      QUESTION_LIMITER: makeQuestionLimiterBinding()
    });
    assert.equal(response.status, 200);
    assert.equal(requestedUrl, deployment);
    assert.equal(requestOptions.method, "POST");
    assert.equal(requestOptions.redirect, "follow");
    assert.equal(requestOptions.headers["content-type"], "text/plain;charset=utf-8");
    const envelope = JSON.parse(requestOptions.body);
    assert.equal(typeof envelope.__edge.timestamp, "string");
    assert.match(envelope.__edge.visitor, /^[a-f0-9]{64}$/);
    assert.match(envelope.__edge.nonce, /^[a-f0-9]{32}$/);
    assert.equal(envelope.__edge.body, JSON.stringify({ action: "askQuestion", question: "test" }));
    assert.match(envelope.__edge.signature, /^[a-f0-9]{64}$/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("reader-question quota identity is derived from the trusted edge IP, not a client-supplied visitor field", async () => {
  const originalFetch = globalThis.fetch;
  const secret = "test-only-secret-with-sufficient-length";
  const ip = "203.0.113.45";
  let quotaVisitor = "";
  globalThis.fetch = async () => new Response(JSON.stringify({ success: true }), { status: 200 });
  try {
    const response = await worker.fetch(new Request("https://worker.test/api/question", {
      method: "POST",
      headers: {
        "Origin": "https://alamingazi533.github.io",
        "CF-Connecting-IP": ip,
        "X-Forwarded-For": "198.51.100.77",
        "X-Real-IP": "192.0.2.99",
        "content-type": "application/json"
      },
      body: JSON.stringify({
        action: "askQuestion",
        question: "A sufficiently long reader question?",
        visitor: "f".repeat(64)
      })
    }), {
      EDGE_HMAC_SECRET: secret,
      APPS_SCRIPT_URL: "https://script.google.com/macros/s/AbCd_123/exec",
      ALLOWED_ORIGINS: "https://alamingazi533.github.io",
      QUESTION_LIMITER: {
        idFromName(name) { assert.equal(name, "global-reader-question-quota"); return name; },
        get() { return { async fetch(_url, init) {
          quotaVisitor = JSON.parse(init.body).visitor;
          return new Response(JSON.stringify({ allowed: true }), { status: 200 });
        } }; }
      }
    });
    assert.equal(response.status, 200);
    assert.equal(quotaVisitor, await hmacHex(secret, "visitor:" + ip));
    assert.notEqual(quotaVisitor, "f".repeat(64));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("reader-question route fails closed when the trusted edge IP header is absent", async () => {
  let quotaCalls = 0;
  const response = await worker.fetch(new Request("https://worker.test/api/question", {
    method: "POST",
    headers: {
      "Origin": "https://alamingazi533.github.io",
      "content-type": "application/json"
    },
    body: JSON.stringify({ action: "askQuestion", question: "A sufficiently long reader question?" })
  }), {
    EDGE_HMAC_SECRET: "test-only-secret-with-sufficient-length",
    APPS_SCRIPT_URL: "https://script.google.com/macros/s/AbCd_123/exec",
    ALLOWED_ORIGINS: "https://alamingazi533.github.io",
    QUESTION_LIMITER: {
      idFromName(name) { return name; },
      get() { return { async fetch() { quotaCalls++; return new Response("{}", { status: 200 }); } }; }
    }
  });
  assert.equal(response.status, 503);
  assert.equal(quotaCalls, 0);
});

test("question route rejects unapproved origins before contacting Apps Script", async () => {
  const originalFetch = globalThis.fetch;
  let outboundCalls = 0;
  globalThis.fetch = async () => {
    outboundCalls++;
    return new Response(JSON.stringify({ success: true }), { status: 200 });
  };
  try {
    const response = await worker.fetch(new Request("https://worker.test/api/question", {
      method: "POST",
      headers: {
        "Origin": "https://attacker.example",
        "CF-Connecting-IP": "203.0.113.10",
        "content-type": "application/json"
      },
      body: JSON.stringify({ action: "askQuestion", question: "test" })
    }), {
      EDGE_HMAC_SECRET: "test-only-secret-with-sufficient-length",
      APPS_SCRIPT_URL: "https://script.google.com/macros/s/AbCd_123/exec",
      ALLOWED_ORIGINS: "https://alamingazi533.github.io"
    });
    assert.equal(response.status, 403);
    assert.equal(outboundCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("question route rejects a malformed upstream target before contacting it", async () => {
  const originalFetch = globalThis.fetch;
  let outboundCalls = 0;
  globalThis.fetch = async () => {
    outboundCalls++;
    return new Response("unexpected", { status: 200 });
  };
  try {
    const response = await worker.fetch(new Request("https://worker.test/api/question", {
      method: "POST",
      headers: {
        "Origin": "https://alamingazi533.github.io",
        "CF-Connecting-IP": "203.0.113.10",
        "content-type": "application/json"
      },
      body: JSON.stringify({ action: "askQuestion", question: "test" })
    }), {
      EDGE_HMAC_SECRET: "test-only-secret-with-sufficient-length",
      APPS_SCRIPT_URL: "https://script.google.com.evil.example/macros/s/AbCd_123/exec",
      ALLOWED_ORIGINS: "https://alamingazi533.github.io"
    });
    assert.equal(response.status, 503);
    assert.equal(outboundCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("question route rejects oversized streamed payloads before upstream fetch", async () => {
  const originalFetch = globalThis.fetch;
  let outboundCalls = 0;
  globalThis.fetch = async () => {
    outboundCalls++;
    return new Response("unexpected", { status: 200 });
  };
  try {
    const response = await worker.fetch(new Request("https://worker.test/api/question", {
      method: "POST",
      headers: {
        "Origin": "https://alamingazi533.github.io",
        "CF-Connecting-IP": "203.0.113.10",
        "content-type": "application/json"
      },
      body: "x".repeat(8193)
    }), {
      EDGE_HMAC_SECRET: "test-only-secret-with-sufficient-length",
      APPS_SCRIPT_URL: "https://script.google.com/macros/s/AbCd_123/exec",
      ALLOWED_ORIGINS: "https://alamingazi533.github.io"
    });
    assert.equal(response.status, 413);
    assert.equal(outboundCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("edge HMAC secret must contain at least 32 UTF-8 bytes", () => {
  assert.equal(isConfiguredSecret("x".repeat(31)), false);
  assert.equal(isConfiguredSecret("x".repeat(32)), true);
  assert.equal(isConfiguredSecret(""), false);
  assert.equal(isConfiguredSecret(null), false);
});

test("egress route fails closed when the configured HMAC secret is weak", async () => {
  const response = await worker.fetch(new Request("https://worker.test/egress", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ timestamp: String(Date.now()), url: "https://example.com/", signature: "0".repeat(64) })
  }), { EDGE_HMAC_SECRET: "too-short" });
  assert.equal(response.status, 503);
});


test("durable question quota allows 15 requests and blocks concurrent excess", async () => {
  const state = makeMemoryDurableObjectState();
  const limiter = new QuestionRateLimiter(state);
  const visitor = "a".repeat(64);
  const responses = await Promise.all(Array.from({ length: 20 }, (_, index) =>
    limiter.fetch(new Request("https://quota.test/check", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "reserve", visitor, nonce: (index + 1).toString(16).padStart(32, "0") })
    }))
  ));
  assert.equal(responses.filter(r => r.status === 200).length, 15);
  assert.equal(responses.filter(r => r.status === 429).length, 5);
  assert.equal(state.requests.size, 15);
  assert.equal(state.alarmWrites, 15, "each accepted reservation refreshes the cleanup alarm");
});



test("durable question quota isolates visitors and expires old reservations", async () => {
  const state = makeMemoryDurableObjectState();
  const limiter = new QuestionRateLimiter(state);
  const visitorA = "1".repeat(64);
  const visitorB = "2".repeat(64);
  const reserve = (visitor, nonce) => limiter.fetch(new Request("https://quota.test/check", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "reserve", visitor, nonce })
  }));

  for (let i = 0; i < 15; i++) {
    const response = await reserve(visitorA, (i + 1).toString(16).padStart(32, "0"));
    assert.equal(response.status, 200);
  }
  assert.equal((await reserve(visitorA, "f".repeat(32))).status, 429);
  assert.equal((await reserve(visitorB, "e".repeat(32))).status, 200);

  const oldCutoff = Date.now() - 3600001;
  for (const value of state.requests.values()) value.issued_at = oldCutoff;
  assert.equal((await reserve(visitorA, "d".repeat(32))).status, 200);
});

test("durable question nonce can be consumed only once", async () => {
  const state = makeMemoryDurableObjectState();
  const limiter = new QuestionRateLimiter(state);
  const visitor = "b".repeat(64);
  const nonce = "c".repeat(32);
  const reserved = await limiter.fetch(new Request("https://quota.test/reserve", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "reserve", visitor, nonce })
  }));
  assert.equal(reserved.status, 200);
  const consumeRequest = () => limiter.fetch(new Request("https://quota.test/consume", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "consume", nonce })
  }));
  assert.equal((await consumeRequest()).status, 200);
  assert.equal((await consumeRequest()).status, 401);
});

test("durable question quota rejects malformed visitor keys", async () => {
  const limiter = new QuestionRateLimiter(makeMemoryDurableObjectState());
  const response = await limiter.fetch(new Request("https://quota.test/check", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ visitor: "not-a-hash" })
  }));
  assert.equal(response.status, 400);
});

test("question route fails closed when durable quota binding is missing", async () => {
  const originalFetch = globalThis.fetch;
  let outboundCalls = 0;
  globalThis.fetch = async () => {
    outboundCalls++;
    return new Response(JSON.stringify({ success: true }), { status: 200 });
  };
  try {
    const response = await worker.fetch(new Request("https://worker.test/api/question", {
      method: "POST",
      headers: {
        "Origin": "https://alamingazi533.github.io",
        "CF-Connecting-IP": "203.0.113.10",
        "content-type": "application/json"
      },
      body: JSON.stringify({ action: "askQuestion", question: "test" })
    }), {
      EDGE_HMAC_SECRET: "test-only-secret-with-sufficient-length",
      APPS_SCRIPT_URL: "https://script.google.com/macros/s/AbCd_123/exec",
      ALLOWED_ORIGINS: "https://alamingazi533.github.io"
    });
    assert.equal(response.status, 503);
    assert.equal(outboundCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("internal question nonce endpoint authenticates and consumes a nonce", async () => {
  const originalFetch = globalThis.fetch;
  let consumed = 0;
  const binding = {
    idFromName(name) { assert.equal(name, "global-reader-question-quota"); return name; },
    get() {
      return { async fetch(_input, init = {}) {
        const body = JSON.parse(init.body);
        assert.equal(body.action, "consume");
        assert.equal(body.nonce, "d".repeat(32));
        consumed++;
        return new Response(JSON.stringify({ consumed: true }), { status: 200 });
      }};
    }
  };
  try {
    const secret = "test-only-secret-with-sufficient-length";
    const timestamp = String(Date.now());
    const nonce = "d".repeat(32);
    const signature = await hmacHex(secret, timestamp + "\n" + nonce);
    const response = await worker.fetch(new Request("https://worker.test/internal/consume-question", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ timestamp, nonce, signature })
    }), { EDGE_HMAC_SECRET: secret, QUESTION_LIMITER: binding });
    assert.equal(response.status, 200);
    assert.equal(consumed, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("internal question nonce endpoint rejects invalid signatures before Durable Object access", async () => {
  let calls = 0;
  const binding = {
    idFromName() { return "global"; },
    get() { return { async fetch() { calls++; return new Response("{}", { status: 200 }); } }; }
  };
  const response = await worker.fetch(new Request("https://worker.test/internal/consume-question", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ timestamp: String(Date.now()), nonce: "e".repeat(32), signature: "0".repeat(64) })
  }), { EDGE_HMAC_SECRET: "test-only-secret-with-sufficient-length", QUESTION_LIMITER: binding });
  assert.equal(response.status, 401);
  assert.equal(calls, 0);
});




test("Durable Object alarm removes expired question and CAPTCHA rows", async () => {
  const state = makeMemoryDurableObjectState();
  const limiter = new QuestionRateLimiter(state);
  const old = Date.now() - 7 * 60 * 60 * 1000;
  state.requests.set("a".repeat(32), { visitor: "b".repeat(64), issued_at: old, consumed_at: null });
  state.captchaUsed.set("c".repeat(16), old);

  await limiter.alarm();

  assert.equal(state.requests.size, 0);
  assert.equal(state.captchaUsed.size, 0);
  assert.equal(state.alarmWrites, 0);
});

test("Durable Object alarm schedules another cleanup while live rows remain", async () => {
  const state = makeMemoryDurableObjectState();
  const limiter = new QuestionRateLimiter(state);
  state.requests.set("d".repeat(32), {
    visitor: "e".repeat(64),
    issued_at: Date.now(),
    consumed_at: null
  });

  await limiter.alarm();

  assert.equal(state.requests.size, 1);
  assert.equal(state.alarmWrites, 1);
});

test("durable CAPTCHA nonce is accepted once and replay is rejected", async () => {
  const state = makeMemoryDurableObjectState();
  const limiter = new QuestionRateLimiter(state);
  const nonce = "f".repeat(16);
  const consume = () => limiter.fetch(new Request("https://quota.test/captcha", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "consumeCaptcha", nonce })
  }));
  assert.equal((await consume()).status, 200);
  assert.equal((await consume()).status, 409);
  assert.equal(state.captchaUsed.size, 1);
});

test("internal CAPTCHA nonce endpoint verifies signature before durable consume", async () => {
  const secret = "test-only-secret-with-sufficient-length";
  const timestamp = String(Date.now());
  const nonce = "1".repeat(16);
  let calls = 0;
  const binding = {
    idFromName(name) { assert.equal(name, "global-reader-question-quota"); return name; },
    get() {
      return { async fetch(_input, init = {}) {
        const body = JSON.parse(init.body);
        assert.equal(body.action, "consumeCaptcha");
        assert.equal(body.nonce, nonce);
        calls++;
        return new Response(JSON.stringify({ consumed: true }), { status: 200 });
      }};
    }
  };
  const signature = await hmacHex(secret, timestamp + "\n" + nonce);
  const response = await worker.fetch(new Request("https://worker.test/internal/consume-captcha", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ timestamp, nonce, signature })
  }), { EDGE_HMAC_SECRET: secret, QUESTION_LIMITER: binding });
  assert.equal(response.status, 200);
  assert.equal(calls, 1);
});

test("internal CAPTCHA nonce endpoint rejects invalid signature without durable access", async () => {
  let calls = 0;
  const binding = {
    idFromName() { return "global"; },
    get() { return { async fetch() { calls++; return new Response("{}", { status: 200 }); } }; }
  };
  const response = await worker.fetch(new Request("https://worker.test/internal/consume-captcha", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ timestamp: String(Date.now()), nonce: "2".repeat(16), signature: "0".repeat(64) })
  }), { EDGE_HMAC_SECRET: "test-only-secret-with-sufficient-length", QUESTION_LIMITER: binding });
  assert.equal(response.status, 401);
  assert.equal(calls, 0);
});


// F-1209 isolated atomic Durable Object counter tests.
import { AtomicRateCounter } from "./durable-counter.js";

function makeAtomicCounterState() {
  const events = [];
  let queue = Promise.resolve();
  let alarm = null;
  let alarmWrites = 0;
  const sql = {
    exec(statement, ...args) {
      if (statement.startsWith("CREATE TABLE") || statement.startsWith("CREATE INDEX")) return { toArray: () => [] };
      if (statement.startsWith("DELETE FROM rate_counter_events")) {
        for (let i = events.length - 1; i >= 0; i--) {
          const matches = statement.includes("policy_id = ?") ? events[i].policy_id === args[0] && events[i].created_at <= args[1] : events[i].created_at <= args[0];
          if (matches) events.splice(i, 1);
        }
        return { toArray: () => [] };
      }
      if (statement.startsWith("SELECT request_id FROM rate_counter_events")) {
        return { toArray: () => events.filter(x => x.policy_id === args[0] && x.request_id === args[1]).map(x => ({ request_id: x.request_id })) };
      }
      if (statement.startsWith("SELECT COUNT(*) AS count FROM rate_counter_events WHERE")) {
        return { toArray: () => [{ count: events.filter(x => x.policy_id === args[0] && x.bucket_key === args[1] && x.created_at > args[2]).length }] };
      }
      if (statement.startsWith("SELECT COUNT(*) AS count FROM rate_counter_events")) return { toArray: () => [{ count: events.length }] };
      if (statement.startsWith("INSERT INTO rate_counter_events")) {
        if (events.some(x => x.policy_id === args[0] && x.request_id === args[2])) throw new Error("duplicate_request");
        events.push({ policy_id: args[0], bucket_key: args[1], request_id: args[2], created_at: args[3] });
        return { toArray: () => [] };
      }
      throw new Error("unexpected_sql: " + statement);
    }
  };
  return {
    events,
    blockConcurrencyWhile(fn) { const next = queue.then(fn); queue = next.catch(() => {}); return next; },
    storage: {
      sql,
      transactionSync(fn) {
        const snapshot = events.map(x => ({ ...x }));
        try { return fn(); }
        catch (error) { events.splice(0, events.length, ...snapshot); throw error; }
      },
      async getAlarm() { return alarm; },
      async setAlarm(value) { alarm = value; alarmWrites++; }
    },
    get alarmWrites() { return alarmWrites; }
  };
}

const atomicCounterPayload = (requestId, overrides = {}) => ({
  action: "consume", policyId: "registration_global", bucketKey: "a".repeat(64),
  requestId, limit: 3, windowSeconds: 3600, ...overrides
});
const atomicCounterCall = (counter, payload) => counter.fetch(new Request("https://counter.internal/consume", {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload)
}));

test("F-1209 atomic counter enforces limits under concurrent requests", async () => {
  const state = makeAtomicCounterState();
  const counter = new AtomicRateCounter(state);
  const results = await Promise.all(Array.from({ length: 12 }, (_, i) =>
    atomicCounterCall(counter, atomicCounterPayload((i + 1).toString(16).padStart(32, "0")))
  ));
  assert.equal(results.filter(x => x.status === 200).length, 3);
  assert.equal(results.filter(x => x.status === 429).length, 9);
  assert.equal(state.events.length, 3);
  assert.equal(state.alarmWrites, 1);
});

test("F-1209 atomic counter isolates policies and pseudonymous buckets", async () => {
  const counter = new AtomicRateCounter(makeAtomicCounterState());
  for (let i = 1; i <= 3; i++) assert.equal((await atomicCounterCall(counter, atomicCounterPayload(i.toString(16).padStart(32, "0")))).status, 200);
  assert.equal((await atomicCounterCall(counter, atomicCounterPayload("f".repeat(32)))).status, 429);
  assert.equal((await atomicCounterCall(counter, atomicCounterPayload("e".repeat(32), { bucketKey: "b".repeat(64) }))).status, 200);
  assert.equal((await atomicCounterCall(counter, atomicCounterPayload("d".repeat(32), { policyId: "receipt_global" }))).status, 200);
});

test("F-1209 atomic counter rejects replay, raw identifiers and untrusted limits", async () => {
  const counter = new AtomicRateCounter(makeAtomicCounterState());
  const requestId = "c".repeat(32);
  assert.equal((await atomicCounterCall(counter, atomicCounterPayload(requestId))).status, 200);
  assert.equal((await atomicCounterCall(counter, atomicCounterPayload(requestId))).status, 409);
  assert.equal((await atomicCounterCall(counter, atomicCounterPayload("d".repeat(32), { limit: 0 }))).status, 400);
  assert.equal((await atomicCounterCall(counter, atomicCounterPayload("e".repeat(32), { bucketKey: "raw-email@example.com" }))).status, 400);
  assert.equal((await atomicCounterCall(counter, atomicCounterPayload("f".repeat(32), { policyId: "../admin" }))).status, 400);
});

test("F-1209 atomic counter fails closed on storage errors", async () => {
  const state = makeAtomicCounterState();
  state.storage.sql.exec = () => { throw new Error("storage unavailable"); };
  const counter = new AtomicRateCounter(state);
  assert.equal((await atomicCounterCall(counter, atomicCounterPayload("1".repeat(32)))).status, 503);
});


test("F-1209 authenticated counter bridge resolves fixed policies for one atomic batch", async () => {
  const secret = "candidate-only-secret-with-sufficient-length";
  const timestamp = String(Date.now());
  const requests = [
    { policyId: "receipt_application", bucketKey: "a".repeat(64), requestId: "b".repeat(32) },
    { policyId: "receipt_global", bucketKey: "c".repeat(64), requestId: "d".repeat(32) }
  ].sort((a, b) => a.policyId.localeCompare(b.policyId));
  const canonical = timestamp + "\n" + requests.map(x => [x.policyId, x.bucketKey, x.requestId].join("\n")).join("\n");
  const signature = await hmacHex(secret, canonical);
  let calls = 0;
  const binding = {
    idFromName(name) { assert.equal(name, "global-security-counters"); return name; },
    get() { return { async fetch(url, init) {
      assert.equal(url, "https://rate-counter/consume");
      const payload = JSON.parse(init.body);
      assert.equal(payload.action, "consumeBatch");
      assert.deepEqual(payload.requests.map(x => [x.policyId, x.limit, x.windowSeconds]), [
        ["receipt_application", 5, 3600], ["receipt_global", 60, 3600]
      ]);
      calls++;
      return new Response(JSON.stringify({ allowed: true, remaining: 4 }), { status: 200 });
    }}; }
  };
  const response = await worker.fetch(new Request("https://worker.test/internal/rate-counter", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ timestamp, requests, signature })
  }), { EDGE_HMAC_SECRET: secret, RATE_COUNTER: binding });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { allowed: true, remaining: 4 });
  assert.equal(calls, 1);
});

test("F-1209 authenticated low-risk analytics counters fail open only when storage is unavailable", async () => {
  const secret = "candidate-only-secret-with-sufficient-length";
  const timestamp = String(Date.now());
  const makeSignedRequest = async policyId => {
    const requests = [{ policyId, bucketKey: "a".repeat(64), requestId: "b".repeat(32) }];
    const canonical = timestamp + "\n" + requests.map(item =>
      [item.policyId, item.bucketKey, item.requestId].join("\n")
    ).join("\n");
    const signature = await hmacHex(secret, canonical);
    return new Request("https://worker.test/internal/rate-counter", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ timestamp, requests, signature })
    });
  };
  const analytics = await worker.fetch(await makeSignedRequest("visit"), { EDGE_HMAC_SECRET: secret });
  assert.equal(analytics.status, 200);
  assert.deepEqual(await analytics.json(), { allowed: true, remaining: null, degraded: true });

  const security = await worker.fetch(await makeSignedRequest("registration_global"), { EDGE_HMAC_SECRET: secret });
  assert.equal(security.status, 503);
  assert.deepEqual(await security.json(), { error: "counter_unavailable" });

  const reviewMail = await worker.fetch(await makeSignedRequest("review_mail"), { EDGE_HMAC_SECRET: secret });
  assert.equal(reviewMail.status, 503);
  const review = await worker.fetch(await makeSignedRequest("review"), { EDGE_HMAC_SECRET: secret });
  assert.equal(review.status, 200);
  assert.deepEqual(await review.json(), { allowed: true, remaining: null, degraded: true });
});

test("F-1209 authenticated counter bridge applies fail-open only to all-analytics batches when the bound DO returns 503", async () => {
  const secret = "candidate-only-secret-with-sufficient-length";
  const timestamp = String(Date.now());
  const makeRequest = async policyIds => {
    const requests = policyIds.map((policyId, index) => ({
      policyId, bucketKey: String(index + 1).repeat(64),
      requestId: (index + 1).toString(16).padStart(32, "0")
    })).sort((a, b) => a.policyId.localeCompare(b.policyId));
    const canonical = timestamp + "\n" + requests.map(item =>
      [item.policyId, item.bucketKey, item.requestId].join("\n")
    ).join("\n");
    const signature = await hmacHex(secret, canonical);
    return new Request("https://worker.test/internal/rate-counter", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ timestamp, requests, signature })
    });
  };
  const failingBinding = {
    idFromName(name) { assert.equal(name, "global-security-counters"); return name; },
    get() { return { async fetch() {
      return new Response(JSON.stringify({ error: "counter_unavailable" }), { status: 503 });
    }}; }
  };

  const analytics = await worker.fetch(await makeRequest(["visit"]), {
    EDGE_HMAC_SECRET: secret, RATE_COUNTER: failingBinding
  });
  assert.equal(analytics.status, 200);
  assert.deepEqual(await analytics.json(), { allowed: true, remaining: null, degraded: true });

  const security = await worker.fetch(await makeRequest(["registration_global"]), {
    EDGE_HMAC_SECRET: secret, RATE_COUNTER: failingBinding
  });
  assert.equal(security.status, 503);
  assert.deepEqual(await security.json(), { error: "counter_unavailable" });

  const mixed = await worker.fetch(await makeRequest(["visit", "registration_global"]), {
    EDGE_HMAC_SECRET: secret, RATE_COUNTER: failingBinding
  });
  assert.equal(mixed.status, 503);
  assert.deepEqual(await mixed.json(), { error: "counter_unavailable" });
});

test("F-1209 counter bridge rejects invalid MAC, unknown policy and raw identifiers before DO access", async () => {
  let calls = 0;
  const binding = {
    idFromName() { return "global"; },
    get() { return { async fetch() { calls++; return new Response("{}", { status: 200 }); } }; }
  };
  const secret = "candidate-only-secret-with-sufficient-length";
  const timestamp = String(Date.now());
  const requests = [{ policyId: "registration_global", bucketKey: "a".repeat(64), requestId: "b".repeat(32) }];
  const base = { timestamp, requests };
  const badMac = await worker.fetch(new Request("https://worker.test/internal/rate-counter", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...base, signature: "0".repeat(64) })
  }), { EDGE_HMAC_SECRET: secret, RATE_COUNTER: binding });
  assert.equal(badMac.status, 401);

  const unknown = await worker.fetch(new Request("https://worker.test/internal/rate-counter", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ timestamp, requests: [{ ...requests[0], policyId: "admin_override" }], signature: "0".repeat(64) })
  }), { EDGE_HMAC_SECRET: secret, RATE_COUNTER: binding });
  assert.equal(unknown.status, 400);

  const rawKey = await worker.fetch(new Request("https://worker.test/internal/rate-counter", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ timestamp, requests: [{ ...requests[0], bucketKey: "user@example.com" }], signature: "0".repeat(64) })
  }), { EDGE_HMAC_SECRET: secret, RATE_COUNTER: binding });
  assert.equal(rawKey.status, 400);
  assert.equal(calls, 0);
});


test("F-1195 Apps Script question handler does not reintroduce a global 15/hour cap", () => {
  const source = readFileSync(new URL("../Candidate-V6-CAPTCHA-rate-limit.gs", import.meta.url), "utf8");
  const start = source.indexOf('if (data.action === "askQuestion")');
  assert.notEqual(start, -1);
  const end = source.indexOf('if (data.action === "addComment")', start);
  assert.notEqual(end, -1);
  const handler = source.slice(start, end);
  assert.match(handler, /Worker Durable Object/);
  assert.doesNotMatch(handler, /globalRateLimited_\(["']askq["']/);
});

test("Apps Script verifier accepts only a fresh Worker-signed reader-question envelope", () => {
  const source = readFileSync(new URL("../Candidate-V6-CAPTCHA-rate-limit.gs", import.meta.url), "utf8");
  assert.ok(source.includes('getProperty("EDGE_QUESTION_URL")'));
  assert.ok(source.includes("fetch(EQ,{method:'POST'"));
  assert.equal(source.includes("fetch(SU,{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain'},body:JSON.stringify({action:'askQuestion'"), false);
  const start = source.indexOf("function verifyEdgeQuestionEnvelope_(envelope) {");
  const end = source.indexOf("\nfunction doPost_internal(e)", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const verifierSource = source.slice(start, end);
  const secret = "unit-test-edge-secret-with-at-least-32-bytes";
  const gasBytes = buffer => [...buffer].map(value => value > 127 ? value - 256 : value);
  const context = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: name => name === "EDGE_HMAC_SECRET" ? secret : null }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: "sha256" }, Charset: { UTF_8: "utf8" },
      computeDigest: (_algorithm, value) => gasBytes(crypto.createHash("sha256").update(value, "utf8").digest()),
      computeHmacSha256Signature: (value, key) => gasBytes(crypto.createHmac("sha256", key).update(value, "utf8").digest())
    },
    Date, JSON, String, Number, Array, isFinite
  };
  vm.runInNewContext(verifierSource + "\nthis.verifyEdgeQuestionEnvelope_ = verifyEdgeQuestionEnvelope_;", context);
  const verify = context.verifyEdgeQuestionEnvelope_;
  const timestamp = String(Date.now()), visitor = "a".repeat(64), nonce = "b".repeat(32);
  const body = JSON.stringify({ action: "askQuestion", question: "A sufficiently long reader question?" });
  const bodyHash = crypto.createHash("sha256").update(body, "utf8").digest("hex");
  const canonical = [timestamp, visitor, nonce, bodyHash].join("\n");
  const signature = crypto.createHmac("sha256", secret).update(canonical, "utf8").digest("hex");
  const envelope = { __edge: { timestamp, visitor, nonce, body, signature } };
  assert.equal(verify(envelope).action, "askQuestion");
  assert.equal(verify({ action: "askQuestion", question: "direct call" }), null);
  assert.equal(verify({ __edge: { ...envelope.__edge, body: body + " " } }), null);
  assert.equal(verify({ __edge: { ...envelope.__edge, signature: "0".repeat(64) } }), null);
  assert.equal(verify({ __edge: { ...envelope.__edge, visitor: "bad" } }), null);
  const otherBody = JSON.stringify({ action: "likePost" });
  const otherHash = crypto.createHash("sha256").update(otherBody, "utf8").digest("hex");
  const otherMac = crypto.createHmac("sha256", secret).update([timestamp, visitor, nonce, otherHash].join("\n"), "utf8").digest("hex");
  assert.equal(verify({ __edge: { timestamp, visitor, nonce, body: otherBody, signature: otherMac } }), null);
  const stale = String(Date.now() - 31000);
  const staleMac = crypto.createHmac("sha256", secret).update([stale, visitor, nonce, bodyHash].join("\n"), "utf8").digest("hex");
  assert.equal(verify({ __edge: { timestamp: stale, visitor, nonce, body, signature: staleMac } }), null);

  const dispatchStart = source.indexOf("function doPost_internal(e) {");
  const dispatchEnd = source.indexOf("\nfunction doGet_internal(e)", dispatchStart);
  assert.notEqual(dispatchStart, -1);
  assert.notEqual(dispatchEnd, -1);
  const dispatchContext = {
    JSON,
    jsonOut: value => value,
    verifyEdgeQuestionEnvelope_: verify,
    consumeQuestionNonceDurably_: () => true
  };
  vm.runInNewContext(source.slice(dispatchStart, dispatchEnd) +
    "\nthis.doPost_internal = doPost_internal;", dispatchContext);
  const directResult = dispatchContext.doPost_internal({
    postData: { contents: JSON.stringify({ action: "askQuestion", question: "unsigned direct call" }) }
  });
  assert.equal(directResult.error, "edge_auth_required");

  // A caller cannot bypass the envelope verifier by supplying a visitor marker.
  const forgedVisitorResult = dispatchContext.doPost_internal({
    postData: { contents: JSON.stringify({
      action: "askQuestion",
      question: "forged visitor",
      __trustedVisitor: "a".repeat(64)
    }) }
  });
  assert.equal(forgedVisitorResult.error, "edge_auth_required");

  // A caller-supplied envelope with no valid HMAC is rejected before nonce consumption.
  let nonceConsumeCalls = 0;
  dispatchContext.consumeQuestionNonceDurably_ = () => { nonceConsumeCalls++; return true; };
  const forgedEnvelopeResult = dispatchContext.doPost_internal({
    postData: { contents: JSON.stringify({
      __edge: {
        timestamp: String(Date.now()),
        visitor: "a".repeat(64),
        nonce: "b".repeat(32),
        body: JSON.stringify({ action: "askQuestion", question: "forged envelope" }),
        signature: "0".repeat(64)
      }
    }) }
  });
  assert.equal(forgedEnvelopeResult.error, "edge_auth_required");
  assert.equal(nonceConsumeCalls, 0);
});


test("Apps Script consumes question nonce only through the exact signed Worker endpoint", () => {
  const source = readFileSync(new URL("../Candidate-V6-CAPTCHA-rate-limit.gs", import.meta.url), "utf8");
  const start = source.indexOf("function consumeQuestionNonceDurably_(timestamp, nonce) {");
  const end = source.indexOf("\nfunction verifyEdgeQuestionEnvelope_(envelope)", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const helperSource = source.slice(start, end);
  const secret = "unit-test-edge-secret-with-at-least-32-bytes";
  const timestamp = String(Date.now()), nonce = "c".repeat(32);
  let calls = 0, optionsSeen;
  const gasBytes = buffer => [...buffer].map(value => value > 127 ? value - 256 : value);
  const context = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: name =>
      name === "EDGE_QUESTION_CONSUME_URL" ? "https://edge.example.com/internal/consume-question" :
      name === "EDGE_QUESTION_URL" ? "https://edge.example.com/api/question" :
      name === "EDGE_HMAC_SECRET" ? secret : null
    }) },
    Utilities: {
      Charset: { UTF_8: "utf8" },
      computeHmacSha256Signature: (value, key) =>
        gasBytes(crypto.createHmac("sha256", key).update(value, "utf8").digest())
    },
    UrlFetchApp: { fetch(url, options) {
      calls++;
      optionsSeen = options;
      assert.equal(url, "https://edge.example.com/internal/consume-question");
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ consumed: true }) };
    } },
    JSON, String, Date
  };
  vm.runInNewContext(helperSource + "\nthis.consumeQuestionNonceDurably_ = consumeQuestionNonceDurably_;", context);
  assert.equal(context.consumeQuestionNonceDurably_(timestamp, nonce), true);
  assert.equal(calls, 1);
  assert.equal(optionsSeen.followRedirects, false);
  const payload = JSON.parse(optionsSeen.payload);
  assert.equal(payload.timestamp, timestamp);
  assert.equal(payload.nonce, nonce);
  assert.equal(payload.signature,
    crypto.createHmac("sha256", secret).update(timestamp + "\n" + nonce, "utf8").digest("hex"));

  const unsafeContext = { ...context,
    PropertiesService: { getScriptProperties: () => ({ getProperty: name =>
      name === "EDGE_QUESTION_CONSUME_URL" ? "https://edge.example.com.evil/internal/consume-question" :
      name === "EDGE_QUESTION_URL" ? "https://edge.example.com/api/question" :
      name === "EDGE_HMAC_SECRET" ? secret : null
    }) }
  };
  vm.runInNewContext(helperSource + "\nthis.consumeQuestionNonceDurably_ = consumeQuestionNonceDurably_;", unsafeContext);
  assert.equal(unsafeContext.consumeQuestionNonceDurably_(timestamp, nonce), false);
  assert.equal(calls, 1);
});


test("F-1209 atomic counter expires events at the exact rolling-window boundary", async () => {
  const originalNow = Date.now;
  let now = 1_900_000_000_000;
  Date.now = () => now;
  try {
    const state = makeAtomicCounterState();
    const counter = new AtomicRateCounter(state);
    const first = await atomicCounterCall(counter, atomicCounterPayload("1".repeat(32), { limit: 1, windowSeconds: 1 }));
    assert.equal(first.status, 200);
    assert.equal(state.events.length, 1);
    now += 999;
    const beforeBoundary = await atomicCounterCall(counter, atomicCounterPayload("2".repeat(32), { limit: 1, windowSeconds: 1 }));
    assert.equal(beforeBoundary.status, 429);
    now += 1;
    const atBoundary = await atomicCounterCall(counter, atomicCounterPayload("3".repeat(32), { limit: 1, windowSeconds: 1 }));
    assert.equal(atBoundary.status, 200);
    assert.equal(state.events.length, 1);
  } finally {
    Date.now = originalNow;
  }
});


test("F-1209 short-window cleanup does not erase another policy's longer-window quota", async () => {
  const originalNow = Date.now;
  let now = 1_900_000_000_000;
  Date.now = () => now;
  try {
    const state = makeAtomicCounterState();
    const counter = new AtomicRateCounter(state);
    const registration = atomicCounterPayload("1".repeat(32), { limit: 1, windowSeconds: 3600 });
    assert.equal((await atomicCounterCall(counter, registration)).status, 200);
    now += 120000;
    const shortWindow = atomicCounterPayload("2".repeat(32), {
      policyId: "post_view", bucketKey: "c".repeat(64), limit: 1, windowSeconds: 60
    });
    assert.equal((await atomicCounterCall(counter, shortWindow)).status, 200);
    const stillLimited = atomicCounterPayload("3".repeat(32), { limit: 1, windowSeconds: 3600 });
    assert.equal((await atomicCounterCall(counter, stillLimited)).status, 429);
    assert.equal(state.events.some(x => x.policy_id === "registration_global"), true);
  } finally {
    Date.now = originalNow;
  }
});

test("F-1209 atomic counter alarm cleanup removes expired records and does not retain raw identifiers", async () => {
  const originalNow = Date.now;
  let now = 1_900_000_000_000;
  Date.now = () => now;
  try {
    const state = makeAtomicCounterState();
    const counter = new AtomicRateCounter(state);
    assert.equal((await atomicCounterCall(counter, atomicCounterPayload("4".repeat(32)))).status, 200);
    assert.equal(state.events.length, 1);
    assert.equal(JSON.stringify(state.events).includes("@"), false);
    now += 86400001;
    await counter.alarm();
    assert.equal(state.events.length, 0);
  } finally {
    Date.now = originalNow;
  }
});


test("F-1209 atomic counter rejects malformed methods, JSON, actions and out-of-range windows", async () => {
  const counter = new AtomicRateCounter(makeAtomicCounterState());
  const wrongMethod = await counter.fetch(new Request("https://counter.internal/consume", { method: "GET" }));
  assert.equal(wrongMethod.status, 405);
  const badJson = await counter.fetch(new Request("https://counter.internal/consume", {
    method: "POST", body: "{", headers: { "content-type": "application/json" }
  }));
  assert.equal(badJson.status, 400);
  assert.equal((await atomicCounterCall(counter, { ...atomicCounterPayload("a".repeat(32)), action: "reset" })).status, 400);
  assert.equal((await atomicCounterCall(counter, atomicCounterPayload("b".repeat(32), { windowSeconds: 86401 }))).status, 400);
  assert.equal((await atomicCounterCall(counter, atomicCounterPayload("c".repeat(32), { limit: 10001 }))).status, 400);
});

test("F-1209 Worker counter bridge rejects stale signed requests before Durable Object access", async () => {
  let calls = 0;
  const binding = {
    idFromName() { return "global"; },
    get() { return { async fetch() { calls++; return new Response("{}", { status: 200 }); } }; }
  };
  const secret = "candidate-only-secret-with-sufficient-length";
  const timestamp = String(Date.now() - 31000);
  const policyId = "registration_global";
  const bucketKey = "a".repeat(64);
  const requestId = "b".repeat(32);
  const requests = [{ policyId, bucketKey, requestId }];
  const canonical = timestamp + "\n" + requests.map(x => [x.policyId, x.bucketKey, x.requestId].join("\n")).join("\n");
  const signature = await hmacHex(secret, canonical);
  const response = await worker.fetch(new Request("https://worker.test/internal/rate-counter", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ timestamp, requests, signature })
  }), { EDGE_HMAC_SECRET: secret, RATE_COUNTER: binding });
  assert.equal(response.status, 400);
  assert.equal(calls, 0);
});


test("F-1209 receipt counters consume atomically: denial of either policy inserts neither", async () => {
  const state = makeAtomicCounterState();
  const counter = new AtomicRateCounter(state);
  const batch = (g, a) => ({
    action: "consumeBatch",
    requests: [
      { policyId: "receipt_global", bucketKey: "a".repeat(64), requestId: g, limit: 2, windowSeconds: 3600 },
      { policyId: "receipt_application", bucketKey: "b".repeat(64), requestId: a, limit: 1, windowSeconds: 3600 }
    ]
  });
  assert.equal((await atomicCounterCall(counter, batch("1".repeat(32), "2".repeat(32)))).status, 200);
  assert.equal(state.events.length, 2);
  const denied = await atomicCounterCall(counter, batch("3".repeat(32), "4".repeat(32)));
  assert.equal(denied.status, 429);
  assert.equal(state.events.length, 2, "denied batch must not consume the global counter");
});

test("F-1209 receipt multi-counter batch is serialized under concurrency", async () => {
  const state = makeAtomicCounterState();
  const counter = new AtomicRateCounter(state);
  const calls = Array.from({ length: 8 }, (_, i) => atomicCounterCall(counter, {
    action: "consumeBatch",
    requests: [
      { policyId: "receipt_global", bucketKey: "a".repeat(64), requestId: (i + 1).toString(16).padStart(32, "0"), limit: 3, windowSeconds: 3600 },
      { policyId: "receipt_application", bucketKey: "b".repeat(64), requestId: (i + 20).toString(16).padStart(32, "0"), limit: 2, windowSeconds: 3600 }
    ]
  }));
  const results = await Promise.all(calls);
  assert.equal(results.filter(x => x.status === 200).length, 2);
  assert.equal(results.filter(x => x.status === 429).length, 6);
  assert.equal(state.events.length, 4);
});

test("F-1209 multi-counter batch rejects duplicate and oversized policy sets", async () => {
  const counter = new AtomicRateCounter(makeAtomicCounterState());
  const item = { policyId: "receipt_global", bucketKey: "a".repeat(64), requestId: "1".repeat(32), limit: 60, windowSeconds: 3600 };
  assert.equal((await atomicCounterCall(counter, { action: "consumeBatch", requests: [item, { ...item, requestId: "2".repeat(32) }] })).status, 400);
  assert.equal((await atomicCounterCall(counter, { action: "consumeBatch", requests: [item, item, item, item, item, item] })).status, 400);
});


test("F-1209 failed SQLite batch transaction rolls back every counter insert", async () => {
  const state = makeAtomicCounterState();
  const originalExec = state.storage.sql.exec.bind(state.storage.sql);
  let inserts = 0;
  state.storage.sql.exec = (statement, ...args) => {
    if (statement.startsWith("INSERT INTO rate_counter_events") && ++inserts === 2) {
      throw new Error("simulated second insert failure");
    }
    return originalExec(statement, ...args);
  };
  const counter = new AtomicRateCounter(state);
  const response = await atomicCounterCall(counter, {
    action: "consumeBatch",
    requests: [
      { policyId: "receipt_global", bucketKey: "a".repeat(64), requestId: "1".repeat(32), limit: 60, windowSeconds: 3600 },
      { policyId: "receipt_application", bucketKey: "b".repeat(64), requestId: "2".repeat(32), limit: 5, windowSeconds: 3600 }
    ]
  });
  assert.equal(response.status, 503);
  assert.equal(state.events.length, 0);
});


test("F-1209 standalone and embedded Apps Script policy allowlists match the Worker registry", async () => {
  const embedded = readFileSync(new URL("../Candidate-V6-CAPTCHA-rate-limit.gs", import.meta.url), "utf8");
  const standalone = readFileSync(new URL("./AppsScript-Durable-Counter-Bridge-CANDIDATE.gs", import.meta.url), "utf8");
  const policySource = readFileSync(new URL("./counter-policy.js", import.meta.url), "utf8");
  const embeddedStart = embedded.indexOf("const EDGE_COUNTER_POLICY_IDS_ = Object.freeze({");
  const standaloneStart = standalone.indexOf("var EDGE_COUNTER_POLICY_IDS_ = Object.freeze({");
  const embeddedBlock = embedded.slice(embeddedStart, embedded.indexOf("});", embeddedStart) + 3);
  const standaloneBlock = standalone.slice(standaloneStart, standalone.indexOf("});", standaloneStart) + 3);
  const extractTrueKeys = source => [...source.matchAll(/\b([a-z][a-z0-9_]+)\s*:\s*true\b/g)].map(match => match[1]).sort();
  const workerKeys = [...policySource.matchAll(/^\s*([a-z][a-z0-9_]+):\s*\{/gm)].map(match => match[1]).filter(key => key !== "reader_question").sort();
  assert.notEqual(embeddedStart, -1);
  assert.notEqual(standaloneStart, -1);
  assert.deepEqual(extractTrueKeys(embeddedBlock), workerKeys);
  assert.deepEqual(extractTrueKeys(standaloneBlock).filter(key => key !== "reader_question"), workerKeys);
});

test("F-1209 Apps Script Durable Counter bridge signs pseudonymous fixed-policy batches and handles quota outcomes", async () => {
  const source = readFileSync(new URL("../Candidate-V6-CAPTCHA-rate-limit.gs", import.meta.url), "utf8");
  const start = source.indexOf("const EDGE_COUNTER_POLICY_IDS_ = Object.freeze({");
  const endMarker = "// ============ অ্যাডমিন পাসওয়ার্ড ভুল দেওয়ার সীমা";
  const end = source.indexOf(endMarker, start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const bridgeSource = source.slice(start, end);
  const secret = "unit-test-edge-counter-secret-with-at-least-32-bytes";
  let fetchCalls = 0, responseCode = 200, captured = null, uuid = 0;
  const properties = {
    EDGE_RATE_COUNTER_URL: "https://edge.example.workers.dev/internal/rate-counter",
    EDGE_QUESTION_URL: "https://edge.example.workers.dev/api/question",
    EDGE_HMAC_SECRET: secret
  };
  const gasBytes = buffer => [...buffer].map(value => value > 127 ? value - 256 : value);
  const context = {
    Object, Array, String, Number, Math, Date, JSON, isFinite,
    PropertiesService: { getScriptProperties: () => ({ getProperty: name => properties[name] || null }) },
    Utilities: {
      Charset: { UTF_8: "utf8" },
      newBlob: value => ({ getBytes: () => [...Buffer.from(String(value), "utf8")] }),
      getUuid: () => "00000000-0000-4000-8000-" + String(++uuid).padStart(12, "0"),
      computeHmacSha256Signature: (value, key) => gasBytes(crypto.createHmac("sha256", key).update(value, "utf8").digest())
    },
    UrlFetchApp: {
      fetch: (url, options) => {
        fetchCalls++;
        captured = { url, options, body: JSON.parse(options.payload) };
        return {
          getResponseCode: () => responseCode,
          getContentText: () => JSON.stringify({ allowed: responseCode === 200 })
        };
      }
    }
  };
  vm.runInNewContext(bridgeSource + "\nthis.consumeDurableCountersStatusCandidate_ = consumeDurableCountersStatusCandidate_;", context);
  const consume = context.consumeDurableCountersStatusCandidate_;
  assert.equal(consume([
    { policyId: "receipt_application", identity: "APP-PRIVATE-123" },
    { policyId: "receipt_global", identity: "global" }
  ]), "allowed");
  assert.equal(fetchCalls, 1);
  assert.equal(captured.url, properties.EDGE_RATE_COUNTER_URL);
  assert.equal(captured.options.followRedirects, false);
  assert.deepEqual(captured.body.requests.map(x => x.policyId), ["receipt_application", "receipt_global"]);
  assert.ok(captured.body.requests.every(x => /^[a-f0-9]{64}$/.test(x.bucketKey)));
  const expectedBucket = crypto.createHmac("sha256", secret).update("edge-counter-bucket:v1\nreceipt_application\nAPP-PRIVATE-123", "utf8").digest("hex");
  assert.equal(captured.body.requests.find(x => x.policyId === "receipt_application").bucketKey, expectedBucket, "Apps Script bucket derivation must use the versioned namespace");
  assert.ok(captured.body.requests.every(x => /^[a-f0-9]{32}$/.test(x.requestId)));
  assert.equal(JSON.stringify(captured.body).includes("APP-PRIVATE-123"), false);
  const canonical = captured.body.timestamp + "\n" + captured.body.requests.map(
    x => [x.policyId, x.bucketKey, x.requestId].join("\n")
  ).join("\n");
  const expectedMac = crypto.createHmac("sha256", secret).update(canonical, "utf8").digest("hex");
  assert.equal(captured.body.signature, expectedMac);

  // Feed the exact payload emitted by the Apps Script helper into the real Worker
  // route and the isolated Durable Object implementation (no network/deployment).
  const durableState = makeAtomicCounterState();
  const durableCounter = new AtomicRateCounter(durableState);
  const binding = {
    idFromName(name) { assert.equal(name, "global-security-counters"); return name; },
    get() { return { fetch: (url, init) => durableCounter.fetch(new Request(url, init)) }; }
  };
  const workerResponse = await worker.fetch(new Request(captured.url, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify(captured.body)
  }), { EDGE_HMAC_SECRET: secret, RATE_COUNTER: binding });
  assert.equal(workerResponse.status, 200);
  assert.deepEqual(await workerResponse.json(), { allowed: true, remaining: 4 });
  assert.equal(durableState.events.length, 2);
  const replayResponse = await worker.fetch(new Request(captured.url, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify(captured.body)
  }), { EDGE_HMAC_SECRET: secret, RATE_COUNTER: binding });
  assert.equal(replayResponse.status, 409, "replayed signed batch must be rejected explicitly");

  responseCode = 429;
  assert.equal(consume([{ policyId: "receipt_global", identity: "global" }]), "limited");
  responseCode = 503;
  assert.equal(consume([{ policyId: "receipt_global", identity: "global" }]), "unavailable");
  const beforeInvalid = fetchCalls;
  assert.equal(consume([{ policyId: "unknown_policy", identity: "x" }]), "unavailable");
  properties.EDGE_RATE_COUNTER_URL = "https://attacker.example/internal/rate-counter";
  assert.equal(consume([{ policyId: "receipt_global", identity: "global" }]), "unavailable");
  assert.equal(fetchCalls, beforeInvalid, "invalid policy and cross-origin endpoint must not reach the Worker");
});


test("reader-question route reports safe metadata for an Apps Script HTML auth/error response", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    "<!doctype html><title>Sign in</title>",
    { status: 401, headers: { "content-type": "text/html; charset=utf-8" } }
  );
  try {
    const response = await worker.fetch(new Request("https://worker.test/api/question", {
      method: "POST",
      headers: {
        "Origin": "https://alamingazi533.github.io",
        "CF-Connecting-IP": "203.0.113.10",
        "content-type": "application/json"
      },
      body: JSON.stringify({ action: "askQuestion", question: "isolated diagnostic test" })
    }), {
      EDGE_HMAC_SECRET: "test-only-secret-with-sufficient-length",
      APPS_SCRIPT_URL: "https://script.google.com/macros/s/AbCd_123/exec",
      ALLOWED_ORIGINS: "https://alamingazi533.github.io",
      QUESTION_LIMITER: makeQuestionLimiterBinding()
    });
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), {
      error: "upstream_invalid_response",
      upstreamStatus: 401,
      upstreamRedirected: false,
      upstreamContentType: "text/html",
      upstreamHost: ""
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("reader-question route rejects a successful HTTP response that is not JSON", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    "<html>unexpected response</html>",
    { status: 200, headers: { "content-type": "text/html" } }
  );
  try {
    const response = await worker.fetch(new Request("https://worker.test/api/question", {
      method: "POST",
      headers: {
        "Origin": "https://alamingazi533.github.io",
        "CF-Connecting-IP": "203.0.113.11",
        "content-type": "application/json"
      },
      body: JSON.stringify({ action: "askQuestion", question: "isolated diagnostic test" })
    }), {
      EDGE_HMAC_SECRET: "test-only-secret-with-sufficient-length",
      APPS_SCRIPT_URL: "https://script.google.com/macros/s/AbCd_123/exec",
      ALLOWED_ORIGINS: "https://alamingazi533.github.io",
      QUESTION_LIMITER: makeQuestionLimiterBinding()
    });
    assert.equal(response.status, 502);
    const result = await response.json();
    assert.equal(result.error, "upstream_invalid_response");
    assert.equal(result.upstreamStatus, 200);
    assert.equal(result.upstreamContentType, "text/html");
    assert.equal("upstreamUrl" in result, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("reader-question route fails closed on HTTP 200 quota denial or malformed quota response", async () => {
  const originalFetch = globalThis.fetch;
  let outboundCalls = 0;
  globalThis.fetch = async () => {
    outboundCalls++;
    return new Response(JSON.stringify({ success: true }), { status: 200 });
  };
  try {
    for (const quotaBody of ['{"allowed":false}', "not-json", "{}"]) {
      const response = await worker.fetch(new Request("https://worker.test/api/question", {
        method: "POST",
        headers: {
          "Origin": "https://alamingazi533.github.io",
          "CF-Connecting-IP": "203.0.113.21",
          "content-type": "application/json"
        },
        body: JSON.stringify({ action: "askQuestion", question: "A sufficiently long question?" })
      }), {
        EDGE_HMAC_SECRET: "test-only-secret-with-sufficient-length",
        APPS_SCRIPT_URL: "https://script.google.com/macros/s/AbCd_123/exec",
        ALLOWED_ORIGINS: "https://alamingazi533.github.io",
        QUESTION_LIMITER: {
          idFromName(name) { return name; },
          get() { return { async fetch() { return new Response(quotaBody, { status: 200 }); } }; }
        }
      });
      assert.equal(response.status, 503);
      assert.equal((await response.json()).error, "quota_unavailable");
    }
    assert.equal(outboundCalls, 0, "Apps Script must not be contacted when quota is not explicitly allowed");
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("F-1183 valid signed public destinations remain disabled and never invoke outbound fetch", async () => {
  const originalFetch = globalThis.fetch;
  let outboundCalls = 0;
  globalThis.fetch = async () => {
    outboundCalls++;
    throw new Error("outbound fetch must remain unreachable");
  };
  try {
    const secret = "f1183-regression-secret-with-at-least-32-bytes";
    const timestamp = String(Date.now());
    const url = "https://public.example/path";
    const signature = await hmacHex(secret, timestamp + "\\n" + url);
    const response = await worker.fetch(new Request("https://worker.test/egress", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ timestamp, url, signature })
    }), { EDGE_HMAC_SECRET: secret });
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      success: false,
      code: 0,
      error: "egress_disabled_pending_dns_pinning"
    });
    assert.equal(outboundCalls, 0, "valid signatures must not enable unpinned outbound requests");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("F-1183 rejects invalid and private destinations before the disabled-egress response", async () => {
  const secret = "f1183-regression-secret-with-at-least-32-bytes";
  for (const url of ["http://127.0.0.1/", "http://10.0.0.1/", "file:///etc/passwd"]) {
    const timestamp = String(Date.now());
    const signature = await hmacHex(secret, timestamp + "\\n" + url);
    const response = await worker.fetch(new Request("https://worker.test/egress", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ timestamp, url, signature })
    }), { EDGE_HMAC_SECRET: secret });
    assert.equal(response.status, 400, url);
    assert.equal((await response.json()).error, "destination_not_allowed");
  }
});
