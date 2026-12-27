// Adaptateur de l'Oracle vers le garde-fou. Transport factice et profil synthétique : aucun accès réseau.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const loadTs = require('./fixtures/oracle-gate/load-ts.cjs');

const { createOracleAdapter, destinationOf } = loadTs(path.join(__dirname, 'fixtures', 'oracle-gate', 'oracleAdapter.ts'));

globalThis.fetch = () => { throw new Error('réseau réel interdit dans ce banc'); };

const T0 = 1_800_000_000_000;
const KEYS = { gemini: 'CANARI-gemini-1', openai: 'CANARI-openai-2' };
const SYSTEM = 'Profil synthétique : Test, niveau 1';
const TARGETS = {
  ollama: { providerId: 'ollama', model: 'llama3.1', endpoint: 'http://localhost:11434/api/chat' },
  openai: { providerId: 'openai', model: 'gpt-4o-mini', endpoint: 'https://api.openai.com/v1/chat/completions' },
  gemini: {
    providerId: 'gemini', model: 'gemini-2.5-flash',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
  },
};
const ANSWERS = {
  ollama: { message: { content: 'réponse' } },
  openai: { choices: [{ message: { content: 'réponse' } }] },
  gemini: { candidates: [{ content: { parts: [{ text: 'réponse' }] } }] },
};
const reply = (data, over = {}) => ({
  ok: true, status: 200, redirected: false, url: '', headers: { get: () => null }, json: async () => data, ...over,
});
const tick = () => new Promise((r) => setImmediate(r));

// Tous les fournisseurs sont autorisés par défaut : un repli vers un autre serait donc visible
function bench(provider, settings = {}) {
  const b = { calls: [], keyReads: [], localRuns: 0, prompts: 0, raw: null };
  b.settings = { provider, model: '', ollamaUrl: '', ...settings };
  const cloud = [TARGETS.openai, TARGETS.gemini];
  b.policy = {
    available: true, allowCloud: true, consents: [...cloud], cooldowns: {},
    costs: cloud.map((t) => ({ ...t, budgetId: `compte-${t.providerId}`, cost: 'free', remaining: 5, resetAt: null, checkedAt: T0 })),
    locals: [{ ...TARGETS.ollama, relayed: false, proxied: false, checkedAt: T0 }],
  };
  b.keys = { ...KEYS };
  b.respond = async () => reply(ANSWERS[provider]);
  b.localEngine = (q) => `local: ${q}`;
  b.oracle = createOracleAdapter({
    readSettings: () => b.settings,
    readPolicy: () => b.policy,
    readKey: (p) => { b.keyReads.push(p); return b.keys[p]; },
    localEngine: (q) => { b.localRuns += 1; return b.localEngine(q); },
    ledger: { load: () => b.raw, save: (data) => { b.raw = data; } },
    transport: (url, init) => { b.calls.push({ url, init }); return b.respond(url, init); },
    now: () => T0,
  });
  b.ask = (question = 'où ?', history = []) =>
    b.oracle.ask({ question, history, systemPrompt: () => { b.prompts += 1; return SYSTEM; } });
  b.body = () => JSON.parse(b.calls[0].init.body);
  return b;
}
const LOCAL_ANSWER = { origin: 'local-engine', content: 'local: où ?' };

test('moteur local : 0 appel, réponse marquée locale', async () => {
  const b = bench('local');
  assert.deepEqual(await b.ask(), { status: 'answered', ...LOCAL_ANSWER });
  assert.equal(b.calls.length, 0);
  assert.deepEqual(b.keyReads, []);
});

test('ollama, openai, gemini : 1 appel exact chacun, clé en en-tête seulement', async () => {
  const messages = [{ role: 'system', content: SYSTEM }, { role: 'user', content: 'où ?' }];
  const expected = {
    ollama: { headers: {}, body: { model: 'llama3.1', stream: false, messages } },
    openai: { headers: { Authorization: `Bearer ${KEYS.openai}` }, body: { model: 'gpt-4o-mini', messages } },
    gemini: {
      headers: { 'x-goog-api-key': KEYS.gemini },
      body: { systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: 'user', parts: [{ text: 'où ?' }] }] },
    },
  };
  for (const provider of Object.keys(expected)) {
    const b = bench(provider);
    const out = await b.ask();
    assert.deepEqual(out, { status: 'answered', origin: 'provider', target: TARGETS[provider], content: 'réponse' });
    assert.equal(b.calls.length, 1);
    assert.equal(b.calls[0].url, TARGETS[provider].endpoint);
    assert.deepEqual(b.calls[0].init.headers, { 'Content-Type': 'application/json', ...expected[provider].headers });
    assert.deepEqual(b.body(), expected[provider].body);
    assert.equal(b.calls[0].init.redirect, 'error');
    // Pour un envoi externe, toutes les clés sont lues : aucune ne doit se trouver dans le corps
    assert.deepEqual(b.keyReads, provider === 'ollama' ? [] : [provider, 'gemini', 'openai']);
    assert.equal(b.localRuns, 0);
    for (const key of Object.values(KEYS)) {
      assert.ok(!(b.calls[0].url + b.calls[0].init.body + b.raw + JSON.stringify(out)).includes(key));
    }
  }
});

test('destination : adresse Ollama et modèle normalisés, modèle Gemini encodé', () => {
  const at = (s) => destinationOf({ provider: 'ollama', model: '', ollamaUrl: '', ...s });
  assert.equal(at({ ollamaUrl: 'https://192.168.1.20:11434/' }).endpoint, 'https://192.168.1.20:11434/api/chat');
  assert.equal(at({ model: ' m ' }).model, 'm');
  assert.ok(at({ provider: 'gemini', model: 'a/b?c' }).endpoint.endsWith('/models/a%2Fb%3Fc:generateContent'));
});

test('historique : 6 messages au plus et question présente une seule fois', async () => {
  const past = Array.from({ length: 9 }, (_, i) => ({ role: i % 2 ? 'user' : 'assistant', content: `m${i}` }));
  const last = ['m3', 'm4', 'm5', 'm6', 'm7', 'm8', 'où ?'];
  for (const history of [past, [...past, { role: 'user', content: 'où ?' }]]) {
    for (const provider of ['ollama', 'openai']) {
      const b = bench(provider);
      await b.ask('où ?', history);
      assert.deepEqual(b.body().messages.slice(1).map((m) => m.content), last);
    }
    const g = bench('gemini');
    await g.ask('où ?', history);
    assert.deepEqual(g.body().contents.map((c) => c.parts[0].text), last);
    assert.deepEqual(g.body().contents.slice(0, 2).map((c) => c.role), ['user', 'model']);
  }
  // Même texte posé plus tôt : c'est de l'historique, pas un doublon
  const b = bench('ollama');
  await b.ask('où ?', [{ role: 'user', content: 'où ?' }, { role: 'assistant', content: 'là' }]);
  assert.deepEqual(b.body().messages.slice(1).map((m) => m.content), ['où ?', 'là', 'où ?']);
});

test('refus : 0 appel, aucun autre fournisseur, contexte non préparé, réponse locale marquée', async () => {
  const cases = [
    ['openai', (b) => { b.policy.consents = [TARGETS.gemini]; }, 'consent-required'],
    ['gemini', (b) => { b.policy.costs = []; }, 'cost-unknown'],
    ['openai', (b) => { b.settings.model = 'nouveau'; }, 'consent-required'],
    ['ollama', (b) => { b.policy.locals = []; }, 'local-unverified'],
    ['ollama', (b) => { b.settings.ollamaUrl = 'http://192.168.1.20:11434'; }, 'insecure-endpoint'],
    ['ollama', (b) => { b.settings.ollamaUrl = 'https://192.168.1.20:11434'; }, 'consent-required'],
    ['ollama', (b) => { b.settings.ollamaUrl = 'http://localhost:11434/?k=v'; }, 'invalid-endpoint'],
    ['ollama', (b) => { b.settings.provider = 'inconnu'; }, 'state-unavailable'],
  ];
  for (const [provider, change, reason] of cases) {
    const b = bench(provider);
    change(b);
    assert.deepEqual(await b.ask(), { status: 'refused', reason, retryAt: null, ...LOCAL_ANSWER });
    assert.equal(b.calls.length, 0, reason);
    assert.equal(b.prompts, 0, reason);
    assert.deepEqual(b.keyReads, []);
  }
});

test('clé d’un autre fournisseur collée dans la question : 0 appel et aucune trace', async () => {
  for (const [provider, other] of [['openai', 'gemini'], ['gemini', 'openai']]) {
    const b = bench(provider);
    const out = await b.ask(`ma clé ${KEYS[other]}`);
    assert.deepEqual([out.status, out.reason, b.calls.length, b.raw], ['refused', 'secret-in-payload', 0, null]);
    const empty = bench(provider);
    empty.keys[other] = '';
    assert.equal((await empty.ask()).status, 'answered');
  }
});

test('refus suivi d’une annulation ou d’une nouvelle question : aucune réponse', async () => {
  const b = bench('openai');
  b.policy.consents = [];
  const one = b.ask();
  b.oracle.cancel();
  assert.deepEqual(await one, { status: 'cancelled' });
  assert.equal(b.localRuns, 0);
  const [two, three] = await Promise.all([b.ask('deux'), b.ask('trois')]);
  assert.deepEqual([two.status, three.content], ['cancelled', 'local: trois']);
});

test('moteur local en panne : statut explicite, erreur brute non exposée', async () => {
  for (const [provider, expected] of [
    ['local', { status: 'failed', reason: 'local-engine-error', httpStatus: null, retryAt: null }],
    ['openai', { status: 'refused', reason: 'consent-required', retryAt: null }],
  ]) {
    const b = bench(provider);
    b.policy.consents = [];
    b.localEngine = () => { throw new Error(KEYS.openai); };
    assert.deepEqual(await b.ask(), { ...expected, origin: 'local-engine', content: null });
    assert.equal(b.calls.length, 0);
  }
});

test('clé absente : 0 appel', async () => {
  for (const provider of ['openai', 'gemini']) {
    const b = bench(provider);
    b.keys[provider] = '  ';
    assert.deepEqual(await b.ask(), { status: 'refused', reason: 'not-configured', retryAt: null, ...LOCAL_ANSWER });
    assert.equal(b.calls.length, 0);
  }
});

test('échec : 1 seul appel, statut explicite, réponse locale marquée', async () => {
  const cases = [
    [async () => { throw new Error(KEYS.openai); }, { reason: 'network', httpStatus: null, retryAt: null }],
    [async () => reply({}, { ok: false, status: 500 }), { reason: 'http', httpStatus: 500, retryAt: null }],
    [async () => reply({}, { ok: false, status: 429 }), { reason: 'http', httpStatus: 429, retryAt: T0 + 60_000 }],
    [async () => reply({}, { redirected: true }), { reason: 'redirect', httpStatus: 200, retryAt: null }],
    [async () => reply({}), { reason: 'empty-response', httpStatus: null, retryAt: null }],
    [async () => reply({ choices: [{ message: { content: {} } }] }), { reason: 'empty-response', httpStatus: null, retryAt: null }],
  ];
  for (const [respond, expected] of cases) {
    const b = bench('openai');
    b.respond = respond;
    assert.deepEqual(await b.ask(), { status: 'failed', ...expected, ...LOCAL_ANSWER });
    assert.equal(b.calls.length, 1);
  }
});

test('changement de réglage, révocation ou annulation pendant l’appel : aucune réponse', async () => {
  const changes = [
    ['openai', (b) => { b.settings = { ...b.settings, provider: 'gemini' }; }],
    ['openai', (b) => { b.settings = { ...b.settings, provider: 'local' }; }],
    ['gemini', (b) => { b.settings.model = 'nouveau'; }],
    ['ollama', (b) => { b.settings.ollamaUrl = 'http://127.0.0.1:11434'; }],
    ['ollama', (b) => { b.policy.locals = []; }],
    ['gemini', (b) => { b.policy.consents = []; }],
    ['openai', (b) => { b.policy.allowCloud = false; }],
    ['openai', (b) => b.oracle.cancel()],
  ];
  for (const [provider, change] of changes) {
    for (const notify of [true, false]) {
      const b = bench(provider);
      let release;
      b.respond = () => new Promise((r) => { release = r; });
      const pending = b.ask();
      await tick();
      assert.equal(b.calls.length, 1);
      change(b);
      if (notify) {
        b.oracle.revalidate();
        assert.equal(b.calls[0].init.signal.aborted, true);
      }
      release(reply(ANSWERS[provider]));
      assert.deepEqual(await pending, { status: 'cancelled' });
      assert.equal(b.localRuns, 0);
      assert.equal(b.calls.length, 1);
    }
  }
});
