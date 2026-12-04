// Behaviour tests for the home catalog rules (spec 2026-11-05). Run: npm test (Node 22, type stripping).
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { resolveAccess } from '../src/lib/accessRules.ts';
import { CATALOG, MODULES, SERVICES, decisionFor, searchCatalog, sortModules, tileHref } from '../src/lib/catalog.ts';

const FUTURE = new Date(Date.now() + 86_400_000).toISOString();
const PAST = new Date(Date.now() - 86_400_000).toISOString();
const facts = (entitlements: string[] = [], appBaseUntil: string | null = null) => ({ id: 'u', appBaseUntil, entitlements });
const availableKeys = (d: Record<string, { status: string }>) => Object.keys(d).filter((k) => d[k].status === 'available').sort();
const order = (tiles: readonly { id: string }[]) => tiles.map((t) => t.id);

describe('catalog', () => {
  test('exactly 9 services and 9 modules with unique keys and the approved texts', () => {
    assert.equal(SERVICES.length, 9); assert.equal(MODULES.length, 9);
    assert.equal(new Set(CATALOG.map((t) => t.key)).size, 18);
    assert.equal(SERVICES[0].description, 'Itt tudod felvenni a kapcsolatot a többiekkel.');
    assert.equal(MODULES[8].description, 'Ötletgazda–befektető–kivitelező közvetítés.');
    assert.ok(CATALOG.every((t) => t.destination !== t.informationDestination && t.destination.includes(t.id)));
  });

  test('service order never changes; locked tiles go to the info page, available ones to the feature', () => {
    const free = resolveAccess(facts());
    const paid = resolveAccess(facts(['service:matcha'], FUTURE));
    assert.deepEqual(order(SERVICES), ['kapcsolatkereso', 'kedvezmenyek', 'podcast-studio', 'targyalo', 'mszl', 'matcha', 'mentorprogram', 'tudastar', 'sos-help']);
    assert.equal(tileHref(SERVICES[5], decisionFor(free.decisions, 'service:matcha')), '/services/matcha/info');
    assert.equal(tileHref(SERVICES[5], decisionFor(paid.decisions, 'service:matcha')), '/services/matcha');
  });

  test('module order: Alapcsomag first even when locked, then available, then locked, base order inside', () => {
    assert.deepEqual(order(sortModules(resolveAccess(facts(['module:alapcsomag', 'module:grow', 'module:focus', 'module:balance'])).decisions)),
      ['alapcsomag', 'grow', 'focus', 'balance', 'base', 'flow', 'men', 'women', 'adventures'], 'reference profile');
    assert.deepEqual(order(sortModules(resolveAccess(facts(['module:base', 'module:women'])).decisions)),
      ['alapcsomag', 'base', 'women', 'grow', 'focus', 'balance', 'flow', 'men', 'adventures'], 'mixed profile');
    assert.deepEqual(order(sortModules(null)), order(MODULES), 'no snapshot: base order, nothing unlocked');
  });

  test('missing or malformed decisions never unlock', () => {
    assert.equal(decisionFor(undefined, 'module:grow').status, 'locked');
    assert.equal(decisionFor({ 'module:grow': { status: 'nope' } as any }, 'module:grow').status, 'locked');
    assert.equal(decisionFor({}, 'service:mszl').status, 'locked');
  });

  test('search: accent/case-insensitive over name and description, empty query closes, catalog order kept', () => {
    assert.deepEqual(order(searchCatalog('TARGYALO')), ['targyalo']);
    assert.deepEqual(order(searchCatalog('vezetők')), ['men', 'women']);
    assert.deepEqual(searchCatalog('   '), []);
    assert.deepEqual(order(searchCatalog('xyzq')), []);
  });
});

describe('access rules (mock twin of the server)', () => {
  test('free: all 18 locked; app base: exactly the first five services', () => {
    assert.deepEqual(availableKeys(resolveAccess(facts()).decisions), ['service:kapcsolatkereso'], 'the contact finder is open to everyone');
    assert.deepEqual(availableKeys(resolveAccess(facts([], FUTURE)).decisions), ['service:kapcsolatkereso', 'service:kedvezmenyek', 'service:mszl', 'service:podcast-studio', 'service:targyalo']);
  });
  test('expired app base locks the five again with reason expired; direct keys stay separate', () => {
    const s = resolveAccess(facts(['module:base'], PAST));
    assert.deepEqual(availableKeys(s.decisions), ['module:base', 'service:kapcsolatkereso']);
    assert.deepEqual(s.decisions['service:mszl'], { status: 'locked', reason: 'expired' });
  });
  test('app base, Alapcsomag and BASE never unlock each other', () => {
    assert.deepEqual(availableKeys(resolveAccess(facts(['module:alapcsomag'])).decisions), ['module:alapcsomag', 'service:kapcsolatkereso']);
    assert.deepEqual(availableKeys(resolveAccess(facts(['module:base'])).decisions), ['module:base', 'service:kapcsolatkereso']);
    assert.equal(resolveAccess(facts([], FUTURE)).decisions['module:alapcsomag'].status, 'locked');
  });
  test('Matcha: purchase needs app base; event = Matcha OR GROW; GROW alone keeps the tile locked', () => {
    const grow = resolveAccess(facts(['module:alapcsomag', 'module:grow']));
    assert.equal(grow.canPurchaseMatcha, false); assert.equal(grow.canRegisterForMatchaEvent, true);
    assert.equal(grow.decisions['service:matcha'].status, 'locked');
    const matcha = resolveAccess(facts(['service:matcha'], FUTURE));
    assert.equal(matcha.canPurchaseMatcha, true); assert.equal(matcha.canRegisterForMatchaEvent, true);
    assert.equal(matcha.decisions['service:matcha'].status, 'available');
    assert.equal(resolveAccess(facts([], FUTURE)).canRegisterForMatchaEvent, false);
  });
});
