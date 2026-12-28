const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const bytes = fs.readFileSync(path.join(__dirname, '../src/services/dplnGuide.ts'), 'utf8');
const code = ts.transpileModule(bytes, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const guide = (title = 'Guide synthétique') => ({
  url: 'https://example.invalid/guide', slug: 'fixture', title, prepLines: [],
  steps: [{ index: 0, title: 'Objectif', detail: 'Texte synthétique', coords: [], dialogs: [], combatNotes: [], images: [], isCombat: false, kind: 'talk' }],
  totalImages: 0,
});
const OK = guide();
const httpOK = (data = OK) => ({ ok: true, json: async () => ({ ok: true, data }) });
const unexpected = () => { throw new Error('appel hors fixture'); };
function load({ ipc, fetch = unexpected, window = ipc ? { krosmoAPI: { fetchDplnGuide: ipc } } : {} } = {}) {
  const mod = { exports: {} };
  // Exécute le service exact avec ses seuls transports injectés ; aucun appel externe.
  new Function('require', 'exports', 'module', 'window', 'fetch', code)(unexpected, mod.exports, mod, window, fetch);
  return mod.exports;
}
async function recover(first, transport) {
  let calls = 0;
  const invoke = () => (++calls === 1 ? first() : transport === 'http' ? Promise.resolve(httpOK()) : Promise.resolve(OK));
  const service = load(transport === 'http' ? { fetch: invoke } : { ipc: invoke });
  assert.equal(await service.fetchDplnGuide('Fixture'), null);
  const cachedFailure = service.getCachedDplnGuide('Fixture');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 1, 'pas de relance automatique');
  assert.equal(await service.fetchDplnGuide('Fixture'), OK, 'nouvelle demande explicite doit retrouver le guide');
  assert.equal(cachedFailure, undefined, 'un échec ambigu ne peut pas devenir un cache définitif');
  assert.equal(calls, 2);
  assert.equal(await service.fetchDplnGuide('Fixture'), OK);
  assert.equal(calls, 2, 'le succès est mis en cache');
}

for (const status of [503, 429, 404, 401, 502]) {
  test('HTTP ' + status + ' temporaire ne bloque pas la demande suivante', async () => {
    await recover(async () => ({ ok: false, status }), 'http');
  });
}
test('HTTP JSON rejetée ne bloque pas la demande suivante', async () => {
  await recover(async () => ({ ok: true, json: async () => { throw Error('JSON illisible'); } }), 'http');
});
test('HTTP fetch rejetée ne bloque pas la demande suivante', async () => {
  await recover(() => Promise.reject(Error('transport temporaire')), 'http');
});
test('HTTP fetch throw synchrone ne laisse pas de requête inflight', async () => {
  await recover(() => { throw Error('transport temporaire'); }, 'http');
});
test('IPC rejetée ne bloque pas la demande suivante', async () => {
  await recover(() => Promise.reject(Error('IPC temporaire')), 'ipc');
});
test('IPC throw synchrone ne laisse pas de requête inflight', async () => {
  await recover(() => { throw Error('IPC temporaire'); }, 'ipc');
});
test('IPC null ambigu ne bloque pas la demande suivante', async () => {
  await recover(async () => null, 'ipc');
});
test('HTTP absence non attestée ne bloque pas la demande suivante', async () => {
  await recover(async () => ({ ok: true, json: async () => ({ ok: false, data: null }) }), 'http');
});
test('HTTP enveloppe contradictoire ne constitue pas un succès', async () => {
  await recover(async () => ({ ok: true, json: async () => ({ ok: false, data: OK }) }), 'http');
});
test('HTTP réponse sans data ne constitue pas un succès', async () => {
  await recover(async () => ({ ok: true, json: async () => ({ ok: true }) }), 'http');
});
test('HTTP payload non guide ne constitue pas un succès', async () => {
  await recover(async () => ({ ok: true, json: async () => ({ ok: true, data: { unexpected: true } }) }), 'http');
});
test('IPC payload non guide ne constitue pas un succès', async () => {
  await recover(async () => 'erreur transitoire', 'ipc');
});
test('guide sans aucune étape ne constitue pas un succès attesté', async () => {
  await recover(async () => ({ ...OK, steps: [] }), 'ipc');
});
test('HTTP null racine se laisse retenter', async () => {
  await recover(async () => ({ ok: true, json: async () => null }), 'http');
});

test('cache positif normalisé, espace et casse', async () => {
  let calls = 0;
  const s = load({ fetch: async () => { calls++; return httpOK(); } });
  assert.equal(await s.fetchDplnGuide('  Fixture É  ', ' Slug '), OK);
  assert.equal(s.getCachedDplnGuide('fixture é', 'slug'), OK);
  assert.equal(await s.fetchDplnGuide('fixture é', 'slug'), OK);
  assert.equal(calls, 1);
});
test('clés tuple distinctes malgré séparateur dans la saisie', async () => {
  let calls = 0;
  const a = guide('Premier'), b = guide('Second');
  const s = load({ ipc: async () => (++calls === 1 ? a : b) });
  assert.equal(await s.fetchDplnGuide('A|B', 'C'), a);
  assert.equal(await s.fetchDplnGuide('A', 'B|C'), b);
  assert.equal(s.getCachedDplnGuide('A|B', 'C'), a);
  assert.equal(s.getCachedDplnGuide('A', 'B|C'), b);
  assert.equal(calls, 2);
});
test('nom vide et slug vide ne donnent lieu à aucun appel', async () => {
  const s = load();
  assert.equal(await s.fetchDplnGuide('   ', '  '), null);
  assert.equal(s.getCachedDplnGuide('', ''), undefined);
});
test('URL encode le nom et le slug sans ajouter de paramètres', async () => {
  let seen;
  const s = load({ fetch: async url => { seen = new URL(url, 'http://fixture.invalid'); return httpOK(); } });
  assert.equal(await s.fetchDplnGuide('  A&é B=2 ', ' X?y=3 '), OK);
  assert.equal(seen.pathname, '/api/dpln-guide');
  assert.deepEqual([...seen.searchParams], [['name', 'A&é B=2'], ['slug', 'X?y=3']]);
});
test('slug seul, nom absent, reste demandé', async () => {
  let seen;
  const s = load({ ipc: async payload => { seen = payload; return OK; } });
  assert.equal(await s.fetchDplnGuide(' ', ' fixture '), OK);
  assert.deepEqual(seen, { questName: '', dplnSlug: 'fixture' });
});
test('IPC natif prioritaire sans proxy ni double requête', async () => {
  let calls = 0;
  const s = load({ ipc: async () => { calls++; return OK; } });
  assert.equal(await s.fetchDplnGuide('Fixture'), OK);
  assert.equal(calls, 1);
});
test('demandes simultanées normalisées coalescées sur succès', async () => {
  let calls = 0, resolve;
  const s = load({ ipc: () => { calls++; return new Promise(ok => { resolve = ok; }); } });
  const a = s.fetchDplnGuide('Fixture', 'slug'), b = s.fetchDplnGuide(' fixture ', ' SLUG ');
  await Promise.resolve();
  resolve(OK);
  assert.deepEqual(await Promise.all([a, b]), [OK, OK]);
  assert.equal(calls, 1);
});
test('demandes simultanées coalescées sur échec, nouvel appel peut reprendre', async () => {
  let calls = 0, reject;
  const s = load({ ipc: () => (++calls === 1 ? new Promise((ok, no) => { reject = no; }) : Promise.resolve(OK)) });
  const a = s.fetchDplnGuide('Fixture'), b = s.fetchDplnGuide('fixture');
  await Promise.resolve();
  reject(Error('temporaire'));
  assert.deepEqual(await Promise.all([a, b]), [null, null]);
  assert.equal(calls, 1);
  assert.equal(await s.fetchDplnGuide('Fixture'), OK);
  assert.equal(calls, 2);
});
test('deux guides distincts ne partagent pas inflight', async () => {
  const pending = new Map(), a = guide('A'), b = guide('B');
  const s = load({ ipc: payload => new Promise(ok => pending.set(payload.questName, ok)) });
  const pa = s.fetchDplnGuide('A'), pb = s.fetchDplnGuide('B');
  await Promise.resolve();
  pending.get('B')(b); pending.get('A')(a);
  assert.deepEqual(await Promise.all([pa, pb]), [a, b]);
  assert.equal(s.getCachedDplnGuide('A'), a);
  assert.equal(s.getCachedDplnGuide('B'), b);
});
test('échecs répétés restent bornés à une requête par demande', async () => {
  let calls = 0;
  const s = load({ ipc: async () => { calls++; return null; } });
  for (let i = 0; i < 3; i++) assert.equal(await s.fetchDplnGuide('Fixture'), null);
  assert.equal(calls, 3);
  assert.equal(s.getCachedDplnGuide('Fixture'), undefined);
});
test('throw synchrone de getter IPC libère la demande suivante', async () => {
  let calls = 0, getter = 0;
  const window = { get krosmoAPI() { if (++getter === 1) throw Error('temporaire'); return { fetchDplnGuide: async () => { calls++; return OK; } }; } };
  const s = load({ window });
  assert.equal(await s.fetchDplnGuide('Fixture'), null);
  assert.equal(await s.fetchDplnGuide('Fixture'), OK);
  assert.equal(calls, 1);
});
