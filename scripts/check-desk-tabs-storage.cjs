// Vérification locale manuelle, hors suite CI. Aucune requête, jeu ou IPC.
// Depuis le dépôt : node scripts/check-desk-tabs-storage.cjs
// Dépendances locales : React et React DOM 18.3.1, TypeScript 5.9.3,
// Happy DOM 20.0.11 (non installé automatiquement), Node 24.
// DODEX_DESK_TEST_DEPS : dossier de dépendances isolé contenant node_modules,
// si ces dépendances ne sont pas dans le checkout.
// --source chemin : autre copie locale de Desk.tsx ; --stdin : texte source sur stdin.
const assert=require("node:assert/strict"),crypto=require("node:crypto");
const fs=require("node:fs"),path=require("node:path"),{createRequire}=require("node:module"),{pathToFileURL}=require("node:url");
const checkout=path.resolve(__dirname,"..");
const depRoot=path.resolve(process.env.DODEX_DESK_TEST_DEPS||checkout);
const localRequire=createRequire(path.join(depRoot,"package.json"));
const sha=s=>crypto.createHash("sha1").update("blob "+Buffer.byteLength(s)+"\0"+s).digest("hex");
(async()=>{
 const sourceFlag=process.argv.indexOf("--source");
 assert.ok(sourceFlag<0||process.argv[sourceFlag+1],"--source exige un chemin");
 assert.ok(!(sourceFlag>=0&&process.argv.includes("--stdin")),"Choisir --source ou --stdin");
 const raw=fs.readFileSync(process.argv.includes("--stdin")?0:sourceFlag>=0?path.resolve(process.argv[sourceFlag+1]):path.join(checkout,"src/components/Desk.tsx"),"utf8");
 const ts=localRequire("typescript");
 const {Window}=await import(pathToFileURL(localRequire.resolve("happy-dom")).href);
 const w=new Window({url:"http://localhost",settings:{disableJavaScriptFileLoading:true,disableCSSFileLoading:true,disableIframePageLoading:true}});
 Object.assign(global,{window:w,document:w.document,HTMLElement:w.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true,localStorage:w.localStorage});
 const React=localRequire("react"),{createRoot}=localRequire("react-dom/client"),{act}=React;
 let network=0;
 global.fetch=w.fetch=()=>{network++;throw Error("network prohibited")};
 const blocked=()=>{network++;throw Error("service prohibited")};
 const glyph=new Proxy({}, {get:(_,p)=>p==="__esModule"?true:()=>null});
 const deps={"react":React,"react/jsx-runtime":localRequire("react/jsx-runtime"),"./NavRailCrest":glyph,"./EclipseNav":glyph,"lucide-react":glyph,"./DofusGlyphs":glyph,"./NavigationItems":{guides:[],workshop:[]},"../services/dofusdb":{fetchQuestById:blocked,fetchItemDetail:blocked},"../data/dungeons":{DUNGEON_BOSSES:[]},"../data/metaStuffs":{META_STUFFS:[]},"../data/roadmaps":{DOFUS_ROADMAPS:[]},"../data/progressionGuides":{PROGRESSION_GUIDES:[]},"./Desk.css":{}};
 function mod(raw){const js=ts.transpileModule(raw,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;const e={};new Function("require","exports",js)(k=>{assert.ok(k in deps,k);return deps[k]},e);return e}
 const stored=(value)=>JSON.stringify(value);
 const cases=[
 ["non-array true",stored("dungeons"),stored(true),"dungeons",["dungeons"]],
 ["non-array zero",stored("ai"),stored(0),"ai",["ai"]],
 ["non-array valid page string",stored("wanted"),stored("ai"),"wanted",["wanted"]],
 ["non-array keyed object",stored("hub"),stored({"0":"progress",length:1}),"hub",["hub"]],
 ["non-array array-looking string",stored("atlas"),stored('["progress","hub"]'),"atlas",["atlas"]],
 ["non-array object with filter",stored("dofus"),stored({filter:"x"}),"dofus",["dofus"]],
 ["current nested singleton valid page",stored([["dungeons"]]),stored(["dungeons","wanted"]),"hub",["dungeons","wanted","hub"]],
 ["current coercion via array",stored(["ai"]),stored(["atlas","ai"]),"hub",["atlas","ai","hub"]],
 ["current plain object own primitive fields",stored({toString:"atlas",valueOf:"hub"}),stored(["settings"]),"hub",["settings","hub"]],
 ["current number",stored(17),stored(["settings","atlas"]),"hub",["settings","atlas","hub"]],
 ["current boolean",stored(true),stored(["hub","progress"]),"hub",["hub","progress"]],
 ["current leading whitespace",stored(" progress"),stored(["progress"]),"hub",["progress","hub"]],
 ["current trailing newline",stored("ai\n"),stored(["ai"]),"hub",["ai","hub"]],
 ["current prototype getter name",stored("__defineGetter__"),stored(["progress"]),"hub",["progress","hub"]],
 ["current case changed",stored("Atlas"),stored(["atlas"]),"hub",["atlas","hub"]],
 ["current valid but missing tabs",stored("dreams"),null,"dreams",["dreams"]],
 ["broken current, good tabs","{",stored(["hunt","stuffs"]),"hub",["hunt","stuffs","hub"]],
 ["good current, partial JSON tabs",stored("stuffs"),'["atlas",',"stuffs",["stuffs"]],
 ["literal null storage",stored(null),stored(null),"hub",["hub"]],
 ["tab primitive and object mixture",stored("progress"),stored(["ai",false,9,{},"dungeons",null]),"progress",["ai","dungeons","progress"]],
 ["tab arrays coercing valid ids",stored("settings"),stored(["hub",["wanted"],["atlas"],["settings"],"atlas"]),"settings",["hub","atlas","settings"]],
 ["tab non-callable toString",stored("dofus"),stored([{toString:0},"dofus","hunt"]),"dofus",["dofus","hunt"]],
 ["tab prototype names",stored("ai"),stored(["toString","hasOwnProperty","constructor","__proto__","ai","hub"]),"ai",["ai","hub"]],
 ["tab sub-route ids",stored("stuffs"),stored(["dofus/fiction","stuffs/equipment","stuffs","hub"]),"stuffs",["stuffs","hub"]],
 ["tab utf-16 whitespace",stored("hub"),stored(["hub\u00a0","\u0000atlas","ai","HUB","hub"]),"hub",["ai","hub"]],
 ["ordered repeated valid values",stored("atlas"),stored(["settings","atlas","stuffs","settings","ai","atlas"]),"atlas",["settings","atlas","stuffs","ai"]],
 ["all legitimate tabs",stored("ocre"),stored(["ai","profiles","wanted","stuffs","dungeons","dofus","hub","hunt","ocre","settings","atlas","progress","dreams"]),"ocre",["ai","profiles","wanted","stuffs","dungeons","dofus","hub","hunt","ocre","settings","atlas","progress","dreams"]],
 ["same valid current appears twice",stored("wanted"),stored(["wanted","ai","wanted"]),"wanted",["wanted","ai"]],
 ["empty string storage", "", "", "hub",["hub"]],
 ["all tab entries removed",stored("progress"),stored([[],{},false,"not-a-page"]), "progress",["progress"]],
 ];
 {
   const M=mod(raw),results=[];let seq=0,host,root,d;
   async function unmount(){if(root){try{await act(()=>root.unmount())}finally{host.remove();root=null}}}
   async function mount(profile,cur,tabs){
     await unmount();localStorage.clear();
     const key="dodex.desk.1."+profile;
     if(cur!==null)localStorage.setItem(key+".current",cur);
     if(tabs!==null)localStorage.setItem(key+".tabs",tabs);
     localStorage.setItem("other-key","unchanged");
     function Demo(){const [current,go]=React.useState(()=>M.initialPage(profile));d=M.useDesk(profile,current,go,"");return React.createElement("output",null,JSON.stringify({current:d.current,tabs:d.tabs,route:d.route.id}))}
     host=document.createElement("div");document.body.append(host);root=createRoot(host);await act(()=>root.render(React.createElement(Demo)));return key;
   }
   function check(key,current,tabs){
     assert.equal(d.current,current);assert.deepEqual(d.tabs,tabs);assert.equal(d.route.id,"page-"+current);
     assert.deepEqual(JSON.parse(localStorage.getItem(key+".tabs")),tabs);
     assert.equal(JSON.parse(localStorage.getItem(key+".current")),current);
     assert.equal(localStorage.getItem("other-key"),"unchanged");
     const out=JSON.parse(host.querySelector("output").textContent);assert.deepEqual(out,{current,tabs,route:"page-"+current});
   }
   async function test(name,fn){try{await fn();results.push([name,true])}catch(e){results.push([name,false,String(e.message).split("\n")[0]])}finally{await unmount()}}
   for(const [name,cur,tabs,expected,ordered] of cases){
     await test(name,async()=>{const key=await mount("profile-"+(++seq),cur,tabs);check(key,expected,ordered)});
   }
   await test("open tab after storage recovery",async()=>{const key=await mount("opening",stored("atlas"),stored({bad:1}));check(key,"atlas",["atlas"]);await act(()=>d.openTab("wanted",true));check(key,"atlas",["atlas","wanted"]);await act(()=>d.openTab("ai"));check(key,"ai",["atlas","wanted","ai"])});
   await test("close restored inactive tab then reopen",async()=>{const key=await mount("closing",stored("stuffs"),stored(["stuffs",["ai"],"ai","hub"]));check(key,"stuffs",["stuffs","ai","hub"]);await act(()=>d.close("ai"));check(key,"stuffs",["stuffs","hub"]);await act(()=>d.openTab("ai",true));check(key,"stuffs",["stuffs","hub","ai"])});
   await test("fresh unrelated profile and clean defaults",async()=>{let key=await mount("first",stored("profiles"),stored(["profiles","ai"]));check(key,"profiles",["profiles","ai"]);key=await mount("second",null,null);check(key,"hub",["hub"])});
   const failed=results.filter(x=>!x[1]);
   console.log(JSON.stringify({sourceBlob:sha(raw),number:results.length,passed:results.length-failed.length,fail:failed,network}));
   if(failed.length||network)process.exitCode=1;
 }
 await w.happyDOM.abort()
})().catch(err=>{console.error(err);process.exitCode=1});
