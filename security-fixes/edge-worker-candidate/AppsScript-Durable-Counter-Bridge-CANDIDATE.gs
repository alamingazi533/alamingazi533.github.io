/**
 * F-1209 Apps Script -> Worker counter bridge.
 * ISOLATED CANDIDATE ONLY. Do not copy into the deployed Apps Script.
 *
 * The caller supplies a server-side policy ID and identity. Only an HMAC-
 * derived bucket key crosses the network; raw identifiers remain in Apps Script.
 * The Worker resolves all limits/windows from its own fixed policy registry.
 */
var EDGE_COUNTER_POLICY_IDS_ = Object.freeze({
  captcha_issue: true,
  registration_global: true,
  registration_identity: true,
  receipt_global: true,
  receipt_application: true,
  admin_password_failure: true,
  totp_failure: true,
  password_reset_send: true,
  review: true,
  review_mail: true,
  post_view: true,
  post_click: true,
  reader_question: true,
  question_mail: true,
  comment: true,
  comment_mail: true,
  applicant_mail: true,
  status_lookup: true,
  subscription_confirmation: true,
  subscribe: true,
  visit: true,
  visit_duration: true,
  search_report_refresh: true
});

function edgeCounterHex_(bytes) {
  return bytes.map(function (b) {
    var n = b < 0 ? b + 256 : b;
    return (n < 16 ? "0" : "") + n.toString(16);
  }).join("");
}

function edgeCounterHmacHex_(message, secret) {
  return edgeCounterHex_(Utilities.computeHmacSha256Signature(
    String(message), String(secret)
  ));
}

function edgeCounterEndpointIsValid_(endpoint) {
  endpoint = String(endpoint || "");
  var match = endpoint.match(/^https:\/\/((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\/internal\/rate-counter$/i);
  if (!match) return false;
  var host = match[1].toLowerCase();
  if (host.length > 253 || host.indexOf(".") < 1 ||
      /^(?:[0-9.]+|(?:0x[0-9a-f]+|[0-9]+)(?:\.(?:0x[0-9a-f]+|[0-9]+))*)$/i.test(host) ||
      host === "localhost" || host.endsWith(".localhost") ||
      host.endsWith(".local") || host.endsWith(".internal") ||
      host.endsWith(".test") || host.endsWith(".invalid") ||
      host.endsWith(".example")) return false;
  return host.split(".").every(function(label) {
    return label.length >= 1 && label.length <= 63 &&
      /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label);
  });
}

/**
 * Returns true only for an authenticated Worker response that explicitly
 * allows the event. Any configuration, transport, parsing, HTTP or storage
 * failure returns false; there is deliberately no CacheService fallback.
 *
 * identity is never included in the request body or logs. Use a stable,
 * purpose-specific server-side identity (or "global" for a global bucket).
 */
function consumeDurableCountersStatusCandidate_(requests) {
  try {
    if (!Array.isArray(requests) || requests.length < 1 || requests.length > 5) return "unavailable";
    var props = PropertiesService.getScriptProperties();
    var secret = String(props.getProperty("EDGE_HMAC_SECRET") || "");
    var endpoint = String(props.getProperty("EDGE_RATE_COUNTER_URL") || "");
    if (secret.length < 32 || !edgeCounterEndpointIsValid_(endpoint)) return "unavailable";
    var seen = Object.create(null);
    var items = requests.map(function (request) {
      var policyId = String(request && request.policyId || "");
      var identity = request && request.identity;
      if (!Object.prototype.hasOwnProperty.call(EDGE_COUNTER_POLICY_IDS_, policyId) ||
          seen[policyId] || identity === null || identity === undefined) throw new Error("invalid_request");
      identity = String(identity);
      if (!identity || identity.length > 512) throw new Error("invalid_identity");
      seen[policyId] = true;
      var bucketKey = edgeCounterHmacHex_("edge-counter-bucket:v1\n" + policyId + "\n" + identity, secret);
      var requestId = String(Utilities.getUuid() || "").replace(/-/g, "").toLowerCase();
      if (!/^[a-f0-9]{64}$/.test(bucketKey) || !/^[a-f0-9]{32}$/.test(requestId)) throw new Error("invalid_counter");
      return { policyId: policyId, bucketKey: bucketKey, requestId: requestId };
    }).sort(function (a, b) { return a.policyId < b.policyId ? -1 : a.policyId > b.policyId ? 1 : 0; });
    var timestamp = String(Date.now());
    var canonical = timestamp + "\n" + items.map(function (item) {
      return [item.policyId, item.bucketKey, item.requestId].join("\n");
    }).join("\n");
    var signature = edgeCounterHmacHex_(canonical, secret);
    var response = UrlFetchApp.fetch(endpoint, {
      method: "post", contentType: "application/json",
      payload: JSON.stringify({ timestamp: timestamp, requests: items, signature: signature }),
      muteHttpExceptions: true, followRedirects: false
    });
    if (!response) return "unavailable";
    var code = response.getResponseCode();
    if (code === 429) {
      var limited = JSON.parse(response.getContentText() || "{}");
      return limited && limited.allowed === false ? "limited" : "unavailable";
    }
    if (code !== 200) return "unavailable";
    var result = JSON.parse(response.getContentText() || "{}");
    return result && result.allowed === true ? "allowed" : "unavailable";
  } catch (err) { return "unavailable"; }
}

function consumeDurableCountersCandidate_(requests) {
  return consumeDurableCountersStatusCandidate_(requests) === "allowed";
}
function consumeDurableCounterCandidate_(policyId, identity) {
  return consumeDurableCountersCandidate_([{ policyId: policyId, identity: identity }]);
}
