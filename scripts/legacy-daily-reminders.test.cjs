// Run with: node --test scripts/legacy-daily-reminders.test.cjs
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');
const compiled = ts.transpileModule(readFileSync(join(__dirname, '../src/lib/legacy-daily-reminders.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
function setup({ stored = null, scheduled = [], fail = false, platform = 'ios' } = {}) {
  const cancelled = [], removed = [];
  const modules = {
    '@react-native-async-storage/async-storage': { __esModule: true, default: {
      getItem: async () => stored,
      multiRemove: async keys => removed.push(...keys),
    } },
    'expo-notifications': {
      getAllScheduledNotificationsAsync: async () => scheduled,
      cancelScheduledNotificationAsync: async id => { if (fail) throw new Error('native cancellation failed'); cancelled.push(id); },
    },
    'react-native': { Platform: { OS: platform } },
  };
  const ctx = { exports: {}, require: name => modules[name] };
  runInNewContext(compiled, ctx);
  return { cleanup: ctx.exports.cancelLegacyDailyReminders, cancelled, removed };
}
const notification = (identifier, data = {}, title = '') => ({ identifier, content: { data, title } });
test('upgrade cancels stored array IDs, tagged reminders and old bilingual reminders only', async () => {
  const app = setup({ stored: JSON.stringify(['saved-a', 'saved-b']), scheduled: [
    notification('saved-a'), notification('saved-b'), notification('tagged', { pailinDailyReminder: true }),
    notification('english', { destination: '/(tabs)' }, 'A little English every day'),
    notification('thai', { destination: '/(tabs)' }, 'ฝึกภาษาอังกฤษวันละนิด'),
    notification('unrelated', { destination: '/daily-challenge' }, 'A little English every day'),
  ] });
  await app.cleanup();
  assert.deepEqual(app.cancelled, ['saved-a', 'saved-b', 'tagged', 'english', 'thai']);
  assert.equal(app.removed.length, 3);
});
test('old single identifier and malformed old storage still allow cleanup', async () => {
  const app = setup({ stored: 'old-identifier', scheduled: [notification('old-identifier')] });
  await app.cleanup();
  assert.deepEqual(app.cancelled, ['old-identifier']);
});
test('failed cancellation preserves migration markers for a later retry', async () => {
  const app = setup({ stored: 'pending', scheduled: [notification('pending')], fail: true });
  await assert.rejects(app.cleanup(), /native cancellation failed/);
  assert.equal(app.removed.length, 0);
});
test('repeated cleanup with no pending reminders is safe', async () => {
  const app = setup();
  await app.cleanup();
  await app.cleanup();
  assert.equal(app.cancelled.length, 0);
});
test('web never calls native cleanup or clears device settings', async () => {
  const app = setup({ platform: 'web' });
  await app.cleanup();
  assert.equal(app.removed.length, 0);
});
