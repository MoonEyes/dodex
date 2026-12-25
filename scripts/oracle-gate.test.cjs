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
const CLOUD = { providerId: 'openai', model: 'free-model', endpoint: 'https://api.fake.invalid/v1/chat/completions' };
const LOCAL = { providerId: 'ollama', model: 'llama3.1', endpoint: 'http://localhost:11434/api/chat' };
const cost = (over = {}) => ({ ...CLOUD, budgetId: 'compte-1', cost: 'free', remaining: 5, resetAt: null, checkedAt: T0, ...over });
const reply = (over = {}) => ({
  ok: true, status: 200, redirected: false, url: '', headers: { get: () => null }, json: async () => ({ text: 'ok' }), ...over,
});
// Même contrat que localStorage ; survit à la recréation de la garde
const store = (raw = null) => ({ raw, saves: 0, load() { return this.raw; }, save(data) { this.saves += 1; this.raw = data; } });
const proof = (over = {}) => ({ ...LOCAL, relayed: false, proxied: false, checkedAt: T0, ...over });
const payload = (t, over = {}) => ({ model: t.model, messages: [{ role: 'user', content: 'q' }], ...over });
const deferred = () => {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
};
const tick = () => new Promise((r) => setImmediate(r));

// Tout est autorisé par défaut : chaque test ne casse qu'une seule condition.
function bench(over = {}, deps = {}) {
  const b = { now: T0, calls: [], secretReads: 0, ledger: store(), respond: async () => reply() };
  b.state = {
    selected: { ...CLOUD }, configured: true, available: true, allowCloud: true,
    consents: [{ ...CLOUD }], costs: [cost()], locals: [], cooldowns: {}, ...over,
  };
  b.restart = () => { b.gate = createOracleGate(b.deps); };
  b.deps = {
    readState: () => b.state,
    readSecret: () => { b.secretReads += 1; return { header: 'Authorization', scheme: 'Bearer', value: SECRET }; },
    knownSecrets: () => [],
    ledger: { load: () => b.ledger.load(), save: (data) => b.ledger.save(data) },
    transport: (url, init) => { b.calls.push({ url, init }); return b.respond(url, init); },
    now: () => b.now,
    ...deps,
  };
  b.restart();
  b.ask = (build = (t) => payload(t)) => b.gate.ask(build);
  return b;
}
const localBench = (over = {}) => bench({
  selected: { ...LOCAL }, allowCloud: false, consents: [], costs: [],
  locals: [proof()], ...over,
});

async function refuses(b, reason, build) {
  const out = await b.ask(build);
  assert.equal(b.calls.length, 0, `appel émis alors que ${reason} était attendu`);
  assert.equal(b.secretReads, 0, 'clé lue pour une route refusée');
  assert.deepEqual([out.kind, out.reason], ['blocked', reason]);
}

const refusesDuring = (b, change, reason) =>
  refuses(b, reason, async (t) => { await tick(); change(b); return payload(t); });

// Appel parti, suspendu avant les en-têtes ou avant le corps, transport sourd au signal
async function inFlight(b, stage) {
  const open = deferred();
  b.respond = stage === 'corps' ? async () => reply({ json: () => open.promise }) : () => open.promise;
  const pending = b.ask();
  await tick();
  assert.equal(b.calls.length, 1);
  return { b, pending, release: () => open.resolve(stage === 'corps' ? { text: 'tard' } : reply()) };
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
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SECRET}` },
    body: JSON.stringify(payload(CLOUD)),
    redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
  });
});

test('vrai local : 1 appel sans accord cloud, sans quota et sans clé', async () => {
  for (const endpoint of [LOCAL.endpoint, 'http://127.0.0.1:11434/api/chat', 'http://[::1]:11434/api/chat']) {
    const target = { ...LOCAL, endpoint };
    const b = localBench({ selected: target, locals: [proof(target)] });
    assert.equal((await b.ask()).kind, 'ok', endpoint);
    assert.equal(b.calls.length, 1);
    assert.equal(b.secretReads, 0);
    assert.equal(b.calls[0].init.headers.Authorization, undefined);
  }
});

test('faux local : une adresse hors boucle locale est externe, 0 appel', async () => {
  for (const host of [
    '192.168.1.20:11434', '10.0.0.5', 'localhost.evil.invalid', '127.0.0.1.nip.invalid', 'ollama.local', 'evil.invalid',
  ]) {
    const target = { ...LOCAL, endpoint: `https://${host}/api/chat` };
    const locals = [proof(target)];
    await refuses(localBench({ selected: target, locals }), 'cloud-disabled');
    await refuses(localBench({ selected: target, locals, allowCloud: true, costs: [cost(target)] }), 'consent-required');
  }
});

// Tout le nécessaire à un envoi externe est fourni : seul le statut local peut refuser
const consentedLocal = (target, locals) =>
  localBench({ selected: target, locals, allowCloud: true, consents: [target], costs: [cost(target)] });

test('boucle locale non prouvée : 0 appel, même avec accord exact, coût et quota gratuits', async () => {
  const cases = [
    [], [proof({ relayed: true })], [proof({ relayed: undefined })],
    [proof({ proxied: true })], [proof({ proxied: undefined })],
    [proof({ checkedAt: T0 - 60_001 })], [proof({ checkedAt: T0 + 1 })], [proof({ checkedAt: NaN })],
    [proof({ checkedAt: T0 - 1, relayed: true }), proof()], [proof(), proof({ checkedAt: T0 + 1 })],
    [proof({ providerId: 'openai' })], [proof({ model: 'autre' })], [proof({ endpoint: 'http://127.0.0.1:11434/api/chat' })],
  ];
  for (const locals of cases) await refuses(consentedLocal({ ...LOCAL }, locals), 'local-unverified');
  for (const model of ['gemma4:cloud', 'gpt-oss:120b-cloud', 'gpt-oss:120B-Cloud ']) {
    await refuses(consentedLocal({ ...LOCAL, model }, [proof({ model })]), 'local-unverified');
  }
  for (const host of ['localhost:11434', '127.0.0.1:11434', '[::1]:11434']) {
    await refuses(consentedLocal({ ...LOCAL, endpoint: `https://${host}/api/chat` }, []), 'local-unverified');
  }
  for (const host of ['0.0.0.0:11434', '[::]:11434', '[::ffff:127.0.0.1]:11434', 'localhost.:11434', 'localhost..:11434', 'x.localhost:11434', '[::7f00:1]:11434']) {
    const target = { ...LOCAL, endpoint: `https://${host}/api/chat` };
    await refuses(consentedLocal(target, [proof(target)]), 'local-unverified');
  }
  const ok = consentedLocal({ ...LOCAL }, [proof({ checkedAt: T0 - 60_000 })]);
  assert.equal((await ok.ask()).kind, 'ok');
  assert.equal(ok.calls.length, 1);
  assert.equal(ok.secretReads, 0, 'accord cloud présent : toujours aucune clé pour le local');
  assert.equal(ok.ledger.saves, 0, 'le local ne débite aucun quota');
});

test('preuves locales du même instant, contradictoires ou en double : 0 appel dans les deux ordres', async () => {
  for (const pair of [[proof(), proof({ relayed: true })], [proof(), proof({ proxied: true })], [proof(), proof()]]) {
    await refuses(consentedLocal({ ...LOCAL }, pair), 'local-unverified');
    await refuses(consentedLocal({ ...LOCAL }, [...pair].reverse()), 'local-unverified');
  }
});

test('preuve locale perdue pendant la préparation : 0 appel', async () => {
  for (const locals of [[], [proof({ relayed: true })], [proof({ proxied: true })]]) {
    await refusesDuring(localBench(), (b) => { b.state.locals = locals; }, 'local-unverified');
  }
});

test('preuve locale perdue pendant l’appel : coupé et réponse jetée, avec et sans revalidate()', async () => {
  const changes = [
    (b) => { b.state.locals = []; },
    (b) => { b.state.locals = [proof({ relayed: true })]; },
    (b) => { b.state.locals = [proof({ proxied: true })]; },
    (b) => { b.state.locals = [proof(), proof()]; },
    (b) => { b.now += 60_001; },
  ];
  for (const [i, change] of changes.entries()) {
    for (const stage of ['en-têtes', 'corps']) {
      for (const notify of [true, false]) {
        const { b, pending, release } = await inFlight(localBench(), stage);
        change(b);
        if (notify) b.gate.revalidate();
        assert.equal(b.calls[0].init.signal.aborted, notify, `cas ${i}, ${stage}`);
        release();
        assert.deepEqual(await pending, { kind: 'cancelled' }, `cas ${i}, ${stage}, revalidate ${notify}`);
        assert.equal(b.calls.length, 1);
      }
    }
  }
  // Contre-épreuve : un appel long passe si la preuve a été rafraîchie
  const { b, pending, release } = await inFlight(localBench(), 'corps');
  b.now += 60_001;
  b.state.locals = [proof({ checkedAt: b.now })];
  b.gate.revalidate();
  release();
  assert.equal((await pending).kind, 'ok');
});

test('HTTP externe : 0 appel et clé non lue, LAN compris, avec ou sans clé', async () => {
  for (const base of [CLOUD, LOCAL]) {
    for (const host of ['api.fake.invalid', '192.168.1.20:11434']) {
      for (const [scheme, allowed] of [['http', false], ['https', true]]) {
        const target = { ...base, endpoint: `${scheme}://${host}/x` };
        for (const readSecret of [undefined, () => null]) {
          const b = bench({ selected: target, consents: [target], costs: [cost(target)] }, readSecret && { readSecret });
          if (!allowed) await refuses(b, 'insecure-endpoint');
          else {
            assert.equal((await b.ask()).kind, 'ok');
            assert.equal(b.calls.length, 1);
          }
        }
      }
    }
  }
});

test('LAN : 1 appel avec accord exact, coût gratuit et quota ; 0 si un seul manque', async () => {
  const lan = { ...LOCAL, endpoint: 'https://192.168.1.20:11434/api/chat' };
  const lanBench = (over = {}) => bench({ selected: lan, consents: [lan], costs: [cost(lan)], ...over });
  const ok = lanBench();
  assert.equal((await ok.ask()).kind, 'ok');
  assert.equal(ok.calls.length, 1);
  await refuses(lanBench({ consents: [{ ...lan, endpoint: 'https://192.168.1.21:11434/api/chat' }] }), 'consent-required');
  await refuses(lanBench({ costs: [] }), 'cost-unknown');
  await refuses(lanBench({ costs: [cost({ ...lan, cost: 'paid' })] }), 'paid-blocked');
  await refuses(lanBench({ costs: [cost({ ...lan, remaining: null })] }), 'quota-unknown');
  await refuses(lanBench({ costs: [cost({ ...lan, remaining: 0 })] }), 'quota-exhausted');
});

test('adresse invalide ou porteuse de secret : 0 appel', async () => {
  for (const endpoint of ['', 'file:///etc/passwd', 'https://u:p@api.fake.invalid/', 'https://api.fake.invalid/?key=x', 'https://api.fake.invalid/#x']) {
    await refuses(bench({ selected: { ...CLOUD, endpoint } }), 'invalid-endpoint');
  }
});

test('accord limité au triplet fournisseur, modèle, destination', async () => {
  for (const change of [{ providerId: 'ollama' }, { model: 'nouveau' }, { endpoint: 'https://api.fake.invalid/v2/chat' }]) {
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
    [(b) => { b.state.cooldowns = { openai: T0 + 1 }; }, 'cooldown'],
    [(b) => { b.ledger.raw = '{'; }, 'ledger-unavailable'],
  ];
  for (const [change, reason] of cases) {
    await refusesDuring(bench(), change, reason);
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
    [[cost({ checkedAt: T0 - 10 }), cost({ resetAt: T0 })], 'cost-unknown'],
    [[cost(), cost({ cost: 'paid', checkedAt: T0 + 1 })], 'cost-unknown'],
    [[cost(), cost({ cost: 'paid', checkedAt: NaN })], 'cost-unknown'],
    [[cost({ resetAt: Infinity })], 'cost-unknown'],
    [[cost({ resetAt: undefined })], 'cost-unknown'],
    [[cost({ checkedAt: T0 - 60_001 })], 'cost-unknown'],
    [[cost({ checkedAt: T0 + 1 })], 'cost-unknown'],
    [[cost({ resetAt: T0 })], 'cost-unknown'],
    [[cost({ checkedAt: T0 - 10 }), cost({ cost: 'paid' })], 'paid-blocked'],
  ];
  // freeOnly: false reste sans effet : le payant n'est plus une option
  for (const [costs, reason] of cases) await refuses(bench({ costs, freeOnly: false }), reason);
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

test('quota non entier ou inférieur à 1 : 0 appel', async () => {
  for (const remaining of [0.5, 1.5, -1, Infinity, '5', undefined, 2 ** 53]) {
    await refuses(bench({ costs: [cost({ remaining })] }), 'quota-unknown');
  }
});

test('relevés du même instant, contradictoires ou en double : 0 appel dans les deux ordres', async () => {
  for (const other of [cost({ cost: 'paid', remaining: 0 }), cost({ remaining: 4 }), cost({ resetAt: T0 + 9 }), cost()]) {
    await refuses(bench({ costs: [cost(), other] }), 'evidence-conflict');
    await refuses(bench({ costs: [other, cost()] }), 'evidence-conflict');
  }
  const superseded = bench({ costs: [cost({ checkedAt: T0 - 1 }), cost({ checkedAt: T0 - 1 }), cost()] });
  assert.equal((await superseded.ask()).kind, 'ok');
  assert.equal(superseded.calls.length, 1);
});

test('redémarrage : un relevé à 1 déjà débité donne 0 appel, un relevé plus récent rouvre', async () => {
  const b = bench({ costs: [cost({ remaining: 1 })] });
  assert.equal((await b.ask()).kind, 'ok');
  b.restart();
  assert.equal((await b.ask()).reason, 'quota-exhausted');
  assert.equal(b.calls.length, 1);
  b.now += 2;
  b.state.costs = [cost({ remaining: 1, checkedAt: b.now })];
  assert.equal((await b.ask()).kind, 'ok');
  // Retour à un relevé antérieur à celui déjà débité
  b.state.costs = [cost({ remaining: 1, checkedAt: T0 + 1 })];
  b.restart();
  assert.equal((await b.ask()).reason, 'cost-unknown');
  assert.equal(b.calls.length, 2);
});

test('relevé pris avant l’envoi mais livré après : 0 appel, redémarrage compris', async () => {
  for (const restart of [false, true]) {
    const b = bench({ costs: [cost({ remaining: 1 })] });
    b.now = T0 + 20;
    assert.equal((await b.ask()).kind, 'ok');
    b.now = T0 + 30;
    // Avant, pendant l'envoi, ou même date que le relevé débité avec un autre compte
    for (const over of [{ checkedAt: T0 + 10 }, { checkedAt: T0 + 15 }, { checkedAt: T0 + 20 }, { remaining: 5 }]) {
      b.state.costs = [cost({ remaining: 1, ...over })];
      if (restart) b.restart();
      assert.equal((await b.ask()).reason, 'cost-unknown', JSON.stringify(over));
      assert.equal(b.calls.length, 1);
    }
    b.state.costs = [cost({ remaining: 1, checkedAt: T0 + 21 })];
    assert.equal((await b.ask()).kind, 'ok');
    assert.equal(b.calls.length, 2);
  }
});

test('la date du dernier envoi ne recule jamais, même si l’horloge recule', async () => {
  const b = bench({ costs: [cost({ remaining: 2 })] });
  b.now = T0 + 50;
  await b.ask();
  b.now = T0 + 10;
  assert.equal((await b.ask()).kind, 'ok');
  b.now = T0 + 60;
  b.state.costs = [cost({ checkedAt: T0 + 40 })];
  assert.equal((await b.ask()).reason, 'cost-unknown');
  assert.equal(b.calls.length, 2);
});

test('purge calculée depuis l’envoi, pas depuis le relevé', async () => {
  const DAY = 86_400_000;
  const b = bench({ costs: [cost({ remaining: 1 })] });
  b.now = T0 + 50_000;
  await b.ask();
  const other = { ...CLOUD, model: 'second' };
  b.now = T0 + DAY + 1;
  b.state = { ...b.state, selected: other, consents: [other], costs: [cost({ ...other, checkedAt: b.now })] };
  assert.equal((await b.ask()).kind, 'ok');
  assert.ok(b.ledger.raw.includes(CLOUD.model));
});

test('annulation, révocation ou changement pendant un rappel synchrone : 0 appel', async () => {
  const acts = {
    annulation: (b) => b.gate.cancel(),
    révocation: (b) => { b.state = { ...b.state, consents: [] }; },
    'cloud coupé': (b) => { b.state = { ...b.state, allowCloud: false }; },
    choix: (b) => { b.state = { ...b.state, selected: null }; },
    'preuve locale': (b) => { b.state = { ...b.state, locals: [] }; },
  };
  const hook = (name, b, fire) => {
    if (name === 'load' || name === 'save') {
      const original = b.ledger[name].bind(b.ledger);
      b.ledger[name] = (data) => { fire(name); return original(data); };
    } else {
      const original = b.deps[name];
      b.deps[name] = (...args) => { const out = original(...args); fire(name); return out; };
    }
    b.restart();
  };
  const run = async (make, name, act) => {
    const b = make();
    let armed = false;
    hook(name, b, () => { if (armed) { armed = false; act(b); } });
    const out = await b.ask((t) => { armed = true; return payload(t); });
    assert.equal(armed, false, `${name} jamais appelé`);
    assert.equal(b.calls.length, 0, name);
    return out;
  };
  for (const name of ['load', 'save', 'readSecret', 'knownSecrets']) {
    for (const act of ['annulation', 'révocation', 'cloud coupé', 'choix']) {
      assert.deepEqual(await run(bench, name, acts[act]), { kind: 'cancelled' }, `${name}, ${act}`);
    }
  }
  for (const act of ['annulation', 'choix', 'preuve locale']) {
    assert.deepEqual(await run(localBench, 'load', acts[act]), { kind: 'cancelled' }, `local, ${act}`);
  }
  // Annulation pendant la toute dernière lecture d'état
  const b = bench();
  let saved = false;
  b.deps.readState = () => { if (saved) b.gate.cancel(); return b.state; };
  const { save } = b.ledger;
  b.ledger.save = function (data) { save.call(this, data); saved = true; };
  b.restart();
  assert.deepEqual(await b.ask(), { kind: 'cancelled' });
  assert.equal(b.calls.length, 0);
});

test('question imbriquée dans le premier contrôle : seule la plus récente part, et reste annulable', async () => {
  const b = bench();
  let nested;
  let fired = false;
  const { load } = b.ledger;
  b.ledger.load = function () {
    if (!fired) { fired = true; nested = b.ask(); }
    return load.call(this);
  };
  b.respond = () => new Promise(() => {});
  assert.deepEqual(await b.ask(), { kind: 'cancelled' });
  await tick();
  assert.equal(b.calls.length, 1);
  b.gate.cancel();
  assert.equal(b.calls[0].init.signal.aborted, true);
  assert.deepEqual(await nested, { kind: 'cancelled' });
});

test('deux gardes simultanées, un seul registre, quota à 1 : 1 appel', async () => {
  const b = bench({ costs: [cost({ remaining: 1 })] });
  const one = b.ask();
  b.restart();
  const two = b.ask();
  assert.deepEqual([await one, await two].map((o) => o.reason ?? o.kind), ['ok', 'quota-exhausted']);
  assert.equal(b.calls.length, 1);
});

test('débit écrit avant le transport, conservé si l’appel échoue', async () => {
  const b = bench({ costs: [cost({ remaining: 1 })] });
  let savesAtSend = -1;
  b.respond = async () => { savesAtSend = b.ledger.saves; throw new Error('coupure'); };
  assert.equal((await b.ask()).reason, 'network');
  assert.equal(savesAtSend, 1);
  b.restart();
  assert.equal((await b.ask()).reason, 'quota-exhausted');
  assert.equal(b.calls.length, 1);
});

const limited = (seconds) => reply({ ok: false, status: 429, headers: { get: () => String(seconds) } });

test('redémarrage : la pause demandée par un 429 est conservée puis expire', async () => {
  const b = bench();
  b.respond = async () => limited(30);
  await b.ask();
  b.restart();
  assert.deepEqual(await b.ask(), { kind: 'blocked', reason: 'cooldown', retryAt: T0 + 30_000 });
  assert.equal(b.calls.length, 1);
  b.now += 30_000;
  b.respond = async () => reply();
  assert.equal((await b.ask()).kind, 'ok');
  assert.equal(b.calls.length, 2);
});

// Un rejet non géré ferait aussi échouer ces tests : node:test l'attribue au test en cours
for (const [name, interrupt] of [
  ['annulation', async (b, pending) => { b.gate.cancel(); assert.deepEqual(await pending, { kind: 'cancelled' }); }],
  ['délai', async (b, pending) => { assert.equal((await pending).reason, 'timeout'); }],
  ['nouvelle question', async (b, pending) => {
    b.respond = async () => reply({ json: async () => 'deux' });
    assert.equal((await b.ask()).data, 'deux');
    assert.deepEqual(await pending, { kind: 'cancelled' });
  }],
]) {
  test(`429 tardif après ${name}, transport sourd au signal : pause retenue, 0 nouvel appel`, async () => {
    for (const restart of [false, true]) {
      const b = bench({}, name === 'délai' ? { timeoutMs: 5 } : {});
      const late = deferred();
      b.respond = () => late.promise;
      const pending = b.ask();
      await tick();
      await interrupt(b, pending);
      const sent = b.calls.length;
      late.resolve(limited(120));
      await tick();
      if (restart) b.restart();
      assert.deepEqual(await b.ask(), { kind: 'blocked', reason: 'cooldown', retryAt: T0 + 120_000 });
      assert.equal(b.calls.length, sent);
    }
  });
}

test('un 429 plus court n’écourte pas la pause précédente, en mémoire comme au registre', async () => {
  for (const restart of [false, true]) {
    for (const [first, second] of [[120, 30], [30, 120]]) {
      const b = bench();
      const replies = [deferred(), deferred()];
      b.respond = () => replies[b.calls.length - 1].promise;
      const one = b.ask();
      await tick();
      const two = b.ask();
      await tick();
      replies[0].resolve(limited(first));
      await tick();
      replies[1].resolve(limited(second));
      assert.equal((await one).kind, 'cancelled');
      assert.equal((await two).retryAt, T0 + 120_000);
      if (restart) b.restart();
      assert.equal((await b.ask()).retryAt, T0 + 120_000);
      assert.equal(b.calls.length, 2);
    }
  }
});

test('la pause écrite par une autre garde n’est pas écourtée au registre', async () => {
  const b = bench();
  const short = deferred();
  b.respond = () => short.promise;
  const one = b.ask();
  await tick();
  b.restart();
  b.respond = async () => limited(120);
  await b.ask();
  short.resolve(limited(30));
  await one;
  b.restart();
  assert.equal((await b.ask()).retryAt, T0 + 120_000);
  assert.equal(b.calls.length, 2);
});

test('pause dont l’écriture a échoué : reprise à la prochaine écriture réussie', async () => {
  const b = bench();
  const { save } = b.ledger;
  b.respond = async () => {
    b.ledger.save = () => { throw new Error('plein'); };
    return limited(3600);
  };
  await b.ask();
  assert.ok(!b.ledger.raw.includes(String(T0 + 3_600_000)));
  b.ledger.save = save;
  // Un autre fournisseur écrit : la pause d'openai doit suivre
  const other = { ...LOCAL, endpoint: 'https://192.168.1.20/api/chat' };
  b.state = { ...b.state, selected: other, consents: [other, CLOUD], costs: [cost(other), cost()] };
  b.respond = async () => reply();
  assert.equal((await b.ask()).kind, 'ok');
  b.state = { ...b.state, selected: CLOUD };
  b.restart();
  assert.equal((await b.ask()).retryAt, T0 + 3_600_000);
  assert.equal(b.calls.length, 2);
});

test('429 dont l’en-tête est illisible : pause de 60 s', async () => {
  const b = bench();
  b.respond = async () => reply({ ok: false, status: 429, headers: { get: () => { throw new Error(SECRET); } } });
  assert.deepEqual(await b.ask(), { kind: 'failed', reason: 'http', status: 429, retryAt: T0 + 60_000 });
  assert.equal((await b.ask()).reason, 'cooldown');
  assert.equal(b.calls.length, 1);
});

test('transport qui échoue après l’annulation : aucun rejet non géré', async () => {
  const unhandled = [];
  const spy = (e) => unhandled.push(e);
  process.on('unhandledRejection', spy);
  try {
    const b = bench();
    let fail;
    b.respond = () => new Promise((_, reject) => { fail = reject; });
    const pending = b.ask();
    await tick();
    b.gate.cancel();
    await pending;
    fail(new Error('tard'));
    await tick();
    await tick();
  } finally {
    process.off('unhandledRejection', spy);
  }
  assert.deepEqual(unhandled, []);
});

test('429 dont l’écriture échoue : pause tenue en mémoire, même si l’état déclare NaN', async () => {
  const b = bench();
  b.respond = async () => {
    b.ledger.save = () => { throw new Error('plein'); };
    return limited(30);
  };
  await b.ask();
  b.state.cooldowns = { openai: NaN };
  assert.equal((await b.ask()).reason, 'cooldown');
  assert.equal(b.calls.length, 1);
});

test('registre illisible ou corrompu : 0 appel externe et jamais réécrit ; le local continue', async () => {
  const debits = (...rows) => JSON.stringify({ v: 3, debits: rows, cooldowns: [] });
  const broken = [
    '', '{', 'null', '[]', '{}', '{"v":1,"debits":[],"cooldowns":[]}', '{"v":2,"debits":[],"cooldowns":[]}', '{"v":4,"debits":[],"cooldowns":[]}', '{"v":3,"debits":[]}',
    '{"v":3,"debits":[1],"cooldowns":[]}', '{"v":3,"debits":[],"cooldowns":[["openai",null]]}', '{"v":3,"debits":[],"cooldowns":[],"x":1}',
    `{"v":3,"debits":[],"cooldowns":[["openai",${T0}],["openai",${T0}]]}`,
    ...[-1, 0, 0.5, '1', 6].map((calls) => debits(['k', T0, 5, T0, calls])), debits(['k', null, 5, T0, 1]), debits(['k', T0, 5, null, 1]),
    debits(['k', T0, 5, T0 - 1, 1]), debits(['k', T0, null, T0, 1]), debits(['k', T0, '5', T0, 1]), debits(['k', T0, 5.5, T0, 1]), debits(['k', T0, 5, T0, 1, 1]), debits(['k', T0, 1]),
    debits(['k', T0, 5, T0, 1], ['k', T0, 5, T0, 2]), undefined,
  ];
  for (const raw of broken) {
    const b = bench();
    b.ledger.raw = raw;
    await refuses(b, 'ledger-unavailable');
    assert.equal(b.ledger.saves, 0);
    const local = localBench();
    local.ledger.raw = raw;
    local.respond = async () => limited(30);
    await local.ask();
    assert.equal(local.calls.length, 1);
    assert.equal(local.ledger.saves, 0, 'remis à zéro par un 429 local');
  }
  const b = bench();
  b.ledger.load = () => { throw new Error(SECRET); };
  await refuses(b, 'ledger-unavailable');
});

test('écriture du registre en échec, levée ou silencieuse : 0 appel externe ; le local continue', async () => {
  for (const save of [() => { throw new Error('QuotaExceededError'); }, () => {}]) {
    const b = bench();
    b.ledger.save = save;
    assert.deepEqual(await b.ask(), { kind: 'blocked', reason: 'ledger-unavailable', retryAt: null });
    assert.equal(b.calls.length, 0);
    const local = localBench();
    local.ledger.save = save;
    assert.equal((await local.ask()).kind, 'ok');
    assert.equal(local.calls.length, 1);
  }
});

test('purge : les entrées anciennes partent, un recul d’horloge ne rouvre pas le quota', async () => {
  const DAY = 86_400_000;
  const b = bench({ costs: [cost({ remaining: 1 })] });
  await b.ask();
  const other = { ...CLOUD, model: 'second' };
  const askOther = async (at) => {
    b.now = at;
    b.state = { ...b.state, selected: other, consents: [other], costs: [cost({ ...other, budgetId: 'compte-2', checkedAt: at })] };
    assert.equal((await b.ask()).kind, 'ok');
  };
  await askOther(T0 + 60_001); // relevé périmé, entrée encore gardée
  b.now = T0;
  b.state = { ...b.state, selected: CLOUD, consents: [CLOUD], costs: [cost({ remaining: 1 })] };
  assert.equal((await b.ask()).reason, 'quota-exhausted');
  await askOther(T0 + DAY + 1);
  assert.ok(!b.ledger.raw.includes(CLOUD.model));
  assert.ok(!b.ledger.raw.includes('compte-1'));
  assert.equal(b.calls.length, 3);
});

const GEMINI = {
  providerId: 'gemini', model: 'free-model', endpoint: 'https://api.fake.invalid/v1beta/models/free-model:generateContent',
};
const geminiBody = (over = {}) => ({
  systemInstruction: { parts: [{ text: 's' }] }, contents: [{ role: 'user', parts: [{ text: 'q' }] }], ...over,
});
const formats = {
  openai: [() => bench(), () => payload(CLOUD)],
  ollama: [() => localBench(), () => payload(LOCAL, { stream: false })],
  gemini: [() => bench({ selected: GEMINI, consents: [GEMINI], costs: [cost(GEMINI)] }), () => geminiBody()],
};

test('corps réécrit à la sérialisation (toJSON, accesseur) : 0 appel', async () => {
  for (const [name, [make, body]] of Object.entries(formats)) {
    const swaps = [
      { ...body(), toJSON: () => ({ ...body(), model: 'payant' }) },
      { ...body(), toJSON: () => ({ ...body(), models: ['payant'] }) },
      { ...body(), toJSON: () => undefined },
    ];
    for (const built of swaps) await refuses(make(), 'payload-invalid', () => built);
    const ok = make();
    assert.equal((await ok.ask(() => ({ toJSON: body }))).kind, 'ok', `${name} : seule la chaîne finale compte`);
    assert.equal(ok.calls[0].init.body, JSON.stringify(body()));
  }
  let reads = 0;
  const getter = { ...payload(CLOUD) };
  Object.defineProperty(getter, 'model', { enumerable: true, get: () => (reads++ < 1 ? 'payant' : CLOUD.model) });
  await refuses(bench(), 'payload-invalid', () => getter);
  // Un accesseur honnête aux premières lectures seulement
  let late = 0;
  const lateGetter = { ...payload(CLOUD) };
  Object.defineProperty(lateGetter, 'model', { enumerable: true, get: () => (late++ < 1 ? CLOUD.model : 'payant') });
  const b = bench();
  const out = await b.ask(() => lateGetter);
  assert.equal(out.kind, 'ok');
  assert.equal(JSON.parse(b.calls[0].init.body).model, CLOUD.model);
});

test('corps : clé inconnue, type faux ou format d’un autre fournisseur, 0 appel', async () => {
  const turn = { role: 'user', content: 'q' };
  const chat = (t) => [
    payload(t, { model: 'payant' }), payload(t, { models: ['a'] }), payload(t, { route: 'fallback' }), payload(t, { provider: {} }),
    payload(t, { stream: true }), payload(t, { tools: [] }), payload(t, { messages: [] }), payload(t, { messages: 'q' }),
    payload(t, { messages: [{ ...turn, name: 'x' }] }), payload(t, { messages: [{ ...turn, content: [{ text: 'q' }] }] }),
    payload(t, { messages: [{ ...turn, role: 'tool' }] }), { messages: [turn] }, { model: t.model }, [], 'x', null,
    { ...payload(t), ['__proto__']: 1 }, geminiBody(), JSON.parse(`{"__proto__":{},"model":"${t.model}","messages":[{"role":"user","content":"q"}]}`),
  ];
  const cases = {
    openai: chat(CLOUD),
    ollama: chat(LOCAL),
    gemini: [
      geminiBody({ model: GEMINI.model }), geminiBody({ stream: false }), geminiBody({ tools: [] }), geminiBody({ contents: [] }),
      geminiBody({ contents: [{ role: 'user', parts: [{ text: 'q', x: 1 }] }] }), geminiBody({ contents: [{ role: 'system', parts: [{ text: 'q' }] }] }),
      geminiBody({ contents: [{ role: 'user', parts: [{ text: 1 }] }] }), geminiBody({ contents: [{ role: 'user', parts: [{ text: 'q' }], x: 1 }] }),
      geminiBody({ systemInstruction: { parts: [{ text: 's' }], x: 1 } }), geminiBody({ systemInstruction: 's' }),
      payload(GEMINI), {},
    ],
  };
  for (const [name, bodies] of Object.entries(cases)) {
    const [make, body] = formats[name];
    for (const built of bodies) await refuses(make(), 'payload-invalid', () => built);
    const ok = make();
    assert.equal((await ok.ask(body)).kind, 'ok', name);
    assert.equal(ok.calls.length, 1);
  }
});

test('modèle Gemini : porté par le chemin exact, sinon 0 appel ; fournisseur sans format connu, 0 appel', async () => {
  for (const change of [
    { endpoint: 'https://api.fake.invalid/v1beta/models/payant:generateContent' },
    { endpoint: 'https://api.fake.invalid/v1beta/models/payant/models/free-model:generateContent' },
    { endpoint: `${GEMINI.endpoint}/x` },
    { providerId: 'inconnu' },
  ]) {
    const selected = { ...GEMINI, ...change };
    await refuses(bench({ selected, consents: [selected], costs: [cost(selected)] }), 'payload-invalid', () => geminiBody());
  }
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

test('ask() puis cancel() dans le même tour, corps valide ou non : 0 appel, cancelled', async () => {
  for (const build of [undefined, () => ({}), () => { throw new Error('x'); }]) {
    const b = bench();
    const pending = b.ask(build);
    b.gate.cancel();
    assert.deepEqual(await pending, { kind: 'cancelled' });
    const inside = bench();
    assert.deepEqual(await inside.ask((t) => { inside.gate.cancel(); return (build ?? payload)(t); }), { kind: 'cancelled' });
    assert.equal(b.calls.length + inside.calls.length, 0);
  }
});

test('corps de réponse jamais reçu : délai puis annulation, signal coupé', async () => {
  const stuck = async () => reply({ json: () => new Promise(() => {}) });
  const slow = bench({}, { timeoutMs: 5 });
  slow.respond = stuck;
  assert.equal((await slow.ask()).reason, 'timeout');
  const b = bench();
  b.respond = stuck;
  const pending = b.ask();
  await tick();
  b.gate.cancel();
  assert.deepEqual(await pending, { kind: 'cancelled' });
  for (const x of [slow, b]) {
    assert.equal(x.calls.length, 1);
    assert.equal(x.calls[0].init.signal.aborted, true);
  }
});

test('réponse jetée, redirigée ou en erreur : connexion coupée', async () => {
  const cases = [
    [(b) => { b.state.consents = []; return reply(); }, 'cancelled'],
    [() => reply({ redirected: true }), 'redirect'],
    [() => reply({ ok: false, status: 500 }), 'http'],
    [() => reply({ json: async () => { throw new Error('x'); } }), 'bad-response'],
  ];
  for (const [respond, expected] of cases) {
    const b = bench();
    let cutAtSend;
    b.respond = async (url, init) => { cutAtSend = init.signal.aborted; return respond(b); };
    const out = await b.ask();
    assert.equal(out.reason ?? out.kind, expected);
    assert.equal(cutAtSend, false);
    assert.equal(b.calls[0].init.signal.aborted, true, expected);
  }
});

test('état malformé : refus, et revalidate() coupe l’appel en vol sans lever', async () => {
  for (const over of [{ consents: undefined }, { costs: [null] }, { costs: undefined }, { cooldowns: undefined }]) {
    await refuses(bench(over), 'state-unavailable');
  }
  await refuses(localBench({ locals: undefined }), 'state-unavailable');
  await refuses(bench({}, { now: () => { throw new Error('horloge'); } }), 'cost-unknown');
  for (const [make, key] of [[localBench, 'locals'], [bench, 'consents']]) {
    for (const notify of [true, false]) {
      const { b, pending, release } = await inFlight(make(), 'en-têtes');
      b.state[key] = undefined;
      if (notify) {
        b.gate.revalidate();
        assert.equal(b.calls[0].init.signal.aborted, true);
      }
      release();
      assert.deepEqual(await pending, { kind: 'cancelled' });
    }
  }
});

test('clé d’un autre fournisseur dans le corps ou l’URL : 0 appel ; clés illisibles : 0 appel', async () => {
  const other = 'CANARI-autre-cle';
  const ask = (known, content, over = {}) => {
    const target = { ...CLOUD, ...over };
    const b = bench({ selected: target, consents: [target], costs: [cost(target)] }, { knownSecrets: known });
    return b.ask((t) => payload(t, { messages: [{ role: 'user', content }] })).then((out) => [b, out]);
  };
  for (const [b, out] of [
    await ask(() => ['', ` ${other} `], `clé ${other}`),
    await ask(() => [other], 'q', { endpoint: `https://api.fake.invalid/${other}` }),
    await ask(() => [other], 'q', { model: other }),
  ]) {
    assert.deepEqual(out, { kind: 'blocked', reason: 'secret-in-payload', retryAt: null });
    assert.equal(b.calls.length, 0);
    assert.equal(b.ledger.raw, null);
  }
  for (const known of [() => { throw new Error(other); }, () => null, () => [undefined]]) {
    const [b, out] = await ask(known, 'q');
    assert.deepEqual(out, { kind: 'blocked', reason: 'secrets-unavailable', retryAt: null });
    assert.equal(b.calls.length, 0);
  }
  const [ok, out] = await ask(() => ['', '  ', other], 'q'); // clés vides ignorées
  assert.equal(out.kind, 'ok');
  assert.equal(ok.calls.length, 1);
  let reads = 0;
  const local = localBench();
  local.deps.knownSecrets = () => { reads += 1; return []; };
  local.restart();
  assert.equal((await local.ask()).kind, 'ok');
  assert.equal(reads, 0, 'aucune clé lue pour le local');
});

test('annulation avant envoi : 0 appel ; pendant : signal coupé et réponse tardive ignorée', async () => {
  const early = bench();
  const body = deferred();
  const waiting = early.ask(() => body.promise);
  early.gate.cancel();
  body.resolve(payload(CLOUD));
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
      assert.ok(!(b.calls[0].url + b.calls[0].init.body + b.ledger.raw).includes(SECRET));
    }
    // Clé collée par erreur dans la question, le modèle ou l'adresse
    const leaks = [
      [CLOUD, SECRET, `ma clé ${SECRET}`],
      [CLOUD, 'cle"a\\b', 'ma clé cle"a\\b'],
      [{ ...CLOUD, model: SECRET }, SECRET, ''],
      [{ ...CLOUD, endpoint: 'https://api.fake.invalid/cl%C3%A9' }, 'clé', ''],
    ];
    for (const [target, value, content] of leaks) {
      const leak = bench({ selected: target, consents: [target], costs: [cost(target)] }, {
        readSecret: () => ({ header: 'Authorization', scheme: 'Bearer', value }),
      });
      const out = await leak.ask((t) => payload(t, { messages: [{ role: 'user', content }] }));
      assert.equal(out.reason, 'secret-in-payload');
      assert.equal(leak.calls.length, 0);
      assert.equal(leak.ledger.raw, null, 'rien au registre');
    }
  } finally {
    Object.assign(console, original);
  }
  assert.deepEqual(seen, []);
});

test('horloge invalide au moment du débit : 0 appel et registre intact', async () => {
  for (const broken of [() => NaN, () => -1, () => { throw new Error('horloge'); }]) {
    let failing = false;
    const b = bench({}, {
      now: () => (failing ? broken() : T0),
      knownSecrets: () => { failing = true; return []; },
    });
    const raw = JSON.stringify({ v: 3, debits: [], cooldowns: [['gemini', T0 + 90_000]] });
    b.ledger = store(raw);
    const out = await b.ask();
    assert.deepEqual([out.kind, out.reason], ['blocked', 'ledger-unavailable']);
    assert.equal(b.calls.length, 0);
    assert.equal(b.ledger.raw, raw);
  }
});

test('la fin de la première question ne retire pas à cancel() le contrôle de la seconde', async () => {
  const b = bench();
  b.respond = () => new Promise(() => {});
  const one = b.ask();
  await tick();
  const two = b.ask();
  assert.equal((await one).kind, 'cancelled');
  await tick();
  assert.equal(b.calls.length, 2);
  assert.equal(b.calls[1].init.signal.aborted, false);
  b.gate.cancel();
  assert.equal(b.calls[1].init.signal.aborted, true);
  assert.equal((await two).kind, 'cancelled');
});

// Deux destinations consenties, chacune avec son relevé frais, sur le même compte par défaut
const OTHER_MODEL = { ...CLOUD, model: 'autre-modele' };
const ALIAS = { ...CLOUD, endpoint: 'https://alias.fake.invalid/v1/chat/completions' };
const shared = (other, a = {}, b = {}) => bench({
  consents: [{ ...CLOUD }, { ...other }],
  costs: [cost({ remaining: 1, ...a }), cost({ ...other, remaining: 1, ...b })],
});

test('quota partagé : modèle A puis B, ou adresse alias, 1 seul appel, redémarrage compris', async () => {
  for (const other of [OTHER_MODEL, ALIAS]) {
    for (const restart of [false, true]) {
      const b = shared(other);
      assert.equal((await b.ask()).kind, 'ok');
      b.state.selected = { ...other };
      if (restart) b.restart();
      assert.equal((await b.ask()).reason, 'quota-exhausted');
      assert.equal(b.calls.length, 1);
      // Contre-épreuve : un vrai nouveau relevé du compte rouvre un seul appel, pour l'un ou l'autre
      b.now += 10;
      b.state.costs = [cost({ remaining: 1, checkedAt: b.now }), cost({ ...other, remaining: 1, checkedAt: b.now })];
      assert.equal((await b.ask()).kind, 'ok');
      b.state.selected = { ...CLOUD };
      assert.equal((await b.ask()).kind, 'blocked');
      assert.equal(b.calls.length, 2);
    }
  }
});

test('quota partagé : relevé de B antérieur à l’envoi de A, livré après, 1 seul appel', async () => {
  const b = shared(OTHER_MODEL);
  b.now += 20;
  assert.equal((await b.ask()).kind, 'ok');
  b.state = { ...b.state, selected: { ...OTHER_MODEL }, costs: [cost({ ...OTHER_MODEL, remaining: 1, checkedAt: T0 + 10 })] };
  b.restart();
  assert.equal((await b.ask()).kind, 'blocked');
  assert.equal(b.calls.length, 1);
});

test('comptes attestés distincts : 1 appel chacun', async () => {
  const b = shared(OTHER_MODEL, {}, { budgetId: 'compte-2' });
  assert.equal((await b.ask()).kind, 'ok');
  b.state.selected = { ...OTHER_MODEL };
  assert.equal((await b.ask()).kind, 'ok');
  assert.equal(b.calls.length, 2);
});

test('compte inconnu : 0 appel', async () => {
  for (const budgetId of [undefined, null, '', ' ', ' compte-1', 1, 'x'.repeat(201)]) {
    await refuses(bench({ costs: [cost({ budgetId })] }), 'budget-unknown');
  }
});

test('le relevé le plus récent du compte prime, même pris sur un autre modèle', async () => {
  await refuses(shared(OTHER_MODEL, { checkedAt: T0 - 10, remaining: 5 }, { remaining: 0 }), 'quota-exhausted');
  await refuses(shared(OTHER_MODEL, { remaining: 5 }, { remaining: 0 }), 'evidence-conflict');
  for (const checkedAt of [T0 + 1, NaN]) await refuses(shared(OTHER_MODEL, {}, { checkedAt }), 'cost-unknown');
  await refuses(shared(OTHER_MODEL, { resetAt: T0 + 10 }, { resetAt: T0 + 20 }), 'evidence-conflict');
  // Le coût reste propre au modèle : un voisin payant n'interdit pas un modèle gratuit
  assert.equal((await shared(OTHER_MODEL, {}, { cost: 'paid' }).ask()).kind, 'ok');
});

test('changer le compte annoncé d’une destination ne rend pas un quota déjà débité', async () => {
  const b = bench({ costs: [cost({ remaining: 1 })] });
  b.now += 20;
  assert.equal((await b.ask()).kind, 'ok');
  for (const checkedAt of [T0, T0 + 10]) {
    b.state.costs = [cost({ budgetId: 'compte-2', remaining: 1, checkedAt })];
    b.restart();
    assert.equal((await b.ask()).kind, 'blocked');
  }
  assert.equal(b.calls.length, 1);
  await refuses(bench({ costs: [cost(), cost({ budgetId: 'compte-2', checkedAt: T0 - 1 })] }), 'evidence-conflict');
});

test('une clé utilisée comme identifiant de compte n’entre pas au registre', async () => {
  const b = bench({ costs: [cost({ budgetId: SECRET })] });
  assert.equal((await b.ask()).reason, 'secret-in-payload');
  assert.equal(b.calls.length, 0);
  assert.equal(b.ledger.raw, null);
});
