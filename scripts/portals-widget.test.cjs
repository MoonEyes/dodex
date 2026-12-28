// Vérification locale : React SSR réel, stockage synthétique, aucune requête ni action de jeu.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const source = fs.readFileSync(path.join(__dirname, '../src/components/PortalsWidget.tsx'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  reportDiagnostics: true,
});
assert.equal(compiled.diagnostics.filter(d => d.category === ts.DiagnosticCategory.Error).length, 0);
const mod = { exports: {} };
let coords = [];
const localRequire = name => {
  if (name === '../data/uiIcons') return { DOFUS_UI_ICONS: new Proxy({}, { get: () => '/synthetic-icon.png' }) };
  if (name === './CoordChip') return { CoordChip: ({ x, y }) => {
    coords.push([x, y]);
    return React.createElement('span', null, `[${x},${y}]`);
  }};
  return require(name);
};
new Function('require', 'exports', 'module', compiled.outputText)(localRequire, mod.exports, mod);
const { PortalsWidget, readPortals, parsePortalNumber, savePortal } = mod.exports;

const ids = ['enutrosor', 'srambad', 'xelorium', 'ecaflipus'];
const key = 'dodex_portals_synthetic';
function records() {
  const metadata = [
    ['Enutrosor','#f59e0b','Coffre Dimensionnel'], ['Srambad','#a855f7','Ombre & Pièges'],
    ['Xélorium','#38bdf8','Écho Temporel'], ['Ecaflipus','#ec4899','Coup de Chance'],
  ];
  return ids.map((id, i) => ({ id, name: metadata[i][0], accent: metadata[i][1], x: i + 10, y: i - 10, uses: i, modifier: metadata[i][2] }));
}
function storage(raw, failure = {}) {
  let value = raw;
  const reads = [], writes = [];
  return {
    reads, writes, peek: () => value,
    getItem(k) { reads.push(k); if (failure.read) throw Error('read refused'); return value; },
    setItem(k, v) { writes.push([k, v]); if (failure.write) throw Error('quota'); value = v; },
  };
}
function render(store, server = 'Synthetic') {
  global.localStorage = store;
  coords = [];
  const html = renderToStaticMarkup(React.createElement(PortalsWidget, {
    server, onTravel() { assert.fail('Unexpected travel'); }, onOpenExternal() { assert.fail('Unexpected navigation'); },
  }));
  return { html, coords: coords.slice() };
}
function bad(raw) {
  const store = storage(raw);
  const view = render(store);
  assert.match(view.html, /Données locales des portails illisibles/);
  assert.deepEqual(view.coords, []);
  assert.equal(store.peek(), raw);
  assert.equal(store.writes.length, 0);
}
function alter(patch, i = 1) { return records().map((p, n) => n === i ? { ...p, ...patch } : p); }

test('quatre null ne font plus planter React', () => bad(JSON.stringify([null, null, null, null])));
test('objet dans le nom ne devient plus un enfant React', () => bad(JSON.stringify(alter({ name: { fake: 'object' } }))));
test('quatre objets vides ne donnent plus de coordonnées undefined', () => bad(JSON.stringify([{}, {}, {}, {}])));
test('identifiants dupliqués ne donnent pas deux portails', () => bad(JSON.stringify(records().map(p => ({ ...p, id: ids[0] })))));
test('identifiant non reconnu', () => bad(JSON.stringify(alter({ id: 'unknown' }))));
test('coordonnées typées chaîne/null', () => bad(JSON.stringify(alter({ x: '10', y: null }))));
test('coordonnée fractionnaire', () => bad(JSON.stringify(alter({ x: 2.5 }))));
test('coordonnée hors précision sûre', () => bad(JSON.stringify(alter({ x: Number.MAX_SAFE_INTEGER + 1 }))));
test('quantité négative', () => bad(JSON.stringify(alter({ uses: -1 }))));
test('quantité fractionnaire', () => bad(JSON.stringify(alter({ uses: 1.5 }))));
test('quantité non numérique', () => bad(JSON.stringify(alter({ uses: '3' }))));
test('champ accent objet', () => bad(JSON.stringify(alter({ accent: {} }))));
test('champ modifier absent', () => { const r = records(); delete r[0].modifier; bad(JSON.stringify(r)); });
test('JSON malformé reste intact', () => bad('{broken'));
test('liste trop courte reste intacte', () => bad(JSON.stringify(records().slice(0, 3))));
test('liste trop longue reste intacte', () => bad(JSON.stringify([...records(), records()[0]])));
test('JSON null sauvegardé ne devient pas une clé absente', () => bad('null'));
test('objet JSON au lieu de tableau', () => bad('{}'));
test('lecture locale refusée : aucune position ni écriture', () => {
  const store = storage(JSON.stringify(records()), { read: true });
  const result = render(store);
  assert.match(result.html, /Données locales des portails illisibles/);
  assert.deepEqual(result.coords, []);
  assert.equal(store.writes.length, 0);
});
test('clé réellement absente : repli historique, pas de sauvegarde automatique', () => {
  const store = storage(null); const result = render(store);
  assert.deepEqual(result.coords, [[-5,-8],[-16,24],[-21,-33],[10,15]]);
  assert.equal(store.writes.length, 0); assert.equal(store.peek(), null);
});
test('valeurs valides existantes et ordre conservés', () => {
  const r = records().reverse(), raw = JSON.stringify(r), store = storage(raw);
  const result = render(store);
  assert.deepEqual(result.coords, r.map(p => [p.x,p.y]));
  assert.equal(store.peek(), raw); assert.equal(store.writes.length, 0);
});
test('identité connue avec nom incohérent refusée sans réécriture', () => bad(JSON.stringify(alter({name:'Wrong'}))));
test('accent incohérent pour id connu refusé', () => bad(JSON.stringify(alter({accent:'#123456'}))));
test('modifier incohérent pour id connu refusé', () => bad(JSON.stringify(alter({modifier:'fake'}))));
test('JSON valeur proche de MAX_SAFE_INTEGER ne peut pas être arrondie', () => bad(JSON.stringify(records()).replace('"x":10','"x":9007199254740991.1')));
test('JSON sous-flux positif ne devient pas zéro', () => bad(JSON.stringify(records()).replace('"x":10','"x":1e-324')));
test('JSON sous-flux négatif des utilisations ne devient pas zéro', () => bad(JSON.stringify(records()).replace('"uses":0','"uses":-1e-324')));
test('JSON fraction minuscule ne devient pas entier', () => bad(JSON.stringify(records()).replace('"x":10','"x":2.000000000000000001')));
test('JSON clé numérique répétée même si dernière valeur valide', () => bad(JSON.stringify(records()).replace('"x":10','"x":11,"x":10')));
test('JSON clé répétée via échappement Unicode', () => bad(JSON.stringify(records()).replace('"x":10','"x":10,"\\u0078":10')));
test('JSON clé texte répétée même si dernière identité valide', () => bad(JSON.stringify(records()).replace('"name":"Enutrosor"','"name":"Wrong","name":"Enutrosor"')));
test('JSON champ hors schéma non réinterprété', () => bad(JSON.stringify(alter({extra:{x:10}}))));
test('JSON entiers exacts décimaux et exposants, clé échappée, métadonnée échappée', () => {
  const raw = JSON.stringify(records()).replace('"x":10','"\\u0078":-50e-1').replace('"y":-10','"y":10.00').replace('"uses":0','"uses":0e-1000').replace('"name":"Srambad"','"name":"\\u0053rambad"');
  const store=storage(raw), result=readPortals(store,key);
  assert.equal(result.error,null); assert.equal(result.portals[0].x,-5); assert.equal(result.portals[0].y,10); assert.equal(result.portals[0].uses,0); assert.equal(result.portals[1].name,'Srambad'); assert.equal(store.peek(),raw); assert.equal(store.writes.length,0);
});
test('JSON ordre des clés et espaces indépendants du schéma', () => {
  const r=records().map(p=>Object.fromEntries(Object.entries(p).reverse()));
  const raw=JSON.stringify(r,null,2); const store=storage(raw);
  assert.deepEqual(readPortals(store,key).portals,r); assert.equal(store.peek(),raw); assert.equal(store.writes.length,0);
});
test('zéro explicite, entier négatif, borne JS sûre acceptés', () => {
  const r = alter({ x: Number.MAX_SAFE_INTEGER, y: -3, uses: 0 });
  assert.deepEqual(readPortals(storage(JSON.stringify(r)), key).portals, r);
  assert.equal(parsePortalNumber('0','uses'), 0); assert.equal(parsePortalNumber('-12','x'), -12);
  assert.equal(parsePortalNumber('1e3','y'), 1000);
});
test('saisie vide ou invalide ne devient jamais zéro', () => {
  for (const raw of ['', ' ', '-', 'NaN', 'Infinity', '0x10', '1.2', '9007199254740992']) {
    assert.equal(parsePortalNumber(raw, 'x'), null, raw);
  }
  assert.equal(parsePortalNumber('-1', 'uses'), null);
});
test('fractions minuscules ou arrondies ne deviennent pas des entiers', () => {
  for (const raw of ['1e-1000', '9007199254740991.1', '1.00000000000000001', '-1e-1000', '0.010e1', '1.200e0']) {
    assert.equal(parsePortalNumber(raw, 'x'), null, raw);
  }
  assert.equal(parsePortalNumber('-1e-1000', 'uses'), null);
});
test('représentations décimales/exposants exactement entiers préservées', () => {
  for (const [raw, expected] of [['1.0',1],['1.20e1',12],['0002.00e3',2000],['0.01e2',1],['0e-1000',0],['9007199254740991.0',Number.MAX_SAFE_INTEGER]]) {
    assert.equal(parsePortalNumber(raw,'x'), expected, raw);
  }
  assert.equal(parsePortalNumber('9007199254740992.0','x'), null);
});
test('écriture valide : même schéma 4 ID, autres valeurs intactes', () => {
  const r = records(), store = storage(JSON.stringify(r));
  const result = savePortal(store, key, r, ids[1], { x: -7, uses: 0 });
  assert.equal(result.error, null); assert.equal(store.writes.length, 1);
  assert.equal(store.writes[0][0], key); assert.deepEqual(JSON.parse(store.peek()), result.portals);
  assert.deepEqual(result.portals[0], r[0]); assert.equal(result.portals[1].x, -7);
  assert.equal(result.portals[1].uses, 0); assert.notEqual(result.portals, r);
});
test('échec de setter : dernière valeur confirmée et stockage inchangés', () => {
  const r = records(), raw = JSON.stringify(r), store = storage(raw, { write: true });
  const result = savePortal(store, key, r, ids[1], { x: -7 });
  assert.equal(result.portals, r); assert.match(result.error, /Enregistrement local impossible/);
  assert.equal(store.peek(), raw); assert.equal(store.writes.length, 1);
});
test('patch invalide ou id inconnu : pas de setter', () => {
  const r = records(), store = storage(JSON.stringify(r));
  for (const [id, patch] of [[ids[1],{x:NaN}],[ids[1],{uses:-1}],[ids[1],{y:1.5}],['unknown',{x:0}]]) {
    const result = savePortal(store, key, r, id, patch);
    assert.equal(result.portals, r); assert.ok(result.error);
  }
  assert.equal(store.writes.length, 0);
});
test('état de base invalide ne peut pas être enregistré', () => {
  const r = [null,null,null,null], store = storage(JSON.stringify(r));
  assert.ok(savePortal(store,key,r,ids[0],{x:1}).error); assert.equal(store.writes.length, 0);
});
test('saisie identique sans écriture', () => {
  const r = records(), store = storage(JSON.stringify(r));
  const result = savePortal(store,key,r,ids[0],{x:r[0].x});
  assert.equal(result.error, null); assert.equal(result.portals,r); assert.equal(store.writes.length,0);
});
test('clés séparées par serveur, normalisation historique et montage indépendant', () => {
  const a = storage(JSON.stringify(records()));
  const b = storage(JSON.stringify(alter({ x:55 })));
  const va=render(a,'ALPHA'), vb=render(b,'Beta');
  assert.ok(a.reads.every(k=>k==='dodex_portals_alpha'));
  assert.ok(b.reads.every(k=>k==='dodex_portals_beta'));
  assert.equal(va.coords[1][0],11); assert.equal(vb.coords[1][0],55);
  assert.equal(a.writes.length+b.writes.length,0);
});
