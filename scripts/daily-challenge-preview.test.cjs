// Run with: node --test scripts/daily-challenge-preview.test.cjs
/* global __dirname */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

function setup({ snippet = { storage_path: 'test/clip.mp3' }, signedUrl = 'https://audio.test/clip.mp3' } = {}) {
  const calls = [];
  const modules = new Map();
  const lessons = {
    getLessonsIndex: async () => [
      { id: 'word-lesson', level: 1, lesson_order: 6, lesson_external_id: '1.6' },
      { id: 'listening-lesson', level: 1, lesson_order: 7, lesson_external_id: '1.7' },
    ],
    fetchLessonAudioSnippetIndex: async lesson => {
      calls.push(lesson.lesson_external_id);
      return { byKey: { '1.6_prepare_4': snippet, '1.7_practice_03': snippet } };
    },
    fetchSignedLessonAudioUrl: async path => { calls.push(path); return signedUrl; },
  };
  function load(path) {
    if (modules.has(path)) return modules.get(path);
    const context = { exports: {}, require: name => {
      if (name === '@/src/api/lessons') return lessons;
      if (name.startsWith('@/src/lib/')) return load(`${name.replace('@/', '')}.ts`);
      throw new Error(`Preview unexpectedly accessed ${name}`);
    } };
    runInNewContext(ts.transpileModule(readFileSync(join(__dirname, '..', path), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText, context);
    modules.set(path, context.exports);
    return context.exports;
  }
  return { ...load('src/lib/daily-challenge-preview.ts'), ...load('src/lib/daily-challenge-audio-preview.ts'), calls };
}

test('the five-question sample completes locally with vocabulary, MC and judgment grammar, and speaking', () => {
  const preview = setup();
  let session = preview.previewSession();
  const original = session;
  const types = [];
  for (let position = 1; position <= 5; position += 1) {
    const item = session.current_item;
    types.push(item.type);
    assert.equal(item.position, position);
    if (item.type === 'grammar') assert.ok(['multiple_choice', 'sentence_transform'].includes(item.exercise_type));
    const answer = item.type === 'grammar'
      ? preview.previewGrammarAnswer(item, position === 2 ? 'B' : { marked_as_correct: true, rewrite: '' })
      : { item_id: item.id, is_correct: true };
    session = preview.previewAnswerSession(session, item, answer);
  }
  assert.deepEqual(types, ['vocab', 'grammar', 'grammar', 'vocab', 'speaking']);
  assert.equal(session.status, 'completed');
  assert.equal(session.completed_count, 5);
  assert.equal(session.results.filter(item => item.is_correct).length, 5);
  assert.equal(session.current_item, null);
  assert.equal(original.results.length, 0);
  assert.equal(preview.previewSession().completed_count, 0);
});

test('grammar grades selected options and listening answers with correct review text', () => {
  const preview = setup();
  const item = preview.previewItem(2);
  assert.equal(preview.previewGrammarAnswer(item, 'A').is_correct, false);
  assert.equal(preview.previewGrammarAnswer(item, 'B').review_answer, 'These are');
  assert.equal(preview.DAILY_CHALLENGE_AUDIO_PREVIEW.exercise_type, 'multiple_choice');
  assert.equal(preview.previewGrammarAnswer(preview.DAILY_CHALLENGE_AUDIO_PREVIEW, 'B').is_correct, true);
  assert.equal(preview.previewGrammarAnswer(preview.DAILY_CHALLENGE_AUDIO_PREVIEW, 'C').is_correct, false);
  assert.equal(preview.previewGrammarAnswer(preview.DAILY_CHALLENGE_AUDIO_PREVIEW, 'B').review_answer, '38');
});

test('speaking variants and vocabulary replacement retain their place and audio identity', () => {
  const preview = setup();
  for (const type of ['open', 'pronunciation', 'translation']) {
    const item = preview.previewSpeaking(type);
    assert.equal(item.practice_type, type);
    assert.equal(item.position, 5);
    if (type === 'pronunciation') assert.equal(item.prompt_en, preview.previewVocabulary(1).word_en);
  }
  const replacement = preview.previewVocabulary(5);
  assert.equal(replacement.type, 'vocab');
  assert.equal(replacement.position, 5);
  assert.equal(replacement.audio_key, '10.9_prepare_1');
  const session = preview.previewAnswerSession(preview.previewSession(), replacement, { is_correct: false });
  assert.equal(session.status, 'completed');
  assert.equal(session.results[0].is_correct, false);
});

test('correct/incorrect previews include worked examples and support the correction step', () => {
  const preview = setup();
  const correct = preview.previewJudgment();
  assert.equal(correct.example.example_is_correct, true);
  assert.equal(preview.previewGrammarAnswer(correct, { marked_as_correct: true }).is_correct, true);
  assert.equal(preview.previewGrammarAnswer(correct, { marked_as_correct: false }).is_correct, false);
  const incorrect = preview.previewJudgment(false);
  assert.equal(incorrect.example.example_answer, 'She is happy.');
  assert.equal(preview.previewGrammarAnswer(incorrect, { marked_as_correct: false }).requires_rewrite, true);
  assert.equal(preview.previewGrammarAnswer(incorrect, { marked_as_correct: false, rewrite: 'They are late.' }).is_correct, true);
  assert.equal(preview.previewGrammarAnswer(incorrect, { marked_as_correct: false, rewrite: 'They is late.' }).is_correct, false);
  assert.equal(preview.previewGrammarAnswer(incorrect, { marked_as_correct: true }).is_correct, false);
});

test('preview vocabulary resolves its own real clip rather than the listening fixture', async () => {
  const preview = setup();
  assert.equal(await preview.fetchDailyChallengePreviewAudioUrl(preview.previewVocabulary(1)), 'https://audio.test/clip.mp3');
  assert.deepEqual(preview.calls, ['1.6', 'test/clip.mp3']);
});

test('the listening preview retains its Level 1.7 clip', async () => {
  const preview = setup();
  await preview.fetchDailyChallengePreviewAudioUrl();
  assert.equal(preview.calls[0], '1.7');
});

test('already signed clips play directly and unavailable clips produce useful errors', async () => {
  const preview = setup({ snippet: { signed_url: 'https://audio.test/signed.mp3' } });
  assert.equal(await preview.fetchDailyChallengePreviewAudioUrl(preview.previewVocabulary(1)), 'https://audio.test/signed.mp3');
  assert.deepEqual(preview.calls, ['1.6']);
  const missing = setup({ snippet: null });
  await assert.rejects(missing.fetchDailyChallengePreviewAudioUrl(missing.previewVocabulary(1)), /1.6_prepare_4 is unavailable/);
  await assert.rejects(missing.fetchDailyChallengePreviewAudioUrl(missing.previewItem(2)), /no audio clip/);
});

test('completed streak scenarios include today without writing a real check-in', () => {
  const preview = setup();
  const today = new Date(2026, 11, 15, 12);
  for (const count of [1, 7, 30]) {
    const streak = preview.previewCompletedStreak(count, today);
    assert.equal(streak.daily_streak, count);
    assert.equal(streak.checked_in_today, true);
    assert.equal(streak.opened_on, '2026-12-15');
    assert.equal(streak.week_completed_dates[0], '2026-12-15');
  }
  const first = preview.previewOpeningStreak(0, today);
  assert.equal(first.checked_in_today, false);
  assert.equal(first.streak_if_completed_today, 1);
  assert.equal(first.week_completed_dates.length, 0);
  const returning = preview.previewOpeningStreak(7, today);
  assert.equal(returning.streak_if_completed_today, 8);
  assert.equal(returning.week_completed_dates.includes('2026-12-15'), false);
});

test('streak fixtures cross year boundaries and reject negative streak lengths', () => {
  const preview = setup();
  const streak = preview.previewCompletedStreak(7, new Date(2027, 0, 1, 12));
  assert.equal(streak.week_completed_dates[1], '2026-12-31');
  assert.equal(preview.previewCompletedStreak(-2).daily_streak, 1);
});
