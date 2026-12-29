import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const module = { exports: {} };
const source = readFileSync(new URL('../src/services/dailies.ts', import.meta.url), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
new Function('require', 'exports', 'module', code)(require, module.exports, module);
const { DAILY_TASKS, dailyKey, readDailies, applyDailies } = module.exports;
const avant = Date.parse('2026-01-01T23:59:59Z');
const apres = Date.parse('2026-01-02T00:00:00Z');
const a = dailyKey('A', avant), a2 = dailyKey('A', apres), b = dailyKey('B', avant);
const ids = DAILY_TASKS.map((task) => task.id);
function fixture(entries = {}) {
  const values = new Map(Object.entries(entries)), writes = [];
  let refuseRead = false, refuseWrite = false;
  const storage = {
    getItem(key) { if (refuseRead) throw Error('lecture refusée'); return values.get(key) ?? null; },
    setItem(key, value) {
      writes.push([key, value]);
      if (refuseWrite) throw Error('quota');
      values.set(key, value);
    },
  };
  return {
    storage, values, writes,
    read(key = a) { return readDailies(storage, key); },
    toggle(id, checked, now = avant, profile = 'A') {
      return applyDailies(storage, profile, now, { kind: 'toggle', id, checked });
    },
    reset(observed, now = avant, profile = 'A') {
      return applyDailies(storage, profile, now, { kind: 'reset', observed });
    },
    forbidRead() { refuseRead = true; },
    forbidWrite() { refuseWrite = true; },
  };
}
test('clés UTC existantes, profil séparé', () => {
  assert.equal(a, 'dodex_dailies_A_2026-01-01');
  assert.equal(a2, 'dodex_dailies_A_2026-01-02');
  assert.notEqual(a, b);
});
test('les six identifiants sont stables et uniques', () => {
  assert.deepEqual(ids, ['almanax','chasse','frigost','pandala','sufokia','koli']);
  assert.equal(new Set(ids).size, 6);
});
test('absence seule (ou tableau vide) indique un suivi vide valide', () => {
  const f = fixture();
  assert.deepEqual(f.read(), { key:a, status:'ok', doneIds:[], raw:null });
  f.values.set(a, '[]');
  assert.equal(f.read().status, 'ok');
  assert.deepEqual(f.read().doneIds, []);
  assert.deepEqual(f.writes, []);
});
test('tableau complet est validé sans réécriture', () => {
  const raw = JSON.stringify(ids);
  const f = fixture({ [a]: raw });
  assert.deepEqual(f.read().doneIds, ids);
  assert.equal(f.read().status, 'ok');
  assert.deepEqual(f.writes, []);
});
for (const raw of ['null','{}','42','"almanax"','{bad','["almanax","almanax"]','["almanax","inconnu"]','[null]','[true]','[1]','[{}]']) {
  test('valeur non fiable : ' + raw, () => {
    const f = fixture({ [a]:raw });
    assert.equal(f.read().status, 'invalid');
    assert.equal(f.read().raw, raw);
    assert.equal(f.toggle('koli',true).ok, false);
    assert.equal(f.values.get(a), raw);
    assert.deepEqual(f.writes, []);
  });
}
test('lecture inaccessible ne fabrique pas un suivi vide', () => {
  const f = fixture();
  f.forbidRead();
  assert.equal(f.read().status, 'unavailable');
  assert.equal(f.toggle('koli',true).ok, false);
  assert.deepEqual(f.writes, []);
  assert.equal(readDailies(null,a).status, 'unavailable');
});
test('ajout explicite, puis retrait explicite', () => {
  const f = fixture();
  assert.equal(f.toggle('koli',true).ok, true);
  assert.deepEqual(f.read().doneIds, ['koli']);
  assert.equal(f.toggle('koli',false).ok, true);
  assert.deepEqual(f.read().doneIds, []);
});
test('action déjà vraie ne réécrit rien', () => {
  const f = fixture({ [a]:'["koli"]' });
  assert.equal(f.toggle('koli',true).ok, true);
  assert.equal(f.toggle('chasse',false).ok, true);
  assert.deepEqual(f.writes, []);
});
test('id inconnu n’écrit rien même si appelé hors TypeScript', () => {
  const f = fixture();
  assert.equal(f.toggle('inconnu',true).ok, false);
  assert.deepEqual(f.writes, []);
});
test('après minuit UTC, un geste n’écrit jamais sur la clé de la veille', () => {
  const f = fixture({ [a]:'["almanax"]' });
  assert.equal(f.toggle('koli',true,apres).ok, true);
  assert.equal(f.values.get(a),'["almanax"]');
  assert.equal(f.values.get(a2),'["koli"]');
  assert.deepEqual(f.writes.map(([key])=>key),[a2]);
});
test('un geste dans le profil B ne touche pas A', () => {
  const f = fixture({ [a]:'["almanax"]' });
  assert.equal(f.toggle('koli',true,avant,'B').ok,true);
  assert.equal(f.values.get(a),'["almanax"]');
  assert.equal(f.values.get(b),'["koli"]');
});
test('une ajoutée ailleurs est préservée par ajout/retrait ultérieur', () => {
  const f = fixture({ [a]:'["almanax"]' });
  f.read(); // affiché
  f.values.set(a,'["almanax","chasse"]');
  assert.equal(f.toggle('koli',true).ok,true);
  assert.deepEqual(f.read().doneIds,['almanax','chasse','koli']);
  assert.equal(f.toggle('almanax',false).ok,true);
  assert.deepEqual(f.read().doneIds,['chasse','koli']);
});
test('réinitialisation valide conserve les ajouts non affichés', () => {
  const f = fixture({ [a]:'["almanax","chasse"]' });
  const observed = f.read();
  f.values.set(a,'["chasse","koli"]');
  assert.equal(f.reset(observed).ok,true);
  assert.deepEqual(f.read().doneIds,['koli']);
});
test('réinitialisation normale retire toutes les cases affichées', () => {
  const f = fixture({ [a]:JSON.stringify(ids) });
  assert.equal(f.reset(f.read()).ok,true);
  assert.deepEqual(f.read().doneIds,[]);
});
test('réinitialisation de la veille refuse ce nouveau jour', () => {
  const f = fixture({ [a]:'["almanax"]',[a2]:'["chasse"]' });
  assert.equal(f.reset(f.read(),apres).ok,false);
  assert.equal(f.values.get(a),'["almanax"]');
  assert.equal(f.values.get(a2),'["chasse"]');
  assert.deepEqual(f.writes,[]);
});
test('réinitialisation du mauvais profil refuse', () => {
  const f = fixture({ [a]:'["almanax"]',[b]:'["chasse"]' });
  assert.equal(f.reset(f.read(),avant,'B').ok,false);
  assert.deepEqual(f.writes,[]);
});
test('récupération explicite du même brut invalide', () => {
  const f = fixture({ [a]:'null' });
  assert.equal(f.reset(f.read()).ok,true);
  assert.equal(f.values.get(a),'[]');
  assert.equal(f.read().status,'ok');
});
test('brut invalide changé avant confirmation : pas d’écrasement', () => {
  const f = fixture({ [a]:'null' });
  const observed = f.read();
  f.values.set(a,'{}');
  assert.equal(f.reset(observed).ok,false);
  assert.equal(f.values.get(a),'{}');
  assert.deepEqual(f.writes,[]);
});
test('brut invalide réparé ailleurs avant confirmation : pas d’écrasement', () => {
  const f = fixture({ [a]:'null' });
  const observed = f.read();
  f.values.set(a,'["chasse"]');
  assert.equal(f.reset(observed).ok,false);
  assert.equal(f.values.get(a),'["chasse"]');
  assert.deepEqual(f.writes,[]);
});
test('valide affiché puis corrompu : le reset ordinaire ne le répare pas en silence', () => {
  const f = fixture({ [a]:'["almanax"]' });
  const observed=f.read();
  f.values.set(a,'null');
  assert.equal(f.reset(observed).ok,false);
  assert.deepEqual(f.writes,[]);
});
test('quota lors d’une case : résultat non enregistré, lecture conservée', () => {
  const f = fixture({ [a]:'["almanax"]' });
  f.forbidWrite();
  const result=f.toggle('koli',true);
  assert.equal(result.ok,false);
  assert.match(result.message,/non enregistrée/);
  assert.deepEqual(f.read().doneIds,['almanax']);
});
test('quota lors d’une réinitialisation : aucun succès inventé', () => {
  const f = fixture({ [a]:'["almanax"]' });
  f.forbidWrite();
  assert.equal(f.reset(f.read()).ok,false);
  assert.deepEqual(f.read().doneIds,['almanax']);
});
test('quota lors de la récupération invalide : brut conservé', () => {
  const f = fixture({ [a]:'{}' });
  f.forbidWrite();
  assert.equal(f.reset(f.read()).ok,false);
  assert.equal(f.values.get(a),'{}');
  assert.equal(f.read().status,'invalid');
});
