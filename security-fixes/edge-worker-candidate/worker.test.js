import test from "node:test";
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
  const hits = [];
  const nonces = new Map();
  const captchaUsed = new Map();
  let queue = Promise.resolve();
  const sql = {
    exec(statement, ...args) {
      if (statement.startsWith("CREATE TABLE") || statement.startsWith("CREATE INDEX")) {
        return { toArray: () => [] };
      }
      if (statement.startsWith("DELETE FROM question_hits WHERE ts <=")) {
        for (let i = hits.length - 1; i >= 0; i--) if (hits[i].ts <= args[0]) hits.splice(i, 1);
        return { toArray: () => [] };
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
      if (statement.startsWith("DELETE FROM question_nonces WHERE issued_at <=")) {
        for (const [nonce, value] of nonces) if (value.issued_at <= args[0]) nonces.delete(nonce);
        return { toArray: () => [] };
      }
      if (statement.startsWith("SELECT issued_at, consumed_at FROM question_nonces")) {
        const value = nonces.get(args[0]);
        return { toArray: () => value ? [{ issued_at: value.issued_at, consumed_at: value.consumed_at }] : [] };
      }
      if (statement.startsWith("INSERT INTO question_nonces")) {
        if (nonces.has(args[0])) throw new Error("duplicate_nonce");
        nonces.set(args[0], { issued_at: args[1], consumed_at: null });
        return { toArray: () => [] };
      }
      if (statement.startsWith("UPDATE question_nonces SET consumed_at")) {
        const value = nonces.get(args[1]);
        if (value) value.consumed_at = args[0];
        return { toArray: () => [] };
      }
      if (statement.startsWith("SELECT COUNT(*) AS count FROM question_nonces")) {
        return { toArray: () => [{ count: nonces.size }] };
      }
      if (statement.startsWith("SELECT COUNT(*) AS count FROM question_hits WHERE visitor")) {
        return { toArray: () => [{ count: hits.filter(x => x.visitor === args[0] && x.ts > args[1]).length }] };
      }
      if (statement.startsWith("INSERT INTO question_hits")) {
        hits.push({ visitor: args[0], ts: args[1] });
        return { toArray: () => [] };
      }
      if (statement.startsWith("SELECT COUNT(*) AS count FROM question_hits")) {
        return { toArray: () => [{ count: hits.length }] };
      }
      throw new Error("unexpected_sql");
    }
  };
  return {
    hits,
    nonces,
    captchaUsed,
    blockConcurrencyWhile(callback) {
      const next = queue.then(callback);
      queue = next.catch(() => {});
      return next;
    },
    storage: { sql, async setAlarm() {} }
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
    "http://a.local", "http://metadata.google.internal", "http://[::1]"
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


test("egress handler authenticates timestamp and URL before outbound fetch", async () => {
  const originalFetch = globalThis.fetch;
  let outboundCalls = 0;
  globalThis.fetch = async () => {
    outboundCalls++;
    return new Response(null, { status: 200 });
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
    assert.equal(good.status, 200);
    assert.equal((await good.json()).success, true);
    assert.equal(outboundCalls, 1);

    const bad = await worker.fetch(new Request("https://worker.test/egress", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ timestamp, url, signature: "0".repeat(64) })
    }), { EDGE_HMAC_SECRET: secret });
    assert.equal(bad.status, 401);
    assert.equal(outboundCalls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("question handler uses the validated Apps Script deployment URL", async () => {
  const originalFetch = globalThis.fetch;
  let requestedUrl = "";
  globalThis.fetch = async (url) => {
    requestedUrl = String(url);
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
  } finally {
    globalThis.fetch = originalFetch;
  }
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
  assert.equal(state.hits.length, 15);
  assert.equal(state.nonces.size, 15);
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
      return { async fetch(request) {
        const body = await request.json();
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
      return { async fetch(request) {
        const body = await request.json();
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
