'use strict';
// Manual, offline. Run from a checkout of the exact PR or base, with the normal dev dependencies plus happy-dom already available. No network or install is required by this script.
// DODEX_DEPS may point to a compatible, already-populated directory containing node_modules.
// For an isolated comparison this file can also receive exact raw source strings in BENCH_SOURCES.
(async () => {
const {createRequire}=require('node:module'), {resolve,join}=require('node:path'), {readFileSync}=require('node:fs'), {pathToFileURL}=require('node:url'), {createHash}=require('node:crypto'), assert=require('node:assert/strict');
const dep=createRequire(join(resolve(process.env.DODEX_DEPS||'.'),'package.json')); const ts=dep('typescript');
const {Window}=await import(pathToFileURL(dep.resolve('happy-dom')));
const win=new Window({settings:{disableIframePageLoading:true,disableJavaScriptFileLoading:true,disableCSSFileLoading:true,disableJavaScriptEvaluation:true}});
global.window=win; global.document=win.document; Object.defineProperty(global,'navigator',{value:win.navigator,configurable:true});
global.IS_REACT_ACT_ENVIRONMENT=true;
let network=0; const forbid=()=>{network++; throw Error('Network disabled for this fixture')};win.fetch=global.fetch=forbid;
const React=dep('react'), RD=dep('react-dom'), {createRoot}=dep('react-dom/client');assert.equal(React.version,'18.3.1');assert.equal(RD.version,'18.3.1');
const k='dodex_hdv_prices_v1'; const src=typeof BENCH_SOURCES==='undefined'?{candidate:readFileSync('src/components/CraftOverlayModal.tsx','utf8'),service:readFileSync('src/services/shoppingList.ts','utf8')}:BENCH_SOURCES;
function blob(str){return createHash('sha1').update('blob '+Buffer.byteLength(str)+'\0').update(str).digest('hex')}
if (!Object.hasOwn(src,'base') && process.env.DODEX_BASE_COMPONENT) src.base=readFileSync(process.env.DODEX_BASE_COMPONENT,'utf8');
const compile=(s,filename,imp)=>{const a=ts.transpileModule(s,{fileName:filename,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}});assert.equal((a.diagnostics||[]).filter(x=>x.category===ts.DiagnosticCategory.Error).length,0);const mod={exports:{}};new Function('module','exports','require',a.outputText)(mod,mod.exports,imp);return mod.exports;};
const svc=compile(src.service,'shoppingList.ts',key=>{assert.equal(key,'react');return React});
const icon=()=>null; const icons={Copy:icon,Hammer:icon,Package:icon,X:icon,Check:icon,CheckCircle2:icon,Circle:icon,Coins:icon,Loader2:icon,ShoppingBag:icon};
const ingredients=[{id:7,name:'Fictive A',quantity:2},{id:18,name:'Fictive B',quantity:3}];
const record0={ingredients,resultName:'Fictive kit',resultLevel:1};
const fixturesOnly={fetchItemRecipe:async()=>record0,fetchRecipesBatch:async()=>[record0]};
const map={'react':React,'react-dom':RD,'lucide-react':icons,'./DofusGlyphs':icons,'../services/shoppingList':svc,'../services/dofusdb':fixturesOnly};
function scenario(raw,first,second,extras={},mode='single'){return {raw,first,second,extras,mode}}
const cases=[
 scenario(null,0,0),scenario('',0,0),scenario('  ',0,0),scenario('{',0,0),scenario('null',0,0),scenario('false',0,0),scenario('true',0,0),scenario('42',0,0),scenario('"0123456789"',0,0),scenario('[]',0,0),scenario('[0,1,2,3,4,5,6,56]',0,0),
 scenario('{"7":1,"18":2}',1,2),scenario('{"7":-4,"18":3}',0,3),scenario('{"7":"5","18":8}',0,8),scenario('{"7":true,"18":1}',0,1),scenario('{"7":null,"18":2}',0,2),scenario('{"7":[3],"18":3}',0,3),scenario('{"7":{},"18":1}',0,1),scenario('{"7":1e309,"18":2}',0,2),scenario('{"7":-1e309,"18":3}',0,3),scenario('{"7":0.25,"18":0.5}',0.25,0.5),
 scenario('{"07":9,"7":3,"18":0}',3,0,{'07':9}),scenario('{"x":4,"7":-0,"18":1}',0,1,{x:4}),scenario('{"7":6,"18":"0"}',6,0),scenario('{"7":1,"7":"2","18":4}',0,4),scenario('{"7":"bad","7":4}',4,0),
 scenario('{"7":2,"18":4,"additional":"erroneous"}',2,4,{},'full-build'),scenario('{"18":5,"other":2,"ignored":null}',0,5,{other:2},'full-build'),scenario('{"7":3.125,"18":0.75}',3.125,0.75,{},'full-build'),scenario('{"7":"9","18":-8,"more":4}',0,0,{more:4},'full-build')
];
const edit=async(input,v)=>{const set=Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype,'value').set;await React.act(async()=>{set.call(input,String(v));input.dispatchEvent(new win.Event('input',{bubbles:true}));})};
for(const [version,source] of Object.entries(src).filter(([n])=>n!=='service')){
 const {CraftOverlayModal}=compile(source,'CraftOverlayModal.tsx',k=>{assert(Object.hasOwn(map,k),'unexpected import');return map[k]});
 const results=[];for(const [i,c] of cases.entries()){let value=c.raw, writes=0, reads=0, closed=0; const storage={getItem(key){assert.equal(key,k);reads++;return value},setItem(key,v){assert.equal(key,k);writes++;value=String(v)}};
 Object.defineProperty(global,'localStorage',{configurable:true,value:storage});const host=win.document.createElement('main');win.document.body.append(host);const root=createRoot(host);
 const props=c.mode==='single'?{mode:'single',itemId:102,itemName:'Fictive A'}:{mode:'full-build',buildItemIds:[101],buildName:'Fictive B'};
 const mount=()=>React.createElement(CraftOverlayModal,{...props,onClose:()=>closed++}); let phase='';
 try{phase='ouvrir';await React.act(async()=>root.render(mount()));const inp=Array.from(document.querySelectorAll('input[placeholder="0"]'));assert.equal(inp.length,2);
 const [one,two]=c.mode==='single'?inp:[inp[1],inp[0]];assert.equal(one.value,c.first===0?'':String(c.first));assert.equal(two.value,c.second===0?'':String(c.second));
 const total=()=>Array.from(document.querySelectorAll('div.tabular-nums')).find(x=>x.textContent.endsWith('kamas')).textContent.replace(/\s+/g,'');
 assert.equal(total(),(2*c.first+3*c.second).toLocaleString('fr-FR').replace(/\s+/g,'')+'kamas');assert.equal(writes,0);assert.equal(reads,1);
 phase='cocher';const b=Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Fictive A'));await React.act(async()=>b.click());assert(document.body.textContent.includes('1 / 2'));assert.equal(writes,0);
 phase='editer';await edit(one,19);assert.equal(one.value,'19');assert.equal(total(),(38+3*c.second).toLocaleString('fr-FR').replace(/\s+/g,'')+'kamas');assert.equal(writes,1);
 const result=JSON.parse(value);const expected={...c.extras,'7':19}; if(c.second>0||c.raw==='{"07":9,"7":3,"18":0}')expected['18']=c.second;assert.deepEqual(result,expected);
 phase='fermer';await React.act(async()=>win.dispatchEvent(new win.KeyboardEvent('keydown',{key:'Escape'})));assert.equal(closed,1);results.push([i,true]);
 }catch(e){results.push([i,false,phase,String(e.message).slice(0,100)])}finally{await React.act(async()=>root.unmount());host.remove()}
 }
 if(version==='candidate' && (results.some(x=>!x[1]) || network!==0)) process.exitCode=1;
 console.log(JSON.stringify({version,blob:blob(source),service:blob(src.service),total:results.length,passed:results.filter(x=>x[1]).length,fail:results.filter(x=>!x[1]),React:React.version,ts:ts.version,network}));
}
await win.happyDOM.close();
})().catch(e=>{console.error(e);process.exitCode=1;});
