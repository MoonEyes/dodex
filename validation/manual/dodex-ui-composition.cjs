'use strict';
// Manual, isolated integration check. Not a CI or Electron entry point.
// node <this-file>.cjs --deps=/absolute/node_modules --checkout=/absolute/dodex --expect=candidate
// Or pass {"settings":"...","nav":"...","keybinds":"..."} on stdin with --stdin.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const args = process.argv.slice(1).filter(x => x.startsWith('--'));
const option = key => args.find(x => x.startsWith('--' + key + '='))?.slice(key.length + 3);
const files = {
  settings: 'src/components/SettingsView.tsx',
  nav: 'src/components/EclipseNav.tsx',
  keybinds: 'src/lib/keybinds.ts',
};
const deps = option('deps');
const checkout = option('checkout');
const stdin = args.includes('--stdin');
const expected = option('expect') || 'candidate';
if (!deps || !path.isAbsolute(deps) || Number(!!checkout) + Number(stdin) !== 1 ||
    !['candidate', 'base', 'without-keybinds', 'without-lifecycle'].includes(expected)) {
  throw Error('Supply absolute --deps, either --checkout or --stdin, and optionally --expect');
}
const sources = stdin ? JSON.parse(fs.readFileSync(0,'utf8')) :
  Object.fromEntries(Object.entries(files).map(([k,p]) => [k,fs.readFileSync(path.join(checkout,p),'utf8')]));
const blobs = Object.fromEntries(Object.keys(files).map(k => {
  if (typeof sources[k] !== 'string') throw Error('Missing source: '+k);
  const bytes = Buffer.from(sources[k], 'utf8');
  return [k, crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')];
}));
const {Window} = require(path.join(deps,'happy-dom'));
const win = new Window({url:'http://localhost/'});
global.window=win;
global.document=win.document;
global.localStorage=win.localStorage;
global.ResizeObserver=win.ResizeObserver;
global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require(path.join(deps,'react'));
const rd=require(path.join(deps,'react-dom'));
const {createRoot}=require(path.join(deps,'react-dom/client'));
const act=React.act||require(path.join(deps,'react-dom/test-utils')).act;
const ts=require(path.join(deps,'typescript'));
const versions=Object.fromEntries(['react','react-dom','happy-dom','typescript'].map(n=>[n,require(path.join(deps,n,'package.json')).version]));
// Only real React, ReactDOM, SettingsView, EclipseNav and keybinds are under test.
// Icons, CSS, dialogs, theme presets and cloud configuration are inert doubles.
// Do not expose Electron's krosmoAPI; keybinds keeps its actual localStorage implementation.
const icons=new Proxy({},{get:(_,key)=>key==='__esModule'?true:()=>null});
const blank=()=>null;
const bad=()=>{throw Error('External action not allowed')};
win.fetch=bad;
global.fetch=bad;
const mods={
  react:React,'react-dom':rd,
  'lucide-react':icons,'./DofusGlyphs':icons,'./NavRailCrest':{NavRailCrest:blank},
  './Companion.css':{},'./EclipseNav.css':{},'./ConfirmDialog':{ConfirmDialog:blank},
  '../services/cloudSync':{loadCloudConfig:()=>({})},'../services/backup':{},
  '../data/themes':{THEME_PRESETS:[],getThemePreset:()=>({id:'test',name:'Test',accent:'#ffffff'})}
};
function compile(src) {
  const out={};
  const result=ts.transpileModule(src,{reportDiagnostics:true,compilerOptions:{
    jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,
    module:ts.ModuleKind.CommonJS,esModuleInterop:true
  }});
  const errors=result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error);
  if(errors.length) throw Error(ts.flattenDiagnosticMessageText(errors[0].messageText,'\n'));
  new Function('require','exports',result.outputText)(name=>{
    if(!Object.hasOwn(mods,name)) throw Error('Unexpected import: '+name);
    return mods[name];
  },out);
  return out;
}
mods['../lib/keybinds']=compile(sources.keybinds);
mods['./EclipseNav']=compile(sources.nav);
const {SettingsView}=compile(sources.settings);
const host=document.createElement('div');
document.body.appendChild(host);
const root=createRoot(host);
const props={
  settings:{accentColor:'#ffffff',uiScale:1,windowOpacity:1},
  profiles:[],dofusWindows:[],customGuides:[],
  onUpdateSettings:bad,onRefreshWindows:bad,onRestoreBackup:bad
};
const btn=label=>[...host.querySelectorAll('button')].find(x=>x.textContent.trim()===label);
async function click(label) {
  if(!btn(label)) throw Error('No button '+label);
  await act(async()=>btn(label).click());
}
async function pressPlus(code,location) {
  const e=new win.KeyboardEvent('keydown',{key:'+',code,location,ctrlKey:true,cancelable:true,bubbles:true});
  await act(async()=>win.dispatchEvent(e));
  return e.defaultPrevented;
}
const binds=()=>mods['../lib/keybinds'].loadKeybinds();
const expectedBits={
  candidate: '11111111', base:'10000000',
  'without-keybinds':'10000111','without-lifecycle':'11111000'
};
(async()=>{
  try {
    const tests={};
    await act(async()=>root.render(React.createElement(SettingsView,props)));
    tests.realNav=!!host.querySelector('nav[aria-label="Catégories de paramètres"]');
    await click('Raccourcis');
    await click('Alt+G');
    await pressPlus('Equal',0);
    tests.mainPlus=!!btn('Ctrl+Plus');
    tests.storedPlus=binds().toggleAll==='Ctrl+Plus';
    await click('Alt+H');
    await pressPlus('NumpadAdd',3);
    tests.keypadPlus=!!btn('Ctrl+numadd');
    tests.distinct=binds().toggleHud==='Ctrl+numadd' && binds().toggleAll==='Ctrl+Plus';
    await click('Alt+L');
    await click('Interface');
    tests.notStolen=!(await pressPlus('NumpadAdd',3));
    tests.notRebound=binds().clickThrough==='Alt+L';
    await click('Raccourcis');
    tests.noCapture=!!btn('Alt+L')&&!btn('Appuie sur une touche…');
    const bits=Object.values(tests).map(Number).join('');
    console.log(JSON.stringify({versions,blobs,tests,pass:Object.values(tests).filter(Boolean).length,
      total:Object.keys(tests).length,expected,matchesExpected:bits===expectedBits[expected]}));
    if(bits!==expectedBits[expected]) process.exitCode=1;
  }finally{
    await act(async()=>root.unmount());
    await win.happyDOM.abort();
  }
})().catch(err=>{console.error(err);process.exitCode=1});
