import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createHmac } from "node:crypto";

const source = readFileSync(new URL("./AppsScript-Durable-Counter-Bridge-CANDIDATE.gs", import.meta.url), "utf8");
const secret = "candidate-only-secret-with-sufficient-length";
const endpoint = "https://edge.example.workers.dev/internal/rate-counter";
const identity = "applicant-private-identifier-43806720";

function hmac(message, key = secret) {
  return [...createHmac("sha256", key).update(String(message), "utf8").digest()]
    .map(b => b.toString(16).padStart(2, "0")).join("");
}

function makeContext({ secretValue = secret, endpointValue = endpoint, status = 200, body, throws = false } = {}) {
  const calls = [];
  const context = {
    Date,
    JSON,
    Object,
    String,
    Number,
    RegExp,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: key => key === "EDGE_HMAC_SECRET" ? secretValue :
          key === "EDGE_RATE_COUNTER_URL" ? endpointValue : null
      })
    },
    Utilities: {
      computeHmacSha256Signature: (message, key) =>
        [...createHmac("sha256", String(key)).update(String(message), "utf8").digest()].map(b => b > 127 ? b - 256 : b),
      getUuid: () => "12345678-1234-1234-1234-123456789abc"
    },
    UrlFetchApp: {
      fetch: (url, options) => {
        calls.push({ url, options });
        if (throws) throw new Error("simulated network failure");
        return {
          getResponseCode: () => status,
          getContentText: () => body === undefined ? JSON.stringify({ allowed: true, remaining: 2 }) : body
        };
      }
    }
  };
  vm.runInNewContext(source + "\nthis.consumeDurableCounterCandidate_ = consumeDurableCounterCandidate_; this.consumeDurableCountersCandidate_ = consumeDurableCountersCandidate_;", context);
  return { context, calls };
}

test("Apps Script bridge sends only an HMAC bucket key and signs the Worker canonical message", () => {
  const { context, calls } = makeContext();
  assert.equal(context.consumeDurableCounterCandidate_("registration_identity", identity), true);
  assert.equal(calls.length, 1);
  const { url, options } = calls[0];
  assert.equal(url, endpoint);
  assert.equal(options.method, "post");
  assert.equal(options.followRedirects, false);
  const sent = JSON.parse(options.payload);
  assert.equal(sent.requests.length, 1);
  const item = sent.requests[0];
  assert.equal(item.policyId, "registration_identity");
  assert.match(item.bucketKey, /^[a-f0-9]{64}$/);
  assert.match(item.requestId, /^[a-f0-9]{32}$/);
  assert.equal(JSON.stringify(sent).includes(identity), false);
  assert.equal("limit" in item, false);
  assert.equal("windowSeconds" in item, false);
  const expectedBucket = hmac("edge-counter-bucket:v1\nregistration_identity\n" + identity);
  assert.equal(item.bucketKey, expectedBucket);
  const canonical = sent.timestamp + "\n" + [item.policyId, item.bucketKey, item.requestId].join("\n");
  assert.equal(sent.signature, hmac(canonical));
});

test("Apps Script bridge rejects unknown policies and invalid identities before network access", () => {
  const { context, calls } = makeContext();
  assert.equal(context.consumeDurableCounterCandidate_("attacker_selected_policy", "x"), false);
  assert.equal(context.consumeDurableCounterCandidate_("review", ""), false);
  assert.equal(context.consumeDurableCounterCandidate_("review", "x".repeat(513)), false);
  assert.equal(calls.length, 0);
});

test("Apps Script bridge fails closed when secret or endpoint configuration is absent or unsafe", () => {
  for (const config of [
    { secretValue: "short" },
    { endpointValue: "http://edge.example.workers.dev/internal/rate-counter" },
    { endpointValue: "https://edge.example.workers.dev/internal/rate-counter?x=1" },
    { endpointValue: "https://edge.example.workers.dev:8443/internal/rate-counter" },
    { endpointValue: "https://127.0.0.1/internal/rate-counter" },
    { endpointValue: "https://edge.example.workers.dev/other" }
  ]) {
    const { context, calls } = makeContext(config);
    assert.equal(context.consumeDurableCounterCandidate_("review", "global"), false);
    assert.equal(calls.length, 0);
  }
});

test("Apps Script bridge fails closed on quota denial, redirects, server errors and malformed responses", () => {
  for (const config of [
    { status: 429, body: '{"allowed":false}' },
    { status: 302, body: '{"allowed":true}' },
    { status: 503, body: '{"allowed":true}' },
    { status: 200, body: '{' },
    { status: 200, body: '{"allowed":"true"}' },
    { throws: true }
  ]) {
    const { context } = makeContext(config);
    assert.equal(context.consumeDurableCounterCandidate_("review", "global"), false);
  }
});


test("F-1209 candidate registration identity throttle delegates to the durable bridge without CacheService or ScriptLock", () => {
  const candidate = readFileSync(new URL("../Candidate-V6-CAPTCHA-rate-limit.gs", import.meta.url), "utf8");
  const start = candidate.indexOf("function reserveRegistrationIdentityAttempt_(phone, email) {");
  assert.notEqual(start, -1);
  const end = candidate.indexOf(String.fromCharCode(10) + "}", start);
  assert.notEqual(end, -1);
  const functionSource = candidate.slice(start, end + 2);
  assert.doesNotMatch(functionSource, /(?:CacheService|LockService)\\s*\\./);
  const calls = [];
  const context = {
    String,
    consumeDurableCounterCandidate_: (policyId, identity) => {
      calls.push({ policyId, identity });
      return true;
    }
  };
  vm.runInNewContext(functionSource + String.fromCharCode(10) + "this.reserveRegistrationIdentityAttempt_ = reserveRegistrationIdentityAttempt_;", context);
  assert.equal(context.reserveRegistrationIdentityAttempt_("01700000000", "person@example.test"), true);
  assert.deepEqual(calls, [{
    policyId: "registration_identity",
    identity: "01700000000|person@example.test"
  }]);
});


test("F-1209 candidate CAPTCHA issuance uses the fixed global Durable Counter policy", () => {
  const candidate = readFileSync(new URL("../Candidate-V6-CAPTCHA-rate-limit.gs", import.meta.url), "utf8");
  const start = candidate.indexOf("function reserveCaptchaIssue_() {");
  assert.notEqual(start, -1);
  const end = candidate.indexOf(String.fromCharCode(10) + "}", start);
  assert.notEqual(end, -1);
  const functionSource = candidate.slice(start, end + 2);
  assert.doesNotMatch(functionSource, /(?:CacheService|LockService)\\s*\\./);
  const calls = [];
  const context = {
    consumeDurableCounterCandidate_: (policyId, identity) => {
      calls.push({ policyId, identity });
      return false;
    }
  };
  vm.runInNewContext(functionSource + String.fromCharCode(10) + "this.reserveCaptchaIssue_ = reserveCaptchaIssue_;", context);
  assert.equal(context.reserveCaptchaIssue_(), false);
  assert.deepEqual(calls, [{ policyId: "captcha_issue", identity: "global" }]);
});


test("F-1209 receipt recovery reserves global and per-application quotas in one bridge call", () => {
  const candidate = readFileSync(new URL("../Candidate-V6-CAPTCHA-rate-limit.gs", import.meta.url), "utf8");
  const start = candidate.indexOf("function reserveReceiptAttempt_(appId) {");
  const end = candidate.indexOf(String.fromCharCode(10) + "}", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const functionSource = candidate.slice(start, end + 2);
  assert.doesNotMatch(functionSource, /(?:CacheService|LockService)\\s*\\./);
  const calls = [];
  const context = {
    String,
    consumeDurableCountersCandidate_: requests => { calls.push(requests); return false; }
  };
  vm.runInNewContext(functionSource + String.fromCharCode(10) + "this.reserveReceiptAttempt_ = reserveReceiptAttempt_;", context);
  assert.equal(context.reserveReceiptAttempt_("APP-43806720"), false);
  assert.equal(JSON.stringify(calls), JSON.stringify([[
    { policyId: "receipt_global", identity: "global" },
    { policyId: "receipt_application", identity: "APP-43806720" }
  ]]));
});


test("F-1209 TOTP and password-reset-send policies are explicitly allowlisted and signed by the bridge", () => {
  for (const policyId of ["totp_failure", "password_reset_send"]) {
    const { context, calls } = makeContext();
    assert.equal(context.consumeDurableCounterCandidate_(policyId, "test-identity"), true);
    assert.equal(calls.length, 1);
    const sent = JSON.parse(calls[0].options.payload);
    assert.equal(sent.requests[0].policyId, policyId);
    assert.equal(sent.requests[0].bucketKey, hmac("edge-counter-bucket:v1\n" + policyId + "\ntest-identity"));
    assert.equal("limit" in sent.requests[0], false);
    assert.equal("windowSeconds" in sent.requests[0], false);
  }
});

test("F-1209 TOTP and password-reset-send bridge requests fail closed on unavailable counters", () => {
  for (const policyId of ["totp_failure", "password_reset_send"]) {
    for (const config of [{ status: 503 }, { throws: true }, { status: 429, body: '{"allowed":false}' }]) {
      const { context } = makeContext(config);
      assert.equal(context.consumeDurableCounterCandidate_(policyId, "test-identity"), false);
    }
  }
});


test("F-1209 V6 source call sites are mapped to fixed Durable Counter policies", () => {
  const candidate = readFileSync(new URL("../Candidate-V6-CAPTCHA-rate-limit.gs", import.meta.url), "utf8");
  const registry = readFileSync(new URL("./counter-policy.js", import.meta.url), "utf8");
  const start = candidate.indexOf("function globalRateLimited_(name, max, windowSec, failClosed) {");
  const end = candidate.indexOf("function reserveRegistrationIdentityAttempt_", start);
  assert.notEqual(start, -1, "V6 globalRateLimited_ must exist");
  assert.notEqual(end, -1, "V6 fixed-policy map must have a clear function boundary");
  const limiter = candidate.slice(start, end);
  const mappedIds = [...limiter.matchAll(/id: "([a-z][a-z0-9_]+)"/g)].map(match => match[1]);
  assert.equal(new Set(mappedIds).size, mappedIds.length, "duplicate policy key in V6 fixed-policy map");
  for (const id of mappedIds) assert.ok(registry.includes(id + ":"), "unregistered V6 policy: " + id);

  const directRequired = [
    "captcha_issue", "registration_identity", "receipt_global",
    "receipt_application", "admin_password_failure", "totp_failure",
    "password_reset_send"
  ];
  for (const id of directRequired) {
    assert.ok(registry.includes(id + ":"), "policy missing from Worker registry: " + id);
    assert.ok(candidate.includes('policyId: "' + id + '"') || candidate.includes('"' + id + '"'),
      "V6 candidate does not reference required policy: " + id);
  }

  const callerNames = [
    "registration", "review", "reviewmail", "postview", "postclick",
    "askqmail", "comment", "commentmail", "applicantmail",
    "confirm_subscription", "subscribe", "search_report_force_refresh", "visit"
  ];
  for (const name of callerNames) {
    assert.ok(candidate.includes('globalRateLimited_("' + name + '"'),
      "V6 global rate-limit call site missing: " + name);
  }
  assert.ok(candidate.includes("globalRateLimited_(statusBucket, 10, 60, true)"));
  assert.ok(candidate.includes('globalRateLimited_("visit_duration_" + vid, 8, 60, true)'));
  assert.ok(candidate.includes('policyId: "admin_password_failure"'));
  assert.ok(candidate.includes('policyId: "totp_failure"'));
  assert.ok(candidate.includes('policyId: "password_reset_send"'));
});

test("F-1210 V6 ScriptLock sections release locks and avoid outbound I/O while held", () => {
  const candidate = readFileSync(new URL("../Candidate-V6-CAPTCHA-rate-limit.gs", import.meta.url), "utf8");
  const lines = candidate.split("\n");
  const acquisitions = [];
  const forbidden = ["UrlFetchApp.fetch(", "MailApp.sendEmail(", "GmailApp.sendEmail(", "Utilities.sleep("];
  for (let i = 0; i < lines.length; i++) {
    const marker = "LockService.getScriptLock()";
    const lockAt = lines[i].indexOf(marker);
    if (lockAt < 0) continue;
    const left = lines[i].slice(0, lockAt).trim().split(" ").filter(Boolean);
    let name = left[left.length - 1];
    if (name === "=") name = left[left.length - 2];
    if (name.endsWith("=")) name = name.slice(0, -1);
    let release = -1;
    for (let j = i + 1; j < Math.min(lines.length, i + 151); j++) {
      if (lines[j].includes(name + ".releaseLock()")) { release = j; break; }
    }
    assert.notEqual(release, -1, "unmatched ScriptLock acquisition at line " + (i + 1));
    const sectionLines = lines.slice(i, release + 1);
    const section = sectionLines.join("\n");
    assert.ok(section.includes(name + ".tryLock(") || section.includes(name + ".waitLock("),
      "lock section has no bounded acquisition at line " + (i + 1));
    for (const token of forbidden) {
      assert.ok(!section.includes(token), "outbound I/O or sleep while ScriptLock is held at line " + (i + 1));
    }
    const waits = [];
    for (const line of sectionLines) {
      for (const method of [".tryLock(", ".waitLock("]) {
        const start = line.indexOf(method);
        if (start < 0) continue;
        const end = line.indexOf(")", start + method.length);
        if (end > start) waits.push(Number(line.slice(start + method.length, end)));
      }
    }
    assert.ok(waits.length > 0 && waits.every(ms => Number.isInteger(ms) && ms > 0 && ms <= 20000),
      "lock wait must be bounded to 20 seconds at line " + (i + 1));
    acquisitions.push({ name, line: i + 1 });
  }
  assert.ok(acquisitions.length >= 40, "unexpectedly few ScriptLock sections were audited");
});


test("F-1209 Apps Script bridge allowlist exactly matches the Worker fixed policy registry", () => {
  const registry = readFileSync(new URL("./counter-policy.js", import.meta.url), "utf8");
  const worker = readFileSync(new URL("./worker.js", import.meta.url), "utf8");
  const allowlistBlock = source.slice(
    source.indexOf("var EDGE_COUNTER_POLICY_IDS_ = Object.freeze({"),
    source.indexOf("});", source.indexOf("var EDGE_COUNTER_POLICY_IDS_ = Object.freeze({")) + 3
  );
  assert.ok(allowlistBlock.includes("EDGE_COUNTER_POLICY_IDS_"), "missing Apps Script bridge allowlist");
  const bridgeIds = [...allowlistBlock.matchAll(/^\\s{2}([a-z][a-z0-9_]+): true,/gm)]
    .map(match => match[1]).sort();
  const registryIds = [...registry.matchAll(/^\\s{2}([a-z][a-z0-9_]+):\\s+\\{/gm)]
    .map(match => match[1]).sort();

  assert.ok(bridgeIds.length > 0, "no bridge policy IDs found");
  assert.deepEqual(bridgeIds, registryIds,
    "Apps Script must not accept a policy the Worker does not recognize, or omit a Worker policy");

  for (const id of registryIds) {
    const line = registry.split("\\n").find(value => value.trim().startsWith(id + ":"));
    assert.ok(line, "missing policy definition: " + id);
    assert.match(line, /limit:\\s*[1-9][0-9]*/);
    assert.match(line, /windowSeconds:\\s*[1-9][0-9]*/);
    assert.match(line, /failClosed:\\s*(?:true|false)/);
    assert.match(line, /priority:\\s*"(?:critical|high|medium|low)"/);
  }
  assert.match(worker, /Object\\.prototype\\.hasOwnProperty\\.call\\(COUNTER_POLICIES, policyId\\)/,
    "Worker must validate policy IDs against its own fixed registry");
});
