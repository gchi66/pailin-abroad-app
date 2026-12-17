// Run with: node --test scripts/push-device-sync.test.cjs
/* global __dirname */
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const compiled = ts.transpileModule(readFileSync(join(__dirname, '../src/lib/push-device-sync.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
const SESSION_A = { access_token: 'login-a', user: { id: 'account-a' } };
const SESSION_B = { access_token: 'login-b', user: { id: 'account-b' } };

function setup({ saved = new Map(), register, deactivate, platform = 'ios' } = {}) {
  const calls = [];
  const modules = {
    'expo-crypto': { randomUUID },
    'expo-secure-store': {
      getItemAsync: async key => saved.get(key) ?? null,
      setItemAsync: async (key, value) => { saved.set(key, value); },
    },
    'expo-constants': { __esModule: true, default: { executionEnvironment: 'standalone' } },
    'react-native': { Platform: { OS: platform } },
    '@/src/lib/push-device-api': {
      registerPushDevice: async (...args) => { calls.push(['register', ...args]); return register?.(...args); },
      deactivatePushDeviceRegistration: async (...args) => { calls.push(['deactivate', ...args]); return deactivate?.(...args); },
    },
  };
  const ctx = { exports: {}, require: name => modules[name] };
  runInNewContext(compiled, ctx);
  return { ...ctx.exports, saved, calls, state: () => JSON.parse([...saved.values()][0]) };
}

test('auth hydration and guests do not create identities or send registrations', async () => {
  const app = setup();
  await app.syncPushDevice('token', 'granted');
  app.setPushNotificationSession(null);
  await app.syncPushDevice('token', 'granted');
  assert.equal(app.saved.size, 0);
  assert.equal(app.calls.length, 0);
});

test('registration preserves install identity and binds the captured account token', async () => {
  const app = setup();
  app.setPushNotificationSession(SESSION_A);
  app.setPushNotificationLanguage('th');
  await app.syncPushDevice('token-one', 'granted');
  const first = app.state();
  await app.syncPushDevice('token-two', 'provisional');
  assert.equal(app.state().installationId, first.installationId);
  assert.equal(app.state().installationSecret, first.installationSecret);
  assert.equal(app.state().version, 1);
  assert.equal(app.calls[1][2], 'login-a');
  assert.equal(app.calls[1][3].expo_push_token, 'token-two');
  assert.equal(app.calls[1][3].permission_status, 'provisional');
  assert.equal(app.calls[1][3].language, 'th');
  assert.ok(app.calls[1][3].timezone);
  assert.equal([...app.saved.values()].some(v => v.includes('login-a')), false, 'login credentials must not be retained');
});

test('logout revokes the old binding before another account registers the same installation', async () => {
  const app = setup();
  app.setPushNotificationSession(SESSION_A);
  await app.syncPushDevice('token', 'granted');
  await app.deactivatePushDevice();
  app.setPushNotificationSession(SESSION_B);
  await app.syncPushDevice('token', 'granted');
  assert.deepEqual(app.calls.map(c => c[0]), ['register', 'deactivate', 'register']);
  assert.equal(app.calls[1][1].binding_version, 2);
  assert.equal(app.calls[2][1].binding_version, 3);
  assert.equal(app.calls[0][1].installation_id, app.calls[2][1].installation_id);
  assert.equal(app.calls[2][2], 'login-b');
});

test('a direct account switch revokes the old owner without requiring explicit logout', async () => {
  const app = setup();
  app.setPushNotificationSession(SESSION_A);
  await app.syncPushDevice('token', 'granted');
  app.setPushNotificationSession(SESSION_B);
  await app.syncPushDevice('token', 'granted');
  assert.deepEqual(app.calls.map(c => c[0]), ['register', 'deactivate', 'register']);
  assert.equal(app.state().version, 3);
});

test('offline logout cleanup survives a restart and runs without a login token', async () => {
  const first = setup({ deactivate: async () => { throw new Error('offline'); } });
  first.setPushNotificationSession(SESSION_A);
  await first.syncPushDevice('token', 'granted');
  await assert.rejects(first.deactivatePushDevice(), /offline/);
  assert.equal(first.state().pendingRevocation, 2);
  assert.equal(first.state().userId, null);
  const restarted = setup({ saved: first.saved });
  await restarted.flushPendingPushDeactivation();
  assert.equal(restarted.calls.length, 0, 'wait for auth hydration before cleanup');
  restarted.setPushNotificationSession(null);
  await restarted.flushPendingPushDeactivation();
  assert.equal(restarted.calls[0][0], 'deactivate');
  assert.equal(restarted.calls[0].length, 2, 'cleanup does not require stored bearer credentials');
  assert.equal(restarted.state().pendingRevocation, null);
});

test('a pending upload finishes by registering the latest account after a switch', async () => {
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  let first = true;
  let started;
  const startedPromise = new Promise(resolve => { started = resolve; });
  const app = setup({ register: async () => {
    if (first) { first = false; started(); await waiting; }
  } });
  app.setPushNotificationSession(SESSION_A);
  const upload = app.syncPushDevice('token', 'granted');
  await startedPromise;
  app.setPushNotificationSession(SESSION_B);
  release();
  await upload;
  assert.deepEqual(app.calls.map(c => c[0]), ['register', 'deactivate', 'register']);
  assert.equal(app.calls[2][2], 'login-b');
  assert.equal(app.state().userId, 'account-b');
});

test('revoked permission syncs an inactive registration without inventing a token', async () => {
  const app = setup();
  app.setPushNotificationSession(SESSION_A);
  await app.syncPushDevice(null, 'denied');
  assert.equal(app.calls[0][3].expo_push_token, null);
  assert.equal(app.calls[0][3].permission_status, 'denied');
});

test('failed uploads retry using the existing identity rather than creating device rows', async () => {
  let offline = true;
  const app = setup({ register: async () => { if (offline) throw new Error('offline'); } });
  app.setPushNotificationSession(SESSION_A);
  await assert.rejects(app.syncPushDevice('token', 'granted'), /offline/);
  const id = app.state().installationId;
  offline = false;
  await app.syncPushDevice('token', 'granted');
  assert.equal(app.state().installationId, id);
  assert.equal(app.calls[1][1].binding_version, 1);
});

test('web does not touch native secure storage or register a device', async () => {
  const app = setup({ platform: 'web' });
  app.setPushNotificationSession(SESSION_A);
  await app.syncPushDevice('token', 'granted');
  await app.deactivatePushDevice();
  assert.equal(app.calls.length, 0);
  assert.equal(app.saved.size, 0);
});
