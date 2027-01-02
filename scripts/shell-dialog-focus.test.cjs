// Tests hors navigateur : évènements EventTarget de Node, effets/refs contrôlés,
// et vrais modules TypeScript transpilés. Aucun accès réseau, jeu ou Electron.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

function compile(relative) {
  const name = path.join(__dirname, '..', relative);
  const { outputText } = ts.transpileModule(fs.readFileSync(name, 'utf8'), {
    fileName: name, compilerOptions: { target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
  });
  return new vm.Script(outputText, { filename: relative });
}
const shortcuts = compile('src/hooks/useShellShortcuts.ts');
const confirm = compile('src/components/ConfirmDialog.tsx');

function load(script, hooks, globals) {
  const exports = {};
  script.runInNewContext({ exports, ...globals, require(name) {
    if (name === 'react') return { ...React, ...hooks };
    if (name === 'lucide-react') return { AlertTriangle: () => null };
    throw new Error('Dépendance inattendue : ' + name);
  } });
  return exports;
}

function shell({ palette = false, modal = false } = {}) {
  const window = new EventTarget();
  const document = { querySelector: s => s === 'dialog[open]' && modal ? {} : null };
  const cleanups = [], effects = [], calls = [];
  const { useShellShortcuts } = load(shortcuts, { useEffect: f => effects.push(f) }, { window, document });
  const call = name => arg => calls.push([name, typeof arg === 'function' ? arg(false) : arg]);
  useShellShortcuts({
    desk: { tabs: ['hub', 'quests', 'atlas'], panes: [{ entry: { id: 'page-quests' } }], show: call('show') },
    activeTab: 'hub', paletteOpen: palette, setActiveTab: call('tab'),
    setPaletteOpen: call('palette'), navigateTo: call('navigate'),
    setSidebarCollapsed: call('sidebar'), setSplitOpen: call('split'), setFocusMode: call('focus'),
  });
  for (const effect of effects) cleanups.push(effect());
  return { calls, unmount: () => cleanups.forEach(f => f()), dispatch(key, flags, consumed) {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key, ...flags });
    if (consumed) event.preventDefault();
    window.dispatchEvent(event);
    return event.defaultPrevented;
  } };
}

// Chaque famille doit respecter le raccourci déjà consommé ou réservé à l'IME,
// mais continuer à fonctionner hors composition. Les valeurs 0/13 ne sont pas 229.
const families = [
  ['Ctrl+Tab', 'Tab', { ctrlKey: true }, [['tab', 'atlas']]],
  ['Cmd+K', 'K', { metaKey: true }, [['show', 'Recherche'], ['palette', true]]],
  ['Alt+0', '0', { altKey: true }, [['navigate', 'progress']]],
  ['Alt+B', 'B', { altKey: true }, [['sidebar', true]]],
  ['Alt+S', 's', { altKey: true }, [['split', true]]],
  ['Alt+F', 'f', { altKey: true }, [['focus', true]]],
];
for (const [label, key, flags, expected] of families) {
  for (const [reason, extra, consumed] of [
    ['déjà consommé', {}, true], ['composition', { isComposing: true }, false],
    ['ancien IME 229', { keyCode: 229 }, false], ['normal', { keyCode: 13 }, false],
  ]) {
    test(label + ' : ' + reason, () => {
      const h = shell();
      assert.equal(h.dispatch(key, { ...flags, ...extra }, consumed), consumed || reason === 'normal');
      assert.deepEqual(h.calls, reason === 'normal' ? expected : []);
      h.unmount();
    });
  }
}
test('aucun raccourci après démontage', () => {
  const h = shell(); h.unmount();
  for (const [, key, flags] of families) assert.equal(h.dispatch(key, flags), false);
  assert.deepEqual(h.calls, []);
});
for (const opt of ['palette', 'modal']) {
  test('Ctrl+Tab ne vole pas le focus : ' + opt, () => {
    const h = shell({ [opt]: true });
    assert.equal(h.dispatch('Tab', { ctrlKey: true }), false);
    assert.deepEqual(h.calls, []); h.unmount();
  });
}

function dialogHarness() {
  const document = { activeElement: null };
  function element() { return { isConnected: true, focuses: 0, focus() {
    this.focuses++; if (this.isConnected) document.activeElement = this;
  } }; }
  const opener = element(), cancel = element(), child = element(), external = element();
  document.body = element(); document.documentElement = element();
  const dialog = Object.assign(element(), {
    opens: 0, closes: 0, contains: x => [dialog, cancel, child].includes(x),
    showModal() { this.opens++; }, close() { this.closes++; },
  });
  const effects = [];
  const { ConfirmDialog } = load(confirm, {
    useRef: current => ({ current }), useId: () => 'offline-id', useEffect: f => effects.push(f),
  }, { document });
  const tree = ConfirmDialog({ title: 'Confirmer', confirmLabel: 'Oui',
    onConfirm() {}, onCancel() {}, children: 'Question fictive' });
  function bind(node) {
    if (!React.isValidElement(node)) return;
    if (node.ref && node.type === 'dialog') node.ref.current = dialog;
    if (node.ref && node.type === 'button') node.ref.current = cancel;
    React.Children.forEach(node.props.children, bind);
  }
  bind(tree); document.activeElement = opener;
  const cleanups = effects.map(fn => fn());
  assert.equal(dialog.opens, 1); assert.equal(document.activeElement, cancel);
  return { document, dialog, opener, cancel, child, external, element, unmount() {
    cleanups.forEach(fn => fn()); assert.equal(dialog.closes, 1);
  } };
}
for (const [label, pick, expectRestore] of [
  ['bouton Annuler', h => h.cancel, true], ['autre enfant', h => h.child, true],
  ['dialogue lui-même', h => h.dialog, true], ['body', h => h.document.body, true],
  ['racine du document', h => h.document.documentElement, true], ['aucun focus', () => null, true],
  ['élément actif détaché', h => Object.assign(h.element(), { isConnected: false }), true],
  ['nouvelle vue déjà focalisée', h => h.external, false],
]) {
  test('restitution du focus : ' + label, () => {
    const h = dialogHarness(), last = pick(h); h.document.activeElement = last;
    h.unmount();
    assert.equal(h.opener.focuses, Number(expectRestore));
    assert.equal(h.document.activeElement, expectRestore ? h.opener : last);
  });
}
test('un ouvreur retiré ne reçoit pas focus() au démontage', () => {
  const h = dialogHarness(); h.opener.isConnected = false; h.unmount();
  assert.equal(h.opener.focuses, 0);
});
