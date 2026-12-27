/**
 * ISOLATED TEST HARNESS ONLY.
 * Copy this file into a NEW, EMPTY Apps Script test project.
 * It has no doGet/doPost entry point and does not call Sheets, Drive, Gmail,
 * UrlFetchApp, production code, or production identifiers.
 *
 * Run functions manually from the Apps Script editor.
 */
const CAPTCHA_TEST_CONFIG_ = Object.freeze({
  cacheKey: "captcha_limiter_test_state_v1",
  limit: 120,
  windowMs: 60000,
  cacheTtlSeconds: 65,
  lockWaitMs: 3000,
  attemptsPerRun: 40
});

/**
 * Reserves one test slot. Mirrors the candidate's lock + rolling timestamp
 * algorithm, but uses a dedicated test-only cache key and never issues CAPTCHA.
 */
function captchaTestReserve_() {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    locked = lock.tryLock(CAPTCHA_TEST_CONFIG_.lockWaitMs);
    if (!locked) return "LOCK_TIMEOUT";
    const cache = CacheService.getScriptCache();
    const now = Date.now();
    const cutoff = now - CAPTCHA_TEST_CONFIG_.windowMs;
    const raw = cache.get(CAPTCHA_TEST_CONFIG_.cacheKey);
    let times = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(times)) return "INVALID_STATE";
    times = times.filter(function(t) {
      return typeof t === "number" && isFinite(t) && t > cutoff && t <= now;
    });
    if (times.length >= CAPTCHA_TEST_CONFIG_.limit) {
      cache.put(CAPTCHA_TEST_CONFIG_.cacheKey, JSON.stringify(times), CAPTCHA_TEST_CONFIG_.cacheTtlSeconds);
      return "LIMITED";
    }
    times.push(now);
    cache.put(CAPTCHA_TEST_CONFIG_.cacheKey, JSON.stringify(times), CAPTCHA_TEST_CONFIG_.cacheTtlSeconds);
    return "ALLOWED";
  } catch (err) {
    Logger.log("TEST HARNESS ERROR (details omitted): reservation failed closed.");
    return "ERROR_FAIL_CLOSED";
  } finally {
    if (locked) {
      try { lock.releaseLock(); } catch (releaseErr) {}
    }
  }
}

/** Clears only this harness's dedicated test cache key. */
function captchaLimiterTestReset() {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    locked = lock.tryLock(CAPTCHA_TEST_CONFIG_.lockWaitMs);
    if (!locked) throw new Error("Could not acquire test lock; retry later.");
    CacheService.getScriptCache().remove(CAPTCHA_TEST_CONFIG_.cacheKey);
    Logger.log("PASS: isolated test cache key reset.");
  } finally {
    if (locked) lock.releaseLock();
  }
}

/** Makes 125 sequential attempts; expected: 120 ALLOWED, 5 LIMITED. */
function captchaLimiterTestSequential() {
  const counts = {ALLOWED:0, LIMITED:0, LOCK_TIMEOUT:0, INVALID_STATE:0, ERROR_FAIL_CLOSED:0};
  for (let i = 0; i < CAPTCHA_TEST_CONFIG_.limit + 5; i++) {
    const result = captchaTestReserve_();
    counts[result] = (counts[result] || 0) + 1;
  }
  Logger.log("Sequential test counts: " + JSON.stringify(counts));
  const pass = counts.ALLOWED === CAPTCHA_TEST_CONFIG_.limit &&
    counts.LIMITED === 5 && counts.LOCK_TIMEOUT === 0 &&
    counts.INVALID_STATE === 0 && counts.ERROR_FAIL_CLOSED === 0;
  Logger.log(pass ? "PASS: expected 120 allowed and 5 limited." : "FAIL: counts differ from expected.");
  return counts;
}

/**
 * Run this function from multiple editor executions close together.
 * Each execution attempts 40 reservations. Reset first. Aggregate the logs
 * from every execution; with 3 concurrent runs, expect 120 total accepted
 * reservations if no cache eviction or lock timeout occurs.
 */
function captchaLimiterTestConcurrentBatch() {
  const counts = {ALLOWED:0, LIMITED:0, LOCK_TIMEOUT:0, INVALID_STATE:0, ERROR_FAIL_CLOSED:0};
  for (let i = 0; i < CAPTCHA_TEST_CONFIG_.attemptsPerRun; i++) {
    const result = captchaTestReserve_();
    counts[result] = (counts[result] || 0) + 1;
  }
  Logger.log("Concurrent batch counts: " + JSON.stringify(counts));
  return counts;
}

/** Reports the current retained test-state count without changing it. */
function captchaLimiterTestInspectState() {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    locked = lock.tryLock(CAPTCHA_TEST_CONFIG_.lockWaitMs);
    if (!locked) throw new Error("Could not acquire test lock; retry later.");
    const raw = CacheService.getScriptCache().get(CAPTCHA_TEST_CONFIG_.cacheKey);
    const times = raw ? JSON.parse(raw) : [];
    const cutoff = Date.now() - CAPTCHA_TEST_CONFIG_.windowMs;
    const active = Array.isArray(times) ? times.filter(function(t) {
      return typeof t === "number" && isFinite(t) && t > cutoff && t <= Date.now();
    }) : [];
    Logger.log("Retained active test reservations: " + active.length);
    return active.length;
  } finally {
    if (locked) lock.releaseLock();
  }
}
