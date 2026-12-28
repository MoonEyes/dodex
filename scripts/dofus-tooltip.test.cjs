const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const test = require('node:test');
const { buildSync } = require('esbuild');

const root = path.join(__dirname, '..');
const browser = [
  process.env.DODEX_CHROMIUM,
  '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
  process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Google/Chrome/Application/chrome.exe'),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(p => p && fs.existsSync(p) && spawnSync(p, ['--version'], {encoding:'utf8',timeout:3000}).status === 0);

// Le témoin rouge rejoue le véritable calcul historique ; le candidat expose le calcul pur mesuré.
const file = path.join(root, 'src/components/DofusTooltip.tsx');
const source = fs.readFileSync(file, 'utf8');
const Module = require('node:module');
const ts = require('typescript');
const loaded = new Module(file,module);
loaded.filename = file;
loaded.paths = Module._nodeModulePaths(path.dirname(file));
loaded._compile(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText,file);
const place = loaded.exports.positionTooltip ?? ((rect, box, viewport, position) => {
  const show = source.slice(source.indexOf('const show ='),source.indexOf('const hide ='));
  const transform = source.slice(source.indexOf('const transformByPos:'),source.indexOf('return (',source.indexOf('const transformByPos:')))
    .replace('const transformByPos: Record<string, string>','const transformByPos');
  const actual = new Function('position','rect','viewport',
    'let coords;const anchorRef={current:{getBoundingClientRect:()=>rect}},timerRef={current:null},delayMs=0;'
    +'const window={innerWidth:viewport.width,innerHeight:viewport.height,setTimeout:(cb)=>{cb();return 1}};'
    +'const setCoords=(v)=>{coords=v},setVisible=()=>{};'+show+transform
    +'show();return {coords,transform:transformByPos[position]};')(position,rect,viewport);
  const [dx,dy] = actual.transform.match(/-?\d+%?/g).map(Number.parseFloat);
  return {left:actual.coords.left+dx*box.width/100,top:actual.coords.top+dy*box.height/100};
});
const anchor=(left,top,width=24,height=28)=>({left,top,right:left+width,bottom:top+height,width,height});
const view={width:375,height:220}, box={width:260,height:70};
for(const [label,rect,position] of [
  ['haut-gauche',anchor(12,8),'top'],
  ['bas-droite',anchor(339,184),'bottom'],
  ['bord droit',anchor(339,95),'right'],
  ['bord gauche',anchor(4,95),'left'],
  ['centre',anchor(165,120,45),'top'],
]){
  test('placement visible : '+label,()=>{
    const result=place(rect,box,view,position);
    assert.ok(result.left>=0&&result.top>=0&&result.left+box.width<=view.width&&result.top+box.height<=view.height, JSON.stringify(result));
    if(label==='centre')assert.ok(result.top+box.height<=rect.top);
  });
}

// Cycle de vie du composant exact avec hooks/DOM déterministes.
// Le rectangle et les événements sont synthétiques : aucune prétention de rendu Chromium.
function fixture(callback) {
  const values=[], effects=[], timers=new Map(), listeners=new Map(), observers=[];
  let cursor=0, dirty=false, pending=[], nextTimer=0, tree, span, portal;
  const prior={window:global.window,document:global.document,Node:global.Node,ResizeObserver:global.ResizeObserver};
  const viewport={width:375,height:220};
  let rect=anchor(165,120,45), size={width:210,height:70}, wide=false, overlays=[];
  class FakeNode { contains(value){return value===nested;} matches(selector){return selector===':focus-visible'&&this.keyboardVisible;} }
  const nested=new FakeNode();
  const anchorNode=new FakeNode(); anchorNode.keyboardVisible=true; anchorNode.tagName='BUTTON';anchorNode.getBoundingClientRect=()=>rect;
  const bubbleNode={style:{},scrollTop:0,scrollLeft:0,
    get clientWidth(){return Math.min(size.width,parseFloat(this.style.maxWidth)||size.width);},
    get clientHeight(){return Math.min(size.height,parseFloat(this.style.maxHeight)||size.height);},
    get scrollWidth(){return wide?size.width:this.clientWidth;},get scrollHeight(){return size.height;},
    getBoundingClientRect(){const left=portal?.child?.props.style.left||0,top=portal?.child?.props.style.top||0;return {left,top,right:left+this.clientWidth,bottom:top+this.clientHeight,width:this.clientWidth,height:this.clientHeight};}};
  global.Node=FakeNode;
  global.document={body:{},documentElement:{get clientWidth(){return viewport.width;},get clientHeight(){return viewport.height;}},querySelectorAll:()=>portal?[bubbleNode,...overlays]:overlays};
  const captureFlag=c=>typeof c==='boolean'?c:!!c?.capture;
  global.window={innerWidth:375,innerHeight:220,setTimeout:fn=>{timers.set(++nextTimer,fn);return nextTimer;},clearTimeout:id=>timers.delete(id),
    addEventListener:(type,fn,capture)=>listeners.set(type,{fn,capture:captureFlag(capture)}),
    removeEventListener:(type,fn,capture)=>{if(listeners.get(type)?.fn===fn&&listeners.get(type)?.capture===captureFlag(capture))listeners.delete(type);}};
  global.ResizeObserver=class {constructor(fn){this.fn=fn;this.observed=[];this.closed=false;observers.push(this);}observe(n){this.observed.push(n);}disconnect(){this.closed=true;}};
  const hook=(initial)=>{const i=cursor++;if(!(i in values))values[i]=initial;return i;};
  const useEffect=(fn,deps)=>{const i=cursor++;const old=effects[i];if(!old||!deps||deps.some((v,j)=>v!==old.deps?.[j])){
    pending.push(()=>{old?.cleanup?.();effects[i]={deps,cleanup:fn()};});
  }};
  const React={__esModule:true,Fragment:'fragment',createElement:(type,props,...children)=>({type,props:{...props,children}}),
    cloneElement:(element,props)=>({...element,props:{...element.props,...props}}),
    useState(initial){const i=hook(typeof initial==='function'?initial():initial);return [values[i],change=>{const n=typeof change==='function'?change(values[i]):change;if(!Object.is(n,values[i])){values[i]=n;dirty=true;}}];},
    useRef(initial){const i=hook({current:initial});return values[i];},
    useId(){return values[hook('tip-test')];},useEffect,useLayoutEffect:useEffect};
  React.default=React;
  const mocked=new Module(file,module);mocked.filename=file;mocked.paths=loaded.paths;
  mocked.require=name=>name==='react'?React:name==='react-dom'?{createPortal:(child)=>({type:'portal',child})}:require(name);
  mocked._compile(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText,file);
  let props={content:'Information',children:{type:'button',props:{'aria-describedby':'existing'}},delayMs:140};
  function render(){
    let n=0;
    do{
      if(++n>20)throw new Error('boucle de rendu');
      cursor=0;dirty=false;pending=[];
      tree=mocked.exports.DofusTooltip(props);
      span=tree.props.children[0];portal=tree.props.children[1];
      span.props.ref.current=anchorNode;
      if(portal?.child?.props.ref){portal.child.props.ref.current=bubbleNode;bubbleNode.style.visibility=portal.child.props.style.visibility;}
      else bubbleNode.style.visibility='hidden';
      for(const effect of pending)effect();
    }while(dirty);
  }
  function call(name,event={}){span.props[name]({...event,target:anchorNode,currentTarget:anchorNode});render();}
  function tick(){for(const [id,fn] of [...timers]){timers.delete(id);fn();}render();}
  function outside(){return !portal||portal.child.props.style.visibility==='hidden';}
  function key(key='Escape'){let prevented=false,stopped=false;call('onKeyDown',{key,preventDefault:()=>{prevented=true;},stopPropagation:()=>{stopped=true;}});return [prevented,stopped];}
  function fire(name,event={}){listeners.get(name)?.fn(event);render();}
  function wheel(x,y,deltaY,deltaX=0){let prevented=false,stopped=false;fire('wheel',{clientX:x,clientY:y,deltaY,deltaX,deltaMode:0,cancelable:true,preventDefault:()=>{prevented=true},stopImmediatePropagation:()=>{stopped=true}});return [prevented,stopped];}
  function point(){const r=bubbleNode.getBoundingClientRect();return [r.left+Math.min(5,r.width/2),r.top+Math.min(5,r.height/2)];}
  try {
    render();
    callback({call,tick,outside,key,fire,wheel,point,anchorNode,bubbleNode,viewport,timers,listeners,observers,nested,
      get portal(){return portal},get span(){return span},
      setRect(v){rect=v;},setSize(w,h,nowrap=false){size={width:w,height:h};wide=nowrap;},
      setContent(content){props={...props,content};render();},
      setOverlays(v){overlays=v;},render});
  } finally {
    for(const effect of effects)effect?.cleanup?.();
    assert.equal(timers.size,0);assert.equal(listeners.size,0);
    for(const observer of observers)assert.equal(observer.closed,true);
    for(const [name,value] of Object.entries(prior))global[name]=value;
  }
}

test('souris et clavier : timer unique, focus, Échap, écouteurs et nettoyage', () => fixture(f=>{
  f.call('onMouseEnter');f.call('onMouseEnter');assert.equal(f.timers.size,1);
  f.call('onMouseLeave');assert.equal(f.timers.size,0);assert.ok(f.outside());
  f.call('onMouseEnter');f.tick();assert.ok(!f.outside());
  assert.equal(f.portal.child.props.role,'tooltip');
  assert.equal(f.span.props.children[0].props['aria-describedby'],'existing tip-test');
  assert.equal(f.listeners.size,2);assert.equal(f.listeners.get('scroll').capture,true);
  assert.deepEqual(f.observers.at(-1).observed,[f.anchorNode,f.bubbleNode]);
  const oldTop=f.portal.child.props.style.top;
  f.setRect(anchor(165,145,45));f.fire('scroll');
  assert.notEqual(f.portal.child.props.style.top,oldTop);
  f.viewport.width=240;f.fire('resize');
  assert.ok(f.portal.child.props.style.left>=0 && f.portal.child.props.style.left+f.bubbleNode.getBoundingClientRect().width<=240);
  f.setRect(anchor(12,-100,24));f.fire('scroll');assert.ok(f.outside());
  f.setRect(anchor(12,80,24));f.fire('scroll');assert.ok(!f.outside());
  f.call('onMouseLeave');assert.ok(f.outside());assert.equal(f.listeners.size,0);assert.equal(f.observers.at(-1).closed,true);
  f.call('onFocus',{relatedTarget:null});f.tick();assert.ok(!f.outside());
  f.call('onBlur',{relatedTarget:f.nested});assert.ok(!f.outside());
  assert.deepEqual(f.key(),[true,true]);assert.ok(f.outside());
  f.call('onBlur',{relatedTarget:null});f.call('onFocus',{relatedTarget:null});
  assert.deepEqual(f.key(),[false,false]);assert.equal(f.timers.size,0);assert.ok(f.outside());
  f.call('onBlur',{relatedTarget:null});f.call('onFocus',{relatedTarget:null});f.tick();
  assert.ok(!f.outside());f.call('onBlur',{relatedTarget:null});assert.ok(f.outside());
  f.call('onMouseEnter');f.call('onMouseDown');f.tick();assert.ok(f.outside());
  f.call('onMouseLeave');f.call('onMouseEnter');assert.equal(f.timers.size,1);
}));

test('clic puis re-survol et sortie : le focus pointeur ne retient pas la bulle',()=>fixture(f=>{
  f.call('onMouseEnter');f.tick();f.call('onMouseDown');
  f.anchorNode.keyboardVisible=false;f.call('onFocus',{relatedTarget:null});
  f.call('onMouseLeave');f.tick();assert.ok(f.outside());
  f.call('onMouseEnter');f.tick();assert.ok(!f.outside());
  f.call('onMouseLeave');f.tick();assert.ok(f.outside(),'la bulle de survol doit disparaître malgré focus souris');
}));
test('retour fenêtre après clic : focus souris sans survol ne rouvre pas',()=>fixture(f=>{
  f.call('onMouseEnter');f.tick();f.call('onMouseDown');f.anchorNode.keyboardVisible=false;
  f.call('onFocus',{relatedTarget:null});f.call('onMouseLeave');
  f.call('onBlur',{relatedTarget:null});f.call('onFocus',{relatedTarget:null});f.tick();
  assert.ok(f.outside());assert.equal(f.timers.size,0);
}));
test('bulle haute : molette réelle de la fixture, sans interception hors rectangle ni aux limites',()=>fixture(f=>{
  f.setSize(210,850);f.call('onMouseEnter');f.tick();assert.ok(!f.outside());
  assert.equal(f.portal.child.props.style.pointerEvents,'none','les clics traversent aussi la bulle haute');
  assert.ok(f.listeners.has('wheel'));assert.ok(f.listeners.has('mousemove'));
  assert.deepEqual(f.wheel(-1,-1,120),[false,false]);assert.equal(f.bubbleNode.scrollTop,0);
  f.call('onMouseLeave');const [x,y]=f.point();f.fire('mousemove',{clientX:x,clientY:y});f.tick();assert.ok(!f.outside());
  assert.deepEqual(f.wheel(x,y,120),[true,true]);assert.equal(f.bubbleNode.scrollTop,120);
  f.bubbleNode.scrollTop=f.bubbleNode.scrollHeight-f.bubbleNode.clientHeight;
  assert.deepEqual(f.wheel(x,y,120),[false,false],'la page récupère la molette au bord');
  assert.deepEqual(f.wheel(x,y,-80),[true,true]);
  f.fire('mousemove',{clientX:-1,clientY:-1});f.tick();assert.ok(f.outside());assert.equal(f.listeners.size,0);
}));
test('clavier bulle haute : PageDown/Up, Escape, Espace non capturé',()=>fixture(f=>{
  f.setSize(210,850);f.call('onFocus',{relatedTarget:null});f.tick();assert.ok(!f.outside());
  assert.deepEqual(f.key('PageDown'),[true,true]);assert.ok(f.bubbleNode.scrollTop>0);
  assert.deepEqual(f.key('PageUp'),[true,true]);assert.equal(f.bubbleNode.scrollTop,0);
  assert.deepEqual(f.key(' '),[false,false]);assert.deepEqual(f.key('Enter'),[false,false]);
  assert.deepEqual(f.key('Escape'),[true,true]);assert.ok(f.outside());
}));
test('bulle haute focalisée : tabulation hors ancre ferme immédiatement',()=>fixture(f=>{
  f.setSize(210,850);f.call('onFocus',{relatedTarget:null});f.tick();assert.ok(!f.outside());
  f.call('onBlur',{relatedTarget:null});assert.ok(f.outside());
}));
test('bulle haute survolée : sortie de la fenêtre et perte de focus la ferment',()=>{
  for(const leave of [f=>f.fire('mouseout',{relatedTarget:null}),f=>f.fire('blur')])fixture(f=>{
    f.setSize(210,850);f.call('onMouseEnter');f.tick();const [x,y]=f.point();
    f.call('onMouseLeave');f.fire('mousemove',{clientX:x,clientY:y});f.tick();assert.ok(!f.outside(),'la bulle survolée reste');
    f.fire('mouseout',{relatedTarget:f.nested});f.tick();assert.ok(!f.outside(),'passer d’un élément à l’autre ne ferme pas');
    leave(f);f.tick();assert.ok(f.outside());
  });
});
test('bulle haute au clavier, souris posée dessus : Tab la ferme',()=>fixture(f=>{
  f.setSize(210,850);f.call('onFocus',{relatedTarget:null});f.tick();const [x,y]=f.point();
  f.fire('mousemove',{clientX:x,clientY:y});f.call('onBlur',{relatedTarget:null});assert.ok(f.outside());
}));
test('bulle horizontale trop large : défilement horizontal à la molette/flèches',()=>fixture(f=>{
  f.setSize(650,70,true);f.call('onFocus',{relatedTarget:null});f.tick();assert.ok(!f.outside());
  const [x,y]=f.point();assert.deepEqual(f.wheel(x,y,50),[true,true]);assert.equal(f.bubbleNode.scrollLeft,50);
  assert.deepEqual(f.key('ArrowRight'),[true,true]);assert.equal(f.bubbleNode.scrollLeft,82);
}));
test('bulle normale : pas de capture molette et clic traversant',()=>fixture(f=>{
  f.call('onMouseEnter');f.tick();assert.ok(!f.outside());assert.equal(f.listeners.has('wheel'),false);
  assert.equal(f.portal.child.props.style.pointerEvents,'none');const [x,y]=f.point();
  assert.deepEqual(f.wheel(x,y,100),[false,false]);assert.equal(f.bubbleNode.scrollTop,0);
}));
test('la bulle supérieure seule peut capter la molette',()=>fixture(f=>{
  f.setSize(210,850);f.call('onMouseEnter');f.tick();const [x,y]=f.point();
  f.setOverlays([{style:{visibility:'visible'},getBoundingClientRect:()=>({left:x-1,top:y-1,right:x+20,bottom:y+20})}]);
  assert.deepEqual(f.wheel(x,y,100),[false,false]);assert.equal(f.bubbleNode.scrollTop,0);
}));
test('ancre hors écran : Échap ne consomme pas le raccourci parent',()=>fixture(f=>{
  f.call('onFocus',{relatedTarget:null});f.tick();f.setRect(anchor(12,-100,24));f.fire('scroll');
  assert.ok(f.outside());assert.deepEqual(f.key('Escape'),[false,false]);assert.ok(f.outside());
}));
test('contenu vide : aucune bulle ni timer',()=>fixture(f=>{
  f.setContent('');f.call('onMouseEnter');assert.equal(f.timers.size,0);f.tick();assert.ok(f.outside());
}));

test('infobulles : Chromium réel en temps réel, clavier, molette, défilement et redimensionnement',
  { skip: !browser && 'Chromium local non disponible', timeout: 60000 }, async () => {
  // Pas de --virtual-time-budget / --dump-dom : attendre les vrais événements
  // de layout et agir via le protocole DevTools (souris, clavier, molette).
  const {spawn}=require('node:child_process');
  const {pathToFileURL}=require('node:url');
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'dodex-tooltip-'));
  const child=path.join(temp,'probe.html'),bundle=path.join(temp,'probe.js'),profile=path.join(temp,'profile');
  let proc,ws,serial=0,stderr='',exited=false;
  const pending=new Map();
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const app=buildSync({
    stdin:{contents:`
      import React from 'react';
      import {createRoot} from 'react-dom/client';
      import {flushSync} from 'react-dom';
      import {DofusTooltip} from './src/components/DofusTooltip';
      const specs=[['top','top',8,8],['bottom','bottom',333,184],['right','right',333,95],['center','top',162,120],['keyboard','bottom',70,70]];
      window.clicks={};window.parentEscapes=0;document.addEventListener('keydown',e=>{if(e.key==='Escape')window.parentEscapes++});
      function Tip({id,position,long=false}) {
        const content=long?<div style={{width:190}}>{Array.from({length:80},(_,i)=><div key={i}>Ligne de test {i+1}</div>)}</div>:
          <span style={{display:'block',width:190}}>Information de test, plusieurs lignes pour visualiser la bulle.</span>;
        return <DofusTooltip delayMs={0} position={position} content={content}>
          <button id={id} style={{width:32,height:24}} aria-describedby={id==='keyboard'?'existing':undefined}
            onClick={()=>window.clicks[id]=(window.clicks[id]||0)+1}>{id}</button>
        </DofusTooltip>;
      }
      flushSync(()=>createRoot(document.getElementById('root')).render(<>
        <span id="existing">Description existante</span>
        {specs.map(([id,position,left,top])=><div key={id} style={{position:'absolute',left,top}}><Tip id={id} position={position}/></div>)}
        <div id="scroller" style={{position:'absolute',left:80,top:120,width:70,height:70,overflow:'auto'}}>
          <div style={{height:320,paddingTop:24}}><Tip id="scroll" position="right"/></div>
        </div><button id="outside" style={{position:'absolute',top:1,left:180}}>Autre</button>
        <div style={{position:'absolute',left:10,top:184}}><Tip id="long" position="top" long /></div>
      </>));window.ready=true;
    `,resolveDir:root,loader:'tsx'},
    write:false,bundle:true,platform:'browser',format:'iife',define:{'process.env.NODE_ENV':'"production"'},
  }).outputFiles[0].text;
  const css=fs.readFileSync(path.join(root,'src/index.css'),'utf8').match(/\.dofus-tooltip-bubble\s*\{[^}]+\}/)?.[0]??'';
  try {
    assert.equal(typeof WebSocket,'function','Node 22+ requis pour l’essai Chromium via CDP');
    fs.writeFileSync(bundle,app);
    fs.writeFileSync(child,'<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow:hidden}'+css+'</style><div id="root"></div><script src="probe.js"></script>');
    proc=spawn(browser,['--headless=new','--disable-gpu','--no-sandbox','--disable-background-networking','--disable-component-update',
      '--disable-extensions','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1',
      '--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
    proc.stderr.on('data',d=>{stderr=(stderr+d.toString()).slice(-4000);});
    proc.on('exit',()=>{exited=true;});
    proc.on('error',e=>{stderr=String(e);exited=true;});
    const portFile=path.join(profile,'DevToolsActivePort');
    // 30 s : une machine de CI chargée dépasse parfois 10 s au démarrage.
    for(let i=0;i<300&&!fs.existsSync(portFile)&&!exited;i++)await wait(100);
    assert.ok(fs.existsSync(portFile),'Chromium doit démarrer CDP : '+stderr);
    const port=Number(fs.readFileSync(portFile,'utf8').split(/\r?\n/)[0]);
    assert.ok(Number.isInteger(port)&&port>0);
    const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(3000)})).json();
    const target=tabs.find(t=>t.type==='page'&&t.webSocketDebuggerUrl);
    assert.ok(target,'cible CDP locale');
    ws=new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('timeout WebSocket CDP')),4000);
      ws.addEventListener('open',()=>{clearTimeout(timer);resolve();},{once:true});
      ws.addEventListener('error',()=>{clearTimeout(timer);reject(Error('connection CDP impossible'));},{once:true});
    });
    ws.addEventListener('message',event=>{
      const msg=JSON.parse(String(event.data)),p=pending.get(msg.id);
      if(!p)return;pending.delete(msg.id);clearTimeout(p.timer);
      msg.error?p.reject(Error(msg.error.message)):p.resolve(msg.result);
    });
    const send=(method,params={})=>new Promise((resolve,reject)=>{
      const id=++serial,timer=setTimeout(()=>{pending.delete(id);reject(Error('timeout CDP '+method));},5000);
      pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));
    });
    const evaluate=async expression=>{
      const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
      if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;
    };
    async function until(expression,label){
      for(let i=0;i<40;i++){if(await evaluate(expression))return;await wait(50);}
      assert.fail('contrôle Chromium '+label);
    }
    await send('Page.enable');await send('Network.enable');
    await send('Network.setBlockedURLs',{urls:['http://*/*','https://*/*']});
    await send('Emulation.setDeviceMetricsOverride',{width:375,height:220,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:pathToFileURL(child).href});
    await until('window.ready===true','montage réel');
    const el=id=>`document.getElementById(${JSON.stringify(id)})`;
    const bubble="document.querySelector('.dofus-tooltip-bubble')";
    const inside=`(()=>{const b=${bubble};if(!b||b.style.visibility!=='visible')return false;const r=b.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth+.01&&r.bottom<=innerHeight+.01})()`;
    const none=`!document.querySelector('.dofus-tooltip-bubble')`;
    const center=async id=>evaluate(`(()=>{const r=${el(id)}.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
    const move=(x,y)=>send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});
    const hover=async id=>move(...await center(id));
    const click=async id=>{const [x,y]=await center(id);await move(x,y);await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});};
    const key=async(key,code,vk)=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key,code,windowsVirtualKeyCode:vk});await send('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode:vk});};
    const tabTo=async id=>{for(let i=0;i<20;i++){if(await evaluate(`document.activeElement?.id===${JSON.stringify(id)} && document.activeElement.matches(':focus-visible')`))return;await key('Tab','Tab',9);await wait(20);}assert.fail('Tab vers '+id);};
    for(const id of ['top','bottom','right','center']){
      await hover(id);await until(inside,id+' visible');
      if(id==='center')assert.equal(await evaluate(`${bubble}.getBoundingClientRect().bottom<=${el(id)}.getBoundingClientRect().top`),true);
      await move(374,0);await until(none,id+' sortie');
    }
    // Clic pointeur, re-survol et départ : aucun focus collant.
    await hover('top');await until(inside,'avant clic');await click('top');await move(374,0);await until(none,'clic ferme');
    assert.equal(await evaluate('window.clicks.top'),1);
    await hover('top');await until(inside,'re-survol');await move(374,0);await until(none,'re-sortie');
    await hover('right');await until(inside,'B seule');
    assert.equal(await evaluate("document.querySelectorAll('.dofus-tooltip-bubble').length"),1);
    await move(374,0);await until(none,'sortie B');
    // Simuler le retour de focus de fenêtre par un focus programmatique
    // du bouton qui vient d'être cliqué, sans actualité clavier.
    await evaluate(`${el('top')}.blur();${el('top')}.focus();true`);await wait(180);assert.equal(await evaluate(none),true);
    await tabTo('keyboard');await until(inside,'Tab focus-visible');
    assert.equal(await evaluate(`(()=>{const b=${bubble};const desc=${el('keyboard')}.getAttribute('aria-describedby').split(/\\s+/);return b.getAttribute('role')==='tooltip'&&desc.includes(b.id)&&desc.includes('existing');})()`),true);
    const parentEsc=await evaluate('window.parentEscapes');
    await key('Escape','Escape',27);await until(none,'Échap visible');assert.equal(await evaluate('window.parentEscapes'),parentEsc);
    await tabTo('outside');await until(none,'sortie clavier');
    // Défilement normal de la page / changement de viewport, en vrais événements.
    await hover('scroll');await until(inside,'scroll avant');
    const before=await evaluate(`${bubble}.getBoundingClientRect().top`);
    // 6 px : le bouton (24 px de haut) reste sous le pointeur, posé en son centre.
    await evaluate(`${el('scroller')}.scrollTop=6;true`);
    await until(`(${inside})&&Math.abs(${bubble}.getBoundingClientRect().top-${before})>1`,'reposition après scroll');
    await move(374,0);await until(none,'sortie scroll');
    await hover('center');await until(inside,'resize avant');
    await send('Emulation.setDeviceMetricsOverride',{width:240,height:220,deviceScaleFactor:1,mobile:false});
    await until(`innerWidth===240&&(${inside})`,'resize réel');
    await move(239,0);await until(none,'sortie resize');
    // La bulle haute reste traversante : molette captée seulement sur son rectangle.
    await hover('long');await until(`(${inside})&&${bubble}.scrollHeight>${bubble}.clientHeight`,'overflow réel');
    assert.equal(await evaluate(`${bubble}.style.pointerEvents`),'none');
    const point=await evaluate(`(()=>{const r=${bubble}.getBoundingClientRect();for(let x=r.left+3;x<r.right-3;x+=5)for(let y=r.top+3;y<r.bottom-3;y+=5){const e=document.elementFromPoint(x,y);if(e===document.body||e===document.documentElement||e?.id==='root')return [x,y];}return [r.left+3,r.top+3];})()`);
    await move(...point);await send('Input.dispatchMouseEvent',{type:'mouseWheel',x:point[0],y:point[1],deltaX:0,deltaY:140});
    await until(`${bubble}&&${bubble}.scrollTop>0`,'molette bulle haute');
    await move(239,0);await until(none,'sortie bulle haute');
    // Pointeur dans la bulle, puis hors de la fenêtre : plus aucun mousemove ensuite.
    await hover('long');await until(inside,'bulle haute avant sortie de fenêtre');
    await move(...point);await wait(300);assert.equal(await evaluate(none),false);
    await evaluate(`document.body.dispatchEvent(new MouseEvent('mouseout',{bubbles:true,relatedTarget:null}));true`);
    await until(none,'sortie de la fenêtre');
    await move(239,0);
    // Au clavier avec la souris posée sur la bulle : Tab ferme la première.
    await tabTo('long');await until(inside,'focus avant Tab');await move(...point);await wait(50);
    await key('Tab','Tab',9);await until(`!${el('long')}.matches(':focus')&&(${none})`,'Tab quitte la bulle haute');
    await move(239,0);
    await tabTo('long');await until(inside,'focus bulle haute');
    await key('PageDown','PageDown',34);await until(`${bubble}&&${bubble}.scrollTop>0`,'PageDown réel');
    await key('Escape','Escape',27);await until(none,'Échap bulle haute');
  } finally {
    for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('CDP fermé'));}
    pending.clear();
    ws?.close();
    if(proc&&!exited){proc.kill();for(let i=0;i<30&&!exited;i++)await wait(100);if(!exited){proc.kill('SIGKILL');for(let i=0;i<20&&!exited;i++)await wait(100);}}
    // Les sous-processus de Chromium écrivent encore un instant après sa fermeture. Un reste dans le
    // dossier temporaire ne doit ni faire échouer le test, ni masquer sa vraie erreur.
    for(let i=0;i<20;i++){
      try{fs.rmSync(temp,{recursive:true,force:true});break;}
      catch(e){if(!['ENOTEMPTY','EBUSY','EPERM'].includes(e.code))throw e;await wait(250);}
    }
  }
});
