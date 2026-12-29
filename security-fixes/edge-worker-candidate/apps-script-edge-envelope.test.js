import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import crypto from "node:crypto";

const source = readFileSync(new URL("../Candidate-V6-CAPTCHA-rate-limit.gs", import.meta.url), "utf8");
const start = source.indexOf("function verifyEdgeQuestionEnvelope_(envelope) {");
const end = source.indexOf("\nfunction doPost_internal(e)", start);
assert.notEqual(start, -1, "Apps Script verifier must exist");
assert.notEqual(end, -1, "Apps Script verifier must end before doPost_internal");
const verifierSource = source.slice(start, end);
const secret = "unit-test-edge-secret-with-at-least-32-bytes";

function gasBytes(buffer) {
  return [...buffer].map((value) => value > 127 ? value - 256 : value);
}
function loadVerifier(configuredSecret = secret) {
  const context = {
    PropertiesService: {
      getScriptProperties() {
        return { getProperty(name) { return name === "EDGE_HMAC_SECRET" ? configuredSecret : null; } };
      }
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: "sha256" },
      Charset: { UTF_8: "utf8" },
      computeDigest(_algorithm, value) {
        return gasBytes(crypto.createHash("sha256").update(value, "utf8").digest());
      },
      computeHmacSha256Signature(value, key) {
        return gasBytes(crypto.createHmac("sha256", key).update(value, "utf8").digest());
      }
    },
    Date,
    JSON,
    String,
    Number,
    Array,
    isFinite
  };
  vm.runInNewContext(verifierSource + "\nthis.verifyEdgeQuestionEnvelope_ = verifyEdgeQuestionEnvelope_;", context);
  return context.verifyEdgeQuestionEnvelope_;
}
function makeEnvelope(overrides = {}, bodyOverride) {
  const timestamp = String(Date.now());
  const visitor = "a".repeat(64);
  const nonce = "b".repeat(32);
  const body = bodyOverride ?? JSON.stringify({ action: "askQuestion", question: "A sufficiently long reader question?" });
  const bodyHash = crypto.createHash("sha256").update(body, "utf8").digest("hex");
  const canonical = [timestamp, visitor, nonce, bodyHash].join("\n");
  const signature = crypto.createHmac("sha256", secret).update(canonical, "utf8").digest("hex");
  return { __edge: { timestamp, visitor, nonce, body, signature, ...overrides } };
}

test("Apps Script accepts a valid Worker-signed reader-question envelope", () => {
  const verify = loadVerifier();
  const result = verify(makeEnvelope());
  assert.equal(result.action, "askQuestion");
  assert.match(result.question, /reader question/);
});

test("Apps Script rejects direct/unwrapped and non-question envelopes", () => {
  const verify = loadVerifier();
  assert.equal(verify({ action: "askQuestion", question: "direct request" }), null);
  const otherBody = JSON.stringify({ action: "likePost", postId: "abc" });
  assert.equal(verify(makeEnvelope({}, otherBody)), null);
});

test("Apps Script rejects altered body, signature, and wrong secret", () => {
  const verify = loadVerifier();
  const altered = makeEnvelope();
  altered.__edge.body = JSON.stringify({ action: "askQuestion", question: "altered payload" });
  assert.equal(verify(altered), null);
  const badMac = makeEnvelope({ signature: "0".repeat(64) });
  assert.equal(verify(badMac), null);
  assert.equal(loadVerifier("different-test-secret-that-is-long-enough")(makeEnvelope()), null);
});

test("Apps Script rejects stale timestamps and malformed identity fields", () => {
  const verify = loadVerifier();
  const staleTimestamp = String(Date.now() - 31000);
  const visitor = "a".repeat(64), nonce = "b".repeat(32);
  const body = JSON.stringify({ action: "askQuestion", question: "A sufficiently long reader question?" });
  const hash = crypto.createHash("sha256").update(body, "utf8").digest("hex");
  const mac = crypto.createHmac("sha256", secret).update([staleTimestamp, visitor, nonce, hash].join("\n")).digest("hex");
  assert.equal(verify({ __edge: { timestamp: staleTimestamp, visitor, nonce, body, signature: mac } }), null);
  assert.equal(verify(makeEnvelope({ visitor: "not-a-hash" })), null);
});
