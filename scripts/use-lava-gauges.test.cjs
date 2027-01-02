// Hook-level regression suite. No browser, GPU, game data or network access.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const hookFile = path.resolve(__dirname, '../src/hooks/useLavaGauges.ts');
const code = ts.transpileModule(fs.readFileSync(hookFile, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
}).outputText;
const TRACK = 'dofus-progress-track', FILL = 'dofus-progress-fill', MARK = 'data-lava';

// Implements only the body/track/fill fixture and observer options used by the
// hook. Batch delivery before the next animation frame matches the ordering
// relevant to these tests. The injected renderer records its public lifecycle.
function fixture() {
  const events = [], frames = new Map(), observers = [], listeners = new Set();
  const calls = [], destroyed = [], failing = new Set();
  let next = 1, cleanup;
  class El {
    constructor(cls = '') { this.cls = cls; this.attrs = new Map(); this.parent = null; this.children = []; }
    get classList() { return { contains: c => this.cls.split(/\s+/).includes(c) }; }
    get isConnected() { return this === root || !!this.parent?.isConnected; }
    matches(sel) { return sel.startsWith('.') && this.classList.contains(sel.slice(1)); }
    closest(sel) { return this.matches(sel) ? this : this.parent?.closest(sel) ?? null; }
    contains(node) { return node === this || this.children.some(c => c.contains(node)); }
    all() { return this.children.flatMap(c => [c, ...c.all()]); }
    querySelector(sel) { return this.all().find(c => c.matches(sel)) ?? null; }
    hasAttribute(k) { return this.attrs.has(k); }
    getAttribute(k) { return this.attrs.get(k) ?? null; }
    setAttribute(k,v) { const old = this.getAttribute(k); this.attrs.set(k,v); emit(this,'attributes',k,old); }
    removeAttribute(k) { if (!this.hasAttribute(k)) return; const old = this.getAttribute(k); this.attrs.delete(k); emit(this,'attributes',k,old); }
    classes(cls) { const old = this.cls; this.cls = cls; emit(this,'attributes','class',old); }
    add(c) { if (c.parent) c.parent.drop(c); this.children.push(c); c.parent = this; emit(this,'childList'); return c; }
    drop(c) { assert.equal(c.parent,this); this.children.splice(this.children.indexOf(c),1); c.parent=null; emit(this,'childList',null,null,[c]); }
  }
  const root = new El(), body = root.add(new El());
  function emit(target,type,attributeName=null,oldValue=null,removedNodes=[]) {
    for (const o of observers) {
      if (!o.root || !(o.root === target || (o.opts.subtree && o.root.contains(target)))) continue;
      if (!o.opts[type] || (type === 'attributes' && o.opts.attributeFilter && !o.opts.attributeFilter.includes(attributeName))) continue;
      events.push([o,{target,type,attributeName,oldValue:o.opts.attributeOldValue?oldValue:null,removedNodes}]);
    }
  }
  class Observer {
    constructor(cb) { this.cb=cb; observers.push(this); }
    observe(el,opts) { this.root=el; this.opts=opts; }
    disconnect() { this.root=null; }
  }
  const media = { matches:false, addEventListener:(_,cb)=>listeners.add(cb), removeEventListener:(_,cb)=>listeners.delete(cb) };
  const ctx = { exports:{}, Element:El, MutationObserver:Observer,
    requestAnimationFrame:cb=>{ const id=next++; frames.set(id,cb); return id; },
    cancelAnimationFrame:id=>frames.delete(id), window:{ matchMedia:()=>media },
    document:{ documentElement:root, body, querySelectorAll:sel=>{
      assert.equal(sel,'.'+TRACK+':not(['+MARK+'])');
      return body.all().filter(n=>n.matches('.'+TRACK) && !n.hasAttribute(MARK));
    }},
    require(id) {
      if (id === 'react') return { useEffect:cb=>{ cleanup=cb(); } };
      if (id !== '../lib/lavaGauge') throw Error('Unexpected import: '+id);
      return { attachLavaGauge:el=>{
        const entry={el, fill:el.querySelector('.'+FILL)}; calls.push(entry);
        return failing.has(el) ? null : {destroy:()=>destroyed.push(entry)};
      }};
    },
  };
  vm.runInNewContext(code,ctx,{filename:hookFile});
  function settle() {
    for (let i=0;i<20;i++) {
      if (!events.length && !frames.size) return;
      const batch=events.splice(0);
      for (const o of observers) {
        const records=batch.filter(([who])=>who===o).map(([,r])=>r);
        if (o.root && records.length) o.cb(records);
      }
      const fs=[...frames.values()]; frames.clear(); fs.forEach(fn=>fn());
    }
    assert.fail('Observer/rAF did not settle');
  }
  return {root,body,calls,destroyed,failing,settle, frames,
    start:()=>ctx.exports.useLavaGauges(), stop:()=>cleanup(),
    reduced(b) { media.matches=b; listeners.forEach(cb=>cb()); },
    track(cls=TRACK,fc=FILL) { const t=body.add(new El(cls)); if(fc!==null)t.add(new El(fc)); return t; },
    el:cls=>new El(cls),
  };
}
function scenario(title,fn) {
  test(title,()=>{ const s=fixture(); s.start(); try { fn(s); } finally { s.stop(); } });
}
scenario('scan attaches once to the effective fill',s=>{ const t=s.track(); s.settle(); assert.deepEqual(s.calls,[{el:t,fill:t.children[0]}]); });
scenario('track without fill stays in CSS mode',s=>{ const t=s.track(TRACK,null); s.settle(); assert.equal(t.hasAttribute(MARK),false); assert.equal(s.calls.length,0); });
scenario('existing foreign marker is preserved',s=>{ const t=s.track(); t.setAttribute(MARK,'other'); s.settle(); assert.equal(s.calls.length,0); assert.equal(t.getAttribute(MARK),'other'); });
scenario('adding a track class without inserting a node attaches',s=>{ const t=s.track('row'); s.settle(); t.classes('row '+TRACK); s.settle(); assert.equal(s.calls.length,1); });
scenario('removing the track class releases the renderer and marker',s=>{ const t=s.track(); s.settle(); t.classes('row'); s.settle(); assert.equal(s.destroyed.length,1); assert.equal(t.hasAttribute(MARK),false); });
scenario('adding fill class to an existing child activates the track',s=>{ const t=s.track(TRACK,'plain'); s.settle(); t.children[0].classes(FILL); s.settle(); assert.equal(s.calls.length,1); });
scenario('removing fill class releases an otherwise connected track',s=>{ const t=s.track(); s.settle(); t.children[0].classes('plain'); s.settle(); assert.equal(s.destroyed.length,1); assert.equal(t.hasAttribute(MARK),false); });
scenario('fill replacement destroys only the previous attachment',s=>{ const t=s.track(); s.settle(); const first=s.calls[0]; t.drop(first.fill); const second=t.add(s.el(FILL)); s.settle(); assert.deepEqual(s.destroyed,[first]); assert.deepEqual(s.calls,[first,{el:t,fill:second}]); });
scenario('stable fill reparented out and back in the same batch survives',s=>{ const t=s.track(); s.settle(); const f=t.children[0]; t.drop(f); t.add(f); s.settle(); assert.equal(s.calls.length,1); assert.equal(s.destroyed.length,0); });
scenario('removing a track cleans its marker even when detached',s=>{ const t=s.track(); s.settle(); s.body.drop(t); s.settle(); assert.equal(s.destroyed.length,1); assert.equal(t.hasAttribute(MARK),false); });
scenario('reinserting a previously released track attaches afresh',s=>{ const t=s.track(); s.settle(); s.body.drop(t); s.settle(); s.body.add(t); s.settle(); assert.equal(s.calls.length,2); assert.equal(s.destroyed.length,1); });
scenario('foreign replacement releases our renderer without removing the new marker',s=>{ const t=s.track(); s.settle(); t.setAttribute(MARK,'foreign'); s.settle(); assert.equal(s.destroyed.length,1); assert.equal(t.getAttribute(MARK),'foreign'); });
scenario('removal of a foreign marker frees a valid track',s=>{ const t=s.track(); t.setAttribute(MARK,'foreign'); s.settle(); t.removeAttribute(MARK); s.settle(); assert.equal(s.calls.length,1); });
scenario('removal of our live marker restarts the renderer',s=>{ const t=s.track(); s.settle(); t.removeAttribute(MARK); s.settle(); assert.equal(s.destroyed.length,1); assert.equal(s.calls.length,2); assert.equal(t.getAttribute(MARK),'1'); });
scenario('failed attachment is not retried on unrelated DOM churn',s=>{ const t=s.track(); s.failing.add(t); s.settle(); s.body.add(s.el('popup')); s.settle(); assert.equal(s.calls.length,1); assert.equal(s.destroyed.length,0); });
scenario('failed attachment retries after an out-and-back move',s=>{ const t=s.track(); s.failing.add(t); s.settle(); s.failing.delete(t); s.body.drop(t); s.body.add(t); s.settle(); assert.equal(s.calls.length,2); assert.equal(s.destroyed.length,0); });
scenario('reduced motion releases a failed marker and allows a later retry',s=>{ const t=s.track(); s.failing.add(t); s.settle(); s.reduced(true); s.settle(); assert.equal(t.hasAttribute(MARK),false); s.failing.delete(t); s.reduced(false); s.settle(); assert.equal(s.calls.length,2); });
scenario('lightweight mode tears down and resumes live gauges',s=>{ s.track(); s.settle(); s.root.classes('ec-lite'); s.settle(); assert.equal(s.destroyed.length,1); s.root.classes(''); s.settle(); assert.equal(s.calls.length,2); });
scenario('ten live contexts max; a failed attachment does not consume one',s=>{ const failed=s.track(); s.failing.add(failed); for(let i=0;i<11;i++)s.track(); s.settle(); assert.equal(s.calls.length,11); assert.equal(s.calls.filter(x=>x.el!==failed).length,10); });
scenario('disconnecting one of ten live tracks admits the waiting track',s=>{ const ts=Array.from({length:11},()=>s.track()); s.settle(); s.body.drop(ts[3]); s.settle(); assert.equal(s.calls.length,11); assert.equal(s.calls.at(-1).el,ts[10]); assert.equal(s.destroyed.length,1); });
test('unmount cleans live and failed markers, cancels pending frame, stops observing',()=>{ const s=fixture(), live=s.track(), failed=s.track(); s.failing.add(failed); s.start(); s.settle(); s.reduced(true); assert.equal(s.frames.size,1); s.stop(); assert.equal(s.frames.size,0); s.reduced(false); s.body.add(s.el('next')); s.settle(); assert.equal(s.calls.length,2); assert.equal(s.destroyed.length,1); assert.equal(live.hasAttribute(MARK),false); assert.equal(failed.hasAttribute(MARK),false); });
