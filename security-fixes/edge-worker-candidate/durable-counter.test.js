import test from "node:test";
import assert from "node:assert/strict";
import { AtomicRateCounter } from "./durable-counter.js";

function makeState() {
  const events = [];
  let queue = Promise.resolve();
  let alarm = null;
  let alarmWrites = 0;
  const sql = {
    exec(statement, ...args) {
      if (statement.startsWith("CREATE TABLE") || statement.startsWith("CREATE INDEX")) return { toArray: () => [] };
      if (statement.startsWith("DELETE FROM rate_counter_events")) {
        for (let i = events.length - 1; i >= 0; i--) if (events[i].created_at <= args[0]) events.splice(i, 1);
        return { toArray: () => [] };
      }
      if (statement.startsWith("SELECT request_id FROM rate_counter_events")) {
        return { toArray: () => events.filter(x => x.policy_id === args[0] && x.request_id === args[1]).map(x => ({ request_id: x.request_id })) };
      }
      if (statement.startsWith("SELECT COUNT(*) AS count FROM rate_counter_events WHERE")) {
        return { toArray: () => [{ count: events.filter(x => x.policy_id === args[0] && x.bucket_key === args[1] && x.created_at > args[2]).length }] };
      }
      if (statement.startsWith("SELECT COUNT(*) AS count FROM rate_counter_events")) {
        return { toArray: () => [{ count: events.length }] };
      }
      if (statement.startsWith("INSERT INTO rate_counter_events")) {
        if (events.some(x => x.policy_id === args[0] && x.request_id === args[2])) throw new Error("duplicate_request");
        events.push({ policy_id: args[0], bucket_key: args[1], request_id: args[2], created_at: args[3] });
        return { toArray: () => [] };
      }
      throw new Error("unexpected_sql: " + statement);
    }
  };
  return {
    events,
    blockConcurrencyWhile(fn) { const next = queue.then(fn); queue = next.catch(() => {}); return next; },
    storage: {
      sql,
      transactionSync(fn) {
        const snapshot = events.map(item => ({ ...item }));
        try { return fn(); }
        catch (error) {
          events.splice(0, events.length, ...snapshot);
          throw error;
        }
      },
      async getAlarm() { return alarm; },
      async setAlarm(value) { alarm = value; alarmWrites++; }
    },
    get alarmWrites() { return alarmWrites; }
  };
}
const body = (requestId, overrides = {}) => ({
  action: "consume", policyId: "registration_global", bucketKey: "a".repeat(64),
  requestId, limit: 3, windowSeconds: 3600, ...overrides
});
const call = (counter, payload) => counter.fetch(new Request("https://counter.internal/consume", {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload)
}));

test("atomic counter enforces the configured limit under concurrent requests", async () => {
  const state = makeState();
  const counter = new AtomicRateCounter(state);
  const results = await Promise.all(Array.from({ length: 12 }, (_, i) =>
    call(counter, body((i + 1).toString(16).padStart(32, "0")))
  ));
  assert.equal(results.filter(x => x.status === 200).length, 3);
  assert.equal(results.filter(x => x.status === 429).length, 9);
  assert.equal(state.events.length, 3);
  assert.equal(state.alarmWrites, 1);
});

test("counter isolates policy and opaque bucket keys", async () => {
  const counter = new AtomicRateCounter(makeState());
  for (let i = 1; i <= 3; i++) assert.equal((await call(counter, body(i.toString(16).padStart(32, "0")))).status, 200);
  assert.equal((await call(counter, body("f".repeat(32)))).status, 429);
  assert.equal((await call(counter, body("e".repeat(32), { bucketKey: "b".repeat(64) }))).status, 200);
  assert.equal((await call(counter, body("d".repeat(32), { policyId: "receipt_global" }))).status, 200);
});

test("counter rejects replayed request IDs and malformed/untrusted policy values", async () => {
  const counter = new AtomicRateCounter(makeState());
  const requestId = "c".repeat(32);
  assert.equal((await call(counter, body(requestId))).status, 200);
  assert.equal((await call(counter, body(requestId))).status, 409);
  assert.equal((await call(counter, body("d".repeat(32), { limit: 0 }))).status, 400);
  assert.equal((await call(counter, body("e".repeat(32), { bucketKey: "raw-email@example.com" }))).status, 400);
  assert.equal((await call(counter, body("f".repeat(32), { policyId: "../admin" }))).status, 400);
});

test("counter fails closed when storage is unavailable", async () => {
  const state = makeState();
  state.storage.sql.exec = () => { throw new Error("storage unavailable"); };
  const counter = new AtomicRateCounter(state);
  assert.equal((await call(counter, body("1".repeat(32)))).status, 503);
});
