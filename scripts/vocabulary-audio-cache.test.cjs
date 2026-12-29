/* global __dirname */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');
const tick = () => new Promise(resolve => setImmediate(resolve));

function setup(download, limit) {
  const context = { exports: {}, require: () => ({ Asset: {} }) };
  runInNewContext(ts.transpileModule(readFileSync(join(__dirname, '../src/lib/vocabulary-audio-cache.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, context);
  return context.exports.createVocabularyAudioCache(download, limit);
}

test('preloading and a tap share the download, and later plays reuse it', async () => {
  let finish;
  let downloads = 0;
  const cache = setup(() => { downloads += 1; return new Promise(resolve => { finish = resolve; }); });
  cache.preload(['apple', 'apple']);
  const playing = cache.load('apple');
  await tick();
  assert.equal(downloads, 1);
  finish('local-apple');
  assert.equal(await playing, 'local-apple');
  assert.equal(await cache.load('apple'), 'local-apple');
  assert.equal(downloads, 1);
});

test('failed background downloads can be retried by playback', async () => {
  let downloads = 0;
  const cache = setup(async () => {
    if (++downloads === 1) throw new Error('offline');
    return 'local-apple';
  });
  cache.preload(['apple']);
  await tick();
  assert.equal(await cache.load('apple'), 'local-apple');
  assert.equal(downloads, 2);
});

test('leaving the viewport stops queued preloads', async () => {
  const requested = [];
  let finish;
  const cache = setup(url => {
    requested.push(url);
    return new Promise(resolve => { finish = resolve; });
  });
  const cancel = cache.preload(['apple', 'banana', 'mango']);
  await tick();
  cancel();
  finish('local-apple');
  await tick();
  assert.deepEqual(requested, ['apple']);
});

test('retains a bounded cache and evicts the least recently used clip', async () => {
  const requested = [];
  const cache = setup(async url => { requested.push(url); return `local-${url}`; }, 2);
  await cache.load('apple');
  await cache.load('banana');
  await cache.load('apple');
  await cache.load('mango');
  await cache.load('banana');
  assert.deepEqual(requested, ['apple', 'banana', 'mango', 'banana']);
});
