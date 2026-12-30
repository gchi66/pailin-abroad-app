/* global __dirname */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const React = require('react');
const ts = require('typescript');

const root = join(__dirname, '..');
function compile(source, require) {
  const context = { exports: {}, require };
  runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
  }).outputText, context);
  return context.exports;
}
const logic = compile(readFileSync(join(root, 'src/lib/vocabulary-practice.ts'), 'utf8'));

function mount(questions) {
  const slots = [];
  const exits = [];
  let cursor = 0;
  const state = initial => {
    const slot = cursor++;
    if (!(slot in slots)) slots[slot] = typeof initial === 'function' ? initial() : initial;
    return [slots[slot], next => { slots[slot] = typeof next === 'function' ? next(slots[slot]) : next; }];
  };
  const react = { ...React, useState: state, useCallback: fn => fn,
    useReducer: (reducer, initial) => {
      const slot = cursor++;
      if (!(slot in slots)) slots[slot] = initial;
      return [slots[slot], action => { slots[slot] = reducer(slots[slot], action); }];
    } };
  const source = readFileSync(join(root, 'app/(tabs)/resources/vocabulary/practice.tsx'), 'utf8');
  const { Session } = compile(source + '\nexport { Session };', name => {
    if (name === 'react') return { __esModule: true, default: react, ...react };
    if (name === 'react-native') return { Pressable: 'Pressable', ScrollView: 'ScrollView', View: 'View', StyleSheet: { create: value => value } };
    if (name === 'expo-image') return { Image: 'Image' };
    if (name === 'expo-router') return { useFocusEffect() {}, useLocalSearchParams: () => ({ topic: 'fruit' }),
      useRouter: () => ({ dismissTo: route => exits.push(route) }) };
    if (name === 'react-native-svg') return { default: 'Svg', Path: 'Path' };
    if (name.includes('@expo/vector-icons')) return 'Icon';
    if (name.endsWith('/vocabulary-practice')) return { ...logic, buildPractice: () => questions };
    if (name.endsWith('/ui-language-context')) return { useUiLanguage: () => ({ uiLanguage: 'en' }) };
    if (name.endsWith('/vocabulary/controls')) return { s: {}, blue: '#2861ED', audioBlue: '#2563EB', green: '#BCE86C',
      useCopy: () => en => en, useExit: () => () => {}, useClip: () => ({ stop() {}, play() {}, state: 'idle' }), Play: 'Play' };
    for (const component of ['AppText', 'Button', 'MotionPressable', 'VocabularyImage', 'LanguageToggle', 'VocabularyResult']) {
      if (name.endsWith('/' + component)) return { [component]: component };
    }
    if (name.endsWith('/Catalog')) return {};
    if (name.endsWith('/vocabulary-audio-cache')) return { vocabularyAudioCache: {} };
    if (name.endsWith('.webp')) return 'illustration';
    throw new Error('Unexpected dependency: ' + name);
  });
  const render = () => { cursor = 0; return Session({ targets: [], pool: [], bank: [] }); };
  render.exits = exits;
  return render;
}

function nodes(node) {
  if (!node || typeof node !== 'object') return [];
  return [node, ...[node.props?.children].flat(Infinity).flatMap(nodes)];
}
function question(id, answer = 'english') {
  return { id, target: { id }, type: answer === 'image' ? 'eng_img' : 'thai_eng', prompt: 'thai', answer,
    promptText: 'แอปเปิล', correctChoiceId: 'C', promptImageKey: '',
    choices: Array.from('ABCD', label => ({ id: label, value: 'choice ' + label, word_en: 'word ' + label, image_key: 'image-' + label })) };
}
const choices = tree => nodes(tree).filter(node => node.props.accessibilityRole === 'radio');
const nextButton = tree => nodes(tree).find(node => node.type === 'Button');

test('tapping an answer immediately reveals the outcome and enables Next question', () => {
  const render = mount([question('first'), question('second')]);
  let tree = render();
  assert.equal(choices(tree).length, 4);
  assert.equal(nextButton(tree).props.title, 'Next question');
  assert.equal(nextButton(tree).props.disabled, true);
  const oldAnswer = choices(tree).find(node => node.props.accessibilityLabel === 'choice C');
  oldAnswer.props.onPress();
  oldAnswer.props.onPress();
  tree = render();
  assert.ok(choices(tree).every(node => node.props.disabled));
  assert.equal(nextButton(tree).props.disabled, false);
  assert.equal(nodes(tree).filter(node => node.props.name === 'check-circle').length, 1);
  const next = nextButton(tree);
  next.props.onPress();
  next.props.onPress();
  oldAnswer.props.onPress();
  tree = render();
  assert.equal(nextButton(tree).props.disabled, true);
  choices(tree).find(node => node.props.accessibilityLabel === 'choice A').props.onPress();
  tree = render();
  assert.equal(nodes(tree).filter(node => node.props.name === 'cancel').length, 1);
  assert.equal(nodes(tree).filter(node => node.props.name === 'check-circle').length, 1);
  nextButton(tree).props.onPress();
  const result = render();
  assert.equal(result.type, 'VocabularyResult');
  assert.equal(result.props.score, 1);
  assert.equal(result.props.total, 2);
  result.props.onRedoSet();
  tree = render();
  assert.equal(nextButton(tree).props.disabled, true);
  assert.equal(choices(tree)[0].props.accessibilityLabel, 'choice A');
  choices(tree).find(node => node.props.accessibilityLabel === 'choice C').props.onPress();
  nextButton(render()).props.onPress();
  choices(render()).find(node => node.props.accessibilityLabel === 'choice C').props.onPress();
  nextButton(render()).props.onPress();
  const redone = render();
  assert.equal(redone.props.score, 2);
  redone.props.onExit();
  assert.equal(render.exits[0].pathname, '/(tabs)/resources/vocabulary/review');
  assert.equal(render.exits[0].params.topic, 'fruit');
});

test('an unavailable image disables answering and remains skippable without scoring', () => {
  const render = mount([question('pictures', 'image'), question('text')]);
  let tree = render();
  nodes(tree).find(node => node.type === 'VocabularyImage').props.onError();
  tree = render();
  assert.ok(choices(tree).every(node => node.props.disabled));
  assert.equal(nextButton(tree).props.disabled, true);
  const skip = nodes(tree).find(node => node.type === 'Pressable' && node.props.children?.props?.children === 'Skip');
  assert.ok(skip);
  skip.props.onPress();
  tree = render();
  assert.ok(choices(tree).every(node => !node.props.disabled));
});

test('an image failing after an answer does not block the next question', () => {
  const render = mount([question('pictures', 'image'), question('text')]);
  let tree = render();
  choices(tree)[0].props.onPress();
  tree = render();
  nodes(tree).find(node => node.type === 'VocabularyImage').props.onError();
  tree = render();
  assert.equal(nextButton(tree).props.disabled, false);
  nextButton(tree).props.onPress();
  tree = render();
  assert.equal(nextButton(tree).props.disabled, true);
  assert.ok(choices(tree).every(node => !node.props.disabled));
});
