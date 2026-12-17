// Run with: node --test scripts/daily-challenge-api.test.cjs
/* global __dirname */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

function api({ ok = true, payload = { is_correct: true, evaluation: { status: 'pass', transcript: 'Real answer' } } } = {}) {
  const requests = [];
  class Form {
    fields = new Map();
    append(key, value) { this.fields.set(key, value); }
  }
  const context = { exports: {}, FormData: Form,
    require: name => {
      if (name === 'expo-file-system') return { File: class File { constructor(uri) { this.uri = uri; } } };
      if (name.endsWith('/env')) return { env: { apiBaseUrl: 'https://api.test' } };
      if (name.endsWith('/supabase')) return { supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'test-token' } } }) } } };
      throw new Error(`Unexpected dependency ${name}`);
    },
    fetch: async (url, init) => { requests.push({ url, ...init }); return { ok, json: async () => payload }; },
  };
  const compiled = ts.transpileModule(readFileSync(join(__dirname, '../src/api/daily-challenge.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  runInNewContext(compiled, context);
  return { ...context.exports, requests };
}

test('audio URL lookup forwards cancellation so leaving or timing out stops the request', async () => {
  const client = api({ payload: { url: 'https://audio.test/clip.mp3' } });
  const controller = new AbortController();
  assert.equal(await client.fetchDailyChallengeAudioUrl({ id: 'word' }, controller.signal), 'https://audio.test/clip.mp3');
  assert.equal(client.requests[0].signal, controller.signal);
});

test('real preview submits the recording and retry context to an isolated evaluation endpoint', async () => {
  const client = api();
  const previous = { status: 'retry', feedback_en: 'Try a complete sentence' };
  const result = await client.evaluateDailyChallengePreviewSpeakingItem('123', 'file:///answer.wav', { name: 'answer.wav', mimeType: 'audio/wav' }, 2, 1, previous);
  const request = client.requests[0];
  assert.equal(request.url, 'https://api.test/api/daily-challenge/preview/speaking-evaluate');
  assert.equal(request.method, 'POST');
  assert.equal(request.body.fields.get('audio').uri, 'file:///answer.wav');
  assert.equal(request.body.fields.get('question_id'), '123');
  assert.equal(request.body.fields.get('instructional_attempt_number'), '2');
  assert.equal(request.body.fields.get('unclear_audio_count'), '1');
  assert.equal(request.body.fields.get('previous_evaluation'), JSON.stringify(previous));
  assert.equal(result.evaluation.transcript, 'Real answer');
});

test('missing or failing real preview evaluation never falls back to a simulated pass', async () => {
  const client = api({ ok: false, payload: { error: 'Speaking preview unavailable' } });
  await assert.rejects(client.evaluateDailyChallengePreviewSpeakingItem('123', 'file:///answer.wav', { name: 'answer.wav' }, 1, 0, null), /Speaking preview unavailable/);
  assert.equal(client.requests.length, 1);
});

test('preview question loading reads the selected speaking format without starting a session', async () => {
  const client = api({ payload: { id: '123', type: 'speaking', practice_type: 'translation' } });
  const result = await client.fetchDailyChallengePreviewSpeakingQuestion('translation');
  assert.equal(client.requests[0].url, 'https://api.test/api/daily-challenge/preview/speaking-question?practice_type=translation');
  assert.equal(client.requests[0].method, 'GET');
  assert.equal(result.practice_type, 'translation');
});
