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
