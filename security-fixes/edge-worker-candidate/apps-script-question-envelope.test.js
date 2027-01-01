// Recheck marker: isolated Worker now targets the dedicated Apps Script test deployment; the POST workflow must verify the sentinel acknowledgement.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createHash, createHmac } from "node:crypto";

const source = readFileSync(new URL("../Candidate-V6-CAPTCHA-rate-limit.gs", import.meta.url), "utf8");
const secret = "isolated-question-bridge-secret-32-bytes-minimum";

function extractFunction(name) {
  const marker = "function " + name + "(";
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, "missing candidate function " + name);
  const open = source.indexOf("{", start);
  let depth = 0, quote = "", escaped = false, lineComment = false, blockComment = false;
  for (let i = open; i < source.length; i++) {
    const c = source[i], n = source[i + 1];
    if (lineComment) { if (c === "\n") lineComment = false; continue; }
    if (blockComment) { if (c === "*" && n === "/") { blockComment = false; i++; } continue; }
    if (quote) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === quote) quote = "";
      continue;
    }
    if (c === "/" && n === "/") { lineComment = true; i++; continue; }
    if (c === "/" && n === "*") { blockComment = true; i++; continue; }
    if (c === "'" || c === '"' || c === "\`") { quote = c; continue; }
    if (c === "{") depth++;
    if (c === "}" && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error("unterminated function " + name);
}

function makeContext({ fetchStatus = 200, fetchBody = '{"consumed":true}', fetchThrows = false, integrationMode = "off" } = {}) {
  const calls = [];
  const context = {
    Date, JSON, String, Number, Object, Array, RegExp, isFinite,
    PropertiesService: { getScriptProperties: () => ({
      getProperty: key => key === "EDGE_HMAC_SECRET" ? secret :
        key === "EDGE_QUESTION_CONSUME_URL" ? "https://edge.example.workers.dev/internal/consume-question" :
        key === "EDGE_QUESTION_URL" ? "https://edge.example.workers.dev/api/question" :
        key === "EDGE_INTEGRATION_TEST_MODE" ? integrationMode : null
    }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: "SHA-256" },
      Charset: { UTF_8: "utf8" },
      computeDigest: (_algorithm, value) => [...createHash("sha256").update(String(value), "utf8").digest()].map(b => b > 127 ? b - 256 : b),
      computeHmacSha256Signature: (message, key) => [...createHmac("sha256", String(key)).update(String(message), "utf8").digest()].map(b => b > 127 ? b - 256 : b)
    },
    UrlFetchApp: { fetch: (url, options) => {
      calls.push({ url, options });
      if (fetchThrows) throw new Error("simulated network error");
      return { getResponseCode: () => fetchStatus, getContentText: () => fetchBody };
    } }
  };
  vm.createContext(context);
  vm.runInContext(extractFunction("verifyEdgeQuestionEnvelope_") + "\n" +
    extractFunction("consumeQuestionNonceDurably_"), context);
  return { context, calls };
}

function makeEnvelope(overrides = {}) {
  const timestamp = String(Date.now());
  const visitor = "a".repeat(64);
  const nonce = "b".repeat(32);
  const body = JSON.stringify({ action: "askQuestion", question: "A sufficiently long test question?" });
  const bodyHash = createHash("sha256").update(body, "utf8").digest("hex");
  const canonical = [timestamp, visitor, nonce, bodyHash].join("\n");
  const signature = createHmac("sha256", secret).update(canonical, "utf8").digest("hex");
  return { __edge: { timestamp, visitor, nonce, body, signature, ...overrides } };
}

test("Apps Script candidate accepts a correctly signed, fresh askQuestion envelope", () => {
  const { context } = makeContext();
  const envelope = makeEnvelope();
  const verified = context.verifyEdgeQuestionEnvelope_(envelope);
  assert.equal(verified.action, "askQuestion");
  assert.equal(verified.question, "A sufficiently long test question?");
  assert.equal("__trustedVisitor" in verified, false);
});

test("Apps Script candidate rejects modified body, visitor, nonce, signature and stale timestamp", () => {
  const cases = [
    makeEnvelope({ body: JSON.stringify({ action: "askQuestion", question: "tampered" }) }),
    makeEnvelope({ visitor: "c".repeat(64) }),
    makeEnvelope({ nonce: "d".repeat(32) }),
    makeEnvelope({ signature: "0".repeat(64) }),
    makeEnvelope({ timestamp: String(Date.now() - 31000) })
  ];
  const { context } = makeContext();
  for (const envelope of cases) assert.equal(context.verifyEdgeQuestionEnvelope_(envelope), null);
});

test("Apps Script candidate rejects non-question actions and forged nested envelopes", () => {
  const { context } = makeContext();
  for (const body of [
    JSON.stringify({ action: "updateStatus" }),
    JSON.stringify({ action: "askQuestion", __edge: { forged: true } }),
    "[]",
    "not-json"
  ]) {
    const timestamp = String(Date.now()), visitor = "a".repeat(64), nonce = "b".repeat(32);
    const hash = createHash("sha256").update(body, "utf8").digest("hex");
    const signature = createHmac("sha256", secret).update([timestamp, visitor, nonce, hash].join("\n"), "utf8").digest("hex");
    assert.equal(context.verifyEdgeQuestionEnvelope_({ __edge: { timestamp, visitor, nonce, body, signature } }), null);
  }
});

test("Apps Script candidate consumes nonce only through same-origin Worker endpoint without redirects", () => {
  const { context, calls } = makeContext();
  assert.equal(context.consumeQuestionNonceDurably_(String(Date.now()), "b".repeat(32)), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://edge.example.workers.dev/internal/consume-question");
  assert.equal(calls[0].options.followRedirects, false);
  assert.equal(JSON.parse(calls[0].options.payload).nonce, "b".repeat(32));
});

test("Apps Script candidate fails closed on nonce service redirects, errors, malformed data and network failure", () => {
  for (const options of [
    { fetchStatus: 302, fetchBody: '{"consumed":true}' },
    { fetchStatus: 503, fetchBody: '{"consumed":true}' },
    { fetchStatus: 200, fetchBody: '{"consumed":"true"}' },
    { fetchStatus: 200, fetchBody: "not-json" },
    { fetchThrows: true }
  ]) {
    const { context } = makeContext(options);
    assert.equal(context.consumeQuestionNonceDurably_(String(Date.now()), "b".repeat(32)), false);
  }
});

test("Apps Script candidate blocks direct unsigned askQuestion and verifies envelope before nonce consumption", () => {
  const start = source.indexOf("function doPost_internal(e) {");
  const end = source.indexOf("\nfunction ", start + 10);
  const handler = source.slice(start, end);
  assert.match(handler, /else if\s*\(data\s*&&\s*data\.action\s*===\s*"askQuestion"\)\s*\{\s*return jsonOut\(\{success:false,error:"edge_auth_required"\}\)/);
  assert.ok(handler.indexOf("verifyEdgeQuestionEnvelope_(data)") < handler.indexOf("consumeQuestionNonceDurably_(edgeEnvelope.timestamp, edgeEnvelope.nonce)"));
});

test("V6 candidate exposes only the current edge bridge Script Property contract", () => {
  const propertyNames = [...source.matchAll(/getProperty\(["'](EDGE_[A-Z_]+)["']\)/g)].map(match => match[1]);
  const actual = [...new Set(propertyNames)].sort();
  assert.deepEqual(actual, [
    "EDGE_CAPTCHA_CONSUME_URL",
    "EDGE_HMAC_SECRET",
    "EDGE_INTEGRATION_TEST_MODE",
    "EDGE_QUESTION_CONSUME_URL",
    "EDGE_QUESTION_URL",
    "EDGE_RATE_COUNTER_URL"
  ]);
  assert.equal(source.includes('getProperty("EDGE_CONSUME_URL")'), false);
  assert.equal(source.includes('getProperty("EDGE_EGRESS_URL")'), false);
});

const workerSource = readFileSync(new URL("./worker.js", import.meta.url), "utf8");

test("Worker and V6 use the same question-envelope canonicalization and UTF-8 body hash", () => {
  assert.match(workerSource, /sha256Hex\(raw\)/);
  assert.match(workerSource, /timestamp\s*\+\s*"\\n"\s*\+\s*visitor\s*\+\s*"\\n"\s*\+\s*nonce\s*\+\s*"\\n"\s*\+\s*bodyHash/);
  assert.match(source, /timestamp\s*\+\s*String\.fromCharCode\(10\)\s*\+\s*visitor\s*\+\s*String\.fromCharCode\(10\)\s*\+\s*nonce\s*\+\s*String\.fromCharCode\(10\)\s*\+\s*bodyHash/);
  assert.match(source, /Utilities\.computeDigest\([\s\S]{0,100}DigestAlgorithm\.SHA_256,[\s\S]{0,80}Charset\.UTF_8/);
});

test("Worker and V6 use the same one-time nonce MAC and endpoint contract", () => {
  assert.match(workerSource, /timestamp\s*\+\s*"\\n"\s*\+\s*nonce/);
  assert.match(workerSource, /async function handleQuestionNonceConsume[\s\S]{0,1800}timestamp\s*\+\s*"\\n"\s*\+\s*nonce/);
  assert.match(source, /String\(timestamp\)\s*\+\s*String\.fromCharCode\(10\)\s*\+\s*String\(nonce\)/);
  assert.match(source, /EDGE_QUESTION_CONSUME_URL/);
  assert.match(workerSource, /url\.pathname === "\/internal\/consume-question"/);
  assert.match(source, /followRedirects:\s*false/);
});

test("Worker forwards only the signed envelope to the fixed Apps Script target", () => {
  assert.match(workerSource, /validateAppsScriptTarget\(env\.APPS_SCRIPT_URL\)/);
  assert.match(workerSource, /body:\s*JSON\.stringify\(envelope\)/);
  assert.match(workerSource, /redirect:\s*"follow"/);
  assert.match(source, /data\.action\s*===\s*"askQuestion"[\s\S]{0,100}edge_auth_required/);
});


test("V6 generated reader-question form routes only through EDGE_QUESTION_URL and fails closed when unset", () => {
  const start = source.indexOf("function sgPostExtras(post, title, url, en) {");
  assert.notEqual(start, -1, "missing V6 generated post-page function");
  const end = source.indexOf("\nfunction ", start + 10);
  assert.notEqual(end, -1, "could not isolate sgPostExtras");
  const generator = source.slice(start, end);
  assert.ok(generator.includes('getProperty("EDGE_QUESTION_URL")'));
  assert.ok(generator.includes("if(!EQ)"));
  assert.ok(generator.includes("Question service is not configured yet."));
  assert.ok(generator.includes("fetch(EQ,{method:'POST'"));
  assert.ok(!generator.includes("fetch(SU,{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain'},body:JSON.stringify({action:'askQuestion'"));
  assert.ok(generator.includes("action:'likePost'"));
});

test("F-1195 actual doPost_internal accepts signed question only after nonce consumption", () => {
  const { context, calls } = makeContext();
  const rows = [];
  context.jsonOut = value => value;
  context.authCheckValue_ = () => null;
  context.isValidAdminToken_ = () => false;
  context.getMainSheet = () => ({});
  context.getQuestionSheet_ = () => ({
    getLastRow: () => 1,
    appendRow: row => rows.push(row)
  });
  context.sanitizeRow = row => row;
  context.isLikelySpamComment = () => false;
  context.mailQuotaOk_ = () => false;
  vm.runInContext(extractFunction("doPost_internal"), context);

  const envelope = makeEnvelope();
  const result = context.doPost_internal({
    postData: { contents: JSON.stringify(envelope) }
  });
  assert.equal(result.success, true);
  assert.equal(calls.length, 1, "nonce must be consumed exactly once");
  assert.equal(rows.length, 1, "question must be stored exactly once");
  assert.equal(rows[0][3], "A sufficiently long test question?");
});

test("F-1195 actual doPost_internal rejects direct unsigned question without storage or nonce call", () => {
  const { context, calls } = makeContext();
  const rows = [];
  context.jsonOut = value => value;
  context.authCheckValue_ = () => null;
  context.isValidAdminToken_ = () => false;
  context.getMainSheet = () => ({});
  context.getQuestionSheet_ = () => ({
    getLastRow: () => 1,
    appendRow: row => rows.push(row)
  });
  context.sanitizeRow = row => row;
  context.isLikelySpamComment = () => false;
  context.mailQuotaOk_ = () => false;
  vm.runInContext(extractFunction("doPost_internal"), context);

  const result = context.doPost_internal({
    postData: { contents: JSON.stringify({
      action: "askQuestion",
      question: "A sufficiently long unsigned question?"
    }) }
  });
  assert.equal(result.error, "edge_auth_required");
  assert.equal(calls.length, 0, "unsigned request must not call nonce service");
  assert.equal(rows.length, 0, "unsigned request must not reach question storage");
});

test("F-1195 actual doPost_internal fails closed when nonce is replayed or unavailable", () => {
  const { context, calls } = makeContext({ fetchBody: '{"consumed":false}' });
  const rows = [];
  context.jsonOut = value => value;
  context.authCheckValue_ = () => null;
  context.isValidAdminToken_ = () => false;
  context.getMainSheet = () => ({});
  context.getQuestionSheet_ = () => ({
    getLastRow: () => 1,
    appendRow: row => rows.push(row)
  });
  context.sanitizeRow = row => row;
  context.isLikelySpamComment = () => false;
  context.mailQuotaOk_ = () => false;
  vm.runInContext(extractFunction("doPost_internal"), context);

  const result = context.doPost_internal({
    postData: { contents: JSON.stringify(makeEnvelope()) }
  });
  assert.equal(result.error, "edge_nonce_invalid_or_unavailable");
  assert.equal(calls.length, 1);
  assert.equal(rows.length, 0, "replayed nonce must not reach question storage");
});

test("isolated integration sentinel is property-gated and returns before any Sheet access", () => {
  const start = source.indexOf("function doPost_internal(e) {");
  const end = source.indexOf("\nfunction ", start + 10);
  const handler = source.slice(start, end);
  const sentinel = handler.indexOf('Object.prototype.hasOwnProperty.call(data, "__integrationTest")');
  const sheet = handler.indexOf("const sheet = getMainSheet()");
  assert.ok(sentinel >= 0, "missing isolated integration sentinel");
  assert.ok(handler.indexOf("consumeQuestionNonceDurably_(edgeEnvelope.timestamp, edgeEnvelope.nonce)") < sentinel,
    "nonce must be consumed before test acknowledgement");
  assert.ok(sentinel < sheet, "test acknowledgement must return before Sheet access");
  assert.match(handler.slice(sentinel, sheet), /EDGE_INTEGRATION_TEST_MODE/);
  assert.match(handler.slice(sentinel, sheet), /integration_test_disabled/);
  const guardedSection = handler.slice(sentinel, sheet);
  assert.ok(guardedSection.includes('data.__integrationTest !== "question-bridge-v1"'),
    "sentinel value must be checked");
  assert.ok(guardedSection.includes('return jsonOut({success:false,error:"integration_test_disabled"});'),
    "disabled or malformed markers must return before any normal request path");
  assert.match(handler.slice(sentinel, sheet), /testOnly:true,nonceConsumed:true/);
  assert.match(handler.slice(sentinel, sheet), /hasOwnProperty\.call\(data, "__integrationTest"\)/,
    "every integration marker must be handled before the Sheet path");
});

test("isolated integration sentinel rejects when disabled and never falls through to question storage", () => {
  for (const [integrationMode, expected] of [
    ["off", "integration_test_disabled"],
    ["on", null]
  ]) {
    const { context, calls } = makeContext({ integrationMode });
    let sheetAccesses = 0;
    context.jsonOut = value => value;
    context.getMainSheet = () => { sheetAccesses++; throw new Error("Sheet access must not occur"); };
    context.getQuestionSheet_ = () => { sheetAccesses++; throw new Error("Sheet access must not occur"); };
    vm.runInContext(extractFunction("doPost_internal"), context);

    const payload = {
      action: "askQuestion",
      question: "Isolated integration probe; no user submission.",
      __integrationTest: "question-bridge-v1"
    };
    const body = JSON.stringify(payload);
    const timestamp = String(Date.now()), visitor = "a".repeat(64), nonce = "c".repeat(32);
    const bodyHash = createHash("sha256").update(body, "utf8").digest("hex");
    const signature = createHmac("sha256", secret)
      .update([timestamp, visitor, nonce, bodyHash].join("\n"), "utf8").digest("hex");
    const result = context.doPost_internal({
      postData: { contents: JSON.stringify({ __edge: { timestamp, visitor, nonce, body, signature } }) }
    });

    if (expected) assert.equal(result.error, expected);
    else {
      assert.equal(result.success, true);
      assert.equal(result.testOnly, true);
      assert.equal(result.nonceConsumed, true);
    }
    assert.equal(calls.length, 1, "nonce must be consumed before sentinel handling");
    assert.equal(sheetAccesses, 0, "sentinel must never reach Sheet access");
  }
});

test("isolated integration sentinel rejects malformed markers before any Sheet access", () => {
  for (const marker of ["", "question-bridge-v0", null, 7]) {
    const { context, calls } = makeContext({ integrationMode: "on" });
    let sheetAccesses = 0;
    context.jsonOut = value => value;
    context.getMainSheet = () => { sheetAccesses++; throw new Error("Sheet access must not occur"); };
    context.getQuestionSheet_ = () => { sheetAccesses++; throw new Error("Sheet access must not occur"); };
    vm.runInContext(extractFunction("doPost_internal"), context);

    const payload = {
      action: "askQuestion",
      question: "Malformed isolated sentinel probe; no user submission.",
      __integrationTest: marker
    };
    const body = JSON.stringify(payload);
    const timestamp = String(Date.now()), visitor = "b".repeat(64), nonce = "d".repeat(32);
    const bodyHash = createHash("sha256").update(body, "utf8").digest("hex");
    const signature = createHmac("sha256", secret)
      .update([timestamp, visitor, nonce, bodyHash].join("\n"), "utf8").digest("hex");
    const result = context.doPost_internal({
      postData: { contents: JSON.stringify({ __edge: { timestamp, visitor, nonce, body, signature } }) }
    });
    assert.equal(result.error, "integration_test_disabled");
    assert.equal(calls.length, 1, "nonce must be consumed before rejecting the marker");
    assert.equal(sheetAccesses, 0, "malformed marker must never reach Sheet access");
  }
});
