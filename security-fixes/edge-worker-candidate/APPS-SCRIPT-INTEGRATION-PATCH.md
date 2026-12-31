> **2026-12-31 candidate-source reconciliation (read before using anything below):** The older helper names and Script Property names in this historical patch are not the current V6 candidate contract. The source of truth is `security-fixes/Candidate-V6-CAPTCHA-rate-limit.gs`, tested by `security-fixes/edge-worker-candidate/apps-script-question-envelope.test.js`. Its current edge properties are exactly:
> - `EDGE_HMAC_SECRET`
> - `EDGE_QUESTION_URL` (Worker `/api/question`)
> - `EDGE_QUESTION_CONSUME_URL` (Worker `/internal/consume-question`)
> - `EDGE_CAPTCHA_CONSUME_URL` (Worker `/internal/consume-captcha`)
> - `EDGE_RATE_COUNTER_URL` (Worker `/internal/rate-counter`)
> >
> The current V6 source uses `verifyEdgeQuestionEnvelope_(envelope)`, `consumeQuestionNonceDurably_(timestamp, nonce)`, and validates/rejects unsigned `askQuestion` in `doPost_internal(e)`. Its current Script Properties do **not** include `EDGE_EGRESS_URL`; egress remains disabled in the Worker. `EDGE_EGRESS_URL` and `EDGE_CONSUME_URL` below are legacy-only names. Do not copy the legacy `unwrapTrustedEdgeQuestion_` snippets or any old property list below into V6. The current V6 question path verifies the envelope and consumes the nonce inside `doPost_internal`; use the V6 source and its tests as the authoritative implementation. This document's remaining snippets are retained as historical context only until fully reconciled. Never mix revisions or apply this patch to production without a separate review.

# Apps Script integration patch — edge worker candidate

**Candidate patch only. Do not apply to the production Apps Script deployment.**

This companion patch describes the Apps Script half of the Worker candidate. It is deliberately separate from the deployed script because it requires a new secret property, a new Worker URL, and a controlled runtime test.

## 1. Script Properties required in a disposable Apps Script project

- `EDGE_HMAC_SECRET`: same high-entropy random value as the Worker secret.
- `EDGE_EGRESS_URL`: the exact Worker `/egress` URL.
- `EDGE_CONSUME_URL`: the exact Worker `/internal/consume-question` URL.
- `EDGE_CAPTCHA_CONSUME_URL`: the exact Worker `/internal/consume-captcha` URL.

Never put either value in GitHub, HTML, JavaScript, query strings, logs, or a public issue.

## 2. HMAC helpers, signed question envelope, and one-time replay prevention

Add these helpers to the disposable Apps Script candidate:

```javascript
function edgeHex_(bytes) {
  return bytes.map(function (b) {
    var n = b < 0 ? b + 256 : b;
    return (n < 16 ? "0" : "") + n.toString(16);
  }).join("");
}

function edgeConstantTimeEqual_(a, b) {
  a = String(a || ""); b = String(b || "");
  if (!/^[a-f0-9]{64}$/.test(a) || !/^[a-f0-9]{64}$/.test(b) || a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function edgeSha256Hex_(value) {
  return edgeHex_(Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, String(value), Utilities.Charset.UTF_8
  ));
}

function edgeHmacHex_(message) {
  var secret = PropertiesService.getScriptProperties().getProperty("EDGE_HMAC_SECRET");
  if (!secret || String(secret).length < 32) throw new Error("edge secret unavailable");
  return edgeHex_(Utilities.computeHmacSha256Signature(String(message), secret));
}

function consumeEdgeQuestionNonce_(nonce) {
  var endpoint = PropertiesService.getScriptProperties().getProperty("EDGE_CONSUME_URL");
  if (!endpoint || endpoint.indexOf("https://") !== 0 || !/^[a-f0-9]{32}$/.test(String(nonce))) return false;
  var timestamp = String(Date.now());
  var signature = edgeHmacHex_(timestamp + String.fromCharCode(10) + String(nonce));
  try {
    var response = UrlFetchApp.fetch(endpoint, {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify({timestamp:timestamp,nonce:String(nonce),signature:signature}),
      muteHttpExceptions: true,
      followRedirects: false
    });
    if (response.getResponseCode() !== 200) return false;
    var result = JSON.parse(response.getContentText() || "{}");
    return result && result.consumed === true;
  } catch (_) {
    return false;
  }
}

// Returns {matched:false} for ordinary requests, or a matched success/error
// for a signed Worker envelope. A client-supplied __trustedVisitor is never trusted.
function unwrapTrustedEdgeQuestion_(e) {
  var outer;
  try { outer = JSON.parse(e && e.postData ? e.postData.contents : ""); }
  catch (_) { return {matched:false}; }
  if (!outer || !outer.__edge) return {matched:false};

  var edge = outer.__edge;
  var timestamp = String(edge.timestamp || "");
  var visitor = String(edge.visitor || "");
  var nonce = String(edge.nonce || "");
  var body = String(edge.body || "");
  var signature = String(edge.signature || "");
  var age = Date.now() - Number(timestamp);
  if (!/^\d{13}$/.test(timestamp) || !/^[a-f0-9]{64}$/.test(visitor) ||
      !/^[a-f0-9]{32}$/.test(nonce) || !Number.isFinite(age) ||
      age < -5000 || age > 30000 || body.length > 8192) {
    return {matched:true,ok:false};
  }
  var message = timestamp + "\n" + visitor + "\n" + nonce + "\n" + edgeSha256Hex_(body);
  if (!edgeConstantTimeEqual_(edgeHmacHex_(message), signature)) {
    return {matched:true,ok:false};
  }
  if (!consumeEdgeQuestionNonce_(nonce)) return {matched:true,ok:false};
  var data;
  try { data = JSON.parse(body); } catch (_) { return {matched:true,ok:false}; }
  if (!data || data.action !== "askQuestion") return {matched:true,ok:false};
  // This field is injected only after successful HMAC verification.
  data.__trustedVisitor = visitor;
  return {matched:true,ok:true,contents:JSON.stringify(data)};
}
```

In the existing `doPost(e)` wrapper, after the sensitive-query check and before `doPost_internal(e)`, unwrap the envelope:

```javascript
var edgeQuestion = unwrapTrustedEdgeQuestion_(e);
if (edgeQuestion.matched) {
  if (!edgeQuestion.ok) return jsonOut({success:false,error:"untrusted origin"});
  e = {
    postData: Object.assign({}, e.postData, {contents: edgeQuestion.contents})
  };
} else {
  // Strip any client-forged marker before normal dispatch.
  try {
    var directBody = JSON.parse(e.postData.contents);
    if (directBody && directBody.action === "askQuestion") {
      delete directBody.__trustedVisitor;
      e = {postData:Object.assign({}, e.postData, {contents:JSON.stringify(directBody)})};
    }
  } catch (_) {}
}
```

In the existing `if (data.action === "askQuestion")` branch, require the verified visitor marker before accepting the question:

```javascript
var trustedVisitor = String(data.__trustedVisitor || "");
if (!/^[a-f0-9]{64}$/.test(trustedVisitor)) {
  return jsonOut({success:false,error:"untrusted origin"});
}
// The Worker Durable Object has already atomically enforced the 15/hour visitor quota.
// The signed one-time nonce was consumed above, so replaying this envelope is rejected.
```

The former CacheService reservation helper is intentionally omitted. The Worker SQLite Durable Object enforces the rolling 15/hour visitor quota, while the signed one-time nonce is consumed here to reject replay. Keep F-1209 separate for other Apps Script CacheService users.


## 3. Durable CAPTCHA replay marker — F-1209

The candidate Apps Script source now contains a durable CAPTCHA replay integration:

- Set EDGE_CAPTCHA_CONSUME_URL to the exact Worker /internal/consume-captcha endpoint in the disposable Script Properties.
- The CAPTCHA token nonce is the 16-character hexadecimal value generated by issueCaptcha_.
- checkCaptcha_ validates the signed challenge, age, nonce format and arithmetic answer, but no longer reads the evictable capused_ ScriptCache marker.
- consumeCaptcha_ sends the nonce to the Worker with a fresh HMAC signature. The SQLite Durable Object records it once for the six-hour CAPTCHA validity window; duplicate consumption returns false.
- verifyAndConsumeCaptcha_ no longer holds the project-wide ScriptLock while calling the external durable store. The Durable Object serializes the one-time insert, reducing one source of ScriptLock contention.
- Missing configuration, network failure, invalid signature, storage failure or replay all fail closed. Do not add a fallback to CacheService.

This closes only the CAPTCHA replay-marker design gap in the candidate. CAPTCHA issuance rolling-window state, registration identity attempts, receipt attempts and other globalRateLimited_ buckets still use CacheService; F-1209 remains WARN / OPEN. Apps Script UrlFetchApp and Cloudflare Durable Object runtime behavior must be tested in a disposable project before any production migration.

## 4. Signed egress helper for F-1183

Add to the disposable Apps Script candidate:

```javascript
function checkPublicUrlThroughEdge_(url) {
  var endpoint = PropertiesService.getScriptProperties().getProperty("EDGE_EGRESS_URL");
  var timestamp = String(Date.now());
  if (!endpoint || !/^https:\/\//.test(endpoint)) throw new Error("edge egress unavailable");
  var signature = edgeHmacHex_(timestamp + "\n" + String(url));
  var response = UrlFetchApp.fetch(endpoint, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify({timestamp:timestamp,url:String(url),signature:signature}),
    muteHttpExceptions: true,
    followRedirects: false
  });
  var result = JSON.parse(response.getContentText() || "{}");
  if (response.getResponseCode() !== 200 || !result.success) {
    return {code:0,error:"edge fetch blocked or unavailable"};
  }
  return result;
}
```

In the candidate `checkLinks` action, replace only the direct `UrlFetchApp.fetch(u, ...)` call with `checkPublicUrlThroughEdge_(u)`, then map `code`, `redirectNotFollowed`, and `location` into the existing result object. Do not leave a fallback direct fetch path; that would bypass the egress policy.

## 5. Front-end question route

Change only the reader-question submission call from the direct Apps Script `SU` URL to the configured Worker `/api/question` URL. Use CORS mode and `Content-Type: application/json`; do not use `no-cors`. Keep all other site API routes unchanged in this first experiment. Do not hard-code a Worker URL until it has been deployed and reviewed.

## 6. Mandatory disposable tests

- Direct Apps Script `askQuestion` call without envelope: rejected.
- Direct call with forged `__trustedVisitor`: rejected.
- Correct HMAC envelope: accepted and visitor key is injected.
- Modified body, signature, visitor, or timestamp: rejected.
- Replayed signed envelope: documented/tested; current 30-second timestamp window permits replay, so quota reservation must still prevent repeated acceptance.
- Concurrent same-visitor requests at quota boundary: no more than configured allowance accepted.
- Different visitors: counters isolated.
- Cache eviction: demonstrate counter reset and keep F-1209 WARN.
- Lock contention/failure: fail closed without corrupting question data.
- Egress private/loopback/link-local/metadata, IPv4/IPv6 literals, mixed DNS answers, redirect, timeout, and response-body cancellation tests.

No production deployment, script property, sheet, Drive file, trigger, credential, or website route has been changed.
