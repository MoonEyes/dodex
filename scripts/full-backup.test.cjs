const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  module._compile(outputText, filename);
};

const { createBackup, parseBackup, mergeById, restoreBackup, createStoredBackup, STATE_KEYS } = require('../src/services/backup.ts');
const { pushCloudBackup, pullCloudBackup } = require('../src/services/cloudSync.ts');

const FAKE = 'FAUSSE-CLE-DE-TEST';
const BUILDS = 'dodex_community_builds_v1';
const cfg = { supabaseUrl: 'https://exemple.invalid', supabaseAnonKey: 'fausse-anon', syncPassphrase: 'fausse-phrase' };
const keys = { gemini: FAKE, openai: `${FAKE}-OPENAI` };
const settings = { aiApiKeys: keys, themePreset: 'aurora' };
const profile = {
  id: 'p1', name: 'Test', classId: 3, gender: 'female', server: 'Test', level: 42, dofusWindowTitle: '',
  completedQuestIds: [1, 2], completedStepIds: ['a'], completedAchievements: ['s'], ownedEggs: [], pinnedQuestIds: [2],
  activeRoadmapId: 'dofus-ocre', notes: 'note', createdAt: 5,
};
const guide = { id: 'g1', name: 'Guide', author: 'Moi', description: '', steps: [{ id: 's1', title: 'Etape' }], createdAt: 1 };
const build = (id, isMine) => ({ id, name: id, classId: 8, isMine, items: {}, dofus: [] });
const restore = (backup, { guides = [] } = {}) => restoreBackup(backup, { settings, customGuides: guides });
const data = {
  dodex_ocre_counts_p1: '{"12":2}',
  dodex_wanted_captured_p1: '["w"]',
  dodex_shopping_list_p1: '[{"key":"id:1","itemId":1,"name":"Bois","qty":3,"sources":["Recette"],"checked":false}]',
  dodex_player_look_p1: '{"classId":3,"gender":"female","faceIndex":0,"colors":{"skin":"#ffffff"},"cosmetics":{}}',
  dodex_dreams_run_p1: '{"floor":10}',
  dodex_almanax_bought_p1: '["2026-12-24"]',
  dodex_char_todos_p1: '[{"id":1,"text":"A faire","done":false}]',
  dodex_beginner_milestones_p1: '["m1"]',
  'dodex.models.p1': '{"1":2}',
  'dodex.atlas.v1.p1.pins': '[{"x":1,"y":2,"name":"Zaap","type":"Repères"}]',
  dodex_companion_p1: '{"minutes":30,"mood":"xp","answers":[{"id":2085,"at":1,"answer":"go","level":60,"minutes":30,"mood":"xp","near":true,"unsure":false}]}',
  dodex_hdv_prices_v1: '{"1":100}',
};

function storage(t, initial = {}, failOn) {
  const store = new Map(Object.entries(initial));
  const previous = { fetch: global.fetch, localStorage: global.localStorage };
  global.localStorage = {
    get length() { return store.size; },
    key: i => [...store.keys()][i] ?? null,
    getItem: k => store.get(k) ?? null,
    removeItem: k => store.delete(k),
    setItem: (k, v) => {
      if (failOn?.(k, v)) throw new Error('quota');
      store.set(k, String(v));
    },
  };
  t.after(() => Object.assign(global, previous));
  return store;
}

test('a backup survives a round trip to an empty computer', t => {
  storage(t, { ...data, [BUILDS]: JSON.stringify([build('mien', true), build('autre', false)]) });
  const file = JSON.parse(JSON.stringify(createBackup([profile], settings, [guide])));
  const target = storage(t);
  const backup = parseBackup(file);
  restore(backup);
  assert.deepEqual(backup.profiles, [profile]);
  assert.deepEqual(backup.customGuides, [guide]);
  assert.deepEqual(backup.settings, { themePreset: 'aurora' });
  for (const [k, v] of Object.entries(data)) assert.equal(target.get(k), v, k);
  assert.deepEqual(JSON.parse(target.get(STATE_KEYS.profiles)), [profile]);
  assert.equal(target.get(STATE_KEYS.activeProfile), 'p1');
  assert.deepEqual(JSON.parse(target.get(BUILDS)).map(b => b.id), ['mien']);
});
test('a backup never holds the API key, the cloud configuration or another profile', t => {
  storage(t, { ...data, dodex_cloud_config_v1: FAKE, dodex_char_todos_p2: `[{"text":"${FAKE}"}]`, krosmoguide_settings_v1: FAKE });
  assert.equal(JSON.stringify(createBackup([profile], settings, [])).includes(FAKE), false);
});
test('corrupted local data is left out of the backup', t => {
  storage(t, { dodex_char_todos_p1: '{oops', dodex_ocre_counts_p1: '[]', [BUILDS]: '{oops' });
  const backup = createBackup([profile], settings, []);
  assert.deepEqual(backup.extras, {});
  assert.deepEqual(backup.builds, []);
});
test('old backups are still readable', () => {
  const v1 = parseBackup({ version: 1, profiles: [profile], settings });
  assert.deepEqual([v1.profiles, v1.customGuides, v1.builds, v1.extras], [[profile], [], [], {}]);
  const v2 = parseBackup({ version: 2, profiles: [profile], extras: { dodex_ocre_counts_p1: '{"12":2}' } });
  assert.deepEqual(v2.extras, { dodex_ocre_counts_p1: '{"12":2}' });
});
test('restoring ignores unexpected keys and wrong shapes', () => {
  const backup = parseBackup({
    profiles: [profile],
    extras: {
      dodex_cloud_config_v1: '{"supabaseUrl":"https://pirate.invalid"}', dodex_char_todos_p2: '[]',
      dodex_char_todos_p1: '{}', dodex_wanted_captured_p1: '[1]', dodex_shopping_list_p1: '[null]',
      dodex_player_look_p1: 'null', dodex_ocre_counts_p1: { 12: 2 }, 'dodex.models.p1': '{oops',
      dodex_beginner_milestones_p1: '["ok"]',
    },
    customGuides: [guide, guide, null, { id: 'x', name: 'sans etapes' }, { ...guide, id: 'y', steps: [null] }, { ...guide, id: 'z', steps: [{ id: 's' }] }, { ...guide, id: 'w', steps: [{ title: 't' }] }],
    builds: [build('b', false), { id: 'c' }, { ...build('d'), classId: undefined }, { ...build('e'), name: undefined }, null],
  });
  assert.deepEqual(backup.extras, { dodex_beginner_milestones_p1: '["ok"]' });
  assert.deepEqual(backup.customGuides, [guide]);
  assert.deepEqual(backup.builds, [build('b', true)]);
});
test('a damaged profile gets safe defaults and an unreadable one is dropped', () => {
  const { profiles } = parseBackup({
    profiles: [{ id: 'p9', name: 'Abime', completedQuestIds: 'x', completedStepIds: [1, 'a'], pinnedQuestIds: null, level: 999 }, null, { name: 'sans id' }, { id: 'p9', name: 'Doublon' }],
  });
  assert.equal(profiles.length, 1);
  const broken = parseBackup({ profiles: [{ id: 'p9', name: 'Abime', completedQuestIds: 'x', completedStepIds: [1, 'a'], level: 999 }] }).profiles[0];
  assert.deepEqual([broken.completedQuestIds, broken.completedStepIds, broken.pinnedQuestIds, broken.ownedEggs, broken.level], [[], ['a'], [], [], 200]);
  for (const bad of [null, [], 'x', {}, { profiles: [] }, { profiles: {} }, { profiles: [null, { id: '', name: 'x' }] }]) {
    assert.equal(parseBackup(bad), null);
  }
});
test('merging keeps local items and prefers the backup for the same id', () => {
  assert.deepEqual(mergeById([{ id: 'a', v: 2 }], [{ id: 'a', v: 1 }, { id: 'b', v: 1 }]), [{ id: 'a', v: 2 }, { id: 'b', v: 1 }]);
});
test('local builds are kept when a backup is restored', t => {
  const store = storage(t, { [BUILDS]: JSON.stringify([build('local', true)]) });
  restore(parseBackup({ profiles: [profile], builds: [build('b', true)] }));
  assert.deepEqual(JSON.parse(store.get(BUILDS)).map(b => b.id), ['b', 'local']);
});
test('a failed write puts every previous value back, whichever key fails', async t => {
  const names = [...Object.keys(data), BUILDS, ...Object.values(STATE_KEYS)];
  const before = Object.fromEntries(names.filter(k => k !== 'dodex_almanax_bought_p1').map(k => [k, `ancien ${k}`]));
  const { dodex_dreams_run_p1, ...extras } = data;
  const backup = parseBackup({ version: 3, profiles: [profile], extras, customGuides: [guide], builds: [build('b', true)] });
  for (const name of names.filter(k => k !== 'dodex_dreams_run_p1')) {
    await t.test(name, t => {
      const store = storage(t, before, (k, v) => k === name && v !== before[k]);
      assert.throws(() => restore(backup), /quota/);
      assert.deepEqual(Object.fromEntries(store), before);
    });
  }
});
test('restoring keeps the local API keys and local guides', t => {
  const store = storage(t);
  const local = { ...guide, id: 'local' };
  const restored = restore(parseBackup({ version: 3, profiles: [profile], settings: { aiApiKey: 'intruse', aiApiKeys: { gemini: 'intruse', openai: '' }, themePreset: 'onyx' }, extras: {}, customGuides: [guide] }), { guides: [local] });
  assert.deepEqual(restored, { profiles: [profile], settings: { aiApiKeys: keys, themePreset: 'onyx' }, customGuides: [guide, local] });
  assert.deepEqual(JSON.parse(store.get(STATE_KEYS.settings)), restored.settings);
  assert.deepEqual(JSON.parse(store.get(STATE_KEYS.customGuides)), restored.customGuides);
});
test('a complete backup clears stale data of the restored characters only', t => {
  storage(t);
  const local = { ...data, dodex_char_todos_p2: '[]' };
  const extras = { dodex_ocre_counts_p1: '{"7":1}' };
  const { covers } = createBackup([profile], settings, []);
  const complete = storage(t, local);
  restore(parseBackup({ version: 3, profiles: [profile], extras, covers }));
  assert.deepEqual([...complete.keys()].filter(k => !Object.values(STATE_KEYS).includes(k)).sort(),
    ['dodex_char_todos_p2', 'dodex_hdv_prices_v1', 'dodex_ocre_counts_p1']);
  assert.equal(complete.get('dodex_ocre_counts_p1'), '{"7":1}');

  // Les versions 1 et 2 ne contenaient pas tout : une absence n'y veut rien dire.
  for (const old of [{ version: 1 }, { version: 2, extras }, { version: 3 }]) {
    const store = storage(t, local);
    restore(parseBackup({ profiles: [profile], ...old }));
    assert.equal(store.get('dodex_char_todos_p1'), local.dodex_char_todos_p1);
  }
});
test('a damaged entry in a complete backup never erases valid local data', t => {
  for (const bad of ['{"pas":"une liste"}', 'pas du json', 42, null]) {
    const store = storage(t, data);
    const file = createBackup([profile], settings, []);
    const backup = parseBackup({ ...file, extras: { ...file.extras, dodex_char_todos_p1: bad } });
    assert.equal(backup.complete, false);
    restore(backup);
    for (const [name, value] of Object.entries(data)) assert.equal(store.get(name), value, name);
  }
});
test('malformed or missing progress never replaces the valid progress of this computer', t => {
  const { completedStepIds, ...missing } = profile;
  for (const bad of ['x', null, {}, [1, 'x'], undefined]) {
    const store = storage(t, { ...data, [STATE_KEYS.profiles]: JSON.stringify([profile]) });
    const backup = parseBackup({ version: 3, profiles: [{ ...missing, level: 50, completedQuestIds: bad }], extras: {} });
    assert.equal(backup.complete, false);
    const { profiles } = restore(backup);
    assert.deepEqual(profiles, [{ ...profile, level: 50 }]);
    assert.deepEqual(JSON.parse(store.get(STATE_KEYS.profiles)), profiles);
    for (const [name, value] of Object.entries(data)) assert.equal(store.get(name), value, name);
  }
});
test('a character left out because it is unreadable stays on this computer', t => {
  const other = { ...profile, id: 'p2', name: 'Autre' };
  const local = { ...data, [STATE_KEYS.profiles]: JSON.stringify([profile, other]) };
  for (const bad of [null, { id: 'p2' }, { ...other, name: 5 }]) {
    storage(t, local);
    const backup = parseBackup({ version: 3, profiles: [profile, bad], extras: {} });
    assert.equal(backup.complete, false);
    assert.deepEqual(restore(backup).profiles, [profile, other]);
  }
  // Fichier sain sans ce personnage : le joueur a confirmé le remplacement affiché
  storage(t, local);
  assert.deepEqual(restore(parseBackup({ version: 3, profiles: [profile], extras: {} })).profiles, [profile]);
});
test('unreadable local data does not pass for absent data once exported', t => {
  storage(t, { ...data, dodex_char_todos_p1: '{"pas":"une liste"}' });
  const file = JSON.parse(JSON.stringify(createBackup([profile], settings, [])));
  const store = storage(t, data);
  const backup = parseBackup(file);
  assert.equal(backup.complete, false);
  restore(backup);
  assert.equal(store.get('dodex_char_todos_p1'), data.dodex_char_todos_p1);
});
test('restoring never changes where Oracle sends questions', t => {
  const store = storage(t);
  const local = { ...settings, aiProvider: 'local', aiModel: 'mien', ollamaUrl: 'http://127.0.0.1:11434' };
  const file = createBackup([profile], { ...settings, themePreset: 'autre', aiProvider: 'openai', aiModel: 'x', ollamaUrl: 'https://exemple.invalid' }, []);
  const restored = restoreBackup(parseBackup(file), { settings: local, customGuides: [] });
  assert.deepEqual(restored.settings, { ...local, themePreset: 'autre' });
  assert.deepEqual(JSON.parse(store.get(STATE_KEYS.settings)), { ...local, themePreset: 'autre' });
});
test('cloud push sends the full backup and pull writes nothing', async t => {
  storage(t, data);
  let body;
  global.fetch = async (url, init) => { body = init.body; return { ok: true }; };
  assert.equal((await pushCloudBackup(cfg, [profile], settings, [guide])).ok, true);
  assert.equal(body.includes(FAKE), false);
  const sent = JSON.parse(body).data;
  assert.deepEqual(sent.extras, data);
  assert.deepEqual(sent.customGuides, [guide]);

  const target = storage(t);
  global.fetch = async () => ({ ok: true, json: async () => [{ data: sent }] });
  const res = await pullCloudBackup(cfg);
  assert.deepEqual(res.backup.extras, data);
  assert.equal(target.size, 0);
  global.fetch = async () => ({ ok: true, json: async () => [] });
  assert.equal((await pullCloudBackup(cfg)).ok, false);
});

test('the emergency backup reads storage alone and never contains an API key', t => {
  storage(t, {
    ...data, [STATE_KEYS.profiles]: JSON.stringify([profile]), [STATE_KEYS.customGuides]: JSON.stringify([guide]),
    [STATE_KEYS.settings]: JSON.stringify({ ...settings, aiApiKey: FAKE }), dodex_cloud_config_v1: JSON.stringify(cfg),
  });
  const file = JSON.stringify(createStoredBackup());
  for (const secret of [FAKE, cfg.supabaseAnonKey, cfg.syncPassphrase]) assert.equal(file.includes(secret), false);
  const backup = parseBackup(JSON.parse(file));
  assert.deepEqual([backup.profiles, backup.customGuides, backup.extras], [[profile], [guide], data]);
});

test('the emergency backup survives unreadable storage', t => {
  storage(t, { [STATE_KEYS.profiles]: '{', [STATE_KEYS.settings]: '{', [STATE_KEYS.customGuides]: '{' });
  assert.deepEqual(createStoredBackup().profiles, []);
});

test('a DODEX 2.11.0 file or cloud save keeps guides, own builds and progress', t => {
  storage(t);
  const flat = { ...data, [STATE_KEYS.customGuides]: JSON.stringify([guide]), [BUILDS]: JSON.stringify([build('mien', true), build('autre', false)]), dodex_ui_density: 'compact' };
  for (const field of ['data', 'extras']) {
    const backup = parseBackup({ version: 2, profiles: [profile], settings: { themePreset: 'onyx', aiApiKey: '' }, [field]: flat });
    assert.deepEqual([backup.extras, backup.customGuides, backup.builds.map(b => b.id)], [data, [guide], ['mien']]);
    assert.deepEqual(backup.comfort, { dodex_ui_density: 'compact' });
    assert.equal(backup.complete, false);
  }
});

test('display, desk and daily tracking follow the backup, damaged ones are ignored', t => {
  const today = new Date().toISOString().slice(0, 10);
  const comfort = {
    dodex_hud_fade: '1', dodex_keybinds: '{"validate":"Ctrl+Shift+V","hint":"F8"}',
    'dodex-lite': '1', dodex_sidebar_collapsed: '0', dodex_adaptive_ambiance: '1', dodex_hud_size_preset: 'micro',
    dodex_treasure_hunt_v1: '{"x":1,"y":2}', dodex_portals_dakal: '[{},{},{},{}]', [`dodex_hunts_done_${today}`]: '3',
    'dodex.desk.1.p1': '{"favorites":[{"id":"a","title":"A"}],"history":[]}', 'dodex.desk.1.p1.tabs': '["hub"]',
    'dodex.desk.1.p1.current': '"hub"', [`dodex_dailies_p1_${today}`]: '["d"]', [`dodex_almanax_p1_${today}`]: '1',
  };
  const skipped = {
    dodex_dailies_p1_2020: '[]', 'dodex_hunts_done_2020-01-01': '9', 'dodex.desk.1.p2': comfort['dodex.desk.1.p1'],
    dodex_hud_autochain: 'x', dodex_ocre_catalog_v1: '[]', dodex_cloud_config_v1: JSON.stringify(cfg),
  };
  storage(t, { ...data, ...comfort, ...skipped });
  const file = JSON.parse(JSON.stringify(createBackup([profile], settings, [])));
  assert.deepEqual(file.comfort, comfort);
  assert.deepEqual(file.extras, data);
  const target = storage(t, { dodex_ui_density: 'compact' });
  const backup = parseBackup({ ...file, comfort: { ...comfort, 'dodex.desk.1.p1': '{"favorites":[null]}', dodex_cloud_config_v1: '{}' } });
  assert.equal(backup.complete, true);
  restore(backup);
  for (const [k, v] of Object.entries(comfort)) assert.equal(target.get(k), k === 'dodex.desk.1.p1' ? undefined : v, k);
  assert.equal(target.get('dodex_ui_density'), 'compact');
  assert.equal(target.has('dodex_cloud_config_v1'), false);
});

test('a restored theme is not replaced by the automatic ambiance', t => {
  const store = storage(t, { dodex_adaptive_ambiance: '1' });
  restore(parseBackup({ version: 1, profiles: [profile], settings: { themePreset: 'onyx' } }));
  assert.equal(store.get('dodex_adaptive_ambiance'), '0');
});

test('restoring never binds a plain key as a global shortcut', t => {
  storage(t, { dodex_keybinds: '{"validate":"Alt+V"}' });
  const file = createBackup([profile], settings, []);
  for (const bad of ['{"validate":"A"}', '{"validate":"Shift+A"}', '{"validate":3}', '[]', '{']) {
    const target = storage(t, {});
    restoreBackup(parseBackup({ ...file, comfort: { dodex_keybinds: bad } }), { settings, customGuides: [] });
    assert.equal(target.get('dodex_keybinds'), undefined, bad);
  }
});

test('each saved data must have the exact shape its screen reads, or this computer keeps its own', t => {
  storage(t, data);
  const file = JSON.parse(JSON.stringify(createBackup([profile], settings, [])));
  assert.equal(parseBackup(file).complete, true);
  const item = JSON.parse(data.dodex_shopping_list_p1)[0];
  const bad = {
    dodex_ocre_counts_p1: [{ 12: 100 }, { 12: -1 }, { 12: '2' }, { nom: 1 }],
    dodex_shopping_list_p1: [{ ...item, qty: 0 }, { ...item, qty: '3' }, { ...item, sources: undefined }, { ...item, sources: [1] },
      { ...item, checked: 'non' }, { ...item, name: undefined }, { ...item, itemId: 'x' }].map(x => [x]),
    dodex_player_look_p1: [{}, { classId: 3, gender: 'x' }, { classId: 3, gender: 'male', colors: { skin: 1 } }, { classId: 3, gender: 'male', cosmetics: [] }],
    dodex_dreams_run_p1: [{ floor: 'haut' }, { floor: 210, reflets: -1 }],
    dodex_char_todos_p1: [[{ id: '1', text: 'A', done: false }], [{ id: 1, done: false }], [{ id: 1, text: 'A' }]],
    'dodex.models.p1': [{ 1: '2' }, { a: 1 }],
    'dodex.atlas.v1.p1.pins': [{ x: '1' }, { name: undefined }, { type: 3 }, { detail: 1 }, { quest: '7' }].map(x => [{ x: 1, y: 2, name: 'Zaap', type: 'Lieu', ...x }]),
    dodex_companion_p1: [{}, { minutes: 7, mood: 'xp', answers: [] }, { minutes: 30, mood: 'xp', answers: [{ id: 1 }] }],
    dodex_hdv_prices_v1: [{ 1: -5 }, { 1: '100' }, { 1: null }],
  };
  for (const [name, values] of Object.entries(bad)) for (const value of values) {
    const raw = JSON.stringify(value);
    const store = storage(t, data);
    const backup = parseBackup({ ...file, extras: { ...file.extras, [name]: raw } });
    assert.equal(backup.complete, false, `${name} ${raw}`);
    restore(backup);
    assert.equal(store.get(name), data[name], `${name} ${raw}`);
  }
});

test('a backup made before a kind of data existed never erases it', t => {
  const { dodex_companion_p1: companion, dodex_ocre_counts_p1: ocre, ...older } = data;
  storage(t, older);
  const { covers, ...old } = JSON.parse(JSON.stringify(createBackup([profile], settings, [])));
  assert.ok(covers.includes('dodex_companion_'));

  let store = storage(t, data);
  assert.equal(parseBackup(old).complete, true);
  restore(parseBackup(old));
  assert.equal(store.get('dodex_companion_p1'), companion, 'inconnue de l’ancien fichier : gardée');
  assert.equal(store.get('dodex_ocre_counts_p1'), undefined, 'connue et vide : effacée comme avant');

  store = storage(t, data);
  restore(parseBackup({ ...old, covers }));
  assert.equal(store.get('dodex_companion_p1'), undefined, 'connue et vide dans un fichier récent');

  store = storage(t, data);
  restore(parseBackup({ ...old, covers: 'abîmé' }));
  assert.equal(store.get('dodex_companion_p1'), companion);
  assert.equal(store.get('dodex_ocre_counts_p1'), ocre);
});

test('a look with an aura is saved whole', t => {
  const look = JSON.stringify({ classId: 3, gender: 'female', cosmetics: { hat: 12, auraId: 'aura-feu' } });
  storage(t, { ...data, dodex_player_look_p1: look });
  const file = createBackup([profile], settings, []);
  assert.equal(file.extras.dodex_player_look_p1, look);
  assert.equal(file.partial, undefined);
  for (const cosmetics of [{ hat: '12' }, { auraId: 3 }]) {
    storage(t, { dodex_player_look_p1: JSON.stringify({ classId: 3, gender: 'female', cosmetics }) });
    assert.equal(createBackup([profile], settings, []).partial, true);
  }
});

test('a brand new character without achievements or eggs is not damaged, and replaces the local one', t => {
  const { completedAchievements, ownedEggs, ...fresh } = profile;
  storage(t);
  const file = JSON.parse(JSON.stringify(createBackup([fresh], settings, [])));
  const store = storage(t, { ...data, [STATE_KEYS.profiles]: JSON.stringify([{ ...profile, ownedEggs: ['vulbis'] }]) });
  const backup = parseBackup(file);
  assert.deepEqual([backup.complete, backup.damagedFields], [true, {}]);
  const [restored] = restore(backup).profiles;
  assert.deepEqual([restored.completedAchievements, restored.ownedEggs], [[], []]);
  assert.equal(store.get('dodex_ocre_counts_p1'), undefined);
  // Une ancienne version ne disait pas tout : l'absence y garde ce qui est sur ce PC
  storage(t, { [STATE_KEYS.profiles]: JSON.stringify([{ ...profile, ownedEggs: ['vulbis'] }]) });
  assert.deepEqual(restore(parseBackup({ ...file, version: 1 })).profiles[0].ownedEggs, ['vulbis']);
});

test('an explicitly empty data replaces the local one', t => {
  const empty = { ...data, dodex_ocre_counts_p1: '{}', dodex_shopping_list_p1: '[]', dodex_hdv_prices_v1: '{}' };
  storage(t, empty);
  const file = createBackup([profile], settings, []);
  const store = storage(t, data);
  const backup = parseBackup(file);
  assert.equal(backup.complete, true);
  restore(backup);
  for (const name of Object.keys(empty)) assert.equal(store.get(name), empty[name], name);
});

test('an unreadable quantity becomes unknown without losing the item', t => {
  storage(t);
  const good = [{ id: 1, name: 'Bois', qty: 4, atLeast: true, iconUrl: 'a.png' }, { id: 2, name: 'Fer' }, { id: 3, name: 'Or', qty: 0 }];
  assert.deepEqual(parseBackup({ profiles: [{ ...profile, ownedItems: good }] }).profiles[0].ownedItems, good);
  for (const change of [{ qty: '4' }, { qty: -1 }, { qty: null }]) {
    const backup = parseBackup({ ...createBackup([profile], settings, []), profiles: [{ ...profile, ownedItems: [{ ...good[0], ...change }] }] });
    assert.deepEqual(backup.profiles[0].ownedItems, [{ id: 1, name: 'Bois', iconUrl: 'a.png' }]);
    assert.deepEqual([backup.complete, backup.damagedFields.p1], [false, ['ownedItems']]);
    storage(t, { [STATE_KEYS.profiles]: JSON.stringify([{ ...profile, ownedItems: good }]) });
    assert.deepEqual(restore(backup).profiles[0].ownedItems, good);
  }
  for (const steps of [undefined, [{ id: 's', text: 'x' }], [{ id: 1, text: 'x', done: true }]]) {
    const goal = { id: 'g', title: 'T', category: 'Autre', steps };
    assert.deepEqual(parseBackup({ profiles: [{ ...profile, goals: [goal] }] }).profiles[0].goals, []);
  }
});

test('only known and valid settings are restored', t => {
  storage(t);
  const good = {
    themePreset: 'noir-pur', accentColor: '#5B6CFF', secondaryColor: '#3CE3E8', surfaceOpacity: 1, windowOpacity: 0.99, uiScale: 1.1,
    alwaysOnTop: false, autoTravelSend: true, autoTravelConfirm: false, chatOpenKey: 'Enter',
  };
  const read = s => parseBackup({ profiles: [profile], settings: s }).settings;
  assert.deepEqual(read({ ...good, inconnu: 1, constructor: 'x' }), good);
  const bad = {
    themePreset: 1, accentColor: 'red', secondaryColor: null, surfaceOpacity: '1', windowOpacity: 0, uiScale: 9,
    alwaysOnTop: 'oui', autoTravelSend: 1, autoTravelConfirm: null, chatOpenKey: 'F4',
  };
  assert.deepEqual(read(bad), {});
  const local = { ...settings, ...good };
  assert.deepEqual(restoreBackup(parseBackup({ profiles: [profile], settings: bad }), { settings: local, customGuides: [] }).settings, local);
});

test('a character skipped by the emergency backup is never erased on another computer', t => {
  const other = { ...profile, id: 'p2', name: 'Autre' };
  for (const broken of [null, { name: 'Sans identifiant' }, 'texte']) {
    storage(t, { ...data, [STATE_KEYS.profiles]: JSON.stringify([profile, broken]) });
    const file = JSON.parse(JSON.stringify(createStoredBackup()));
    storage(t, { [STATE_KEYS.profiles]: JSON.stringify([profile, other]) });
    const backup = parseBackup(file);
    assert.deepEqual([backup.complete, backup.lostProfile], [false, true]);
    assert.deepEqual(restore(backup).profiles.map(p => p.id), ['p1', 'p2']);
  }
  storage(t, { ...data, [STATE_KEYS.profiles]: JSON.stringify([profile]) });
  const healthy = parseBackup(JSON.parse(JSON.stringify(createStoredBackup())));
  assert.deepEqual([healthy.complete, healthy.lostProfile], [true, false]);
});

test('unreadable icon prints never replace those learned on this computer', t => {
  const name = 'dodex_icon_prints_v1';
  const learned = n => JSON.stringify([[77, btoa(String.fromCharCode(n).repeat(400))]]);
  storage(t, { ...data, [name]: learned(1) });
  const file = JSON.parse(JSON.stringify(createBackup([profile], settings, [])));
  assert.equal(file.extras[name], learned(1));
  for (const raw of ['[[]]', '[["77","x"]]', '[[77,"x"]]', '[[77,"%"]]', '[[7.5,""]]']) {
    const store = storage(t, { [name]: learned(2) });
    const backup = parseBackup({ ...file, extras: { ...file.extras, [name]: raw } });
    assert.equal(backup.complete, false, raw);
    restore(backup);
    assert.equal(store.get(name), learned(2), raw);
  }
  const store = storage(t, { [name]: learned(2) });
  restore(parseBackup(file));
  assert.equal(store.get(name), learned(1));
});

test('icon prints of both formats survive backup and restore', t => {
  const name = 'dodex_icon_prints_v1';
  const entry = (id, size) => [id, btoa(String.fromCharCode(id).repeat(size))];
  const raw = JSON.stringify([entry(77, 400), entry(78, 656)]);
  storage(t, { ...data, [name]: raw });
  const file = JSON.parse(JSON.stringify(createBackup([profile], settings, [])));
  const store = storage(t, {});
  const backup = parseBackup(file);
  assert.equal(backup.complete, true);
  restore(backup);
  assert.equal(store.get(name), raw);
});
