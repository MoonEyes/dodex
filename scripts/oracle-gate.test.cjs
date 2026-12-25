// Contrat d'intégration de la politique local-first. Transport factice : aucun accès réseau.
// ORACLE_GATE=chemin/vers/module.ts rejoue le contrat sur la future implémentation branchée.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const loadTs = require('./fixtures/oracle-gate/load-ts.cjs');

const { createOracleGate } = loadTs(
  process.env.ORACLE_GATE || path.join(__dirname, 'fixtures', 'oracle-gate', 'oracleGate.ts'),
);

globalThis.fetch = () => { throw new Error('réseau réel interdit dans ce banc'); };

const T0 = 1_800_000_000_000;
const SECRET = 'CANARI-cle-factice-123';
const CLOUD = { providerId: 'fake', model: 'free-model', endpoint: 'https://api.fake.invalid/v1/chat' };
const LOCAL = { providerId: 'ollama', model: 'llama3.1', endpoint: 'http://localhost:11434/api/chat' };
const cost = (over = {}) => ({ ...CLOUD, cost: 'free', remaining: 5, resetAt: null, checkedAt: T0, ...over });
const reply = (over = {}) => ({
  ok: true, status: 200, redirected: false, url: '', headers: { get: () => null }, json: async () => ({ text: 'ok' }), ...over,
});
const deferred = () => {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
};
const tick = () => new Promise((r) => setImmediate(r));

// Tout est autorisé par défaut : chaque test ne casse qu'une seule condition.
function bench(over = {}, deps = {}) {
  const b = { now: T0, calls: [], secretReads: 0, respond: async () => reply() };
  b.state = {
    selected: { ...CLOUD }, configured: true, available: true, allowCloud: true, freeOnly: true,
    consents: [{ ...CLOUD }], costs: [cost()], relays: [], cooldowns: {}, ...over,
  };
  b.gate = createOracleGate({
    readState: () => b.state,
    readSecret: () => { b.secretReads += 1; return { header: 'Authorization', value: SECRET }; },
    transport: (url, init) => { b.calls.push({ url, init }); return b.respond(url, init); },
    now: () => b.now,
    ...deps,
  });
  b.ask = (build = (t) => ({ model: t.model, messages: [] })) => b.gate.ask(build);
  return b;
}
const localBench = (over = {}) => bench({
  selected: { ...LOCAL }, allowCloud: false, consents: [], costs: [],
  relays: [{ ...LOCAL, relayed: false, checkedAt: T0 }], ...over,
});

async function refuses(b, reason, build) {
  const out = await b.ask(build);
  assert.equal(b.calls.length, 0, `appel émis alors que ${reason} était attendu`);
  assert.equal(b.secretReads, 0, 'clé lue pour une route refusée');
  assert.deepEqual([out.kind, out.reason], ['blocked', reason]);
}

test('cloud autorisé : 1 appel exact, sans redirection, clé en en-tête seulement', async () => {
  const b = bench();
  const out = await b.ask();
  assert.deepEqual(out, { kind: 'ok', target: CLOUD, data: { text: 'ok' } });
  assert.equal(b.calls.length, 1);
  const { url, init } = b.calls[0];
  assert.equal(url, CLOUD.endpoint);
  const { signal, ...rest } = init;
  assert.ok(signal instanceof AbortSignal);
  assert.deepEqual(rest, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: SECRET },
    body: JSON.stringify({ model: CLOUD.model, messages: [] }),
    redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
  });
});

test('vrai local : 1 appel sans accord cloud, sans quota et sans clé', async () => {
  for (const endpoint of [LOCAL.endpoint, 'http://127.0.0.1:11434/api/chat', 'http://[::1]:11434/api/chat']) {
    const target = { ...LOCAL, endpoint };
    const b = localBench({ selected: target, relays: [{ ...target, relayed: false, checkedAt: T0 }] });
    assert.equal((await b.ask()).kind, 'ok', endpoint);
    assert.equal(b.calls.length, 1);
    assert.equal(b.secretReads, 0);
    assert.equal(b.calls[0].init.headers.Authorization, undefined);
  }
});

test('faux local : une adresse hors boucle locale est cloud, 0 appel', async () => {
  for (const host of [
    '192.168.1.20:11434', '10.0.0.5', '0.0.0.0:11434', 'localhost.evil.invalid', '127.0.0.1.nip.invalid',
    'ollama.local', '[::ffff:127.0.0.1]', 'evil.invalid',
  ]) {
    const target = { ...LOCAL, endpoint: `http://${host}/api/chat` };
    const relays = [{ ...target, relayed: false, checkedAt: T0 }];
    await refuses(localBench({ selected: target, relays }), 'cloud-disabled');
    await refuses(localBench({ selected: target, relays, allowCloud: true }), 'consent-required');
  }
});

test('faux local : relai vers le cloud, déclaré, nommé ou non vérifié, 0 appel', async () => {
  const proof = { ...LOCAL, relayed: false, checkedAt: T0 };
  await refuses(localBench({ relays: [{ ...proof, relayed: true }] }), 'cloud-disabled');
  await refuses(localBench({ relays: [proof, { ...proof, relayed: true }] }), 'cloud-disabled');
  await refuses(localBench({ relays: [] }), 'cloud-disabled');
  await refuses(localBench({ relays: [{ ...proof, checkedAt: T0 - 60_001 }] }), 'cloud-disabled');
  await refuses(localBench({ relays: [{ ...proof, model: 'autre' }] }), 'cloud-disabled');
  for (const model of ['gemma4:cloud', 'gpt-oss:120b-cloud']) {
    await refuses(localBench({ selected: { ...LOCAL, model }, relays: [{ ...proof, model }] }), 'cloud-disabled');
  }
});

test('adresse invalide ou porteuse de secret : 0 appel', async () => {
  for (const endpoint of ['', 'file:///etc/passwd', 'https://u:p@api.fake.invalid/', 'https://api.fake.invalid/?key=x', 'https://api.fake.invalid/#x']) {
    await refuses(bench({ selected: { ...CLOUD, endpoint } }), 'invalid-endpoint');
  }
});

test('accord limité au triplet fournisseur, modèle, destination', async () => {
  for (const change of [{ providerId: 'autre' }, { model: 'nouveau' }, { endpoint: 'https://api.fake.invalid/v2/chat' }]) {
    const selected = { ...CLOUD, ...change };
    await refuses(bench({ selected, costs: [cost(change)] }), 'consent-required');
    // Contre-épreuve : le nouvel accord suffit à rétablir l'appel
    const b = bench({ selected, costs: [cost(change)], consents: [selected] });
    assert.equal((await b.ask()).kind, 'ok');
    assert.equal(b.calls.length, 1);
  }
});

test('changement pendant la préparation : état relu juste avant le transport, 0 appel', async () => {
  const cases = [
    [(b) => { b.state = { ...b.state, consents: [] }; }, 'consent-required'],
    [(b) => { b.state.consents.length = 0; }, 'consent-required'],
    [(b) => { b.state = { ...b.state, allowCloud: false }; }, 'cloud-disabled'],
    [(b) => { b.state.selected.model = 'nouveau'; }, 'target-changed'],
    [(b) => { b.state.selected.endpoint = 'https://autre.invalid/v1/chat'; }, 'target-changed'],
    [(b) => { b.state.selected = null; }, 'target-changed'],
    [(b) => { b.state.costs = [cost({ cost: 'paid' })]; }, 'paid-blocked'],
    [(b) => { b.state.costs = [cost({ remaining: 0 })]; }, 'quota-exhausted'],
    [(b) => { b.now += 60_001; }, 'cost-unknown'],
    [(b) => { b.state.cooldowns = { fake: T0 + 1 }; }, 'cooldown'],
  ];
  for (const [change, reason] of cases) {
    const b = bench();
    await refuses(b, reason, async (t) => { await tick(); change(b); return { model: t.model }; });
  }
});

test('coût et quota gratuits : payant, inconnu, épuisé ou périmé, 0 appel', async () => {
  const cases = [
    [[cost({ cost: 'paid' })], 'paid-blocked'],
    [[cost({ cost: 'unknown' })], 'cost-unknown'],
    [[], 'cost-unknown'],
    [[cost({ model: 'autre' })], 'cost-unknown'],
    [[cost({ remaining: null })], 'quota-unknown'],
    [[cost({ remaining: NaN })], 'quota-unknown'],
    [[cost({ remaining: 0 })], 'quota-exhausted'],
    [[cost({ checkedAt: T0 - 60_001 })], 'cost-unknown'],
    [[cost({ checkedAt: T0 + 1 })], 'cost-unknown'],
    [[cost({ resetAt: T0 })], 'cost-unknown'],
    [[cost({ checkedAt: T0 - 10 }), cost({ cost: 'paid' })], 'paid-blocked'],
  ];
  for (const [costs, reason] of cases) await refuses(bench({ costs }), reason);
  const edge = bench({ costs: [cost({ checkedAt: T0 - 60_000, remaining: 1 })] });
  assert.equal((await edge.ask()).kind, 'ok');
});

test('un relevé de quota à 1 ne finance pas deux appels ; un nouveau relevé rouvre', async () => {
  const b = bench({ costs: [cost({ remaining: 1 })] });
  assert.equal((await b.ask()).kind, 'ok');
  assert.equal((await b.ask()).reason, 'quota-exhausted');
  assert.equal(b.calls.length, 1);
  b.now += 1;
  b.state.costs = [cost({ remaining: 1, checkedAt: b.now })];
  assert.equal((await b.ask()).kind, 'ok');
  assert.equal(b.calls.length, 2);
});

test('corps : autre modèle ou repli côté serveur, 0 appel', async () => {
  for (const extra of [{ model: 'payant' }, { models: ['a', 'b'] }, { route: 'fallback' }, { fallbacks: ['x'] }]) {
    await refuses(bench(), 'payload-invalid', (t) => ({ model: t.model, ...extra }));
  }
  await refuses(bench(), 'payload-invalid', () => ({ messages: [] }));
});

test('modèle porté par le chemin (forme Gemini) : 1 appel', async () => {
  const selected = { ...CLOUD, endpoint: 'https://api.fake.invalid/models/free-model:generateContent' };
  const b = bench({ selected, consents: [selected], costs: [cost(selected)] });
  assert.equal((await b.ask(() => ({ contents: [] }))).kind, 'ok');
  assert.equal(b.calls.length, 1);
});

test('redirection : refusée, jamais suivie ni relancée', async () => {
  for (const over of [{ redirected: true }, { ok: false, status: 302 }, { ok: false, status: 0, redirected: true }, { url: 'https://autre.invalid/' }]) {
    const b = bench();
    b.respond = async () => reply(over);
    const out = await b.ask();
    assert.deepEqual([out.kind, out.reason], ['failed', 'redirect']);
    assert.equal(b.calls.length, 1);
  }
});

test('échec réseau, 429, 402 ou 500 : ni relance ni repli', async () => {
  for (const status of [402, 429, 500]) {
    const b = bench();
    b.respond = async () => reply({ ok: false, status, headers: { get: () => '30' } });
    const out = await b.ask();
    assert.deepEqual([out.kind, out.reason, out.status], ['failed', 'http', status]);
    assert.equal(b.calls.length, 1);
    if (status === 429) {
      assert.equal(out.retryAt, T0 + 30_000);
      assert.equal((await b.ask()).reason, 'cooldown');
      assert.equal(b.calls.length, 1);
    }
  }
  const b = bench();
  b.respond = async () => { throw new Error('ECONNREFUSED'); };
  assert.equal((await b.ask()).reason, 'network');
  assert.equal(b.calls.length, 1);
});

test('annulation avant envoi : 0 appel ; pendant : signal coupé et réponse tardive ignorée', async () => {
  const early = bench();
  const body = deferred();
  const waiting = early.ask(() => body.promise);
  early.gate.cancel();
  body.resolve({ model: CLOUD.model });
  assert.equal((await waiting).kind, 'cancelled');
  assert.equal(early.calls.length, 0);

  const b = bench();
  const late = deferred();
  b.respond = () => late.promise; // transport qui ignore le signal
  const pending = b.ask();
  await tick();
  assert.equal(b.calls.length, 1);
  b.gate.cancel();
  assert.equal(b.calls[0].init.signal.aborted, true);
  late.resolve(reply());
  assert.deepEqual(await pending, { kind: 'cancelled' });
});

test('nouvelle question : la précédente est coupée, seule la dernière répond', async () => {
  const b = bench();
  const first = deferred();
  b.respond = () => (b.calls.length === 1 ? first.promise : Promise.resolve(reply({ json: async () => 'deux' })));
  const one = b.ask();
  await tick();
  const two = b.ask();
  first.resolve(reply({ json: async () => 'un' }));
  assert.equal((await one).kind, 'cancelled');
  assert.equal((await two).data, 'deux');
  assert.equal(b.calls[0].init.signal.aborted, true);
});

test('révocation ou changement pendant l’appel : réponse jetée, même sans revalidate()', async () => {
  const changes = [
    (b) => { b.state.consents = []; },
    (b) => { b.state.allowCloud = false; },
    (b) => { b.state.selected.model = 'nouveau'; },
  ];
  for (const change of changes) {
    for (const stage of ['headers', 'body', 'revalidate']) {
      const b = bench();
      const gateOpen = deferred();
      b.respond = stage === 'body'
        ? async () => reply({ json: () => gateOpen.promise })
        : () => gateOpen.promise;
      const pending = b.ask();
      await tick();
      change(b);
      if (stage === 'revalidate') {
        b.gate.revalidate();
        assert.equal(b.calls[0].init.signal.aborted, true);
      } else gateOpen.resolve(stage === 'body' ? { text: 'tard' } : reply());
      assert.deepEqual(await pending, { kind: 'cancelled' }, stage);
      assert.equal(b.calls.length, 1);
    }
  }
  const same = bench();
  const open = deferred();
  same.respond = () => open.promise;
  const pending = same.ask();
  await tick();
  same.state.costs = [];
  same.gate.revalidate();
  open.resolve(reply());
  assert.equal((await pending).kind, 'ok', 'un quota consommé ne jette pas la réponse déjà payée');
});

test('délai dépassé : signal coupé, aucune relance', async () => {
  const b = bench({}, { timeoutMs: 5 });
  b.respond = () => new Promise(() => {});
  assert.equal((await b.ask()).reason, 'timeout');
  assert.equal(b.calls[0].init.signal.aborted, true);
  assert.equal(b.calls.length, 1);
});

test('moteur intégré, état illisible, non configuré : 0 appel', async () => {
  await refuses(bench({ selected: null }), 'builtin-selected');
  await refuses(bench({}, { readState: () => { throw new Error(SECRET); } }), 'state-unavailable');
  await refuses(bench({ configured: false }), 'not-configured');
  await refuses(bench({ available: false }), 'unavailable');
  await refuses(bench({ allowCloud: 'false' }), 'cloud-disabled');
});

test('aucun secret dans les résultats, les journaux, l’URL ou le corps', async () => {
  const seen = [];
  const names = ['log', 'info', 'warn', 'error', 'debug', 'trace'];
  const original = Object.fromEntries(names.map((n) => [n, console[n]]));
  for (const n of names) console[n] = (...args) => { seen.push(args); };
  try {
    const failures = [
      async () => { throw new Error(`refus pour ${SECRET}`); },
      async () => reply({ ok: false, status: 401, json: async () => ({ error: SECRET }) }),
      async () => reply({ json: async () => { throw new Error(SECRET); } }),
      async () => reply(),
    ];
    for (const respond of failures) {
      const b = bench();
      b.respond = respond;
      assert.ok(!JSON.stringify(await b.ask()).includes(SECRET));
      assert.ok(!(b.calls[0].url + b.calls[0].init.body).includes(SECRET));
    }
    const leak = bench();
    const out = await leak.ask((t) => ({ model: t.model, prompt: `ma clé ${SECRET}` }));
    assert.equal(out.reason, 'secret-in-payload');
    assert.equal(leak.calls.length, 0);
  } finally {
    Object.assign(console, original);
  }
  assert.deepEqual(seen, []);
});

test('boucle locale traitée comme cloud : la révocation en vol jette aussi la réponse', async () => {
  const b = localBench({ relays: [], allowCloud: true, consents: [{ ...LOCAL }], costs: [cost(LOCAL)] });
  const open = deferred();
  b.respond = () => open.promise;
  const pending = b.ask();
  await tick();
  assert.equal(b.calls.length, 1);
  b.state.consents = [];
  open.resolve(reply());
  assert.deepEqual(await pending, { kind: 'cancelled' });
});
