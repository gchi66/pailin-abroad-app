/* global __dirname */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

function loadApi(fetch) {
  const context = { exports: {}, fetch, require: name => {
    if (name.endsWith('/env')) return { env: { apiBaseUrl: 'https://api.example/' } };
    throw new Error(name);
  } };
  runInNewContext(ts.transpileModule(readFileSync(join(__dirname, '../src/api/vocabulary.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, context);
  return context.exports;
}

test('resolves Drive proxy URLs for word, variant, example, and exercise audio', async () => {
  const requests = [];
  const api = loadApi(async url => {
    requests.push(url);
    return { ok: true, json: async () => url.endsWith('/questions') ? { questions: [{
      prompt_audio_url: '/api/vocabulary/audio/apple_2.mp3?v=revision', options: [{ label: 'A', value: 'apple' }],
    }] } : { topic: {}, entries: [{ word_audio_url: '/api/vocabulary/audio/apple_1.mp3?v=revision',
      example_audio_url: '/api/vocabulary/audio/apple_2.mp3?v=revision',
      word_variants: [{ audio_url: '/api/vocabulary/audio/apple_1.mp3?v=revision' }],
      examples: [{ audio_url: '/api/vocabulary/audio/apple_2.mp3?v=revision' }],
    }] } };
  });
  const data = await api.getVocabularyCollection('fruit', true);
  assert.equal(requests.length, 2);
  assert.equal(data.entries[0].word_audio_url, 'https://api.example/api/vocabulary/audio/apple_1.mp3?v=revision');
  assert.equal(data.entries[0].word_variants[0].audio_url, data.entries[0].word_audio_url);
  assert.equal(data.entries[0].examples[0].audio_url, data.entries[0].example_audio_url);
  assert.equal(data.questions[0].prompt_audio_url, data.entries[0].example_audio_url);
  assert.equal(data.questions[0].options[0].value, 'apple');
});

test('supports old absolute audio URLs and does not fetch questions for word lists', async () => {
  const requests = [];
  const api = loadApi(async url => {
    requests.push(url);
    return { ok: true, json: async () => ({ topic: {}, entries: [{
      word_audio_url: 'https://storage.example/apple_1.mp3', example_audio_url: 'https://storage.example/apple_2.mp3',
    }] }) };
  });
  const data = await api.getVocabularyCollection('fruit');
  assert.equal(requests.length, 1);
  assert.equal(data.entries[0].word_audio_url, 'https://storage.example/apple_1.mp3');
});
