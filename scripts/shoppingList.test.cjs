const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// Charge le vrai fichier shoppingList.ts avec des mocks locaux (localStorage, window, react).
const src = path.resolve(__dirname, '../src');
const cache = new Map();
function load(file) {
  file = path.resolve(src, file);
  assert.ok(file.startsWith(src + path.sep) && file.endsWith('.ts'));
  if (cache.has(file)) return cache.get(file).exports;
  const mod = { exports: {} };
  cache.set(file, mod);
  const compiled = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  new Function('require', 'module', 'exports', compiled)(name => {
    if (name === 'react') return { useEffect: () => {}, useState: (init) => [typeof init === 'function' ? init() : init, () => {}] };
    assert.ok(name.startsWith('.'), 'dépendance externe inattendue');
    return load(path.resolve(path.dirname(file), name + '.ts'));
  }, mod, mod.exports);
  return mod.exports;
}

// Stockage fictif en mémoire, remis à zéro avant chaque test.
const store = new Map();
global.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};

class FakeCustomEvent {
  constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
}
global.CustomEvent = FakeCustomEvent;
const events = [];
global.window = {
  dispatchEvent: (e) => { events.push(e); return true; },
  addEventListener: () => {},
  removeEventListener: () => {},
};

const { loadShoppingList, addItemsToShoppingList, loadHdvUnitPrices, saveHdvUnitPrice, notifyShoppingListChanged } = load('services/shoppingList.ts');

const LIST_KEY = (id) => `dodex_shopping_list_${id || 'default'}`;
const PRICES_KEY = 'dodex_hdv_prices_v1';
const EVENT_NAME = 'dodex:shopping-list-updated';

test.beforeEach(() => { store.clear(); events.length = 0; });

// --- loadShoppingList ---

test('loadShoppingList : renvoie un tableau vide si aucune liste enregistrée', () => {
  assert.deepEqual(loadShoppingList('perso-a'), []);
});

test('loadShoppingList : renvoie un tableau vide si le JSON est invalide', () => {
  store.set(LIST_KEY('perso-a'), '{ pas du json');
  assert.deepEqual(loadShoppingList('perso-a'), []);
});

test('loadShoppingList : renvoie un tableau vide si le stockage ne contient pas un tableau', () => {
  store.set(LIST_KEY('perso-a'), JSON.stringify({ key: 'x', name: 'Objet' }));
  assert.deepEqual(loadShoppingList('perso-a'), []);
});

test('loadShoppingList : lit la clé propre au profil', () => {
  const items = [{ key: 'id:1', itemId: 1, name: 'Objet A', qty: 2, sources: ['S1'], checked: false }];
  store.set(LIST_KEY('perso-a'), JSON.stringify(items));
  assert.deepEqual(loadShoppingList('perso-a'), items);
  assert.deepEqual(loadShoppingList('perso-b'), []);
});

test('loadShoppingList : un profil vide utilise la clé default', () => {
  const items = [{ key: 'name:ble', name: 'Blé', qty: 3, sources: [], checked: true }];
  store.set(LIST_KEY('default'), JSON.stringify(items));
  assert.deepEqual(loadShoppingList(''), items);
});

// --- addItemsToShoppingList ---

test('addItemsToShoppingList : une liste vide ne fait rien et ne sauvegarde pas', () => {
  assert.equal(addItemsToShoppingList('perso-a', [], 'Source'), 0);
  assert.equal(store.has(LIST_KEY('perso-a')), false);
  assert.equal(events.length, 0);
});

test('addItemsToShoppingList : un nom vide ou blanc est ignoré', () => {
  const count = addItemsToShoppingList('perso-a', [
    { name: '', qty: 2 },
    { name: '   ', qty: 3 },
  ], 'Source');
  assert.equal(count, 0);
  assert.deepEqual(loadShoppingList('perso-a'), []);
});

test('addItemsToShoppingList : une quantité nulle ou négative est ignorée', () => {
  const count = addItemsToShoppingList('perso-a', [
    { name: 'Objet A', qty: 0 },
    { name: 'Objet B', qty: -4 },
  ], 'Source');
  assert.equal(count, 0);
  assert.deepEqual(loadShoppingList('perso-a'), []);
});

test('addItemsToShoppingList : fusionne par id et additionne les quantités', () => {
  addItemsToShoppingList('perso-a', [{ itemId: 10, name: 'Objet A', qty: 2 }], 'S1');
  const count = addItemsToShoppingList('perso-a', [{ itemId: 10, name: 'Objet A bis', qty: 3 }], 'S2');
  assert.equal(count, 1);
  const list = loadShoppingList('perso-a');
  assert.equal(list.length, 1);
  assert.equal(list[0].key, 'id:10');
  assert.equal(list[0].qty, 5);
});

test('addItemsToShoppingList : fusionne par nom en minuscules et additionne les quantités', () => {
  addItemsToShoppingList('perso-a', [{ name: 'Blé', qty: 2 }], 'S1');
  const count = addItemsToShoppingList('perso-a', [{ name: '  blé ', qty: 4 }], 'S2');
  assert.equal(count, 1);
  const list = loadShoppingList('perso-a');
  assert.equal(list.length, 1);
  assert.equal(list[0].key, 'name:blé');
  assert.equal(list[0].qty, 6);
});

test('addItemsToShoppingList : une case cochée redevient décochée à la fusion', () => {
  store.set(LIST_KEY('perso-a'), JSON.stringify([
    { key: 'id:7', itemId: 7, name: 'Objet A', qty: 1, sources: ['S1'], checked: true },
  ]));
  addItemsToShoppingList('perso-a', [{ itemId: 7, name: 'Objet A', qty: 1 }], 'S2');
  assert.equal(loadShoppingList('perso-a')[0].checked, false);
});

test('addItemsToShoppingList : la première icône est conservée à la fusion', () => {
  store.set(LIST_KEY('perso-a'), JSON.stringify([
    { key: 'id:7', itemId: 7, name: 'Objet A', qty: 1, iconUrl: 'premiere.png', sources: ['S1'], checked: false },
  ]));
  addItemsToShoppingList('perso-a', [{ itemId: 7, name: 'Objet A', qty: 1, iconUrl: 'seconde.png' }], 'S2');
  assert.equal(loadShoppingList('perso-a')[0].iconUrl, 'premiere.png');
});

test('addItemsToShoppingList : une icône est ajoutée si l’objet existant n’en a pas', () => {
  addItemsToShoppingList('perso-a', [{ itemId: 7, name: 'Objet A', qty: 1 }], 'S1');
  addItemsToShoppingList('perso-a', [{ itemId: 7, name: 'Objet A', qty: 1, iconUrl: 'icone.png' }], 'S2');
  assert.equal(loadShoppingList('perso-a')[0].iconUrl, 'icone.png');
});

test('addItemsToShoppingList : les sources distinctes s’ajoutent sans doublon', () => {
  addItemsToShoppingList('perso-a', [{ itemId: 7, name: 'Objet A', qty: 1 }], 'S1');
  addItemsToShoppingList('perso-a', [{ itemId: 7, name: 'Objet A', qty: 1 }], 'S2');
  addItemsToShoppingList('perso-a', [{ itemId: 7, name: 'Objet A', qty: 1 }], 'S1');
  assert.deepEqual(loadShoppingList('perso-a')[0].sources, ['S1', 'S2']);
});

test('addItemsToShoppingList : renvoie le nombre d’entrées ajoutées ou fusionnées', () => {
  const count = addItemsToShoppingList('perso-a', [
    { itemId: 1, name: 'Objet A', qty: 1 },
    { name: 'Objet B', qty: 2 },
    { name: '', qty: 1 },
    { itemId: 3, name: 'Objet C', qty: 0 },
  ], 'S1');
  assert.equal(count, 2);
  assert.equal(loadShoppingList('perso-a').length, 2);
});

test('addItemsToShoppingList : sauvegarde le résultat et émet un événement', () => {
  const item = { itemId: 4, name: 'Objet A', qty: 2, iconUrl: 'icone.png' };
  addItemsToShoppingList('perso-a', [item], 'S1');
  const saved = JSON.parse(store.get(LIST_KEY('perso-a')));
  assert.deepEqual(saved, [{
    key: 'id:4', itemId: 4, name: 'Objet A', qty: 2,
    iconUrl: 'icone.png', sources: ['S1'], checked: false,
  }]);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, EVENT_NAME);
  assert.deepEqual(events[0].detail, { profileId: 'perso-a' });
});

// --- loadHdvUnitPrices ---

test('loadHdvUnitPrices : renvoie un objet vide si le JSON est invalide', () => {
  store.set(PRICES_KEY, '>>> invalide');
  assert.deepEqual(loadHdvUnitPrices(), {});
});

test('loadHdvUnitPrices : renvoie un objet vide si aucun prix enregistré', () => {
  assert.deepEqual(loadHdvUnitPrices(), {});
});

// --- saveHdvUnitPrice ---

test('saveHdvUnitPrice : arrondit le prix à l’entier le plus proche', () => {
  saveHdvUnitPrice('name:ble', 12.6);
  assert.equal(loadHdvUnitPrices()['name:ble'], 13);
  saveHdvUnitPrice('name:orge', 12.4);
  assert.equal(loadHdvUnitPrices()['name:orge'], 12);
});

test('saveHdvUnitPrice : un prix négatif est ramené à 0', () => {
  saveHdvUnitPrice('name:ble', -50);
  assert.equal(loadHdvUnitPrices()['name:ble'], 0);
});

test('saveHdvUnitPrice : une clé chaîne ou nombre est enregistrée en chaîne', () => {
  saveHdvUnitPrice(42, 100);
  saveHdvUnitPrice('name:ble', 5);
  const prices = loadHdvUnitPrices();
  assert.equal(prices['42'], 100);
  assert.equal(prices['name:ble'], 5);
});

test('saveHdvUnitPrice : émet un événement avec le détail des prix', () => {
  saveHdvUnitPrice('name:ble', 10);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, EVENT_NAME);
  assert.deepEqual(events[0].detail, { prices: true });
});

// --- notifyShoppingListChanged ---

test('notifyShoppingListChanged : émet un événement de mise à jour', () => {
  notifyShoppingListChanged();
  assert.equal(events.length, 1);
  assert.equal(events[0].type, EVENT_NAME);
});
