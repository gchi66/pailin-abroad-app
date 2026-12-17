/* global __dirname */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');
const tick = () => new Promise(resolve => setImmediate(resolve));
function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}
function setup({ buffering } = {}) {
  const timers = new Map();
  const players = [];
  const states = [];
  const waits = [];
  let activated = 0;
  const context = { exports: {}, AbortController,
    setTimeout: (callback, ms) => { const id = Symbol(); timers.set(id, { callback, ms }); return id; },
    clearTimeout: id => timers.delete(id),
    require: name => {
      assert.ok(name.endsWith('/audio-playback'));
      return { waitForAudioLoaded: async (player, current, timeout) => {
        waits.push(timeout);
        if (buffering) await buffering.promise;
        return current();
      } };
    },
  };
  runInNewContext(ts.transpileModule(readFileSync(join(__dirname, '../src/lib/daily-challenge-audio.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, context);
  const audio = context.exports.createDailyChallengeAudio({
    createPlayer: url => {
      const player = { url, plays: 0, pauses: 0, removed: false, seeks: [],
        play() { this.plays += 1; }, pause() { this.pauses += 1; }, remove() { this.removed = true; },
        async seekTo(value) { this.seeks.push(value); },
        addListener(event, listener) { this.listener = listener; return { remove() {} }; },
      };
      players.push(player);
      return player;
    },
    activate: async () => { activated += 1; },
    onState: value => states.push(value),
  });
  return { audio, players, states, timers, waits, activated: () => activated };
}

test('preload and an early tap share one request; loading is not reported as playing', async () => {
  const f = setup();
  const url = deferred();
  let requests = 0;
  f.audio.setSource(async () => { requests += 1; return url.promise; });
  const playing = f.audio.toggle();
  await f.audio.toggle();
  assert.equal(requests, 1);
  assert.equal(f.states.at(-1), 'loading');
  assert.equal(f.activated(), 0);
  url.resolve('clip');
  await playing;
  assert.equal(f.players[0].plays, 1);
  assert.equal(f.states.at(-1), 'playing');
  assert.equal(f.waits[0], 60000);
  assert.equal(f.timers.size, 0);
  f.audio.clear();
});

test('preloading buffers silently and playback waits for the download', async () => {
  const buffering = deferred();
  const f = setup({ buffering });
  f.audio.setSource(async () => 'clip');
  await tick();
  assert.equal(f.players[0].plays, 0);
  assert.equal(f.activated(), 0);
  const play = f.audio.toggle();
  await tick();
  assert.equal(f.states.at(-1), 'loading');
  buffering.resolve();
  await play;
  assert.equal(f.players[0].plays, 1);
  f.audio.clear();
});

test('moving to another question aborts the old request and prevents late playback', async () => {
  const f = setup();
  const oldUrl = deferred();
  let signal;
  f.audio.setSource(async value => { signal = value; return oldUrl.promise; });
  const oldPlay = f.audio.toggle();
  f.audio.setSource(async () => 'new clip');
  await oldPlay;
  assert.equal(signal.aborted, true);
  oldUrl.resolve('old clip');
  await tick();
  assert.deepEqual(f.players.map(player => player.url), ['new clip']);
  assert.equal(f.players[0].plays, 0);
  await f.audio.toggle();
  assert.equal(f.players[0].plays, 1);
  f.audio.clear();
});

test('answering while audio loads cancels playback but retains the prepared clip for replay', async () => {
  const f = setup();
  const url = deferred();
  f.audio.setSource(async () => url.promise);
  const play = f.audio.toggle();
  f.audio.pause();
  url.resolve('clip');
  await play;
  assert.equal(f.players[0].plays, 0);
  await f.audio.toggle();
  assert.equal(f.players[0].plays, 1);
  f.players[0].listener({ didJustFinish: true });
  await f.audio.toggle();
  assert.deepEqual(f.players[0].seeks, [0]);
  assert.equal(f.players[0].plays, 2);
  f.audio.clear();
});

test('the complete load has a 60-second deadline and timeout permits a fresh retry', async () => {
  const f = setup();
  let attempts = 0;
  let signal;
  f.audio.setSource(async value => { signal = value; attempts += 1; return attempts === 1 ? new Promise(() => {}) : 'retry clip'; });
  const play = f.audio.toggle();
  const timeout = [...f.timers.values()][0];
  assert.equal(timeout.ms, 60000);
  const rejected = assert.rejects(play, /tap play to try again/);
  timeout.callback();
  await rejected;
  assert.equal(signal.aborted, true);
  assert.equal(f.states.at(-1), 'idle');
  await f.audio.toggle();
  assert.equal(attempts, 2);
  assert.equal(f.players[0].plays, 1);
  f.audio.clear();
});

test('a failed background preload is retried on the next tap', async () => {
  const f = setup();
  let attempts = 0;
  f.audio.setSource(async () => { if (++attempts === 1) throw new Error('network'); return 'clip'; });
  await tick();
  assert.equal(f.states.at(-1), 'idle');
  await f.audio.toggle();
  assert.equal(attempts, 2);
  assert.equal(f.players[0].plays, 1);
  f.audio.clear();
});
