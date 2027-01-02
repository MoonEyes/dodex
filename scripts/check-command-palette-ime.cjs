// Synthetic keyboard/composition regression for CommandPalette. No game, Electron, IPC,
// DofusDB, or network: remote methods are throwing stubs, local entries are fictional.
// Run with an existing dependency directory containing React18, ReactDOM18, TypeScript,
// HappyDOM (DODEX_TEST_DEPS=/path/to/package-dir if separate from the checkout).
// Does not install dependencies or invoke check:data.
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '..');
const localRequire = createRequire(path.join(process.env.DODEX_TEST_DEPS || root, 'package.json'));
const ts = localRequire('typescript'), React = localRequire('react');
const S = { cand: fs.readFileSync(path.join(root, 'src/components/CommandPalette.tsx'), 'utf8') };
(async()=>{
const {Window}=await import(pathToFileURL(localRequire.resolve('happy-dom')).href);const w=new Window({settings:{disableJavaScriptEvaluation:true,disableJavaScriptFileLoading:true,disableCSSFileLoading:true,disableIframePageLoading:true,disableComputedStyleRendering:true,disableErrorCapturing:true}});
global.window=w;global.document=w.document;global.HTMLElement=w.HTMLElement;global.Node=w.Node;global.Event=w.Event;global.KeyboardEvent=w.KeyboardEvent;global.CompositionEvent=w.CompositionEvent;global.CustomEvent=w.CustomEvent;global.IS_REACT_ACT_ENVIRONMENT=true;
Object.defineProperty(global,'navigator',{value:w.navigator,configurable:true});
const rd=localRequire('react-dom'),{createRoot}=localRequire('react-dom/client'),{act}=React;
if(!w.HTMLElement.prototype.scrollIntoView)w.HTMLElement.prototype.scrollIntoView=()=>{};
if(!w.HTMLElement.prototype.scrollTo)w.HTMLElement.prototype.scrollTo=()=>{};
const icons=new Proxy({},{get:()=>()=>null});
function component(mode){
 const js=ts.transpileModule(S[mode],{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
 const mod={exports:{}};
 const req=n=>{switch(n){case 'react':return React;case 'react-dom':return rd;case 'lucide-react':return icons;case './EclipseNav':return {SectionNav:p=>React.createElement('nav',null,p.children)};case './Desk':return {Details:p=>React.createElement('span',{'data-entry':p.e.id},p.e.title),pages:[]};case '../services/dofusdb':return {searchEquipmentItems:()=>{throw Error('forbidden network')},searchQuests:()=>{throw Error('forbidden network')}};case '../data/roadmaps':return {DOFUS_ROADMAPS:[]};case '../data/progressionGuides':return {PROGRESSION_GUIDES:[]};case '../data/dungeons':return {DUNGEON_BOSSES:[]};case '../data/metaStuffs':return {META_STUFFS:[],requiredLevel:()=>0};case '../data/zaaps':return {DOFUS_ZAAPS:[]};case '../data/uiIcons':return {DOFUS_UI_ICONS:{}};case '../data/wantedAndJobs':return {WANTED_MONSTERS:[]};case '../data/dreamsData':return {DREAM_MODIFIERS:[]};default:throw Error(n)}};
 new Function('require','exports','module',js)(req,mod.exports,mod);return mod.exports.CommandPalette;
}
const entries=[{id:'page-a',title:'Fixture A',subtitle:'Alphabet',group:'fixture'},{id:'tool-treasure-hunt',title:'Fixture B',subtitle:'Tool',group:'fixture'},{id:'item-123',title:'Fixture C',subtitle:'Item',group:'fixture'}];
async function ui(mode,opt={}){
 const x={visit:[],floating:[],pages:[],tools:0,close:0,travel:0,show:[],stars:[]};const C=component(mode),el=document.createElement('div'),outside=document.createElement('button');document.body.appendChild(el);document.body.appendChild(outside);const root=createRoot(el);let alive=true;
 const desk={mode:'Favoris',favorites:opt.empty?[]:entries,history:[],visit:e=>x.visit.push(e.id),floating:e=>x.floating.push(e.id),marked:()=>false,star:e=>x.stars.push(e.id),show:v=>x.show.push(v),clear:()=>{}};
 x.props={desk,open:true,onPage:id=>x.pages.push(id),onClose:()=>x.close++,onTravel:()=>x.travel++,onSelectGuide:()=>{},onSelectBoss:()=>{},onSelectStuff:()=>{},onOpenHunt:()=>x.tools++,onOpenLiveQuest:()=>{},...opt};
 x.render=async(patch={})=>{Object.assign(x.props,patch);await act(async()=>root.render(opt.strict?React.createElement(React.StrictMode,null,React.createElement(C,x.props)):React.createElement(C,x.props)))};
 x.input=()=>document.querySelector('.ds-search input');x.active=()=>document.querySelector('.ds-row[aria-current="true"] b')?.textContent;
 x.outside=outside;
 x.key=async(key,props={},target=x.input())=>{const e=new w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...props});if(props.keyCode!==undefined&&e.keyCode!==props.keyCode)Object.defineProperty(e,'keyCode',{value:props.keyCode});if(props.isComposing!==undefined&&e.isComposing!==props.isComposing)Object.defineProperty(e,'isComposing',{value:props.isComposing});await act(async()=>target.dispatchEvent(e));return e.defaultPrevented};
 x.comp=async(type,target=x.input())=>{const e=new w.CompositionEvent(type,{bubbles:true,cancelable:true,data:'fixture'});await act(async()=>target.dispatchEvent(e))};
 x.blur=async()=>await act(async()=>outside.focus());
 x.clickRow=async(i)=>await act(async()=>document.querySelectorAll('.ds-row>button:first-child')[i].click());
 x.unmount=async()=>{if(!alive)return;await act(async()=>root.unmount());el.remove();outside.remove();alive=false};
 await x.render();return x
}
const rec=[];
async function run(mode,name,f,opt={}){let x;try{x=await ui(mode,opt);rec.push([mode,name,!!await f(x)])}catch(e){rec.push([mode,name,false,String(e)])}finally{await x?.unmount()}}
for(let mode of ['cand']){
 const q=(n,f,opt)=>run(mode,n,f,opt);
 for(let key of ['Enter','Escape','ArrowDown','ArrowUp'])for(let flag of ['isComposing','keyCode229']){
   await q(key+' '+flag,async x=>{let before=x.active();let prevented=await x.key(key,flag==='isComposing'?{isComposing:true}:{keyCode:229});return !prevented&&x.active()===before&&x.visit.length===0&&x.close===0&&x.pages.length===0});
 }
 await q('composing shift Enter no floating',async x=>{await x.key('ArrowUp');let p=await x.key('Enter',{isComposing:true,shiftKey:true});return !p&&x.visit.length===0&&x.floating.length===0&&x.close===0});
 await q('composing global Escape ignored',async x=>{let p=await x.key('Escape',{isComposing:true},x.outside);return !p&&x.close===0});
 await q('ordinary Enter visit and page',async x=>{let p=await x.key('Enter');return p&&x.visit[0]==='page-a'&&x.pages[0]==='a'&&x.close===1});
 await q('ordinary Escape global close',async x=>{let p=await x.key('Escape',{},x.outside);return p&&x.close===1&&x.visit.length===0});
 await q('ordinary ArrowDown',async x=>{let p=await x.key('ArrowDown');return p&&x.active()==='Fixture B'});
 await q('ordinary ArrowUp wraps',async x=>{let p=await x.key('ArrowUp');return p&&x.active()==='Fixture C'});
 await q('ordinary Shift Enter item floats',async x=>{await x.key('ArrowUp');let p=await x.key('Enter',{shiftKey:true});return p&&x.floating[0]==='item-123'&&x.visit[0]==='item-123'&&x.close===1});
 await q('ordinary Enter tool',async x=>{await x.key('ArrowDown');let p=await x.key('Enter');return p&&x.tools===1&&x.visit[0]==='tool-treasure-hunt'&&x.close===1});
 await q('ordinary nonnav key untouched',async x=>{let p=await x.key('a');return !p&&x.visit.length===0&&x.close===0&&x.active()==='Fixture A'});
 await q('ordinary Arrow outside ignored',async x=>{let p=await x.key('ArrowDown',{},x.outside);return !p&&x.active()==='Fixture A'});
 await q('ordinary Enter outside ignored',async x=>{let p=await x.key('Enter',{},x.outside);return !p&&x.visit.length===0});
 for(let key of ['Enter','Escape','ArrowDown','ArrowUp'])await q('compositionstart with unflagged '+key,async x=>{await x.comp('compositionstart');let before=x.active();let p=await x.key(key);return !p&&x.active()===before&&x.visit.length===0&&x.close===0});
 await q('compositionend permits next ordinary Enter',async x=>{await x.comp('compositionstart');let p=await x.key('Enter');await x.comp('compositionend');let p2=await x.key('Enter');return !p&&p2&&x.visit.length===1&&x.close===1});
 await q('compositionend + keyCode229 then ordinary Enter',async x=>{await x.comp('compositionstart');await x.comp('compositionend');let p=await x.key('Enter',{keyCode:229});let p2=await x.key('Enter');return !p&&p2&&x.visit.length===1&&x.close===1});
 await q('compositionend permits arrows',async x=>{await x.comp('compositionstart');await x.key('ArrowDown');await x.comp('compositionend');let p=await x.key('ArrowDown');return p&&x.active()==='Fixture B'});
 await q('blur clears interrupted composition',async x=>{await x.comp('compositionstart');await x.blur();x.input().focus();let p=await x.key('Enter');return p&&x.visit.length===1});
 await q('close/reopen clears interrupted composition',async x=>{await x.comp('compositionstart');await x.render({open:false});await x.render({open:true});let p=await x.key('Enter');return p&&x.visit.length===1});
 await q('composition does not change ordinary mouse activation',async x=>{await x.comp('compositionstart');await x.clickRow(1);return x.tools===1&&x.visit[0]==='tool-treasure-hunt'&&x.close===1});
 await q('empty composition arrows no preventDefault',async x=>{let p=await x.key('ArrowDown',{isComposing:true});return !p&&x.active()===undefined&&x.close===0},{empty:true});
 await q('strict composition start/end',async x=>{await x.comp('compositionstart');let p=await x.key('Enter');await x.comp('compositionend');let p2=await x.key('Enter');return !p&&p2&&x.visit.length===1&&x.close===1},{strict:true});
}
for(let mode of ['cand']){let v=rec.filter(x=>x[0]===mode);console.log(JSON.stringify({mode,pass:v.filter(x=>x[2]).length,total:v.length,fail:v.filter(x=>!x[2])}))}
console.log('React',React.version,'TS',ts.version,'Node',process.version);if(rec.some(x=>!x[2]))process.exitCode=1;await w.happyDOM.close()
})().catch(e=>{console.error(e);process.exitCode=1});
