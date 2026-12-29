# Apps Script integration patch — edge worker candidate

**Candidate patch only. Do not apply to the production Apps Script deployment.**

This companion patch describes the Apps Script half of the Worker candidate. It is deliberately separate from the deployed script because it requires a new secret property, a new Worker URL, and a controlled runtime test.

## 1. Script Properties required in a disposable Apps Script project

- `EDGE_HMAC_SECRET`: same high-entropy random value as the Worker secret.
- `EDGE_EGRESS_URL`: the exact Worker `/egress` URL.
- `EDGE_CONSUME_URL`: the exact Worker `/internal/consume-question` URL.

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
  if (!endpoint || !/^https:\\/\\//.test(endpoint) || !/^[a-f0-9]{32}$/.test(String(nonce))) return false;
  var timestamp = String(Date.now());
  var signature = edgeHmacHex_(timestamp + "\\n" + String(nonce));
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
      !Number.isFinite(age) || age < -5000 || age > 30000 || body.length > 8192) {
    return {matched:true,ok:false};
  }
  var message = timestamp + "\n" + visitor + "\n" + edgeSha256Hex_(body);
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

Add the disposable best-effort reservation helper:

```javascript
function reserveQuestionVisitorAttempt_(visitor, max, windowSec) {
  var lock = LockService.getScriptLock(), locked = false;
  try {
    locked = lock.tryLock(1500);
    if (!locked) return false;
    var cache = CacheService.getScriptCache();
    var bucket = Math.floor(Date.now() / (windowSec * 1000));
    var key = "askqv_" + visitor + "_" + bucket;
    var raw = cache.get(key);
    var count = raw === null ? 0 : Number(raw);
    if (!Number.isSafeInteger(count) || count < 0 || count >= max) return false;
    cache.put(key, String(count + 1), windowSec + 5);
    return true;
  } catch (_) {
    return false;
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (_) {} }
  }
}
```

**Important:** this per-visitor counter uses CacheService and can reset after eviction. It is a disposable test implementation only; it does not close F-1209 and must not be represented as a durable quota. It also adds ScriptLock contention and requires concurrency testing.

## 3. Signed egress helper for F-1183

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

## 4. Front-end question route

Change only the reader-question submission call from the direct Apps Script `SU` URL to the configured Worker `/api/question` URL. Use CORS mode and `Content-Type: application/json`; do not use `no-cors`. Keep all other site API routes unchanged in this first experiment. Do not hard-code a Worker URL until it has been deployed and reviewed.

## 5. Mandatory disposable tests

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
