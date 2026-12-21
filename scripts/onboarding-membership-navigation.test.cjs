/* global __dirname */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

// Exercise the actual screen handlers without booting native UI or purchase SDKs.
function declarations(file, names) {
  const source = ts.createSourceFile(file, readFileSync(join(__dirname, '..', file), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found = new Map();
  function visit(node) {
    if (ts.isVariableDeclaration(node) && names.includes(node.name.getText(source))) {
      found.set(node.name.getText(source), `const ${node.getText(source)};`);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return names.map(name => {
    assert.ok(found.has(name), `Missing ${name} in ${file}`);
    return found.get(name);
  }).join('\n');
}

const handlers = ts.transpileModule(`${declarations('src/screens/OnboardingScreen.tsx', ['openMembership', 'finish', 'handleNext'])}
  exports.handleNext = handleNext; exports.finish = finish;`, {}).outputText;

function load(overrides = {}) {
  const events = [];
  const record = name => async () => { events.push(name); };
  const context = {
    exports: {}, Error, preview: false, currentStep: 'plan', plan: 'paid', isSubmitting: false,
    skipPassword: false, skipPlan: false, copy: { failed: 'Save failed' },
    completeOnboarding: record('complete'), markOnboardingComplete: record('mark-complete'),
    refreshProfile: record('refresh-profile'), clearPendingDailyChallengeReturn: record('clear-daily'),
    hasPendingDailyChallengeReturn: async () => { events.push('read-daily'); return true; },
    takePendingLessonReturn: async () => { events.push('take-lesson'); return { lessonId: 'saved-lesson' }; },
    prefetchPricing: () => events.push('prefetch-pricing'),
    showOnboardingPromotion: async (preview, onContinue) => {
      events.push(['promotion', preview]);
      context.continueToMembership = onContinue;
    },
    CommonActions: { reset: state => ({ type: 'RESET', payload: state }) },
    rootNavigation: { dispatch: action => events.push(JSON.parse(JSON.stringify(action))) },
    router: { replace: route => events.push(['replace', JSON.parse(JSON.stringify(route))]) },
    posthog: { capture: name => events.push(name) },
    setError: message => events.push(['error', message]),
    setIsSubmitting: busy => events.push(['busy', busy]),
    goTo: step => events.push(['step', step]),
    onPreviewComplete: () => events.push('preview-placement'),
    ...overrides,
  };
  runInNewContext(handlers, context);
  return { ...context.exports, events, continueToMembership: () => context.continueToMembership() };
}

test('See pricing completes onboarding and opens the promotion over onboarding, ignoring saved destinations', async () => {
  const flow = load();
  await flow.handleNext();
  assert.ok(flow.events.indexOf('complete') < flow.events.indexOf('refresh-profile'));
  assert.ok(flow.events.indexOf('refresh-profile') < flow.events.indexOf('clear-daily'));
  assert.ok(flow.events.includes('mark-complete'));
  assert.ok(flow.events.includes('take-lesson'));
  assert.ok(!flow.events.includes('read-daily'));
  assert.ok(!flow.events.some(event => Array.isArray(event) && ['replace', 'step'].includes(event[0])));
  assert.ok(!flow.events.some(event => event?.type === 'RESET'));
  flow.continueToMembership();
  assert.deepEqual(flow.events.find(event => event?.type === 'RESET'), {
    type: 'RESET', payload: { index: 1, routes: [{ name: '(tabs)' }, { name: 'membership', params: { source: 'onboarding' } }] },
  });
  assert.ok(flow.events.some(event => Array.isArray(event) && event[0] === 'promotion' && event[1] === false));
  assert.ok(flow.events.some(event => Array.isArray(event) && event[0] === 'busy' && event[1] === false));
});

test('preview See pricing opens the promotion without writing account completion or entering placement', async () => {
  const flow = load({ preview: true });
  await flow.handleNext();
  assert.ok(!flow.events.some(event => event?.type === 'RESET'));
  assert.ok(flow.events.some(event => Array.isArray(event) && event[0] === 'promotion' && event[1] === true));
  flow.continueToMembership();
  assert.ok(flow.events.some(event => event?.type === 'RESET'));
  for (const event of ['complete', 'mark-complete', 'clear-daily', 'take-lesson', 'preview-placement']) {
    assert.ok(!flow.events.includes(event), event);
  }
  assert.ok(!flow.events.some(event => Array.isArray(event) && event[0] === 'step'));
});

test('Free Account keeps the window scene and its normal daily-challenge continuation', async () => {
  const flow = load({ plan: 'free' });
  await flow.handleNext();
  assert.ok(flow.events.some(event => Array.isArray(event) && event[0] === 'step' && event[1] === 'landing'));
  assert.ok(!flow.events.includes('complete'));
  await flow.finish();
  assert.ok(flow.events.some(event => Array.isArray(event) && event[0] === 'replace' && event[1] === '/daily-challenge'));
  assert.ok(!flow.events.includes('clear-daily'));
});

test('normal completion still offers placement when there is no saved return', async () => {
  const flow = load({ hasPendingDailyChallengeReturn: async () => false, takePendingLessonReturn: async () => null });
  await flow.finish();
  assert.ok(flow.events.some(event => Array.isArray(event) && event[0] === 'replace' && event[1] === '/placement-entry'));
});

test('failed account completion keeps the user on onboarding and permits retry', async () => {
  const flow = load({ completeOnboarding: async () => { throw new Error('Could not save'); } });
  await flow.handleNext();
  assert.ok(!flow.events.some(event => event?.type === 'RESET'));
  assert.ok(flow.events.some(event => Array.isArray(event) && event[0] === 'error' && event[1] === 'Could not save'));
  assert.deepEqual(flow.events.at(-1), ['busy', false]);
});

test('closing Membership or completing a purchase from onboarding returns to the app', () => {
  const code = declarations('src/screens/MembershipScreen.tsx', ['showCloseButton', 'successRoute', 'closeRoute']);
  const result = runInNewContext(`${code}\n({ showCloseButton, successRoute, closeRoute });`, { source: 'onboarding' });
  assert.equal(result.showCloseButton, true);
  assert.equal(result.successRoute, '/(tabs)');
  assert.equal(result.closeRoute, '/(tabs)');
  const guest = runInNewContext(`${code}\n({ successRoute, closeRoute });`, { source: 'guest' });
  assert.equal(guest.successRoute, '/placement-entry');
  assert.equal(guest.closeRoute, '/(tabs)/account');
});
