/**
 * F-1209 atomic Durable Object counter candidate.
 * Internal binding only: never expose this class directly to browsers.
 * The trusted Worker must authenticate callers and resolve fixed policy values
 * before invoking this object. Bucket keys must be HMAC-pseudonymized.
 */
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});

export class AtomicRateCounter {
  constructor(state) {
    this.state = state;
    this.ready = Promise.resolve().then(() => state.blockConcurrencyWhile(() => {
      state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS rate_counter_events (policy_id TEXT NOT NULL, bucket_key TEXT NOT NULL, request_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(policy_id, request_id))"
      );
      state.storage.sql.exec(
        "CREATE INDEX IF NOT EXISTS rate_counter_bucket_time ON rate_counter_events(policy_id, bucket_key, created_at)"
      );
    }));
  }

  async fetch(request) {
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    let input;
    try { input = await request.json(); } catch (_) { return json({ error: "invalid_json" }, 400); }
    if (input?.action !== "consume") return json({ error: "invalid_action" }, 400);

    const policyId = String(input.policyId || "");
    const bucketKey = String(input.bucketKey || "");
    const requestId = String(input.requestId || "");
    const limit = Number(input.limit);
    const windowSeconds = Number(input.windowSeconds);
    if (!/^[a-z][a-z0-9_]{1,63}$/.test(policyId) ||
        !/^[a-f0-9]{64}$/.test(bucketKey) ||
        !/^[a-f0-9]{32}$/.test(requestId) ||
        !Number.isSafeInteger(limit) || limit < 1 || limit > 10000 ||
        !Number.isSafeInteger(windowSeconds) || windowSeconds < 1 || windowSeconds > 86400) {
      return json({ error: "invalid_counter_request" }, 400);
    }

    try {
      await this.ready;
      return await this.state.blockConcurrencyWhile(async () => {
        const sql = this.state.storage.sql;
        const now = Date.now();
        const cutoff = now - windowSeconds * 1000;
        sql.exec("DELETE FROM rate_counter_events WHERE policy_id = ? AND created_at <= ?", policyId, cutoff);
        const duplicate = sql.exec(
          "SELECT request_id FROM rate_counter_events WHERE policy_id = ? AND request_id = ?",
          policyId, requestId
        ).toArray();
        if (duplicate.length) return json({ error: "request_replayed" }, 409);
        const rows = sql.exec(
          "SELECT COUNT(*) AS count FROM rate_counter_events WHERE policy_id = ? AND bucket_key = ? AND created_at > ?",
          policyId, bucketKey, cutoff
        ).toArray();
        const count = Number(rows?.[0]?.count);
        if (!Number.isSafeInteger(count) || count < 0) {
          return json({ error: "counter_state_unavailable" }, 503);
        }
        if (count >= limit) {
          return json({ allowed: false, remaining: 0, retryAfterSeconds: windowSeconds }, 429);
        }
        sql.exec(
          "INSERT INTO rate_counter_events(policy_id, bucket_key, request_id, created_at) VALUES(?, ?, ?, ?)",
          policyId, bucketKey, requestId, now
        );
        if (await this.state.storage.getAlarm() === null) {
          await this.state.storage.setAlarm(now + windowSeconds * 1000);
        }
        return json({ allowed: true, remaining: limit - count - 1 });
      });
    } catch (_) {
      // Never fall back to CacheService or allow traffic on storage errors.
      return json({ error: "counter_state_unavailable" }, 503);
    }
  }

  async alarm() {
    const now = Date.now();
    this.state.storage.sql.exec("DELETE FROM rate_counter_events WHERE created_at <= ?", now - 86400000);
    const rows = this.state.storage.sql.exec("SELECT COUNT(*) AS count FROM rate_counter_events").toArray();
    if (Number(rows?.[0]?.count) > 0) await this.state.storage.setAlarm(now + 3600000);
  }
}
