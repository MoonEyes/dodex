// Exécute le TSX exact avec un ordonnanceur de hooks/identités contrôlé.
// Tous les profils, icônes, éléments de guide et valeurs locales sont fictifs.
// Aucun catalogue externe, jeu, réseau ni stockage réel.
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const assert=require('node:assert/strict'),{test}=require('node:test');
const src=fs.readFileSync(process.env.DREAMS_TEST_SOURCE||path.join(__dirname,'../src/components/DreamsView.tsx'),'utf8');
const built=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
assert.equal(built.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
const key=id=>'dodex_dreams_run_'+id;
const profile=id=>({id,name:'Fictif '+id});
const jsx=(type,props,key)=>({type,props,key});
const fragment=Symbol('fragment');
const equalDeps=(a,b)=>a&&b&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
function text(node){if(node==null||typeof node==='boolean')return '';if(Array.isArray(node))return node.map(text).join('');if(typeof node==='object')return text(node.props?.children);return String(node);}
function nodes(node,p,result=[]){if(Array.isArray(node)){for(const n of node)nodes(n,p,result);}else if(node&&typeof node==='object'){if(p(node))result.push(node);nodes(node.props?.children,p,result);}return result;}
function harness(initial={A:{floor:325,reflets:12000},B:{floor:241,reflets:500}}){
 const values=new Map(Object.entries(initial).map(([id,v])=>[key(id),typeof v==='string'?v:JSON.stringify(v)]));
 const writes=[],roots=[],instances=new Map(),storageEvents=new Set();
 let current=null,dirty=false,layout=[],passive=[],failWrite=false,failRead=false;
 const localStorage={getItem(k){if(failRead)throw Error('lecture fictive');return values.get(k)??null;},setItem(k,v){if(failWrite)throw Error('quota fictive');writes.push(k);values.set(k,String(v));}};
 const window={addEventListener(n,f){if(n==='storage')storageEvents.add(f);},removeEventListener(n,f){if(n==='storage')storageEvents.delete(f);}};
 const slot=()=>{const i=current.index++;return current.hooks[i]??(current.hooks[i]={});};
 function effect(fn,deps,list){const h=slot();if(!equalDeps(h.deps,deps)){h.deps=deps;list.push(()=>{h.cleanup?.();h.cleanup=fn();});}}
 const react={
  useState(initial){const i=current,h=slot();if(!('value'in h))h.value=typeof initial==='function'?initial():initial;return [h.value,v=>{if(i.closed)return;const next=typeof v==='function'?v(h.value):v;if(!Object.is(next,h.value)){h.value=next;dirty=true;}}]},
  useRef(initial){const h=slot();return h.ref??(h.ref={current:initial});},
  useMemo(fn,deps){const h=slot();if(!equalDeps(h.deps,deps)){h.value=fn();h.deps=deps;}return h.value;},
  useEffect(fn,deps){effect(fn,deps,passive);},useLayoutEffect(fn,deps){effect(fn,deps,layout);},
 };
 const icon=()=>null,icons=new Proxy({},{get:(_,p)=>p==='__esModule'?false:icon});
 const mod={exports:{}};
 const localRequire=n=>{
  if(n==='react')return react;
  if(n==='react/jsx-runtime')return {jsx,jsxs:jsx,Fragment:fragment};
  if(n==='./EclipseNav')return {SectionNav:({children})=>children,ChoicePanel:icon};
  if(n==='lucide-react'||n==='./DofusGlyphs')return icons;
  if(n==='../data/uiIcons')return {DOFUS_UI_ICONS:new Proxy({},{get:()=>''})};
  if(n==='../data/dreamsData')return {DREAM_MODIFIERS:[],DREAM_BOSS_TIERS:[],DREAM_BONUS_PRIORITIES:{distance:[],melee:[],tank:[]}};
  if(n==='./CoordChip')return {CoordChip:icon};
  assert.fail('Unexpected import '+n);
 };
 new Function('require','exports','module','localStorage','window',built.outputText)(localRequire,mod.exports,mod,localStorage,window);
 const Component=mod.exports.DreamsView;
 function expand(v,p,visited){
  if(v==null||typeof v!=='object')return v;
  if(Array.isArray(v))return v.map((x,i)=>expand(x,p+'/'+i,visited));
  if(v.type===fragment)return expand(v.props.children,p+'/fragment',visited);
  if(typeof v.type==='function'){
   const k=p+':'+String(v.key??'')+':'+v.type.name;
   let inst=instances.get(k);if(!inst){inst={hooks:[],index:0,closed:false};instances.set(k,inst);}
   visited.add(k);const previous=current;current=inst;inst.index=0;const child=v.type(v.props);current=previous;
   return expand(child,p+'/component',visited);
  }
  return {...v,props:{...v.props,children:expand(v.props?.children,p+'/children',visited)}};
 }
 function flush(){
  for(let n=0;dirty&&n<60;n++){
   dirty=false;layout=[];passive=[];const visiting=new Set();
   for(const root of roots.filter(x=>!x.closed)){root.view=expand(jsx(Component,{profile:profile(root.id),onTravel:()=>assert.fail('travel')}),'root'+root.n,visiting);root.commit=text(root.view);}
   for(const [k,i] of [...instances])if(!visiting.has(k)){i.closed=true;for(const h of i.hooks)h.cleanup?.();instances.delete(k);}
   for(const f of layout)f();for(const f of passive)f();
  }
  assert.equal(dirty,false,'excess renders');
 }
 function mount(id){const r={id,n:roots.length};roots.push(r);dirty=true;flush();return r;}
 function render(r,id){r.id=id;dirty=true;flush();}
 function unmount(r){r.closed=true;dirty=true;flush();}
 function btn(r,name){return nodes(r.view,n=>n.type==='button').find(x=>text(x).trim()===name);}
 function input(r){return nodes(r.view,n=>n.type==='input'&&n.props.type==='number')[0];}
 function click(r,name){const b=btn(r,name);assert.ok(b);if(!b.props.disabled)b.props.onClick();flush();}
 function edit(r,value){const i=input(r);assert.ok(i);if(!i.props.disabled)i.props.onChange({target:{value:String(value)}});flush();}
 return {writes,values,mount,render,unmount,click,edit,text:r=>text(r.view),reflets:r=>input(r).props.value,btn,input,
  disk:id=>JSON.parse(values.get(key(id))??'null'),raw:id=>values.get(key(id)),remote:(id,v)=>values.set(key(id),JSON.stringify(v)),remoteRaw:(id,v)=>values.set(key(id),v),
  event(id,v){for(const f of [...storageEvents])f({key:id===null?null:key(id),newValue:JSON.stringify(v)});flush();},
  failWrite(){failWrite=true;},failRead(){failRead=true;},invoke(f){f();flush();},
 };
}
const visible=(h,r,f,ref)=>{assert.match(h.text(r),new RegExp('Étage '+String(f).replace('.','\\.')+'(?:[^0-9]|$)'));assert.equal(h.reflets(r),ref);};
test('bascule A→B : disque B intact et étage B au commit',()=>{const h=harness(),r=h.mount('A');h.render(r,'B');visible(h,r,241,500);assert.deepEqual(h.disk('B'),{floor:241,reflets:500});assert.equal(h.writes.length,0);});
test('bascule A→C absent : 200/0 et aucun enregistrement',()=>{const h=harness(),r=h.mount('A');h.render(r,'C');visible(h,r,200,0);assert.equal(h.raw('C'),undefined);assert.equal(h.writes.length,0);});
test('ABA : ancien handler A ne peut écrire dans le nouveau A',()=>{const h=harness(),r=h.mount('A'),old=h.btn(r,'+1').props.onClick;h.render(r,'B');h.render(r,'A');h.invoke(old);assert.deepEqual(h.disk('A'),{floor:325,reflets:12000});assert.deepEqual(h.disk('B'),{floor:241,reflets:500});assert.equal(h.writes.length,0);});
test('handler d’une instance démontée : aucun enregistrement',()=>{const h=harness(),r=h.mount('A'),old=h.btn(r,'+1').props.onClick;h.unmount(r);const n=h.writes.length;h.invoke(old);assert.equal(h.writes.length,n);});
test('montage état absent ou valide brut : aucune normalisation en stockage',()=>{const h=harness({A:'{ "floor": 220, "reflets": 0, "ext":5 }'}),r=h.mount('A');visible(h,r,220,0);h.render(r,'B');visible(h,r,200,0);assert.equal(h.raw('A'),'{ "floor": 220, "reflets": 0, "ext":5 }');assert.equal(h.raw('B'),undefined);assert.equal(h.writes.length,0);});
test('legacy partiel étage : reflets absent préservé sur une mutation étage',()=>{const h=harness({A:{floor:250}}),r=h.mount('A');visible(h,r,250,0);h.click(r,'+1');assert.deepEqual(h.disk('A'),{floor:251});});
test('legacy partiel reflets : étage absent préservé sur une mutation reflets',()=>{const h=harness({A:{reflets:7}}),r=h.mount('A');visible(h,r,200,7);h.edit(r,8);assert.deepEqual(h.disk('A'),{reflets:8});});
test('floor0 sentinel : visible200, raw0 préservé et delta explicite201',()=>{const h=harness({A:{floor:0,reflets:5}}),r=h.mount('A');visible(h,r,200,5);h.edit(r,6);assert.deepEqual(h.disk('A'),{floor:0,reflets:6});h.click(r,'+1');assert.deepEqual(h.disk('A'),{floor:201,reflets:6});});
test('étage bas/fraction historique visible fidèlement, min200 à la mutation',()=>{const h=harness({A:{floor:150.5,reflets:4.5}}),r=h.mount('A');visible(h,r,150.5,4.5);assert.equal(h.writes.length,0);h.click(r,'-1');visible(h,r,200,4.5);});
test('delta local sur dernier étage disque conserve aussi les reflets distants',()=>{const h=harness(),r=h.mount('A');h.remote('A',{floor:330,reflets:9000});h.click(r,'+1');assert.deepEqual(h.disk('A'),{floor:331,reflets:9000});});
test('édition reflets conserve étage et extensions de la dernière lecture disque',()=>{const h=harness(),r=h.mount('A');h.remote('A',{floor:332,reflets:1,meta:{x:1}});h.edit(r,2.5);assert.deepEqual(h.disk('A'),{floor:332,reflets:2.5,meta:{x:1}});});
test('reflets 0 explicite et min négatif préservé sans faux NaN',()=>{const h=harness(),r=h.mount('A');h.edit(r,-5);visible(h,r,325,0);h.edit(r,2.5);visible(h,r,325,2.5);const n=h.writes.length;h.edit(r,'Infinity');assert.equal(h.writes.length,n);visible(h,r,325,2.5);});
test('deux instances même clé : notification sans seconde persistance',()=>{const h=harness(),a=h.mount('A'),b=h.mount('A');h.click(a,'+1');visible(h,b,326,12000);assert.equal(h.writes.length,1);});
test('deux instances A/B : notification ne change pas B',()=>{const h=harness(),a=h.mount('A'),b=h.mount('B');h.click(a,'+1');visible(h,b,241,500);assert.deepEqual(h.disk('B'),{floor:241,reflets:500});assert.equal(h.writes.length,1);});
test('storage event retardé : lire disque actuel, pas newValue',()=>{const h=harness(),r=h.mount('A');h.remote('A',{floor:335,reflets:8});h.event('A',{floor:100,reflets:2});visible(h,r,335,8);assert.equal(h.writes.length,0);});
test('évènement autre profil : ne réécrit ni run A ni B',()=>{const h=harness(),r=h.mount('A');h.remote('B',{floor:250,reflets:15});h.event('B',{floor:250,reflets:15});visible(h,r,325,12000);assert.equal(h.writes.length,0);});
for(const raw of ['{illisible','null','[]','{"floor":-1}', '{"reflets":"8"}','{"floor":1e309}'])test('raw invalide conservé sans faux défaut '+raw,()=>{const h=harness({A:raw}),r=h.mount('A');assert.equal(h.raw('A'),raw);assert.match(h.text(r),/Étage indisponible/);assert.match(h.text(r),/illisible/);assert.equal(h.input(r).props.value,'');assert.equal(h.btn(r,'+1').props.disabled,true);h.click(r,'+1');assert.equal(h.writes.length,0);});
test('corruption après rendu : ancien bouton relit et refuse',()=>{const h=harness(),r=h.mount('A');h.remoteRaw('A','{illisible');h.click(r,'+1');assert.equal(h.raw('A'),'{illisible');assert.equal(h.writes.length,0);assert.match(h.text(r),/illisible/);});
test('réparation depuis autre fenêtre réactive la vraie valeur',()=>{const h=harness({A:'{illisible'}),r=h.mount('A');h.remote('A',{floor:255,reflets:1});h.event('A',{floor:254,reflets:0});visible(h,r,255,1);assert.equal(h.writes.length,0);});
test('écriture quota refusée : message et état réellement persistant',()=>{const h=harness(),r=h.mount('A');h.failWrite();h.click(r,'+1');visible(h,r,325,12000);assert.match(h.text(r),/Modification non confirmée/);assert.equal(h.writes.length,0);});
test('min étage 200 : décrément ne crée pas une écriture inutile',()=>{const h=harness({A:{floor:200,reflets:0}}),r=h.mount('A');h.click(r,'-1');visible(h,r,200,0);assert.equal(h.writes.length,0);});
