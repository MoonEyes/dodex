// Teste le vrai hook React : la sonde ne rend aucun nœud. Le conteneur minimal
// n'émule pas le navigateur ; stockage, événements et pont Electron sont locaux.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { createRoot } = require('react-dom/client');
const { flushSync } = require('react-dom');

const compile = file => new vm.Script(ts.transpileModule(
  fs.readFileSync(path.join(__dirname, '..', file), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText, { filename: file });
const prefs = compile('src/hooks/useUiPrefs.ts');
const keybinds = compile('src/lib/keybinds.ts');

const fields = [
  ['lite', 'setLite', 'dodex-lite', false, true, '0', '1'],
  ['sidebarCollapsed', 'setSidebarCollapsed', 'dodex_sidebar_collapsed', false, true, '0', '1'],
  ['uiDensity', 'setUiDensity', 'dodex_ui_density', 'comfort', 'compact', 'comfort', 'compact'],
  ['adaptiveAmbiance', 'setAdaptiveAmbiance', 'dodex_adaptive_ambiance', true, false, '1', '0'],
];
const defaults = fields.map(f => f[3]);
const custom = fields.map(f => f[4]);
const initial = Object.fromEntries(fields.map(f => [f[2], f[6]]));

function events() {
  const handlers = new Map();
  return {
    addEventListener(type, cb) {
      if (!handlers.has(type)) handlers.set(type, new Set());
      handlers.get(type).add(cb);
    },
    removeEventListener(type, cb) { handlers.get(type)?.delete(cb); },
    emit(type, data) { for (const cb of handlers.get(type) || []) cb({ type, ...data }); },
  };
}

function fixture(t, options = {}) {
  const values = new Map(Object.entries(options.initial || {}));
  const readDenied = new Set(options.readDenied);
  const writeDenied = new Set(options.writeDenied);
  const storage = {
    getItem(k) {
      if (readDenied.has(k)) throw new DOMException('interdit', 'SecurityError');
      return values.get(k) ?? null;
    },
    setItem(k, v) {
      if (writeDenied.has(k)) throw new DOMException('saturé', 'QuotaExceededError');
      values.set(k, String(v));
    },
  };
  const classes = new Set(), motion = [];
  const doc = { ...events(), nodeType: 9, activeElement: null,
    documentElement: { classList: {
      toggle(k, on) { if (on) classes.add(k); else classes.delete(k); },
      remove(k) { classes.delete(k); },
    } },
  };
  const win = { ...events(), document: doc, HTMLIFrameElement: class {},
    krosmoAPI: { setRespectReducedMotion: x => motion.push(x) } };
  doc.defaultView = win;
  const container = { ...events(), nodeType: 11, ownerDocument: doc };
  // ReactDOM consulte la fenêtre hôte au commit. Sa valeur est restaurée même en échec.
  const before = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: win });
  let root;
  t.after(() => {
    try { if (root) root.unmount(); }
    finally {
      if (before) Object.defineProperty(globalThis, 'window', before);
      else delete globalThis.window;
    }
  });
  const sandbox = { window: win, document: doc, exports: {} };
  if (options.storage !== 'absent') Object.defineProperty(sandbox, 'localStorage', {
    configurable: true,
    get() {
      if (options.storage === 'forbidden') throw new DOMException('bloqué', 'SecurityError');
      return storage;
    },
  });
  const ctx = vm.createContext(sandbox);
  keybinds.runInContext(ctx);
  const keys = sandbox.exports;
  sandbox.exports = {};
  sandbox.require = id => {
    if (id === 'react') return React;
    if (id === '../lib/keybinds') return keys;
    if (id === './useOverlayWindow') return { IS_HUD_WINDOW: Boolean(options.hud) };
    throw Error('Import inattendu : ' + id);
  };
  prefs.runInContext(ctx);
  const { useUiPrefs } = sandbox.exports;
  let state;
  function Probe() { state = useUiPrefs(); return null; }
  root = createRoot(container);
  flushSync(() => root.render(React.createElement(Probe)));
  return { values, classes, motion, writeDenied, readDenied,
    all: () => fields.map(f => state[f[0]]),
    set: (field, value) => flushSync(() => state[field](value)),
    windowEvent: (type, data) => flushSync(() => win.emit(type, data)),
    documentEvent: type => flushSync(() => doc.emit(type, {})),
    unmount() { root.unmount(); root = null; },
  };
}

test('première visite : valeurs par défaut et stockage canonique', t => {
  const x = fixture(t);
  assert.deepEqual(x.all(), defaults);
  for (const f of fields) assert.equal(x.values.get(f[2]), f[5]);
});
test('les préférences existantes sont restaurées au montage', t => {
  const x = fixture(t, { initial });
  assert.deepEqual(x.all(), custom);
  assert.ok(x.classes.has('ec-lite'));
});
test('les valeurs inconnues se replient sur les valeurs par défaut', t => {
  const x = fixture(t, { initial: Object.fromEntries(fields.map(f => [f[2], '?'])) });
  assert.deepEqual(x.all(), defaults);
});
for (const mode of ['absent', 'forbidden']) {
  test('stockage ' + mode + ' : montage, quatre changements puis démontage', t => {
    const x = fixture(t, { storage: mode });
    assert.deepEqual(x.all(), defaults);
    for (const f of fields) x.set(f[1], f[4]);
    assert.deepEqual(x.all(), custom);
    assert.ok(x.classes.has('ec-lite'));
    x.unmount();
  });
}
for (const [i, f] of fields.entries()) {
  test(f[0] + ' : un refus de lecture ne perd pas les autres préférences', t => {
    const x = fixture(t, { initial, readDenied: [f[2]] });
    const expected = [...custom]; expected[i] = f[3];
    assert.deepEqual(x.all(), expected);
  });
  test(f[0] + ' : quota épuisé, la préférence reste modifiable dans la fenêtre', t => {
    const x = fixture(t, { writeDenied: [f[2]] });
    for (const g of fields) x.set(g[1], g[4]);
    assert.deepEqual(x.all(), custom);
    for (const g of fields)
      assert.equal(x.values.get(g[2]), g === f ? undefined : g[6]);
  });
  test(f[0] + ' : la prochaine modification est persistée si le stockage revient', t => {
    const x = fixture(t, { writeDenied: [f[2]] });
    x.set(f[1], f[4]);
    assert.equal(x.values.has(f[2]), false);
    x.writeDenied.clear();
    x.set(f[1], f[3]);
    assert.equal(x.values.get(f[2]), f[5]);
  });
}
test('le réglage FX local applique et retire la classe malgré un échec d’écriture', t => {
  const x = fixture(t, { writeDenied: ['dodex-lite'] });
  for (const state of [true, false]) {
    x.windowEvent('dodex:lite', { detail: state });
    assert.equal(x.all()[0], state);
    assert.equal(x.classes.has('ec-lite'), state);
  }
});
test('un événement storage étranger ne change pas FX, sa clé dédiée le change', t => {
  const x = fixture(t, { storage: 'forbidden' });
  x.windowEvent('storage', { key: 'other', newValue: '1' });
  assert.equal(x.all()[0], false);
  x.windowEvent('storage', { key: 'dodex-lite', newValue: '1' });
  assert.ok(x.classes.has('ec-lite'));
  x.windowEvent('storage', { key: 'dodex-lite', newValue: null });
  assert.equal(x.classes.has('ec-lite'), false);
});
test('lecture du réglage mouvement refusée : Electron reçoit false', t => {
  const x = fixture(t, { initial: { dodex_respect_os_motion: '1' }, readDenied: ['dodex_respect_os_motion'] });
  assert.deepEqual(x.motion, [false]);
});
test('réglage mouvement accessible : Electron reçoit true', t => {
  assert.deepEqual(fixture(t, { initial: { dodex_respect_os_motion: '1' } }).motion, [true]);
});
test('HUD : le refus de lecture après montage ne casse pas la sortie de souris', t => {
  const x = fixture(t, { hud: true, initial: { dodex_hud_fade: '1' } });
  x.documentEvent('mouseleave'); assert.ok(x.classes.has('hud-dim'));
  x.readDenied.add('dodex_hud_fade');
  x.documentEvent('mouseleave'); assert.equal(x.classes.has('hud-dim'), false);
});
test('HUD : le démontage retire la classe et désabonne les effets', t => {
  const x = fixture(t, { hud: true, initial: { dodex_hud_fade: '1' } });
  x.documentEvent('mouseleave'); assert.ok(x.classes.has('hud-dim'));
  x.unmount(); x.documentEvent('mouseleave');
  assert.equal(x.classes.has('hud-dim'), false);
});
