const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// Load the actual renderer and its official icon table. No network, Electron
// instance, real canvas, or image is needed to exercise the export entry point.
function load(file, imports = {}) {
  const source = fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', js)(name => {
    assert.ok(Object.hasOwn(imports, name), 'Unexpected import: ' + name);
    return imports[name];
  }, mod, mod.exports);
  return mod.exports;
}
const icons = load('src/data/uiIcons.ts');
const { exportCharacterShowcasePng, renderCharacterShowcaseDataUrl } =
  load('src/utils/exportShowcaseCard.ts', { '../data/uiIcons': icons });

const DEADLINE = 8000;
const input = () => ({
  characterName: 'Héros Test',
  className: 'Classe Test',
  classColor: '#abcdef',
  classSymbolUrl: 'synthetic://class',
  level: 70,
  server: 'Test',
  buildTitle: 'Build Test',
  stats: { pa: 6, pm: 3, po: 0, crit: 10, vit: 100, puiss: 0, str: 10, int: 10, cha: 10, agi: 10, doCrit: 0 },
  itemIcons: [{ name: 'Objet 1', iconUrl: 'synthetic://gear1' }, { name: 'Objet 2', iconUrl: 'synthetic://gear2' }],
  dofusIcons: [{ name: 'Dofus', iconUrl: 'synthetic://dofus' }],
});

function fakeEnvironment(mode = {}) {
  const original = Object.fromEntries(['Image', 'document', 'setTimeout', 'clearTimeout'].map(k => [k, globalThis[k]]));
  let now = 0, next = 0, clicked = 0, created = 0;
  let constructorCalls = 0;
  const pending = new Map(), savedTimers = [], images = [], draws = [], canvases = [], links = [], attached = new Set();
  const gradient = { addColorStop() {} };
  const ctx = new Proxy({}, {
    get(_target, prop) {
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return () => { if (mode.gradientThrow) throw Error('synthetic gradient'); return gradient; };
      if (prop === 'drawImage') return src => { if (mode.drawThrow?.(src)) throw Error('synthetic image draw'); draws.push(src); };
      return () => {};
    },
    set() { return true; },
  });
  const canvas = {
    width: 0, height: 0,
    getContext: () => mode.noContext ? null : ctx,
    toDataURL: () => { created++; if (mode.dataThrow) throw Error('synthetic tainted canvas'); return mode.dataUrl ?? 'data:image/png;base64,TEST'; },
  };
  globalThis.document = {
    createElement(tag) {
      if (tag === 'canvas') {
        if (mode.canvasThrow) throw Error('synthetic canvas creation'); const c = { ...canvas }; canvases.push(c); return c;
      }
      assert.equal(tag, 'a');
      const link = { click: () => { if (mode.clickThrow) throw Error('synthetic download failure'); clicked++; } }; links.push(link); return link;
    },
    querySelector: () => mode.liveCanvas ?? null,
    body: { appendChild(a) { attached.add(a); if (mode.appendThrow) throw Error('synthetic partial attachment'); }, removeChild(a) { attached.delete(a); } },
  };
  globalThis.setTimeout = (fn, delay) => {
    const id = ++next;
    pending.set(id, { fn, due: now + delay }); savedTimers.push(fn);
    return id;
  };
  globalThis.clearTimeout = id => pending.delete(id);
  globalThis.Image = class {
    constructor() {
      constructorCalls++;
      if (mode.throwConstructor?.(constructorCalls)) throw Error('synthetic image constructor');
      this.onload = null; this.onerror = null; this.removed = false; this.naturalWidth = 32; this.naturalHeight = 32;
      images.push(this);
    }
    set src(url) {
      this.url = url;
      assert.equal(this.crossOrigin, 'anonymous');
      this.lateLoad = this.onload; this.lateError = this.onerror;
      const behaviour = mode.forUrl?.(url) ?? 'load';
      if (behaviour === 'throw') throw Error('synthetic src assignment');
      if (behaviour === 'stall') return;
      if (behaviour === 'zero') this.naturalWidth = 0;
      queueMicrotask(() => {
        if (behaviour === 'error') this.onerror?.();
        else this.onload?.();
      });
    }
    removeAttribute(attr) {
      assert.equal(attr, 'src'); this.removed = true;
      // An implementation must be safe even if cancellation synchronously
      // produces an error in the host or a queued callback is already saved.
      this.onerror?.();
    }
  };
  function advance(ms) {
    const end = now + ms;
    while (true) {
      const pair = [...pending.entries()].filter(([, t]) => t.due <= end)
        .sort((a, b) => a[1].due - b[1].due)[0];
      if (!pair) break;
      pending.delete(pair[0]); now = pair[1].due; pair[1].fn();
    }
    now = end;
  }
  return {
    images, draws, pending, savedTimers, canvases, links, attached, advance,
    get clicked() { return clicked; },
    get created() { return created; },
    restore() { for (const [k, v] of Object.entries(original)) globalThis[k] = v; },
  };
}
async function flush() { for (let i = 0; i < 10; i++) await Promise.resolve(); }
function settled(p) {
  const state = { done: false, value: undefined, error: undefined };
  p.then(value => { state.done = true; state.value = value; }, e => { state.done = true; state.error = e; });
  return state;
}
function assertClean(env) {
  assert.equal(env.pending.size, 0, 'all timeout handles cleared');
  assert.ok(env.images.every(i => i.onload === null && i.onerror === null), 'all image handlers detached');
}

test('la carte PNG réussie conserve les dimensions, le nom, les images et un seul téléchargement', async () => {
  const liveCanvas = { width: 300, height: 400 };
  const env = fakeEnvironment({ liveCanvas });
  try {
    assert.equal(await exportCharacterShowcasePng(input()), true);
    assert.equal(env.created, 1); assert.equal(env.clicked, 1);
    assert.equal(env.canvases[0].width, 1200); assert.equal(env.canvases[0].height, 675);
    assert.equal(env.links[0].download, 'DODEX-H_ros_Test-Niv70.png');
    assert.ok(env.draws.includes(liveCanvas));
    assert.equal(env.draws.filter(x => x !== liveCanvas).length, env.images.length);
    assertClean(env);
  } finally { env.restore(); }
});

test('une erreur de chargement reste facultative et ne déclenche pas de temporisation tardive', async () => {
  const env = fakeEnvironment({ forUrl: url => url === 'synthetic://gear2' ? 'error' : 'load' });
  try {
    assert.equal(await exportCharacterShowcasePng(input()), true);
    const bad = env.images.find(i => i.url === 'synthetic://gear2');
    assert.ok(bad); assert.ok(!env.draws.includes(bad));
    assert.equal(env.clicked, 1); assert.equal(env.created, 1);
    assertClean(env);
    env.advance(DEADLINE); bad.lateLoad?.(); await flush();
    assert.equal(env.clicked, 1);
    assert.ok(!env.draws.includes(bad));
  } finally { env.restore(); }
});

test('une ressource sans load/error n’empêche pas le téléchargement au délai borné', async () => {
  const env = fakeEnvironment({ forUrl: url => url === 'synthetic://gear1' ? 'stall' : 'load' });
  try {
    const state = settled(exportCharacterShowcasePng(input()));
    await flush();
    assert.equal(state.done, false);
    assert.equal(env.pending.size, 1, 'only the stalled image still has a timeout');
    env.advance(DEADLINE - 1); await flush();
    assert.equal(state.done, false);
    env.advance(1); await flush();
    assert.equal(state.done, true); assert.equal(state.error, undefined); assert.equal(state.value, true);
    assert.equal(env.clicked, 1); assert.equal(env.created, 1);
    const slow = env.images.find(i => i.url === 'synthetic://gear1');
    assert.equal(slow.removed, true); assert.ok(!env.draws.includes(slow));
    assertClean(env);
    slow.lateLoad?.(); slow.lateError?.(); await flush();
    assert.equal(env.clicked, 1); assert.ok(!env.draws.includes(slow));
  } finally { env.restore(); }
});

test('toutes les catégories bloquées partagent une seule fenêtre et non N délais successifs', async () => {
  const env = fakeEnvironment({ forUrl: () => 'stall' });
  try {
    const data = input();
    data.itemIcons = Array.from({ length: 10 }, (_, n) => ({ name: 'Item ' + n, iconUrl: 'synthetic://g' + n }));
    data.dofusIcons = Array.from({ length: 6 }, (_, n) => ({ name: 'Dofus ' + n, iconUrl: 'synthetic://d' + n }));
    const state = settled(exportCharacterShowcasePng(data));
    await flush();
    assert.equal(env.images.length, 35);
    assert.equal(env.pending.size, env.images.length);
    assert.deepEqual([...new Set([...env.pending.values()].map(x => x.due))], [DEADLINE]);
    env.advance(DEADLINE); await flush();
    assert.equal(state.done, true); assert.equal(state.value, true);
    assert.equal(env.clicked, 1); assert.equal(env.draws.length, 0);
    assert.ok(env.images.every(i => i.removed));
    assertClean(env);
  } finally { env.restore(); }
});

test('une image absente, une construction ou une affectation en échec ne bloque pas la carte', async () => {
  const env = fakeEnvironment({
    throwConstructor: n => n === 1,
    forUrl: url => url === 'synthetic://gear1' ? 'throw' : 'load',
  });
  try {
    const data = input(); data.classSymbolUrl = undefined; data.dofusIcons = [];
    assert.equal(await exportCharacterShowcasePng(data), true);
    assert.ok(!env.images.some(i => i.url === undefined));
    assert.ok(!env.draws.includes(env.images.find(i => i.url === 'synthetic://gear1')));
    assert.equal(env.clicked, 1); assertClean(env);
  } finally { env.restore(); }
});

test('deux exports concurrents gardent chacun leur propre fin et ne mélangent pas les ressources', async () => {
  const env = fakeEnvironment({ forUrl: url => url === 'synthetic://gear1' ? 'stall' : 'load' });
  try {
    const a = settled(exportCharacterShowcasePng(input()));
    const b = input(); b.characterName = 'Deux'; b.itemIcons = [];
    const second = settled(exportCharacterShowcasePng(b));
    await flush();
    assert.equal(second.done, true); assert.equal(second.value, true);
    assert.equal(a.done, false); assert.equal(env.clicked, 1);
    env.advance(DEADLINE); await flush();
    assert.equal(a.done, true); assert.equal(a.value, true);
    assert.equal(env.clicked, 2); assert.equal(env.created, 2); assertClean(env);
  } finally { env.restore(); }
});

test('pas de contexte canvas : aucune image, aucun délai ni téléchargement', async () => {
  const env = fakeEnvironment({ noContext: true });
  try {
    assert.equal(await renderCharacterShowcaseDataUrl(input()), null);
    assert.equal(await exportCharacterShowcasePng(input()), false);
    assert.equal(env.images.length, 0); assert.equal(env.clicked, 0);
    assertClean(env);
  } finally { env.restore(); }
});

test('une image déclarée chargée mais sans dimensions n’est jamais dessinée', async () => {
  const env = fakeEnvironment({
    forUrl: url => url === 'synthetic://gear1' ? 'zero' : 'load',
    drawThrow: img => img.naturalWidth === 0,
  });
  try {
    assert.equal(await exportCharacterShowcasePng(input()), true);
    assert.ok(!env.draws.includes(env.images.find(i => i.url === 'synthetic://gear1')));
    assert.equal(env.clicked, 1); assertClean(env);
  } finally { env.restore(); }
});

test('la panne de dessin d’une illustration ou du canvas vivant est facultative', async () => {
  const liveCanvas = { width: 300, height: 400 };
  const env = fakeEnvironment({
    liveCanvas,
    drawThrow: img => img === liveCanvas || img.url === 'synthetic://gear1' || img.url === './dodex-icon.png',
  });
  try {
    assert.equal(await exportCharacterShowcasePng(input()), true);
    assert.ok(!env.draws.includes(liveCanvas));
    assert.ok(!env.draws.includes(env.images.find(i => i.url === 'synthetic://gear1')));
    assert.equal(env.clicked, 1); assertClean(env);
  } finally { env.restore(); }
});

test('un canvas indisponible, une erreur de composition ou un canvas contaminé renvoie null/false', async () => {
  for (const mode of [{ canvasThrow: true }, { gradientThrow: true }, { dataThrow: true }]) {
    const env = fakeEnvironment(mode);
    try {
      assert.equal(await renderCharacterShowcaseDataUrl(input()), null);
      assert.equal(await exportCharacterShowcasePng(input()), false);
      assert.equal(env.clicked, 0); assert.equal(env.links.length, 0); assertClean(env);
    } finally { env.restore(); }
  }
});

test('pas de téléchargement pour data:, un type non PNG ou une image vide', async () => {
  for (const dataUrl of ['data:,', 'data:image/jpeg;base64,TEST', 'data:image/png;base64,', '']) {
    const env = fakeEnvironment({ dataUrl });
    try {
      assert.equal(await renderCharacterShowcaseDataUrl(input()), null);
      assert.equal(await exportCharacterShowcasePng(input()), false);
      assert.equal(env.clicked, 0); assert.equal(env.links.length, 0); assertClean(env);
    } finally { env.restore(); }
  }
});

test('un clic de téléchargement ou ajout au DOM en échec ne laisse pas de lien', async () => {
  for (const mode of [{ clickThrow: true }, { appendThrow: true }]) {
    const env = fakeEnvironment(mode);
    try {
      assert.equal(await exportCharacterShowcasePng(input()), false);
      assert.equal(env.clicked, 0); assert.equal(env.attached.size, 0); assertClean(env);
    } finally { env.restore(); }
  }
});

test('un callback de minuterie capturé après le chargement ne retire pas la source', async () => {
  const env = fakeEnvironment();
  try {
    assert.equal(await exportCharacterShowcasePng(input()), true);
    assertClean(env);
    for (const callback of env.savedTimers) callback();
    assert.ok(env.images.every(i => !i.removed));
    assert.equal(env.clicked, 1); assert.equal(env.attached.size, 0);
  } finally { env.restore(); }
});
