// Run with: node --test scripts/daily-challenge-recording.test.cjs
/* global __dirname */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

function load(path, require) {
  const compiled = ts.transpileModule(readFileSync(join(__dirname, '..', path), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
  }).outputText;
  const context = { exports: {}, require, console: { warn() {} } };
  runInNewContext(compiled, context);
  return context.exports;
}
const { createAudioPlaybackGate } = load('src/lib/audio-playback-gate.ts');
const tick = () => new Promise(resolve => setImmediate(resolve));
function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test('recording waits for pending playback session changes and cancels delayed playback', async () => {
  const gate = createAudioPlaybackGate();
  const activation = deferred();
  let played = false;
  const playback = gate.run(async current => {
    await activation.promise;
    if (current()) played = true;
  });
  await tick();
  let drained = false;
  const stopped = gate.stop().then(() => { drained = true; });
  await tick();
  assert.equal(drained, false);
  activation.resolve();
  await Promise.all([playback, stopped]);
  assert.equal(played, false);
  assert.equal(drained, true);
  await gate.run(async current => { played = current(); });
  assert.equal(played, true);
});

test('a failed playback operation does not block later recording or playback', async () => {
  const gate = createAudioPlaybackGate();
  await assert.rejects(gate.run(async () => { throw new Error('session unavailable'); }));
  await gate.stop();
  let ran = false;
  await gate.run(async () => { ran = true; });
  assert.equal(ran, true);
});

test('stopping answer feedback drains activation and prevents a late sound', async () => {
  const activation = deferred();
  let played = 0;
  let paused = 0;
  const { useAnswerFeedbackSound } = load('src/hooks/use-answer-feedback-sound.ts', name => {
    if (name === 'react') return { useMemo: fn => fn(), useCallback: fn => fn, useEffect() {} };
    if (name === 'expo-audio') return { useAudioPlayer: () => ({
      isLoaded: true, pause: () => { paused += 1; }, play: () => { played += 1; }, seekTo: async () => {},
    }) };
    if (name.endsWith('/SpeakingCoachLoader')) return { SpeakingCoachLoader: function SpeakingCoachLoader() {} };
    if (name.endsWith('/audio-playback-gate')) return { createAudioPlaybackGate };
    if (name.endsWith('/audio-session')) return { activatePlaybackAudioSession: () => activation.promise };
    return {};
  });
  const sound = useAnswerFeedbackSound();
  const playing = sound(true);
  await tick();
  let ready = false;
  const stopped = sound.stop().then(() => { ready = true; });
  await tick();
  assert.equal(ready, false);
  assert.equal(paused, 2);
  activation.resolve();
  await Promise.all([playing, stopped]);
  assert.equal(ready, true);
  assert.equal(played, 0);
});

// Exercise the screen's actual handlers with native audio mocked. Hardware
// activation itself still needs a physical iPhone check.
function speaking({ loadPrompt = async () => true, permission = true, beforeRecord = async () => {}, prepare = async () => {}, playback = async () => {}, simulated = false, onSubmit = async () => {}, onRetry = () => {}, answer = null, attemptNumber = 1 } = {}) {
  const calls = [];
  const alerts = [];
  const cleanups = [];
  const state = [];
  const appState = { currentState: 'active' };
  const hooks = [];
  const effectDeps = new Map();
  const playerOptions = [];
  let cursor = 0;
  const react = {
    createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
    useRef: current => { const index = cursor++; return hooks[index] ??= { current }; },
    useMemo: fn => { const index = cursor++; return hooks[index] ??= fn(); },
    useState: initial => {
      const index = cursor++;
      if (!(index in hooks)) hooks[index] = initial;
      return [hooks[index], value => { hooks[index] = typeof value === 'function' ? value(hooks[index]) : value; state.push(hooks[index]); }];
    },
    useEffect: (fn, deps) => {
      const index = cursor++;
      const previous = effectDeps.get(index);
      if (!previous || !deps || deps.some((value, i) => value !== previous[i])) {
        effectDeps.set(index, deps);
        cleanups.push(fn());
      }
    },
  };
  const player = { pause: () => calls.push('pause'), play: () => calls.push('play'), seekTo: async () => {}, replace: () => calls.push('reload') };
  const recorder = {
    uri: 'file:///recording.wav',
    prepareToRecordAsync: async () => { calls.push('prepare'); await prepare(); },
    record: () => calls.push('record'),
    stop: async () => calls.push('stop'),
  };
  const { DailyChallengeSpeakingQuestion } = load('src/components/daily-challenge/DailyChallengeSpeakingQuestion.tsx', name => {
    if (name === 'react') return { ...react, default: react };
    if (name === 'react-native') return { Platform: { OS: 'ios' }, AppState: appState, StyleSheet: { create: s => s }, Alert: { alert: (...args) => alerts.push(args) } };
    if (name === 'expo-audio') return {
      RecordingPresets: { HIGH_QUALITY: { ios: {} } }, IOSOutputFormat: { LINEARPCM: 'pcm' }, AudioQuality: { HIGH: 1 },
      useAudioRecorder: () => recorder, useAudioRecorderState: () => ({ durationMillis: 2000 }),
      useAudioPlayer: (source, options) => { playerOptions.push({ source, options }); return player; }, useAudioPlayerStatus: () => ({}),
      requestRecordingPermissionsAsync: async () => { calls.push('permission'); return { granted: permission }; },
      setAudioModeAsync: async mode => { assert.equal(mode.allowsRecording, true); calls.push('mode'); },
      setIsAudioActiveAsync: async () => { throw new Error('Redundant manual activation'); },
    };
    if (name.endsWith('/SpeakingCoachLoader')) return { SpeakingCoachLoader: function SpeakingCoachLoader() {} };
    if (name.endsWith('/audio-playback-gate')) return { createAudioPlaybackGate };
    if (name.endsWith('/audio-session')) return { activatePlaybackAudioSession: async () => { calls.push('playback-mode'); await playback(); } };
    if (name.endsWith('/audio-playback')) return { waitForAudioLoaded: async (player, current, timeout) => loadPrompt(current, timeout) };
    if (name.endsWith('/daily-challenge-audio')) return { DAILY_CHALLENGE_AUDIO_TIMEOUT_MS: 60000 };
    if (name.endsWith('/theme')) return { theme: { colors: {}, borderWidths: {}, typography: { fontFaces: { en: {} } } } };
    if (name.endsWith('/PracticeExerciseUI')) return { practiceColors: {}, PracticeAnswerFooter: function PracticeAnswerFooter() {} };
    return {};
  });
  const props = {
    item: { practice_type: 'open', examples: [], prompt_en: 'Hello?', prompt_audio_url: 'audio' },
    language: 'en', bottomInset: 0, simulated, onSubmit, onRetry, answer, attemptNumber, onCannotSpeak: async () => {},
    onBeforeRecord: async () => { calls.push('drain'); await beforeRecord(); },
  };
  let tree;
  const render = (next = {}) => { Object.assign(props, next); cursor = 0; tree = DailyChallengeSpeakingQuestion(props); };
  render();
  function find(node, label) {
    if (!node || typeof node !== 'object') return;
    if (node.props?.accessibilityLabel === label || node.type?.name === label) return node;
    for (const child of [node.props?.children].flat(Infinity)) {
      const found = find(child, label);
      if (found) return found;
    }
  }
  return { calls, alerts, state, appState, playerOptions, render, unmount: () => cleanups.forEach(fn => fn?.()),
    node: label => find(tree, label),
    start: () => find(tree, 'Start recording').props.onPress(),
    retry: () => find(tree, 'Record another attempt').props.onPress(),
    play: () => find(tree, "Play Pailin's question").props.onPress(),
    stop: () => find(tree, 'PulsingRecordingControl').props.onPress(),
    submit: () => find(tree, 'PracticeAnswerFooter').props.onPrimary(),
    playRecording: () => find(tree, 'Play your recording').props.onPress(),
  };
}

test('rapid record taps start one recorder after playback has drained', async () => {
  const drained = deferred();
  const screen = speaking({ beforeRecord: () => drained.promise });
  screen.start(); screen.start();
  await tick();
  assert.equal(screen.calls.filter(call => call === 'permission').length, 1);
  assert.equal(screen.calls.includes('prepare'), false);
  drained.resolve();
  await tick();
  assert.deepEqual(screen.calls.filter(call => ['drain', 'mode', 'prepare', 'record'].includes(call)), ['drain', 'mode', 'prepare', 'record']);
  assert.equal(screen.alerts.length, 0);
});

test('denied microphone permission never switches the audio session', async () => {
  const screen = speaking({ permission: false });
  screen.start(); await tick();
  assert.deepEqual(screen.calls, ['permission']);
  assert.equal(screen.alerts[0][0], 'Microphone permission needed');
});

test('preparation failure restores playback and permits a fresh retry', async () => {
  let attempts = 0;
  const screen = speaking({ prepare: async () => { if (++attempts === 1) throw new Error('Session activation failed'); } });
  screen.start(); await tick();
  assert.equal(screen.calls.includes('record'), false);
  assert.equal(screen.calls.includes('playback-mode'), true);
  assert.equal(screen.alerts[0][0], 'Could not record');
  screen.start(); await tick();
  assert.equal(attempts, 2);
  assert.equal(screen.calls.filter(call => call === 'record').length, 1);
});

test('pending prompt playback cannot restart after capture has been requested', async () => {
  const activation = deferred();
  const screen = speaking({ playback: () => activation.promise });
  screen.play(); await tick();
  screen.start(); await tick();
  assert.equal(screen.calls.includes('prepare'), false);
  activation.resolve(); await tick();
  assert.equal(screen.calls.includes('play'), false);
  assert.equal(screen.calls.includes('record'), true);
});

test('leaving during startup prevents recording', async () => {
  const drained = deferred();
  const screen = speaking({ beforeRecord: () => drained.promise });
  screen.start(); await tick();
  screen.unmount(); drained.resolve(); await tick();
  assert.equal(screen.calls.includes('prepare'), false);
  assert.equal(screen.calls.includes('record'), false);
});

for (const simulated of [false, true]) {
  test(`${simulated ? 'preview' : 'live'} stop only saves a recording; evaluation requires explicit submission`, async () => {
    const submitted = [];
    const evaluation = deferred();
    const screen = speaking({ simulated, onSubmit: async uri => { submitted.push(uri); await evaluation.promise; } });
    screen.start(); await tick(); screen.render();
    screen.stop(); await tick(); screen.render();
    assert.equal(screen.state.includes('review'), true);
    assert.equal(submitted.length, 0);
    screen.playRecording(); await tick();
    assert.equal(screen.calls.includes('play'), true);
    screen.submit(); screen.submit(); await tick();
    assert.deepEqual(submitted, ['file:///recording.wav']);
    evaluation.resolve(); await tick();
  });
}

test('submission uses the same footer label and evaluation loader as Speaking Coach', () => {
  const screen = speaking();
  const footer = screen.node('PracticeAnswerFooter');
  assert.equal(footer.props.labels.check, 'SUBMIT ANSWER');
  assert.equal(footer.props.disabled, true);
  screen.render({ evaluating: true });
  assert.ok(screen.node('SpeakingCoachLoader'));
  assert.equal(screen.node('PracticeAnswerFooter'), undefined);
});

test('retry feedback starts a second recording instead of continuing to the next question', async () => {
  let retries = 0;
  let continued = 0;
  const screen = speaking({ answer: { requires_retry: true, retry_allowed: true, evaluation: { status: 'retry' } },
    attemptNumber: 2, onRetry: () => { retries += 1; } });
  screen.render({ onContinue: () => { continued += 1; } });
  screen.retry(); await tick();
  assert.equal(retries, 1);
  assert.equal(continued, 0);
  assert.equal(screen.calls.filter(value => value === 'record').length, 1);
});


test('speaking reference audio downloads first, shows loading, and allows 60 seconds', async () => {
  const loaded = deferred();
  let timeout;
  const screen = speaking({ loadPrompt: async (current, limit) => { timeout = limit; await loaded.promise; return current(); } });
  assert.equal(screen.playerOptions[0].options.downloadFirst, true);
  const playing = screen.play();
  await tick();
  screen.render();
  assert.equal(screen.node("Play Pailin's question").props.accessibilityState.busy, true);
  assert.equal(screen.node("Play Pailin's question").props.disabled, true);
  assert.equal(timeout, 60000);
  assert.equal(screen.calls.includes('play'), false);
  loaded.resolve();
  await playing;
  await tick();
  screen.render();
  assert.equal(screen.node("Play Pailin's question").props.accessibilityState.busy, false);
  assert.equal(screen.calls.includes('play'), true);
});

test('a failed reference clip reloads on the next tap instead of reusing the failed source', async () => {
  let attempts = 0;
  const screen = speaking({ loadPrompt: async () => { if (++attempts === 1) throw new Error('network timeout'); return true; } });
  await screen.play();
  await tick();
  screen.render();
  assert.equal(screen.alerts[0][0], 'Audio unavailable');
  assert.ok(screen.alerts[0][1].includes('try again'));
  assert.equal(screen.node("Play Pailin's question").props.disabled, false);
  await screen.play();
  await tick();
  assert.equal(screen.calls.filter(call => call === 'reload').length, 1);
  assert.equal(screen.calls.filter(call => call === 'play').length, 1);
});
