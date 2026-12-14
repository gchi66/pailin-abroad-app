// Run with: node --test scripts/streak-week.test.cjs
/* global __dirname */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');
const compiled = ts.transpileModule(readFileSync(join(__dirname, '../src/lib/streak-week.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } });
const context = { exports: {} };
runInNewContext(compiled.outputText, context);
const { streakWeek, currentStreakCount } = context.exports;

test('completed markers come from dates, not from the streak count', () => {
  const days = streakWeek('2026-12-12', ['2026-12-07', '2026-12-09', '2026-12-12']);
  assert.equal(days.filter(day => day.done).map(day => day.date).join(','), '2026-12-07,2026-12-09,2026-12-12');
  assert.equal(days[1].missed, true);
  assert.equal(days[5].current, true);
  assert.equal(days[6].future, true);
  assert.equal(days[6].done, false);
});

test('today remains empty until a check-in has actually been recorded', () => {
  assert.equal(streakWeek('2026-12-12')[5].done, false);
  assert.equal(streakWeek('2026-12-12', [], true)[5].done, true);
});

test('weeks span month and year boundaries and begin on Monday', () => {
  const dates = streakWeek('2027-01-01').map(day => day.date);
  assert.equal(dates[0], '2026-12-28');
  assert.equal(dates[6], '2027-01-03');
  assert.equal(streakWeek('2026-12-13')[6].current, true);
});

test('future completion data cannot mark future days as done', () => {
  assert.equal(streakWeek('2026-12-12', ['2026-12-13'])[6].done, false);
});

test('the count uses actual check-in data and never awards a projected day in previews', () => {
  assert.equal(currentStreakCount({ daily_streak: 8, checked_in_today: true }), 8);
  assert.equal(currentStreakCount({ daily_streak: 8, checked_in_today: false, streak_if_completed_today: 9 }), 8);
  assert.equal(currentStreakCount({ daily_streak: 8, checked_in_today: false, streak_if_completed_today: 1 }), 0);
});
