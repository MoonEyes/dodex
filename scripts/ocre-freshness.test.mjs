import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function compile(path, imports) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { fileName: path, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const module = { exports: {} };
  new Function('require', 'exports', 'module', js)(imports, module.exports, module);
  return module.exports;
}
const { readOcreCounts, applyOcreCounts, ocreCountsKey } = compile('../src/hooks/useOcreCounts.ts', (name) => {
  if (name === 'react') return require('react');
  if (name === '../services/dofusdb') return { fetchOcreMonsters() { throw Error('Aucun appel réel à DofusDB.'); } };
  throw Error(name);
});
const { setCount } = compile('../src/services/ocre.ts', require);
const A = ocreCountsKey('a'), B = ocreCountsKey('b');
const raw = x => JSON.stringify(x);
function fixture(entries = {}) {
  const values = new Map(Object.entries(entries)), writes = [], reads = [];
  let refuseRead = false, refuseWrite = false;
  const storage = {
    getItem(key) { reads.push(key); if (refuseRead) throw Error('lecture fictive'); return values.get(key) ?? null; },
    setItem(key, value) { writes.push([key,value]); if (refuseWrite) throw Error('quota fictif'); values.set(key,value); },
  };
  return {
    values, writes, reads, storage,
    read(key=A) { return readOcreCounts(storage,key); },
    apply(change,key=A) { return applyOcreCounts(storage,key,change); },
    delta(id,d,key=A) { return applyOcreCounts(storage,key,prev=>setCount(prev,id,(prev[id]||0)+d)); },
    refuseRead() { refuseRead=true; },
    refuseWrite() { refuseWrite=true; },
  };
}
test('clés historiques isolées par personnage',()=>{
  assert.equal(A,'dodex_ocre_counts_a');
  assert.equal(B,'dodex_ocre_counts_b');
});
test('absence et objet vide sont les seuls états vides confirmés',()=>{
  const f=fixture();
  assert.deepEqual(f.read(),{status:'ok',counts:{}});
  f.values.set(A,'{}');
  assert.deepEqual(f.read(),{status:'ok',counts:{}});
  assert.deepEqual(f.writes,[]);
});
test('lecture bornée entière 0..99, sans réécriture',()=>{
  const f=fixture({[A]:raw({101:0,202:1,303:99})});
  assert.deepEqual(f.read(),{status:'ok',counts:{101:0,202:1,303:99}});
  assert.deepEqual(f.writes,[]);
});
for (const value of ['','null','[]','"texte"','42','{bad','{"101":true}','{"101":"2"}','{"101":null}','{"101":2.5}','{"101":-1}','{"101":100}','{"0":2}','{"-1":2}','{"001":2}','{"1e2":2}','{"9007199254740992":2}','{"__proto__":2}','{"101":1,"inconnu":4}']) {
  test('brut non fiable conservé : '+value,()=>{
    const f=fixture({[A]:value});
    assert.equal(f.read().status,'invalid');
    assert.equal(f.delta(101,1).ok,false);
    assert.deepEqual(f.writes,[]);
    assert.equal(f.values.get(A),value);
  });
}
test('lecture inaccessible : inconnu, pas zéro',()=>{
  const f=fixture();
  f.refuseRead();
  assert.equal(f.read().status,'unavailable');
  assert.equal(f.delta(101,1).ok,false);
  assert.deepEqual(f.writes,[]);
  assert.equal(readOcreCounts(null,A).status,'unavailable');
});
test('une nouvelle lecture interprète une quantité actuelle, pas celle affichée',()=>{
  const f=fixture({[A]:raw({101:2})});
  f.read();
  f.values.set(A,raw({101:7,202:4}));
  assert.deepEqual(f.delta(101,1),{ok:true,before:{101:7,202:4},after:{101:8,202:4}});
  assert.equal(f.values.get(A),raw({101:8,202:4}));
});
test('un retrait externe avant +1 repart de zéro, sans ressusciter ancienne quantité',()=>{
  const f=fixture({[A]:raw({101:8})});
  f.read();
  f.values.set(A,raw({202:4}));
  assert.deepEqual(f.delta(101,1),{ok:true,before:{202:4},after:{101:1,202:4}});
});
test('un retrait externe avant -1 ne crée rien',()=>{
  const f=fixture({[A]:raw({101:8})});
  f.read();
  f.values.set(A,raw({202:4}));
  assert.deepEqual(f.delta(101,-1),{ok:true,before:{202:4},after:{202:4}});
  assert.deepEqual(f.writes,[]);
});
test('un clic quantité à la borne 99 ne réécrit pas',()=>{
  const f=fixture({[A]:raw({101:99})});
  assert.deepEqual(f.delta(101,1),{ok:true,before:{101:99},after:{101:99}});
  assert.deepEqual(f.writes,[]);
});
test('retirer la dernière unité ne touche pas les autres',()=>{
  const f=fixture({[A]:raw({101:1,202:4})});
  assert.deepEqual(f.delta(101,-1),{ok:true,before:{101:1,202:4},after:{202:4}});
});
test('B ne change jamais A',()=>{
  const f=fixture({[A]:raw({101:4}),[B]:raw({303:2})});
  assert.equal(f.delta(303,1,B).ok,true);
  assert.equal(f.values.get(A),raw({101:4}));
  assert.equal(f.values.get(B),raw({303:3}));
  assert.deepEqual(f.writes.map(x=>x[0]),[B]);
});
test('un callback mutable conserve la preuve avant',()=>{
  const f=fixture({[A]:raw({101:2})});
  assert.deepEqual(f.apply(prev=>{prev[101]=3;return prev}),{ok:true,before:{101:2},after:{101:3}});
});
test('une fonction de mutation qui échoue ne touche rien',()=>{
  const f=fixture({[A]:raw({101:2})});
  assert.equal(f.apply(prev=>{prev[101]=3;throw Error('fictif')}).ok,false);
  assert.deepEqual(f.writes,[]);
  assert.equal(f.values.get(A),raw({101:2}));
});
test('résultat calculé invalide : pas de nouvelle écriture',()=>{
  const f=fixture({[A]:raw({101:2})});
  for (const invalid of [{101:NaN},{101:1.5},{101:101},{101:-1},{0:1},null,[]]) {
    assert.equal(f.apply(()=>invalid).ok,false);
  }
  assert.deepEqual(f.writes,[]);
  assert.equal(f.values.get(A),raw({101:2}));
});
test('quota : reçu négatif, stockage inchangé et lecture précédente conservée',()=>{
  const f=fixture({[A]:raw({101:2})});
  f.refuseWrite();
  const result=f.delta(101,1);
  assert.equal(result.ok,false);
  assert.match(result.message,/non enregistrée/);
  assert.deepEqual(f.read(),{status:'ok',counts:{101:2}});
});
test('remplacement exact plus ajout externe conservé',()=>{
  const f=fixture({[A]:raw({101:2})});
  f.read();
  f.values.set(A,raw({101:7,202:4}));
  assert.deepEqual(f.apply(prev=>setCount(prev,101,5)),{ok:true,before:{101:7,202:4},after:{101:5,202:4}});
});

test('valider les étapes précédentes relit la liste des manquants au geste',()=>{
  // Même composant compilé ; les hooks et le rendu sont ici des doubles
  // synthétiques pour sélectionner le bouton de l’étape 3 sans navigateur.
  const ocre = compile('../src/services/ocre.ts', require);
  const undo = compile('../src/services/undo.ts', require);
  const f = fixture({[A]:raw({202:4})});
  const traces = [];
  let i=0;
  const jsx=(type,props)=>({type,props});
  const { OcreTools } = compile('../src/components/OcreTools.tsx', name => {
    if(name==='react') return { useState: initial => [i++===0 ? 3 : initial,()=>{}] };
    if(name==='react/jsx-runtime') return {jsx,jsxs:jsx};
    if(name==='../services/ocre') return ocre;
    if(name==='../services/undo') return {...undo,pushUndo:(profile,entry)=>traces.push(entry)};
    if(name==='./OcreQuickEntry') return {OcreQuickEntry:()=>null};
    if(name==='./PasteList') return {PasteList:()=>null};
    if(name==='./UndoBar') return {UndoBar:()=>null};
    throw Error(name);
  });
  const monsters=[{id:101,stepNumber:1,level:10},{id:202,stepNumber:2,level:20}];
  const tree=OcreTools({profileId:'a',monsters,shown:monsters,counts:{101:1},setCounts:change=>f.apply(change)});
  function nodes(n) {
    if(Array.isArray(n)) return n.flatMap(nodes);
    if(!n?.props) return [];
    return [n,...nodes(n.props.children)];
  }
  const button=nodes(tree).find(n=>n.type==='button' && typeof n.props.children==='string' && n.props.children.startsWith('Valider les étapes'));
  assert.ok(button && !button.props.disabled);
  button.props.onClick();
  // La capture 101 a disparu et 202 a maintenant 4 unités : valider toutes les
  // étapes précédentes ajoute 101 seulement, sans écraser 202 ni l'annuler.
  assert.deepEqual(f.read().counts,{101:1,202:4});
  assert.deepEqual(traces.map(t=>t.changes),[[[101,0,1]]]);
});
