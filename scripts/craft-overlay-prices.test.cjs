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

async function mountCraftModal({ raw = null, readError = false, recipe = RECIPE } = {}) {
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
  const cartCalls = [];
  const copyCalls = [];
  const win = {
    krosmoAPI: { copyText(value) { copyCalls.push(value); } },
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
  let sessionKey;
  let deferNextFunctional = false;
  let deferredFunctional;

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
      const generation = hooks;
      return [hooks[i].value, (next) => {
        if (closed || generation !== hooks) return;
        if (deferNextFunctional && typeof next === 'function') {
          deferNextFunctional = false;
          // Injection ciblée : évaluer le calcul capturé après démontage sans
          // le publier dans React. Vérifie sa propre garde d'effet externe.
          const previous = generation[i].value;
          deferredFunctional = () => next(previous);
          return;
        }
        const value = typeof next === 'function' ? next(generation[i].value) : next;
        if (!Object.is(value, generation[i].value)) { generation[i].value = value; dirty = true; }
      }];
    },
    useMemo(fn, deps) {
      const i = cursor++;
      if (!hooks[i] || !equalDeps(hooks[i].deps, deps)) hooks[i] = { deps, value: fn() };
      return hooks[i].value;
    },
    useRef(init) { const i = cursor++; if (!hooks[i]) hooks[i] = { ref: { current: init } }; return hooks[i].ref; },
    useLayoutEffect(fn, deps) { React.useEffect(fn, deps); },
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
  const originalAdd = shoppingExports.addItemsToShoppingList;
  shoppingExports.addItemsToShoppingList = (...args) => { cartCalls.push(args); return originalAdd(...args); };
  let loadPricesCalls = 0;
  const originalLoadPrices = shoppingExports.loadHdvUnitPrices;
  shoppingExports.loadHdvUnitPrices = (...args) => {
    loadPricesCalls++;
    return originalLoadPrices(...args);
  };

  const recipeCalls = [];
  const modalModule = { exports: {} };
  new Function('require', 'module', 'exports', 'localStorage', 'window', 'document', 'setTimeout', modalCode)(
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
          fetchItemRecipe: (id) => { recipeCalls.push(id); return Promise.resolve(typeof recipe === 'function' ? recipe(id) : recipe); },
          fetchRecipesBatch: (ids) => { recipeCalls.push(ids); return Promise.resolve([]); },
        };
      }
      throw new Error(`Dépendance inattendue dans CraftOverlayModal: ${name}`);
    },
    modalModule, modalModule.exports, storage, win, { body: {} }, () => {},
  );

  let props = { mode: 'single', itemId: 9001, itemName: 'Objet fictif', onClose: () => {} };
  let tree = null;
  const renderNow = () => {
    cursor = 0;
    pendingEffects = [];
    const outer = modalModule.exports.CraftOverlayModal(props);
    // Le wrapper réel fournit la clé de session ; le banc garde les générations
    // de hooks distinctes lorsqu'elle change. Le jury ReactDOM vérifie le vrai montage.
    let next = outer;
    if (typeof outer.type === 'function') {
      if (sessionKey !== outer.props.key) {
        for (const h of hooks) h?.cleanup?.();
        hooks = [];
        cursor = 0;
        sessionKey = outer.props.key;
      }
      next = outer.type(outer.props);
    }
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
    const priceInputs = nodes.filter((n) => n.type === 'input' && n.props.placeholder === 'Non saisi');
    const totalBlock = nodes.find((n) => n.type === 'div' && Array.isArray(n.props.children)
      && n.props.children.some((c) => c?.type === 'div' && textOf(c).trim() === 'Coût Total Craft estimé'));
    const totalNode = totalBlock?.props.children[1];
    const totalText = textOf(totalNode).replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
    const sublines = nodes.filter((n) => n.type === 'div' && textOf(n).startsWith('×')).map(textOf);
    const cart = nodes.find(n => n.type === 'button' && (textOf(n).includes('Panier HDV') || textOf(n).includes('Ajouté au Panier') || textOf(n).includes('Aucun article ajouté')));
    const copy = nodes.find(n => n.type === 'button' && textOf(n).includes('Copier'));
    const checks = nodes.filter(n => n.type === 'button' && textOf(n).includes('×'));
    return {
      cart,
      copy,
      loading: textOf(tree).includes('Chargement des recettes'),
      checkIngredient(index) { checks[index].props.onClick(); },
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
    updateProps(next) { props = { ...props, ...next }; return settle(); },
    deferNextFunctional() { deferNextFunctional = true; },
    evaluateDeferred() { assert.ok(deferredFunctional); return deferredFunctional(); },
    view: () => snapshot(),
    writes,
    cartCalls,
    copyCalls,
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
  assert.deepEqual(view.sublines, ['×2 = 240 k', '×3 · Coût indisponible', '×1 · Coût indisponible', '×1 · Coût indisponible', '×1 · Coût indisponible', '×3 = 21 k']);
  assert.equal(view.totalText, 'Estimation indisponible');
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
  test(`CraftOverlayModal : prix (${label}) affiche des champs vides et une estimation indisponible`, async () => {
    const app = await mountCraftModal({ raw });
    const view = await app.settle();

    assert.ok(app.loadPricesCalls() >= 1);
    assert.deepEqual(view.inputValues, ['', '', '', '', '', '']);
    assert.equal(view.totalText, 'Estimation indisponible');
    assert.deepEqual(app.writes, []);
    assert.equal(app.storedRaw(), raw);
    app.unmount();
  });
}

test('CraftOverlayModal : prix (lecture localStorage refusée) affiche des champs vides et une estimation indisponible', async () => {
  const app = await mountCraftModal({ raw: '{"101":120}', readError: true });
  const view = await app.settle();

  assert.deepEqual(view.inputValues, ['', '', '', '', '', '']);
  assert.equal(view.totalText, 'Estimation indisponible');
  assert.deepEqual(app.writes, []);
  app.unmount();
});

test('CraftOverlayModal : la saisie d’un prix conserve les prix valides et met à jour le total', async () => {
  const app = await mountCraftModal({ raw: '{"101":120,"102":"50","103":-3}' });
  const initial = await app.settle();
  assert.deepEqual(initial.inputValues, [120, '', '', '', '', '']);
  assert.equal(initial.totalText, 'Estimation indisponible');

  initial.setIngredientPrice(1, '30');
  const updated = await app.settle();
  assert.deepEqual(updated.inputValues, [120, 30, '', '', '', '']);
  assert.deepEqual(updated.sublines, ['×2 = 240 k', '×3 = 90 k', '×1 · Coût indisponible', '×1 · Coût indisponible', '×1 · Coût indisponible', '×3 · Coût indisponible']);
  assert.equal(updated.totalText, 'Estimation indisponible');
  assert.deepEqual(JSON.parse(app.storedRaw()), { '101': 120, '102': 30, '103': -3 });
  // L'entrée invalide non éditée doit rester brute, mais pas être affichée/calculée comme prix.
  assert.equal(updated.inputValues[2], '');
  assert.equal(updated.sublines[2], '×1 · Coût indisponible');
  app.unmount();
});


test('CraftOverlayModal : renseigner tous les prix, y compris zéro, débloque la somme ; vider un prix la rend inconnue', async () => {
  const app = await mountCraftModal({ raw: '{"101":120,"102":30,"104":0,"105":0,"106":0,"107":9}' });
  const initial = await app.settle();
  assert.deepEqual(initial.inputValues, [120, 30, '', 0, 0, 0]);
  assert.equal(initial.totalText, 'Estimation indisponible');
  initial.setIngredientPrice(2, '0');
  const complete = await app.settle();
  assert.equal(complete.totalText, '330 kamas');
  assert.equal(complete.inputValues[2], 0);
  assert.equal(complete.sublines[2], '×1 = 0 k');
  complete.setIngredientPrice(2, '');
  const cleared = await app.settle();
  assert.equal(cleared.totalText, 'Estimation indisponible');
  assert.equal(cleared.inputValues[2], '');
  assert.equal(Object.hasOwn(JSON.parse(app.storedRaw()), '103'), false);
  assert.equal(JSON.parse(app.storedRaw())['107'], 9);
  app.unmount();
});

test('CraftOverlayModal : protection des callbacks même invoqués directement malgré disabled', async () => {
  const app = await mountCraftModal({ raw: '{}', recipe: {
    ...RECIPE, ingredients: [{ id: 101, name: 'Ressource invalide', quantity: Infinity }, { id: 102, name: 'Ressource valide', quantity: 3 }],
  } });
  const view = await app.settle();
  assert.equal(view.cart.props.disabled, true);
  assert.equal(view.copy.props.disabled, true);
  view.cart.props.onClick();
  view.copy.props.onClick();
  assert.deepEqual(app.cartCalls, []);
  assert.deepEqual(app.copyCalls, []);
  assert.deepEqual(app.writes, []);
  view.checkIngredient(0);
  const next = await app.settle();
  assert.equal(next.cart.props.disabled, false);
  assert.equal(next.copy.props.disabled, true);
  next.cart.props.onClick();
  next.copy.props.onClick();
  assert.equal(app.cartCalls.length, 1);
  assert.deepEqual(app.cartCalls[0][1].map(({ itemId, qty }) => ({ itemId, qty })), [{ itemId: 102, qty: 3 }]);
  assert.deepEqual(app.copyCalls, []);
  app.unmount();
});

test('CraftOverlayModal : une estimation indisponible ne bloque pas une quantité exportable', async () => {
  const app = await mountCraftModal({ raw: '{"101":1.7e308}', recipe: {
    ...RECIPE, ingredients: [{ id: 101, name: 'Ressource A', quantity: 2 }, { id: 102, name: 'Ressource B', quantity: 3 }],
  } });
  const view = await app.settle();
  assert.equal(view.totalText, 'Estimation indisponible');
  assert.equal(view.cart.props.disabled, false);
  assert.equal(view.copy.props.disabled, false);
  view.cart.props.onClick();
  view.copy.props.onClick();
  assert.equal(app.cartCalls.length, 1);
  assert.deepEqual(app.cartCalls[0][1].map(x => x.qty), [2, 3]);
  assert.equal(app.copyCalls.length, 1);
  assert.match(app.copyCalls[0], /2x Ressource A/);
  assert.match(app.copyCalls[0], /3x Ressource B/);
  app.unmount();
});

test('CraftOverlayModal : reçu du panier nul ne produit pas un message de succès', async () => {
  const app = await mountCraftModal({ raw: '{}', recipe: {
    ...RECIPE, ingredients: [{ id: 101, name: 'Ressource zéro', quantity: 0 }],
  } });
  const view = await app.settle();
  view.cart.props.onClick();
  const after = await app.settle();
  assert.match(textOf(after.cart), /Aucun article ajouté/);
  assert.doesNotMatch(after.cart.props.className, /emerald/);
  assert.equal(app.cartCalls.length, 1);
  view.copy.props.onClick();
  assert.match(app.copyCalls[0], /0x Ressource zéro/);
  app.unmount();
});

test('CraftOverlayModal : en attendant une autre recette aucun callback capturé ne transfère l’ancienne', async () => {
  let resolve;
  const wait = new Promise((done) => { resolve = done; });
  const afterRecipe = { ...RECIPE, resultName: 'Nouvelle recette', ingredients: [{ id: 201, name: 'Nouvelle ressource', quantity: 7 }] };
  const app = await mountCraftModal({ raw: '{}', recipe: (id) => id === 9001 ? RECIPE : wait });
  const old = await app.settle();
  const pending = await app.updateProps({ itemId: 9002 });
  assert.equal(pending.loading, true);
  assert.equal(pending.cart, undefined);
  assert.equal(pending.copy, undefined);
  old.cart.props.onClick();
  old.copy.props.onClick();
  assert.deepEqual(app.cartCalls, []);
  assert.deepEqual(app.copyCalls, []);
  resolve(afterRecipe);
  const loaded = await app.settle();
  loaded.cart.props.onClick();
  loaded.copy.props.onClick();
  assert.deepEqual(app.cartCalls[0][1].map(({ itemId, qty }) => ({ itemId, qty })), [{ itemId: 201, qty: 7 }]);
  assert.match(app.copyCalls[0], /7x Nouvelle ressource/);
  assert.doesNotMatch(app.copyCalls[0], /Ressource A/);
  app.unmount();
});

test('CraftOverlayModal : une ancienne recette démontée ne peut plus exporter', async () => {
  const app = await mountCraftModal({ raw: '{}' });
  const old = await app.settle();
  app.unmount();
  old.cart.props.onClick();
  old.copy.props.onClick();
  assert.deepEqual(app.cartCalls, []);
  assert.deepEqual(app.copyCalls, []);
  assert.deepEqual(app.writes, []);
});

test('CraftOverlayModal : la saisie prix d’une ancienne session ne peut écraser les prix du nouveau montage', async () => {
  const app = await mountCraftModal({ raw: '{"101":4,"201":3}', recipe: id => id === 9001 ? RECIPE : {
    ...RECIPE, ingredients: [{ id: 201, name: 'Ressource nouvelle', quantity: 7 }],
  } });
  const old = await app.settle();
  const current = await app.updateProps({ itemId: 9002 });
  current.setIngredientPrice(0, '9');
  await app.settle();
  const raw = app.storedRaw(), writes = app.writes.length;
  old.setIngredientPrice(0, '17');
  assert.equal(app.storedRaw(), raw);
  assert.equal(app.writes.length, writes);
  assert.deepEqual(JSON.parse(raw), { '101':4, '201':9 });
  app.unmount();
});

test('CraftOverlayModal : callbacks prix capturés avant démontage sont inertes', async () => {
  const app = await mountCraftModal({ raw: '{"101":4}' });
  const old = await app.settle();
  app.unmount();
  old.setIngredientPrice(0, '');
  old.setIngredientPrice(0, '17');
  assert.deepEqual(app.writes, []);
  assert.equal(app.storedRaw(), '{"101":4}');
});

test('CraftOverlayModal : prix sauvegardé immédiatement, même si React diffère ses calculs ; ancien handler inerte', async () => {
  const app = await mountCraftModal({ raw: '{"101":4}' });
  const view = await app.settle();
  app.deferNextFunctional();
  view.setIngredientPrice(0, '17');
  // La saisie persistée n'est plus un effet externe dans un updater React différé.
  assert.equal(app.storedRaw(), '{"101":17}');
  assert.deepEqual(app.writes, [[PRICES_KEY, '{"101":17}']]);
  app.unmount();
  view.setIngredientPrice(0, '19');
  assert.equal(app.storedRaw(), '{"101":17}');
  assert.deepEqual(app.writes, [[PRICES_KEY, '{"101":17}']]);
});
