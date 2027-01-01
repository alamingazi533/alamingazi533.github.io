/**
 * F-1209 isolated end-to-end Durable Counter test harness.
 *
 * Add this file to the EXISTING isolated Apps Script receiver project only.
 * It does not replace doGet/doPost and does not call Sheets, Drive, Gmail,
 * production URLs, or production handlers.
 *
 * It derives the counter endpoint from the already-configured isolated
 * EDGE_QUESTION_URL and refuses every host except the dedicated test Worker.
 * It uses random synthetic identities; only purpose-scoped HMAC bucket keys
 * and random request IDs are sent to Cloudflare.
 *
 * Run: runF1209IsolatedCounterSuite()
 */

function f1209TestConfig_() {
  const props = PropertiesService.getScriptProperties();
  const secret = String(props.getProperty("EDGE_HMAC_SECRET") || "");
  const questionUrl = String(props.getProperty("EDGE_QUESTION_URL") || "");
  const match = /^https:\/\/(alamin-security-isolated-20261230\.alamingazi533\.workers\.dev)\/api\/question$/.exec(questionUrl);
  if (!match || Utilities.newBlob(secret).getBytes().length < 32) {
    throw new Error("F1209_TEST_CONFIG_MISSING_OR_NOT_ISOLATED");
  }
  return {
    secret: secret,
    endpoint: "https://" + match[1] + "/internal/rate-counter"
  };
}

function f1209Hex_(bytes) {
  return bytes.map(function (b) {
    const n = b < 0 ? b + 256 : b;
    return (n < 16 ? "0" : "") + n.toString(16);
  }).join("");
}

function f1209Hmac_(message, secret) {
  return f1209Hex_(Utilities.computeHmacSha256Signature(
    String(message), String(secret), Utilities.Charset.UTF_8
  ));
}

function f1209Uuid_() {
  return Utilities.getUuid().replace(/-/g, "").toLowerCase();
}

function f1209Bucket_(policyId, syntheticIdentity, secret) {
  return f1209Hmac_(
    "edge-counter-bucket:v1\n" + policyId + "\n" + syntheticIdentity,
    secret
  );
}

function f1209Payload_(entries, secret) {
  const requests = entries.map(function (entry) {
    return {
      policyId: entry.policyId,
      bucketKey: entry.bucketKey,
      requestId: entry.requestId
    };
  }).sort(function (a, b) {
    return a.policyId < b.policyId ? -1 : (a.policyId > b.policyId ? 1 : 0);
  });
  const timestamp = String(Date.now());
  const canonical = timestamp + "\n" + requests.map(function (item) {
    return [item.policyId, item.bucketKey, item.requestId].join("\n");
  }).join("\n");
  return {
    timestamp: timestamp,
    requests: requests,
    signature: f1209Hmac_(canonical, secret)
  };
}

function f1209Options_(config, payload) {
  return {
    url: config.endpoint,
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
    followRedirects: false
  };
}

function f1209Post_(config, payload) {
  const options = f1209Options_(config, payload);
  delete options.url;
  const response = UrlFetchApp.fetch(config.endpoint, options);
  return {
    status: response.getResponseCode(),
    body: response.getContentText()
  };
}

function f1209Entry_(policyId, identity, secret) {
  return {
    policyId: policyId,
    bucketKey: f1209Bucket_(policyId, identity, secret),
    requestId: f1209Uuid_()
  };
}

function f1209ParseBody_(body) {
  try { return JSON.parse(body || "{}"); } catch (err) { return {}; }
}

/**
 * Real deployed Worker -> RATE_COUNTER Durable Object checks:
 * - sequential N/N+1 boundary for registration_identity (3 per 10 minutes)
 * - concurrent boundary via UrlFetchApp.fetchAll (12 requests, 3 allowed)
 * - request replay rejection (same signed request twice)
 * - atomic multi-policy batch (a denied item must not consume the other policy)
 * - invalid MAC rejection
 *
 * All tests use random synthetic identities and the isolated Worker only.
 */
function runF1209IsolatedCounterSuite() {
  const config = f1209TestConfig_();
  const secret = config.secret;
  const report = { testOnly: true, endpointHost: "alamin-security-isolated-20261230.alamingazi533.workers.dev", tests: {} };

  // 1) Sequential exact boundary: 3 allowed, the 4th denied.
  const sequentialIdentity = "f1209-sequential-" + f1209Uuid_();
  const sequential = [];
  for (let i = 0; i < 4; i++) {
    const payload = f1209Payload_([
      f1209Entry_("registration_identity", sequentialIdentity, secret)
    ], secret);
    sequential.push(f1209Post_(config, payload).status);
  }
  report.tests.sequentialBoundary = {
    expected: [200, 200, 200, 429],
    actual: sequential,
    pass: JSON.stringify(sequential) === JSON.stringify([200, 200, 200, 429])
  };

  // 2) Concurrent exact boundary: one synthetic bucket, 12 independent requests.
  const concurrentIdentity = "f1209-concurrent-" + f1209Uuid_();
  const concurrentRequests = [];
  for (let j = 0; j < 12; j++) {
    const payload = f1209Payload_([
      f1209Entry_("registration_identity", concurrentIdentity, secret)
    ], secret);
    concurrentRequests.push(f1209Options_(config, payload));
  }
  let concurrentStatuses = [];
  try {
    concurrentStatuses = UrlFetchApp.fetchAll(concurrentRequests).map(function (r) {
      return r.getResponseCode();
    }).sort(function (a, b) { return a - b; });
  } catch (err) {
    concurrentStatuses = ["FETCH_ALL_ERROR"];
  }
  const concurrentAllowed = concurrentStatuses.filter(function (x) { return x === 200; }).length;
  const concurrentLimited = concurrentStatuses.filter(function (x) { return x === 429; }).length;
  report.tests.concurrentBoundary = {
    expectedAllowed: 3,
    expectedLimited: 9,
    actualAllowed: concurrentAllowed,
    actualLimited: concurrentLimited,
    statuses: concurrentStatuses,
    pass: concurrentAllowed === 3 && concurrentLimited === 9
  };

  // 3) Replaying the exact same signed request must not consume twice.
  const replayIdentity = "f1209-replay-" + f1209Uuid_();
  const replayPayload = f1209Payload_([
    f1209Entry_("registration_identity", replayIdentity, secret)
  ], secret);
  const replayFirst = f1209Post_(config, replayPayload).status;
  const replaySecond = f1209Post_(config, replayPayload).status;
  report.tests.replayRejection = {
    expected: [200, 409],
    actual: [replayFirst, replaySecond],
    pass: replayFirst === 200 && replaySecond === 409
  };

  // 4) Atomic two-policy batch: a full identity bucket must not partially
  // consume the registration_global bucket in the same rejected batch.
  const atomicIdentity = "f1209-atomic-" + f1209Uuid_();
  const fullIdentityBucket = f1209Bucket_("registration_identity", atomicIdentity, secret);
  const globalBucket = f1209Bucket_("registration_global", atomicIdentity, secret);
  const fillStatuses = [];
  for (let k = 0; k < 3; k++) {
    fillStatuses.push(f1209Post_(config, f1209Payload_([{
      policyId: "registration_identity",
      bucketKey: fullIdentityBucket,
      requestId: f1209Uuid_()
    }], secret)).status);
  }
  const deniedBatch = f1209Payload_([
    { policyId: "registration_global", bucketKey: globalBucket, requestId: f1209Uuid_() },
    { policyId: "registration_identity", bucketKey: fullIdentityBucket, requestId: f1209Uuid_() }
  ], secret);
  const deniedBatchStatus = f1209Post_(config, deniedBatch).status;
  const globalAfterDeniedBatch = f1209ParseBody_(f1209Post_(config, f1209Payload_([
    { policyId: "registration_global", bucketKey: globalBucket, requestId: f1209Uuid_() }
  ], secret)).body);
  report.tests.atomicBatch = {
    fillStatuses: fillStatuses,
    deniedBatchStatus: deniedBatchStatus,
    globalRemainingAfterDeniedBatch: globalAfterDeniedBatch.remaining,
    expectedFill: [200, 200, 200],
    expectedDeniedBatch: 429,
    expectedGlobalRemaining: 59,
    pass: JSON.stringify(fillStatuses) === JSON.stringify([200, 200, 200]) &&
      deniedBatchStatus === 429 && globalAfterDeniedBatch.remaining === 59
  };

  // 5) Invalid MAC must be rejected before the Durable Object is reached.
  const invalidMacIdentity = "f1209-invalid-mac-" + f1209Uuid_();
  const invalidMacPayload = f1209Payload_([
    f1209Entry_("registration_identity", invalidMacIdentity, secret)
  ], secret);
  invalidMacPayload.signature = "0".repeat(64);
  const invalidMacStatus = f1209Post_(config, invalidMacPayload).status;
  report.tests.invalidMac = {
    expected: 401,
    actual: invalidMacStatus,
    pass: invalidMacStatus === 401
  };

  report.pass = Object.keys(report.tests).every(function (key) {
    return report.tests[key].pass === true;
  });
  console.log("F1209_ISOLATED_COUNTER_RESULT: " + JSON.stringify(report));
  return report;
}


/**
 * F-1195 runtime guard checks for the same isolated receiver:
 * - direct unsigned askQuestion POST is rejected by Apps Script
 * - a nonce reserved through the isolated Worker can be consumed once only
 *
 * The receiver's test-only sentinel POST is already exercised by the
 * repository's F-1195 integration workflow. This function adds the two
 * runtime checks that workflow does not cover.
 */
function runF1195IsolatedGuardSuite() {
  const config = f1209TestConfig_();
  const props = PropertiesService.getScriptProperties();
  const consumeUrl = String(props.getProperty("EDGE_QUESTION_CONSUME_URL") || "");
  const hostMatch = /^https:\/\/(alamin-security-isolated-20261230\.alamingazi533\.workers\.dev)\/internal\/consume-question$/.exec(consumeUrl);
  if (!hostMatch) throw new Error("F1195_TEST_CONSUME_URL_NOT_ISOLATED");

  // Direct unsigned Apps Script call must never reach an application handler.
  const selfUrl = String(ScriptApp.getService().getUrl() || "");
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(selfUrl)) {
    throw new Error("F1195_TEST_WEB_APP_URL_UNAVAILABLE");
  }
  const directResponse = UrlFetchApp.fetch(selfUrl, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify({ action: "askQuestion", question: "isolated-security-test-only" }),
    muteHttpExceptions: true,
    followRedirects: true
  });
  const directBody = f1209ParseBody_(directResponse.getContentText());
  const directPass = directBody.success === false && directBody.error === "edge_auth_required";

  // Reserve a fresh synthetic nonce on the isolated Worker, then ask the
  // existing receiver helper to consume it twice. Only the first may succeed.
  const secret = config.secret;
  const timestamp = String(Date.now());
  const visitor = f1209Hmac_("f1195-isolated-test-visitor:" + f1209Uuid_(), secret);
  const nonce = f1209Uuid_();
  const reserveCanonical = timestamp + "\nreserve\n" + visitor + "\n" + nonce;
  const reservePayload = {
    timestamp: timestamp,
    visitor: visitor,
    nonce: nonce,
    signature: f1209Hmac_(reserveCanonical, secret)
  };
  const reserveResponse = UrlFetchApp.fetch(
    "https://alamin-security-isolated-20261230.alamingazi533.workers.dev/internal/test-reserve-question",
    {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify(reservePayload),
      muteHttpExceptions: true,
      followRedirects: false
    }
  );
  const reserveBody = f1209ParseBody_(reserveResponse.getContentText());
  const reserved = reserveResponse.getResponseCode() === 200 && reserveBody.allowed === true;
  let firstConsume = false;
  let replayConsume = false;
  if (reserved) {
    firstConsume = consumeQuestionNonceDurably_(timestamp, nonce);
    replayConsume = consumeQuestionNonceDurably_(timestamp, nonce);
  }
  const replayPass = reserved && firstConsume === true && replayConsume === false;

  const report = {
    testOnly: true,
    directUnsignedAskQuestion: {
      expectedError: "edge_auth_required",
      actualError: directBody.error || null,
      pass: directPass
    },
    durableNonceReplay: {
      reservationStatus: reserveResponse.getResponseCode(),
      reserved: reserved,
      firstConsume: firstConsume,
      replayConsume: replayConsume,
      pass: replayPass
    }
  };
  report.pass = directPass && replayPass;
  console.log("F1195_ISOLATED_GUARD_RESULT: " + JSON.stringify(report));
  return report;
}

/**
 * Single entry point for the combined isolated runtime batch.
 * Run this once after adding the file to the existing isolated receiver project.
 */
function runIsolatedF1195F1209Suite() {
  const f1195 = runF1195IsolatedGuardSuite();
  const f1209 = runF1209IsolatedCounterSuite();
  const report = {
    testOnly: true,
    f1195: f1195,
    f1209: f1209,
    pass: f1195.pass === true && f1209.pass === true
  };
  console.log("ISOLATED_F1195_F1209_BATCH_RESULT: " + JSON.stringify(report));
  return report;
}
