> **2026-12-31 candidate-source reconciliation (read before using anything below):** The older helper names and Script Property names in this historical patch are not the current V6 candidate contract. The source of truth is `security-fixes/Candidate-V6-CAPTCHA-rate-limit.gs`, tested by `security-fixes/edge-worker-candidate/apps-script-question-envelope.test.js`. Its current edge properties are exactly:
> - `EDGE_HMAC_SECRET`
> - `EDGE_QUESTION_URL` (Worker `/api/question`)
> - `EDGE_QUESTION_CONSUME_URL` (Worker `/internal/consume-question`)
> - `EDGE_CAPTCHA_CONSUME_URL` (Worker `/internal/consume-captcha`)
> - `EDGE_RATE_COUNTER_URL` (Worker `/internal/rate-counter`)
>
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

## 2. Legacy snippets intentionally withdrawn

The historical HMAC, nonce, CAPTCHA, and egress code that previously appeared in this document has been removed because it belongs to a different revision and must not be copied into V6.

For the current V6 implementation, the only source of truth is:

- `security-fixes/Candidate-V6-CAPTCHA-rate-limit.gs`
- `security-fixes/edge-worker-candidate/apps-script-question-envelope.test.js`

The five Script Properties listed above are the complete current edge-bridge property contract. Do not add `EDGE_EGRESS_URL` or `EDGE_CONSUME_URL`. Egress remains disabled. No Apps Script code is authorized for production use by this document.

Before any isolated runtime test, verify the exact source revision and property names against the V6 source. Do not mix snippets from older revisions.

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
