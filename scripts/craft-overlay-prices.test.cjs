// Essais du vrai CraftOverlayModal avec stockage, fenêtre, hooks et recettes fictifs.
// Le module dofusdb réel n'est jamais chargé et tout appel fetch échoue immédiatement.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const PRICES_KEY = 'dodex_hdv_prices_v1';
const RECIPE = {
  resultId: 9001,
  resultName: 'Objet fictif',
  jobName: 'Métier fictif',
  resultLevel: 10,
  ingredients: [
    { id: 101, name: 'Ressource A', quantity: 2 },
    { id: 102, name: 'Ressource B', quantity: 3 },
    { id: 103, name: 'Ressource C', quantity: 1 },
    { id: 104, name: 'Ressource D', quantity: 1 },
    { id: 105, name: 'Ressource E', quantity: 1 },
    { id: 106, name: 'Ressource F', quantity: 3 },
  ],
};

let networkCalls = 0;
const realFetch = global.fetch;
global.fetch = () => {
  networkCalls++;
  throw new Error('Appel réseau interdit dans cet essai');
};
test.after(() => { global.fetch = realFetch; });

function compileTs(file, jsx = false) {
  return ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      ...(jsx ? { jsx: ts.JsxEmit.React } : {}),
    },
  }).outputText;
}

const shoppingCode = compileTs(path.join(__dirname, '../src/services/shoppingList.ts'));
const modalPath = process.env.DODEX_CRAFT_SOURCE || path.join(__dirname, '../src/components/CraftOverlayModal.tsx');
const modalCode = compileTs(modalPath, true);

class FakeCustomEvent {
  constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
}

const iconStub = () => null;
const equalDeps = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length
  && a.every((v, i) => Object.is(v, b[i]));

function walk(node, visit) {
  if (node === null || node === undefined || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit);
    return;
  }
  visit(node);
  walk(node.props?.children, visit);
}

function textOf(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  return textOf(node.props?.children);
}

async function mountCraftModal({ raw = null, readError = false } = {}) {
  const values = new Map();
  if (raw !== null) values.set(PRICES_KEY, raw);
  const writes = [];
  const storage = {
    getItem(key) {
      if (readError && key === PRICES_KEY) throw new Error('lecture refusée');
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) { writes.push([String(key), String(value)]); values.set(String(key), String(value)); },
    removeItem(key) { values.delete(String(key)); },
  };

  const listeners = new Map();
  const win = {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    dispatchEvent(event) {
      for (const fn of [...(listeners.get(event.type) || [])]) fn(event);
      return true;
    },
  };

  let hooks = [];
  let cursor = 0;
  let pendingEffects = [];
  let dirty = false;
  let closed = false;

  const React = {
    Fragment: 'fragment',
    createElement(type, props, ...children) {
      const nextProps = { ...(props || {}) };
      if (children.length === 1) nextProps.children = children[0];
      else if (children.length > 1) nextProps.children = children;
      return { type, props: nextProps };
    },
    useState(init) {
      const i = cursor++;
      if (!hooks[i]) hooks[i] = { value: typeof init === 'function' ? init() : init };
      return [hooks[i].value, (next) => {
        if (closed) return;
        const value = typeof next === 'function' ? next(hooks[i].value) : next;
        if (!Object.is(value, hooks[i].value)) { hooks[i].value = value; dirty = true; }
      }];
    },
    useMemo(fn, deps) {
      const i = cursor++;
      if (!hooks[i] || !equalDeps(hooks[i].deps, deps)) hooks[i] = { deps, value: fn() };
      return hooks[i].value;
    },
    useLayoutEffect() {},
    useSyncExternalStore() {},
    useEffect(fn, deps) {
      const i = cursor++;
      if (!hooks[i] || !equalDeps(hooks[i].deps, deps)) {
        pendingEffects.push(() => {
          hooks[i]?.cleanup?.();
          const cleanup = fn();
          hooks[i] = { deps, cleanup: typeof cleanup === 'function' ? cleanup : undefined };
        });
      }
    },
  };
  React.default = React;

  const shoppingModule = { exports: {} };
  new Function('require', 'module', 'exports', 'localStorage', 'window', 'CustomEvent', shoppingCode)(
    (name) => {
      if (name === 'react') return React;
      throw new Error(`Dépendance inattendue dans shoppingList: ${name}`);
    },
    shoppingModule, shoppingModule.exports, storage, win, FakeCustomEvent,
  );
  const shoppingExports = shoppingModule.exports;
  let loadPricesCalls = 0;
  const originalLoadPrices = shoppingExports.loadHdvUnitPrices;
  shoppingExports.loadHdvUnitPrices = (...args) => {
    loadPricesCalls++;
    return originalLoadPrices(...args);
  };

  const recipeCalls = [];
  const modalModule = { exports: {} };
  new Function('require', 'module', 'exports', 'localStorage', 'window', 'document', modalCode)(
    (name) => {
      if (name === 'react') return React;
      if (name === 'react-dom') return { createPortal: (child) => child };
      if (name === 'lucide-react') return { Copy: iconStub, Hammer: iconStub, Package: iconStub, X: iconStub };
      if (name === './DofusGlyphs') {
        return { Check: iconStub, CheckCircle2: iconStub, Circle: iconStub, Coins: iconStub, Loader2: iconStub, ShoppingBag: iconStub };
      }
      if (name === '../services/shoppingList') return shoppingExports;
      if (name === '../services/dofusdb') {
        return {
          fetchItemRecipe: (id) => { recipeCalls.push(id); return Promise.resolve(RECIPE); },
          fetchRecipesBatch: (ids) => { recipeCalls.push(ids); return Promise.resolve([]); },
        };
      }
      throw new Error(`Dépendance inattendue dans CraftOverlayModal: ${name}`);
    },
    modalModule, modalModule.exports, storage, win, { body: {} },
  );

  const props = { mode: 'single', itemId: 9001, itemName: 'Objet fictif', onClose: () => {} };
  let tree = null;
  const renderNow = () => {
    cursor = 0;
    pendingEffects = [];
    const next = modalModule.exports.CraftOverlayModal(props);
    const batch = pendingEffects;
    pendingEffects = [];
    for (const run of batch) run();
    tree = next;
  };

  async function settle() {
    for (let pass = 0; pass < 20; pass++) {
      dirty = false;
      renderNow();
      await new Promise((resolve) => setImmediate(resolve));
      if (!dirty) {
        dirty = false;
        renderNow();
        if (!dirty) return snapshot();
      }
    }
    throw new Error('Le rendu du composant ne se stabilise pas');
  }

  function snapshot() {
    const nodes = [];
    walk(tree, (node) => nodes.push(node));
    const priceInputs = nodes.filter((n) => n.type === 'input' && n.props.placeholder === '0');
    const totalNode = nodes.find((n) => n.type === 'div' && Array.isArray(n.props.children)
      && n.props.children.some((c) => c && typeof c === 'object' && textOf(c) === 'kamas'));
    assert.ok(totalNode, 'le bloc de coût total doit être rendu');
    const totalText = textOf(totalNode).replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
    const sublines = nodes.filter((n) => n.type === 'div' && textOf(n).startsWith('×')).map(textOf);
    return {
      inputValues: priceInputs.map((n) => n.props.value),
      sublines,
      totalText,
      setIngredientPrice(index, value) {
        assert.ok(priceInputs[index], `champ prix ${index} absent`);
        priceInputs[index].props.onChange({ target: { value } });
      },
    };
  }

  return {
    settle,
    view: () => snapshot(),
    writes,
    storedRaw: () => values.get(PRICES_KEY) ?? null,
    loadPricesCalls: () => loadPricesCalls,
    recipeCalls,
    keydownListeners: () => listeners.get('keydown')?.size || 0,
    unmount() {
      closed = true;
      for (const h of hooks) h?.cleanup?.();
      hooks = [];
    },
  };
}

test('CraftOverlayModal : charge les prix via loadHdvUnitPrices et ignore les entrées invalides', async () => {
  const beforeNetwork = networkCalls;
  const raw = '{"101":120,"102":"50","103":-5,"104":null,"105":1e999,"106":7,"107":{"prix":9}}';
  const app = await mountCraftModal({ raw });
  const view = await app.settle();

  assert.ok(app.loadPricesCalls() >= 1, 'le composant doit appeler loadHdvUnitPrices');
  assert.deepEqual(app.recipeCalls, [9001]);
  assert.deepEqual(view.inputValues, [120, '', '', '', '', 7]);
  assert.deepEqual(view.sublines, ['×2 = 240 k', '×3', '×1', '×1', '×1', '×3 = 21 k']);
  assert.equal(view.totalText, '261 kamas');
  assert.deepEqual(app.writes, [], 'la lecture ne réécrit pas le stockage');
  assert.equal(app.storedRaw(), raw);
  assert.equal(app.keydownListeners(), 1);

  app.unmount();
  assert.equal(app.keydownListeners(), 0, 'démontage propre de l’écouteur Escape');
  assert.equal(networkCalls, beforeNetwork, 'aucun appel réseau');
});

const invalidRoots = [
  ['null JSON', 'null'],
  ['tableau de prix', '[10,20]'],
  ['nombre', '42'],
  ['chaîne', '"abc"'],
  ['booléen', 'true'],
  ['JSON invalide', '{ pas du json'],
  ['clé absente', null],
];

for (const [label, raw] of invalidRoots) {
  test(`CraftOverlayModal : prix (${label}) affiche des champs vides et un total nul`, async () => {
    const app = await mountCraftModal({ raw });
    const view = await app.settle();

    assert.ok(app.loadPricesCalls() >= 1);
    assert.deepEqual(view.inputValues, ['', '', '', '', '', '']);
    assert.equal(view.totalText, '0 kamas');
    assert.deepEqual(app.writes, []);
    assert.equal(app.storedRaw(), raw);
    app.unmount();
  });
}

test('CraftOverlayModal : prix (lecture localStorage refusée) affiche des champs vides et un total nul', async () => {
  const app = await mountCraftModal({ raw: '{"101":120}', readError: true });
  const view = await app.settle();

  assert.deepEqual(view.inputValues, ['', '', '', '', '', '']);
  assert.equal(view.totalText, '0 kamas');
  assert.deepEqual(app.writes, []);
  app.unmount();
});

test('CraftOverlayModal : la saisie d’un prix conserve les prix valides et met à jour le total', async () => {
  const app = await mountCraftModal({ raw: '{"101":120,"102":"50","103":-3}' });
  const initial = await app.settle();
  assert.deepEqual(initial.inputValues, [120, '', '', '', '', '']);
  assert.equal(initial.totalText, '240 kamas');

  initial.setIngredientPrice(1, '30');
  const updated = await app.settle();
  assert.deepEqual(updated.inputValues, [120, 30, '', '', '', '']);
  assert.deepEqual(updated.sublines, ['×2 = 240 k', '×3 = 90 k', '×1', '×1', '×1', '×3']);
  assert.equal(updated.totalText, '330 kamas');
  assert.deepEqual(JSON.parse(app.storedRaw()), { '101': 120, '102': 30 });
  app.unmount();
});
