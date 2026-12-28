// TSX exact, ordonnanceur de hooks/identités contrôlé et catalogue entièrement fictif.
// Aucun accès au stockage réel, au jeu ou à un service externe.
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const assert=require('node:assert/strict'),{test}=require('node:test');
const sourcePath=process.env.WANTED_TEST_SOURCE||path.join(__dirname,'../src/components/WantedJobsView.tsx');
const compiled=ts.transpileModule(fs.readFileSync(sourcePath,'utf8'),{fileName:sourcePath,compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
assert.equal(compiled.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
const key=id=>'dodex_wanted_captured_'+id, profile=id=>({id,name:'Fictif '+id});
const catalogue=['x','y','z','t'].map((id,i)=>({id,name:'Cible fictive '+id,region:'Région fictive',subarea:'Secteur fictif',level:i+1,doplons:10*(i+1),tip:'Fictif',spawnCoord:{x:0,y:0},questCoord:{x:0,y:0,npc:'Fictif'}}));
const jsx=(type,props,key)=>({type,props,key});const fragment=Symbol('fragment');
const same=(a,b)=>a&&b&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
function text(v){if(v==null||typeof v==='boolean')return '';if(Array.isArray(v))return v.map(text).join('');if(typeof v==='object')return text(v.props?.children);return String(v)}
function nodes(v,match,out=[]){if(Array.isArray(v)){for(const n of v)nodes(n,match,out)}else if(v&&typeof v==='object'){if(match(v))out.push(v);nodes(v.props?.children,match,out)}return out}
function harness(initial={A:['x'],B:['y']}){
 const raw=new Map(Object.entries(initial).map(([id,v])=>[key(id),typeof v==='string'?v:JSON.stringify(v)])),writes=[],roots=[],listeners=new Set();
 let current=null,dirty=false,layout=[],passive=[],denyRead=false,denyWrite=false;
 const storage={getItem(k){if(denyRead)throw Error('lecture fictive');return raw.get(k)??null},setItem(k,v){if(denyWrite)throw Error('quota fictif');writes.push(k);raw.set(k,String(v));}};
 const window={addEventListener(n,f){if(n==='storage')listeners.add(f)},removeEventListener(n,f){if(n==='storage')listeners.delete(f)}};
 const slot=()=>{const i=current.index++;return current.hooks[i]??(current.hooks[i]={})};
 function effect(fn,deps,list){const h=slot();if(!same(h.deps,deps)){h.deps=deps;list.push(()=>{h.cleanup?.();h.cleanup=fn()})}}
 const react={
  useState(initial){const i=current,h=slot();if(!('value'in h))h.value=typeof initial==='function'?initial():initial;return [h.value,v=>{if(i.closed)return;const next=typeof v==='function'?v(h.value):v;if(!Object.is(next,h.value)){h.value=next;dirty=true}}]},
  useRef(initial){const h=slot();return h.ref??(h.ref={current:initial})},useMemo(fn,deps){const h=slot();if(!same(h.deps,deps)){h.value=fn();h.deps=deps}return h.value},
  useLayoutEffect(fn,deps){effect(fn,deps,layout)},useEffect(fn,deps){effect(fn,deps,passive)}
 };
 const icon=()=>null,icons=new Proxy({},{get:(_,p)=>p==='__esModule'?false:icon}),mod={exports:{}};
 const req=n=>{if(n==='react')return react;if(n==='react/jsx-runtime')return {jsx,jsxs:jsx,Fragment:fragment};if(n==='lucide-react'||n==='./DofusGlyphs')return icons;if(n==='./EclipseNav')return {FilterGroup:icon,SectionNav:icon,ChoicePanel:icon};if(n==='../data/wantedAndJobs')return {WANTED_MONSTERS:catalogue,RUNE_WEIGHT_MAP:{}};if(n==='../data/uiIcons')return {DOFUS_UI_ICONS:{}};if(n==='../services/dofusdb')return {searchEquipmentItems(){assert.fail('service interdit')}};if(n==='./CoordChip')return {CoordChip:icon};assert.fail('Unknown import '+n)};
 new Function('require','exports','module','localStorage','window',compiled.outputText)(req,mod.exports,mod,storage,window);
 const Component=mod.exports.WantedJobsView;
 function flush(){for(let n=0;dirty&&n<60;n++){dirty=false;layout=[];passive=[];for(const r of roots.filter(x=>!x.closed)){current=r;r.index=0;r.view=Component({profile:profile(r.id),onTravel:()=>assert.fail('travel')});if(r.readFirstCommit){r.firstCommit=r.view;r.readFirstCommit=false}}current=null;for(const f of layout)f();for(const f of passive)f()}assert.equal(dirty,false,'excess renders')}
 function mount(id){const r={id,hooks:[],index:0,closed:false};roots.push(r);dirty=true;flush();return r}
 function render(r,id){r.id=id;r.readFirstCommit=true;dirty=true;flush()}
 function card(view,id){return nodes(view,n=>n.type==='div'&&String(n.props.className||'').includes('card-lift')).find(n=>text(n).includes('Cible fictive '+id))}
 function button(view,id){return nodes(card(view,id),n=>n.type==='button')[0]}
 function click(r,id){const b=button(r.view,id);assert.ok(b);if(!b.props.disabled)b.props.onClick();flush()}
 function missing(r){const box=nodes(r.view,n=>n.type==='input'&&n.props.type==='checkbox')[0];assert.ok(box);box.props.onChange({target:{checked:!box.props.checked}});flush()}
 return {mount,render,click,missing,button:r=>id=>button(r.view,id),status:(r,id)=>text(button(r.view,id)),firstStatus:(r,id)=>text(button(r.firstCommit,id)),text:r=>text(r.view),writes,raw:id=>raw.get(key(id)),disk:id=>JSON.parse(raw.get(key(id))??'null'),remote:(id,v)=>raw.set(key(id),JSON.stringify(v)),remoteRaw:(id,v)=>raw.set(key(id),v),remove:id=>raw.delete(key(id)),event:(id,v)=>{for(const f of [...listeners])f({key:id===null?null:key(id),newValue:JSON.stringify(v)});flush()},denyRead:()=>{denyRead=true},denyWrite:()=>{denyWrite=true},invoke:cb=>{cb();flush()},unmount:r=>{r.closed=true;for(const h of r.hooks)h.cleanup?.();dirty=true;flush()}};
}
const capture=(h,r,id)=>h.button(r)(id).props.onClick;
test('ajout externe puis geste local garde l’ajout',()=>{const h=harness(),r=h.mount('A');h.remote('A',['x','y']);h.click(r,'z');assert.deepEqual(h.disk('A'),['x','y','z'])});
test('suppression externe puis geste local ne ressuscite rien',()=>{const h=harness({A:['x','y']}),r=h.mount('A');h.remote('A',['x']);h.click(r,'z');assert.deepEqual(h.disk('A'),['x','z'])});
test('intention affichée déjà atteinte : aucune écriture ni normalisation du brut',()=>{const h=harness(),r=h.mount('A');h.remoteRaw('A','[ "x", "z", "ancien" ]');h.click(r,'z');assert.equal(h.raw('A'),'[ "x", "z", "ancien" ]');assert.equal(h.writes.length,0);assert.equal(h.status(r,'z'),'Capturé')});
test('désactivation déjà faite ailleurs : ne pas réactiver ni perdre les autres',()=>{const h=harness(),r=h.mount('A');h.remoteRaw('A','[ "y", "ancien" ]');h.click(r,'x');assert.equal(h.raw('A'),'[ "y", "ancien" ]');assert.equal(h.writes.length,0);assert.equal(h.status(r,'y'),'Capturé')});
test('identifiants historiques préservés en ordre et en doublons hors cible',()=>{const h=harness({A:['ancien','x','ancien','x']}),r=h.mount('A');h.click(r,'z');assert.deepEqual(h.disk('A'),['ancien','x','ancien','x','z']);h.click(r,'x');assert.deepEqual(h.disk('A'),['ancien','ancien','z'])});
test('compteur courant unique, pas de 5/4 depuis des inconnus et doublons',()=>{const h=harness({A:['x','x','ancien','introuvable','autre']}),r=h.mount('A');assert.match(h.text(r),/Avis \(1\/4\)/);assert.equal(h.raw('A'),'["x","x","ancien","introuvable","autre"]');assert.equal(h.writes.length,0)});
test('A→B dès le premier rendu : aucun état de A sous B',()=>{const h=harness(),r=h.mount('A');h.render(r,'B');assert.equal(h.firstStatus(r,'x'),'À faire');assert.equal(h.firstStatus(r,'y'),'Capturé');assert.equal(h.writes.length,0)});
test('ancien handler A après commit B n’écrit pas de donnée de B dans A',()=>{const h=harness(),r=h.mount('A'),old=capture(h,r,'z');h.render(r,'B');h.invoke(old);assert.deepEqual(h.disk('A'),['x']);assert.deepEqual(h.disk('B'),['y']);assert.equal(h.writes.length,0)});
test('ABA : ancien handler A ne vise pas le nouveau A',()=>{const h=harness(),r=h.mount('A'),old=capture(h,r,'z');h.render(r,'B');h.render(r,'A');h.invoke(old);assert.deepEqual(h.disk('A'),['x']);assert.equal(h.writes.length,0)});
test('handler après démontage inactif',()=>{const h=harness(),r=h.mount('A'),old=capture(h,r,'z');h.unmount(r);h.invoke(old);assert.equal(h.writes.length,0)});
test('montage absent et changement de profil sans écriture',()=>{const h=harness({}),r=h.mount('A');h.render(r,'B');assert.equal(h.status(r,'x'),'À faire');assert.equal(h.raw('A'),undefined);assert.equal(h.raw('B'),undefined);assert.equal(h.writes.length,0)});
test('événement ancien : relire disque courant sans persister la notification',()=>{const h=harness(),r=h.mount('A');h.remote('A',['z']);h.event('A',['y']);assert.equal(h.status(r,'z'),'Capturé');assert.equal(h.status(r,'y'),'À faire');assert.equal(h.writes.length,0)});
test('clear event : absence réelle sans réécriture automatique',()=>{const h=harness(),r=h.mount('A');h.remove('A');h.event(null,null);assert.equal(h.status(r,'x'),'À faire');assert.equal(h.raw('A'),undefined);assert.equal(h.writes.length,0)});
test('deux instances même clé se notifient sans deuxième écriture',()=>{const h=harness(),a=h.mount('A'),b=h.mount('A');h.click(a,'z');assert.equal(h.status(b,'z'),'Capturé');assert.equal(h.writes.length,1)});
test('deux instances de profils distincts restent isolées',()=>{const h=harness(),a=h.mount('A'),b=h.mount('B');h.click(a,'z');assert.equal(h.status(b,'z'),'À faire');assert.equal(h.status(b,'y'),'Capturé');assert.deepEqual(h.disk('B'),['y']);assert.equal(h.writes.length,1)});
test('deux intentions différentes au même tour gardent les deux',()=>{const h=harness(),r=h.mount('A'),a=capture(h,r,'y'),b=capture(h,r,'z');h.invoke(()=>{a();b()});assert.deepEqual(h.disk('A'),['x','y','z'])});
test('deux activations du même ancien état n’inversent pas le résultat',()=>{const h=harness(),r=h.mount('A'),a=capture(h,r,'z');h.invoke(()=>{a();a()});assert.deepEqual(h.disk('A'),['x','z']);assert.equal(h.writes.length,1)});
for(const raw of ['{illisible','null','"x"','1','["x",1]',''])test('raw invalide : pas de faux zéro ni d’écriture '+JSON.stringify(raw),()=>{const h=harness({A:raw}),r=h.mount('A');assert.match(h.text(r),/Avis \(\?\/4\)/);assert.equal(h.status(r,'x'),'État inconnu');assert.equal(h.button(r)('x').props.disabled,true);h.click(r,'x');assert.equal(h.raw('A'),raw);assert.equal(h.writes.length,0)});
test('corruption après rendu : ancien bouton relit et refuse',()=>{const h=harness(),r=h.mount('A');h.remoteRaw('A','["x",1]');h.click(r,'z');assert.equal(h.raw('A'),'["x",1]');assert.equal(h.writes.length,0);assert.equal(h.status(r,'z'),'État inconnu')});
test('stockage réparé ailleurs : notification restaure le statut sans écrire',()=>{const h=harness({A:'{illisible'}),r=h.mount('A');h.remote('A',['z']);h.event('A',['x']);assert.equal(h.status(r,'z'),'Capturé');assert.equal(h.writes.length,0)});
test('lecture refusée au geste : état inconnu, pas de réécriture',()=>{const h=harness(),r=h.mount('A');h.denyRead();h.click(r,'z');assert.equal(h.raw('A'),'["x"]');assert.equal(h.writes.length,0);assert.equal(h.status(r,'z'),'État inconnu')});
test('écriture refusée : ancien statut persistant et avertissement',()=>{const h=harness(),r=h.mount('A');h.denyWrite();h.click(r,'z');assert.equal(h.status(r,'z'),'À faire');assert.match(h.text(r),/Modification non confirmée/);assert.equal(h.raw('A'),'["x"]');assert.equal(h.writes.length,0)});
test('filtre manquants préservé sur changement de profil et état connu appliqué',()=>{const h=harness(),r=h.mount('A');h.missing(r);assert.equal(h.status(r,'x'),'');h.render(r,'B');assert.equal(h.status(r,'x'),'À faire');assert.equal(h.status(r,'y'),'');assert.equal(h.writes.length,0)});
test('filtre manquants devant état inconnu : pas de classification mensongère',()=>{const h=harness({A:['x'],B:'{bad'}),r=h.mount('A');h.missing(r);h.render(r,'B');assert.equal(h.status(r,'x'),'État inconnu');assert.equal(h.status(r,'y'),'État inconnu');assert.match(h.text(r),/Aucun état de capture n'est confirmé/)});
