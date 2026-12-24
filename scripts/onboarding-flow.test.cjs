/* global __dirname */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');
const context = { exports: {} };
runInNewContext(ts.transpileModule(readFileSync(join(__dirname, '../src/lib/onboarding-flow.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, context);
const { getOnboardingSteps, getOnboardingPasswordRules } = context.exports;

test('email signup visits password, name, avatar, membership, and landing in order', () => {
  assert.deepEqual(Array.from(getOnboardingSteps(false, false)), ['password', 'name', 'avatar', 'plan', 'landing']);
});
test('social signup skips only password setup', () => {
  assert.deepEqual(Array.from(getOnboardingSteps(true, false)), ['name', 'avatar', 'plan', 'landing']);
});
test('existing members and guest conversions skip the membership offer', () => {
  assert.deepEqual(Array.from(getOnboardingSteps(false, true)), ['password', 'name', 'avatar', 'landing']);
  assert.deepEqual(Array.from(getOnboardingSteps(true, true)), ['name', 'avatar', 'landing']);
});
test('password setup preserves all existing password requirements', () => {
  for (const password of ['Short1!', 'lowercase1!', 'UPPERCASE1!', 'NoNumber!!', 'NoSymbol12']) {
    assert.equal(getOnboardingPasswordRules(password, password).valid, false, password);
  }
  assert.equal(getOnboardingPasswordRules('Travel42!', 'Travel42!').valid, true);
});
test('a valid password still requires matching confirmation', () => {
  assert.equal(getOnboardingPasswordRules('Travel42!', 'Travel43!').valid, false);
  assert.equal(getOnboardingPasswordRules('', '').matches, false);
});

const avatarContext = { exports: {}, require: source => ({ default: source }) };
runInNewContext(ts.transpileModule(readFileSync(join(__dirname, '../src/lib/avatar.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, avatarContext);
const { PRESET_AVATAR_PATHS, resolveAvatarSource } = avatarContext.exports;
test('every selectable avatar, including the new ninth avatar, resolves to bundled artwork', () => {
  assert.equal(PRESET_AVATAR_PATHS.length, 9);
  assert.equal(new Set(PRESET_AVATAR_PATHS).size, 9);
  assert.ok(PRESET_AVATAR_PATHS.includes('/images/characters/avatar9_blue_circle.webp'));
  for (const path of PRESET_AVATAR_PATHS) assert.ok(resolveAvatarSource(path), path);
});
test('saved avatar paths and legacy URLs retain their mapping', () => {
  assert.equal(resolveAvatarSource('/images/characters/avatar_1.png'), resolveAvatarSource('/images/characters/avatar1_blue_circle.webp'));
  assert.equal(resolveAvatarSource('https://www.pailinabroad.com/images/characters/avatar9_blue_circle.webp'), resolveAvatarSource('/images/characters/avatar9_blue_circle.webp'));
});

test('password and avatar saves keep the same account flow mounted during session loading', () => {
  const source = readFileSync(join(__dirname, '../app/onboarding/index.tsx'), 'utf8');
  let session = { user: { id: 'first' }, profile: null, isLoading: true };
  const loading = () => null;
  const modules = {
    react: require('react'),
    'react/jsx-runtime': require('react/jsx-runtime'),
    'expo-router': {},
    '@/src/components/ui/PageLoadingState': { PageLoadingState: loading },
    '@/src/context/app-session-context': { useAppSession: () => session },
    '@/src/screens/OnboardingScreen': {},
    '@/src/screens/PreOnboardingScreen': {},
  };
  const context = { exports: {}, require: name => modules[name] };
  runInNewContext(ts.transpileModule(source, {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS },
    fileName: 'route.tsx',
  }).outputText, context);
  const route = context.exports.default;
  assert.equal(route().type, loading);

  session = { ...session, profile: { id: 'first' }, isLoading: false };
  const initial = route();
  assert.notEqual(initial.type, loading);
  session = { ...session, user: { id: 'first' }, isLoading: true };
  assert.equal(route().type, initial.type);
  assert.equal(route().key, initial.key);

  session = { ...session, user: { id: 'second' } };
  assert.equal(route().type, loading);
  session = { ...session, profile: { id: 'second' }, isLoading: false };
  assert.notEqual(route().key, initial.key);
  session = { ...session, user: null };
  assert.equal(route().type, loading);
});
