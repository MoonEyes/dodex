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

// Cycle de vie du vrai composant avec hooks/DOM déterministes. Ce n'est pas un rendu Chromium.
test('souris et clavier : timer unique, focus, Échap, écouteurs et nettoyage', () => {
  const values=[], effects=[], timers=new Map(), listeners=new Map(), observers=[];
  let cursor=0, dirty=false, pending=[], nextTimer=0, tree, span, portal;
  const prior={window:global.window,document:global.document,Node:global.Node,ResizeObserver:global.ResizeObserver};
  const viewport={width:375,height:220};
  let rect=anchor(165,120,45), size={width:210,height:70};
  class FakeNode { contains(value){return value===nested;} }
  const nested=new FakeNode();
  const anchorNode=new FakeNode(); anchorNode.getBoundingClientRect=()=>rect;
  const bubbleNode={style:{},getBoundingClientRect:()=>({width:Math.min(size.width,parseFloat(bubbleNode.style.maxWidth)||size.width),height:Math.min(size.height,parseFloat(bubbleNode.style.maxHeight)||size.height)})};
  global.Node=FakeNode;
  global.document={body:{},documentElement:{get clientWidth(){return viewport.width;},get clientHeight(){return viewport.height;}}};
  global.window={innerWidth:375,innerHeight:220,setTimeout:fn=>{timers.set(++nextTimer,fn);return nextTimer;},clearTimeout:id=>timers.delete(id),
    addEventListener:(type,fn,capture)=>listeners.set(type,{fn,capture}),removeEventListener:(type,fn,capture)=>{
      if(listeners.get(type)?.fn===fn&&listeners.get(type)?.capture===capture)listeners.delete(type);
    }};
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
      if(portal?.child?.props.ref)portal.child.props.ref.current=bubbleNode;
      for(const effect of pending)effect();
    }while(dirty);
  }
  function call(name,event={}){span.props[name]({...event,currentTarget:anchorNode});render();}
  function tick(){for(const [id,fn] of [...timers]){timers.delete(id);fn();}render();}
  function outside(){return !portal||portal.child.props.style.visibility==='hidden';}
  function key(){let prevented=false,stopped=false;call('onKeyDown',{key:'Escape',preventDefault:()=>{prevented=true;},stopPropagation:()=>{stopped=true;}});return [prevented,stopped];}
  try {
    render();
    call('onMouseEnter');call('onMouseEnter');assert.equal(timers.size,1);
    call('onMouseLeave');assert.equal(timers.size,0);assert.ok(outside());
    call('onMouseEnter');tick();assert.ok(!outside());
    assert.equal(portal.child.props.role,'tooltip');
    assert.equal(span.props.children[0].props['aria-describedby'],'existing tip-test');
    assert.equal(listeners.size,2);assert.equal(listeners.get('scroll').capture,true);
    assert.deepEqual(observers.at(-1).observed,[anchorNode,bubbleNode]);
    const oldTop=portal.child.props.style.top;
    rect=anchor(165,145,45);listeners.get('scroll').fn();render();
    assert.notEqual(portal.child.props.style.top,oldTop);
    viewport.width=240;listeners.get('resize').fn();render();
    assert.ok(portal.child.props.style.left>=0 && portal.child.props.style.left+bubbleNode.getBoundingClientRect().width<=240);
    rect=anchor(12,-100,24);listeners.get('scroll').fn();render();assert.ok(outside());
    rect=anchor(12,80,24);listeners.get('scroll').fn();render();assert.ok(!outside());
    call('onMouseLeave');assert.ok(outside());assert.equal(listeners.size,0);assert.equal(observers.at(-1).closed,true);
    call('onFocus',{relatedTarget:null});tick();assert.ok(!outside());
    call('onBlur',{relatedTarget:nested});assert.ok(!outside());
    assert.deepEqual(key(),[true,true]);assert.ok(outside());
    call('onBlur',{relatedTarget:null});call('onFocus',{relatedTarget:null});
    assert.deepEqual(key(),[false,false]);assert.equal(timers.size,0);assert.ok(outside());
    call('onBlur',{relatedTarget:null});call('onFocus',{relatedTarget:null});tick();
    assert.ok(!outside());call('onBlur',{relatedTarget:null});assert.ok(outside());
    call('onMouseEnter');call('onMouseDown');tick();assert.ok(outside());
    call('onMouseLeave');call('onMouseEnter');assert.equal(timers.size,1);
  } finally {
    for(const effect of effects)effect?.cleanup?.();
    assert.equal(timers.size,0);assert.equal(listeners.size,0);
    for(const observer of observers)assert.equal(observer.closed,true);
    for(const [name,value] of Object.entries(prior))global[name]=value;
  }
});

test('infobulles : viewport réel, clavier, défilement et redimensionnement', { skip: !browser && 'Chromium local non disponible' }, () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'dodex-tooltip-'));
  const child = path.join(temp, 'probe.html'), parent = path.join(temp, 'index.html'), bundle = path.join(temp, 'probe.js');
  const app = buildSync({
    stdin: { contents: `
      import React from 'react';
      import {createRoot} from 'react-dom/client';
      import {flushSync} from 'react-dom';
      import {DofusTooltip} from './src/components/DofusTooltip';
      const specs = [
        ['top','top',8,8],
        ['bottom','bottom',333,184],
        ['right','right',333,95],
        ['center','top',162,120],
        ['keyboard','bottom',70,70],
      ];
      function Tip({id,position}) {
        return <DofusTooltip delayMs={0} position={position} content={<span style={{display:'block',width:190}}>Information de test, plusieurs lignes pour visualiser la bulle.</span>}>
          <button id={id} style={{width:32,height:24}} aria-describedby={id==='keyboard'?'existing':undefined}>i</button>
        </DofusTooltip>;
      }
      flushSync(()=>createRoot(document.getElementById('root')).render(<>
        <span id="existing">Description existante</span>
        {specs.map(([id,position,left,top])=><div key={id} style={{position:'absolute',left,top}}><Tip id={id} position={position}/></div>)}
        <div id="scroller" style={{position:'absolute',left:80,top:120,width:70,height:70,overflow:'auto'}}>
          <div style={{height:320,paddingTop:24}}><Tip id="scroll" position="right"/></div>
        </div><button id="outside" style={{position:'absolute',top:1,left:180}}>Autre</button>
      </>));
      const wait=()=>new Promise(r=>setTimeout(r,80));
      const bubble=()=>document.querySelector('.dofus-tooltip-bubble');
      const el=id=>document.getElementById(id);
      const event=(id,type)=>el(id).dispatchEvent(new MouseEvent(type,{bubbles:true,relatedTarget:document.body}));
      function inside() {
        const r=bubble()?.getBoundingClientRect();
        return !!r&&r.left>=0&&r.top>=0&&r.right<=innerWidth+.01&&r.bottom<=innerHeight+.01;
      }
      const result={viewport:[innerWidth,innerHeight],checks:{}};
      (async()=>{
        for(const [id,position] of specs.slice(0,4)) {
          event(id,'mouseover');await wait();
          result.checks[id+'Inside']=inside();
          if(id==='center') result.checks.centerPreferred=!!bubble()&&bubble().getBoundingClientRect().bottom<=el(id).getBoundingClientRect().top;
          event(id,'mouseout');await wait();
          result.checks[id+'Hide']=!bubble();
        }
        el('keyboard').focus();await wait();
        result.checks.keyboardShows=inside();
        const desc=el('keyboard').getAttribute('aria-describedby')?.split(/\\s+/)||[];
        result.checks.keyboardDescription=!!bubble()?.id&&bubble().getAttribute('role')==='tooltip'&&desc.includes(bubble().id)&&desc.includes('existing');
        el('keyboard').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));await wait();
        result.checks.escapeHides=!bubble();
        el('outside').focus();el('keyboard').focus();await wait();
        result.checks.keyboardReopens=inside();
        el('outside').focus();await wait();
        result.checks.blurHides=!bubble();
        event('scroll','mouseover');await wait();
        const before=bubble()?.getBoundingClientRect().top;
        el('scroller').scrollTop=16;await wait();
        const after=bubble()?.getBoundingClientRect().top;
        result.checks.scrollRepositions=Number.isFinite(before)&&Number.isFinite(after)&&Math.abs(before-after)>1&&inside();
        event('scroll','mouseout');await wait();
        event('center','mouseover');await wait();
        parent.postMessage({resize:true},'*');await wait();await wait();
        result.checks.resizeRepositions=innerWidth===240&&inside();
        parent.postMessage({result},'*');
      })().catch(e=>parent.postMessage({error:String(e)},'*'));
    `, resolveDir: root, loader: 'tsx' },
    write: false, bundle: true, platform: 'browser', format: 'iife', define: { 'process.env.NODE_ENV': '"production"' },
  }).outputFiles[0].text;
  const css = fs.readFileSync(path.join(root, 'src/index.css'), 'utf8').match(/\.dofus-tooltip-bubble\s*\{[^}]+\}/)?.[0] ?? '';
  try {
    fs.writeFileSync(bundle,app);
    fs.writeFileSync(child, '<!doctype html><meta charset="utf-8"><style>body{margin:0}'+css+'</style><div id="root"></div><script src="probe.js"></script>');
    fs.writeFileSync(parent, '<!doctype html><meta charset="utf-8"><iframe id="frame" style="border:0;width:375px;height:220px" src="probe.html"></iframe><pre id="result"></pre><script>window.addEventListener("message",e=>{if(e.data.resize)document.getElementById("frame").style.width="240px";else if(e.data.result||e.data.error)document.getElementById("result").textContent=JSON.stringify(e.data)})</script>');
    const proc = spawnSync(browser, ['--headless', '--disable-gpu', '--no-sandbox', '--disable-background-networking', '--disable-extensions', '--no-first-run', '--no-default-browser-check', '--virtual-time-budget=7000', '--dump-dom', require('node:url').pathToFileURL(parent).href], { encoding:'utf8', timeout:30000, maxBuffer:4_000_000 });
    assert.equal(proc.status, 0, proc.stderr || String(proc.error || 'Chromium échoué'));
    const raw = proc.stdout.match(/<pre id="result">([^<]+)<\/pre>/)?.[1];
    assert.ok(raw, 'le navigateur doit remettre son résultat');
    const data = JSON.parse(raw.replace(/&amp;/g,'&').replace(/&quot;/g,'"'));
    assert.equal(data.error, undefined);
    assert.deepEqual(data.result.viewport,[375,220]);
    const failed=Object.entries(data.result.checks).filter(([,ok])=>!ok).map(([name])=>name);
    assert.deepEqual(failed,[],JSON.stringify(data.result));
  } finally {
    for(const file of [child,parent,bundle]) if(fs.existsSync(file))fs.unlinkSync(file);
    fs.rmdirSync(temp);
  }
});

