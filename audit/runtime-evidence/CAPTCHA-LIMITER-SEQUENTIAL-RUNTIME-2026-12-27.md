# CAPTCHA limiter isolated sequential runtime evidence

Date reported: 2026-12-27  
Repository: `alamingazi533/alamingazi533.github.io`  
PR: #226  
Branch: `audit/final-remediation-batch-2026-12-27`  
PR head observed when recording: `f3d95fccc6542b8f8cf233d4f447ecced3f82c11`

## Test environment and scope

The user ran the standalone `CAPTCHA-Limiter-Test-Harness.gs` in a newly created, separate Google Apps Script project. The harness uses its own dedicated ScriptCache key and ScriptLock. It does not call production code, Sheets, Drive, Gmail, UrlFetchApp, or production identifiers.

This is an observed Apps Script runtime result for the harness's **sequential** rolling-window reservation algorithm. It is not a runtime test of the complete candidate V6 project or the production web app.

## Observed execution log

```
4:12:35 PM  Notice  Execution started
4:13:01 PM  Info    Sequential test counts: {"ALLOWED":120,"LIMITED":5,"LOCK_TIMEOUT":0,"INVALID_STATE":0,"ERROR_FAIL_CLOSED":0}
4:13:01 PM  Info    PASS: expected 120 allowed and 5 limited.
4:13:01 PM  Notice  Execution completed
```

The preceding reset execution also completed with:

```
PASS: isolated test cache key reset.
Execution completed
```

## Result

| Check | Observed | Result |
|---|---:|---|
| ALLOWED | 120 | PASS |
| LIMITED | 5 | PASS |
| LOCK_TIMEOUT | 0 | PASS |
| INVALID_STATE | 0 | PASS |
| ERROR_FAIL_CLOSED | 0 | PASS |
| Execution completed | Yes | PASS |

**Overall: PASS for the isolated sequential harness test.**

## Remaining limits

- Concurrent multi-execution behavior has not yet been tested.
- CacheService early eviction has not been tested and remains a platform limitation.
- This does not close the project-wide ScriptLock contention WARN (F-1210).
- This does not establish a durable quota or production readiness.
- The complete candidate Apps Script, Sheets, Drive, trigger, and browser regression suite remains untested.
- PR #226 remains Draft and unmerged; no production deployment or live data was changed by this test.
