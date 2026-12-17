// Run with: node --test scripts/push-registration.test.cjs
/* global __dirname */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const compiled = ts.transpileModule(
  readFileSync(join(__dirname, '../src/lib/push-registration.ts'), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } },
).outputText;

function setup({ platform = 'android', environment = 'standalone', granted = true, canAskAgain = true, provisional = false, projectId = 'test-project', tokenProvider } = {}) {
  const calls = [];
  const storage = [];
  let permission = { granted, canAskAgain, ios: { status: provisional ? 3 : 0 } };
  const notifications = {
    AndroidImportance: { DEFAULT: 3 },
    IosAuthorizationStatus: { PROVISIONAL: 3 },
    async setNotificationChannelAsync(id) { calls.push(['channel', id]); },
    async getPermissionsAsync() { calls.push(['permission']); return permission; },
    async requestPermissionsAsync() { calls.push(['prompt']); permission = { ...permission, granted: true }; return permission; },
    async getExpoPushTokenAsync(options) {
      calls.push(['token', options]);
      if (tokenProvider) return tokenProvider();
      return { data: 'ExponentPushToken[test-device]' };
    },
  };
  const constants = { executionEnvironment: environment, expoConfig: { extra: { eas: { projectId } } } };
  const modules = {
    '@/src/lib/push-device-sync': { syncPushDevice: async () => undefined },
    '@react-native-async-storage/async-storage': { __esModule: true, default: { async setItem(key, value) { storage.push([key, JSON.parse(value)]); } } },
    'expo-constants': { __esModule: true, default: constants },
    'expo-notifications': notifications,
    'react-native': { Platform: { OS: platform } },
  };
  const context = { exports: {}, require: name => modules[name] };
  runInNewContext(compiled, context);
  return { register: context.exports.registerForPushNotifications, calls, storage, constants };
}

test('background registration never prompts without consent', async () => {
  const s = setup({ granted: false });
  assert.equal(await s.register(), null);
  assert.equal(s.calls.some(([name]) => name === 'prompt' || name === 'token'), false);
  assert.equal(s.storage.length, 0);
});

test('explicit registration creates the Android channel before asking permission', async () => {
  const s = setup({ granted: false });
  assert.equal(await s.register(true), 'ExponentPushToken[test-device]');
  assert.deepEqual(s.calls.map(([name]) => name), ['channel', 'permission', 'prompt', 'token']);
  assert.equal(s.calls.at(-1)[1].projectId, 'test-project');
  assert.equal(s.storage[0][1].token, 'ExponentPushToken[test-device]');
});

test('permanent denial never re-prompts or requests a token', async () => {
  const s = setup({ granted: false, canAskAgain: false });
  assert.equal(await s.register(true), null);
  assert.equal(s.calls.some(([name]) => name === 'prompt' || name === 'token'), false);
});

test('iOS provisional permission registers without another prompt or Android channel', async () => {
  const s = setup({ platform: 'ios', granted: false, provisional: true });
  assert.equal(await s.register(), 'ExponentPushToken[test-device]');
  assert.deepEqual(s.calls.map(([name]) => name), ['permission', 'token']);
});

test('web and Expo Go do not call native push APIs', async () => {
  for (const options of [{ platform: 'web' }, { environment: 'storeClient' }]) {
    const s = setup(options);
    assert.equal(await s.register(true), null);
    assert.equal(s.calls.length, 0);
  }
});

test('simultaneous refreshes share a request and explicit consent survives an automatic attempt', async () => {
  const s = setup();
  await Promise.all([s.register(), s.register(), s.register()]);
  assert.equal(s.calls.filter(([name]) => name === 'token').length, 1);
  const denied = setup({ granted: false });
  const results = await Promise.all([denied.register(), denied.register(true)]);
  assert.equal(results[0], null);
  assert.equal(results[1], 'ExponentPushToken[test-device]');
});

test('network failure can retry, and a refreshed token replaces the saved token', async () => {
  let attempts = 0;
  const s = setup({ tokenProvider: async () => {
    attempts += 1;
    if (attempts === 1) throw new Error('offline');
    return { data: `ExponentPushToken[device-${attempts}]` };
  } });
  await assert.rejects(s.register(), /offline/);
  assert.equal(s.storage.length, 0);
  await s.register();
  await s.register();
  assert.equal(s.storage.at(-1)[1].token, 'ExponentPushToken[device-3]');
});

test('missing project ID fails clearly and can recover after configuration is corrected', async () => {
  const s = setup({ projectId: '' });
  await assert.rejects(s.register(), /project ID is missing/);
  s.constants.expoConfig.extra.eas.projectId = 'correct-project';
  assert.equal(await s.register(), 'ExponentPushToken[test-device]');
});
