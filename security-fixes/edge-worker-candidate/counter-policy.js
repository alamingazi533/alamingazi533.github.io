/**
 * F-1209 fixed policy registry — candidate specification.
 *
 * Imported by worker.js and paired with the Apps Script Durable Counter bridge.
 * Never accept limit,
 * window, policy ID, or fail-open/fail-closed behavior from a browser request.
 *
 * Keys are policy identifiers only. The Apps Script caller must derive the
 * opaque bucket key with its server-held HMAC secret; raw identifiers must
 * never cross the bridge or be persisted by the Durable Object.
 */
export const COUNTER_POLICIES = Object.freeze({
  captcha_issue:              { limit: 120, windowSeconds: 60,  failClosed: true,  priority: "high" },
  registration_global:        { limit: 60,  windowSeconds: 3600,failClosed: true,  priority: "high" },
  registration_identity:      { limit: 3,   windowSeconds: 600, failClosed: true,  priority: "high" },
  receipt_global:             { limit: 60,  windowSeconds: 3600,failClosed: true,  priority: "high" },
  receipt_application:        { limit: 5,   windowSeconds: 3600,failClosed: true,  priority: "high" },
  admin_password_failure:     { limit: 10,  windowSeconds: 900, failClosed: true,  priority: "critical" },
  totp_failure:               { limit: 5,   windowSeconds: 600, failClosed: true,  priority: "critical" },
  password_reset_send:        { limit: 5,   windowSeconds: 3600,failClosed: true,  priority: "critical" },
  review:                     { limit: 10,  windowSeconds: 3600,failClosed: false, priority: "medium" },
  review_mail:                { limit: 10,  windowSeconds: 3600,failClosed: true,  priority: "medium" },
  post_view:                  { limit: 200, windowSeconds: 60,  failClosed: false, priority: "low" },
  post_click:                 { limit: 200, windowSeconds: 60,  failClosed: false, priority: "low" },
  reader_question:            { limit: 15,  windowSeconds: 3600,failClosed: true,  priority: "high" },
  question_mail:              { limit: 5,   windowSeconds: 3600,failClosed: true,  priority: "medium" },
  comment:                    { limit: 30,  windowSeconds: 600, failClosed: true,  priority: "high" },
  comment_mail:               { limit: 10,  windowSeconds: 3600,failClosed: true,  priority: "medium" },
  applicant_mail:             { limit: 30,  windowSeconds: 3600,failClosed: true,  priority: "medium" },
  status_lookup:              { limit: 10,  windowSeconds: 60,  failClosed: true,  priority: "high" },
  subscription_confirmation:  { limit: 12,  windowSeconds: 60,  failClosed: true,  priority: "high" },
  subscribe:                  { limit: 30,  windowSeconds: 3600,failClosed: true,  priority: "medium" },
  visit:                      { limit: 150, windowSeconds: 60,  failClosed: false, priority: "low" },
  visit_duration:             { limit: 8,   windowSeconds: 60,  failClosed: true,  priority: "medium" },
  search_report_refresh:      { limit: 1,   windowSeconds: 600, failClosed: true,  priority: "medium" }
});

/**
 * Security contract for the eventual Worker bridge:
 * 1. Caller supplies only policyId + opaque bucketKey + nonce + timestamp + MAC.
 * 2. Worker resolves policyId against this registry; unknown IDs reject.
 * 3. Worker computes/verifies HMAC over canonical serialized fields.
 * 4. DO receives the resolved numeric policy values from trusted Worker code.
 * 5. DO atomically appends an event only when count < limit.
 * 6. A missing DO binding or storage error returns unavailable; never fallback
 *    to CacheService for policies marked failClosed.
 *
 * IMPORTANT: values above are transcribed from the candidate source call sites
 * where explicit values exist. TOTP/password-reset values must be re-confirmed
 * against their complete handler semantics before migration. This registry is
 * This registry is imported by worker.js. Apps Script sends only policy IDs,
 * HMAC-pseudonymized bucket keys, request IDs, timestamp, and request MAC; the
 * Worker resolves the fixed numeric policy values before calling the Durable Object.
 */
