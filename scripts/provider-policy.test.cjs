const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const file = path.join(__dirname, '..', 'src', 'services', 'ai', 'providerPolicy.ts');
const source = fs.readFileSync(file, 'utf8');

function load() {
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  mod._compile(outputText, file);
  return mod.exports;
}

const {
  DEFAULT_ROUTING_POLICY, DEFAULT_COOLDOWN_MS, IDLE_REQUEST_STATE,
  evaluateRoute, selectRoute, parseRetryAfter, cooldownUntil,
  beginRequest, endRequest, cancelRequest, acceptsResult,
} = load();

const NOW = 1_000_000;

// Gel profond : toute écriture dans une entrée lève une erreur (le module transpilé est strict).
function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

const route = (over = {}) => freeze({
  id: 'fake:model', providerId: 'fake', model: 'model', locality: 'cloud',
  cost: 'free', configured: true, available: true, ...over,
});
const local = (id, over = {}) => route({ id, providerId: id, locality: 'device', ...over });
const builtin = (id, over = {}) => route({ id, providerId: id, locality: 'builtin', ...over });
const policy = (over = {}) => freeze({ allowCloud: true, consentedProviderIds: ['fake'], freeOnly: true, ...over });
const runtime = (over = {}) => freeze({ now: NOW, cooldowns: {}, quotas: {}, ...over });

const ALLOWED = { allowed: true };
const blocked = (reason, retryAt = null) => ({ allowed: false, reason, retryAt });
const cooling = { cooldowns: { fake: NOW + 500 } };
const exhausted = { quotas: { fake: { remaining: 0, resetAt: NOW + 900 } } };

// Chaque étape cumule tous les défauts des suivantes : la première raison doit l'emporter.
test('ordre des raisons de blocage', () => {
  const r = { configured: false, available: false, cost: 'paid' };
  const rt = runtime({ ...cooling, ...exhausted });
  const ok = { configured: true };
  const up = { ...ok, available: true };
  const free = { ...up, cost: 'free' };
  const cases = [
    [r, { allowCloud: false, consentedProviderIds: [] }, rt, blocked('cloud-disabled')],
    [r, { consentedProviderIds: [] }, rt, blocked('consent-required')],
    [r, {}, rt, blocked('not-configured')],
    [{ ...r, ...ok }, {}, rt, blocked('unavailable')],
    [{ ...r, ...up }, {}, rt, blocked('paid-blocked')],
    [{ ...r, ...up, cost: 'unknown' }, {}, rt, blocked('cost-unknown')],
    [{ ...r, ...free }, {}, rt, blocked('cooldown', NOW + 500)],
    [{ ...r, ...free }, {}, runtime(exhausted), blocked('quota-exhausted', NOW + 900)],
    [{ ...r, ...free }, {}, runtime(), ALLOWED],
  ];
  for (const [over, pol, state, expected] of cases) {
    assert.deepEqual(evaluateRoute(route(over), policy(pol), state), expected, JSON.stringify([over, pol]));
  }
});

test('zéro cloud par défaut', () => {
  assert.deepEqual(DEFAULT_ROUTING_POLICY, { allowCloud: false, consentedProviderIds: [], freeOnly: true });
  assert.deepEqual(evaluateRoute(route(), DEFAULT_ROUTING_POLICY, runtime()), blocked('cloud-disabled'));
  for (const id of [null, 'fake:model']) {
    assert.equal(selectRoute(id, freeze([route()]), DEFAULT_ROUTING_POLICY, runtime()).kind, 'blocked');
  }
});

test('localité inconnue traitée comme externe ; politique par défaut non modifiable', () => {
  assert.deepEqual(evaluateRoute(route({ locality: 'lan' }), DEFAULT_ROUTING_POLICY, runtime()), blocked('cloud-disabled'));
  assert.ok(Object.isFrozen(DEFAULT_ROUTING_POLICY));
  assert.ok(Object.isFrozen(DEFAULT_ROUTING_POLICY.consentedProviderIds));
});

test('consentement révoqué ou donné à un autre fournisseur', () => {
  assert.deepEqual(evaluateRoute(route(), policy(), runtime()), ALLOWED);
  for (const consentedProviderIds of [[], ['other']]) {
    assert.deepEqual(evaluateRoute(route(), policy({ consentedProviderIds }), runtime()), blocked('consent-required'));
  }
});

test('coût selon le mode gratuit, disponibilité non vérifiée', () => {
  const cases = [
    [{ cost: 'paid' }, true, blocked('paid-blocked')],
    [{ cost: 'unknown' }, true, blocked('cost-unknown')],
    [{ cost: 'paid' }, false, ALLOWED],
    [{ cost: 'unknown' }, false, ALLOWED],
    [{ available: null }, true, ALLOWED],
  ];
  for (const [over, freeOnly, expected] of cases) {
    assert.deepEqual(evaluateRoute(route(over), policy({ freeOnly }), runtime()), expected, JSON.stringify([over, freeOnly]));
  }
});

test('builtin toujours autorisée ; device soumise aux contrôles 3 à 7', () => {
  const worst = { cost: 'paid', configured: false, available: false };
  const rt = runtime({ cooldowns: { b: NOW + 1 }, quotas: { b: { remaining: 0, resetAt: null } } });
  assert.deepEqual(evaluateRoute(builtin('b', worst), DEFAULT_ROUTING_POLICY, rt), ALLOWED);

  const cases = [
    [{ configured: false }, {}, blocked('not-configured')],
    [{ available: false }, {}, blocked('unavailable')],
    [{ cost: 'paid' }, {}, blocked('paid-blocked')],
    [{ cost: 'unknown' }, {}, blocked('cost-unknown')],
    [{}, cooling, blocked('cooldown', NOW + 500)],
    [{}, exhausted, blocked('quota-exhausted', NOW + 900)],
    [{}, {}, ALLOWED],
  ];
  for (const [over, state, expected] of cases) {
    const r = local('fake', over);
    assert.deepEqual(evaluateRoute(r, DEFAULT_ROUTING_POLICY, runtime(state)), expected);
  }
});

test('bornes de cooldown', () => {
  const cases = [
    [NOW + 1, blocked('cooldown', NOW + 1)], // juste avant la fin
    [NOW, ALLOWED],
    [NOW - 1, ALLOWED],
  ];
  for (const [end, expected] of cases) {
    assert.deepEqual(evaluateRoute(route(), policy(), runtime({ cooldowns: { fake: end } })), expected, `fin ${end}`);
  }
});

test('quotas inconnus, épuisés, réinitialisés', () => {
  const cases = [
    [null, null, ALLOWED],
    [null, NOW + 10, ALLOWED],
    [1, NOW + 10, ALLOWED],
    [0, null, blocked('quota-exhausted')],
    [-1, NOW + 1, blocked('quota-exhausted', NOW + 1)],
    [0, NOW, ALLOWED],
    [0, NOW - 1, ALLOWED],
  ];
  for (const [remaining, resetAt, expected] of cases) {
    const rt = runtime({ quotas: { fake: { remaining, resetAt } } });
    assert.deepEqual(evaluateRoute(route(), policy(), rt), expected, `${remaining}/${resetAt}`);
  }
});

test("providerId 'constructor' et '__proto__' : propriétés héritées ignorées", () => {
  for (const providerId of ['constructor', '__proto__', 'toString']) {
    const r = route({ providerId });
    const pol = policy({ consentedProviderIds: [providerId] });
    assert.deepEqual(evaluateRoute(r, pol, runtime()), ALLOWED, providerId);
    assert.deepEqual(evaluateRoute(r, policy(), runtime()), blocked('consent-required'), providerId);

    // Des valeurs seulement héritées bloqueraient la route si elles étaient lues.
    const inherited = (value) => Object.freeze(Object.create({ [providerId === '__proto__' ? 'x' : providerId]: value }));
    const rt = Object.freeze({
      now: NOW,
      cooldowns: inherited(NOW + 500),
      quotas: inherited({ remaining: 0, resetAt: null }),
    });
    assert.deepEqual(evaluateRoute(r, pol, rt), ALLOWED, `héritée ${providerId}`);
  }
  // Une entrée propre portant ce nom reste prise en compte.
  const rt = runtime({ cooldowns: Object.fromEntries([['__proto__', NOW + 5]]) });
  const pol = policy({ consentedProviderIds: ['__proto__'] });
  assert.deepEqual(evaluateRoute(route({ providerId: '__proto__' }), pol, rt), blocked('cooldown', NOW + 5));
});

// Ordre volontairement mélangé pour vérifier le classement device puis builtin.
const mixed = freeze([
  builtin('b1'), route(), local('d1', { available: null }), local('down', { available: false }),
  builtin('b2'), local('d2'),
]);
const ids = (list) => list.map((r) => r.id);

test('aucune substitution automatique ; alternatives locales ordonnées', () => {
  const rt = runtime(cooling);
  const cases = [
    ['fake:model', 'cooldown', NOW + 500, ['d1', 'd2', 'b1', 'b2']],
    ['down', 'unavailable', null, ['d1', 'd2', 'b1', 'b2']],
    ['absent', 'unknown-route', null, ['d1', 'd2', 'b1', 'b2']],
    ['', 'unknown-route', null, ['d1', 'd2', 'b1', 'b2']],
  ];
  for (const [selected, reason, retryAt, alternatives] of cases) {
    const decision = selectRoute(selected, mixed, policy(), rt);
    assert.equal(decision.kind, 'blocked', selected);
    assert.equal(decision.reason, reason, selected);
    assert.equal(decision.retryAt, retryAt, selected);
    assert.deepEqual(ids(decision.localAlternatives), alternatives, selected);
  }
});

test('route sélectionnée autorisée : elle est utilisée, même cloud', () => {
  for (const id of ['fake:model', 'b2', 'd1']) {
    const decision = selectRoute(id, mixed, policy(), runtime());
    assert.equal(decision.kind, 'use', id);
    assert.equal(decision.route.id, id);
  }
});

test('la route sélectionnée bloquée est absente des alternatives', () => {
  const routes = freeze([local('d1'), local('d2'), builtin('b1')]);
  const decision = selectRoute('d1', routes, policy(), runtime({ cooldowns: { d1: NOW + 1 } }));
  assert.deepEqual(ids(decision.localAlternatives), ['d2', 'b1']);
});

test('sans sélection : local-first, jamais de cloud', () => {
  const cloud = route();
  const cases = [
    [[cloud, builtin('b'), local('d1'), local('d2')], 'd1'],
    [[local('unchecked', { available: null }), builtin('b'), local('d')], 'd'],
    [[local('paid', { cost: 'paid' }), local('d')], 'd'],
    [[local('unchecked', { available: null }), cloud, builtin('b1'), builtin('b2')], 'b1'],
    [[cloud], null],
    [[cloud, local('unchecked', { available: null })], null],
    [[], null],
  ];
  for (const [routes, expected] of cases) {
    const decision = selectRoute(null, freeze(routes), policy(), runtime());
    if (expected) {
      assert.equal(decision.kind, 'use');
      assert.equal(decision.route.id, expected);
    } else {
      assert.equal(decision.kind, 'blocked');
      assert.equal(decision.reason, 'unknown-route');
      assert.equal(decision.retryAt, null);
      assert.ok(decision.localAlternatives.every((r) => r.locality !== 'cloud'));
    }
  }
});

test('parseRetryAfter : secondes, date HTTP, valeurs invalides', () => {
  const date = 'Wed, 21 Oct 2026 07:28:00 GMT';
  const at = Date.UTC(2026, 9, 21, 7, 28, 0);
  const cases = [
    ['120', NOW, NOW + 120_000],
    ['  120  ', NOW, NOW + 120_000],
    ['0', NOW, NOW],
    [date, NOW, at],
    [date, at + 5_000, at + 5_000], // date passée
    ...[null, undefined, '', '   ', '-5', '+5', '1.5', '1e3', '0x10', 'abc', '120s', '2026-10-21',
      'Tue, 21 Oct 2026 07:28:00 GMT', 'Sat, 31 Feb 2026 07:28:00 GMT',
      'Infinity', 'NaN', '9'.repeat(400), '8640000000000001'].map((header) => [header, NOW, null]),
  ];
  for (const [header, now, expected] of cases) {
    assert.equal(parseRetryAfter(header, now), expected, String(header).slice(0, 40));
  }
});

test('parseRetryAfter : instant de reprise au-delà de 8.64e15 refusé', () => {
  assert.equal(parseRetryAfter('8640000000000', NOW), null);
});

test('cooldownUntil : 429, 503, autres statuts', () => {
  assert.equal(DEFAULT_COOLDOWN_MS, 60_000);
  const cases = [
    [429, '120', NOW + 120_000],
    [429, '86400', NOW + 86_400_000], // jamais raccourci
    [429, '1', NOW + 1_000],
    [429, null, NOW + 60_000],
    [429, undefined, NOW + 60_000],
    [429, 'abc', NOW + 60_000],
    [503, '30', NOW + 30_000],
    [503, null, null],
    [503, 'abc', null],
    [200, '30', null],
    [401, '30', null],
    [500, '30', null],
  ];
  for (const [status, header, expected] of cases) {
    assert.equal(cooldownUntil(status, header, NOW), expected, `${status} ${header}`);
  }
});

test('réponses tardives ignorées après annulation et nouvelle demande', () => {
  assert.deepEqual(IDLE_REQUEST_STATE, { lastId: 0, activeId: null });
  const idle = freeze({ ...IDLE_REQUEST_STATE });
  assert.equal(acceptsResult(idle, 0), false);

  const first = freeze(beginRequest(idle));
  assert.deepEqual(first, { lastId: 1, activeId: 1 });
  assert.equal(acceptsResult(first, 1), true);

  const cancelled = freeze(cancelRequest(first));
  assert.deepEqual(cancelled, { lastId: 1, activeId: null });
  assert.equal(acceptsResult(cancelled, 1), false);

  const second = freeze(beginRequest(cancelled));
  assert.deepEqual(second, { lastId: 2, activeId: 2 });
  assert.equal(acceptsResult(second, 1), false);
  assert.equal(acceptsResult(second, 2), true);

  const third = freeze(beginRequest(second)); // remplace la demande active
  assert.equal(acceptsResult(third, 2), false);
  assert.equal(endRequest(third, 2), third); // fin tardive : même objet

  const done = endRequest(third, 3);
  assert.deepEqual(done, { lastId: 3, activeId: null });
  assert.equal(acceptsResult(done, 3), false);
});

test('les entrées ne sont pas modifiées (gel profond)', () => {
  const routes = freeze([builtin('b'), local('d'), route()]);
  const pol = policy();
  const rt = runtime({ ...cooling, ...exhausted });
  const snapshot = JSON.stringify([routes, pol, rt]);
  for (const r of routes) evaluateRoute(r, pol, rt);
  for (const id of [null, 'fake:model', 'absent']) selectRoute(id, routes, pol, rt);
  assert.equal(JSON.stringify([routes, pol, rt]), snapshot);
});

test('source pure : ni import, ni réseau, stockage, horloge ou log', () => {
  // Analyse des jetons : les commentaires et les chaînes ne comptent pas.
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, source);
  const tokens = [];
  while (scanner.scan() !== ts.SyntaxKind.EndOfFileToken) {
    const kind = scanner.getToken();
    if (kind !== ts.SyntaxKind.StringLiteral) tokens.push(scanner.getTokenText());
  }
  const code = tokens.join(' ');
  for (const forbidden of [/\bimport\b/, /\brequire\b/, /\bfetch\b/, /\blocalStorage\b/, /\bDate \. now\b/, /\bconsole\b/]) {
    assert.doesNotMatch(code, forbidden);
  }
});
