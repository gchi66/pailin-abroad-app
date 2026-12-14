// Run with: node --test scripts/placement-starting-level.test.cjs
/* global __dirname */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const compiled = ts.transpileModule(readFileSync(join(__dirname, '../src/api/placement-test.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;

function setup({ existingPlacement = null, updateError = null } = {}) {
  const storage = new Map();
  const updates = [];
  const queries = [];
  class Query {
    constructor() { this.updating = false; }
    select() { return this; }
    single() { this.singleResult = true; return this; }
    eq(key, value) { queries.push([key, value]); return this; }
    is() { return this; }
    update(value) { updates.push(value); this.updating = true; return this; }
    then(resolve, reject) {
      return Promise.resolve(this.updating
        ? { data: updateError ? null : this.singleResult ? { id: 'account' } : [{ id: 'account' }], error: updateError }
        : { data: { placement_completed_at: existingPlacement }, error: null }).then(resolve, reject);
    }
  }
  const context = { exports: {},
    require: (name) => name.includes('async-storage') ? { __esModule: true, default: {
      getItem: async key => storage.get(key) ?? null,
      setItem: async (key, value) => storage.set(key, value),
      removeItem: async key => storage.delete(key),
    } } : { supabase: { from: () => new Query() } },
  };
  runInNewContext(compiled, context);
  return { ...context.exports, storage, updates, queries };
}

test('manually selecting level 6 sets the signed-in account level for Daily Challenge', async () => {
  const state = setup();
  await state.savePlacementResult(6, 'account');
  assert.equal(state.updates[0].current_level, 6);
  assert.equal(state.updates[0].placement_level, 6);
  assert.equal(typeof state.updates[0].placement_completed_at, 'string');
  assert.equal(state.queries.some(([key, value]) => key === 'id' && value === 'account'), true);
});

test('a guest’s manual level survives signup and transfers to the new account', async () => {
  const state = setup();
  await state.savePlacementResult(6, null);
  assert.equal(state.updates.length, 0);
  assert.equal(state.storage.size, 1);
  await state.transferGuestPlacementResult('account');
  assert.equal(state.updates[0].current_level, 6);
  assert.equal(state.storage.size, 0);
});

test('signing into an established account preserves its existing placement', async () => {
  const state = setup({ existingPlacement: '2026-12-01T00:00:00Z' });
  await state.savePlacementResult(6, null);
  await state.transferGuestPlacementResult('account');
  assert.equal(state.updates.length, 0);
});

test('save failures reject so the result screen can retry before starting the challenge', async () => {
  const state = setup({ updateError: { message: 'Offline' } });
  await assert.rejects(state.savePlacementResult(2, 'account'), /Offline/);
});


test('placement cannot save a result above level 9 for an account or guest', async () => {
  const state = setup();
  for (const level of [10, 11, 12, 13, 16]) {
    await assert.rejects(state.savePlacementResult(level, 'account'), /Invalid placement level/);
    await assert.rejects(state.savePlacementResult(level, null), /Invalid placement level/);
  }
  assert.equal(state.updates.length, 0);
  assert.equal(state.storage.size, 0);
});

test('a stored guest result above level 9 cannot be transferred into an account', async () => {
  const state = setup();
  await state.savePlacementResult(9, null);
  const key = [...state.storage.keys()][0];
  state.storage.set(key, JSON.stringify({ level: 13, completedAt: new Date().toISOString() }));
  await assert.rejects(state.transferGuestPlacementResult('account'), /Saved guest placement result is invalid/);
  assert.equal(state.updates.length, 0);
});
