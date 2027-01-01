// Exerce les effets de layout et les refs du composant réel. Le DOM et le
// démontage d'un contrôle sont simulés : ce n'est pas un test Chromium.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

const filename = path.resolve(__dirname, '../src/components/SplitSideDrawer.tsx');
const code = new vm.Script(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  fileName: filename, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.React, esModuleInterop: true },
}).outputText, { filename });
const ids = ['hunt', 'quest', 'cart', 'zaaps'];
const noop = () => {};
const child = () => null;
const same = (left, right) => left && right && left.length === right.length && left.every((v, i) => Object.is(v, right[i]));
function walk(node, visit) {
  if (Array.isArray(node)) { node.forEach(x => walk(x, visit)); return; }
  if (React.isValidElement(node)) { visit(node); walk(node.props.children, visit); }
}
function harness(initial = 'hunt') {
  const effects = [], slots = [], listeners = new Map();
  let cursor = 0;
  let panel, control, phase;
  const doc = { activeElement: null,
    addEventListener(type, cb, capture) { if (type === 'focusin') listeners.set(cb, Boolean(capture)); },
    removeEventListener(type, cb, capture) { if (type === 'focusin' && listeners.get(cb) === Boolean(capture)) listeners.delete(cb); },
  };
  class El {
    constructor(parent = null) { this.parent = parent; this.isConnected = true; this.moves = 0; }
    contains(node) { for (let p = node; p; p = p.parent) if (p === this) return true; return false; }
    focus() { this.moves++; doc.activeElement = this; for (const fn of listeners.keys()) fn({ target: this }); }
  }
  doc.documentElement = new El(); doc.body = new El(doc.documentElement); doc.activeElement = doc.body;
  const host = new El(doc.body), external = new El(doc.body), container = new El(host);
  const tabs = Object.fromEntries(ids.map(id => [id, new El(host)]));
  const hooks = { ...React,
    useState(value) { const i = cursor++; if (!slots[i]) slots[i] = { value }; return [slots[i].value, v => { slots[i].value = v; }]; },
    useRef(current) { return slots[cursor++] ??= { current }; },
    useMemo(fn, deps) { const i = cursor++; if (!same(slots[i]?.deps, deps)) slots[i] = { value: fn(), deps }; return slots[i].value; },
    useLayoutEffect(fn, deps) { const i = cursor++; if (!same(slots[i]?.deps, deps)) effects.push(() => {
      slots[i]?.cleanup?.(); slots[i] = { deps, cleanup: fn() };
    }); },
  };
  const modules = {
    react: hooks, 'lucide-react': { Columns2: child, Search: child, X: child },
    './DofusGlyphs': { ChevronLeft: child, ChevronRight: child, PanelRight: child, ShoppingBag: child },
    '../data/uiIcons': { DOFUS_UI_ICONS: {} }, '../data/zaaps': { DOFUS_ZAAPS: [] },
    '../services/dofusdb': { fetchQuestsByCategory() { throw new Error('appel externe interdit'); } },
    '../services/questGuideEngine': { buildSeriesQuestsFromRoadmap: () => [] },
    '../services/shoppingList': { useShoppingList: () => ({ pendingCount: 0 }) },
    './TreasureHuntView': { TreasureHuntView: child }, './ShoppingListPanel': { ShoppingListPanel: child },
    './QuestStepGuidePanel': { QuestStepGuidePanel: child },
  };
  const exports = {};
  code.runInNewContext({ exports, document: doc, Element: El, require(name) {
    assert.ok(Object.hasOwn(modules, name), 'import inattendu : ' + name); return modules[name];
  } });
  function render(activeTool, mutate = noop) {
    cursor = 0;
    const tree = exports.SplitSideDrawer({ activeTool, onChangeTool: noop, onClose: noop,
      profile: { id: 'test', completedQuestIds: [] }, activeRoadmap: { id: 'r', name: 'Test' },
      guideFocus: { kind: 'roadmap', roadmapId: 'r' }, onChangeGuideFocus: noop, onToggleQuest: noop,
      onToggleStep: noop, onSetStepsCompleted: noop, onFollowInHud: noop, onTravel: noop });
    // Les refs n'existent pas sur l'ancienne version. On laisse tout de même
    // monter la vue et on juge uniquement le focus observé.
    // Ordre de commit React : le snapshot lit l'ancien DOM avant toute
    // mutation, puis les refs du rendu sont attachées avant componentDidUpdate.
    let prevProps, snapshot;
    walk(tree, el => {
      if (!el.type?.prototype?.isReactComponent) return;
      if (!phase) { phase = new el.type(el.props); return; }
      prevProps = phase.props; phase.props = el.props;
      snapshot = phase.getSnapshotBeforeUpdate?.(prevProps, phase.state);
    });
    mutate();
    const areas = React.Children.toArray(tree.props.children);
    const body = areas.filter(el => el.type === 'div').at(-1);
    if (body.ref) body.ref.current = container;
    walk(tree, el => {
      if (el.type === 'button' && Object.hasOwn(tabs, el.key) && typeof el.ref === 'function') el.ref(tabs[el.key]);
    });
    for (const run of effects.splice(0)) run();
    if (prevProps) phase.componentDidUpdate?.(prevProps, phase.state, snapshot);
  }
  function newPanel() { panel = new El(container); control = new El(panel); }
  function removeFocused(lost, duringRemoval) {
    const old = control; panel.parent = null; panel.isConnected = old.isConnected = false; newPanel();
    if (doc.activeElement === old) doc.activeElement = lost === 'null' ? null :
      lost === 'root' ? doc.documentElement : lost === 'detached' ? old : doc.body;
    if (duringRemoval) doc[duringRemoval].focus();
  }
  newPanel(); render(initial);
  return { doc, external, tabs, get control() { return control; }, render,
    removeFocused,
    replace(tool, lost, duringRemoval) { render(tool, () => removeFocused(lost, duringRemoval)); },
    unmount() { slots.forEach(s => s?.cleanup?.()); },
    listenerCount: () => listeners.size,
  };
}

for (const start of ids) {
  for (const end of ids.filter(v => v !== start)) {
    test(start + ' → ' + end + ' : contrôle focalisé retiré', () => {
      const h = harness(start); h.control.focus(); h.replace(end, 'body');
      assert.equal(h.doc.activeElement, h.tabs[end]); assert.equal(h.tabs[end].moves, 1); h.unmount();
    });
  }
}
for (const lost of ['root', 'null', 'detached']) {
  test('restitution quand le focus est perdu : ' + lost, () => {
    const h = harness(); h.control.focus(); h.replace('quest', lost);
    assert.equal(h.doc.activeElement, h.tabs.quest); h.unmount();
  });
}
for (const [label, pick] of [['extérieur', h => h.external], ...ids.map(id => ['onglet ' + id, h => h.tabs[id]])]) {
  test('préserver le focus encore valide : ' + label, () => {
    const h = harness(); h.control.focus(); const el = pick(h); el.focus(); const before = el.moves;
    h.replace('quest', 'body'); assert.equal(h.doc.activeElement, el); assert.equal(el.moves, before); h.unmount();
  });
}
test('aucune restitution si le panneau n’a jamais eu le focus', () => {
  const h = harness(); h.replace('zaaps', 'body'); assert.equal(h.doc.activeElement, h.doc.body); h.unmount();
});
test('aucun déplacement au rafraîchissement du même outil', () => {
  const h = harness(); h.control.focus(); h.render('hunt'); assert.equal(h.doc.activeElement, h.control); h.unmount();
});
test('un contrôle conservé dans la vue garde le focus', () => {
  const h = harness(); h.control.focus(); h.render('cart'); assert.equal(h.doc.activeElement, h.control); h.unmount();
});
test('deux remplacements successifs sans refaire le focus ne le déplacent pas deux fois', () => {
  const h = harness(); h.control.focus(); h.replace('cart', 'body'); h.replace('quest', 'body');
  assert.equal(h.doc.activeElement, h.tabs.cart); assert.equal(h.tabs.quest.moves, 0); h.unmount();
});
test('une nouvelle interaction dans le deuxième panneau peut être restaurée à son tour', () => {
  const h = harness(); h.control.focus(); h.replace('cart', 'body'); h.control.focus(); h.replace('quest', 'body');
  assert.equal(h.tabs.cart.moves, 1); assert.equal(h.tabs.quest.moves, 1); h.unmount();
});
test('le démontage ne laisse aucun écouteur de focus', () => {
  const h = harness(); h.control.focus(); h.unmount(); assert.equal(h.listenerCount(), 0);
});
for (const where of ['body', 'documentElement']) {
  test('un focusin sur ' + where + ' pendant le retrait ne masque pas la perte', () => {
    const h = harness(); h.control.focus(); h.replace('cart', 'body', where);
    assert.equal(h.doc.activeElement, h.tabs.cart); h.unmount();
  });
}
test('un ancien focus interne ne doit pas revenir après le retrait d’une autre cible', () => {
  const h = harness(); h.control.focus(); h.external.focus(); h.external.isConnected = false;
  h.doc.activeElement = h.doc.body; h.replace('quest', 'body');
  assert.equal(h.doc.activeElement, h.doc.body); h.unmount();
});
for (const start of ['cart', 'hunt']) for (const end of ['quest', 'zaaps']) {
  test(start + ' → ' + end + ' : ne pas récupérer une perte antérieure au changement', () => {
    const h = harness(start); h.control.focus();
    h.removeFocused('body'); // Un premier commit ne touche qu’aux descendants.
    assert.equal(h.doc.activeElement, h.doc.body);
    h.replace(end, 'body'); // Un commit ultérieur change d’outil.
    assert.equal(h.doc.activeElement, h.doc.body); assert.equal(h.tabs[end].moves, 0); h.unmount();
  });
}
