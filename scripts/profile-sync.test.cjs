// Tests du hook exact, ordonnanceur React contrôlé et stockage fictif partagé.
// Aucun accès au vrai stockage de DODEX, au jeu ou au réseau.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(process.env.PROFILE_SYNC_SOURCE || path.join(__dirname, '../src/hooks/useAppState.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, reportDiagnostics: true });
assert.equal(compiled.diagnostics.filter(d => d.category === ts.DiagnosticCategory.Error).length, 0);
const keys = { profiles:'profiles-test', activeProfile:'active-test', settings:'settings-test', customGuides:'guides-test' };
const profile = id => ({id, name:id, classId:8, gender:'male', server:'fictif', level:1, dofusWindowTitle:'', completedQuestIds:[], completedStepIds:[], pinnedQuestIds:[], activeRoadmapId:'synthetic', notes:'', createdAt:1});
const equalDeps = (a,b) => a && b && a.length === b.length && a.every((v,i)=>Object.is(v,b[i]));
function harness(initial=[profile('A'),profile('B')]) {
  const values = new Map([[keys.profiles,JSON.stringify(initial)],[keys.activeProfile,'A']]);
  const writes=[], forgotten=[], listeners=new Set(), instances=[];
  let running=null, failWrite=false;
  const storage = {
    getItem:k=>values.get(k)??null,
    setItem(k,v) { if (failWrite&&k===keys.profiles) throw Error('quota'); writes.push(k); values.set(k,String(v)); }
  };
  const window = { addEventListener:(name,fn)=>{if(name==='storage')listeners.add(fn)}, removeEventListener:(name,fn)=>listeners.delete(fn) };
  const document = { documentElement:{style:{setProperty(){},removeProperty(){}}} };
  const slot = () => { const i=running.index++; return running.hooks[i]??(running.hooks[i]={}); };
  const react = {
    useState(initial) { const i=running, h=slot(); if (!('value'in h))h.value=typeof initial==='function'?initial():initial; return [h.value,v=>{const next=typeof v==='function'?v(h.value):v;if(!Object.is(next,h.value)){h.value=next;i.dirty=true;}}]; },
    useRef(initial) { const h=slot();return h.ref??(h.ref={current:initial}); },
    useMemo(fn,deps) { const h=slot();if(!equalDeps(h.deps,deps)){h.value=fn();h.deps=deps;}return h.value; },
    useLayoutEffect(fn,deps) { effect(fn,deps,'layout'); },
    useEffect(fn,deps) { effect(fn,deps,'passive'); }
  };
  function effect(fn,deps,type) { const h=slot();if(!equalDeps(h.deps,deps)){h.deps=deps;running[type].push(()=>{h.cleanup?.();h.cleanup=fn();});} }
  const settings={themePreset:'t',accentColor:'#5B6CFF',secondaryColor:'#3CE3E8',surfaceOpacity:1,uiScale:1};
  const mod={exports:{}};
  const requireLocal=name=>{
    if(name==='react')return react;
    if(name==='../data/themes')return {DEFAULT_SETTINGS:settings,getThemePreset:()=>({id:'t',accent:settings.accentColor,secondary:settings.secondaryColor})};
    if(name==='../services/apiKeys')return {readApiKeys:()=>({})};
    if(name==='../services/backup')return {STATE_KEYS:keys};
    if(name==='../services/undo')return {forgetQuests:(id,ids)=>forgotten.push([id,ids])};
    throw Error('Unexpected dependency '+name);
  };
  new Function('require','exports','module','localStorage','document','window',compiled.outputText)(requireLocal,mod.exports,mod,storage,document,window);
  const {useAppState}=mod.exports;
  function flush() {
    for(let n=0;n<40;n++) {
      const changed=instances.filter(i=>i.dirty&&!i.closed);
      if(!changed.length)return;
      for(const i of changed){i.index=0;i.layout=[];i.passive=[];i.dirty=false;running=i;i.view=useAppState();running=null;}
      for(const i of changed)for(const run of i.layout)run();
      for(const i of changed)for(const run of i.passive)run();
    }
    throw Error('Excess renders');
  }
  function mount(){const i={dirty:true,hooks:[]}; instances.push(i); flush();return i;}
  function unmount(i){i.closed=true;for(const h of i.hooks)h.cleanup?.();}
  const disk=()=>JSON.parse(values.get(keys.profiles));
  const remote=p=>values.set(keys.profiles,JSON.stringify(p));
  const event=(key,newValue)=>{for(const cb of [...listeners])cb({key,newValue});flush();};
  const count=()=>writes.filter(k=>k===keys.profiles||k===keys.activeProfile).length;
  return {mount,unmount,flush,disk,remote,event,count,values,forgotten,fail:()=>{failWrite=true;}};
}
test('notification de la même fenêtre: une deuxième instance reçoit la mise à jour sans seconde persistance',()=>{
  const h=harness(),a=h.mount(),b=h.mount(),n=h.count();
  a.view.updateProfile('A',{notes:'test'});h.flush();assert.equal(b.view.activeProfile.notes,'test');assert.equal(h.count(),n+1);
});
test('sélection de la même fenêtre: les deux instances affichent B une seule écriture',()=>{
  const h=harness(),a=h.mount(),b=h.mount(),n=h.count();
  a.view.setActiveProfileId('B');h.flush();assert.equal(a.view.activeProfile.id,'B');assert.equal(b.view.activeProfile.id,'B');assert.equal(h.count(),n+1);
});
test('A→B→A: un ancien callback ne coche pas le nouveau A mais un geste courant le peut',()=>{
  const h=harness(),a=h.mount();const old=a.view.toggleQuestCompleted;
  a.view.setActiveProfileId('B');h.flush();a.view.setActiveProfileId('A');h.flush();const n=h.count();
  old(12);h.flush();assert.deepEqual(h.disk()[0].completedQuestIds,[]);assert.equal(h.count(),n);
  a.view.toggleQuestCompleted(12);h.flush();assert.deepEqual(h.disk()[0].completedQuestIds,[12]);
});
test('callback après démontage n’écrit pas',()=>{
  const h=harness(),a=h.mount();const old=a.view.toggleStepCompleted;h.unmount(a);const n=h.count();old('s');assert.equal(h.count(),n);
});
test('évènement ancien: relire le disque et ne rien y réécrire',()=>{
  const h=harness(),a=h.mount();const old=JSON.stringify(h.disk());h.remote([{...profile('A'),completedQuestIds:[99]},profile('B')]);const n=h.count();
  h.event(keys.profiles,old);assert.deepEqual(a.view.activeProfile.completedQuestIds,[99]);assert.equal(h.count(),n);
});
test('ancien événement de sélection: lire le choix réellement persistant',()=>{
  const h=harness(),a=h.mount();h.values.set(keys.activeProfile,'B');const n=h.count();h.event(keys.activeProfile,'A');
  assert.equal(a.view.activeProfile.id,'B');assert.equal(h.count(),n);
});
test('geste avant événement: préserve ajout de profil et quête externe',()=>{
  const h=harness(),a=h.mount();h.remote([{...profile('A'),completedQuestIds:[3]},profile('B'),profile('C')]);
  a.view.toggleQuestCompleted(7);h.flush();assert.deepEqual(h.disk().map(p=>p.id),['A','B','C']);assert.deepEqual(h.disk()[0].completedQuestIds,[3,7]);
});
test('geste devant A, choix disque B non encore notifié: jamais de mutation vers B',()=>{
  const h=harness(),a=h.mount();h.values.set(keys.activeProfile,'B');a.view.togglePinnedQuest(8);h.flush();assert.deepEqual(h.disk()[0].pinnedQuestIds,[8]);assert.deepEqual(h.disk()[1].pinnedQuestIds,[]);assert.equal(h.values.get(keys.activeProfile),'B');
});
test('désir affiché vrai déjà atteint ne se retourne pas et ne crée pas de deuxième oubli',()=>{
  const h=harness(),a=h.mount();h.remote([{...profile('A'),completedQuestIds:[6]},profile('B')]);const n=h.count();a.view.toggleQuestCompleted(6);h.flush();
  assert.deepEqual(h.disk()[0].completedQuestIds,[6]);assert.deepEqual(h.forgotten,[]);assert.equal(h.count(),n);
});
test('profil supprimé entre clic et stockage: ne pas ressusciter ni perdre B',()=>{
  const h=harness(),a=h.mount();h.remote([profile('B')]);const n=h.count();a.view.toggleStepCompleted('s');h.flush();assert.deepEqual(h.disk().map(p=>p.id),['B']);assert.equal(h.count(),n);
});
test('stockage corrompu: action et notification ne l’écrasent pas',()=>{
  const h=harness(),a=h.mount();const n=h.count();h.values.set(keys.profiles,'{invalid');h.event(keys.profiles,'[]');a.view.updateProfile('A',{notes:'non'});h.flush();assert.equal(h.values.get(keys.profiles),'{invalid');assert.equal(h.count(),n);
});
test('écriture quota refusée: pas de notification mensongère ni nouvel état',()=>{
  const h=harness(),a=h.mount(),b=h.mount(),n=h.count();h.fail();
  assert.equal(a.view.updateProfile('A',{notes:'non'}),false);h.flush();assert.equal(b.view.activeProfile.notes,'');assert.equal(h.count(),n);
});
test('intention fonctionnelle vise la valeur fraîche et conserve autres champs',()=>{
  const h=harness(),a=h.mount();h.remote([{...profile('A'),notes:'autre fenêtre',completedStepIds:['old']},profile('B')]);a.view.updateProfile('A',p=>({completedStepIds:[...p.completedStepIds,'new']}));h.flush();
  assert.deepEqual(h.disk()[0].completedStepIds,['old','new']);assert.equal(h.disk()[0].notes,'autre fenêtre');
});

test('retouche de quête réellement tentée mais refusée : invalide seulement la trace touchée sans confirmer la persistance',()=>{
  const h=harness([{...profile('A'),completedQuestIds:[2,3]},profile('B')]),a=h.mount(),b=h.mount(),n=h.count();
  h.fail();a.view.toggleQuestCompleted(2);h.flush();
  assert.deepEqual(h.disk()[0].completedQuestIds,[2,3]);assert.deepEqual(a.view.activeProfile.completedQuestIds,[2,3]);
  assert.deepEqual(b.view.activeProfile.completedQuestIds,[2,3]);assert.equal(h.count(),n);assert.deepEqual(h.forgotten,[['A',[2]]]);
});
test('bloc réellement tenté mais refusé : seulement les ids uniques dont l’état disque devait changer',()=>{
  const h=harness([{...profile('A'),completedQuestIds:[2,3]},profile('B')]),a=h.mount(),n=h.count();
  h.fail();a.view.setQuestsCompleted([2,4,2,3],false);h.flush();
  assert.deepEqual(h.disk()[0].completedQuestIds,[2,3]);assert.equal(h.count(),n);assert.deepEqual(h.forgotten,[['A',[2,3]]]);
});
test('bloc invalide : pas de tentative validée ni d’oubli partiel des autres quêtes',()=>{
  const h=harness([{...profile('A'),completedQuestIds:[2,3]},profile('B')]),a=h.mount(),n=h.count();
  a.view.setQuestsCompleted([4,NaN],true);h.flush();
  assert.deepEqual(h.disk()[0].completedQuestIds,[2,3]);assert.equal(h.count(),n);assert.deepEqual(h.forgotten,[]);
});
test('profil disparu ou disque devenu illisible : ne pas toucher à sa trace avant une mutation attestable',()=>{
  for(const broken of ['deleted','invalid']){
    const h=harness([{...profile('A'),completedQuestIds:[2,3]},profile('B')]),a=h.mount(),n=h.count();
    if(broken==='deleted')h.remote([profile('B')]);else h.values.set(keys.profiles,'{invalid');
    a.view.toggleQuestCompleted(2);h.flush();assert.equal(h.count(),n);assert.deepEqual(h.forgotten,[]);
  }
});
test('callback périmé A→B→A et liste déjà conforme : aucune invalidation de trace',()=>{
  const h=harness([{...profile('A'),completedQuestIds:[2,3]},profile('B')]),a=h.mount(),old=a.view.toggleQuestCompleted;
  a.view.setActiveProfileId('B');h.flush();a.view.setActiveProfileId('A');h.flush();const n=h.count();
  old(2);h.flush();a.view.setQuestsCompleted([2,3,2],true);h.flush();assert.equal(h.count(),n);assert.deepEqual(h.forgotten,[]);
});
