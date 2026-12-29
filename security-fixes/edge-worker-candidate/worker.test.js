import test from "node:test";
import assert from "node:assert/strict";
import { hmacHex, safeEqual, validateDestination, sha256Hex } from "./worker.js";

test("destination validation allows ordinary public HTTP(S) hostnames", () => {
  assert.equal(validateDestination("https://example.com/path").ok, true);
  assert.equal(validateDestination("http://example.org:80/").ok, true);
});

test("destination validation rejects non-web schemes, credentials and unusual ports", () => {
  for (const url of ["file:///etc/passwd", "ftp://example.com", "https://user:pass@example.com", "https://example.com:8443"]) {
    assert.equal(validateDestination(url).ok, false, url);
  }
});

test("destination validation rejects literal, abbreviated and local destinations", () => {
  for (const url of [
    "http://127.0.0.1", "http://10.0.0.1", "http://127.1",
    "http://2130706433", "http://0x7f000001", "http://localhost",
    "http://a.local", "http://metadata.google.internal", "http://[::1]"
  ]) assert.equal(validateDestination(url).ok, false, url);
});

test("HMAC signature is stable and compared safely", async () => {
  const sig = await hmacHex("test-only-secret", "timestamp\nvisitor\nbodyhash");
  assert.equal(sig.length, 64);
  assert.equal(safeEqual(sig, sig), true);
  assert.equal(safeEqual(sig, "0".repeat(64)), false);
  assert.equal(safeEqual(sig, "short"), false);
});

test("body hashing changes when request content changes", async () => {
  assert.notEqual(await sha256Hex('{"action":"askQuestion"}'), await sha256Hex('{"action":"askQuestion","question":"different"}'));
});
