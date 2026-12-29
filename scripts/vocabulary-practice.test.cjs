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
const { buildPractice, answerValue } = context.exports;
const words = Array.from({ length: 32 }, (_, id) => ({
  id: String(id), word_en: 'word ' + id, meaning_th: 'คำที่ ' + id,
  word_audio_url: 'audio/' + id, image_key: 'picture-' + id, image_url: 'images/' + id,
}));

test('mixes all seven formats with distinct targets and valid shuffled choices', () => {
  for (let run = 0; run < 100; run++) {
    const questions = buildPractice(words, words);
    assert.equal(questions.length, 10);
    assert.equal(new Set(questions.map(q => q.target.id)).size, 10);
    assert.equal(new Set(questions.slice(0, 7).map(q => q.prompt + q.answer)).size, 7);
    for (const q of questions) {
      assert.equal(q.choices.length, q.answer === 'image' ? 4 : 3);
      assert.equal(new Set(q.choices.map(word => answerValue(word, q.answer))).size, q.choices.length);
      assert.equal(q.choices.filter(word => word.id === q.target.id).length, 1);
    }
  }
});

test('can practice one bookmark and use the rest of its topic for distractors', () => {
  const questions = buildPractice([words[2]], words);
  assert.equal(questions.length, 1);
  assert.equal(questions[0].target.id, words[2].id);
  assert.equal(buildPractice([words[2]], [words[2]]).length, 0);
});

test('falls back to bilingual text with missing audio and images', () => {
  const textOnly = words.map(w => ({ ...w, word_audio_url: '', image_url: '' }));
  const questions = buildPractice(textOnly, textOnly);
  assert.equal(questions.length, 10);
  for (const q of questions) {
    assert.ok(['english', 'thai'].includes(q.prompt));
    assert.notEqual(q.answer, 'image');
  }
});
