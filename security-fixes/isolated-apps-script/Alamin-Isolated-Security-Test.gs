/**
 * ISOLATED Apps Script integration receiver for F-1195.
 * This file is intentionally test-only: it has no Sheets, Drive, Gmail,
 * admin, application, post, or production-site handlers.
 *
 * Required Script Properties in THIS isolated project only:
 *   EDGE_HMAC_SECRET          same secret as the isolated Worker
 *   EDGE_QUESTION_URL         https://alamin-security-isolated-20261230.alamingazi533.workers.dev/api/question
 *   EDGE_QUESTION_CONSUME_URL https://alamin-security-isolated-20261230.alamingazi533.workers.dev/internal/consume-question
 *   EDGE_INTEGRATION_TEST_MODE on
 *
 * Deploy as Web App: Execute as Me; access must allow unauthenticated callers.
 * In the Apps Script manifest this is access: ANYONE_ANONYMOUS (not ANYONE,
 * which permits logged-in Google users only).
 * Never copy production secrets or production project properties here.
 */

function doGet() {
  return jsonOut({ success: true, service: "isolated-question-bridge-test", testOnly: true });
}

function doPost(e) {
  try {
    return doPost_internal(e);
  } catch (err) {
    return jsonOut({ success: false, error: "isolated_test_error" });
  }
}

function doPost_internal(e) {
  var data;
  try {
    if (!e || !e.postData || typeof e.postData.contents !== "string" ||
        e.postData.contents.length > 16384) {
      return jsonOut({ success: false, error: "invalid_request" });
    }
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return jsonOut({ success: false, error: "invalid_json" });
  }

  if (data && data.__edge) {
    var edgeEnvelope = data.__edge;
    var verifiedQuestion = verifyEdgeQuestionEnvelope_(data);
    if (!verifiedQuestion) {
      return jsonOut({ success: false, error: "edge_auth_required" });
    }
    if (!consumeQuestionNonceDurably_(edgeEnvelope.timestamp, edgeEnvelope.nonce)) {
      return jsonOut({ success: false, error: "edge_nonce_invalid_or_unavailable" });
    }
    data = verifiedQuestion;

    // Every integration marker terminates here, before any storage or side effect.
    if (Object.prototype.hasOwnProperty.call(data, "__integrationTest")) {
      if (data.__integrationTest !== "question-bridge-v1" ||
          PropertiesService.getScriptProperties().getProperty("EDGE_INTEGRATION_TEST_MODE") !== "on") {
        return jsonOut({ success: false, error: "integration_test_disabled" });
      }
      return jsonOut({ success: true, testOnly: true, nonceConsumed: true });
    }
    return jsonOut({ success: false, error: "isolated_test_only" });
  }

  if (data && data.action === "askQuestion") {
    return jsonOut({ success: false, error: "edge_auth_required" });
  }
  return jsonOut({ success: false, error: "isolated_test_only" });
}

function verifyEdgeQuestionEnvelope_(envelope) {
  try {
    if (!envelope || typeof envelope !== "object" || Array.isArray(envelope)) return null;
    var edge = envelope.__edge;
    if (!edge || typeof edge !== "object" || Array.isArray(edge)) return null;
    var timestamp = String(edge.timestamp || "");
    var visitor = String(edge.visitor || "");
    var nonce = String(edge.nonce || "");
    var body = edge.body;
    var signature = String(edge.signature || "").toLowerCase();
    if (!/^\d{13}$/.test(timestamp) || !/^[a-f0-9]{64}$/.test(visitor) ||
        !/^[a-f0-9]{32}$/.test(nonce) || typeof body !== "string" ||
        body.length > 8192 || !/^[a-f0-9]{64}$/.test(signature)) return null;
    var age = Date.now() - Number(timestamp);
    if (!isFinite(age) || age < -5000 || age > 30000) return null;
    var secret = PropertiesService.getScriptProperties().getProperty("EDGE_HMAC_SECRET") || "";
    if (String(secret).length < 32) return null;
    var digestBytes = Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256, body, Utilities.Charset.UTF_8
    );
    var bodyHash = digestBytes.map(function(b) {
      var n = b < 0 ? b + 256 : b;
      return (n < 16 ? "0" : "") + n.toString(16);
    }).join("");
    var canonical = timestamp + String.fromCharCode(10) + visitor +
      String.fromCharCode(10) + nonce + String.fromCharCode(10) + bodyHash;
    var macBytes = Utilities.computeHmacSha256Signature(
      canonical, String(secret), Utilities.Charset.UTF_8
    );
    var expected = macBytes.map(function(b) {
      var n = b < 0 ? b + 256 : b;
      return (n < 16 ? "0" : "") + n.toString(16);
    }).join("");
    if (expected.length !== signature.length) return null;
    var diff = 0;
    for (var i = 0; i < expected.length; i++) {
      diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
    }
    if (diff !== 0) return null;
    var parsed = JSON.parse(body);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) ||
        parsed.action !== "askQuestion" || parsed.__edge) return null;
    return parsed;
  } catch (err) {
    return null;
  }
}

function consumeQuestionNonceDurably_(timestamp, nonce) {
  var props = PropertiesService.getScriptProperties();
  var endpoint = String(props.getProperty("EDGE_QUESTION_CONSUME_URL") || "");
  var questionEndpoint = String(props.getProperty("EDGE_QUESTION_URL") || "");
  var endpointMatch = /^https:\/\/([a-z0-9.-]+)\/internal\/consume-question$/.exec(endpoint);
  var questionMatch = /^https:\/\/([a-z0-9.-]+)\/api\/question$/.exec(questionEndpoint);
  var secret = String(props.getProperty("EDGE_HMAC_SECRET") || "");
  if (!endpointMatch || !questionMatch || endpointMatch[1] !== questionMatch[1] ||
      secret.length < 32 || !/^\d{13}$/.test(String(timestamp)) ||
      !/^[a-f0-9]{32}$/.test(String(nonce))) return false;
  var bytes = Utilities.computeHmacSha256Signature(
    String(timestamp) + String.fromCharCode(10) + String(nonce), secret, Utilities.Charset.UTF_8
  );
  var signature = bytes.map(function(b) {
    var n = b < 0 ? b + 256 : b;
    return (n < 16 ? "0" : "") + n.toString(16);
  }).join("");
  try {
    var response = UrlFetchApp.fetch(endpoint, {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify({ timestamp: String(timestamp), nonce: String(nonce), signature: signature }),
      muteHttpExceptions: true,
      followRedirects: false
    });
    if (response.getResponseCode() !== 200) return false;
    var result = JSON.parse(response.getContentText() || "{}");
    return !!(result && result.consumed === true);
  } catch (err) {
    return false;
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
