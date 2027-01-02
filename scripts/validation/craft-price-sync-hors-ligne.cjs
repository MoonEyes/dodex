// Recette manuelle hors ligne du vrai modal et du vrai service panier, sur fixtures.
// node scripts/validation/craft-price-sync-hors-ligne.cjs
// DODEX_TEST_DEPS_ROOT : racine avec React18, ReactDOM, TypeScript et HappyDOM préprovisionnés.
// HappyDOM n'est pas une dépendance du dépôt ; ce banc n'installe rien et n'appelle aucune API.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {createRequire}=require('node:module');
const {pathToFileURL}=require('node:url');
(async()=>{
const depRoot=process.env.DODEX_TEST_DEPS_ROOT||path.resolve(__dirname,'../..');
const deps=createRequire(path.join(depRoot,'package.json'));
const React=deps('react'),rd=deps('react-dom'),{createRoot}=deps('react-dom/client'),ts=deps('typescript'),{Window}=await import(pathToFileURL(deps.resolve('happy-dom')).href),{act}=React;
const root=path.resolve(__dirname,'../..');
const V={ui:fs.readFileSync(path.join(root,'src/components/CraftOverlayModal.tsx'),'utf8'),svc:fs.readFileSync(path.join(root,'src/services/shoppingList.ts'),'utf8')};
const hash=s=>crypto.createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0').update(s).digest('hex');
if(process.env.DODEX_EXPECT_CRAFT_SHA)assert.equal(hash(V.ui),process.env.DODEX_EXPECT_CRAFT_SHA);
if(process.env.DODEX_EXPECT_SHOPPING_SHA)assert.equal(hash(V.svc),process.env.DODEX_EXPECT_SHOPPING_SHA);
console.log('Source modal:',hash(V.ui),'source service:',hash(V.svc));
global.IS_REACT_ACT_ENVIRONMENT=true;
const tick=async()=>{await Promise.resolve();await Promise.resolve();await new Promise(r=>setImmediate(r))};
const def=()=>{let resolve,reject;let promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject}};
const P='fixture-a',Q='fixture-b',key=p=>'dodex_shopping_list_'+p,PK='dodex_hdv_prices_v1',EV='dodex:shopping-list-updated';
const ing=(id,quantity,extra={})=>({id,quantity,name:'Resource '+id,iconUrl:'',...extra});
const recipe=(id,ingredients)=>({resultId:id,resultName:'Recipe '+id,resultLevel:10,jobName:'Fixture',ingredients});
const item=(id,qty,extra={})=>({key:'id:'+id,itemId:id,name:'Stored '+id,qty,sources:['previous'],checked:true,...extra});
const isObj=x=>x!==null&&typeof x==='object';
function compile(src,mods){let js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;let m={exports:{}};new Function('require','exports','module',js)(n=>{if(n in mods)return mods[n];throw Error('unexpected '+n)},m.exports,m);return m.exports}
let e;
const icons=new Proxy({},{get:(_,p)=>p==='__esModule'?false:()=>React.createElement('i',{'data-glyph':String(p)})});
const results=[];
const oldError=console.error;console.error=()=>{};
async function setup(uiSrc,svcSrc,opt={}){
 let blockedNet=0; const win=new Window({url:'https://fiction.invalid/',settings:{disableJavaScriptFileLoading:true,disableCSSFileLoading:true,disableIframePageLoading:true,fetch:{interceptor:{beforeAsyncRequest:async()=>{blockedNet++;throw Error('blocked external request')},beforeSyncRequest:()=>{blockedNet++;throw Error('blocked external request')}}},enableJavaScriptEvaluation:false}});
 Object.assign(global,{window:win,document:win.document,HTMLElement:win.HTMLElement,HTMLInputElement:win.HTMLInputElement,CustomEvent:win.CustomEvent,Event:win.Event,StorageEvent:win.StorageEvent,localStorage:win.localStorage});
 Object.defineProperty(global,'navigator',{value:win.navigator,configurable:true});
 let ls=win.localStorage;
 if(opt.cart!==undefined)ls.setItem(key(P),typeof opt.cart==='string'?opt.cart:JSON.stringify(opt.cart));
 if(opt.other!==undefined)ls.setItem(key(Q),JSON.stringify(opt.other));
 ls.setItem('krosmoguide_active_profile_v1',P);
 if(opt.prices!==undefined)ls.setItem(PK,typeof opt.prices==='string'?opt.prices:JSON.stringify(opt.prices));
 const initial=ls.getItem(key(P)),initialOther=ls.getItem(key(Q));
 let events=[],calls=[],copies=[],net=0,errors=[],writes=[],reads=[],denyRead=false,denyWrite=false;
 // HappyDOM storage is a bound proxy; wrap only the global accessor to record actual writes.
 global.localStorage=new Proxy({}, {get(_,k){if(k==='setItem')return (key,value)=>{writes.push([String(key),String(value)]);if(denyWrite&&key===PK)throw Error('fixture write denied');return ls.setItem(key,value)};if(k==='getItem')return key=>{reads.push(String(key));if(denyRead&&key===PK)throw Error('fixture read denied');return ls.getItem(key)};let v=ls[k];return typeof v==='function'?v.bind(ls):v}});
 win.addEventListener(EV,ev=>events.push(ev.detail));
 Object.defineProperty(win.navigator,'clipboard',{value:{writeText:x=>{copies.push(x);return Promise.resolve()}},configurable:true});
 global.fetch=async()=>{net++;throw Error('unexpected external fetch')};
 let fixtures=opt.fixtures??{1:recipe(1,opt.ingredients??[ing(7,2)])};
 let batch=opt.batch??null;
 const get=async id=>{calls.push(['single',id]);let val=fixtures[id];if(typeof val==='function')return val();return await val};
 const getBatch=async ids=>{calls.push(['batch',...ids]);if(batch!==null){if(typeof batch==='function')return batch(ids);return await batch}return await Promise.all(ids.map(id=>fixtures[id]))};
 const sv=compile(svcSrc,{react:React}),{CraftOverlayModal:Modal}=compile(uiSrc,{react:React,'react-dom':rd,'lucide-react':icons,'./DofusGlyphs':icons,'../services/shoppingList':sv,'../services/dofusdb':{fetchItemRecipe:get,fetchRecipesBatch:getBatch}});
 const container=win.document.createElement('div');win.document.body.append(container);
 let probe;
 function Probe({profile}){probe=sv.useShoppingList(profile);return React.createElement('div',{'data-probe':true},probe.items.length)}
 let props={mode:'single',itemId:1,itemName:'Fallback 1',onClose:()=>{},...opt.props},profile=P;
 const root=createRoot(container);
 const render=async()=>{await act(async()=>{root.render(React.createElement(React.Fragment,null,React.createElement(Probe,{profile}),React.createElement(Modal,props)));await tick()});await act(async()=>{await tick()})};
 await render();
 const text=()=>win.document.body.textContent;
 const button=pattern=>[...document.querySelectorAll('button')].find(x=>pattern.test(x.textContent));
 const cartButton=()=>button(/Panier HDV|Ajouté au Panier|Aucun article ajouté/);
 const copyButton=()=>button(/^Copier$|^Copié !$/);
 const propsOf=n=>n[Object.keys(n).find(k=>k.startsWith('__reactProps$'))];
 async function click(n){assert(n,'button present');assert(!n.disabled,'button enabled');await act(async()=>{n.click();await tick()});await act(async()=>{await tick()})}
 async function price(name,value,badInput=false){let n=[...document.querySelectorAll('input')].find(x=>x.getAttribute('aria-label')==='Prix / unité (k) : '+name);assert(n,'price input '+name);let p=propsOf(n);assert(p?.onChange);await act(async()=>{p.onChange({target:{value,validity:{badInput}}});await tick()})}
 function getPrice(name){let n=[...document.querySelectorAll('input')].find(x=>x.getAttribute('aria-label')==='Prix / unité (k) : '+name);return n?.value}
 async function swap(p){props={...props,...p};await render()}
 async function resolve(d,x){await act(async()=>{d.resolve(x);await tick()});await act(async()=>{await tick()})}
 async function invoke(fn,e){await act(async()=>{fn(e);await tick()});await act(async()=>{await tick()})}
 return {text,button,cartButton,copyButton,click,price,getPrice,swap,resolve,invoke,propsOf,events,calls,copies,writes,reads,setDenyRead(v){denyRead=v},setDenyWrite(v){denyWrite=v},async changed(){await act(async()=>{window.dispatchEvent(new CustomEvent(EV,{detail:{prices:true}}));await tick()})},net:()=>net+blockedNet,errors,sv,ls,probe:()=>probe,raw:p=>ls.getItem(key(p??P)),cart:p=>JSON.parse(ls.getItem(key(p??P))||'[]'),prices:()=>JSON.parse(ls.getItem(PK)||'{}'),initial,initialOther,setProfile(p){ls.setItem('krosmoguide_active_profile_v1',p)},cartWrites:()=>writes.filter(a=>a[0].startsWith('dodex_shopping_list_')),async unmount(){await act(async()=>root.unmount());},async close(){await act(async()=>root.unmount());await win.happyDOM.abort()}};
}
const rejected=f=>{assert.equal(f.raw(),f.initial,'cart raw unchanged');assert.equal(f.events.length,0,'no update event');assert.equal(f.cartWrites().length,0,'no cart save');assert(!f.text().includes('Ajouté au Panier !'),'no success receipt')};
const good=f=>{assert(f.text().includes('Ajouté au Panier !'),'positive UI receipt');assert.equal(f.events.filter(ev=>ev?.profileId===P||ev?.profileId===Q).length,1);assert.equal(f.cartWrites().length,1);assert.deepEqual(f.probe().items,f.cart())};
const add=async f=>f.click(f.cartButton()),copy=async f=>f.click(f.copyButton());
const emptyReceipt=f=>assert(f.text().includes('Aucun article ajouté'),'explicit no-add receipt');
const sendAndReject=async f=>{await add(f);rejected(f);emptyReceipt(f)};
const noCopy=f=>assert.equal(f.copies.length,0);
const storageEvent=async(f,k)=>await act(async()=>{window.dispatchEvent(new window.StorageEvent('storage',{key:k}));await tick()});
const BANK=[];
const test=(name,opt,run)=>BANK.push({name,opt,run});
const M=Number.MAX_VALUE;
test('valid mixed add retains old unrelated and resets merged checked', {cart:[item(7,3),item(8,9)],other:[item(90,4)],ingredients:[ing(7,2),ing(9,1)]},async f=>{await add(f);good(f);assert.equal(f.cart()[0].qty,5);assert.equal(f.cart()[0].checked,false);assert.equal(f.cart()[1].qty,9);assert.equal(f.cart()[1].checked,true);assert.equal(f.cart()[2].qty,1);assert.equal(f.raw(Q),f.initialOther)});
test('existing max plus max reports zero atomically',{cart:[item(7,M),item(8,3)],ingredients:[ing(9,2),ing(7,M)]},sendAndReject);
test('duplicate single recipe max plus max reports zero',{ingredients:[ing(7,M),ing(7,M),ing(8,1)]},sendAndReject);
test('all zero returns explicit no-add no cart overwrite',{cart:[item(7,3)],ingredients:[ing(7,0),ing(8,0)]},sendAndReject);
test('mixed zero positive adds only positive',{cart:[item(7,3)],ingredients:[ing(7,0),ing(8,2)]},async f=>{await add(f);good(f);assert.equal(f.cart()[0].qty,3);assert.equal(f.cart()[1].qty,2)});
test('invalid finite JSON raw existing cart unreadable not overwritten',{cart:'{"bad":1}',ingredients:[ing(7,3)]},sendAndReject);
test('invalid item metadata existing cart unreadable preserved',{cart:[item(7,3,{sources:[3]})],ingredients:[ing(8,3)]},sendAndReject);
test('invalid duplicate existing keys preserved',{cart:[item(7,3),item(7,4)],ingredients:[ing(8,3)]},sendAndReject);
test('invalid existing null quantity unreadable preserved',{cart:[item(7,null)],ingredients:[ing(8,3)]},sendAndReject);
for(const id of [Infinity,-Infinity,NaN])test('malformed incoming ID '+id+' atomic no receipt success',{cart:[item(8,5)],ingredients:[ing(9,1),ing(id,2)]},sendAndReject);
test('runtime null icon metadata refuses entire valid+bad recipe',{cart:[item(8,4)],ingredients:[ing(7,2),ing(9,1,{iconUrl:null})]},sendAndReject);
test('runtime nonstring icon metadata refuses entire recipe',{ingredients:[ing(7,2),ing(9,1,{iconUrl:4})]},sendAndReject);
test('existing icon legitimate ignored malformed incoming metadata preserves stored icon',{cart:[item(7,2,{iconUrl:'existing'})],ingredients:[ing(7,3,{iconUrl:4})]},async f=>{await add(f);good(f);assert.equal(f.cart()[0].iconUrl,'existing');assert.equal(f.cart()[0].qty,5)});
test('full-build aggregation overflow disabled cart and copy',{props:{mode:'full-build',buildItemIds:[1,2],buildName:'Fixture'},fixtures:{1:recipe(1,[ing(7,M)]),2:recipe(2,[ing(7,M),ing(8,1)])}},async f=>{assert(f.cartButton()?.disabled);assert(f.copyButton()?.disabled);rejected(f);noCopy(f)});
test('full-build negative then positive cannot launder invalid quantity',{props:{mode:'full-build',buildItemIds:[1,2]},fixtures:{1:recipe(1,[ing(7,-2)]),2:recipe(2,[ing(7,4)])}},async f=>{assert(f.cartButton()?.disabled);assert(f.copyButton()?.disabled);rejected(f)});
test('checked invalid quantity excluded only from cart',{ingredients:[ing(7,-4),ing(8,2)]},async f=>{assert(f.cartButton()?.disabled);await f.click(f.button(/Resource 7/));assert(!f.cartButton().disabled);assert(f.copyButton().disabled);await add(f);good(f);assert.deepEqual(f.cart().map(x=>x.itemId),[8])});
test('copy valid recipe is read-only cart even when existing unreadable',{cart:'bad storage',ingredients:[ing(7,2),ing(8,3)]},async f=>{await copy(f);assert.equal(f.copies.length,1);assert(f.copies[0].includes('2x Resource 7'));assert.equal(f.raw(),f.initial);assert.equal(f.cartWrites().length,0);assert.equal(f.events.length,0)});
test('explicit canonical zero overrides legacy alias both UI and cart reader',{prices:{'7':0,'id:7':9},cart:[item(7,3,{checked:false})],ingredients:[ing(7,2)]},async f=>{assert.equal(f.getPrice('Resource 7'),'0');assert(!f.text().includes('Estimation indisponible'));assert.equal(f.probe().getPrice(f.probe().items[0]),0);await add(f);good(f);assert.equal(f.probe().totalRemainingKamas,0)});
test('enter zero on modal and cart reads price on subsequent cart event',{prices:{'7':5,'id:7':9},cart:[item(7,3,{checked:false})],ingredients:[ing(7,2)]},async f=>{await f.price('Resource 7','0');assert.equal(f.prices()['7'],0);await add(f);good(f);assert.equal(f.probe().getPrice(f.probe().items[0]),0);assert.equal(f.probe().totalRemainingKamas,0)});
test('price malformed persisted canonical removed and unknown estimate',{prices:{'7':'5'},ingredients:[ing(7,2)]},async f=>{assert(f.text().includes('Estimation indisponible'));assert.equal(f.getPrice('Resource 7'),'');await add(f);good(f)});
test('price estimate product overflow cannot show Infinity or partial',{prices:{'7':M,'8':2},ingredients:[ing(7,2),ing(8,3)]},async f=>{assert(f.text().includes('Estimation indisponible'));assert(!f.text().includes('Infinity'));await add(f);good(f)});
test('cross-recipe A→B pending blocks stale cart and copy',{fixtures:{1:recipe(1,[ing(7,2)]),2:()=>def().promise}},async f=>{await f.swap({itemId:2,itemName:'B'});assert(!f.cartButton());assert(!f.copyButton());rejected(f)});
test('old captured A cart/copy/price callbacks inert after B',{fixtures:{1:recipe(1,[ing(7,2)]),2:recipe(2,[ing(8,3)])},prices:{'7':4}},async f=>{const ca=f.propsOf(f.cartButton()).onClick,co=f.propsOf(f.copyButton()).onClick,pp=f.propsOf([...document.querySelectorAll('input')].find(x=>x.getAttribute('aria-label')?.includes('Resource 7'))).onChange;await f.swap({itemId:2});await f.invoke(ca);await f.invoke(co);await f.invoke(pp,{target:{value:'9',validity:{badInput:false}}});rejected(f);noCopy(f);assert.equal(f.prices()['7'],4);await add(f);good(f);assert.equal(f.cart()[0].itemId,8)});
test('same recipe fresh cart profile at click preserved old profile',{cart:[item(7,4)],other:[item(8,2)],ingredients:[ing(9,3)]},async f=>{f.setProfile(Q);await add(f);assert.equal(f.raw(),f.initial);assert.equal(f.cart(Q).length,2);assert.equal(f.cart(Q)[1].itemId,9);assert.equal(f.events[0].profileId,Q);assert(f.text().includes('Ajouté au Panier !'))});
test('fresh corrupt cart written by another tab before click refuses without overwriting',{cart:[item(8,5)],ingredients:[ing(7,3)]},async f=>{f.ls.setItem(key(P),'invalid-new');let prior=f.cartWrites().length;await add(f);assert.equal(f.raw(),'invalid-new');assert.equal(f.cartWrites().length,prior);assert.equal(f.events.length,0);emptyReceipt(f)});
test('fresh valid append by another tab before click retained',{cart:[item(8,5)],ingredients:[ing(7,3)]},async f=>{f.ls.setItem(key(P),JSON.stringify([item(8,5),item(9,6)]));await add(f);assert.equal(f.cart().length,3);assert.equal(f.cart()[1].itemId,9);assert.equal(f.cart()[2].itemId,7);assert(f.text().includes('Ajouté au Panier !'))});
test('current modal price edit must preserve newer unrelated stored price',{prices:{'7':2,'8':3},ingredients:[ing(7,2),ing(8,2)]},async f=>{f.ls.setItem(PK,JSON.stringify({'7':2,'8':999,'9':5}));await storageEvent(f,PK);await f.price('Resource 7','4');assert.equal(f.prices()['7'],4);assert.equal(f.prices()['8'],999,'do not overwrite another price');assert.equal(f.prices()['9'],5)});
test('current modal price edit updates mounted cart price without cart write',{prices:{'7':5},cart:[item(7,2,{checked:false})],ingredients:[ing(7,2)]},async f=>{await f.price('Resource 7','0');assert.equal(f.prices()['7'],0);assert.equal(f.probe().getPrice(f.probe().items[0]),0,'hook receives explicit zero immediately');assert.equal(f.cartWrites().length,0)});
test('reopen same recipe picks updated prices without stale old session effect',{prices:{'7':3,'8':5},fixtures:{1:recipe(1,[ing(7,2)]),2:recipe(2,[ing(8,2)])}},async f=>{await f.swap({itemId:2});await f.price('Resource 8','0');await f.swap({itemId:1});await f.swap({itemId:2});assert.equal(f.getPrice('Resource 8'),'0');await add(f);good(f);assert.equal(f.probe().getPrice(f.probe().items[0]),0)});

const freshIndex=BANK.length;
const opt={prices:{'7':5,'8':3},cart:[item(7,2,{checked:false}),item(8,3,{checked:false})],ingredients:[ing(7,2),ing(8,1)]};
const pwrite=f=>f.writes.filter(x=>x[0]===PK).length;
const pvalue=(f,id)=>f.probe().getPrice(f.probe().items.find(x=>x.itemId===id));
const unchangedCart=f=>{assert.equal(f.raw(),f.initial);assert.equal(f.cartWrites().length,0)};
const same={prices:{'7':5,'8':3},cart:[item(7,2,{checked:false}),item(8,3,{checked:false})],ingredients:[ing(7,2),ing(8,1)]};
test('fresh silent external unrelated update plus genuine edit merges latest',opt,async f=>{f.ls.setItem(PK,JSON.stringify({'7':5,'8':919,'9':6,bad:'legacy'}));await f.price('Resource 7','4');assert.deepEqual(f.prices(),{'7':4,'8':919,'9':6,bad:'legacy'});assert.equal(f.getPrice('Resource 8'),'919');assert.equal(pvalue(f,8),919);assert.equal(pvalue(f,7),4);assert.equal(f.events.length,1);unchangedCart(f)});
test('fresh same tab actual hook setPrice emits and refreshes modal',opt,async f=>{await f.invoke(()=>f.probe().setPrice(f.probe().items[0],14));assert.equal(f.getPrice('Resource 7'),'14');assert.equal(pvalue(f,7),14);assert.equal(f.events.length,1);unchangedCart(f)});
test('fresh storage key event refreshes both surfaces without writes',opt,async f=>{f.ls.setItem(PK,JSON.stringify({'7':0,'8':29}));await storageEvent(f,PK);assert.equal(f.getPrice('Resource 7'),'0');assert.equal(f.getPrice('Resource 8'),'29');assert.equal(pvalue(f,8),29);assert.equal(pwrite(f),0);assert.equal(f.events.length,0);unchangedCart(f)});
test('fresh storage clear event key null refreshes both surfaces',opt,async f=>{f.ls.removeItem(PK);await storageEvent(f,null);assert.equal(f.getPrice('Resource 7'),'');assert.equal(f.getPrice('Resource 8'),'');assert.equal(pvalue(f,7),0);assert.equal(pwrite(f),0);assert.equal(f.events.length,0)});
test('fresh unrelated storage key does not refresh price snapshot',opt,async f=>{f.ls.setItem(PK,JSON.stringify({'7':12,'8':3}));await storageEvent(f,'unrelated');assert.equal(f.getPrice('Resource 7'),'5');assert.equal(pvalue(f,7),5);assert.equal(pwrite(f),0)});
test('fresh general shopping event refreshes external current map',opt,async f=>{f.ls.setItem(PK,JSON.stringify({'7':2.25,'8':3}));await f.changed();assert.equal(f.getPrice('Resource 7'),'2.25');assert.equal(pvalue(f,7),2.25);assert.equal(pwrite(f),0)});
test('fresh blank removes canonical zero, preserves legacy fallback', {...opt,prices:{'7':0,'id:7':17,'8':3}},async f=>{assert.equal(pvalue(f,7),0);await f.price('Resource 7','');assert(!Object.hasOwn(f.prices(),'7'));assert.equal(f.prices()['id:7'],17);assert.equal(f.getPrice('Resource 7'),'');assert.equal(pvalue(f,7),17);assert.equal(f.events.length,1);unchangedCart(f)});
test('fresh explicit zero overrides legacy alias on mounted hook',{...opt,prices:{'id:7':17,'8':3}},async f=>{await f.price('Resource 7','0');assert.equal(f.prices()['7'],0);assert.equal(f.getPrice('Resource 7'),'0');assert.equal(pvalue(f,7),0);assert.equal(f.events.length,1);unchangedCart(f)});
test('fresh fractional price preserved exact on both surfaces',opt,async f=>{await f.price('Resource 7','2.75');assert.equal(f.prices()['7'],2.75);assert.equal(f.getPrice('Resource 7'),'2.75');assert.equal(pvalue(f,7),2.75);assert.equal(f.probe().totalRemainingKamas,2*2.75+3*3);assert.equal(f.events.length,1);unchangedCart(f)});
test('fresh identical price is true no-op no save no event',opt,async f=>{await f.price('Resource 7','5');assert.equal(pwrite(f),0);assert.equal(f.events.length,0);assert.equal(pvalue(f,7),5);unchangedCart(f)});
test('fresh blank absent key is true no-op no save no event',{...opt,prices:{'8':3}},async f=>{await f.price('Resource 7','');assert.equal(pwrite(f),0);assert.equal(f.events.length,0);assert.equal(f.getPrice('Resource 7'),'');unchangedCart(f)});
for(const [v,bad] of [['-1',false],['Infinity',false],['NaN',false],['',true],['6',true]])test('fresh rejected price '+v+' badInput='+bad,opt,async f=>{await f.price('Resource 7',v,bad);assert.equal(pwrite(f),0);assert.equal(f.events.length,0);assert.equal(f.prices()['7'],5);assert.equal(pvalue(f,7),5);unchangedCart(f)});
for(const raw of ['{broken','[]','null','"literal"','17','false'])test('fresh corrupt price storage '+raw+' not overwritten',{...opt,prices:raw},async f=>{await f.price('Resource 7','8');assert.equal(f.ls.getItem(PK),raw);assert.equal(pwrite(f),0);assert.equal(f.events.length,0);unchangedCart(f)});
test('fresh valid object retains invalid unrelated entries and replaces edited invalid field',{...opt,prices:{'7':'bad','8':3,'9':null,'10':-1}},async f=>{await f.price('Resource 7','6');assert.deepEqual(f.prices(),{'7':6,'8':3,'9':null,'10':-1});assert.equal(pvalue(f,7),6);assert.equal(f.events.length,1);unchangedCart(f)});
test('fresh storage read denial no write/event no fabricated value',opt,async f=>{f.setDenyRead(true);await f.price('Resource 7','8');f.setDenyRead(false);assert.equal(f.prices()['7'],5);assert.equal(pwrite(f),0);assert.equal(f.events.length,0);assert.equal(f.getPrice('Resource 7'),'5');unchangedCart(f)});
test('fresh storage write denial preserves persisted value and no event',opt,async f=>{f.setDenyWrite(true);await f.price('Resource 7','8');f.setDenyWrite(false);assert.equal(f.prices()['7'],5);assert.equal(f.events.length,0);assert.equal(f.getPrice('Resource 7'),'5');assert.equal(pvalue(f,7),5);unchangedCart(f)});
test('fresh two captured active inputs in same turn merge independently',opt,async f=>{let find=id=>f.propsOf([...document.querySelectorAll('input')].find(x=>x.getAttribute('aria-label')==='Prix / unité (k) : Resource '+id)).onChange;let a=find(7),b=find(8);await f.invoke(()=>{a({target:{value:'4',validity:{badInput:false}}});b({target:{value:'9',validity:{badInput:false}}})});assert.deepEqual(f.prices(),{'7':4,'8':9});assert.equal(pvalue(f,7),4);assert.equal(pvalue(f,8),9);assert.equal(f.events.length,2);unchangedCart(f)});
test('fresh captured A price handler after A B A does not read or write',{...opt,fixtures:{1:recipe(1,[ing(7,2)]),2:recipe(2,[ing(8,2)])}},async f=>{let pp=f.propsOf(document.querySelector('input[aria-label*="Resource 7"]')).onChange;await f.swap({itemId:2});await f.swap({itemId:1});let reads=f.reads.length,writes=pwrite(f),events=f.events.length;await f.invoke(pp,{target:{value:'0',validity:{badInput:false}}});assert.equal(f.reads.length,reads);assert.equal(pwrite(f),writes);assert.equal(f.events.length,events);assert.equal(f.prices()['7'],5);unchangedCart(f)});
test('fresh captured price handler after complete unmount no read write event',opt,async f=>{let pp=f.propsOf(document.querySelector('input[aria-label*="Resource 7"]')).onChange;await f.unmount();let n=f.reads.length,w=pwrite(f),e=f.events.length;await f.invoke(pp,{target:{value:'99',validity:{badInput:false}}});assert.equal(f.reads.length,n);assert.equal(pwrite(f),w);assert.equal(f.events.length,e);assert.equal(f.prices()['7'],5)});
test('fresh successful cart receipt unchanged on external price change',opt,async f=>{await add(f);assert(f.text().includes('Ajouté au Panier !'));let raw=f.raw(),writes=f.cartWrites().length;f.ls.setItem(PK,JSON.stringify({'7':21,'8':3}));await storageEvent(f,PK);assert(f.text().includes('Ajouté au Panier !'));assert.equal(f.raw(),raw);assert.equal(f.cartWrites().length,writes);assert.equal(pvalue(f,7),21)});
test('fresh external price map update then captured active handler preserves external latest',opt,async f=>{let pp=f.propsOf(document.querySelector('input[aria-label*="Resource 7"]')).onChange;f.ls.setItem(PK,JSON.stringify({'7':8,'8':6,'9':3}));await storageEvent(f,PK);await f.invoke(pp,{target:{value:'4',validity:{badInput:false}}});assert.deepEqual(f.prices(),{'7':4,'8':6,'9':3});assert.equal(pvalue(f,7),4);assert.equal(pvalue(f,8),6);assert.equal(f.events.length,1);unchangedCart(f)});
test('fresh missing storage key first price persists exact single map',{...opt,prices:undefined},async f=>{await f.price('Resource 7','3.5');assert.deepEqual(f.prices(),{'7':3.5});assert.equal(pvalue(f,7),3.5);assert.equal(f.events.length,1);unchangedCart(f)});
test('fresh same value after external unnotified write does not rewrite, modal refreshes',opt,async f=>{f.ls.setItem(PK,JSON.stringify({'7':5,'8':119}));await f.price('Resource 7','5');assert.equal(pwrite(f),0);assert.equal(f.events.length,0);assert.equal(f.getPrice('Resource 8'),'119');unchangedCart(f)});
let out=[];for(const t of BANK){let f;try{f=await setup(V.ui,V.svc,t.opt);await t.run(f);assert.equal(f.net(),0,'network');out.push([t.name,true])}catch(e){out.push([t.name,false,String(e.message)])}finally{if(f)await f.close()}}
console.log(JSON.stringify({pass:out.filter(x=>x[1]).length,total:out.length,prior:out.slice(0,freshIndex).filter(x=>x[1]).length,fresh:out.slice(freshIndex).filter(x=>x[1]).length,fail:out.filter(x=>!x[1]),react:React.version,ts:ts.version}));
console.error=oldError;if(out.some(x=>!x[1]))process.exitCode=1;
})().catch(err=>{console.error(err);process.exitCode=1});
