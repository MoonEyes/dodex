'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const React = require('react');
const ts = require('typescript');

// Comme split-side-category.test.cjs : exécuter le JSX livré, sans dépendance DOM.
// Ce banc porte sur les événements clavier et leur nettoyage, pas sur le focus natif.
const source = fs.readFileSync(path.join(__dirname, '../src/components/DofusPicker.tsx'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: {
  jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true,
} }).outputText;

function mount() {
  const win = new EventTarget(), doc = Object.assign(new EventTarget(), { body: {} });
  const slots = [], pending = [], changes = [];
  let cursor, tree, portal, afterUnmountUpdates = 0, mounted = true;
  const same = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  function effect(run, deps) {
    const i = cursor++, prev = slots[i];
    if (!prev || !same(prev.deps, deps)) pending.push(() => {
      prev?.cleanup?.(); slots[i] = { deps, cleanup: run() };
    });
  }
  const hooks = { ...React,
    useState(initial) {
      const i = cursor++;
      const slot = slots[i] ??= { value: initial };
      return [slot.value, v => {
        if (!mounted) afterUnmountUpdates++;
        slot.value = typeof v === 'function' ? v(slot.value) : v;
      }];
    },
    useRef(initial) { return slots[cursor++] ??= { current: initial }; },
    useMemo(fn) { cursor++; return fn(); }, useEffect: effect, useLayoutEffect: effect,
  };
  const nil = () => null;
  const modules = new Map([
    ['react', hooks], ['react-dom', { createPortal: child => { portal = child; return child; } }],
    ['lucide-react', { Search: nil }], ['./DofusGlyphs', { ChevronDown: nil, Check: nil }],
  ]);
  const exports = {};
  new Function('require', 'exports', 'window', 'document', compiled)(name => {
    assert.ok(modules.has(name), 'Unexpected import: ' + name); return modules.get(name);
  }, exports, win, doc);
  function render() {
    cursor = 0; portal = null;
    tree = exports.DofusPicker({ value: 'a', options: [{ value: 'a', label: 'Alpha' }], onChange: v => changes.push(v) });
    for (const apply of pending.splice(0)) apply();
  }
  function toggle() {
    const button = React.Children.toArray(tree.props.children).find(child => child.type === 'button');
    assert.ok(button, 'trigger missing'); button.props.onClick(); render();
  }
  function key(key, flags = {}) {
    win.dispatchEvent(Object.assign(new Event('keydown'), { key, ...flags }));
    if (mounted) render();
  }
  function unmount() { mounted = false; for (const slot of slots) slot?.cleanup?.(); }
  render();
  return { toggle, key, open: () => Boolean(portal), changes, unmount, stale: () => afterUnmountUpdates };
}

for (const [label, key, flags, staysOpen] of [
  ['Escape sans modificateur ferme', 'Escape', {}, false],
  ['Ctrl+Escape', 'Escape', { ctrlKey: true }, true],
  ['Meta+Escape', 'Escape', { metaKey: true }, true],
  ['Alt+Escape', 'Escape', { altKey: true }, true],
  ['Shift+Escape', 'Escape', { shiftKey: true }, true],
  ['Escape pendant une composition', 'Escape', { isComposing: true }, true],
  ['Escape code IME 229', 'Escape', { keyCode: 229 }, true],
  ['Escape après la composition', 'Escape', { isComposing: false, keyCode: 27 }, false],
  ['Touche ordinaire', 'a', {}, true],
]) {
  test('DofusPicker / ' + label, () => {
    const h = mount();
    try {
      h.toggle(); assert.equal(h.open(), true);
      h.key(key, flags); assert.equal(h.open(), staysOpen); assert.deepEqual(h.changes, []);
    } finally { h.unmount(); }
  });
}
test('DofusPicker / rouvrir après Escape rétablit un écouteur actif', () => {
  const h = mount();
  try {
    h.toggle(); h.key('Escape'); assert.equal(h.open(), false);
    h.toggle(); assert.equal(h.open(), true); h.key('Escape'); assert.equal(h.open(), false);
  } finally { h.unmount(); }
});
test('DofusPicker / démonter le menu ouvert retire son écouteur', () => {
  const h = mount(); h.toggle(); assert.equal(h.open(), true);
  h.unmount(); h.key('Escape'); assert.equal(h.stale(), 0);
});
