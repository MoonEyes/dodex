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
  let hooks = [], pos = 0, tree, lastKey;
  const hookReact = { ...React,
    useState(init) { const i = pos++; if (!(i in hooks)) hooks[i] = typeof init === 'function' ? init() : init;
      return [hooks[i], next => { hooks[i] = typeof next === 'function' ? next(hooks[i]) : next; }]; },
    useRef(init) { const i = pos++; if (!(i in hooks)) hooks[i] = { current:init }; return hooks[i]; },
  };
  const mod = { exports: {} };
  new Function('require','exports','module',code)(name => {
    if (name==='react') return hookReact;
    if (name==='../data/uiIcons') return { DOFUS_UI_ICONS:new Proxy({}, {get:()=>'/private-fixture.png'}) };
    if (name==='./CoordChip') return { CoordChip: function CoordChip() { throw Error('non exécuté'); } };
    return require(name);
  }, mod.exports, mod);
  function render() {
    global.localStorage=store;
    const root=mod.exports.PortalsWidget({ server, onTravel(){assert.fail('travel')}, onOpenExternal(){assert.fail('external')} });
    if(root.key!==lastKey){hooks=[];lastKey=root.key;}
    pos=0;tree=root.type(root.props);return tree;
  }
  function all(predicate) {
    const found=[];function visit(n){if (Array.isArray(n)) return n.forEach(visit);if (!React.isValidElement(n))return;if(predicate(n))found.push(n);visit(n.props.children);}
    visit(tree);return found;
  }
  function click(predicate) { const n=all(predicate)[0];assert.ok(n,'bouton présent');assert.ok(!n.props.disabled,'bouton actif');n.props.onClick();render(); }
  const button = label => n => n.type==='button' && (n.props['aria-label']===label || n.props.children===label);
  const input = title => { const n=all(n=>n.type==='input'&&n.props.title===title)[0];assert.ok(n,`champ ${title}`);return n; };
  function change(title, raw) { input(title).props.onChange({target:{value:raw},currentTarget:{value:raw}});render();assert.equal(String(input(title).props.value),raw,`brouillon ${title} ${JSON.stringify(raw)} conservé`); }
  function edit(index=0){const n=all(n=>n.type==='button'&&n.props.title==='Modifier position & utilisations')[index];assert.ok(n);n.props.onClick();render();}
  function confirm(){click(n=>n.type==='button'&&n.props.children==='Enregistrer');}
  function enter(title){input(title).props.onKeyDown({key:'Enter',preventDefault(){},stopPropagation(){}});render();}
  function text(){const words=[];function visit(n){if(Array.isArray(n))return n.forEach(visit);if(typeof n==='string'||typeof n==='number')words.push(String(n));else if(React.isValidElement(n))visit(n.props.children);}visit(tree);return words.join(' ');}
  render();return { all, button, click, input, edit, change, confirm, enter, text,
    switch(next){server=next;render();}, reload(){hooks=[];lastKey=undefined;render();} };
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
for(const raw of ['[]','null','', '{broken', '[{}]', '[{"x":1.5}]'])test(`récupération explicite conserve ${JSON.stringify(raw)} jusqu’à confirmation`,()=>{const s=memory(raw),u=mount(s);assert.equal(s.values.get(key),raw);assert.equal(s.writes.length,0);const copy=u.all(n=>n.type==='textarea'&&n.props['aria-label']==='Sauvegarde brute des portails')[0];assert.ok(copy&&copy.props.readOnly);assert.equal(copy.props.value,raw);u.click(u.button('Repartir des valeurs initiales'));assert.equal(s.values.get(key),raw);assert.equal(s.writes.length,0);u.click(u.button('Confirmer la réinitialisation'));assert.equal(s.writes.length,1);assert.equal(value(s,'enutrosor','x'),-5);u.reload();u.edit();assert.equal(Number(u.input('X').props.value),-5);});
test('annulation récupération ne réécrit pas le brut',()=>{const s=memory('[]'),u=mount(s);u.click(u.button('Repartir des valeurs initiales'));u.click(u.button('Annuler'));assert.equal(s.values.get(key),'[]');assert.equal(s.writes.length,0);});
test('lecture interdite permet seulement réessayer, aucun écrasement',()=>{const s=memory('[]',{read:true}),u=mount(s);assert.equal(u.all(u.button('Repartir des valeurs initiales')).length,0);assert.equal(s.writes.length,0);s.failure.read=false;u.click(u.button('Réessayer la lecture'));assert.equal(s.values.get(key),'[]');assert.equal(s.writes.length,0);assert.equal(u.all(u.button('Repartir des valeurs initiales')).length,1);});
test('échec de réinitialisation garde exactement brut, permet réessayer',()=>{const s=memory('[]',{write:true}),u=mount(s);u.click(u.button('Repartir des valeurs initiales'));u.click(u.button('Confirmer la réinitialisation'));assert.equal(s.values.get(key),'[]');assert.match(u.text(),/impossible/i);s.failure.write=false;u.click(u.button('Repartir des valeurs initiales'));u.click(u.button('Confirmer la réinitialisation'));assert.equal(value(s,'enutrosor','x'),-5);});
test('changement du brut avant confirmation interdit écrasement',()=>{const s=memory('[]'),u=mount(s);u.click(u.button('Repartir des valeurs initiales'));s.values.set(key,'null');u.click(u.button('Confirmer la réinitialisation'));assert.equal(s.values.get(key),'null');assert.equal(s.writes.length,0);assert.match(u.text(),/changé|modifi/i);});
test('changement serveur abandonne brouillon et confirmation récupération',()=>{const s=memory(),u=mount(s);u.edit();u.change('X','-12');u.switch('Brial');assert.equal(s.writes.length,0);assert.equal(u.all(n=>n.type==='input').length,0);u.switch('Dakal');u.edit();assert.equal(Number(u.input('X').props.value),-5);assert.equal(s.writes.length,0);});

test('trois champs, un seul commit, aucun partiel si un champ invalide',()=>{const s=memory(),u=mount(s);u.edit();u.change('X','-12');u.change('Y','');u.change('Utilisations restantes','0');u.confirm();assert.equal(s.writes.length,0);u.change('Y','-2');u.confirm();assert.equal(s.writes.length,1);assert.deepEqual(['x','y','uses'].map(f=>value(s,'enutrosor',f)),[-12,-2,0]);u.confirm();assert.equal(s.writes.length,1);});
test('deux confirmations successives gardent la preuve précédente',()=>{const s=memory(),u=mount(s);u.edit();u.change('X','+42');u.confirm();assert.equal(value(s,'enutrosor','x'),42);u.change('Y','-10');u.confirm();assert.equal(s.writes.length,2);assert.equal(value(s,'enutrosor','x'),42);assert.equal(value(s,'enutrosor','y'),-10);});
test('autre écriture pendant édition ne peut être écrasée par une ancienne vue',()=>{const s=memory(),u=mount(s);u.edit();u.change('X','-12');s.values.set(key,'[]');u.confirm();assert.equal(s.writes.length,0);assert.equal(s.values.get(key),'[]');assert.match(u.text(),/sauvegarde a changé/);assert.equal(String(u.input('X').props.value),'-12');});
test('getItem refusé entre l’édition et la confirmation interdit l’écriture',()=>{const s=memory(),u=mount(s);u.edit();u.change('X','-12');s.failure.read=true;u.confirm();assert.equal(s.writes.length,0);assert.equal(String(u.input('X').props.value),'-12');assert.match(u.text(),/Enregistrement local impossible/);s.failure.read=false;u.confirm();assert.equal(value(s,'enutrosor','x'),-12);});
test('getItem refusé entre les deux clics de récupération interdit l’écriture',()=>{const s=memory('[]'),u=mount(s);u.click(u.button('Repartir des valeurs initiales'));s.failure.read=true;u.click(u.button('Confirmer la réinitialisation'));assert.equal(s.writes.length,0);assert.equal(s.values.get(key),'[]');assert.match(u.text(),/impossible/i);});
test('changement serveur pendant confirmation de récupération ne réinitialise rien',()=>{const s=memory('[]'),u=mount(s);u.click(u.button('Repartir des valeurs initiales'));u.switch('Brial');assert.equal(u.all(u.button('Confirmer la réinitialisation')).length,0);assert.equal(s.writes.length,0);u.switch('Dakal');assert.equal(u.all(u.button('Confirmer la réinitialisation')).length,0);assert.equal(s.values.get(key),'[]');assert.equal(s.writes.length,0);});
test('Escape annule sans sauvegarder ni altérer l’ancienne valeur',()=>{const s=memory(),u=mount(s);u.edit();u.change('X','-12');u.input('X').props.onKeyDown({key:'Escape',preventDefault(){},stopPropagation(){}});u.reload();u.edit();assert.equal(Number(u.input('X').props.value),-5);assert.equal(s.writes.length,0);});
test('deux portails ne partagent pas le brouillon',()=>{const s=memory(),u=mount(s);u.edit(0);u.change('X','-12');const buttons=u.all(n=>n.type==='button'&&n.props.title==='Modifier position & utilisations');assert.ok(buttons.slice(1).every(n=>n.props.disabled));u.click(u.button('Annuler'));u.edit(3);assert.equal(Number(u.input('X').props.value),10);assert.equal(s.writes.length,0);});
