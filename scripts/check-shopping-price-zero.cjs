// node scripts/check-shopping-price-zero.cjs [--source path]
// Real shoppingList hook in React 18/HappyDOM, fictional localStorage only.
// Existing dependencies via DODEX_SHOP_TEST_DEPS. No external service or IPC.
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{createRequire}=require('node:module'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const checkout=path.resolve(__dirname,'..'),depRoot=path.resolve(process.env.DODEX_SHOP_TEST_DEPS||checkout),req=createRequire(path.join(depRoot,'package.json'));
(async()=>{
const sourceFlag=process.argv.indexOf('--source');assert.ok(sourceFlag<0||process.argv[sourceFlag+1],'--source requires path');
const raw=fs.readFileSync(sourceFlag<0?path.join(checkout,'src/services/shoppingList.ts'):path.resolve(process.argv[sourceFlag+1]),'utf8');
const {Window}=await import(pathToFileURL(req.resolve('happy-dom')).href),w=new Window({url:'http://localhost',settings:{disableJavaScriptFileLoading:true,disableCSSFileLoading:true,disableIframePageLoading:true}});
Object.assign(global,{window:w,document:w.document,HTMLElement:w.HTMLElement,Element:w.Element,Node:w.Node,Event:w.Event,CustomEvent:w.CustomEvent,StorageEvent:w.StorageEvent,localStorage:w.localStorage,IS_REACT_ACT_ENVIRONMENT:true});let blocked=0;global.fetch=w.fetch=()=>{blocked++;throw Error('network blocked')};
const React=req('react'),{createRoot}=req('react-dom/client'),{act}=React,ts=req('typescript');
const c=ts.transpileModule(raw,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true},reportDiagnostics:true});assert.ok(!c.diagnostics?.some(x=>x.category===ts.DiagnosticCategory.Error));const ex={};new Function('require','exports',c.outputText)(n=>{assert.equal(n,'react');return React},ex);
const P='dodex_hdv_prices_v1',L=id=>'dodex_shopping_list_'+id;
const item=(id,qty=2,checked=false,key='id:'+id)=>({key,itemId:id,name:'Fictive '+id,qty,checked,sources:[]});
const manual=(key,qty=2,checked=false)=>({key,name:'Fictive',qty,checked,sources:[]});
const stored=()=>JSON.parse(localStorage.getItem(P)||'{}');
let mounts=[],current,seq=0;
async function unmountAll(){for(const h of mounts){await act(()=>h.root.unmount());h.host.remove()}mounts=[]}
function prep(rows,ps={},asRaw=false){localStorage.clear();localStorage.setItem(L('fixture'),JSON.stringify(rows));if(ps!==undefined)localStorage.setItem(P,asRaw?ps:JSON.stringify(ps));}
async function mount(profile='fixture'){const h={host:document.createElement('div'),view:null,profile};document.body.append(h.host);h.root=createRoot(h.host);function Demo({profileId}){h.view=ex.useShoppingList(profileId);return React.createElement('output',null,String(h.view.totalRemainingKamas))}h.Demo=Demo;mounts.push(h);await act(()=>h.root.render(React.createElement(Demo,{profileId:profile})));return h}
async function rerender(h,profile){h.profile=profile;await act(()=>h.root.render(React.createElement(h.Demo,{profileId:profile})))}
const check=(h,i,price,sum)=>{assert.equal(h.view.getPrice(h.view.items[i]),price);assert.equal(h.view.totalRemainingKamas,sum);assert.equal(h.host.querySelector('output').textContent,String(sum))};
const save=async(h,i,p)=>act(()=>h.view.setPrice(h.view.items[i],p));
const R=[];async function t(n,fn){try{await fn();R.push([n,true])}catch(e){R.push([n,false,String(e.message).split('\n')[0]])}finally{await unmountAll()}}
for(const [n,p,expected] of [
 ['canonical explicit zero wins existing legacy',{'9':0,'id:9':7},0],
 ['canonical positive wins legacy',{'9':8,'id:9':7},8],
 ['legacy used when canonical absent',{'id:9':7},7],
 ['legacy zero is valid',{'id:9':0},0],
 ['canonical zero wins invalid legacy',{'9':0,'id:9':'7'},0],
 ['canonical negative filtered fallback legacy',{'9':-1,'id:9':7},7],
 ['canonical string filtered fallback legacy',{'9':'0','id:9':7},7],
 ['canonical null filtered fallback legacy',{'9':null,'id:9':7},7],
 ['both invalid return zero',{'9':null,'id:9':'7'},0],
 ['missing both return zero',{},0],
 ['own zero with no alias',{'9':0},0]
]) await t(n,async()=>{prep([item(9)],p);let h=await mount();check(h,0,expected,expected*2);assert.deepEqual(stored(),p)});
for(const key of ['constructor','toString','valueOf','__proto__','hasOwnProperty'])await t('prototype key absent '+key,async()=>{prep([manual(key)],{});let h=await mount();check(h,0,0,0)});
await t('own prototype-named numeric legacy value retained',async()=>{prep([manual('__proto__')],JSON.parse('{"__proto__":9}'));let h=await mount();check(h,0,9,18)});
await t('own constructor price zero retained',async()=>{prep([manual('constructor')],JSON.parse('{"constructor":0}'));let h=await mount();check(h,0,0,0)});
await t('manual free name fallback remains valid',async()=>{prep([manual('name:fictive')],{'name:fictive':12});let h=await mount();check(h,0,12,24)});
await t('canonical zero and independent item sum correctly',async()=>{prep([item(9),item(10,3)],{'9':0,'id:9':7,'10':5});let h=await mount();check(h,0,0,15);check(h,1,5,15)});
await t('checked item ignored even if alias positive',async()=>{prep([item(9,2,true),item(10,3)],{'9':0,'id:9':7,'10':5});let h=await mount();check(h,0,0,15);check(h,1,5,15)});
await t('clear canonical from positive with legacy present',async()=>{prep([item(9)],{'9':11,'id:9':7,'else':3});let h=await mount();check(h,0,11,22);await save(h,0,0);check(h,0,0,0);assert.deepEqual(stored(),{'9':0,'id:9':7,'else':3})});
await t('clear legacy-only writes canonical zero without deleting alias',async()=>{prep([item(9)],{'id:9':7});let h=await mount();check(h,0,7,14);await save(h,0,0);check(h,0,0,0);assert.deepEqual(stored(),{'9':0,'id:9':7})});
await t('reopen after clear still sees canonical zero',async()=>{prep([item(9)],{'id:9':7});let h=await mount();await save(h,0,0);await unmountAll();h=await mount();check(h,0,0,0);assert.equal(stored()['id:9'],7)});
await t('set positive after zero replaces canonical only',async()=>{prep([item(9)],{'9':0,'id:9':7});let h=await mount();await save(h,0,13);check(h,0,13,26);assert.deepEqual(stored(),{'9':13,'id:9':7})});
await t('manual clear preserves manual own key zero',async()=>{prep([manual('name:fictive')],{'name:fictive':8});let h=await mount();await save(h,0,0);check(h,0,0,0);assert.deepEqual(stored(),{'name:fictive':0})});
await t('two mounted hook consumers synchronize canonical zero',async()=>{prep([item(9)],{'id:9':7});let a=await mount(),b=await mount();check(a,0,7,14);check(b,0,7,14);await save(a,0,0);check(a,0,0,0);check(b,0,0,0);assert.equal(stored()['id:9'],7)});
await t('external storage event observes canonical zero and preserves alias',async()=>{prep([item(9)],{'9':9,'id:9':7});let h=await mount();await act(()=>{localStorage.setItem(P,JSON.stringify({'9':0,'id:9':7}));window.dispatchEvent(new w.StorageEvent('storage',{key:P}))});check(h,0,0,0);assert.equal(stored()['id:9'],7)});
await t('price object clear resets safely',async()=>{prep([item(9)],{'9':0,'id:9':7});let h=await mount();await act(()=>{localStorage.removeItem(P);window.dispatchEvent(new w.StorageEvent('storage',{key:P}))});check(h,0,0,0)});
for(const x of ['null','[7]','"bad"','{invalid'])await t('malformed price storage '+x,async()=>{prep([item(9)],x,true);let h=await mount();check(h,0,0,0);assert.equal(localStorage.getItem(P),x)});
await t('canonical huge finite value not artificially capped',async()=>{prep([item(9,1)],{'9':1.7e308,'id:9':7});let h=await mount();check(h,0,1.7e308,1.7e308)});
await t('switch profile old callback cannot mutate prices',async()=>{prep([item(9)],{'9':0,'id:9':7});localStorage.setItem(L('other'),JSON.stringify([item(10)]));let h=await mount();let old=h.view;await rerender(h,'other');await act(()=>old.setPrice(old.items[0],3));assert.deepEqual(stored(),{'9':0,'id:9':7});check(h,0,0,0)});
// An imported snapshot accepts any finite numeric itemId, including zero.
// setPrice uses itemId ?? key; getPrice must use the same domain.
for(const [n,p,expected] of [
 ['id0 explicit canonical zero wins legacy',{'0':0,'id:0':7},0],
 ['id0 positive canonical wins legacy',{'0':4,'id:0':7},4],
 ['id0 canonical absent preserves legacy',{'id:0':7},7],
 ['id0 invalid canonical filtered preserves legacy',{'0':null,'id:0':7},7],
 ['id0 canonical zero no alias',{'0':0},0],
 ['id0 canonical positive no alias',{'0':19},19],
]) await t(n,async()=>{prep([item(0)],p);let h=await mount();check(h,0,expected,expected*2);assert.deepEqual(stored(),p)});
await t('id0 setPrice4 uses canonical immediately and preserves alias',async()=>{prep([item(0)],{'id:0':7,'else':5});let h=await mount();check(h,0,7,14);await save(h,0,4);check(h,0,4,8);assert.deepEqual(stored(),{'0':4,'id:0':7,'else':5})});
await t('id0 setPrice zero then reopen retains canonical zero',async()=>{prep([item(0)],{'id:0':7});let h=await mount();await save(h,0,0);check(h,0,0,0);await unmountAll();h=await mount();check(h,0,0,0);assert.deepEqual(stored(),{'0':0,'id:0':7})});
await t('id0 canonical price independent from id9 canonical zero',async()=>{prep([item(0,3),item(9,2)],{'0':4,'id:0':7,'9':0,'id:9':11});let h=await mount();check(h,0,4,12);check(h,1,0,12)});
await t('negative finite itemId canonical zero wins positive alias',async()=>{prep([item(-2)],{'-2':0,'id:-2':7});let h=await mount();check(h,0,0,0)});
await t('negative finite itemId positive canonical wins alias',async()=>{prep([item(-2)],{'-2':4,'id:-2':7});let h=await mount();check(h,0,4,8)});
await t('manual item without itemId does not use string undefined canonical',async()=>{prep([manual('name:fictive')],{'undefined':99,'name:fictive':5});let h=await mount();check(h,0,5,10)});
const SHA=crypto.createHash('sha1').update('blob '+Buffer.byteLength(raw)+'\0'+raw).digest('hex');
console.log(JSON.stringify({sourceBlob:SHA,total:R.length,passed:R.filter(x=>x[1]).length,fail:R.filter(x=>!x[1]),blocked}));if(R.some(x=>!x[1])||blocked)process.exitCode=1;await w.happyDOM.abort();
})().catch(err=>{console.error(err);process.exitCode=1});
