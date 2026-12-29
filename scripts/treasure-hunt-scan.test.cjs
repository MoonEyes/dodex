// TSX exact, ordonnanceur React contrôlé et réponses différées entièrement fictives.
// onTravel est un espion inerte ; aucun jeu, IPC, catalogue ou réseau.
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const assert=require('node:assert/strict'),{test}=require('node:test');
const sourcePath=process.env.TREASURE_TEST_SOURCE||path.join(__dirname,'../src/components/TreasureHuntView.tsx');
const built=ts.transpileModule(fs.readFileSync(sourcePath,'utf8'),{fileName:sourcePath,compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
assert.equal(built.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
const jsx=(type,props,key)=>({type,props,key}),fragment=Symbol('fragment'),K='dodex_treasure_hunt_v1';
const same=(a,b)=>a&&b&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
function text(v){if(v==null||typeof v==='boolean')return '';if(Array.isArray(v))return v.map(text).join('');if(typeof v==='object')return text(v.props?.children);return String(v)}
function nodes(v,match,out=[]){if(Array.isArray(v)){for(const n of v)nodes(n,match,out)}else if(v&&typeof v==='object'){if(match(v))out.push(v);nodes(v.props?.children,match,out)}return out}
const delta={6:[0,-1],4:[-1,0],0:[1,0],2:[0,1]};
function response(x,y,d,name,count=1){const [dx,dy]=delta[d];const p={x:x+dx,y:y+dy,distance:1},alt={x:x+2*dx,y:y+2*dy,distance:2};return {x,y,direction:d,clues:count?[{poiId:name.endsWith('A')?1:2,name,...p,allMatches:[p,alt]}]:[],mapsByDistance:count?{1:{x:p.x,y:p.y,poiCount:5},2:{x:alt.x,y:alt.y,poiCount:1}}:{},totalMapsWithClues:count?2:0}}
function harness({compact=false,autoTravel=true}={}){
 const raw=new Map([[K,JSON.stringify({x:10,y:20,direction:6,autoTravel,history:[]})]]),requests=[],travels=[],hooks=[],listeners=new Set();let index=0,dirty=true,layout=[],passive=[],view,firstView,closed=false;
 const storage={getItem:k=>raw.get(k)??null,setItem:(k,v)=>raw.set(k,String(v)),removeItem:k=>raw.delete(k)};
 const window={addEventListener(n,f){if(n==='keydown')listeners.add(f)},removeEventListener(n,f){if(n==='keydown')listeners.delete(f)}};
 const document={activeElement:null,querySelector:s=>s.startsWith('[data-desk-page')?{}:null};
 const take=()=>hooks[index]??(hooks[index]={});const slot=()=>{const h=take();index++;return h};
 function effect(fn,deps,list){const h=slot();if(!same(h.deps,deps)){h.deps=deps;list.push(()=>{h.cleanup?.();h.cleanup=fn()})}}
 function memo(fn,deps){const h=slot();if(!same(h.deps,deps)){h.value=fn();h.deps=deps}return h.value}
 const react={useState(initial){const h=slot();if(!('value'in h))h.value=typeof initial==='function'?initial():initial;return [h.value,v=>{if(closed)return;const next=typeof v==='function'?v(h.value):v;if(!Object.is(next,h.value)){h.value=next;dirty=true}}]},useMemo:memo,useCallback:(fn,deps)=>memo(()=>fn,deps),useRef(initial){const h=slot();return h.ref??(h.ref={current:initial})},useEffect(fn,deps){effect(fn,deps,passive)},useLayoutEffect(fn,deps){effect(fn,deps,layout)}};
 const icon=()=>null,icons=new Proxy({},{get:(_,p)=>p==='__esModule'?false:icon}),mod={exports:{}};
 const req=n=>{if(n==='react')return react;if(n==='react/jsx-runtime')return {jsx,jsxs:jsx,Fragment:fragment};if(n==='lucide-react'||n==='./DofusGlyphs')return icons;if(n==='../data/uiIcons')return {DOFUS_UI_ICONS:{}};if(n==='../data/zaaps')return {findNearestZaap:()=>({zaap:{name:'Zaap fictif',x:0,y:0},distance:1})};if(n==='../services/dofusdb')return {fetchTreasureHuntClues(x,y,d,w){assert.equal(w,1);return new Promise(resolve=>requests.push({x,y,d,resolve}))}};if(n==='./CoordChip')return {CoordChip:icon};assert.fail('Unknown import '+n)};
 new Function('require','exports','module','localStorage','window','document','setTimeout',built.outputText)(req,mod.exports,mod,storage,window,document,()=>0);
 function flush(){let first=true;for(let n=0;dirty&&!closed&&n<60;n++){dirty=false;index=0;layout=[];passive=[];view=mod.exports.TreasureHuntView({compact,onTravel:(...args)=>travels.push(args)});if(first){firstView=view;first=false}for(const f of layout)f();for(const f of passive)f()}assert.ok(!dirty||closed,'render converges')}
 const btn=match=>nodes(view,n=>n.type==='button').find(match),input=()=>nodes(view,n=>n.type==='input'&&String(n.props.placeholder||'').startsWith('Indice vers'))[0];
 const card=name=>nodes(view,n=>n.type==='div'&&n.props.onClick).find(n=>nodes(n,k=>k.type==='span'&&text(k)===name).length);
 const dir=d=>{const names={6:'Haut / Nord',4:'Gauche / Ouest',0:'Droite / Est',2:'Bas / Sud'};const b=btn(n=>String(n.props.title||'').startsWith(names[d]));assert.ok(b);b.props.onClick();flush()};
 const radar=()=>btn(n=>String(n.props.title||'').includes('— +1 map'));
 flush();
 return {requests,travels,disk:()=>JSON.parse(raw.get(K)),body:()=>text(view),first:()=>text(firstView),titles:()=>nodes(view,n=>n.type==='button').map(n=>n.props.title||''),
  async resolve(i,name='Indice fictif A',count=1){const r=requests[i];assert.ok(r);r.resolve(response(r.x,r.y,r.d,name,count));await Promise.resolve();await Promise.resolve();flush()},
  async mismatch(i){const r=requests[i];r.resolve(response(r.x,r.y,6,'Indice fictif A'));await Promise.resolve();await Promise.resolve();flush()},
  dir,keyboard:k=>{for(const cb of [...listeners])cb({key:k,preventDefault(){}});flush()},coord:x=>{const i=nodes(view,n=>n.type==='input'&&n.props['data-hunt-coord'])[0];i.props.onChange({target:{value:String(x)}});flush()},
  query:q=>{input().props.onChange({target:{value:q}});flush()},enter:()=>{input().props.onKeyDown({key:'Enter',preventDefault(){}});flush()},capture:name=>card(name).props.onClick,hover:name=>card(name).props.onMouseEnter(),
  alt:()=>{const b=btn(n=>String(n.props.title||'').startsWith('Autre occurrence'));assert.ok(b);b.props.onClick({stopPropagation(){}});flush()},
  captureAlt:()=>{const b=btn(n=>String(n.props.title||'').startsWith('Autre occurrence'));const f=b.props.onClick;return()=>f({stopPropagation(){}})},
  manual:()=>{radar().props.onClick();flush()},captureRadar:()=>radar().props.onClick,toggleAuto:()=>{btn(n=>text(n).startsWith('Auto-Travel')).props.onClick();flush()},invoke:cb=>{cb();flush()},unmount:()=>{closed=true;for(const h of hooks)h.cleanup?.()}
 };
}
const ready=async h=>{await h.resolve(0);h.query('Indice fictif')};const untouched=h=>{assert.equal(h.travels.length,0);assert.equal(h.disk().history.length,0)};
test('nouvelle direction : premier rendu sans ancien résultat ni invite Entrée',async()=>{const h=harness();await ready(h);h.dir(0);assert.doesNotMatch(h.first(),/Entrée ↵ → \[10, 19\]/);untouched(h)});
test('nouvelle direction en attente : Entrée ne crée ni chemin ni action',async()=>{const h=harness();await ready(h);h.dir(0);h.enter();untouched(h);assert.equal(h.disk().direction,0)});
test('compact en attente : pas d’action d’ancien scan',async()=>{const h=harness({compact:true});await ready(h);h.dir(0);h.enter();untouched(h)});
test('origine modifiée : ancien indice ne peut attribuer une destination',async()=>{const h=harness();await ready(h);h.coord(30);h.enter();untouched(h);assert.equal(h.disk().x,30)});
test('ABA : même tuple mais nouveau scan, aucun ancien choix',async()=>{const h=harness();await ready(h);h.dir(0);h.dir(6);assert.equal(h.requests.length,3);h.enter();untouched(h)});
test('radar du nouveau rayon ne reprend pas les compteurs d’ancien résultat',async()=>{const h=harness();await ready(h);h.dir(0);assert.ok(!h.titles().some(x=>x.includes('(5 indices)')))});
test('ancien callback de carte après résultat B confirmé : aucun effet',async()=>{const h=harness();await ready(h);const old=h.capture('Indice fictif A');h.dir(0);await h.resolve(1,'Indice fictif B');h.invoke(old);untouched(h)});
test('ancienne occurrence alternative après nouveau scan : inerte',async()=>{const h=harness();await ready(h);const old=h.captureAlt();h.dir(0);h.invoke(old);untouched(h)});
test('même tour, deux activations du même choix : un seul jalon',async()=>{const h=harness();await ready(h);const cb=h.capture('Indice fictif A');h.invoke(()=>{cb();cb()});assert.equal(h.travels.length,1);assert.equal(h.disk().history.length,1)});
test('même tour, deux choix différents du même scan : seule la première attribution',async()=>{const h=harness();await ready(h);const a=h.captureAlt(),b=h.capture('Indice fictif A');h.invoke(()=>{a();b()});assert.deepEqual(h.travels,[[10,18,'Indice fictif A']]);assert.equal(h.disk().history.length,1)});
test('OFF : pas de jalon obsolète même sans action externe',async()=>{const h=harness({autoTravel:false});await ready(h);h.dir(0);h.enter();untouched(h)});
test('ancien callback avant passage OFF : jamais d’action du mode ancien',async()=>{const h=harness();await ready(h);const old=h.capture('Indice fictif A');h.toggleAuto();h.invoke(old);untouched(h)});
test('réponse tardive A ignorée après réception B',async()=>{const h=harness();h.dir(0);await h.resolve(1,'Indice fictif B');await h.resolve(0,'Indice fictif A');h.query('Indice fictif');h.enter();assert.deepEqual(h.travels,[[11,20,'Indice fictif B']])});
test('réponse de mauvais rayon : neutre, aucun ancien résultat utilisable',async()=>{const h=harness();await ready(h);h.dir(0);await h.mismatch(1);assert.match(h.body(),/indisponible|non confirmée/i);h.enter();untouched(h)});
test('réponse vide : aucun indice reçu, pas d’affirmation de disponibilité',async()=>{const h=harness();await h.resolve(0,'Indice fictif A',0);assert.match(h.body(),/Aucun indice reçu/);assert.doesNotMatch(h.body(),/Aucun indice répertorié/);h.enter();untouched(h)});
test('ancien survol ne colore pas le nouveau rayon',async()=>{const h=harness();await ready(h);h.hover('Indice fictif A');h.dir(0);assert.doesNotMatch(h.body(),/\+1 \[11,20\]/)});
test('radar manuel du rayon courant reste utilisable même en attente',async()=>{const h=harness();await ready(h);h.dir(0);h.manual();assert.deepEqual(h.travels,[[11,20,'Est +1']]);assert.equal(h.disk().history.length,0)});
test('ancien bouton radar après commit d’autre direction : inerte',async()=>{const h=harness();await ready(h);const old=h.captureRadar();h.dir(0);h.invoke(old);untouched(h)});
test('résultat valide du rayon courant : Entrée garde le comportement existant',async()=>{const h=harness();await ready(h);h.enter();assert.deepEqual(h.travels,[[10,19,'Indice fictif A']]);const step=h.disk().history[0];assert.deepEqual([step.fromX,step.fromY,step.toX,step.toY,step.direction,step.distance],[10,20,10,19,6,1])});
test('autre occurrence valide : cible et distance existantes préservées',async()=>{const h=harness();await ready(h);h.alt();assert.deepEqual(h.travels,[[10,18,'Indice fictif A']]);assert.equal(h.disk().history[0].distance,2)});
test('OFF courant : historique normal et aucune action externe',async()=>{const h=harness({autoTravel:false});await ready(h);h.enter();assert.equal(h.travels.length,0);assert.equal(h.disk().history.length,1);assert.equal(h.disk().y,19)});
test('même direction : pas de requête supplémentaire ni perte du résultat',async()=>{const h=harness();await ready(h);h.dir(6);assert.equal(h.requests.length,1);h.enter();assert.deepEqual(h.travels,[[10,19,'Indice fictif A']])});
test('direction clavier déclenche la nouvelle identité',async()=>{const h=harness();await ready(h);h.keyboard('ArrowRight');h.enter();untouched(h);assert.equal(h.requests.length,2)});
test('saisie coordonnée partielle sans nouvel état conserve le résultat actuel',async()=>{const h=harness();await ready(h);h.coord('-');assert.equal(h.requests.length,1);h.enter();assert.deepEqual(h.travels,[[10,19,'Indice fictif A']])});
test('aucun résultat pendant chargement initial : Entrée inerte',()=>{const h=harness();h.query('Indice fictif');h.enter();untouched(h)});
