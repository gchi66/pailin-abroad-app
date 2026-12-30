/* global __dirname */
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const source = readFileSync(join(__dirname, '../src/lib/vocabulary-practice.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
const context = { exports: {} };
runInNewContext(compiled.outputText, context);
const { buildPractice, buildNextPracticeSet, initialPracticeSession, practiceSessionReducer } = context.exports;
const words = Array.from({ length: 32 }, (_, id) => ({
  id: String(id), word_en: 'word ' + id, meaning_th: 'คำที่ ' + id,
  word_audio_url: 'audio/' + id, example_audio_url: 'sentence/' + id,
  image_key: 'picture-' + id, image_url: 'images/' + id,
}));
const kinds = ['audio_eng', 'audio_thai', 'audio_img', 'eng_thai', 'thai_eng', 'img_eng', 'eng_img', 'audio_sentence_eng'];
const bank = words.flatMap(word => kinds.map(question_type => {
  const imageAnswer = question_type.endsWith('_img');
  const thaiAnswer = question_type.endsWith('_thai');
  // Deliberately differs from vocabulary order and puts the correct answer at C.
  const options = [words[(+word.id + 5) % 32], words[(+word.id + 3) % 32], word, words[(+word.id + 8) % 32]]
    .map((w, i) => ({ label: 'ABCD'[i], value: imageAnswer ? `[img:${w.image_key}]` : thaiAnswer ? w.meaning_th : w.word_en }));
  return { id: word.id + ':' + question_type, vocabulary_entry_id: word.id, question_type, options, answer: 'C',
    prompt: question_type.startsWith('audio_') ? `[audio:${word.id}]`
      : question_type === 'img_eng' ? `[img:${word.image_key}]`
      : question_type === 'thai_eng' ? word.meaning_th : word.word_en,
    ...(question_type.startsWith('audio_') ? { prompt_audio_url: question_type === 'audio_sentence_eng' ? word.example_audio_url : word.word_audio_url } : {}),
  };
}));

test('selects ten distinct words and balances all eight authored formats', () => {
  for (let run = 0; run < 100; run++) {
    const questions = buildPractice(words, bank);
    assert.equal(questions.length, 10);
    assert.equal(new Set(questions.map(q => q.target.id)).size, 10);
    assert.equal(new Set(questions.slice(0, 8).map(q => q.type)).size, 8);
    for (const q of questions) {
      const source = bank.find(item => item.id === q.id);
      assert.equal(q.correctChoiceId, source.answer);
      assert.equal(q.choices.length, 4);
      assert.deepEqual(Array.from(q.choices, c => c.value).sort(), source.options.map(o => o.value).sort());
      const correct = q.choices.find(c => c.id === q.correctChoiceId);
      assert.equal(correct.value, source.options.find(o => o.label === source.answer).value);
    }
  }
});

test('one bookmarked word uses its authored choices without requiring four targets', () => {
  const questions = buildPractice([words[2]], bank, words);
  assert.equal(questions.length, 1);
  assert.equal(questions[0].target.id, words[2].id);
  assert.equal(questions[0].choices.length, 4);
});

test('sentence-audio format plays the example recording, not word pronunciation', () => {
  const questions = buildPractice([words[2]], bank.filter(q => q.question_type === 'audio_sentence_eng'));
  assert.equal(questions.length, 1);
  assert.equal(questions[0].audioUrl, 'sentence/2');
  assert.equal(questions[0].prompt, 'audio');
  assert.equal(questions[0].answer, 'english');
});

test('English synonym prompts use their authored recording instead of the primary word', () => {
  const source = { ...bank.find(q => q.question_type === 'eng_thai'), prompt: 'another name', prompt_audio_url: 'audio/alias' };
  const [question] = buildPractice([words[0]], [source]);
  assert.equal(question.audioUrl, 'audio/alias');
  assert.equal(question.promptText, 'another name');
  const [withoutAudio] = buildPractice([words[0]], [{ ...source, prompt_audio_url: undefined }]);
  assert.equal(withoutAudio.audioUrl, undefined);
});

test('uses the authored image key for picture prompts and choices', () => {
  const [question] = buildPractice([words[2]], bank.filter(q => q.question_type === 'img_eng'));
  assert.equal(question.promptImageKey, 'picture-2');
  const [imageAnswer] = buildPractice([words[2]], bank.filter(q => q.question_type === 'eng_img'));
  assert.equal(imageAnswer.choices.find(c => c.id === 'C').image_key, 'picture-2');
});

test('does not silently generate exercises for an empty bank or unimported words', () => {
  assert.equal(buildPractice(words, []).length, 0);
  assert.equal(buildPractice([{ ...words[0], id: 'unimported' }], bank).length, 0);
  assert.equal(buildPractice(words, bank, words, 0).length, 0);
});

test('rejects malformed choices and missing audio; uses other valid authored formats', () => {
  const source = bank[0];
  const invalid = [
    { ...source, options: source.options.slice(0, 3) },
    { ...source, options: [source.options[0], source.options[0], ...source.options.slice(2)] },
    { ...source, answer: 'E' },
    { ...source, prompt_audio_url: undefined },
    { ...source, options: source.options.map(o => ({ ...o, value: 'same' })) },
    { ...source, question_type: 'toString' },
  ];
  for (const bad of invalid) assert.equal(buildPractice([words[0]], [bad]).length, 0);
  assert.equal(buildPractice([words[0]], [...invalid, bank.find(q => q.question_type === 'eng_thai')]).length, 1);
});

test('does not repeat a target even when the input includes duplicate words', () => {
  assert.equal(buildPractice([words[0], words[0]], bank).length, 1);
});

test('Next set covers remaining words before beginning a fresh cycle', () => {
  let current = buildPractice(words, bank);
  let completed = [];
  const seen = new Set(current.map(q => q.target.id));
  for (const size of [10, 10, 2]) {
    const next = buildNextPracticeSet(words, bank, words, completed, current);
    assert.equal(next.questions.length, size);
    for (const question of next.questions) {
      assert.ok(!seen.has(question.target.id));
      seen.add(question.target.id);
    }
    current = next.questions;
    completed = next.completedIds;
  }
  assert.equal(seen.size, 32);
  const fresh = buildNextPracticeSet(words, bank, words, completed, current);
  assert.equal(fresh.questions.length, 10);
  assert.equal(fresh.completedIds.length, 0);
});

test('selection checks immediately and repeated taps cannot change or double-score the answer', () => {
  const correct = { type: 'select', index: 0, choiceId: 'C', correctChoiceId: 'C' };
  const checked = practiceSessionReducer(initialPracticeSession, correct);
  assert.equal(checked.picked, 'C');
  assert.equal(checked.score, 1);
  assert.equal(practiceSessionReducer(checked, correct), checked);
  assert.equal(practiceSessionReducer(checked, { ...correct, choiceId: 'A' }), checked);
  const wrong = practiceSessionReducer(initialPracticeSession, { ...correct, choiceId: 'A' });
  assert.equal(wrong.score, 0);
  assert.equal(practiceSessionReducer(wrong, correct), wrong);
});

test('repeated next taps and delayed answers cannot skip or score another question', () => {
  const next = { type: 'advance', index: 0 };
  const advanced = practiceSessionReducer(initialPracticeSession, next);
  assert.equal(advanced.index, 1);
  assert.equal(advanced.score, 0);
  assert.equal(advanced.picked, null);
  assert.equal(practiceSessionReducer(advanced, next), advanced);
  assert.equal(practiceSessionReducer(advanced, { type: 'select', index: 0, choiceId: 'A', correctChoiceId: 'A' }), advanced);
  const checked = practiceSessionReducer(advanced, { type: 'select', index: 1, choiceId: 'A', correctChoiceId: 'A' });
  assert.equal(checked.score, 1);
  assert.equal(practiceSessionReducer(checked, { type: 'restart' }), initialPracticeSession);
});
