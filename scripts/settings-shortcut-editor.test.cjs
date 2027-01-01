'use strict';
// node --test scripts/settings-shortcut-editor.test.cjs
// Scope: SettingsView's local editor lifecycle, never Electron or system bindings.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const React = require('react');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../src/components/SettingsView.tsx'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: {
  jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.CommonJS, esModuleInterop: true,
} }).outputText;

function editor() {
  // Shallow React-element driver: host interactions and effects come from the real component.
  // Match browser capture=true removal on Node versions which require an options object.
  const win = new class extends EventTarget {
    removeEventListener(type, cb, options) {
      super.removeEventListener(type, cb, typeof options === 'boolean' ? {capture: options} : options);
    }
  }();
  const states = [], effects = [];
  let pos, pending, tree;
  const react = { ...React, useState(initial) {
    const n = pos++;
    if (!(n in states)) states[n] = typeof initial === 'function' ? initial() : initial;
    return [states[n], value => { states[n] = typeof value === 'function' ? value(states[n]) : value; }];
  }, useEffect(fn, deps) {
    const n = pos++, prev = effects[n];
    if (!prev || !deps || deps.length !== prev.deps.length || deps.some((v,i) => !Object.is(v,prev.deps[i]))) {
      pending.push(() => { prev?.cleanup?.(); effects[n] = {deps, cleanup: fn()}; });
    }
  } };
  const blank = () => null;
  const icons = new Proxy({}, {get: (_,key) => key === '__esModule' ? true : blank});
  const unexpected = () => { throw Error('Unexpected non-UI side effect'); };
  const mods = {
    react, './EclipseNav': {SectionNav: blank, FilterGroup: blank}, './Companion.css': {},
    'lucide-react': icons, './DofusGlyphs': icons, './ConfirmDialog': {ConfirmDialog: blank},
    '../services/backup': {}, '../services/cloudSync': {loadCloudConfig: () => ({})},
    '../data/themes': {THEME_PRESETS: [], getThemePreset: () => ({id:'test',accent:'#ffffff'})},
    '../lib/keybinds': {
      KEYBIND_ACTIONS: [{id:'test',label:'Exemple',group:'HUD'}], DEFAULT_KEYBINDS: {test:'TestKey'},
      loadKeybinds: () => ({test:'TestKey'}), eventToAccelerator: () => null,
      saveKeybinds: unexpected, pushKeybinds: unexpected,
    },
  };
  const out = {};
  new Function('require','exports','window','localStorage',compiled)(id => {
    if (!Object.hasOwn(mods, id)) throw Error('Unexpected import: ' + id);
    return mods[id];
  }, out, win, {getItem: () => null});
  const render = () => {
    pos = 0; pending = [];
    tree = out.SettingsView({settings: {accentColor:'#ffffff',uiScale:1,windowOpacity:1},
      profiles:[],dofusWindows:[],customGuides:[],onUpdateSettings:unexpected,
      onRefreshWindows:unexpected,onRestoreBackup:unexpected});
    for (const effect of pending) effect();
  };
  function buttons(node, result = []) {
    if (Array.isArray(node)) { for (const child of node) buttons(child,result); return result; }
    if (!React.isValidElement(node)) return result;
    if (node.type === 'button') result.push(node);
    return buttons(node.props.children,result);
  }
  const find = label => buttons(tree).find(button =>
    React.Children.toArray(button.props.children).some(child => child === label));
  render();
  return {
    has: name => !!find(name),
    click(name) { const button = find(name); assert.ok(button, name); button.props.onClick(); render(); },
    type() {
      const e = Object.assign(new Event('keydown', {cancelable:true}), {key:'a'});
      win.dispatchEvent(e); render(); return !e.defaultPrevented;
    },
  };
}

for (const dest of ['Interface','Application']) {
  test('typing is released after leaving Raccourcis for ' + dest, () => {
    const ui = editor();
    ui.click('Raccourcis'); ui.click('TestKey');
    assert.ok(ui.has('Appuie sur une touche…'));
    ui.click(dest);
    assert.equal(ui.type(),true,'an unrelated section owns its key events');
    ui.click('Raccourcis');
    assert.ok(ui.has('TestKey'),'capture must not revive');
  });
}
test('the active tab keeps its editor; clicking the binding again cancels it', () => {
  const ui = editor();
  ui.click('Raccourcis'); ui.click('TestKey'); ui.click('Raccourcis');
  assert.ok(ui.has('Appuie sur une touche…'));
  assert.equal(ui.type(),false);
  ui.click('Appuie sur une touche…');
  assert.equal(ui.type(),true);
});
