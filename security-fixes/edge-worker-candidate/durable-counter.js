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
    this.alarmSetup = null;
    // Register the input gate synchronously during construction. Deferring
    // blockConcurrencyWhile() to a microtask can let test/runtime events arrive
    // before the schema migration has been registered, causing missing-table
    // errors and a stuck eviction wait.
    this.ready = state.blockConcurrencyWhile(() => {
      state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS rate_counter_events (policy_id TEXT NOT NULL, bucket_key TEXT NOT NULL, request_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(policy_id, request_id))"
      );
      state.storage.sql.exec(
        "CREATE INDEX IF NOT EXISTS rate_counter_bucket_time ON rate_counter_events(policy_id, bucket_key, created_at)"
      );
    });
  }

  async fetch(request) {
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    let input;
    try { input = await request.json(); } catch (_) { return json({ error: "invalid_json" }, 400); }
    if (input?.action !== "consume" && input?.action !== "consumeBatch") return json({ error: "invalid_action" }, 400);
    const batch = input.action === "consumeBatch" ? input.requests : [{
      policyId: input.policyId, bucketKey: input.bucketKey, requestId: input.requestId,
      limit: input.limit, windowSeconds: input.windowSeconds
    }];
    if (!Array.isArray(batch) || batch.length < 1 || batch.length > 5) return json({ error: "invalid_counter_batch" }, 400);
    const seen = new Set();
    const items = batch.map(item => ({
      policyId: String(item?.policyId || ""), bucketKey: String(item?.bucketKey || ""),
      requestId: String(item?.requestId || ""), limit: Number(item?.limit),
      windowSeconds: Number(item?.windowSeconds)
    }));
    for (const item of items) {
      if (!/^[a-z][a-z0-9_]{1,63}$/.test(item.policyId) ||
          !/^[a-f0-9]{64}$/.test(item.bucketKey) ||
          !/^[a-f0-9]{32}$/.test(item.requestId) ||
          !Number.isSafeInteger(item.limit) || item.limit < 1 || item.limit > 10000 ||
          !Number.isSafeInteger(item.windowSeconds) || item.windowSeconds < 1 || item.windowSeconds > 86400 ||
          seen.has(item.policyId)) return json({ error: "invalid_counter_request" }, 400);
      seen.add(item.policyId);
    }
    items.sort((a, b) => a.policyId.localeCompare(b.policyId));

    try {
      await this.ready;
      // DO storage SQL statements are synchronous. Keep the quota check and
      // inserts in one uninterrupted turn; blockConcurrencyWhile is only for init.
      {
        const sql = this.state.storage.sql;
        const now = Date.now();
        const decisions = [];
        for (const item of items) {
          const cutoff = now - item.windowSeconds * 1000;
          sql.exec("DELETE FROM rate_counter_events WHERE policy_id = ? AND created_at <= ?", item.policyId, cutoff);
          const duplicate = sql.exec(
            "SELECT request_id FROM rate_counter_events WHERE policy_id = ? AND request_id = ?",
            item.policyId, item.requestId
          ).toArray();
          if (duplicate.length) return json({ error: "request_replayed" }, 409);
          const rows = sql.exec(
            "SELECT COUNT(*) AS count FROM rate_counter_events WHERE policy_id = ? AND bucket_key = ? AND created_at > ?",
            item.policyId, item.bucketKey, cutoff
          ).toArray();
          const count = Number(rows?.[0]?.count);
          if (!Number.isSafeInteger(count) || count < 0) return json({ error: "counter_state_unavailable" }, 503);
          if (count >= item.limit) return json({ allowed: false, deniedPolicy: item.policyId, remaining: 0 }, 429);
          decisions.push({ ...item, count });
        }
        // No awaits between quota checks and inserts: the synchronous SQL section
        // runs to completion in one DO turn before another request can interleave.
        this.state.storage.transactionSync(() => {
          for (const item of decisions) {
            sql.exec(
              "INSERT INTO rate_counter_events(policy_id, bucket_key, request_id, created_at) VALUES(?, ?, ?, ?)",
              item.policyId, item.bucketKey, item.requestId, now
            );
          }
        });
        // Coalesce concurrent alarm checks. The quota event is already committed;
        // an alarm API failure must not turn that committed consume into a 503,
        // which would make a client retry look like a failed request/replay.
        if (!this.alarmSetup) {
          this.alarmSetup = (async () => {
            if (await this.state.storage.getAlarm() === null) {
              const maxWindow = Math.max(...items.map(item => item.windowSeconds));
              await this.state.storage.setAlarm(now + maxWindow * 1000);
            }
          })().finally(() => { this.alarmSetup = null; });
        }
        try {
          await this.alarmSetup;
        } catch (alarmError) {
          console.error("rate_counter_alarm_schedule_failed", alarmError);
        }
        return json({ allowed: true, remaining: Math.min(...decisions.map(item => item.limit - item.count - 1)) });
      }
    } catch (_) {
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
