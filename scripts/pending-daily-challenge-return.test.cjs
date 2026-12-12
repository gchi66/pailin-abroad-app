// Run with: node --test scripts/pending-daily-challenge-return.test.cjs
/* global __dirname */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const compiled = ts.transpileModule(
  readFileSync(join(__dirname, '../src/lib/pending-daily-challenge-return.ts'), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } },
).outputText;

function load(storage = new Map(), now = 1000000000) {
  const context = {
    exports: {}, Date: { now: () => now },
    require: () => ({ __esModule: true, default: {
      getItem: async key => storage.get(key) ?? null,
      setItem: async (key, value) => storage.set(key, value),
      removeItem: async key => storage.delete(key),
    } }),
  };
  runInNewContext(compiled, context);
  return { ...context.exports, storage };
}

test('the signup destination survives app reload and repeated auth/onboarding reads', async () => {
  const first = load();
  assert.equal(await first.hasPendingDailyChallengeReturn(), false);
  await first.savePendingDailyChallengeReturn();
  const reloaded = load(first.storage);
  assert.equal(await reloaded.hasPendingDailyChallengeReturn(), true);
  assert.equal(await reloaded.hasPendingDailyChallengeReturn(), true);
});

test('guest exit or arriving at Daily Challenge clears the pending destination', async () => {
  const state = load();
  await state.savePendingDailyChallengeReturn();
  await state.clearPendingDailyChallengeReturn();
  assert.equal(await state.hasPendingDailyChallengeReturn(), false);
  await state.clearPendingDailyChallengeReturn();
  assert.equal(state.storage.size, 0);
});

test('an abandoned signup expires instead of redirecting an unrelated future session', async () => {
  const initial = load();
  await initial.savePendingDailyChallengeReturn();
  const weekLater = load(initial.storage, 1000000000 + 7 * 24 * 60 * 60 * 1000);
  assert.equal(await weekLater.hasPendingDailyChallengeReturn(), false);
  assert.equal(initial.storage.size, 0);
});

test('invalid or future timestamps cannot cause a redirect loop', async () => {
  const state = load();
  await state.savePendingDailyChallengeReturn();
  const key = [...state.storage.keys()][0];
  for (const value of ['{', 'null', '{}', '{"createdAt":"tomorrow"}', '{"createdAt":1e999}', '{"createdAt":1000000001}']) {
    state.storage.set(key, value);
    assert.equal(await state.hasPendingDailyChallengeReturn(), false);
    assert.equal(state.storage.size, 0);
  }
});

test('onboarding retains its destination if the route gate arrives first and clears storage', async () => {
  const state = load();
  await state.savePendingDailyChallengeReturn();
  const onboardingDestination = await state.hasPendingDailyChallengeReturn();
  assert.equal(await state.hasPendingDailyChallengeReturn(), true);
  await state.clearPendingDailyChallengeReturn();
  assert.equal(onboardingDestination, true);
});
