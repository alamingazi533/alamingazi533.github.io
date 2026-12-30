#!/usr/bin/env node
/**
 * F-1210 disposable post-counter concurrency contract test.
 *
 * This deliberately tests an in-memory model plus static source invariants.
 * It does NOT call Apps Script, Sheets, Cloudflare, or production endpoints.
 * Passing is not evidence of deployed Apps Script concurrency behaviour.
import assert from "node:assert/strict";
import assert from "node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = resolve(root, 'security-fixes/Candidate-V6-CAPTCHA-rate-limit.gs');
const gs = readFileSync(sourcePath, 'utf8');

class SerialLock {
  #tail = Promise.resolve();
  async run(fn) {
    let release;
    const previous = this.#tail;
    this.#tail = new Promise(resolve => { release = resolve; });
    await previous;
    try { return await fn(); } finally { release(); }
  }
}

async function exerciseCounter(action, initial = 0, calls = 80) {
  const lock = new SerialLock();
  let value = initial;
  const results = await Promise.all(Array.from({ length: calls }, () =>
    lock.run(async () => {
      const current = value;
      await Promise.resolve(); // widen the interleaving window
      value = current + 1;
      return value;
    })
  ));
  assert.equal(value, initial + calls, action + ': no lost increments');
  assert.equal(new Set(results).size, calls, action + ': every increment is unique');
  return { action, calls, finalValue: value };
}

function actionBlock(name, nextName) {
  const start = gs.indexOf('if (data.action === "' + name + '")');
  const end = gs.indexOf('if (data.action === "' + nextName + '")', start + 1);
  assert.ok(start >= 0 && end > start, name + ': action block must exist');
  return gs.slice(start, end);
}

async function main() {
  const reports = [];
  for (const action of ['trackPostView', 'trackPostClick', 'likePost']) {
    reports.push(await exerciseCounter(action));
  }

  const specs = [
    ['trackPostView', 'trackPostClick', '10'],
    ['trackPostClick', 'likePost', '11'],
    ['likePost', 'askQuestion', '7']
  ];
  for (const [name, next, col] of specs) {
    const block = actionBlock(name, next);
    assert.match(block, /findUniquePostCounterRow_\(postSheet,\s*postId\)/, name + ': unique row lookup');
    assert.match(block, /LockService\.getScriptLock\(\)/, name + ': ScriptLock retained');
    assert.match(block, /getRange\(resolved\.row,\s*' + col + '\)/, name + ': expected counter column');
    assert.match(block, new RegExp('getRange\\(resolved\\.row,\\s*' + col + '\\)'), name + ': expected counter column');
    assert.doesNotMatch(block, /getDataRange\(\)\.getValues\(\)/, name + ': no full-sheet read');
  }

  const helperStart = gs.indexOf('function findUniquePostCounterRow_(postSheet, postId)');
  const helperEnd = gs.indexOf('// ============ শীট ফর্মুলা ইনজেকশন প্রতিরোধ', helperStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart, 'unique-row helper exists');
  const helper = gs.slice(helperStart, helperEnd);
  assert.match(helper, /getRange\(2,\s*4,\s*last\s*-\s*1,\s*1\)\.getValues\(\)/, 'ID-only lookup');
  assert.match(helper, /duplicate post id/, 'duplicate identifiers fail closed');

  console.log(JSON.stringify({
    suite: 'f1210-disposable-post-counter-concurrency',
    classification: 'SYNTHETIC_MODEL_AND_STATIC_SOURCE_ONLY',
    productionTouched: false,
    reports,
    staticContracts: 3,
    result: 'PASS'
  }, null, 2));
}

main().catch(error => {
  console.error(error.stack || String(error));
  process.exitCode = 1;
});
