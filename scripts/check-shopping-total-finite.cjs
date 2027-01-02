// node scripts/check-shopping-total-finite.cjs [--source path]
// React 18/HappyDOM, actual shoppingList.ts and temporary localStorage only.
// Existing local dependencies: DODEX_SHOP_TEST_DEPS. No Electron, DofusDB, IPC.
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{createRequire}=require('node:module'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const checkout=path.resolve(__dirname,'..'),depRoot=path.resolve(process.env.DODEX_SHOP_TEST_DEPS||checkout),req=createRequire(path.join(depRoot,'package.json'));
(async()=>{
const sourceFlag=process.argv.indexOf('--source');assert.ok(sourceFlag<0||process.argv[sourceFlag+1],'--source requires path');
const raw=fs.readFileSync(sourceFlag<0?path.join(checkout,'src/components/ShoppingListPanel.tsx'):path.resolve(process.argv[sourceFlag+1]),'utf8');
const service=fs.readFileSync(path.join(checkout,'src/services/shoppingList.ts'),'utf8');
const {Window}=await import(pathToFileURL(req.resolve('happy-dom')).href),w=new Window({url:'http://localhost',settings:{disableJavaScriptFileLoading:true,disableCSSFileLoading:true,disableIframePageLoading:true}});
Object.assign(global,{window:w,document:w.document,HTMLElement:w.HTMLElement,Element:w.Element,Node:w.Node,Event:w.Event,CustomEvent:w.CustomEvent,localStorage:w.localStorage,IS_REACT_ACT_ENVIRONMENT:true});let blocked=0;global.fetch=w.fetch=()=>{blocked++;throw Error('network blocked')};
const React=req('react'),{createRoot}=req('react-dom/client'),{act}=React,ts=req('typescript'),glyph=()=>null,silent=()=>{};
function mod(s,deps){const c=ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true},reportDiagnostics:true});assert.ok(!c.diagnostics?.some(x=>x.category===ts.DiagnosticCategory.Error));const ex={};new Function('require','exports',c.outputText)(n=>{assert.ok(Object.hasOwn(deps,n),n);return deps[n]},ex);return ex}
const reactDeps={react:React,'react/jsx-runtime':req('react/jsx-runtime')};
const actualService=mod(service,reactDeps);
const panel=mod(raw,{...reactDeps,'lucide-react':{Copy:glyph,Package:glyph,Plus:glyph},'./DofusGlyphs':{Check:glyph,CheckCircle2:glyph,Circle:glyph,Coins:glyph,ShoppingBag:glyph,Trash2:glyph},'./CoordChip':{CoordChip:glyph},'../data/uiIcons':{DOFUS_UI_ICONS:{}},'../services/shoppingList':actualService}).ShoppingListPanel;
let host,root,profile='fiction',seq=0;
const PRICES='dodex_hdv_prices_v1',key=()=> 'dodex_shopping_list_'+profile;
const item=(id,qty=2,checked=false)=>({key:'id:'+id,itemId:id,name:'Fictive '+id,qty,checked,sources:[]});
const prices=()=>JSON.parse(localStorage.getItem(PRICES)||'{}');
const items=()=>JSON.parse(localStorage.getItem(key())||'[]');
async function unmount(){if(root){await act(()=>root.unmount());host.remove();root=null}}
async function mount(rows,ps={},compact=false){await unmount();localStorage.clear();profile='fiction-'+(++seq);localStorage.setItem(key(),JSON.stringify(rows));localStorage.setItem(PRICES,JSON.stringify(ps));host=document.createElement('div');document.body.append(host);root=createRoot(host);await act(()=>root.render(React.createElement(panel,{profileId:profile,compact,onTravel:silent})))}
const warning=()=>Array.from(host.querySelectorAll('[role=status]')).some(x=>x.textContent.includes('Total HDV indisponible'));
const total=v=>{assert.ok(!warning(),'unexpected unavailable total');assert.ok(host.textContent.includes(v.toLocaleString('fr-FR')+' k'),'wrong total');assert.ok(!host.textContent.includes('∞ k'))};
const unavailable=()=>{assert.ok(warning(),'no accessible unavailable total');assert.ok(!host.textContent.includes('∞ k'),'infinite numeric total shown')};
const priceInput=i=>host.querySelectorAll('input[title="Prix unitaire HDV (Kamas)"]')[i];
const nativeValue=Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set;
async function input(el,value,bad=false){assert.ok(el);nativeValue.call(el,value);let original=Object.getOwnPropertyDescriptor(el,'validity');if(bad)Object.defineProperty(el,'validity',{configurable:true,get:()=>({badInput:true})});try{await act(()=>el.dispatchEvent(new w.Event('input',{bubbles:true})))}finally{if(bad){if(original)Object.defineProperty(el,'validity',original);else delete el.validity}}}
const writePrice=(i,v,bad=false)=>input(priceInput(i),v,bad);
const click=async title=>{let b=Array.from(host.querySelectorAll('button')).find(x=>x.title===title);assert.ok(b);await act(()=>b.click())};
const R=[];async function t(n,fn){try{await fn();R.push([n,true])}catch(e){R.push([n,false,String(e.message).split('\n')[0]])}finally{await unmount()}}
await t('ordinary quantity and price display exact total',async()=>{await mount([item(1,2)],{'1':75});total(150)});
await t('sum normal two items',async()=>{await mount([item(1,2),item(2,3)],{'1':75,'2':30});total(240)});
await t('zero price remains no monetary total',async()=>{await mount([item(1,3)],{'1':0});assert.ok(!warning());assert.ok(!host.textContent.includes('0 k'))});
await t('stored finite price times ordinary quantity overflows visibly',async()=>{await mount([item(1,2)],{'1':1.7e308});unavailable();assert.equal(prices()['1'],1.7e308);assert.equal(items()[0].qty,2)});
await t('finite 309-digit decimal input reaches actual localStorage, overflow marked',async()=>{await mount([item(1,2)],{'1':75});await writePrice(0,'17'+'0'.repeat(307));assert.equal(prices()['1'],1.7e308);unavailable()});
await t('overflow recovers through ordinary price edit',async()=>{await mount([item(1,2)],{'1':1.7e308});await writePrice(0,'75');assert.equal(prices()['1'],75);total(150)});
await t('sum overflow without any overflowing individual product',async()=>{await mount([item(1,1),item(2,1)],{'1':1e308,'2':1e308});unavailable()});
await t('finite huge product still renders as finite, no cap',async()=>{await mount([item(1,2)],{'1':1e307});total(2e307);assert.equal(prices()['1'],1e307)});
await t('unchecked overflow then checked item restores normal sum',async()=>{await mount([item(1,2),item(2,3)],{'1':1.7e308,'2':10});unavailable();await click('Marquer en banque / acheté');total(30)});
await t('already checked overflow excluded from remaining cost',async()=>{await mount([item(1,2,true),item(2,3)],{'1':1.7e308,'2':10});total(30)});
await t('compact presentation also has accessible warning',async()=>{await mount([item(1,2)],{'1':1.7e308},true);unavailable()});
await t('manual free-name storage key uses same finite overflow policy',async()=>{await mount([{key:'name:fictive',name:'Fictive',qty:2,checked:false,sources:[]}],{'name:fictive':1.7e308});unavailable()});
await t('explicit zero clears prior price and removes warning',async()=>{await mount([item(1,2)],{'1':1.7e308});await writePrice(0,'0');assert.equal(prices()['1'],0);assert.ok(!warning());assert.ok(!host.textContent.includes('∞ k'))});
await t('deliberately empty price is valid zero',async()=>{await mount([item(1,2)],{'1':120});await writePrice(0,'');assert.equal(prices()['1'],0);assert.ok(!warning())});
await t('negative disallowed price does not overwrite existing',async()=>{await mount([item(1,2)],{'1':120});await writePrice(0,'-1');assert.equal(prices()['1'],120);total(240)});
await t('incomplete-number badInput does not erase existing price',async()=>{await mount([item(1,2)],{'1':120});await writePrice(0,'',true);assert.equal(prices()['1'],120);total(240)});
await t('badInput with otherwise numeric text leaves price unchanged',async()=>{await mount([item(1,2)],{'1':120});await writePrice(0,'50',true);assert.equal(prices()['1'],120);total(240)});
await t('normal decimal preserves existing service rounding',async()=>{await mount([item(1,2)],{'1':100});await writePrice(0,'75.4');assert.equal(prices()['1'],75);total(150)});
await t('normal price edit persists independently for second item',async()=>{await mount([item(1,2),item(2,3)],{'1':75,'2':30});await writePrice(1,'50');assert.deepEqual(prices(),{'1':75,'2':50});total(300)});
await t('malformed stored price is filtered by unchanged service',async()=>{await mount([item(1,2),item(2,3)],{'1':null,'2':5});total(15);assert.equal(prices()['1'],null)});
await t('manual normal quantity enters actual shopping storage',async()=>{await mount([],{});await input(host.querySelector('input[placeholder="Ajouter une ressource…"]'),'Fictive');await input(host.querySelector('input[aria-label="Quantité"]'),'3');await act(()=>host.querySelector('form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true})));assert.equal(items()[0].qty,3);assert.equal(items()[0].name,'Fictive')});
await t('manual quantity badInput preserves prior valid amount',async()=>{await mount([],{});await input(host.querySelector('input[placeholder="Ajouter une ressource…"]'),'Fictive');let q=host.querySelector('input[aria-label="Quantité"]');await input(q,'4');await input(q,'',true);await act(()=>host.querySelector('form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true})));assert.equal(items()[0].qty,4)});
await t('manual blank quantity retains existing default one',async()=>{await mount([],{});await input(host.querySelector('input[placeholder="Ajouter une ressource…"]'),'Fictive');let q=host.querySelector('input[aria-label="Quantité"]');await input(q,'4');await input(q,'');await act(()=>host.querySelector('form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true})));assert.equal(items()[0].qty,1)});
await t('manual form cannot add blank name',async()=>{await mount([],{});await act(()=>host.querySelector('form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true})));assert.equal(items().length,0)});
const sha=s=>crypto.createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0'+s).digest('hex');
console.log(JSON.stringify({sourceBlob:sha(raw),serviceBlob:sha(service),total:R.length,passed:R.filter(x=>x[1]).length,fail:R.filter(x=>!x[1]),blocked}));if(R.some(x=>!x[1])||blocked)process.exitCode=1;await w.happyDOM.abort();
})().catch(err=>{console.error(err);process.exitCode=1});
