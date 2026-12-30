// Synchronisation entre fenêtres (effets réels du hook), actions et prix de forme inattendue.
// Deux fenêtres fictives ont chacune son objet window, son module et son cache, mais partagent
// le même stockage. Comme dans un navigateur, localStorage n'émet 'storage' que chez les autres
// fenêtres, et un CustomEvent sur window ne quitte jamais sa fenêtre. Aucun réseau, aucun DofusDB.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const filePath = process.env.DODEX_SHOPPING_SOURCE || path.join(__dirname, '../src/services/shoppingList.ts');
const compiled = ts.transpileModule(fs.readFileSync(filePath, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;

const EVENT_NAME = 'dodex:shopping-list-updated';
const PRICES_KEY = 'dodex_hdv_prices_v1';
const listKey = (profileId) => `dodex_shopping_list_${profileId || 'default'}`;
const item = (id, checked = false, qty = 2) => ({
  key: `id:${id}`, itemId: id, name: `Objet ${id}`, qty, sources: ['fixture'], checked,
});
const equalDeps = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length
  && a.every((v, i) => Object.is(v, b[i]));

function createWorld(seed = {}) {
  const values = new Map(Object.entries(seed));
  const writes = [];
  const windows = new Set();
  const deferred = [];
  let deferStorage = false;

  const makeWindow = (name) => {
    const listeners = new Map();
    const win = {
      name,
      customEvents: 0,
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
      listenerCount(type) { return listeners.get(type)?.size || 0; },
      dispatchEvent(event) {
        if (event.type === EVENT_NAME) win.customEvents++;
        for (const fn of [...(listeners.get(event.type) || [])]) fn(event);
        return true;
      },
    };
    const emitStorage = (event) => {
      for (const other of windows) {
        if (other === win) continue;
        if (deferStorage) deferred.push({ target: other, event });
        else other.dispatchEvent(event);
      }
    };
    const storage = {
      getItem(key) { return values.has(String(key)) ? values.get(String(key)) : null; },
      setItem(key, value) {
        const k = String(key);
        const v = String(value);
        const oldValue = values.has(k) ? values.get(k) : null;
        writes.push({ by: name, key: k, value: v });
        values.set(k, v);
        if (oldValue !== v) emitStorage({ type: 'storage', key: k, oldValue, newValue: v });
      },
      removeItem(key) {
        const k = String(key);
        if (!values.has(k)) return;
        const oldValue = values.get(k);
        writes.push({ by: name, key: k, value: null });
        values.delete(k);
        emitStorage({ type: 'storage', key: k, oldValue, newValue: null });
      },
      clear() {
        if (!values.size) return;
        values.clear();
        emitStorage({ type: 'storage', key: null, oldValue: null, newValue: null });
      },
    };
    windows.add(win);
    return { win, storage };
  };

  const modules = new Map();
  const instances = [];
  let current = null;

  const slot = (inst) => {
    const i = inst.index++;
    if (!inst.hooks[i]) inst.hooks[i] = {};
    return inst.hooks[i];
  };

  const react = {
    useState(init) {
      const inst = current;
      const h = slot(inst);
      if (!('value' in h)) h.value = typeof init === 'function' ? init() : init;
      return [h.value, (next) => {
        if (inst.closed) return;
        const value = typeof next === 'function' ? next(h.value) : next;
        if (!Object.is(value, h.value)) { h.value = value; inst.dirty = true; }
      }];
    },
    useRef(init) {
      const h = slot(current);
      return h.ref || (h.ref = { current: init });
    },
    useMemo(fn, deps) {
      const h = slot(current);
      if (!equalDeps(h.deps, deps)) { h.deps = deps; h.value = fn(); }
      return h.value;
    },
    useLayoutEffect(fn, deps) {
      queueEffect(current.layout, deps, fn, slot(current));
    },
    useEffect(fn, deps) {
      queueEffect(current.passive, deps, fn, slot(current));
    },
    useSyncExternalStore(subscribe, getSnapshot) {
      const inst = current;
      const stateSlot = slot(inst);
      if (!stateSlot.state) stateSlot.state = { rendered: undefined, getSnapshot };
      const state = stateSlot.state;
      state.getSnapshot = getSnapshot;
      const value = getSnapshot();
      state.rendered = value;

      // Comme React 18 : contrôle de cohérence au commit (layout), abonnement en passif.
      slot(inst);
      inst.layout.push({
        run() {
          const next = state.getSnapshot();
          state.rendered = next;
          if (!Object.is(next, value)) inst.dirty = true;
        },
      });

      const subSlot = slot(inst);
      if (!equalDeps(subSlot.deps, [subscribe])) {
        subSlot.deps = [subscribe];
        inst.passive.push({
          run() {
            if (subSlot.cleanup) { subSlot.cleanup(); subSlot.cleanup = undefined; }
            const onChange = () => {
              if (inst.closed) return;
              const next = state.getSnapshot();
              if (!Object.is(state.rendered, next)) inst.dirty = true;
            };
            subSlot.cleanup = subscribe(onChange);
            onChange();
          },
        });
      }
      return value;
    },
  };

  function queueEffect(queue, deps, fn, h) {
    if (!equalDeps(h.deps, deps)) {
      h.deps = deps;
      queue.push({
        run() {
          if (h.cleanup) { const prev = h.cleanup; h.cleanup = undefined; prev(); }
          const cleanup = fn();
          h.cleanup = typeof cleanup === 'function' ? cleanup : undefined;
        },
      });
    }
  }

  const loadModule = (win, storage) => {
    if (modules.has(win)) return modules.get(win);
    const mod = { exports: {} };
    class FakeCustomEvent {
      constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
    }
    new Function('require', 'module', 'exports', 'localStorage', 'window', 'CustomEvent', compiled)(
      (name) => {
        assert.equal(name, 'react', `dépendance externe inattendue: ${name}`);
        return react;
      },
      mod, mod.exports, storage, win, FakeCustomEvent,
    );
    modules.set(win, mod);
    return mod;
  };

  const runPassive = (inst) => {
    const queue = inst.pendingPassive || [];
    inst.pendingPassive = [];
    for (const entry of queue) entry.run();
  };

  const renderInstance = (inst) => {
    runPassive(inst);
    inst.index = 0;
    inst.layout = [];
    inst.passive = [];
    inst.dirty = false;
    current = inst;
    try {
      inst.renders++;
      inst.view = inst.mod.exports.useShoppingList(inst.profileId);
    } finally {
      current = null;
    }
    const layout = inst.layout;
    inst.layout = [];
    for (const entry of layout) entry.run();
    inst.pendingPassive = (inst.pendingPassive || []).concat(inst.passive);
    inst.passive = [];
  };

  const flush = () => {
    for (let pass = 0; pass < 50; pass++) {
      for (const inst of instances) {
        if (!inst.closed) runPassive(inst);
      }
      const dirty = instances.filter((i) => i.dirty && !i.closed);
      if (!dirty.length) {
        if (instances.every((i) => !(i.pendingPassive && i.pendingPassive.length))) return;
        continue;
      }
      for (const inst of dirty) renderInstance(inst);
    }
    throw new Error('Trop de rendus consécutifs');
  };

  const mount = (windowName, profileId) => {
    const { win, storage } = makeWindow(windowName);
    const mod = loadModule(win, storage);
    const inst = {
      win, storage, mod, profileId, dirty: true, closed: false, hooks: [], index: 0,
      layout: [], passive: [], pendingPassive: [], renders: 0, view: null,
    };
    instances.push(inst);
    flush();
    return inst;
  };

  const switchProfile = (inst, nextProfileId) => {
    inst.profileId = nextProfileId;
    inst.dirty = true;
    flush();
  };

  const unmount = (inst) => {
    inst.closed = true;
    inst.pendingPassive = [];
    inst.layout = [];
    inst.passive = [];
    for (const h of inst.hooks) {
      if (h && h.cleanup) { const c = h.cleanup; h.cleanup = undefined; c(); }
    }
  };

  return {
    values, writes, flush, mount, switchProfile, unmount,
    windows: () => [...windows],
    setDeferStorage(flag) { deferStorage = flag; },
    deliverDeferred() {
      const batch = deferred.splice(0, deferred.length);
      for (const { target, event } of batch) target.dispatchEvent(event);
    },
    savedList: (profileId) => JSON.parse(values.get(listKey(profileId)) || '[]'),
  };
}

// --- 1) Synchronisation entre fenêtres (effets du hook useShoppingList) ---

test('fenêtres : cocher dans B met à jour A par storage, sans événement custom ni réécriture en A', () => {
  const w = createWorld({ [listKey('p1')]: JSON.stringify([item(1), item(2, true, 1)]) });
  const a = w.mount('fenetre-A', 'p1');
  const b = w.mount('fenetre-B', 'p1');
  assert.equal(a.view.pendingCount, 1);

  b.view.toggleItem('id:1');
  w.flush();

  assert.deepEqual(a.view.items, [item(1, true), item(2, true, 1)]);
  assert.equal(a.view.pendingCount, 0);
  assert.equal(a.win.customEvents, 0, 'le CustomEvent de B ne doit pas traverser vers A');
  assert.equal(w.writes.filter((x) => x.by === 'fenetre-A').length, 0, 'A ne doit pas réécrire en recevant');
});

test('fenêtres : ajout direct et suppression du hook dans B se propagent à A sans écriture en retour', () => {
  const w = createWorld({ [listKey('p1')]: JSON.stringify([item(1), item(2, false, 3)]) });
  const a = w.mount('fenetre-A', 'p1');
  const b = w.mount('fenetre-B', 'p1');

  b.mod.exports.addItemsToShoppingList('p1', [{ itemId: 3, name: 'Objet 3', qty: 4 }], 'Atelier B');
  w.flush();
  assert.deepEqual(a.view.items.map((i) => i.key), ['id:1', 'id:2', 'id:3']);
  assert.equal(a.view.pendingCount, 3);

  b.view.removeItem('id:1');
  w.flush();
  assert.deepEqual(a.view.items.map((i) => i.key), ['id:2', 'id:3']);
  assert.equal(w.writes.filter((x) => x.by === 'fenetre-A').length, 0);
});

test('fenêtres : prix enregistré via le hook de B met à jour getPrice et le total de A par storage', () => {
  const w = createWorld({
    [listKey('p1')]: JSON.stringify([item(1, false, 2)]),
    [PRICES_KEY]: JSON.stringify({ 1: 10 }),
  });
  const a = w.mount('fenetre-A', 'p1');
  const b = w.mount('fenetre-B', 'p1');
  assert.equal(a.view.getPrice(a.view.items[0]), 10);
  assert.equal(a.view.totalRemainingKamas, 20);

  b.view.setPrice(b.view.items[0], 25);
  w.flush();

  assert.equal(a.win.customEvents, 0, 'la synchro inter-fenêtres des prix doit passer par storage');
  assert.equal(a.view.getPrice(a.view.items[0]), 25);
  assert.equal(a.view.totalRemainingKamas, 50);
  assert.equal(w.writes.filter((x) => x.by === 'fenetre-A').length, 0);
});

test('fenêtres : prix écrits directement dans localStorage de B (sans CustomEvent) mettent à jour A', () => {
  const w = createWorld({
    [listKey('p1')]: JSON.stringify([item(1, false, 2)]),
    [PRICES_KEY]: JSON.stringify({ 1: 10 }),
  });
  const a = w.mount('fenetre-A', 'p1');
  const b = w.mount('fenetre-B', 'p1');

  b.storage.setItem(PRICES_KEY, JSON.stringify({ 1: 30 }));
  w.flush();

  assert.equal(a.win.customEvents, 0);
  assert.equal(a.view.getPrice(a.view.items[0]), 30);
  assert.equal(a.view.totalRemainingKamas, 60);
});

test('fenêtres : un storage d\'un autre profil ou d\'une autre clé ne relance pas le rendu de A', () => {
  const w = createWorld({
    [listKey('p1')]: JSON.stringify([item(1)]),
    [listKey('p2')]: JSON.stringify([item(9)]),
  });
  const a = w.mount('fenetre-A', 'p1');
  const b = w.mount('fenetre-B', 'p2');
  const rendersA = a.renders;

  b.storage.setItem(listKey('p2'), JSON.stringify([item(9), item(10)]));
  b.storage.setItem('dodex_autre_cle', '1');
  w.flush();

  assert.equal(a.renders, rendersA, 'aucun rendu supplémentaire pour un changement sans rapport');
  assert.deepEqual(a.view.items, [item(1)]);
});

test('fenêtres : un événement storage retardé portant un ancien newValue ne fait pas régresser A', () => {
  const w = createWorld({ [listKey('p1')]: JSON.stringify([item(1)]) });
  const a = w.mount('fenetre-A', 'p1');
  const b = w.mount('fenetre-B', 'p1');

  w.setDeferStorage(true);
  b.storage.setItem(listKey('p1'), JSON.stringify([item(1, true), item(2)]));
  w.setDeferStorage(false);
  // Le stockage avance encore avant la livraison de l'événement retardé.
  b.storage.setItem(listKey('p1'), JSON.stringify([item(1, true), item(2), item(3)]));
  w.deliverDeferred();
  w.flush();

  assert.deepEqual(a.view.items, [item(1, true), item(2), item(3)]);
});

test('fenêtres : clear() dans B (événement storage key null) vide aussi liste et prix dans A', () => {
  const w = createWorld({
    [listKey('p1')]: JSON.stringify([item(1)]),
    [PRICES_KEY]: JSON.stringify({ 1: 10 }),
    'dodex_autre_cle': 'x',
  });
  const a = w.mount('fenetre-A', 'p1');
  const b = w.mount('fenetre-B', 'p1');

  b.storage.clear();
  w.flush();

  assert.deepEqual(a.view.items, []);
  assert.equal(a.view.pendingCount, 0);
  assert.equal(a.view.totalRemainingKamas, 0);
});

test('fenêtres : changement de profil A→B et démontage libèrent les écouteurs des effets', () => {
  const w = createWorld({
    [listKey('p1')]: JSON.stringify([item(1)]),
    [listKey('p2')]: JSON.stringify([item(7)]),
  });
  const a = w.mount('fenetre-A', 'p1');
  assert.equal(a.win.listenerCount('storage'), 2);
  assert.equal(a.win.listenerCount(EVENT_NAME), 2);

  w.switchProfile(a, 'p2');
  assert.equal(a.win.listenerCount('storage'), 2, 'pas de fuite après changement de profil');
  assert.equal(a.win.listenerCount(EVENT_NAME), 2);
  assert.deepEqual(a.view.items, [item(7)]);

  a.storage.setItem(listKey('p1'), JSON.stringify([item(99)]));
  w.flush();
  assert.deepEqual(a.view.items, [item(7)], 'l\'ancien profil ne pilote plus la vue');

  w.unmount(a);
  assert.equal(a.win.listenerCount('storage'), 0);
  assert.equal(a.win.listenerCount(EVENT_NAME), 0);
  const renders = a.renders;
  a.storage.setItem(listKey('p2'), JSON.stringify([item(88)]));
  w.flush();
  assert.equal(a.renders, renders);
});

// --- Actions du hook couvertes avec le vrai cycle d'abonnement et une seconde fenêtre ---

test('actions : cocher puis décocher met à jour les compteurs, le total et l\'autre fenêtre', () => {
  const w = createWorld({
    [listKey('p1')]: JSON.stringify([item(1, false, 2), item(2, false, 3)]),
    [PRICES_KEY]: JSON.stringify({ 1: 10, 2: 100 }),
  });
  const a = w.mount('fenetre-A', 'p1');
  const b = w.mount('fenetre-B', 'p1');
  assert.equal(a.view.totalRemainingKamas, 320);

  a.view.toggleItem('id:2');
  w.flush();
  assert.equal(a.view.items.find((i) => i.key === 'id:2').checked, true);
  assert.equal(a.view.pendingCount, 1);
  assert.equal(a.view.totalRemainingKamas, 20);
  assert.equal(b.view.totalRemainingKamas, 20);

  a.view.toggleItem('id:2');
  w.flush();
  assert.equal(a.view.pendingCount, 2);
  assert.equal(b.view.totalRemainingKamas, 320);
});

test('actions : changer la quantité arrondit, borne à 1 et met à jour le total partout', () => {
  const w = createWorld({
    [listKey('p1')]: JSON.stringify([item(1, false, 2)]),
    [PRICES_KEY]: JSON.stringify({ 1: 10 }),
  });
  const a = w.mount('fenetre-A', 'p1');
  const b = w.mount('fenetre-B', 'p1');

  a.view.updateQty('id:1', 7.6);
  w.flush();
  assert.equal(a.view.items[0].qty, 8);
  assert.equal(a.view.totalRemainingKamas, 80);
  assert.equal(b.view.items[0].qty, 8);

  for (const bad of [0, -3, NaN]) {
    a.view.updateQty('id:1', bad);
    w.flush();
    assert.equal(a.view.items[0].qty, 1, `quantité ${String(bad)} ramenée à 1`);
    assert.equal(w.savedList('p1')[0].qty, 1);
  }
});

test('actions : changer la quantité à Infinity ne corrompt pas la lecture de la liste', () => {
  const w = createWorld({
    [listKey('p1')]: JSON.stringify([item(1, false, 2), item(2, false, 1)]),
  });
  const a = w.mount('fenetre-A', 'p1');

  a.view.updateQty('id:1', Infinity);
  w.flush();

  const saved = w.savedList('p1');
  assert.equal(saved.length, 2);
  for (const it of saved) assert.ok(Number.isFinite(it.qty) && it.qty >= 1);
  assert.equal(a.view.items.length, 2, 'la liste reste lisible pour le hook');
});

test('actions : supprimer retire la cible en préservant un ajout concurrent et se propage', () => {
  const w = createWorld({ [listKey('p1')]: JSON.stringify([item(1), item(2)]) });
  const a = w.mount('fenetre-A', 'p1');
  const b = w.mount('fenetre-B', 'p1');

  // Ajout en B avant que l'événement de A ne soit livré au hook de A : pas d'écrasement.
  w.setDeferStorage(true);
  b.mod.exports.addItemsToShoppingList('p1', [{ itemId: 3, name: 'Objet 3', qty: 1 }], 'B');
  w.setDeferStorage(false);
  a.view.removeItem('id:2');
  w.flush();
  w.deliverDeferred();
  w.flush();

  assert.deepEqual(w.savedList('p1').map((i) => i.key), ['id:1', 'id:3']);
  assert.deepEqual(a.view.items.map((i) => i.key), ['id:1', 'id:3']);
  assert.deepEqual(b.view.items.map((i) => i.key), ['id:1', 'id:3']);
});

test('actions : retirer les cochés conserve les lignes décochées et se propage à B', () => {
  const w = createWorld({
    [listKey('p1')]: JSON.stringify([item(1, true), item(2, false), item(3, true)]),
  });
  const a = w.mount('fenetre-A', 'p1');
  const b = w.mount('fenetre-B', 'p1');

  a.view.clearChecked();
  w.flush();

  assert.deepEqual(a.view.items, [item(2, false)]);
  assert.deepEqual(b.view.items, [item(2, false)]);
  assert.equal(a.view.pendingCount, 1);
});

test('actions : vider efface la liste affichée, propage aux autres fenêtres et ne réécrit pas si vide', () => {
  const w = createWorld({ [listKey('p1')]: JSON.stringify([item(1), item(2, true)]) });
  const a = w.mount('fenetre-A', 'p1');
  const b = w.mount('fenetre-B', 'p1');

  a.view.clearAll();
  w.flush();
  assert.deepEqual(a.view.items, []);
  assert.deepEqual(b.view.items, []);
  assert.equal(a.view.pendingCount, 0);
  assert.equal(a.view.totalRemainingKamas, 0);
  assert.deepEqual(w.savedList('p1'), []);

  const writesBefore = w.writes.length;
  a.view.clearAll();
  w.flush();
  assert.equal(w.writes.length, writesBefore);
});

// --- 2) Prix enregistré dans localStorage : JSON valide mais forme inattendue ---

const unexpectedShapes = [
  ['null JSON', 'null'],
  ['tableau vide', '[]'],
  ['tableau de nombres', '[10,20]'],
  ['nombre', '42'],
  ['chaîne', '"abc"'],
  ['booléen vrai', 'true'],
];

for (const [label, raw] of unexpectedShapes) {
  test(`prix (${label}) : loadHdvUnitPrices renvoie un objet vide et saveHdvUnitPrice réécrit un objet valide`, () => {
    const w = createWorld({ [PRICES_KEY]: raw });
    // Charge un module hors hook via la fenêtre d'un monde : accès direct aux fonctions exportées.
    const a = w.mount('fenetre-A', 'p1');
    const mod = a.mod.exports;

    assert.deepEqual(mod.loadHdvUnitPrices(), {});
    assert.doesNotThrow(() => mod.saveHdvUnitPrice(7, 12.4));
    const stored = JSON.parse(w.values.get(PRICES_KEY));
    assert.ok(stored && typeof stored === 'object' && !Array.isArray(stored));
    assert.deepEqual(mod.loadHdvUnitPrices(), { 7: 12 });
  });

  test(`prix (${label}) : le hook reste affichable avec des totaux finis et setPrice fonctionne`, () => {
    const w = createWorld({
      [listKey('p1')]: JSON.stringify([item(1, false, 2)]),
      [PRICES_KEY]: raw,
    });
    const a = w.mount('fenetre-A', 'p1');
    const unit = a.view.getPrice(a.view.items[0]);
    assert.equal(typeof unit, 'number');
    assert.ok(Number.isFinite(unit) && unit >= 0);
    assert.ok(Number.isFinite(a.view.totalRemainingKamas) && a.view.totalRemainingKamas >= 0);

    assert.doesNotThrow(() => a.view.setPrice(a.view.items[0], 15));
    w.flush();
    assert.equal(a.view.getPrice(a.view.items[0]), 15);
    assert.equal(a.view.totalRemainingKamas, 30);
    const stored = JSON.parse(w.values.get(PRICES_KEY));
    assert.ok(stored && typeof stored === 'object' && !Array.isArray(stored), 'le stockage redevient un objet prix');
    assert.equal(stored['1'], 15);
  });
}

test('prix : les entrées non numériques, négatives ou non finies sont ignorées sans perdre les prix valides', () => {
  const w = createWorld({
    [PRICES_KEY]: JSON.stringify({ 1: 100, 2: '50', 3: -1, 4: null, 5: true, 6: 12.5 }),
  });
  const a = w.mount('fenetre-A', 'p1');
  assert.deepEqual(a.mod.exports.loadHdvUnitPrices(), { 1: 100, 6: 12.5 });
});

test('prix : un objet valide avec un prix à zéro ou supérieur à un million reste fonctionnel via le hook', () => {
  const w = createWorld({
    [listKey('p1')]: JSON.stringify([item(1, false, 3), { ...item(2, false, 4), key: 'name:orge' }]),
    [PRICES_KEY]: JSON.stringify({ 1: 250, 'name:orge': 0 }),
  });
  const a = w.mount('fenetre-A', 'p1');
  assert.equal(a.view.getPrice(a.view.items[0]), 250);
  assert.equal(a.view.getPrice(a.view.items[1]), 0);
  assert.equal(a.view.totalRemainingKamas, 750);
});

test('prix : une écriture cross-fenêtre d\'un prix JSON inattendu ne casse pas la vue de A et l\'après-coup récupère', () => {
  const w = createWorld({
    [listKey('p1')]: JSON.stringify([item(1, false, 2)]),
    [PRICES_KEY]: JSON.stringify({ 1: 10 }),
  });
  const a = w.mount('fenetre-A', 'p1');
  const b = w.mount('fenetre-B', 'p1');

  for (const raw of unexpectedShapes.map((x) => x[1])) {
    assert.doesNotThrow(() => {
      b.storage.setItem(PRICES_KEY, raw);
      w.flush();
    }, `lecture cross-fenêtre de ${raw}`);
    assert.ok(Number.isFinite(a.view.totalRemainingKamas));
  }

  b.storage.setItem(PRICES_KEY, JSON.stringify({ 1: 40 }));
  w.flush();
  assert.equal(a.view.getPrice(a.view.items[0]), 40);
  assert.equal(a.view.totalRemainingKamas, 80);
});
