// node --test scripts/shoppingList-schema-atomic.test.cjs
// Pure source and fixture checks. No external fetch or real profile storage.
const assert=require("node:assert/strict");
const nodeTest=require("node:test");
const fs=require("node:fs");
const path=require("node:path");
const ts=require("typescript"),React=require("react");
const S=fs.readFileSync(path.join(__dirname,"../src/services/shoppingList.ts"),"utf8");
const K="dodex_shopping_list_fixture",O="dodex_shopping_list_foreign",D="dodex_shopping_list_default",P="dodex_hdv_prices_v1",E="dodex:shopping-list-updated",M=Number.MAX_VALUE;
const row=(id=11,qty=3,more={})=>({key:"id:"+id,itemId:id,name:"Fixture "+id,qty,sources:["Old"],checked:true,...more});
const item=(id=11,qty=2,more={})=>({itemId:id,name:"Fixture "+id,qty,...more});
const named=(name,qty,more={})=>({name,qty,...more});
const source="Fixture New";
function setup(src,raw,more={}){
 const vals=new Map([[O,JSON.stringify([row(98,9)])],[P,JSON.stringify({"11":0,"id:11":12,"12":5,broken:null})]]);
 if(raw!==undefined)vals.set(K,raw);
 const events=[], writes=[], listeners=new Map();
 const storage={getItem(k){if(more.getFail&&k===K)throw Error("read denied");return vals.has(k)?vals.get(k):null},setItem(k,v){if(more.setFail&&k===K)throw Error("write denied");writes.push([k,v]);vals.set(k,v)}};
 const w={dispatchEvent(e){events.push({type:e.type,detail:e.detail});for(const fn of listeners.get(e.type)||[])fn(e);return true},addEventListener(k,f){const a=listeners.get(k)||new Set();a.add(f);listeners.set(k,a)},removeEventListener(k,f){listeners.get(k)?.delete(f)}};
 const C=class{constructor(type,opts={}){this.type=type;this.detail=opts.detail}};
 const compiled=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 const mod={exports:{}};new Function("module","exports","require","localStorage","window","CustomEvent",compiled)(mod,mod.exports,ReactReq,storage,w,C);function ReactReq(x){assert.equal(x,"react");return React}
 return{api:mod.exports,vals,events,writes,raw:()=>vals.get(K),list:()=>JSON.parse(vals.get(K)||"[]"),add:(items,label=source,profile="fixture")=>mod.exports.addItemsToShoppingList(profile,items,label)};
}
function ensureNo(h,raw,fn){let n=fn();assert.equal(n,0);assert.equal(h.raw(),raw);assert.equal(h.writes.length,0);assert.equal(h.events.length,0)}
function ensureOne(h,n,fn){assert.equal(fn(),n);assert.equal(h.writes.length,1);assert.deepEqual(h.events,[{type:E,detail:{profileId:"fixture"}}]);assert.equal(h.vals.get(O),JSON.stringify([row(98,9)]));assert.equal(h.vals.get(P),JSON.stringify({"11":0,"id:11":12,"12":5,broken:null}))}
const cases=[];
function test(group,name,fn){cases.push({group,name,fn})}
const raw=JSON.stringify([row(11,3),row(12,4,{iconUrl:"fixture-icon"})],null,2);
const overflow=(incoming,r=undefined)=>h=>ensureNo(h,r,()=>h.add(incoming));
for(const [name,r,incoming] of [
 ["MAX+MAX same incoming key valid peers",undefined,[item(7,1),item(11,M),item(11,M),item(8,3)]],
 ["existing MAX and late incoming overflow",JSON.stringify([row(11,M),row(12,4)]),[item(12,2),item(11,M)]],
 ["anonymous normalized key overflow",undefined,[named("  A  ",M),named("a",M)]],
 ["preserve exact pretty raw after late overflow",JSON.stringify([row(11,M),row(12,4)],null,2),[item(17,2),item(12,2),item(11,M)]],
 ["finite 9e307 sums overflow",undefined,[item(11,9e307),item(11,9e307)]]
])test("atomic",name,src=>overflow(incoming,r)(setup(src,r)));
test("atomic","repeated MAX second call unchanged",src=>{let h=setup(src);ensureOne(h,1,()=>h.add([item(11,M)]));let before=h.raw();h.writes.length=h.events.length=0;ensureNo(h,before,()=>h.add([item(11,M)]));assert.equal(h.list()[0].qty,M)});
test("valid","MAX+1 is representable finite (not arbitrary exact sum)",src=>{let h=setup(src,JSON.stringify([row(11,M)]));ensureOne(h,1,()=>h.add([item(11,1)]));assert.equal(h.list()[0].qty,M)});
test("valid","valid same ID add twice resets check and one source label",src=>{let h=setup(src,raw);ensureOne(h,2,()=>h.add([item(11,2,{iconUrl:"first"}),item(11,4,{iconUrl:"later"})]));let [a,b]=h.list();assert.deepEqual(a,{...row(11,9),iconUrl:"first",checked:false,sources:["Old",source]});assert.deepEqual(b,row(12,4,{iconUrl:"fixture-icon"}))});
test("valid","source label already present and icon preserved",src=>{let r=JSON.stringify([row(11,3,{iconUrl:"old",sources:[source]})]);let h=setup(src,r);ensureOne(h,1,()=>h.add([item(11,1,{iconUrl:"new"})]));assert.deepEqual(h.list()[0],{...row(11,4,{iconUrl:"old",sources:[source]}),checked:false})});
test("valid","same name distinct IDs remain independent",src=>{let h=setup(src);ensureOne(h,2,()=>h.add([item(11,2,{name:"Same"}),item(12,3,{name:"Same"})]));assert.equal(h.list().length,2)});
test("valid","anonymous normalized identity, zero ID fallback",src=>{let h=setup(src);ensureOne(h,2,()=>h.add([named("  Étoile ",1,{itemId:0}),named("étoile",2)]));assert.equal(h.list().length,1);assert.equal(h.list()[0].qty,3);assert.equal(h.list()[0].itemId,0);assert.equal(h.list()[0].key,"name:étoile")});
test("valid","absent ID no invented ID",src=>{let h=setup(src);ensureOne(h,1,()=>h.add([named("  Objet ",1)]));assert.deepEqual(h.list()[0],{key:"name:objet",name:"Objet",qty:1,sources:[source],checked:false})});
test("valid","finite negative/fractional IDs preserve legacy contract",src=>{let h=setup(src);ensureOne(h,2,()=>h.add([item(-2,1.25),item(3.75,2.5)]));assert.deepEqual(h.list().map(x=>[x.itemId,x.qty]),[[-2,1.25],[3.75,2.5]])});
test("valid","existing MAX other key permitted",src=>{let h=setup(src,JSON.stringify([row(11,M)]));ensureOne(h,1,()=>h.add([item(12,2)]));assert.deepEqual(h.list().map(x=>x.qty),[M,2])});
test("valid","fractional qty no forced rounding",src=>{let h=setup(src);ensureOne(h,2,()=>h.add([item(11,0.125),item(11,0.375)]));assert.equal(h.list()[0].qty,0.5)});
test("valid","profile default and foreign state isolation",src=>{let h=setup(src,raw);assert.equal(h.add([item(22,2)],source,""),1);assert.equal(h.raw(),raw);assert.equal(JSON.parse(h.vals.get(D))[0].itemId,22);assert.deepEqual(h.events,[{type:E,detail:{profileId:""}}]);assert.equal(h.vals.get(O),JSON.stringify([row(98,9)]))});
for(const id of [NaN,Infinity,-Infinity,null,"11",true])for(const layout of ["alone","mixed"])test("id",String(id)+" "+typeof id+" "+layout,src=>{let h=setup(src,raw);ensureNo(h,raw,()=>h.add(layout==="alone"?[item(id,2)]:[item(21,3),item(id,2),item(22,4)]))});
for(const qty of [NaN,Infinity,-Infinity,null,"2",true,undefined])test("qty",String(qty)+" "+typeof qty+" mixed",src=>{let h=setup(src,raw);ensureNo(h,raw,()=>h.add([item(21,3),item(11,2,{qty}),item(22,4)]))});
test("ignored","zero qty invalid IDs ignored, good peers added",src=>{let h=setup(src,raw);ensureOne(h,1,()=>h.add([item(NaN,0),item(Infinity,-2),item(21,2)]));assert.equal(h.list().length,3);assert.equal(h.list()[2].itemId,21)});
test("ignored","blank names bypass invalid optional ID/qty",src=>{let h=setup(src,raw);ensureOne(h,1,()=>h.add([named("  ",Infinity,{itemId:NaN}),named("",2,{itemId:Infinity}),item(21,2)]));assert.equal(h.list().length,3)});
test("ignored","all no-op no event (zero/negative/blank)",src=>{let h=setup(src,raw);ensureNo(h,raw,()=>h.add([item(21,0),item(22,-1),named(" ",5)]))});
test("ignored","empty array even corrupt raw unchanged",src=>{let h=setup(src,"{garble");ensureNo(h,"{garble",()=>h.add([]))});
for(const [name,bad] of [
 ["parse failure","{garble"],["empty string",""],["null literal","null"],["non-array","{}"],
 ["duplicate stored key",JSON.stringify([row(),row()])],["null stored quantity",JSON.stringify([row(11,null)])],
 ["string stored quantity",JSON.stringify([row(11,"3")])],["zero stored quantity",JSON.stringify([row(11,0)])],
 ["negative stored quantity",JSON.stringify([row(11,-1)])],["null stored item",JSON.stringify([null])],
 ["malformed sources",JSON.stringify([row(11,3,{sources:[3]})])],["not-array sources",JSON.stringify([row(11,3,{sources:"bad"})])],
 ["null stored itemId",JSON.stringify([row(11,3,{itemId:null})])],["invalid icon type",JSON.stringify([row(11,3,{iconUrl:4})])],
 ["malformed checked type",JSON.stringify([row(11,3,{checked:1})])],["malformed stored key",JSON.stringify([row(11,3,{key:4})])]
])test("stored",name,src=>{let h=setup(src,bad);ensureNo(h,bad,()=>h.add([item(21,4)]))});
test("stored","read throws preserve raw",src=>{let h=setup(src,raw,{getFail:true});ensureNo(h,raw,()=>h.add([item(21,3)]))});
test("boundary","storage set throws, no event or mutation",src=>{let h=setup(src,raw,{setFail:true});assert.throws(()=>h.add([item(21,3)]));assert.equal(h.raw(),raw);assert.equal(h.writes.length,0);assert.equal(h.events.length,0)});
test("valid","normal priced storage unchanged",src=>{let h=setup(src,raw);ensureOne(h,1,()=>h.add([item(11,2)]));assert.deepEqual(h.api.loadHdvUnitPrices(),{"11":0,"id:11":12,"12":5})});
// Extra runtime shape checks derived from exact reader: every persisted row should remain readable.
// No assertion that typed callers transmit these shapes in production.
for(const [name,incoming,label] of [
 ["new finite item with numeric icon", [item(21,2,{iconUrl:7})],source],
 ["new finite item with null icon", [item(21,2,{iconUrl:null})],source],
 ["existing item lacking icon with object icon",[item(11,2,{iconUrl:{url:"fixture"}})],source],
 ["nonstring sourceLabel stored as number",[item(21,2)],4],
 ["nonstring name cannot be normalized",[item(21,2,{name:4})],source],
 ["null incoming row",[item(21,2),null],source]
])test("runtime-boundary",name,src=>{let h=setup(src,raw);let ret;try{ret=h.add(incoming,label)}catch{ret=0}assert.equal(ret,0);assert.equal(h.raw(),raw);assert.equal(h.writes.length,0);assert.equal(h.events.length,0)});

test("v3-delta","ignored blank malformed icon and label does not write",src=>{let h=setup(src,raw);ensureNo(h,raw,()=>h.add([named(" ",2,{iconUrl:{bad:true}})],7))});
test("v3-delta","ignored zero malformed icon beside valid peer",src=>{let h=setup(src,raw);ensureOne(h,1,()=>h.add([item(21,0,{iconUrl:null}),item(22,2,{iconUrl:"valid-icon"})]));assert.equal(h.list().at(-1).iconUrl,"valid-icon")});
test("v3-delta","ignored negative malformed icon beside valid peer",src=>{let h=setup(src,raw);ensureOne(h,1,()=>h.add([item(21,-2,{iconUrl:4}),item(22,2)]));assert.equal(h.list().length,3)});
test("v3-delta","existing nonempty icon wins incoming bad shape",src=>{let h=setup(src,raw);ensureOne(h,1,()=>h.add([item(12,2,{iconUrl:{bad:true}})]));assert.equal(h.list()[1].iconUrl,"fixture-icon");assert.equal(h.list()[1].qty,6)});
test("v3-delta","null icon existing missing ignored as old behavior",src=>{let h=setup(src,raw);ensureOne(h,1,()=>h.add([item(11,2,{iconUrl:null})]));assert.equal(h.list()[0].iconUrl,undefined)});
test("v3-delta","new empty string icon preserved",src=>{let h=setup(src,raw);ensureOne(h,1,()=>h.add([item(21,2,{iconUrl:""})]));assert.equal(h.list().at(-1).iconUrl,"")});
test("v3-delta","stored empty icon valid replaced by nonempty",src=>{let r=JSON.stringify([row(11,3,{iconUrl:""})]);let h=setup(src,r);ensureOne(h,1,()=>h.add([item(11,2,{iconUrl:"ok"})]));assert.equal(h.list()[0].iconUrl,"ok")});
test("v3-delta","zero source is ignored by legacy truthiness",src=>{let h=setup(src,raw);ensureOne(h,1,()=>h.add([item(21,2)],0));assert.deepEqual(h.list().at(-1).sources,[])});
test("v3-delta","truthy source object existing row yields 0 atomically",src=>{let h=setup(src,raw);ensureNo(h,raw,()=>h.add([item(11,2)],{x:"fixture"}))});
test("v3-delta","bad icon last after legitimate incoming preserves entire raw",src=>{let h=setup(src,raw);ensureNo(h,raw,()=>h.add([item(11,2),item(21,2),item(22,2,{iconUrl:{x:1}})]))});
test("v3-delta","null row after valid peer returns 0 (not throw)",src=>{let h=setup(src,raw);ensureNo(h,raw,()=>h.add([item(21,2),null]))});
test("v3-delta","truthy numeric name after valid peer returns 0 (not throw)",src=>{let h=setup(src,raw);ensureNo(h,raw,()=>h.add([item(21,2),item(22,2,{name:4})]))});
test("v3-delta","falsy zero name ignored retains legacy",src=>{let h=setup(src,raw);ensureOne(h,1,()=>h.add([item(21,2,{name:0}),item(22,2)]));assert.equal(h.list().at(-1).itemId,22)});
test("v3-delta","array incoming row rejected",src=>{let h=setup(src,raw);ensureNo(h,raw,()=>h.add([item(21,2),[]]))});
test("v3-delta","nonarray incoming rejected return0",src=>{let h=setup(src,raw);ensureNo(h,raw,()=>h.add(null))});
test("v3-delta","unknown legacy stored fields preserved exact JSON values",src=>{let r=JSON.stringify([row(11,3,{unknown:{array:[null,1],kind:"fixture"}})]);let h=setup(src,r);ensureOne(h,1,()=>h.add([item(11,2)]));assert.deepEqual(h.list()[0].unknown,{array:[null,1],kind:"fixture"})});
test("v3-delta","invalid icon on name alias does not persist to preexisting icon",src=>{let r=JSON.stringify([{key:"name:test",name:"Test",qty:3,checked:true,sources:[],iconUrl:"ok"}]);let h=setup(src,r);ensureOne(h,1,()=>h.add([named("TEST",2,{itemId:0,iconUrl:7})]));assert.equal(h.list()[0].iconUrl,"ok");assert.equal(h.list()[0].itemId,undefined);assert.equal(h.list()[0].qty,5)});
for(const c of cases) nodeTest(c.group+" / "+c.name,()=>c.fn(S));
const service=fs.readFileSync(path.join(__dirname,"../src/services/dofusdb.ts"),"utf8");
const first=service.indexOf("export async function fetchItemRecipe("),last=service.indexOf("export async function fetchRecipesBatch(",first);
assert.ok(first>=0&&last>first,"exact parser boundary");
const parserSource=service.slice(first,last).replace(/^export /,"");
async function recipe(raw){
 const module={exports:{}}, code=ts.transpileModule(parserSource+"\nmodule.exports=fetchItemRecipe;",{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 const fakeFetch=async url=>{assert.equal(url,"fixture://never-network/recipes?resultId=777");return{data:[raw]}};
 new Function("module","BASE","recipeCache","fetchJson","resolveItemInfo",code)(module,"fixture://never-network",new Map(),fakeFetch,()=>{throw Error("unexpected missing fixture info")});
 return module.exports(777);
}
for(const [name,img,ingredientName,resultName,expect] of [
 ["valid recipe","fixture-icon","Fixture ingredient","Fixture Recipe",true],
 ["null image fallback",null,"Fixture ingredient","Fixture Recipe",true],
 ["number icon",7,"Fixture ingredient","Fixture Recipe",false],
 ["object icon",{unknown:1},"Fixture ingredient","Fixture Recipe",false],
 ["number result label","fixture-icon","Fixture ingredient",43,false],
 ["object result label","fixture-icon","Fixture ingredient",{name:"fixture"},false],
 ["number ingredient label","fixture-icon",43,"Fixture Recipe",false],
 ["object ingredient label","fixture-icon",{name:"fixture"},"Fixture Recipe",false]
]) nodeTest("parser chain / "+name,async()=>{
 const raw={resultId:777,resultName:{fr:resultName},ingredientIds:[21],quantities:[2],ingredients:[{id:21,name:{fr:ingredientName},img}],resultLevel:1};
 const r=await recipe(raw);assert.ok(r);const h=setup(S,JSON.stringify([row(11,3)])),before=h.raw();
 const incoming=r.ingredients.map(i=>({itemId:i.id,name:i.name,qty:i.quantity,iconUrl:i.iconUrl}));
 if(expect){ensureOne(h,1,()=>h.add(incoming,r.resultName));assert.equal(h.list().length,2)}
 else ensureNo(h,before,()=>h.add(incoming,r.resultName));
});
