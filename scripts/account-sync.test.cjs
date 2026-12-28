const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const mod = { exports: {} };
  cache.set(file, mod);
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  new Function('require', 'module', 'exports', js)((name) => load(path.resolve(path.dirname(file), name + '.ts')), mod, mod.exports);
  return mod.exports;
}

// Chaque PC a son propre stockage ; le compte est commun.
let store = new Map();
globalThis.localStorage = {
  get length() { return store.size; },
  key: (i) => [...store.keys()][i] ?? null,
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => void store.set(k, String(v)),
  removeItem: (k) => void store.delete(k),
};
let remote = null;
let calls = { load: 0, store: 0 };
let beforeStore = null;
const write = (data) => (remote = { revision: crypto.randomUUID(), updated_at: '2026-12-28T10:00:00Z', data });
globalThis.window = { krosmoAPI: { account: {
  load: async (known) => {
    calls.load += 1;
    return { ok: true, data: remote && { ...remote, data: remote.revision === known ? null : structuredClone(remote.data) } };
  },
  store: async ({ data, expected }) => {
    calls.store += 1;
    beforeStore?.();
    beforeStore = null;
    if (remote && remote.revision !== expected) return { ok: true, data: { ok: false } };
    return { ok: true, data: { ok: true, ...write(structuredClone(data)) } };
  },
} } };

const { syncAccount, keepThisPc, prepareAccountRestore, forgetAccountSync } = load(path.resolve(__dirname, '../src/services/accountSync.ts'));
const PROFILES = 'krosmoguide_profiles_v1';
const profile = (name, quests = []) => JSON.stringify([{ id: 'p', name, completedQuestIds: quests }]);
const pc = (name, quests) => new Map([[PROFILES, profile(name, quests)]]);
const nameOf = (data) => JSON.parse(data[PROFILES])[0].name;

test.beforeEach(() => {
  store = pc('Alpha');
  remote = null;
  calls = { load: 0, store: 0 };
  beforeStore = null;
});

test('synchro : premier envoi, puis plus rien tant que rien ne change', async () => {
  store.set('krosmoguide_settings_v1', JSON.stringify({ aiApiKey: 'secret' }));
  assert.equal((await syncAccount('u')).kind, 'synced');
  assert.ok(!JSON.stringify(remote).includes('secret'), 'la clé IA ne part pas');
  assert.equal((await syncAccount('u')).kind, 'synced');
  await syncAccount('u', { checkRemote: false });
  assert.deepEqual(calls, { load: 2, store: 1 });
});

test('synchro : un PC neuf récupère la progression et garde ses réglages d’écran', async () => {
  await syncAccount('u');
  store = pc('Aventurier');
  store.set('dodex-lite', '1');
  store.set('dodex_reste', 'x');
  const res = await syncAccount('u', { fresh: true });
  assert.equal(res.kind, 'newer');
  (await prepareAccountRestore('u', res.save))();
  assert.equal(nameOf(Object.fromEntries(store)), 'Alpha');
  assert.deepEqual([store.get('dodex-lite'), store.has('dodex_reste')], ['1', false]);
  assert.equal((await syncAccount('u')).kind, 'synced');
  assert.equal(calls.store, 1, 'rien à renvoyer après la récupération');
});

test('synchro : un PC neuf sans sauvegarde n’envoie pas son personnage provisoire', async () => {
  assert.deepEqual(await syncAccount('u', { fresh: true }), { kind: 'synced', at: 0 });
  assert.equal(remote, null);
});

test('synchro : l’autre PC a avancé, celui-ci n’a rien changé', async () => {
  await syncAccount('u');
  write({ version: 1, data: { [PROFILES]: profile('Alpha', [1, 2]) } });
  assert.equal((await syncAccount('u')).kind, 'newer');
});

test('synchro : deux progressions différentes ne s’écrasent jamais seules', async () => {
  await syncAccount('u');
  write({ version: 1, data: { [PROFILES]: profile('Autre-PC') } });
  store.set(PROFILES, profile('Ce-PC'));
  const res = await syncAccount('u');
  assert.equal(res.kind, 'conflict');
  assert.equal(nameOf(remote.data.data), 'Autre-PC');
  assert.equal((await keepThisPc('u', res.save)).kind, 'synced');
  assert.equal(nameOf(remote.data.data), 'Ce-PC');
});

test('synchro : première connexion avec des données des deux côtés, le joueur choisit', async () => {
  write({ version: 1, data: { [PROFILES]: profile('Compte') } });
  assert.equal((await syncAccount('u')).kind, 'conflict');
});

test('synchro : un envoi concurrent est redemandé au joueur', async () => {
  await syncAccount('u');
  store.set(PROFILES, profile('Ce-PC'));
  beforeStore = () => write({ version: 1, data: { [PROFILES]: profile('Plus-Rapide') } });
  assert.equal((await syncAccount('u')).kind, 'conflict');
  assert.equal(nameOf(remote.data.data), 'Plus-Rapide');
});

test('synchro : après une restauration manuelle, le compte n’est pas écrasé sans accord', async () => {
  await syncAccount('u');
  store.set(PROFILES, profile('Vieille-Sauvegarde'));
  forgetAccountSync();
  assert.equal((await syncAccount('u')).kind, 'conflict');
});

test('synchro : mêmes données des deux côtés, aucune question', async () => {
  write({ version: 1, data: { [PROFILES]: profile('Alpha') } });
  assert.equal((await syncAccount('u')).kind, 'synced');
  assert.equal(calls.store, 0);
});

test('synchro : une sauvegarde de compte illisible ne remplace rien', async () => {
  for (const data of [null, { version: 1, data: {} }, { version: 1, data: { [PROFILES]: '[]' } }]) {
    write(data);
    assert.equal((await syncAccount('u')).kind, 'error');
  }
  assert.equal(calls.store, 0);
});

test('synchro : changer de page ne renvoie rien et ne crée pas de conflit', async () => {
  const desk = (favorites, page) => JSON.stringify({ favorites, history: [{ id: page, time: Date.now() }] });
  store.set('dodex.desk.1.p', desk([], 'page-hub'));
  await syncAccount('u');
  store.set('dodex.desk.1.p', desk([], 'page-settings'));
  store.set('dodex.desk.1.p.tabs', '["settings"]');
  store.set('dodex.desk.1.p.current', '"settings"');
  for (const key of ['dodex_guide_focus_p', 'dodex_guide_focus_v1', 'dodex_guide_provider_v1', 'dodex_guide_view_mode']) store.set(key, 'x');
  assert.equal((await syncAccount('u')).kind, 'synced');
  assert.equal(calls.store, 1);
  write({ version: 1, data: { [PROFILES]: profile('Alpha', [1, 2]) } });
  assert.equal((await syncAccount('u')).kind, 'newer');
});

test('synchro : les favoris suivent le compte, la navigation reste sur ce PC', async () => {
  const favorites = [{ id: 'page-hunt', title: 'Chasse' }];
  store.set('dodex.desk.1.p', JSON.stringify({ favorites, history: [{ id: 'page-pc1' }] }));
  await syncAccount('u');
  assert.ok(!JSON.stringify(remote).includes('page-pc1'));
  store = pc('Aventurier');
  store.set('dodex.desk.1.p', JSON.stringify({ favorites: [], history: [{ id: 'page-pc2' }] }));
  store.set('dodex.desk.1.p.current', '"settings"');
  const res = await syncAccount('u', { fresh: true });
  assert.equal(res.kind, 'newer');
  (await prepareAccountRestore('u', res.save))();
  assert.deepEqual(JSON.parse(store.get('dodex.desk.1.p')), { favorites, history: [{ id: 'page-pc2' }] });
  assert.equal(store.get('dodex.desk.1.p.current'), '"settings"');
  assert.equal((await syncAccount('u')).kind, 'synced');
  assert.equal(calls.store, 1);
});
