/**
 * ISOLATED CacheService characterization harness.
 *
 * Run ONLY in a brand-new disposable Apps Script project.
 * Uses a unique namespaced ScriptProperties key and ScriptCache key only.
 * No Sheets, Drive, MailApp, UrlFetchApp, triggers, production URLs or user data.
 *
 * Run isolatedCacheCharacterization() once, then run it again in a separate
 * execution. Compare the returned run IDs and persistence observations.
 * Run isolatedCacheCleanup() when finished; it removes only this harness key.
 *
 * IMPORTANT: this does NOT force Google's platform eviction policy. It tests
 * cache miss/reset behavior, expiry handling, and the durable-property
 * comparison. A simulated cache miss is not proof of a real early eviction.
 */
var ISOLATED_CACHE_PREFIX_ = "ISOLATED_CACHE_CHARACTERIZATION_";
var ISOLATED_CACHE_TTL_SECONDS_ = 21600;

function isolatedCacheCharacterization() {
  var props = PropertiesService.getScriptProperties();
  var cache = CacheService.getScriptCache();
  var runId = Utilities.getUuid();
  var key = ISOLATED_CACHE_PREFIX_ + "STATE";
  var priorRaw = props.getProperty(key);
  var prior = null;
  try { prior = priorRaw ? JSON.parse(priorRaw) : null; } catch (err) {}

  var cacheBefore = cache.get(key);
  var started = Date.now();
  var payload = JSON.stringify({
    runId: runId,
    createdAt: started,
    marker: "SYNTHETIC_ONLY"
  });

  var propertyWriteStart = Date.now();
  props.setProperty(key, payload);
  var propertyWriteMs = Date.now() - propertyWriteStart;

  var cacheWriteStart = Date.now();
  cache.put(key, payload, ISOLATED_CACHE_TTL_SECONDS_);
  var cacheWriteMs = Date.now() - cacheWriteStart;

  var propertyReadStart = Date.now();
  var propertyAfterWrite = props.getProperty(key);
  var propertyReadMs = Date.now() - propertyReadStart;

  var cacheReadStart = Date.now();
  var cacheAfterWrite = cache.get(key);
  var cacheReadMs = Date.now() - cacheReadStart;

  var cacheMatches = cacheAfterWrite === payload;
  var propertyMatches = propertyAfterWrite === payload;

  // Deliberately remove only this test's cache entry to model a cache miss.
  // The ScriptProperties copy must remain available after the simulated miss.
  cache.remove(key);
  var cacheAfterSimulatedMiss = cache.get(key);
  var propertyAfterSimulatedMiss = props.getProperty(key);

  return {
    status: propertyMatches && cacheMatches && cacheAfterSimulatedMiss === null &&
      propertyAfterSimulatedMiss === payload ? "PASS_SIMULATED_MISS_ONLY" : "FAIL",
    runId: runId,
    previousRunId: prior && prior.runId || null,
    cacheHadPriorValue: cacheBefore !== null,
    propertyHadPriorValue: !!priorRaw,
    cacheWriteReadMatched: cacheMatches,
    propertyWriteReadMatched: propertyMatches,
    cacheMissingAfterSimulatedRemoval: cacheAfterSimulatedMiss === null,
    propertySurvivedSimulatedCacheMiss: propertyAfterSimulatedMiss === payload,
    timingsMs: {
      propertyWrite: propertyWriteMs,
      cacheWrite: cacheWriteMs,
      propertyRead: propertyReadMs,
      cacheRead: cacheReadMs
    },
    caveat: "Simulated cache miss only; platform early eviction and production quota safety remain untested."
  };
}

function isolatedCacheCleanup() {
  var key = ISOLATED_CACHE_PREFIX_ + "STATE";
  PropertiesService.getScriptProperties().deleteProperty(key);
  CacheService.getScriptCache().remove(key);
  return { status: "CLEANED", removedOnlyHarnessKey: true };
}
