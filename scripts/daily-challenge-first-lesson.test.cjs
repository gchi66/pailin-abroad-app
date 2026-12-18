/* global __dirname */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

function load(file, imports) {
  const context = { exports: {}, require: name => {
    if (!(name in imports)) throw new Error(`Unexpected import: ${name}`);
    return imports[name];
  } };
  runInNewContext(ts.transpileModule(readFileSync(join(__dirname, '../', file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
  }).outputText, context);
  return context.exports;
}
const lessons = [9, 6, 5, 2, 1].flatMap(level => [2, 1].map(order => ({
  id: `${level}.${order}`, stage: level >= 9 ? 'Advanced' : level >= 5 ? 'Intermediate' : 'Beginner',
  level, lesson_order: order, backstory: `Story ${level}.${order}`, backstory_th: `เรื่อง ${level}.${order}`,
})));
function setup({ completed = [], engagements = [] } = {}) {
  return load('src/lib/pathway-resume.ts', {
    '@/src/api/lessons': { getLessonsIndex: async () => lessons },
    '@/src/api/user': {
      fetchUserCompletedLessons: async () => completed,
      fetchUserLessonEngagements: async () => engagements,
      fetchUserPathwayLessons: async () => lessons,
    },
  });
}
for (const level of [1, 2, 5, 6, 9]) {
  test(`new learner placed or choosing level ${level} starts at ${level}.1`, async () => {
    const target = await setup().loadPaidResumeLesson({ startingLevel: level });
    assert.equal(target.lesson.id, `${level}.1`);
    assert.equal(target.started, false);
    assert.equal(target.firstLesson, true);
  });
}
test('returning learner resumes actual progress even when placement differs', async () => {
  const target = await setup({ completed: [{ lessons: { id: '2.1' } }], engagements: [{ lesson_id: '2.1', last_visited_at: '2026-12-18' }] }).loadPaidResumeLesson({ startingLevel: 6 });
  assert.equal(target.lesson.id, '2.2');
  assert.equal(target.firstLesson, false);
});
test('missing assigned level never falls back to lesson 1.1', async () => {
  assert.equal(await setup().loadPaidResumeLesson({ startingLevel: 7 }), null);
});
test('admin first-time preview uses selected level despite existing history', async () => {
  const target = await setup({ engagements: [{ lesson_id: '1.1', last_visited_at: '2026-12-18' }] }).loadPaidResumeLesson({ startingLevel: 9, firstTimePreview: true });
  assert.equal(target.lesson.id, '9.1');
  assert.equal(target.started, false);
});
const { firstLessonCopy } = load('src/components/daily-challenge/DailyChallengeFirstLessonCard.tsx', {
  react: {}, 'react-native': { StyleSheet: { create: value => value } },
  '@/src/components/ui/AppText': {}, '@/src/theme/placement': { placementColors: {} },
});
test('recommendation copy uses the selected lesson in both languages', () => {
  const lesson = lessons.find(item => item.id === '6.1');
  assert.equal(firstLessonCopy(lesson, 'en').title, 'Lesson 6.1');
  assert.equal(firstLessonCopy(lesson, 'en').body, 'Story 6.1');
  assert.equal(firstLessonCopy(lesson, 'th').title, 'บทเรียน 6.1');
  assert.equal(firstLessonCopy(lesson, 'th').body, 'เรื่อง 6.1');
});
test('missing Thai backstory uses Thai subtitle instead of English story', () => {
  assert.equal(firstLessonCopy({ ...lessons[0], backstory_th: null, subtitle_th: 'คำอธิบาย' }, 'th').body, 'คำอธิบาย');
});
