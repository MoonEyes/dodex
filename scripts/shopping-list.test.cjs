// Hook réel transpillé, stockage et ordonnanceur de hooks synthétiques.
// Aucun navigateur, jeu, compte ni API. Les effets de layout et passifs sont
// séparés pour tester une action/saisie entre le commit et la notification.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(process.env.DODEX_SHOPPING_SOURCE || path.join(__dirname, '../src/services/shoppingList.ts'), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const key = (profile) => 'dodex_shopping_list_' + (profile || 'default');
const priceKey = 'dodex_hdv_prices_v1';
const ite = (id, checked = false, qty = 2, sources = ['fixture']) => ({key: 'id:' + id, itemId: id, name: `Objet ${id}`, qty, sources, checked});
function harness(initial = [ite(1)], other = []) {
  const values = new Map([[key('A'), JSON.stringify(initial)], [key('B'), JSON.stringify(other)]]);
  const writes = [], listeners = new Map(); let failRead = false;
  const storage = {
    getItem(k) { if (failRead && k === key('A')) throw Error('lecture impossible'); return values.get(k) ?? null; },
    setItem(k, v) { writes.push([k, v]); values.set(k, v); },
  };
  const win = {
    addEventListener(name, fn) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(fn); },
    removeEventListener(name, fn) { listeners.get(name)?.delete(fn); },
    dispatchEvent(e) { for (const fn of [...(listeners.get(e.type) || [])]) fn(e); },
  };
  let hooks = [], pos = 0, data, profile = 'A', effects = [], layout = [], pending = [];
  const equal = (a,b) => a && a.length === b.length && a.every((v,n) => Object.is(v,b[n]));
  function effect(queue, fn, deps) {
    const n = pos++, prev = hooks[n];
    if (prev && equal(prev.deps, deps)) return;
    queue.push(() => { prev?.cleanup?.(); hooks[n] = { deps, cleanup: fn() }; });
  }
  const react = {
    useState(init) { const i = pos++; if (!(i in hooks)) hooks[i] = typeof init === 'function' ? init() : init;
      return [hooks[i], next => { hooks[i] = typeof next === 'function' ? next(hooks[i]) : next; }]; },
    useRef(init) { const i = pos++; if (!(i in hooks)) hooks[i] = {current:init}; return hooks[i]; },
    useMemo(fn,deps) { const i = pos++; if (!hooks[i] || !equal(hooks[i].deps,deps)) hooks[i] = {deps,value:fn()}; return hooks[i].value; },
    useEffect(fn,deps) { effect(effects,fn,deps); },
    useLayoutEffect(fn,deps) { effect(layout,fn,deps); },
    useSyncExternalStore(subscribe,getSnapshot) { effect(effects,() => subscribe(() => {}),[subscribe]); return getSnapshot(); },
  };
  const mod = {exports:{}};
  new Function('require','exports','module','localStorage','window','CustomEvent',code)(name => name === 'react' ? react : require(name),mod.exports,mod,storage,win,class{constructor(type,opts){this.type=type;this.detail=opts?.detail;}});
  function flush() { const queued = pending; pending=[]; for (const fn of queued) fn(); }
  function render(next = profile, passive = true) {
    flush(); profile=next;pos=0;effects=[];layout=[];data=mod.exports.useShoppingList(profile);for (const fn of layout) fn();pending=effects;
    if(passive) flush();return data;
  }
  render();render();
  return { writes, values, mod:mod.exports, render, flush,
    view:() => data,
    mutate:(method,...args) => { data[method](...args); return render(); },
    external:(p,items) => values.set(key(p),JSON.stringify(items)),
    raw:(p,raw) => values.set(key(p),raw),
    read:p=>JSON.parse(values.get(key(p))??'[]'),
    failRead:flag=>{failRead=flag;},
    storageEvent:p=>{ win.dispatchEvent({type:'storage',key:p===null?null:key(p)});return render(); },
    notify:()=>{mod.exports.notifyShoppingListChanged();return render();},
    unmount:()=>{flush();for (const h of hooks) h?.cleanup?.();hooks=[];},
  };
}
const methods = ['toggleItem','updateQty','removeItem'];
for (const method of methods) test(`${method}: une nouvelle ligne non notifiée est préservée`, () => {
  const h=harness();h.external('A',[ite(1),ite(2)]);h.mutate(method,'id:1',7);
  assert.deepEqual(h.read('A'),method==='removeItem'?[ite(2)]:[ite(1,method==='toggleItem',method==='updateQty'?7:2),ite(2)]);
});
for (const method of methods) test(`${method}: ne ressuscite pas une ligne supprimée`, () => {
  const h=harness();h.external('A',[ite(2)]);h.mutate(method,'id:1',7);assert.deepEqual(h.read('A'),[ite(2)]);assert.equal(h.writes.length,0);
});
test('cocher conserve quantité/source nouvelles',()=>{const h=harness();h.external('A',[ite(1,false,9,['nouveau'])]);h.mutate('toggleItem','id:1');assert.deepEqual(h.read('A'),[ite(1,true,9,['nouveau'])]);});
test('cocher déjà coché ailleurs conserve intention affichée, zéro réécriture',()=>{const h=harness();h.external('A',[ite(1,true)]);h.mutate('toggleItem','id:1');assert.deepEqual(h.read('A'),[ite(1,true)]);assert.equal(h.writes.length,0);});
test('décocher déjà décoché ailleurs conserve intention affichée',()=>{const h=harness([ite(1,true)]);h.external('A',[ite(1,false)]);h.mutate('toggleItem','id:1');assert.deepEqual(h.read('A'),[ite(1,false)]);assert.equal(h.writes.length,0);});
test('modifier quantité conserve le statut/source reçus depuis',()=>{const h=harness();h.external('A',[ite(1,true,9,['autre'])]);h.mutate('updateQty','id:1',3);assert.deepEqual(h.read('A'),[ite(1,true,3,['autre'])]);});
test('retirer cochés: préserver recochages non vus, lignes décochées et ajoutées',()=>{const h=harness([ite(1,true),ite(2,false),ite(3,true)]);h.external('A',[ite(1,false),ite(2,true),ite(3,true),ite(4,true)]);h.mutate('clearChecked');assert.deepEqual(h.read('A'),[ite(1,false),ite(2,true),ite(4,true)]);});
test('retirer cochés normal',()=>{const h=harness([ite(1,true),ite(2)]);h.mutate('clearChecked');assert.deepEqual(h.read('A'),[ite(2)]);});
test('vider: liste affichée différente, ne rien effacer puis nouvelle décision',()=>{const h=harness();h.external('A',[ite(1),ite(2)]);h.mutate('clearAll');assert.deepEqual(h.read('A'),[ite(1),ite(2)]);assert.equal(h.writes.length,0);assert.equal(h.view().items.length,2);h.mutate('clearAll');assert.deepEqual(h.read('A'),[]);});
test('vider: quantité ou coche modifiée sous mêmes clés, ne rien effacer',()=>{const h=harness();h.external('A',[ite(1,true,5)]);h.mutate('clearAll');assert.deepEqual(h.read('A'),[ite(1,true,5)]);assert.equal(h.writes.length,0);});
test('vider: liste exacte non vide',()=>{const h=harness();h.mutate('clearAll');assert.deepEqual(h.read('A'),[]);assert.equal(h.writes.length,1);});
for(const method of [...methods,'clearChecked','clearAll']) test(`${method}: donnée devenue illisible, ne jamais réécrire`,()=>{const h=harness([ite(1,true)]);h.raw('A','{illisible');h.mutate(method,'id:1',7);assert.equal(h.values.get(key('A')),'{illisible');assert.equal(h.writes.length,0);});
for (const invalid of ['null','[null]','[{"key":"id:1"}]',JSON.stringify([ite(1),ite(1)])]) test(`liste invalide ${invalid.slice(0,22)} conservée`,()=>{const h=harness();h.raw('A',invalid);h.mutate('clearAll');assert.equal(h.values.get(key('A')),invalid);assert.equal(h.writes.length,0);});
test('échec de lecture temporaire: aucun overwrite',()=>{const h=harness();h.failRead(true);h.mutate('toggleItem','id:1');assert.deepEqual(h.read('A'),[ite(1)]);assert.equal(h.writes.length,0);h.failRead(false);h.notify();assert.deepEqual(h.view().items,[ite(1)]);});
test('A→B: vue du profil B dès le commit (avant effet passif), écriture B seulement',()=>{const h=harness([ite(1)],[ite(2)]);const b=h.render('B',false);assert.deepEqual(b.items,[ite(2)]);b.toggleItem('id:2');assert.deepEqual(h.read('A'),[ite(1)]);assert.deepEqual(h.read('B'),[ite(2,true)]);});
test('A→B→A: anciens callbacks A/B et démontage ne mutent aucun profil',()=>{const h=harness([ite(1)],[ite(2)]);const a=h.view();const b=h.render('B');h.render('A');a.clearAll();b.clearAll();assert.equal(h.writes.length,0);const active=h.view();h.unmount();active.toggleItem('id:1');assert.equal(h.writes.length,0);});
test('événement stockage retardé et remplacement global (key null)',()=>{const h=harness();h.external('A',[ite(2)]);h.storageEvent('A');assert.deepEqual(h.view().items,[ite(2)]);h.external('A',[]);h.storageEvent(null);assert.deepEqual(h.view().items,[]);});
test('ajout existant, panier et prix restent fonctionnels',()=>{const h=harness();h.mod.addItemsToShoppingList('A',[{itemId:1,name:'Objet 1',qty:4},{itemId:2,name:'Objet 2',qty:3}],'recette');h.render();assert.equal(h.view().pendingCount,2);h.mutate('setPrice',h.view().items[0],10);assert.equal(h.view().totalRemainingKamas,60);h.mutate('toggleItem','id:1');assert.equal(h.view().pendingCount,1);assert.equal(h.view().totalRemainingKamas,0);assert.deepEqual(JSON.parse(h.values.get(priceKey)),{'1':10});});

