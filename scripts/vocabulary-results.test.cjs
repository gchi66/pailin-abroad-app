/* global __dirname */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const context = { exports: {}, require: name => {
  if (name === 'react') return require('react');
  if (name === 'react-native') return { Image: { resolveAssetSource: () => ({ width: 1608, height: 1116 }) },
    ScrollView: 'ScrollView', View: 'View', StyleSheet: { create: value => value, absoluteFill: {} }, useWindowDimensions: () => ({ width: 390 }) };
  if (name === 'react-native-safe-area-context') return { useSafeAreaInsets: () => ({ top: 44, bottom: 34 }) };
  if (name === 'react-native-svg') return { default: 'Svg', Polygon: 'Polygon' };
  if (name.endsWith('/theme')) return { theme: { colors: { text: '#222222' } } };
  if (name.endsWith('/AppText')) return { AppText: 'AppText' };
  if (name.endsWith('/MotionPressable')) return { MotionPressable: 'Pressable' };
  return name;
} };
runInNewContext(ts.transpileModule(readFileSync(join(__dirname,
  '../src/components/daily-challenge/DailyChallengeCompletionLayout.tsx'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
}).outputText, context);

function elements(node) {
  if (!node || typeof node !== 'object') return [];
  return [node, ...[node.props?.children].flat(Infinity).flatMap(elements)];
}

for (const total of [5, 10]) {
  test(`results show correct scores and illustration for all scores out of ${total}`, () => {
    for (let score = 0; score <= total; score++) {
      const tree = context.exports.DailyChallengeCompletionLayout({ score,
        ...(total === 10 ? { total } : {}), language: 'en', onClose() {}, children: null });
      const nodes = elements(tree);
      assert.ok(nodes.some(node => node.props?.accessibilityLabel === `${score} out of ${total}`));
      const tier = score === total ? 'high' : score / total >= 0.6 ? 'mid' : 'low';
      assert.ok(nodes.some(node => node.props?.source?.includes(`daily-challenge-${tier}-score.webp`)));
      const expected = score === total ? 'Amazing!' : score / total >= 0.6 ? 'Nice work!' : 'Keep going!';
      assert.ok(nodes.some(node => node.props?.children === expected));
      assert.ok(nodes.some(node => Array.isArray(node.props?.children) && node.props.children.join('') === `${score}/${total}`));
    }
  });
}

test('vocabulary close action has its own label and Thai score uses the supplied total', () => {
  const tree = context.exports.DailyChallengeCompletionLayout({ score: 7, total: 10, language: 'th',
    closeLabel: 'กลับไปหน้าคำศัพท์', bannerLabel: 'ผลการฝึกคำศัพท์', onClose() {}, children: null });
  const nodes = elements(tree);
  for (const label of ['กลับไปหน้าคำศัพท์', 'ผลการฝึกคำศัพท์', 'ได้ 7 จาก 10 คะแนน']) {
    assert.ok(nodes.some(node => node.props?.accessibilityLabel === label));
  }
});

let resultLanguage = 'en';
const resultContext = { exports: {}, require: name => {
  if (name === 'react') return require('react');
  if (name === 'react-native') return { ScrollView: 'ScrollView', View: 'View', StyleSheet: { create: value => value, absoluteFill: {} } };
  if (name === 'expo-image') return { Image: 'Image' };
  if (name === 'react-native-safe-area-context') return { useSafeAreaInsets: () => ({ top: 44, bottom: 34 }) };
  if (name.includes('@expo/vector-icons')) return 'Icon';
  if (name.endsWith('/ui-language-context')) return { useUiLanguage: () => ({ uiLanguage: resultLanguage }) };
  if (name.endsWith('/controls')) return { audioBlue: '#2563EB', useCopy: () => (en, th) => resultLanguage === 'th' ? th : en };
  if (name.endsWith('/theme')) return { theme: { colors: {} } };
  for (const component of ['AppText', 'BackAction', 'Button', 'LanguageToggle', 'MotionPressable', 'ResponsivePageShell']) {
    if (name.endsWith('/' + component)) return { [component]: component };
  }
  if (name.endsWith('.webp')) return name;
  throw new Error('Unexpected dependency: ' + name);
} };
runInNewContext(ts.transpileModule(readFileSync(join(__dirname,
  '../src/components/vocabulary/VocabularyResult.tsx'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
}).outputText, resultContext);

test('vocabulary results use actual totals, score headlines, and the supplied thumbs-up artwork', () => {
  resultLanguage = 'en';
  for (const total of [2, 5, 10]) {
    for (let score = 0; score <= total; score++) {
      const nodes = elements(resultContext.exports.VocabularyResult({ score, total }));
      assert.ok(nodes.some(n => n.props.accessibilityLabel === `${score} / ${total} correct`));
      const title = score === total ? 'Amazing!' : score / total >= 0.6 ? 'Good job!' : 'Nice effort!';
      assert.ok(nodes.some(n => n.props.children === title));
      assert.ok(nodes.some(n => n.props.source?.endsWith('speaking-practice-good-job.webp')));
      const progress = nodes.find(n => n.props.accessibilityRole === 'progressbar');
      assert.equal(progress.props.accessibilityValue.now, total);
      assert.equal(progress.props.accessibilityValue.max, total);
    }
  }
});

test('result actions have distinct next/redo callbacks and both exits return to words', () => {
  resultLanguage = 'en';
  const calls = [];
  const nodes = elements(resultContext.exports.VocabularyResult({ score: 4, total: 10,
    onNextSet: () => calls.push('next'), onRedoSet: () => calls.push('redo'), onExit: () => calls.push('exit') }));
  nodes.find(n => n.props.title === 'Next set').props.onPress();
  nodes.find(n => n.props.title === 'Redo set').props.onPress();
  nodes.find(n => n.props.label === 'Word list').props.onPress();
  nodes.find(n => n.props.accessibilityLabel === 'Back to word list').props.onPress();
  assert.deepEqual(calls, ['next', 'redo', 'exit', 'exit']);
  assert.ok(nodes.some(n => n.type === 'LanguageToggle'));
});

test('vocabulary results have Thai score labels and actions', () => {
  resultLanguage = 'th';
  const nodes = elements(resultContext.exports.VocabularyResult({ score: 4, total: 10 }));
  assert.ok(nodes.some(n => n.props.accessibilityLabel === 'ตอบถูก 4 / 10 ข้อ'));
  assert.ok(nodes.some(n => n.props.title === 'ชุดถัดไป'));
  assert.ok(nodes.some(n => n.props.title === 'ทำชุดนี้อีกครั้ง'));
  resultLanguage = 'en';
});
