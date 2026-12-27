// Simule une frappe caractère par caractère dans le vrai composant TSX.
// Seulement le dispatcher de hooks et le stockage sont synthétiques : pas de
// navigateur, jeu, réseau ni compte. Les valeurs sont relues après chaque onChange.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const source = fs.readFileSync(path.join(__dirname, '../src/components/PortalsWidget.tsx'), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
const initial = { enutrosor: [-5,-8,64], srambad: [-16,24,42], xelorium:[-21,-33,51], ecaflipus:[10,15,38] };
const key = 'dodex_portals_dakal';
function memory(raw = null, failure = {}) {
  const values = new Map(raw === null ? [] : [[key, raw]]), writes = [], reads = [];
  return { values, writes, reads, failure,
    getItem(k) { reads.push(k); if (failure.read) throw Error('denied'); return values.get(k) ?? null; },
    setItem(k, v) { writes.push([k,v]); if (failure.write) throw Error('quota'); values.set(k,v); },
  };
}
function mount(store, server = 'Dakal') {
  let hooks = [], pos = 0, tree, lastKey, now = 0, timerId = 0;
  const timers = new Map(), effects = new Map();
  const fakeSetTimeout = (fn, ms) => {const id=++timerId;timers.set(id,{fn,at:now+ms});return id;};
  const fakeClearTimeout = id => timers.delete(id);
  function cleanup(){for(const old of effects.values())old.cleanup?.();effects.clear();}
  function wait(ms){const end=now+ms;while(true){const next=[...timers].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;now=next[1].at;timers.delete(next[0]);next[1].fn();render();}now=end;}
  const hookReact = { ...React,
    useState(init) { const i = pos++; if (!(i in hooks)) hooks[i] = typeof init === 'function' ? init() : init;
      return [hooks[i], next => { hooks[i] = typeof next === 'function' ? next(hooks[i]) : next; }]; },
    useRef(init) { const i = pos++; if (!(i in hooks)) hooks[i] = { current:init }; return hooks[i]; },
    useEffect(fn,deps) {const i=pos++;const old=effects.get(i);if(old&&deps.every((v,n)=>Object.is(v,old.deps[n])))return;old?.cleanup?.();effects.set(i,{deps,cleanup:fn()});},
  };
  const mod = { exports: {} };
  new Function('require','exports','module','setTimeout','clearTimeout',code)(name => {
    if (name==='react') return hookReact;
    if (name==='../data/uiIcons') return { DOFUS_UI_ICONS:new Proxy({}, {get:()=>'/private-fixture.png'}) };
    if (name==='./CoordChip') return { CoordChip: function CoordChip() { throw Error('non exécuté'); } };
    return require(name);
  }, mod.exports, mod, fakeSetTimeout, fakeClearTimeout);
  function render() {
    global.localStorage=store;
    const root=mod.exports.PortalsWidget({ server, onTravel(){assert.fail('travel')}, onOpenExternal(){assert.fail('external')} });
    if(root.key!==lastKey){cleanup();hooks=[];lastKey=root.key;}
    pos=0;tree=root.type(root.props);return tree;
  }
  function all(predicate) {
    const found=[];function visit(n){if (Array.isArray(n)) return n.forEach(visit);if (!React.isValidElement(n))return;if(predicate(n))found.push(n);visit(n.props.children);}
    visit(tree);return found;
  }
  function click(predicate) { const n=all(predicate)[0];assert.ok(n,'bouton présent');assert.ok(!n.props.disabled,'bouton actif');n.props.onPointerDown?.({button:0,isPrimary:true});n.props.onClick({detail:1,preventDefault(){},stopPropagation(){}});render(); }
  function action(predicate,event,method='onClick') {const n=all(predicate)[0];assert.ok(n,'bouton présent');n.props[method]?.({preventDefault(){},stopPropagation(){},...event});render();}
  const button = label => n => n.type==='button' && (n.props['aria-label']===label || n.props.children===label);
  const input = title => { const n=all(n=>n.type==='input'&&n.props.title===title)[0];assert.ok(n,`champ ${title}`);return n; };
  function change(title, raw) { input(title).props.onChange({target:{value:raw},currentTarget:{value:raw}});render();assert.equal(String(input(title).props.value),raw,`brouillon ${title} ${JSON.stringify(raw)} conservé`); }
  function edit(index=0){const n=all(n=>n.type==='button'&&n.props.title==='Modifier position & utilisations')[index];assert.ok(n);n.props.onClick();render();}
  function confirm(){click(n=>n.type==='button'&&n.props.children==='Enregistrer');}
  function enter(title){input(title).props.onKeyDown({key:'Enter',preventDefault(){},stopPropagation(){}});render();}
  function text(){const words=[];function visit(n){if(Array.isArray(n))return n.forEach(visit);if(typeof n==='string'||typeof n==='number')words.push(String(n));else if(React.isValidElement(n))visit(n.props.children);}visit(tree);return words.join(' ');}
  render();return { all, button, click, input, edit, change, confirm, enter, text, wait, action,
    switch(next){server=next;render();}, reload(){cleanup();hooks=[];lastKey=undefined;render();} };
}
function value(store,id,field){const raw=store.values.get(key);if(!raw)return initial[id][['x','y','uses'].indexOf(field)];return JSON.parse(raw).find(p=>p.id===id)[field];}
for (const [label,index,title,field,seq,expected] of [
  ['tout sélectionner puis -12',0,'X','x',['-','-1','-12'],-12],
  ['tout sélectionner Suppr puis 42',0,'X','x',['','4','42'],42],
  ['deux retours arrière puis 12',0,'Utilisations restantes','uses',['6','','1','12'],12],
  ['Ecaflipus X positif puis -12',3,'X','x',['-','-1','-12'],-12],
  ['coller entier complet',0,'Y','y',['-12345'],-12345],
]) test(label,()=>{const s=memory(),u=mount(s);u.edit(index);for(const raw of seq)u.change(title,raw);assert.equal(s.writes.length,0);u.confirm();assert.equal(s.writes.length,1);const id=Object.keys(initial)[index];assert.equal(value(s,id,field),expected);assert.equal(String(u.input(title).props.value),seq.at(-1));u.reload();u.edit(index);assert.equal(Number(u.input(title).props.value),expected);});
test('utilisations -3 reste texte invalide, jamais devient 643 ou 3',()=>{const s=memory(),u=mount(s);u.edit();u.change('Utilisations restantes','-');u.change('Utilisations restantes','-3');u.confirm();assert.equal(s.writes.length,0);assert.equal(value(s,'enutrosor','uses'),64);assert.match(u.text(),/entier|invalide/i);});
test('Enter confirme le brouillon entier sans perdre le champ',()=>{const s=memory(),u=mount(s);u.edit();u.change('X','-');u.change('X','-12');u.enter('X');assert.equal(value(s,'enutrosor','x'),-12);assert.equal(String(u.input('X').props.value),'-12');});
test('écriture refusée maintient brouillon et donnée confirmée',()=>{const s=memory(null,{write:true}),u=mount(s);u.edit();u.change('X','-12');u.confirm();assert.equal(value(s,'enutrosor','x'),-5);assert.equal(String(u.input('X').props.value),'-12');assert.match(u.text(),/Enregistrement local impossible/);s.failure.write=false;u.confirm();assert.equal(value(s,'enutrosor','x'),-12);});
test('annuler ne valide pas le texte et réouvre la dernière confirmation',()=>{const s=memory(),u=mount(s);u.edit();u.change('X','-12');u.click(u.button('Annuler'));assert.equal(s.writes.length,0);u.edit();assert.equal(Number(u.input('X').props.value),-5);});
for(const raw of ['[]','null','', '{broken', '[{}]', '[{"x":1.5}]'])test(`récupération explicite conserve ${JSON.stringify(raw)} jusqu’à confirmation`,()=>{const s=memory(raw),u=mount(s);assert.equal(s.values.get(key),raw);assert.equal(s.writes.length,0);const copy=u.all(n=>n.type==='textarea'&&n.props['aria-label']==='Sauvegarde brute des portails')[0];assert.ok(copy&&copy.props.readOnly);assert.equal(copy.props.value,raw);u.click(u.button('Repartir des valeurs initiales'));assert.equal(s.values.get(key),raw);assert.equal(s.writes.length,0);u.wait(750);u.click(u.button('Confirmer la réinitialisation'));assert.equal(s.writes.length,1);assert.equal(value(s,'enutrosor','x'),-5);u.reload();u.edit();assert.equal(Number(u.input('X').props.value),-5);});
test('annulation récupération ne réécrit pas le brut',()=>{const s=memory('[]'),u=mount(s);u.click(u.button('Repartir des valeurs initiales'));u.click(u.button('Annuler'));assert.equal(s.values.get(key),'[]');assert.equal(s.writes.length,0);});
test('lecture interdite permet seulement réessayer, aucun écrasement',()=>{const s=memory('[]',{read:true}),u=mount(s);assert.equal(u.all(u.button('Repartir des valeurs initiales')).length,0);assert.equal(s.writes.length,0);s.failure.read=false;u.click(u.button('Réessayer la lecture'));assert.equal(s.values.get(key),'[]');assert.equal(s.writes.length,0);assert.equal(u.all(u.button('Repartir des valeurs initiales')).length,1);});
test('échec de réinitialisation garde exactement brut, permet réessayer',()=>{const s=memory('[]',{write:true}),u=mount(s);u.click(u.button('Repartir des valeurs initiales'));u.wait(750);u.click(u.button('Confirmer la réinitialisation'));assert.equal(s.values.get(key),'[]');assert.match(u.text(),/impossible/i);s.failure.write=false;u.click(u.button('Repartir des valeurs initiales'));u.wait(750);u.click(u.button('Confirmer la réinitialisation'));assert.equal(value(s,'enutrosor','x'),-5);});
test('changement du brut avant confirmation interdit écrasement',()=>{const s=memory('[]'),u=mount(s);u.click(u.button('Repartir des valeurs initiales'));s.values.set(key,'null');u.wait(750);u.click(u.button('Confirmer la réinitialisation'));assert.equal(s.values.get(key),'null');assert.equal(s.writes.length,0);assert.match(u.text(),/changé|modifi/i);});
test('changement serveur abandonne brouillon et confirmation récupération',()=>{const s=memory(),u=mount(s);u.edit();u.change('X','-12');u.switch('Brial');assert.equal(s.writes.length,0);assert.equal(u.all(n=>n.type==='input').length,0);u.switch('Dakal');u.edit();assert.equal(Number(u.input('X').props.value),-5);assert.equal(s.writes.length,0);});

test('trois champs, un seul commit, aucun partiel si un champ invalide',()=>{const s=memory(),u=mount(s);u.edit();u.change('X','-12');u.change('Y','');u.change('Utilisations restantes','0');u.confirm();assert.equal(s.writes.length,0);u.change('Y','-2');u.confirm();assert.equal(s.writes.length,1);assert.deepEqual(['x','y','uses'].map(f=>value(s,'enutrosor',f)),[-12,-2,0]);u.confirm();assert.equal(s.writes.length,1);});
test('deux confirmations successives gardent la preuve précédente',()=>{const s=memory(),u=mount(s);u.edit();u.change('X','+42');u.confirm();assert.equal(value(s,'enutrosor','x'),42);u.change('Y','-10');u.confirm();assert.equal(s.writes.length,2);assert.equal(value(s,'enutrosor','x'),42);assert.equal(value(s,'enutrosor','y'),-10);});
test('autre écriture pendant édition ne peut être écrasée par une ancienne vue',()=>{const s=memory(),u=mount(s);u.edit();u.change('X','-12');s.values.set(key,'[]');u.confirm();assert.equal(s.writes.length,0);assert.equal(s.values.get(key),'[]');assert.match(u.text(),/sauvegarde a changé/);assert.equal(String(u.input('X').props.value),'-12');});
test('getItem refusé entre l’édition et la confirmation interdit l’écriture',()=>{const s=memory(),u=mount(s);u.edit();u.change('X','-12');s.failure.read=true;u.confirm();assert.equal(s.writes.length,0);assert.equal(String(u.input('X').props.value),'-12');assert.match(u.text(),/Enregistrement local impossible/);s.failure.read=false;u.confirm();assert.equal(value(s,'enutrosor','x'),-12);});
test('getItem refusé entre les deux clics de récupération interdit l’écriture',()=>{const s=memory('[]'),u=mount(s);u.click(u.button('Repartir des valeurs initiales'));s.failure.read=true;u.wait(750);u.click(u.button('Confirmer la réinitialisation'));assert.equal(s.writes.length,0);assert.equal(s.values.get(key),'[]');assert.match(u.text(),/impossible/i);});
test('changement serveur pendant confirmation de récupération ne réinitialise rien',()=>{const s=memory('[]'),u=mount(s);u.click(u.button('Repartir des valeurs initiales'));u.switch('Brial');assert.equal(u.all(u.button('Confirmer la réinitialisation')).length,0);assert.equal(s.writes.length,0);u.switch('Dakal');assert.equal(u.all(u.button('Confirmer la réinitialisation')).length,0);assert.equal(s.values.get(key),'[]');assert.equal(s.writes.length,0);});
test('Escape annule sans sauvegarder ni altérer l’ancienne valeur',()=>{const s=memory(),u=mount(s);u.edit();u.change('X','-12');u.input('X').props.onKeyDown({key:'Escape',preventDefault(){},stopPropagation(){}});u.reload();u.edit();assert.equal(Number(u.input('X').props.value),-5);assert.equal(s.writes.length,0);});
test('deux portails ne partagent pas le brouillon',()=>{const s=memory(),u=mount(s);u.edit(0);u.change('X','-12');const buttons=u.all(n=>n.type==='button'&&n.props.title==='Modifier position & utilisations');assert.ok(buttons.slice(1).every(n=>n.props.disabled));u.click(u.button('Annuler'));u.edit(3);assert.equal(Number(u.input('X').props.value),10);assert.equal(s.writes.length,0);});

// Regression juge 8123653992 : modèle de hit-test du chevauchement constaté
// (pas un moteur de mise en page). Un second clic peut être retargeté au
// nouveau bouton, même sans déplacement de pointeur.
test('double-clic retargeté dans zone commune ne détruit pas le brut',()=>{
  const s=memory('[{"x":1.5}]'),u=mount(s);
  u.click(u.button('Repartir des valeurs initiales'));
  const confirm=u.all(u.button('Confirmer la réinitialisation'))[0];
  if(!confirm.props.disabled)confirm.props.onClick({detail:2,preventDefault(){},stopPropagation(){}});
  assert.equal(s.values.get(key),'[{"x":1.5}]');assert.equal(s.writes.length,0);
});
test('second clic retargeté avec détail 1 avant geste distinct ne détruit pas le brut',()=>{
  const s=memory('[]'),u=mount(s);
  u.click(u.button('Repartir des valeurs initiales'));
  const confirm=u.all(u.button('Confirmer la réinitialisation'))[0];
  if(!confirm.props.disabled)confirm.props.onClick({detail:1,preventDefault(){},stopPropagation(){}});
  assert.equal(s.values.get(key),'[]');assert.equal(s.writes.length,0);
});
test('la ligne déclencheur reste présente et inerte, distincte du panneau de confirmation',()=>{
  const s=memory('[]'),u=mount(s);u.click(u.button('Repartir des valeurs initiales'));
  const trigger=u.all(u.button('Repartir des valeurs initiales'))[0];
  assert.ok(trigger&&trigger.props.disabled,'le déclencheur ne change pas de place vers une action destructive');
  const cancel=u.all(u.button('Annuler'))[0];assert.ok(!cancel.props.autoFocus);
  const calls=[];cancel.ref({focus:options=>calls.push(options)});assert.deepEqual(calls,[{preventScroll:true}]);
  assert.equal(s.writes.length,0);
});

const openReset = u => u.click(u.button('Repartir des valeurs initiales'));
const confirmReset = u => u.button('Confirmer la réinitialisation');
for(const ms of [0,150,500,749])test(`déclenchement retargeté ${ms}ms, aucun écrasement`,()=>{
 const s=memory('[]'),u=mount(s);openReset(u);u.wait(ms);const b=u.all(confirmReset(u))[0];assert.ok(b.props.disabled);u.action(confirmReset(u),{button:0,isPrimary:true},'onPointerDown');u.action(confirmReset(u),{detail:1});assert.equal(s.writes.length,0);assert.equal(s.values.get(key),'[]');
});
test('délai terminé, clic double avec pointerdown neuf ne confirme pas',()=>{
 const s=memory('[]'),u=mount(s);openReset(u);u.wait(750);u.action(confirmReset(u),{button:0,isPrimary:true},'onPointerDown');u.action(confirmReset(u),{detail:2});assert.equal(s.writes.length,0);assert.equal(s.values.get(key),'[]');u.click(confirmReset(u));assert.equal(s.writes.length,1);
});
test('délai terminé, clic sans pointerdown neuf refusé; geste distinct autorisé',()=>{
 const s=memory('[]'),u=mount(s);openReset(u);u.wait(750);u.action(confirmReset(u),{detail:1});assert.equal(s.writes.length,0);u.click(confirmReset(u));assert.equal(s.writes.length,1);
});
test('touch/pointer annulé ou secondaire ne fournit pas un geste distinct',()=>{
 const s=memory('[]'),u=mount(s);openReset(u);u.wait(750);u.action(confirmReset(u),{button:0,isPrimary:true},'onPointerDown');u.action(confirmReset(u),{},'onPointerCancel');u.action(confirmReset(u),{detail:1});u.action(confirmReset(u),{button:2,isPrimary:true},'onPointerDown');u.action(confirmReset(u),{detail:1});assert.equal(s.writes.length,0);u.click(confirmReset(u));assert.equal(s.writes.length,1);
});
for(const keyName of ['Enter',' '])test(`clavier ${keyName} maintenu/repeat, nouveau geste clavier requis`,()=>{
 const s=memory('[]'),u=mount(s);openReset(u);u.wait(750);u.action(confirmReset(u),{key:keyName,repeat:true},'onKeyDown');u.action(confirmReset(u),{detail:0});assert.equal(s.writes.length,0);u.action(confirmReset(u),{key:keyName,repeat:false},'onKeyDown');u.action(confirmReset(u),{detail:0});assert.equal(s.writes.length,1);
});
test('activation lecteur écran detail 0 reste possible après délai',()=>{
 const s=memory('[]'),u=mount(s);openReset(u);u.action(confirmReset(u),{detail:0});assert.equal(s.writes.length,0);u.wait(750);u.action(confirmReset(u),{detail:0});assert.equal(s.writes.length,1);
});
test('annulation puis réarmement exige un nouveau délai, timer ancien ne libère pas',()=>{
 const s=memory('[]'),u=mount(s);openReset(u);u.wait(700);u.click(u.button('Annuler'));openReset(u);u.wait(50);assert.ok(u.all(confirmReset(u))[0].props.disabled);u.wait(699);assert.ok(u.all(confirmReset(u))[0].props.disabled);u.wait(1);u.click(confirmReset(u));assert.equal(s.writes.length,1);
});
test('changement serveur annule timer et état d’armement',()=>{
 const s=memory('[]'),u=mount(s);openReset(u);u.wait(700);u.switch('Brial');u.wait(1000);u.switch('Dakal');assert.equal(u.all(confirmReset(u)).length,0);assert.equal(s.writes.length,0);openReset(u);assert.ok(u.all(confirmReset(u))[0].props.disabled);
});
