import { env } from "cloudflare:workers";
import {
  evictDurableObject,
  runDurableObjectAlarm,
  runInDurableObject
} from "cloudflare:test";
import { describe, expect, it } from "vitest";

const bucket = "f".repeat(64);
const requestId = () => crypto.randomUUID().replaceAll("-", "").toLowerCase();

function counterStub(label) {
  const id = env.RATE_COUNTER.idFromName("f1209-vitest-" + label + "-" + crypto.randomUUID());
  return env.RATE_COUNTER.get(id);
}

async function consume(stub, id, limit = 2) {
  const response = await stub.fetch("https://counter.test/consume", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      action: "consume",
      policyId: "registration_global",
      bucketKey: bucket,
      requestId: id,
      limit,
      windowSeconds: 3600
    })
  });
  // Fully consume the response body so the request is drained before graceful
  // eviction; the test helper waits for in-flight requests to finish.
  await response.arrayBuffer();
  return response;
}

describe("F-1209 SQLite Durable Object lifecycle", () => {
  it("preserves quota and replay state after deterministic instance eviction", async () => {
    const stub = counterStub("eviction");
    const firstId = requestId();
    const secondId = requestId();

    expect((await consume(stub, firstId)).status).toBe(200);
    expect((await consume(stub, secondId)).status).toBe(200);

    // Alarm scheduling is covered independently below. Remove the pending
    // alarm here so graceful eviction measures request draining and SQLite
    // reconstruction only, not an unrelated scheduled-alarm lifecycle.
    await runInDurableObject(stub, async (_instance, state) => {
      await state.storage.deleteAlarm();
    });

    // This tears down the running instance only; SQLite storage is retained.
    await evictDurableObject(stub);

    // First request ID remains consumed after the class instance is reconstructed.
    expect((await consume(stub, firstId)).status).toBe(409);

    // Existing quota rows also survive reconstruction, so the limit still applies.
    expect((await consume(stub, requestId())).status).toBe(429);

    const rows = await runInDurableObject(stub, (_instance, state) =>
      state.storage.sql.exec(
        "SELECT COUNT(*) AS count FROM rate_counter_events WHERE policy_id = ? AND bucket_key = ?",
        "registration_global",
        bucket
      ).toArray()
    );
    expect(Number(rows[0]?.count)).toBe(2);
  });

  it("runs the alarm and removes events older than the retention window", async () => {
    const stub = counterStub("alarm");
    const oldRequestId = requestId();

    await runInDurableObject(stub, async (_instance, state) => {
      state.storage.sql.exec(
        "INSERT INTO rate_counter_events(policy_id, bucket_key, request_id, created_at) VALUES(?, ?, ?, ?)",
        "registration_global",
        bucket,
        oldRequestId,
        Date.now() - (25 * 60 * 60 * 1000)
      );
      await state.storage.setAlarm(Date.now() + 60_000);
    });

    expect(await runDurableObjectAlarm(stub)).toBe(true);

    const rows = await runInDurableObject(stub, (_instance, state) =>
      state.storage.sql.exec(
        "SELECT COUNT(*) AS count FROM rate_counter_events WHERE request_id = ?",
        oldRequestId
      ).toArray()
    );
    expect(Number(rows[0]?.count)).toBe(0);
    expect(await runDurableObjectAlarm(stub)).toBe(false);
  });
});
