// Run with: node --test scripts/daily-challenge-rendering.test.cjs
/* global __dirname */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

function loadRenderer() {
  const react = {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat(Infinity) }),
    useRef: value => ({ current: value }),
    useState: value => [value, () => {}],
  };
  const load = path => {
    const context = { exports: {}, require: name => {
      if (name === 'react') return { __esModule: true, default: react, ...react };
      if (name === 'react-native') return {
        Image: 'Image', ScrollView: 'ScrollView', View: 'View', StyleSheet: { create: styles => styles },
      };
      if (name.endsWith('/daily-challenge-localization')) return load('src/lib/daily-challenge-localization.ts');
      if (name.endsWith('/PracticeExerciseUI')) return {
        PracticeSurface: 'PracticeSurface', PracticeSectionLabel: 'PracticeSectionLabel',
        practiceColors: {}, practicePresentation: {},
      };
      if (name.endsWith('/AppText')) return { AppText: 'AppText' };
      if (name.endsWith('/MotionPressable')) return { MotionPressable: 'Pressable' };
      if (name.endsWith('/LessonSnippetAudioButton')) return { LessonSnippetAudioButton: 'AudioButton' };
      if (name.endsWith('/ScriptAwareTextInput')) return { ScriptAwareTextInput: 'TextInput' };
      if (name.endsWith('/env')) return { env: {} };
      if (name.endsWith('/theme')) return { theme: { spacing: {}, colors: {}, typography: { fontFaces: { en: {}, th: {} } } } };
      if (name.endsWith('.webp')) return 'image';
      throw new Error(`Unexpected dependency ${name}`);
    } };
    runInNewContext(ts.transpileModule(readFileSync(join(__dirname, '..', path), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
    }).outputText, context);
    return context.exports;
  };
  return load('src/components/daily-challenge/DailyChallengeGrammarQuestion.tsx').DailyChallengeGrammarQuestion;
}

function nodes(tree) {
  if (!tree || typeof tree !== 'object') return [];
  return [tree, ...tree.children.flatMap(nodes)];
}
const item = {
  type: 'grammar', exercise_type: 'multiple_choice', display_type: 'CHOOSE THE ANSWER',
  prompt: 'Choose the correct words to complete the sentence.',
  content: { text: 'My luggage ___ in the car.', options: [{ label: 'A', text: 'is' }, { label: 'B', text: 'are' }] },
  content_th: { text: 'My luggage ___ in the car.\nกระเป๋าเดินทางของฉันอยู่ในรถ',
    options: [{ label: 'A', text: 'is' }, { label: 'B', text: 'are' }] },
};
const props = { item, answer: '', onChange: () => {}, disabled: false, language: 'th', needsRewrite: false, audioPlaying: false, onAudio: () => {} };

test('Thai MC keeps one English stem, only Thai translation lines, and no duplicate English options', () => {
  const render = loadRenderer();
  const rendered = nodes(render(props));
  const text = rendered.filter(node => node.type === 'AppText').map(node => node.children.join(''));
  assert.equal(text.filter(value => value === item.content.text).length, 1);
  assert.ok(text.includes('กระเป๋าเดินทางของฉันอยู่ในรถ'));
  assert.equal(text.filter(value => value === 'is').length, 1);
  assert.equal(text.filter(value => value === 'are').length, 1);
  assert.ok(!text.includes('เลือกคำที่ถูกต้องเพื่อเติมประโยคให้สมบูรณ์'));
  assert.equal(rendered.find(node => node.type === 'PracticeSectionLabel').props.label, 'เลือกคำตอบ');
});

test('English and Thai judgment questions use one lesson header, including the rewrite stage', () => {
  const render = loadRenderer();
  const question = { ...item, exercise_type: 'sentence_transform', display_type: 'CORRECT OR INCORRECT',
    prompt: 'Is this sentence correct or incorrect?', prompt_th: 'ประโยคนี้ถูกต้องหรือไม่ถูกต้อง',
    content: { text: 'She is at home.' } };
  for (const language of ['en', 'th']) {
    for (const needsRewrite of [false, true]) {
      const rendered = nodes(render({ ...props, item: question, language, needsRewrite }));
      const labels = rendered.filter(node => node.type === 'PracticeSectionLabel');
      assert.equal(labels.length, 1);
      assert.equal(labels[0].props.icon, '⌘');
      assert.equal(labels[0].props.label, needsRewrite
        ? language === 'th' ? 'แก้ไขประโยค' : 'FIX IT!'
        : language === 'th' ? 'ประโยคนี้ถูกต้องไหม' : 'IS THIS CORRECT?');
      const text = rendered.filter(node => node.type === 'AppText').map(node => node.children.join(''));
      assert.ok(!text.includes(question.prompt));
      assert.ok(!text.includes(question.prompt_th));
    }
  }
});

test('audio-only MC exposes the playback control inside the question card', () => {
  const render = loadRenderer();
  const onAudio = () => {};
  const tree = render({ ...props, onAudio, item: { ...item, content: { ...item.content, text: '', audio_key: '1.7_practice_03' } } });
  const surface = nodes(tree).find(node => node.type === 'PracticeSurface');
  const button = nodes(surface).find(node => node.type === 'AudioButton');
  assert.ok(button);
  assert.equal(button.props.onPress, onAudio);
});

test('wrong MC selection turns red and the correct choice turns green only after grading', () => {
  const render = loadRenderer();
  const idle = nodes(render({ ...props, answer: 'B' })).filter(node => node.type === 'Pressable');
  assert.ok(!idle[0].props.style.some(style => style?.borderColor === '#99C64F'));
  // A request in flight must not mark the selected choice wrong.
  const busy = nodes(render({ ...props, answer: 'B', disabled: true })).filter(node => node.type === 'Pressable');
  assert.ok(!busy[1].props.style.some(style => style?.borderColor === '#FF5858'));
  const graded = nodes(render({ ...props, answer: 'B', disabled: true, correct: false, correctOption: 'A' })).filter(node => node.type === 'Pressable');
  assert.ok(graded[0].props.style.some(style => style?.borderColor === '#99C64F'));
  assert.ok(graded[1].props.style.some(style => style?.borderColor === '#FF5858'));
});

test('authored challenge prompts appear once before the stem in the selected language', () => {
  const render = loadRenderer();
  for (const [language, prompt_th, expected] of [
    ['en', 'คำไหนเหมาะกับประโยคนี้?', 'Which word fits?'],
    ['th', 'คำไหนเหมาะกับประโยคนี้?', 'คำไหนเหมาะกับประโยคนี้?'],
    ['th', '  ', 'Which word fits?'],
  ]) {
    const question = { ...item, show_prompt: true, prompt: 'Which word fits? [img:runner]', prompt_th };
    const rendered = nodes(render({ ...props, item: question, language }));
    const text = rendered.filter(node => node.type === 'AppText').map(node => node.children.join(''));
    assert.equal(text.filter(value => value === expected).length, 1);
    assert.ok(text.indexOf(expected) < text.indexOf(item.content.text));
    assert.ok(!text.some(value => value.includes('[img:')));
  }
});
