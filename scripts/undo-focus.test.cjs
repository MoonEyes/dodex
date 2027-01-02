// Exerce les vrais modules UndoBar/undo : stockage fictif, effets/refs contrôlés,
// mini-DOM de contrat. Ne simule pas le focus d'un navigateur ou d'Electron.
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
const undoCode = compile('src/services/undo.ts');
const barCode = compile('src/components/UndoBar.tsx');

function setup() {
  const document = { activeElement: null };
  // Sélecteurs de balise, classe et attribut uniquement. Échouer sur une
  // syntaxe non modélisée plutôt que répondre par un faux négatif.
  function matches(el, selector) {
    return selector.split(',').some(term => {
      const match = /^([a-z][a-z0-9-]*)?(?:\.([a-z0-9-]+))?((?:\[[a-z-]+(?:="[^"]*")?\])*)$/i.exec(term.trim());
      assert.ok(match, 'Sélecteur non modélisé : ' + term);
      const [, tag, cls, attrs] = match;
      if (tag && el.tag !== tag) return false;
      if (cls && !el.className.split(/\s+/).includes(cls)) return false;
      return [...attrs.matchAll(/\[([a-z-]+)(?:="([^"]*)")?\]/g)].every(([, name, value]) =>
        el.hasAttribute(name) && (value === undefined || el.getAttribute(name) === value));
    });
  }
  class HTMLElement {
    constructor(tag, attrs = {}) {
      this.tag = tag; this.attrs = attrs; this.className = ''; this.style = {};
      this.parentElement = null; this.children = []; this.focuses = 0;
      this.isContentEditable = false;
    }
    getAttribute(name) { return this.hasAttribute(name) ? this.attrs[name] : null; }
    hasAttribute(name) { return Object.hasOwn(this.attrs, name); }
    closest(selector) {
      for (let e = this; e; e = e.parentElement) if (matches(e, selector)) return e;
      return null;
    }
    appendChild(child) { child.parentElement = this; this.children.push(child); }
    focus() { this.focuses++; document.activeElement = this; }
  }
  class HTMLInputElement extends HTMLElement {
    constructor(attrs) { super('input', attrs); this.type = attrs.type ?? 'text'; }
  }
  document.body = new HTMLElement('body');
  document.createElement = tag => new HTMLElement(tag);
  document.querySelectorAll = selector => {
    const found = [];
    function visit(node) {
      if (matches(node, selector)) found.push(node);
      for (const child of node.children) visit(child);
    }
    visit(document.body); return found;
  };
  document.querySelector = selector => document.querySelectorAll(selector)[0] ?? null;
  document.activeElement = document.body;
  const make = (tag, attrs = {}, parent = document.body) => {
    const el = tag === 'input' ? new HTMLInputElement(attrs) : new HTMLElement(tag, attrs);
    parent.appendChild(el); return el;
  };
  const button = make('button');
  const storage = new Map(), localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)), removeItem: key => storage.delete(key),
  };
  let tick = 0; const calls = [];
  const common = { document, HTMLElement, HTMLInputElement, localStorage,
    Date: { now: () => ++tick }, window: { getComputedStyle: e => ({
      display: e.style.display ?? 'block', visibility: e.style.visibility ?? 'visible',
    }) } };
  function load(script, dependencies = {}) {
    const exports = {};
    script.runInNewContext({ ...common, exports, require(name) {
      if (Object.hasOwn(dependencies, name)) return dependencies[name];
      throw new Error('Dépendance inattendue : ' + name);
    } });
    return exports;
  }
  const undo = load(undoCode);
  let cleanup, previousId, hasMounted = false, effect, tree;
  const hooks = { ...React, useRef: () => ({ current: null }),
    useSyncExternalStore: (_subscribe, snapshot) => snapshot(),
    useEffect(fn, deps) {
      if (!hasMounted || !Object.is(deps[0], previousId)) {
        effect = fn; previousId = deps[0]; hasMounted = true;
      }
    },
  };
  const { UndoBar } = load(barCode, { react: hooks, 'react-dom': { createPortal: child => child },
    'lucide-react': { RotateCcw: () => null, X: () => null }, '../services/undo': undo, './UndoBar.css': {} });
  function walk(node, fn) {
    if (!React.isValidElement(node)) return;
    fn(node); React.Children.forEach(node.props.children, x => walk(x, fn));
  }
  function render(profileId = 'profil-test', kind = 'quests') {
    tree = UndoBar({ profileId, kind, onUndo: entry => {
      // La trace doit avoir disparu AVANT la restauration.
      calls.push({ removed: !undo.readUndo(profileId, kind).some(x => x.id === entry.id),
        id: entry.id });
    } });
    walk(tree, n => { if (n.ref) n.ref.current = button; });
    if (effect) { cleanup?.(); cleanup = effect(); effect = null; }
  }
  const push = (profileId = 'profil-test') => {
    undo.pushUndo(profileId, { kind: 'quests', questIds: [1], label: 'Essai synthétique' });
    return undo.readUndo(profileId, 'quests').at(-1).id;
  };
  function click(label) {
    let found;
    walk(tree, n => {
      if (n.type === 'button' && (label === 'Annuler' ? n.ref : n.props['aria-label'] === label)) found=n;
    });
    assert.ok(found, 'Bouton absent : ' + label); found.props.onClick();
  }
  return { document, make, button, undo, push, render, click, calls,
    remount() { hasMounted = false; previousId = undefined; cleanup?.(); render(); } };
}

function checkActive(label, arrange, keep) {
  test(label, () => {
    const h = setup(), active = arrange(h);
    h.document.activeElement = active; h.push(); h.render();
    assert.equal(h.button.focuses, keep ? 0 : 1);
    assert.equal(h.document.activeElement, keep ? active : h.button);
  });
}
for (const type of ['text', 'search', 'email', 'number', 'password', 'date', 'url', 'tel']) {
  checkActive('Préserver input ' + type, h => h.make('input', { type }), true);
}
for (const type of ['button', 'submit', 'reset', 'checkbox', 'radio', 'file', 'range', 'color']) {
  checkActive('Focus frais autorisé hors saisie : ' + type, h => h.make('input', { type }), false);
}
for (const tag of ['textarea', 'select']) {
  checkActive('Préserver ' + tag, h => h.make(tag), true);
}
for (const role of ['textbox', 'searchbox', 'combobox', 'spinbutton']) {
  checkActive('Préserver un enfant de ' + role, h => h.make('span', {}, h.make('div', { role })), true);
}
for (const value of ['', 'true', 'plaintext-only', 'TRUE']) {
  checkActive('Préserver un enfant contenteditable=' + JSON.stringify(value),
    h => h.make('span', {}, h.make('div', { contenteditable: value })), true);
}
checkActive('contenteditable=false ne bloque pas', h => h.make('div', { contenteditable: 'false' }), false);
checkActive('isContentEditable hérité', h => Object.assign(h.make('span'), { isContentEditable: true }), true);
checkActive('Dialogue natif déjà ouvert sans focus', h => {
  h.make('dialog', { open: '' }); return h.document.body;
}, true);
for (const role of ['dialog', 'alertdialog']) {
  checkActive('Préserver le descendant du modal ' + role, h =>
    h.make('button', {}, h.make('div', { role, 'aria-modal': 'true' })), true);
  checkActive('Préserver le focus avant le montage visible du modal ' + role, h => {
    h.make('div', { role, 'aria-modal': 'true' }); return h.document.body;
  }, true);
}
for (const [label, decorate] of [
  ['hidden', e => e.attrs.hidden = ''], ['inert', e => e.attrs.inert = ''],
  ['aria-hidden', e => e.attrs['aria-hidden'] = 'true'],
  ['display:none', e => e.style.display = 'none'],
  ['visibility:hidden', e => e.style.visibility = 'hidden'],
  ['visibility:collapse', e => e.style.visibility = 'collapse'],
]) {
  checkActive('Modal masqué par un ancêtre : ' + label, h => {
    const parent = h.make('div'); decorate(parent);
    h.make('div', { role: 'dialog', 'aria-modal': 'true' }, parent);
    return h.document.body;
  }, false);
}
checkActive('Dialogue non modal ne bloque pas', h => {
  h.make('div', { role: 'dialog', 'aria-modal': 'false' }); return h.document.body;
}, false);
test('Un geste consommé pendant la saisie ne reprend jamais le focus au remontage', () => {
  const h = setup(), input = h.make('input'); h.document.activeElement = input;
  h.push(); h.render(); assert.equal(h.button.focuses, 0);
  h.document.activeElement = h.document.body; h.remount(); assert.equal(h.button.focuses, 0);
  h.push(); h.render(); assert.equal(h.button.focuses, 1);
});
test('Un geste normal ne focalise qu’une fois même après remontage', () => {
  const h = setup(); h.push(); h.render(); h.remount();
  assert.equal(h.button.focuses, 1);
});
test('La barre sans geste ne s’affiche pas et ne focalise pas', () => {
  const h = setup(); h.render(); assert.equal(h.button.focuses, 0);
});
test('L’annulation efface la trace avant le callback et ne focalise pas une vieille trace', () => {
  const h = setup(); h.push(); const second = h.push(); h.render();
  h.click('Annuler'); assert.deepEqual(h.calls, [{ removed: true, id: second }]);
  assert.equal(h.undo.readUndo('profil-test', 'quests').length, 1);
  h.render(); assert.equal(h.button.focuses, 1);
});
test('Fermer sans annuler supprime seulement la trace et ne restaure rien', () => {
  const h = setup(); h.push(); h.render(); h.click('Fermer sans annuler'); h.render();
  assert.equal(h.calls.length, 0); assert.equal(h.undo.readUndo('profil-test', 'quests').length, 0);
});
test('La fraîcheur d’un autre profil reste réservée à sa propre barre', () => {
  const h = setup(); h.push('autre'); h.render(); assert.equal(h.button.focuses, 0);
  h.render('autre'); assert.equal(h.button.focuses, 1);
});
