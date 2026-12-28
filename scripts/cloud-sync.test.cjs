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

const store = new Map();
globalThis.localStorage = {
  get length() { return store.size; },
  key: (i) => [...store.keys()][i] ?? null,
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => void store.set(k, String(v)),
  removeItem: (k) => void store.delete(k),
};

const src = path.resolve(__dirname, '../src');
const cloud = load(path.join(src, 'services/cloudSync.ts'));
const { restoreData } = load(path.join(src, 'utils/backup.ts'));

// Imite les fonctions de docs/SUPABASE_SCHEMA.sql ; le vrai SQL est testé par cloud-schema.test.sql.
const rows = new Map();
let sent = [];
let status = 200;
globalThis.fetch = async (url, init) => {
  sent.push({ url, body: init.body });
  if (status !== 200) return new Response('{}', { status });
  const args = JSON.parse(init.body);
  if (url.endsWith('/rpc/dodex_load_save')) return Response.json(rows.get(args.p_key) ?? null);
  const current = rows.get(args.p_key) ?? rows.get(args.p_legacy_key);
  if (current && current.revision !== args.p_expected) {
    return Response.json({ ok: false, updated_at: current.updated_at, revision: current.revision });
  }
  const revision = crypto.randomUUID();
  rows.set(args.p_key, { data: args.p_data, updated_at: '2026-12-28T10:00:00Z', revision });
  rows.delete(args.p_legacy_key);
  return Response.json({ ok: true, revision });
};

const CODE = 'Moon-code-secret-1';
const config = (extra) => ({ supabaseUrl: 'https://test.supabase.co/', supabaseAnonKey: 'anon', syncPassphrase: CODE, ...extra });
const profiles = [{ id: 'p1', name: 'Perso-Reconnaissable', completedQuestIds: [1] }];
const settings = { aiApiKey: 'cle-tres-secrete' };
const push = (cfg = cloud.loadCloudConfig(), replace) => cloud.pushCloudBackup(cfg, profiles, settings, replace);

test.beforeEach(() => {
  store.clear();
  rows.clear();
  sent = [];
  status = 200;
  cloud.saveCloudConfig(config());
});

test('cloud : rien de lisible ne part, et la sauvegarde revient intacte', async () => {
  store.set('dodex_note', 'valeur');
  assert.deepEqual(await push(), { ok: true });
  const wire = JSON.stringify(sent);
  for (const secret of [CODE, 'Perso-Reconnaissable', 'cle-tres-secrete', 'dodex_note']) assert.ok(!wire.includes(secret), secret);
  const res = await cloud.pullCloudBackup(cloud.loadCloudConfig());
  assert.deepEqual([res.ok, res.profiles, res.settings.aiApiKey, res.extras.dodex_note], [true, profiles, '', 'valeur']);
});

test('cloud : un PC en retard n’écrase rien sans accord', async () => {
  const other = config();
  assert.equal((await push()).ok, true);
  const before = JSON.stringify([...rows]);
  const refused = await push(other);
  assert.equal(refused.ok, false);
  assert.equal(JSON.stringify([...rows]), before);
  assert.equal((await push(other, refused.conflict.revision)).ok, true);
  assert.equal((await push()).ok, true, 'le PC à jour enchaîne sans question');
});

test('cloud : lire ne marque pas ce PC comme à jour', async () => {
  await push();
  cloud.saveCloudConfig(config());
  const res = await cloud.pullCloudBackup(cloud.loadCloudConfig());
  assert.equal(cloud.loadCloudConfig().revision, undefined);
  cloud.markSynced(res.revision);
  assert.equal((await push()).ok, true);
  cloud.forgetCloudRevision();
  assert.ok((await push()).conflict);
});

test('cloud : une ancienne sauvegarde en clair est lue puis remplacée', async () => {
  const key = crypto.createHash('sha256').update(`dodex-v2:${CODE}`).digest('hex');
  rows.set(key, { data: { version: 2, profiles, settings: {} }, updated_at: '2026-12-01T00:00:00Z', revision: 'r1' });
  const res = await cloud.pullCloudBackup(config());
  assert.deepEqual([res.ok, res.profiles, res.revision], [true, profiles, 'r1']);
  assert.ok((await push()).conflict, 'pas de remplacement sans accord');
  assert.equal((await push(config(), 'r1')).ok, true);
  assert.equal(rows.has(key), false);
});

test('cloud : code trop court, adresse non sûre et ancien schéma sont refusés', async () => {
  assert.match((await push(config({ syncPassphrase: 'court' }))).error, /12 caractères/);
  assert.match((await push(config({ supabaseUrl: 'http://test.supabase.co' }))).error, /https/);
  assert.equal(sent.length, 0);
  status = 404;
  assert.match((await push()).error, /SUPABASE_SCHEMA/);
});

test('cloud : une sauvegarde modifiée en ligne est rejetée', async () => {
  await push();
  const row = [...rows.values()][0];
  row.data.cipher = (row.data.cipher[0] === 'A' ? 'B' : 'A') + row.data.cipher.slice(1);
  assert.match((await cloud.pullCloudBackup(config())).error, /abîmée/);
});

test('restauration exacte : retire les ajouts, garde la clé IA et les identifiants Cloud', () => {
  store.set('krosmoguide_settings_v1', JSON.stringify({ aiApiKey: 'ma-cle' }));
  store.set('dodex_ajout', '1');
  store.set('autre_app', '1');
  const data = { dodex_avant: '1', krosmoguide_settings_v1: '{"theme":"x"}' };
  restoreData(data);
  assert.equal(store.get('dodex_ajout'), '1', 'une restauration simple n’efface rien');
  restoreData(data, true);
  assert.deepEqual([store.has('dodex_ajout'), store.get('dodex_avant'), store.has('autre_app')], [false, '1', true]);
  assert.equal(JSON.parse(store.get('krosmoguide_settings_v1')).aiApiKey, 'ma-cle');
  assert.ok(cloud.loadCloudConfig().supabaseUrl);
});
