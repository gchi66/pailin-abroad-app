/* global __dirname */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const config = { exports: {} };
runInNewContext(ts.transpileModule(readFileSync(join(__dirname, '../src/config/membership-promotion.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, config);

const file = 'src/context/debut-promo-campaign-context.tsx';
const source = ts.createSourceFile(file, readFileSync(join(__dirname, '..', file), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const names = ['navigateToMembership', 'showOnboardingPromotion', 'handleDismiss', 'handleViewPlans'];
const found = new Map();
let automaticEffect;
function visit(node) {
  if (ts.isVariableDeclaration(node) && names.includes(node.name.getText(source))) {
    found.set(node.name.getText(source), `const ${node.getText(source)};`);
  }
  if (ts.isCallExpression(node) && node.expression.getText(source) === 'useEffect'
      && node.arguments[0]?.getText(source).includes('const isFirstSessionQualified')) {
    automaticEffect = node.arguments[0].getText(source);
  }
  ts.forEachChild(node, visit);
}
visit(source);
assert.ok(automaticEffect);
const compiled = ts.transpileModule(`${names.map(name => {
  assert.ok(found.has(name));
  return found.get(name);
}).join('\n')}
exports.show = showOnboardingPromotion; exports.dismiss = handleDismiss; exports.viewPlans = handleViewPlans;
exports.scheduleAutomatic = ${automaticEffect};`, {}).outputText;

function load(overrides = {}) {
  const now = Date.parse('2026-12-21T12:00:00+07:00');
  const events = [], timers = [];
  const state = { sessionCount: 1, impressionCount: 0, lastShownAt: null, lastDismissedAt: null, viewPlansAt: null };
  const context = {
    exports: {}, ...config.exports, Date: { now: () => now },
    useCallback: fn => fn, hasAccount: true,
    isEligible: true, isVisible: false, campaignState: state,
    campaignStateRef: { current: state },
    isEligibleRef: { current: true }, pathname: '/', pathnameRef: { current: '/' },
    PRIMARY_PATHS: new Set(['/', '/index']), pathwayReadyAt: now - 10000,
    activeUseMs: 75000, hasMeaningfulInteraction: true, blockingPromptCount: 0, promptQuietUntil: 0,
    popupVisibleRef: { current: false }, popupOriginRef: { current: 'automatic' }, popupPreviewRef: { current: false }, popupContinueRef: { current: null },
    registerInitialSession: async () => state,
    persistCampaignState: async value => events.push(['persist', value]),
    setCampaignState: value => events.push(['state', value]),
    setIsVisible: value => events.push(['visible', value]),
    posthog: { capture: (name, properties) => events.push(['analytics', name, properties]) },
    router: { push: route => events.push(['push', JSON.parse(JSON.stringify(route))]) },
    prefetchPricing: () => events.push(['prefetch']),
    setTimeout: (fn, delay) => { timers.push({ fn, delay }); return timers.length; }, clearTimeout: () => {},
    ...overrides,
  };
  runInNewContext(compiled, context);
  return { ...context.exports, context, events, timers };
}

test('New Year campaign stays active indefinitely and uses fresh display history', () => {
  assert.equal(config.exports.isMembershipPromotionActive(Date.parse('2026-12-21')), true);
  assert.equal(config.exports.MEMBERSHIP_PROMOTION.endsAt, null);
  assert.equal(config.exports.MEMBERSHIP_PROMOTION.campaignId, 'pailin-new-year-2027');
  assert.equal(config.exports.isMembershipPromotionActive(Date.parse('2030-01-01')), true);
  assert.deepEqual({ ...config.exports.MEMBERSHIP_PROMOTION.discounts }, { lifetime: 30, monthly: 50, '3-month': 50 });
  assert.equal(config.exports.getMembershipPromotionCopy('en').eyebrow, 'New Year, New English!');
  for (const language of ['en', 'th']) {
    const copy = config.exports.getMembershipPromotionCopy(language);
    assert.doesNotMatch(`${copy.detail} ${copy.compactBody}`, /November 15|15 พฤศจิกายน/);
  }
});

test('automatic display still waits for meaningful use and respects impression limits', () => {
  const idle = load({ activeUseMs: 0 });
  idle.scheduleAutomatic();
  assert.equal(idle.timers.length, 0);
  const qualified = load();
  qualified.scheduleAutomatic();
  assert.equal(qualified.timers.length, 1);
  qualified.timers[0].fn();
  assert.equal(qualified.context.popupVisibleRef.current, true);
  assert.equal(qualified.context.campaignStateRef.current.impressionCount, 1);
  const capped = load();
  capped.context.campaignState.impressionCount = 2;
  capped.scheduleAutomatic();
  assert.equal(capped.timers.length, 0);
});

test('onboarding shows the popup before View Plans opens Membership', async () => {
  const flow = load();
  await flow.show();
  assert.ok(flow.events.some(event => event[0] === 'visible' && event[1] === true));
  assert.ok(!flow.events.some(event => event[0] === 'push'));
  assert.equal(flow.context.popupOriginRef.current, 'onboarding');
  flow.viewPlans();
  assert.deepEqual(flow.events.find(event => event[0] === 'push'), ['push', { pathname: '/membership', params: { source: 'onboarding' } }]);
  assert.ok(flow.context.campaignStateRef.current.viewPlansAt);
});

test('closing the onboarding popup opens Membership and records its dismissal', async () => {
  const flow = load();
  await flow.show();
  flow.dismiss();
  assert.equal(flow.context.popupVisibleRef.current, false);
  assert.ok(flow.context.campaignStateRef.current.lastDismissedAt);
  assert.deepEqual(flow.events.find(event => event[0] === 'push'), ['push', { pathname: '/membership', params: { source: 'onboarding' } }]);
});

test('preview opens the same popup without consuming campaign history', async () => {
  const flow = load({ registerInitialSession: async () => { throw new Error('Preview must not register'); } });
  await flow.show(true);
  flow.dismiss();
  assert.ok(!flow.events.some(event => event[0] === 'persist' || event[0] === 'analytics'));
});

test('an explicit popup prevents an already scheduled automatic popup from appearing twice', async () => {
  const flow = load();
  flow.scheduleAutomatic();
  await flow.show();
  flow.timers[0].fn();
  assert.equal(flow.context.campaignStateRef.current.impressionCount, 1);
  assert.equal(flow.events.filter(event => event[0] === 'visible' && event[1] === true).length, 1);
});

test('disabled promotions fall back to Membership instead of blocking the user', async () => {
  const flow = load({ isMembershipPromotionActive: () => false });
  await flow.show();
  assert.deepEqual(flow.events.find(event => event[0] === 'push'), ['push', { pathname: '/membership', params: { source: 'onboarding' } }]);
});


test('both onboarding popup actions run the deferred navigation exactly once', async () => {
  for (const action of ['dismiss', 'viewPlans']) {
    const flow = load();
    let continued = 0;
    await flow.show(false, () => { continued++; });
    assert.equal(continued, 0);
    flow[action]();
    flow[action]();
    assert.equal(continued, 1);
    assert.ok(!flow.events.some(event => event[0] === 'push'));
  }
});

test('an automatic popup still dismisses without navigating', () => {
  const flow = load();
  flow.scheduleAutomatic();
  flow.timers[0].fn();
  flow.dismiss();
  assert.equal(flow.context.popupVisibleRef.current, false);
  assert.ok(!flow.events.some(event => event[0] === 'push'));
});
