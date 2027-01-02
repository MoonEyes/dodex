// node scripts/check-quest-drawer-receipt.cjs [--source path]
// Manual React 18/HappyDOM fixture: inert child, fictional quests, no real service,
// network, game, Electron or IPC. Dependencies preinstalled; DODEX_DRAWER_TEST_DEPS.
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{createRequire}=require('node:module'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const rootDir=path.resolve(__dirname,'..'),depRoot=path.resolve(process.env.DODEX_DRAWER_TEST_DEPS||rootDir),req=createRequire(path.join(depRoot,'package.json'));
(async()=>{
const sourceFlag=process.argv.indexOf('--source');
assert.ok(sourceFlag<0||process.argv[sourceFlag+1],'--source requires path');
const raw=fs.readFileSync(sourceFlag<0?path.join(rootDir,'src/components/QuestLiveDrawer.tsx'):path.resolve(process.argv[sourceFlag+1]),'utf8');
const {Window}=await import(pathToFileURL(req.resolve('happy-dom')).href);
const w=new Window({url:'http://localhost',settings:{disableJavaScriptFileLoading:true,disableCSSFileLoading:true,disableIframePageLoading:true}});
Object.assign(global,{window:w,document:w.document,HTMLElement:w.HTMLElement,Element:w.Element,Node:w.Node,Event:w.Event,IS_REACT_ACT_ENVIRONMENT:true});let blocked=0;global.fetch=w.fetch=()=>{blocked++;throw Error('network blocked')};
const React=req('react'),{createRoot}=req('react-dom/client'),{act}=React,ts=req('typescript'),glyph=()=>null,silent=()=>{};
let requests=[],loaded=[],follow=[],closed=0,toggles=[],props,root,host,strict=false;
function deferred(id){let resolve,reject;let promise=new Promise((yes,no)=>{resolve=yes;reject=no});return {id,promise,resolve,reject}}
const CUR=new Map([[41,{roadmap:{id:'local-41'},quest:{dofusdbId:41,name:'Local 41'}}],[42,{roadmap:{id:'local-42'},quest:{dofusdbId:42,name:'Local 42'}}]]);
const detail=(id,extra={})=>({id,name:'Fictive '+id,categoryId:id+100,categoryName:'Catégorie '+id,levelMin:id,levelMax:100,isDungeonQuest:id===11,isPartyQuest:id===11,prerequisiteQuestIds:[],steps:[],...extra});
const deps={react:React,'react/jsx-runtime':req('react/jsx-runtime'),'lucide-react':{X:glyph},'./DofusGlyphs':{CheckCircle2:glyph,Circle:glyph,PanelRight:glyph},'../data/uiIcons':{DOFUS_UI_ICONS:{dungeonKey:undefined},getOfficialQuestCategoryIcon:()=>undefined},'../services/questGuideEngine':{findCuratedQuestById:id=>CUR.get(id)},'../services/dofusdb':{fetchQuestById(id){let d=deferred(id);requests.push(d);return d.promise}},'./QuestStepGuidePanel':{QuestStepGuidePanel:p=>React.createElement('button',{'data-fixture':'select',onClick:()=>p.onSelectPrerequisiteQuest(p.questId+1)},'Prérequis fictif')}};
const compiled=ts.transpileModule(raw,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true},reportDiagnostics:true});
assert.ok(!compiled.diagnostics?.some(x=>x.category===ts.DiagnosticCategory.Error),'TS syntax rejected');
const ex={};new Function('require','exports',compiled.outputText)(n=>{assert.ok(Object.hasOwn(deps,n),n);return deps[n]},ex);
const Drawer=ex.QuestLiveDrawer;
const render=async()=>act(async()=>{let el=React.createElement(Drawer,props);root.render(strict?React.createElement(React.StrictMode,null,el):el);await Promise.resolve()});
async function unmount(){if(root){await act(()=>root.unmount());host.remove();root=null}}
async function mount(id,extra={},inStrict=false){await unmount();strict=inStrict;requests=[];loaded=[];follow=[];closed=0;toggles=[];host=document.createElement('div');document.body.append(host);root=createRoot(host);props={questId:id,profile:{id:'fiction'},isCompleted:false,completedStepIds:[],onToggleQuest:id=>toggles.push(id),onToggleStep:silent,onTravel:silent,onAskAi:silent,onOpenExternal:silent,onFollowInHud:x=>follow.push(x),onSelectQuest:id=>{props={...props,questId:id};root.render(React.createElement(Drawer,props))},onClose:()=>closed++,onQuestLoaded:x=>loaded.push(x.id),...extra};await render()}
async function go(id,extra={}){props={...props,...extra,questId:id};await render()}
async function settle(index,value,error=false){assert.ok(requests[index], 'missing request '+index);await act(async()=>{error?requests[index].reject(value):requests[index].resolve(value);await Promise.resolve();await Promise.resolve()})}
const title=()=>host.querySelector('h3')?.textContent;
const button=label=>Array.from(host.querySelectorAll('button')).find(b=>b.textContent.trim()===label);
const hud=()=>button('HUD Compact'),click=async label=>{const b=button(label);assert.ok(b,'missing button '+label);await act(()=>b.click())};
const text=()=>host.textContent;
const pending=id=>{assert.equal(title(),'Chargement de la quête...');assert.ok(text().includes('#'+id));assert.ok(hud()?.disabled);assert.ok(!/Catégorie 11|Niv. 11|Donjon|Groupe/.test(text()),'old badge retained')};
const unavailable=()=>{assert.equal(title(),'Quête indisponible');assert.ok(hud()?.disabled)};
const category=(id,name='Catégorie '+id)=>({kind:'category',categoryId:id+100,categoryName:name,questId:id});
const R=[];async function t(n,fn){try{await fn();R.push([n,true])}catch(e){R.push([n,false,String(e.message).split('\n')[0]])}finally{await unmount()}}
await t('non-curated initial pending cannot follow',async()=>{await mount(11);pending(11);await click('HUD Compact');assert.equal(follow.length,0);assert.equal(closed,0)});
await t('matching loaded quest follows exact category and ID',async()=>{await mount(11);await settle(0,detail(11));assert.equal(title(),'Fictive 11');assert.ok(text().includes('Donjon'));assert.ok(!hud().disabled);await click('HUD Compact');assert.deepEqual(follow,[category(11)]);assert.deepEqual(loaded,[11]);assert.equal(closed,1)});
await t('loaded A then B pending has no stale title or badges',async()=>{await mount(11);await settle(0,detail(11));await go(12);pending(12);assert.deepEqual(loaded,[11])});
await t('loaded A then B pending cannot send wrong A action',async()=>{await mount(11);await settle(0,detail(11));await go(12);await click('HUD Compact');assert.deepEqual(follow,[]);assert.equal(closed,0)});
await t('validation remains the current B even when detail pending',async()=>{await mount(11);await settle(0,detail(11));await go(12);await click('Valider');assert.deepEqual(toggles,[12])});
await t('B matching response enables B exactly',async()=>{await mount(11);await settle(0,detail(11));await go(12);await settle(1,detail(12));assert.equal(title(),'Fictive 12');await click('HUD Compact');assert.deepEqual(follow,[category(12)]);assert.deepEqual(loaded,[11,12])});
await t('B responds with A ID: refuse both display and callback',async()=>{await mount(12);await settle(0,detail(11));unavailable();assert.deepEqual(loaded,[]);await click('HUD Compact');assert.deepEqual(follow,[])});
await t('B responds missing object: unavailable and no action',async()=>{await mount(12);await settle(0,null);unavailable();assert.deepEqual(loaded,[])});
await t('B rejects: unavailable and no action',async()=>{await mount(12);await settle(0,Error('fiction'),true);unavailable();assert.deepEqual(loaded,[])});
await t('A loaded then B rejection retains no A title or badges',async()=>{await mount(11);await settle(0,detail(11));await go(12);await settle(1,Error('fiction'),true);unavailable();assert.ok(!text().includes('Donjon'));assert.deepEqual(loaded,[11])});
await t('A pending then B success then A late is ignored',async()=>{await mount(11);await go(12);await settle(1,detail(12));await settle(0,detail(11));assert.equal(title(),'Fictive 12');assert.deepEqual(loaded,[12])});
await t('A rejects late after B match',async()=>{await mount(11);await go(12);await settle(1,detail(12));await settle(0,Error('old'),true);assert.equal(title(),'Fictive 12');assert.deepEqual(loaded,[12])});
await t('A→B→A: old A and B late are not current visit',async()=>{await mount(11);await go(12);await go(11);await settle(0,detail(11,{name:'Old A'}));await settle(1,detail(12));pending(11);assert.deepEqual(loaded,[]);await settle(2,detail(11,{name:'New A'}));assert.equal(title(),'New A');assert.deepEqual(loaded,[11])});
await t('A loaded→B pending→A new visit starts unavailable rather than displaying old A',async()=>{await mount(11);await settle(0,detail(11));await go(12);await go(11);pending(11);await settle(2,detail(11,{name:'New A'}));assert.equal(title(),'New A')});
await t('child prerequisite click navigates same mounted drawer safely',async()=>{await mount(11);await settle(0,detail(11));await click('Prérequis fictif');pending(12);assert.deepEqual(requests.map(r=>r.id),[11,12]);await settle(1,detail(12));assert.equal(title(),'Fictive 12')});
await t('unmount before late success ignores parent callback',async()=>{await mount(11);await unmount();await settle(0,detail(11));assert.deepEqual(loaded,[])});
await t('unmount before late reject ignores parent callback',async()=>{await mount(11);await unmount();await settle(0,Error('old'),true);assert.deepEqual(loaded,[])});
await t('same quest with changed notification callback receives latest handler',async()=>{await mount(11);let current=[];await go(11,{onQuestLoaded:q=>current.push(q.id)});assert.equal(requests.length,1);await settle(0,detail(11));assert.deepEqual(loaded,[]);assert.deepEqual(current,[11])});
await t('same quest ordinary rerender retains accepted receipt and no extra requests',async()=>{await mount(11);await settle(0,detail(11));await go(11,{isCompleted:true});assert.equal(title(),'Fictive 11');assert.equal(requests.length,1);assert.ok(button('Terminée'))});
await t('curated current local match is usable before remote detail',async()=>{await mount(41);assert.equal(title(),'Local 41');assert.ok(!hud().disabled);await click('HUD Compact');assert.deepEqual(follow,[{kind:'roadmap',roadmapId:'local-41',questId:41}])});
await t('curated old A then non-curated B disables action',async()=>{await mount(41);await settle(0,detail(41));await go(12);pending(12);await click('HUD Compact');assert.deepEqual(follow,[])});
await t('curated B match follows only B even with old remote A',async()=>{await mount(11);await settle(0,detail(11));await go(42);assert.equal(title(),'Local 42');await click('HUD Compact');assert.deepEqual(follow,[{kind:'roadmap',roadmapId:'local-42',questId:42}])});
await t('curated rejection preserves valid local match',async()=>{await mount(41);await settle(0,Error('fiction'),true);assert.equal(title(),'Local 41');await click('HUD Compact');assert.deepEqual(follow,[{kind:'roadmap',roadmapId:'local-41',questId:41}])});
for(const v of [undefined,0,-1,Infinity,NaN,'123'])await t('invalid category '+String(v)+' cannot follow unverified series',async()=>{await mount(12);await settle(0,detail(12,{categoryId:v}));assert.equal(title(),'Fictive 12');assert.ok(hud().disabled);await click('HUD Compact');assert.deepEqual(follow,[]);assert.equal(closed,0)});
await t('missing optional category name uses correct numeric fallback',async()=>{await mount(12);await settle(0,detail(12,{categoryName:undefined}));await click('HUD Compact');assert.deepEqual(follow,[category(12,'Série #112')])});
await t('without HUD callback no action rendered, validation still current',async()=>{await mount(12,{onFollowInHud:undefined});assert.ok(!hud());await click('Valider');assert.deepEqual(toggles,[12])});
await t('StrictMode does not start superseded pre-commit request twice',async()=>{await mount(12,{},true);assert.equal(requests.length,1);await settle(0,detail(12));assert.deepEqual(loaded,[12])});
await t('parent notification throwing does not erase matching receipt',async()=>{await mount(12,{onQuestLoaded:()=>{throw Error('fiction')}});await settle(0,detail(12));assert.equal(title(),'Fictive 12');assert.ok(!hud().disabled)});
const sha=crypto.createHash('sha1').update('blob '+Buffer.byteLength(raw)+'\0'+raw).digest('hex');
console.log(JSON.stringify({sourceBlob:sha,total:R.length,passed:R.filter(x=>x[1]).length,fail:R.filter(x=>!x[1]),blocked}));if(R.some(x=>!x[1])||blocked)process.exitCode=1;await w.happyDOM.abort();
})().catch(err=>{console.error(err);process.exitCode=1});
