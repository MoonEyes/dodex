// Focus transverse #33/#39/#40. Run from MoonEyes/dodex local clone with the exact refs below present.
// This harness is offline; it executes only the exact UI modules and fictional in-memory fixtures.
const {execFileSync}=require("node:child_process");
const manifest=[
  {
    "k": "main",
    "p": "src/components/ConfirmDialog.tsx",
    "ref": "f94f7374fd52552d816d23f5a98c52b2bb9e4fe5",
    "sha": "6ceb06790b4d84cc813e6c2db44838dd587a7b8b"
  },
  {
    "k": "p33",
    "p": "src/components/ConfirmDialog.tsx",
    "ref": "39fe184ce4db334c9b8814afb44630f92d4ec46c",
    "sha": "d96ae7a3d8cc0141ed7499edcb0dd0a645f9f587"
  },
  {
    "k": "main",
    "p": "src/hooks/useShellShortcuts.ts",
    "ref": "f94f7374fd52552d816d23f5a98c52b2bb9e4fe5",
    "sha": "c98f35045215e98d2948b9dc7cb6075a80e94401"
  },
  {
    "k": "p33",
    "p": "src/hooks/useShellShortcuts.ts",
    "ref": "39fe184ce4db334c9b8814afb44630f92d4ec46c",
    "sha": "87031c38c9a2c0ca14ee992d3a10c34192240941"
  },
  {
    "k": "main",
    "p": "src/components/SplitSideDrawer.tsx",
    "ref": "f94f7374fd52552d816d23f5a98c52b2bb9e4fe5",
    "sha": "3bacb1a9af4522c5b068769d9580b30b02f5f22d"
  },
  {
    "k": "p39",
    "p": "src/components/SplitSideDrawer.tsx",
    "ref": "e7e99b67bb031153199731d0660fc31f0aa1a51b",
    "sha": "ff6fc464e6e1cf976660fef976e6bd9f8e4727e0"
  },
  {
    "k": "main",
    "p": "src/components/UndoBar.tsx",
    "ref": "f94f7374fd52552d816d23f5a98c52b2bb9e4fe5",
    "sha": "e23b68dcf5b4224161aabf25cf2931737667c11f"
  },
  {
    "k": "p40",
    "p": "src/components/UndoBar.tsx",
    "ref": "e473d98d6c1bc5bb87fa2c95cb5ed93f732bd31c",
    "sha": "0fe380dd660f3bfe6c246ff98f6bb025d84a6160"
  }
];
function readExact(ref,p){return execFileSync("git",["show",ref+":"+p],{encoding:"utf8",maxBuffer:1048576});}
const sources=manifest.map(x=>({...x,content:readExact(x.ref,x.p)}));
const undoSource={sha:"0e722c3db46a22514d7bda089e2a5eada8701c67",content:readExact("f94f7374fd52552d816d23f5a98c52b2bb9e4fe5","src/services/undo.ts")};

const path=require("node:path"), crypto=require("node:crypto");
const deps=path.resolve(process.env.DODEX_TEST_DEPS || "node_modules");
const rq=n=>require(path.join(deps,n));
const {Window}=rq("happy-dom"), ts=rq("typescript");
const w=new Window({url:"http://fixtures.invalid",settings:{disableJavaScriptFileLoading:true,disableCSSFileLoading:true,disableComputedStyleRendering:false,disableIframePageLoading:true}});
const d=w.document;
for (const name of ["window","document","HTMLElement","HTMLInputElement","HTMLDialogElement","Element","Node","Event","MouseEvent","KeyboardEvent","localStorage","navigator","MutationObserver","getComputedStyle"]) {
 Object.defineProperty(global,name,{value: name==="window"?w:name==="document"?d:name==="getComputedStyle"?w.getComputedStyle.bind(w):w[name],configurable:true,writable:true});
}
global.IS_REACT_ACT_ENVIRONMENT=true;
global.fetch=()=>{throw Error("NETWORK FORBIDDEN")};w.fetch=global.fetch;
const React=rq("react"),{createRoot}=rq("react-dom/client"),reactDOM=rq("react-dom"),icons=rq("lucide-react"),{act}=React;
const e=React.createElement, noop=()=>{};
const got=(x)=>crypto.createHash("sha1").update("blob "+Buffer.byteLength(x.content)+"\0").update(x.content).digest("hex");
for(const x of sources)if(got(x)!==x.sha)throw Error("SOURCE HASH MISMATCH "+x.p);
function runMod(src,imports){
 const out=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React, target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const mod={exports:{}};
 const req=id=>{
 if(id==="react")return React;if(id==="react-dom")return reactDOM;if(id==="lucide-react")return icons;
 if(Object.prototype.hasOwnProperty.call(imports,id))return imports[id];
 throw Error("Unexpected module: "+id)
 };
 new Function("exports","require","module",out)(mod.exports,req,mod);
 return mod.exports;
}
const fixtures={
 "./DofusGlyphs":icons,
 "../data/uiIcons":{DOFUS_UI_ICONS:{},getOfficialQuestCategoryIcon:()=>""},
 "../data/zaaps":{DOFUS_ZAAPS:[]},
 "../services/dofusdb":{fetchQuestsByCategory:()=>{throw Error("FORBIDDEN")}},
 "../services/questGuideEngine":{buildSeriesQuestsFromRoadmap:()=>[],sortCategoryQuests:()=>{throw Error("FORBIDDEN")}},
 "../services/shoppingList":{useShoppingList:()=>({pendingCount:0})},
 "./TreasureHuntView":{TreasureHuntView:()=>e("div",null,"Fixture placeholder")},
 "./ShoppingListPanel":{ShoppingListPanel:()=>e("div",null,"Fixture placeholder")},
 "./QuestStepGuidePanel":{QuestStepGuidePanel:()=>{throw Error("FORBIDDEN")}}
};
const modes=["main","union","minus33","minus39","minus40"];
const report={deps:{react:React.version,dom:rq("happy-dom/package.json").version,ts:ts.version},results:{}};
for(const mode of modes){
 let results=[]; let errors=[];const record=(name,expected,actual)=>results.push({name,expected,actual,ok:Object.is(expected,actual)});
 const choose=(p)=>sources.find(x=>x.p===p&&x.k==="main"&&(mode==="main"||mode==="minus"+(p.includes("SplitSideDrawer")?39:p.includes("UndoBar")?40:33)))||sources.find(x=>x.p===p&&x.k!=="main");
 const src=p=>choose(p).content;
 const undo=runMod(undoSource.content,{}); if(got(undoSource)!==undoSource.sha)throw Error("UNDO HASH");
 const {ConfirmDialog}=runMod(src("src/components/ConfirmDialog.tsx"),{});
 const {useShellShortcuts}=runMod(src("src/hooks/useShellShortcuts.ts"),{});
 const {SplitSideDrawer}=runMod(src("src/components/SplitSideDrawer.tsx"),fixtures);
 const {UndoBar}=runMod(src("src/components/UndoBar.tsx"),{"../services/undo":undo,"./UndoBar.css":{}});
 let counter=0;
 for(const scenario of ["A","B","C","D","E","F","G","H"]){
 let root, mount, host, undone=[], navCalls=[], profileId=mode+scenario;
 function Host(){
 const [activeTool,setActiveTool]=React.useState("zaaps"),[dialog,setDialog]=React.useState(false),
 [tab,setTab]=React.useState("hub"),[paletteOpen,setPaletteOpen]=React.useState(false),
 [sidebar,setSidebar]=React.useState(false),[splitOpen,setSplitOpen]=React.useState(true),[focusMode,setFocusMode]=React.useState(false);
 const focusAfter=React.useRef(false),target=React.useRef(null);
 const desk=React.useMemo(()=>({tabs:["hub","progress","quests"],panes:[],show:noop}),[]);
 useShellShortcuts({desk,activeTab:tab,setActiveTab:setTab,paletteOpen,setPaletteOpen,navigateTo:x=>{navCalls.push(x);setTab(x)},setSidebarCollapsed:setSidebar,setSplitOpen,setFocusMode});
 React.useLayoutEffect(()=>{if(!dialog&&focusAfter.current){focusAfter.current=false;target.current.focus()}},[dialog]);
 host={setActiveTool,setDialog,focusAfter,setSplitOpen};
 return e(React.Fragment,null,
 e("button",{id:"opener",onClick:()=>setDialog(true)},"Open confirmation"),
 e("input",{id:"outside",ref:target}),
 e("div",{id:"state","data-tab":tab,"data-palette":String(paletteOpen),"data-sidebar":String(sidebar),"data-focus":String(focusMode),"data-split":String(splitOpen)}),
 splitOpen?e(SplitSideDrawer,{activeTool,onChangeTool:setActiveTool,onClose:()=>setSplitOpen(false),profile:{id:profileId,completedQuestIds:[]},activeRoadmap:{id:"fixture",name:"Fixture",iconUrl:""},guideFocus:{kind:"roadmap",roadmapId:"fixture"},onChangeGuideFocus:noop,onToggleQuest:noop,onToggleStep:noop,onSetStepsCompleted:noop,onFollowInHud:()=>{throw Error("FORBIDDEN")},onTravel:()=>{throw Error("FORBIDDEN")}}):null,
 e(UndoBar,{profileId,kind:"goal",onUndo:x=>undone.push(x.id)}),
 dialog?e(ConfirmDialog,{title:"Fixture confirmation",confirmLabel:"Confirm",onCancel:()=>setDialog(false),onConfirm:()=>{focusAfter.current=true;setDialog(false)}},e("p",null,"No data touched")):null)
 }
 function focus(x){x.focus()};
 const input=()=>d.querySelector("input[placeholder='Filtrer un Zaap...']");
 const outside=()=>d.querySelector("#outside"),opener=()=>d.querySelector("#opener"),modal=()=>d.querySelector("dialog"),cancel=()=>modal().querySelector("footer button"),confirm=()=>modal().querySelector("footer button:nth-child(2)");
 const undoBtn=()=>d.querySelector(".dodex-undo-stack .dofus-btn-primary");
 const tabBtn=(label)=>[...d.querySelectorAll("aside button")].find(x=>x.textContent.trim()===label);
 const active=()=>{const a=d.activeElement;return a===d.body?"BODY":a===input()?"search":a===outside()?"outside":a===opener()?"opener":a===undoBtn()?"undo":modal()&&a===cancel()?"cancel":modal()&&a===confirm()?"confirm":a?.textContent?.trim()||a?.tagName||"unknown"};
 const k=(target,key,opts={},alreadyPrevented=false)=>{const ev=new w.KeyboardEvent("keydown",{bubbles:true,cancelable:true,key,...opts});if(alreadyPrevented)ev.preventDefault();act(()=>target.dispatchEvent(ev));return ev.defaultPrevented};
 const click=x=>act(()=>x.click());
 const change=x=>act(()=>host.setActiveTool(x));
 const makeUndo=()=>act(()=>undo.pushUndo(profileId,{kind:"goal",label:"Fixture #"+(++counter),goal:{id:"fake"+counter,title:"fixture",category:"",steps:[]},index:0}));
 const test=(label,expected,actual)=>record(scenario+" "+label,expected,actual);
 try{
 mount=d.createElement("div");d.body.appendChild(mount);root=createRoot(mount);act(()=>root.render(e(Host)));
 if(!input())throw Error("Missing exact search control");
 if(scenario==="A"){
 focus(input());makeUndo();test("fresh undo while search focused","search",active());test("undo available",true,!!undoBtn());
 change("cart");test("removed search sends focus to HDV","HDV",active());test("search removed",false,!!input());
 click(undoBtn());test("undo performed once",1,undone.length);test("undo consumed",false,!!undoBtn());
 }
 if(scenario==="B"){
 focus(opener());click(opener());test("initial modal focus","cancel",active());makeUndo();test("undo never steals modal","cancel",active());
 k(d.activeElement,"Tab",{ctrlKey:true});test("modal blocks cycle","hub",d.querySelector("#state").dataset.tab);
 act(()=>modal().dispatchEvent(new w.Event("cancel",{cancelable:true,bubbles:false})));test("cancel returns opener","opener",active());test("modal closed",false,!!modal());test("undo still offered",true,!!undoBtn());
 }
 if(scenario==="C"){
 focus(opener());click(opener());test("native modal open",true,modal().open);click(confirm());
 test("host explicitly focuses next control","outside",active());
 makeUndo();test("fresh undo preserves transferred typing target","outside",active());
 click(undoBtn());test("undo exact once",1,undone.length);
 }
 if(scenario==="D"){
 focus(input());makeUndo();const source=d.activeElement;
 k(source,"Tab",{ctrlKey:true,isComposing:true});test("IME composition does not cycle","hub",d.querySelector("#state").dataset.tab);
 k(d.activeElement,"s",{altKey:true,isComposing:true});test("IME does not close drawer","true",d.querySelector("#state").dataset.split);
 test("outlying shortcut remains focused in search","search",active());
 k(d.activeElement,"Tab",{ctrlKey:true});test("ordinary ctrl tab cycles","progress",d.querySelector("#state").dataset.tab);
 }
 if(scenario==="E"){
 focus(input());change("cart");test("search removal gives HDV focus","HDV",active());
 makeUndo();test("fresh undo may focus from non-text control","undo",active());
 k(d.activeElement,"Tab",{ctrlKey:true},true);test("pre-consumed shortcut no cycle","hub",d.querySelector("#state").dataset.tab);
 k(d.activeElement,"Tab",{ctrlKey:true});test("ordinary cycle remains possible","progress",d.querySelector("#state").dataset.tab);
 }
 if(scenario==="F"){
 focus(outside());change("cart");test("external typing not stolen by drawer","outside",active());
 makeUndo();test("external typing not stolen by undo","outside",active());
 change("zaaps");test("external typing survives return","outside",active());
 }
 if(scenario==="G"){
 focus(input());click(opener()); // simulated keyboard/app invocation; actual modal captures prior search focus
 test("modal opened over drawer","cancel",active());
 change("cart");test("transition does not steal modal","cancel",active());
 makeUndo();test("fresh undo respects still-open modal","cancel",active());
 act(()=>modal().dispatchEvent(new w.Event("cancel",{cancelable:true,bubbles:false})));
 test("dialog closes even after opener vanished",false,!!modal());
 test("removed opener not focused",false,input()===d.activeElement);
 }
 if(scenario==="H"){
 focus(opener());makeUndo();test("undo remains reachable when no typing","undo",active());change("cart");
 test("drawer does not steal undo focus","undo",active());
 k(d.activeElement,"k",{ctrlKey:true},true);test("pre-consumed palette shortcut no toggle","false",d.querySelector("#state").dataset.palette);
 click(undoBtn());test("undo callback once",1,undone.length);
 }
 }catch(err){errors.push({scenario,error:err.stack});}
 finally {if(root)act(()=>root.unmount());mount?.remove();d.querySelector(".dodex-undo-stack")?.remove();localStorage.clear();}
 }
 report.results[mode]={pass:results.filter(x=>x.ok).length,total:results.length,fail:results.filter(x=>!x.ok),errors};
}
console.log(JSON.stringify(report));

if (Object.values(report.results).some(x=>x.errors.length||x.total!==36) || report.results.union.pass!==36 || report.results.main.pass===36 || ["minus33","minus39","minus40"].some(x=>report.results[x].pass===36))process.exitCode=1;
