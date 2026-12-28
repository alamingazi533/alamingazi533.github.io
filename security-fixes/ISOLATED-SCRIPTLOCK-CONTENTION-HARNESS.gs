/**
 * ISOLATED ScriptLock contention harness.
 *
 * SAFETY: Run ONLY in a brand-new disposable Apps Script project.
 * Uses ScriptProperties, ScriptLock, Utilities.sleep, and one-shot time triggers.
 * Does not access Sheets, Drive, MailApp, UrlFetchApp, production URLs, or user data.
 *
 * Run:
 *   1) isolatedLockTestStartWave() once.
 *   2) Wait 15 seconds.
 *   3) isolatedLockTestCollect() and save the returned sanitized summary.
 *   4) isolatedLockTestCleanup() to remove only this harness's triggers/properties.
 *
 * If the result says NO_CONTENTION_OBSERVED_RETRY, trigger scheduling did not
 * produce measurable overlap; repeat once in the disposable project. Do not
 * call that result a pass for concurrency.
 */
var ISOLATED_LOCK_TEST_PREFIX_ = "ISOLATED_LOCK_TEST_";
var ISOLATED_LOCK_TEST_WORKER_PREFIX_ = "ISOLATED_LOCK_TEST_WORKER_";
var ISOLATED_LOCK_TEST_WORKERS_ = 12;
var ISOLATED_LOCK_TEST_HOLD_MS_ = 350;
var ISOLATED_LOCK_TEST_WAIT_MS_ = 20000;

function isolatedLockTestStartWave() {
  isolatedLockTestCleanup_();
  var props = PropertiesService.getScriptProperties();
  var runId = Utilities.getUuid();
  props.setProperty(ISOLATED_LOCK_TEST_PREFIX_ + "RUN_ID", runId);
  props.setProperty(ISOLATED_LOCK_TEST_PREFIX_ + "EXPECTED", String(ISOLATED_LOCK_TEST_WORKERS_));
  props.setProperty(ISOLATED_LOCK_TEST_PREFIX_ + "CREATED_AT", String(Date.now()));

  var created = 0;
  try {
    for (var i = 0; i < ISOLATED_LOCK_TEST_WORKERS_; i++) {
      ScriptApp.newTrigger("isolatedLockTestWorker_").timeBased().after(1000).create();
      created++;
    }
  } catch (err) {
    isolatedLockTestCleanup_();
    throw new Error("Could not create the complete isolated trigger wave (" + created +
      "/" + ISOLATED_LOCK_TEST_WORKERS_ + "): " + String(err && err.message || err).slice(0, 180));
  }
  return {
    status: "WAVE_SCHEDULED",
    runId: runId,
    expectedWorkers: ISOLATED_LOCK_TEST_WORKERS_,
    holdMsPerWorker: ISOLATED_LOCK_TEST_HOLD_MS_,
    waitTimeoutMs: ISOLATED_LOCK_TEST_WAIT_MS_,
    note: "Wait 15 seconds, then run isolatedLockTestCollect()."
  };
}

function isolatedLockTestWorker_(event) {
  var uid = String(event && event.triggerUid || Utilities.getUuid());
  var key = ISOLATED_LOCK_TEST_WORKER_PREFIX_ + uid;
  var props = PropertiesService.getScriptProperties();
  var runId = props.getProperty(ISOLATED_LOCK_TEST_PREFIX_ + "RUN_ID");
  if (!runId) {
    props.setProperty(key, JSON.stringify({ status: "NO_ACTIVE_RUN", triggerUid: uid }));
    return;
  }

  var started = Date.now();
  var lock = LockService.getScriptLock();
  var acquired = false;
  try {
    acquired = lock.tryLock(ISOLATED_LOCK_TEST_WAIT_MS_);
    var waitMs = Date.now() - started;
    if (!acquired) {
      props.setProperty(key, JSON.stringify({
        status: "LOCK_TIMEOUT", triggerUid: uid, runId: runId, waitMs: waitMs
      }));
      return;
    }

    var acquiredAt = Date.now();
    props.setProperty(key, JSON.stringify({
      status: "ACQUIRED_HOLDING", triggerUid: uid, runId: runId,
      waitMs: waitMs, acquiredAt: acquiredAt
    }));

    // Deliberately holds only the disposable project's ScriptLock to make
    // simultaneous trigger executions contend. No production operation runs.
    Utilities.sleep(ISOLATED_LOCK_TEST_HOLD_MS_);

    props.setProperty(key, JSON.stringify({
      status: "COMPLETED", triggerUid: uid, runId: runId,
      waitMs: waitMs, acquiredAt: acquiredAt,
      heldMs: Date.now() - acquiredAt
    }));
  } catch (err) {
    props.setProperty(key, JSON.stringify({
      status: "ERROR", triggerUid: uid, runId: runId,
      error: String(err && err.message || err).slice(0, 180),
      waitMs: Date.now() - started
    }));
  } finally {
    if (acquired) {
      try { lock.releaseLock(); } catch (releaseErr) {}
    }
  }
}

function isolatedLockTestCollect() {
  var props = PropertiesService.getScriptProperties();
  var runId = props.getProperty(ISOLATED_LOCK_TEST_PREFIX_ + "RUN_ID");
  var expected = Number(props.getProperty(ISOLATED_LOCK_TEST_PREFIX_ + "EXPECTED") || 0);
  if (!runId || !expected) {
    return { status: "NO_ACTIVE_RUN", instruction: "Run isolatedLockTestStartWave() first." };
  }

  var all = props.getProperties();
  var records = [];
  Object.keys(all).forEach(function(key) {
    if (key.indexOf(ISOLATED_LOCK_TEST_WORKER_PREFIX_) !== 0) return;
    try {
      var item = JSON.parse(all[key]);
      if (item && item.runId === runId) records.push(item);
    } catch (err) {}
  });

  var completed = records.filter(function(x) { return x.status === "COMPLETED"; });
  var timeouts = records.filter(function(x) { return x.status === "LOCK_TIMEOUT"; });
  var errors = records.filter(function(x) { return x.status === "ERROR"; });
  var waiting = records.filter(function(x) {
    return x.status === "ACQUIRED_HOLDING" || x.status === "NO_ACTIVE_RUN";
  });
  var waits = completed.concat(timeouts).map(function(x) { return Number(x.waitMs) || 0; });
  var totalWait = waits.reduce(function(sum, value) { return sum + value; }, 0);
  var maxWait = waits.length ? Math.max.apply(null, waits) : 0;
  var contended = waits.filter(function(value) { return value >= 50; }).length;
  var observed = completed.length + timeouts.length + errors.length;
  var status = observed < expected || waiting.length
    ? "INCOMPLETE_WAIT_AND_COLLECT_AGAIN"
    : (contended > 0 ? "CONTENTION_OBSERVED" : "NO_CONTENTION_OBSERVED_RETRY");

  return {
    status: status,
    runId: runId,
    expectedWorkers: expected,
    observedWorkers: observed,
    completedWorkers: completed.length,
    lockTimeouts: timeouts.length,
    errors: errors.length,
    contendedWorkersWaitAtLeast50ms: contended,
    totalLockWaitMs: totalWait,
    maxLockWaitMs: maxWait,
    averageLockWaitMs: waits.length ? Math.round(totalWait / waits.length) : 0,
    completedHoldMs: completed.map(function(x) { return Number(x.heldMs) || 0; }),
    note: status === "CONTENTION_OBSERVED"
      ? "Measured lock wait confirms that worker executions contended for the same project lock."
      : (status === "NO_CONTENTION_OBSERVED_RETRY"
        ? "All workers finished but measurable contention was not observed; repeat once. This is not a concurrency pass."
        : "Some workers are still pending or did not finish. Wait 10 more seconds and collect again.")
  };
}

function isolatedLockTestCleanup() {
  isolatedLockTestCleanup_();
  return { status: "CLEANED", removedHarnessTriggers: true, removedHarnessProperties: true };
}

function isolatedLockTestCleanup_() {
  ScriptApp.getProjectTriggers().forEach(function(trigger) {
    if (trigger.getHandlerFunction() === "isolatedLockTestWorker_") {
      ScriptApp.deleteTrigger(trigger);
    }
  });
  var props = PropertiesService.getScriptProperties();
  var all = props.getProperties();
  Object.keys(all).forEach(function(key) {
    if (key.indexOf(ISOLATED_LOCK_TEST_PREFIX_) === 0 ||
        key.indexOf(ISOLATED_LOCK_TEST_WORKER_PREFIX_) === 0) {
      props.deleteProperty(key);
    }
  });
}
