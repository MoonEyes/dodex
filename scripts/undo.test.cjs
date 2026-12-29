const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');

for (const ext of ['.ts', '.tsx']) {
  require.extensions[ext] = (module, file) => module._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file, compilerOptions: { module: 'CommonJS', target: 'ES2022', jsx: 'react' } }).outputText, file
  );
}
const file = (...parts) => path.join(__dirname, '..', 'src', ...parts);

// Stockage fictif, qui peut refuser toute écriture
const store = new Map();
let refuse = false;
const writable = () => { if (refuse) throw new Error('stockage refusé (essai)'); };
global.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { writable(); store.set(k, String(v)); },
  removeItem: (k) => { writable(); store.delete(k); },
  key: (i) => [...store.keys()][i] ?? null,
  get length() { return store.size; },
};

// Des hooks factices : assez pour appeler une fois un composant ou un hook
const react = {
  Fragment: 'fragment',
  createElement: (type, props, ...children) => ({ type, props, children }),
  useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
  useRef: () => ({ current: null }),
  useEffect: () => {},
  useLayoutEffect: () => {},
  useSyncExternalStore: (_subscribe, snapshot) => { react.snapshot = snapshot; return snapshot(); },
};
react.default = react;
const fakes = { react, 'react-dom': { createPortal: (child) => child }, 'lucide-react': {} };
const load = Module._load;
Module._load = function (request, ...rest) {
  if (request.endsWith('.css')) return {};
  return fakes[request] ?? load.call(this, request, ...rest);
};
global.document = { querySelector: () => ({}) };

/** Repart d'une session neuve : stockage vide et modules relus, rien en mémoire. */
function session() {
  store.clear();
  refuse = false;
  for (const name of Object.keys(require.cache)) if (name.startsWith(file())) delete require.cache[name];
  return require(file('services', 'undo.ts'));
}

const item = (id, qty, extra = {}) => ({ id, name: `Objet ${id}`, ...(qty === undefined ? {} : { qty }), ...extra });

/** Le geste « Remplacer ces quantités », puis « Annuler » sur ce que le joueur a maintenant. */
function undoItems(before, after, current) {
  const undo = session();
  undo.pushUndo('perso-a', { kind: 'items', label: 'x', changes: undo.itemChanges(before, after) });
  return undo.revertItems(current, undo.readUndo('perso-a', 'items')[0].changes);
}

/** Les textes affichés par la barre « Annuler ». */
function bar(kind) {
  const { UndoBar } = require(file('components', 'UndoBar.tsx'));
  const texts = [];
  const walk = (node) => {
    if (typeof node === 'string') texts.push(node);
    else if (Array.isArray(node)) node.forEach(walk);
    else if (node) walk(node.children);
  };
  const tree = UndoBar({ profileId: 'perso-a', kind, onUndo: () => {} });
  walk(tree);
  return { text: texts.join(' '), tree };
}

/** Des gestes successifs sur un profil fictif valide, chacun après un rendu commis. */
function withRenderedQuests(completedQuestIds, run) {
  const { STATE_KEYS } = require(file('services', 'backup.ts'));
  store.set(STATE_KEYS.profiles, JSON.stringify([{
    id: 'perso-a', name: 'Fictif', classId: 8, gender: 'male', server: 'Fictif',
    level: 200, dofusWindowTitle: '', completedQuestIds, completedStepIds: [],
    pinnedQuestIds: [], activeRoadmapId: 'dofus-vulbis', notes: '', createdAt: 1,
  }]));
  store.set(STATE_KEYS.activeProfile, 'perso-a');
  const Module = require('node:module');
  const original = Module._load;
  const previousDocument = global.document, previousWindow = global.window;
  const slots = [];
  let index = 0, dirty = true, layouts = [], passives = [], view;
  const same = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  const nextSlot = () => slots[index] ?? (slots[index] = {});
  const take = () => { const s = nextSlot(); index++; return s; };
  function effect(fn, deps, list) {
    const s = take();
    if (!same(s.deps, deps)) {
      s.deps = deps;
      list.push(() => { s.cleanup?.(); s.cleanup = fn(); });
    }
  }
  const react = {
    useState(initial) {
      const s = take();
      if (!('value' in s)) s.value = typeof initial === 'function' ? initial() : initial;
      return [s.value, value => {
        const next = typeof value === 'function' ? value(s.value) : value;
        if (!Object.is(s.value, next)) { s.value = next; dirty = true; }
      }];
    },
    useRef(initial) { const s = take(); return s.ref ?? (s.ref = { current: initial }); },
    useMemo(fn, deps) {
      const s = take();
      if (!same(s.deps, deps)) { s.value = fn(); s.deps = deps; }
      return s.value;
    },
    useLayoutEffect(fn, deps) { effect(fn, deps, layouts); },
    useEffect(fn, deps) { effect(fn, deps, passives); },
  };
  react.default = react;
  global.document = { ...previousDocument, documentElement: { style: { setProperty() {}, removeProperty() {} } } };
  global.window = { addEventListener() {}, removeEventListener() {} };
  Module._load = function (request, ...rest) {
    return request === 'react' ? react : original.call(this, request, ...rest);
  };
  try {
    const { useAppState } = require(file('hooks', 'useAppState.ts'));
    // UndoBar garde son propre mock statique ; seul le hook est ordonnancé.
    Module._load = original;
    function rendre() {
      for (let n = 0; dirty && n < 20; n++) {
        dirty = false; index = 0; layouts = []; passives = [];
        view = useAppState();
        for (const f of layouts) f();
        for (const f of passives) f();
      }
      assert.equal(dirty, false, 'les effets convergent vers un rendu commis');
    }
    rendre();
    run({
      toggleQuestCompleted(id) { view.toggleQuestCompleted(id); rendre(); },
      setQuestsCompleted(ids, done) { view.setQuestsCompleted(ids, done); rendre(); },
      diskQuests() { return JSON.parse(store.get(STATE_KEYS.profiles))[0].completedQuestIds; },
    });
  } finally {
    for (const s of slots) s.cleanup?.();
    Module._load = original;
    if (previousDocument === undefined) delete global.document; else global.document = previousDocument;
    if (previousWindow === undefined) delete global.window; else global.window = previousWindow;
  }
}
const questsLeft = (undo) => undo.readUndo('perso-a', 'quests').map((e) => e.questIds);

// --- Quantité à 0, quantité inconnue, champ retouché -------------------------------------------

test('quantité à 0 : la quantité revient, le champ retouché depuis le geste reste', () => {
  const renamed = { name: 'Nom retouché' };
  assert.deepEqual(undoItems([item(1, 5)], [item(1, 0)], [item(1, 0, renamed)]), [item(1, 5, renamed)]);
  assert.deepEqual(undoItems([item(1, 0)], [item(1, 8)], [item(1, 8, renamed)]), [item(1, 0, renamed)]);
});

test('quantité inconnue : elle redevient inconnue sans écraser le champ retouché', () => {
  const icon = { iconUrl: 'fictif://icone' };
  const [back] = undoItems([item(1, undefined)], [item(1, 10)], [item(1, 10, icon)]);
  assert.deepStrictEqual(back, item(1, undefined, icon));
});

test('champ retouché : fusion champ par champ entre avant, après le geste et maintenant', () => {
  const before = [item(1, 4, { atLeast: true, iconUrl: 'fictif://avant' })];
  const after = [item(1, 10)];
  // L'icône que le geste avait retirée revient, le nom retouché reste
  assert.deepEqual(
    undoItems(before, after, [item(1, 10, { name: 'Retouché' })]),
    [item(1, 4, { atLeast: true, iconUrl: 'fictif://avant', name: 'Retouché' })]
  );
  // Quantité retouchée : elle reste, sans reprendre l'ancien « au moins »
  assert.deepEqual(undoItems(before, after, [item(1, 11)]), [item(1, 11, { iconUrl: 'fictif://avant' })]);
});

test('champ retouché : un objet ajouté par le geste puis retouché n’est pas supprimé', () => {
  const mine = item(2, 3, { name: 'Retouché' });
  assert.deepEqual(undoItems([], [item(2, 3)], [mine]), [mine]);
});

test('champ retouché : des quêtes recochées en bloc depuis le geste restent cochées', () => {
  const undo = session();
  undo.pushUndo('perso-a', { kind: 'quests', label: '2 quêtes', questIds: [2, 3] });
  withRenderedQuests([2, 3], ({ setQuestsCompleted, diskQuests }) => {
    setQuestsCompleted([2], false);
    assert.deepEqual(diskQuests(), [3], 'le geste a réellement décoché la quête');
    setQuestsCompleted([2], true);
    assert.deepEqual(new Set(diskQuests()), new Set([2, 3]), 'le deuxième geste a réellement recoché la quête');
    assert.deepEqual(questsLeft(undo), [[3]]);
  });
});

// --- Trace abîmée ------------------------------------------------------------------------------

const read = (kind, entry) => {
  const undo = session();
  store.set(undo.undoKey('perso-a'), JSON.stringify([{ id: 'e1', label: 'x', kind, ...entry }]));
  return undo.readUndo('perso-a', kind);
};
const ignored = (kind, cases) => {
  for (const [why, entry] of cases) assert.deepEqual(read(kind, entry), [], why);
};

test('trace abîmée : une quantité négative n’est jamais restaurée, et l’entrée est ignorée en entier', () => {
  const undo = session();
  const changes = [[1, item(1, 2), item(1, 9)], [2, item(2, -5), item(2, 9)]];
  store.set(undo.undoKey('perso-a'), JSON.stringify([{ id: 'e1', label: 'x', kind: 'items', changes }]));
  const current = [item(1, 9), item(2, 9)];
  const restored = undo.readUndo('perso-a', 'items').reduce((list, e) => undo.revertItems(list, e.changes), current);
  assert.deepEqual(restored, current);
  ignored('ocre', [
    ['avant négatif', { changes: [[1, -2, 1]] }],
    ['après négatif', { changes: [[1, 1, -1]] }],
  ]);
});

test('trace abîmée : quantité illisible, identifiant ou forme invalide dans les objets et le suivi Ocre', () => {
  const good = [1, 0, 1];
  ignored('ocre', [
    ['texte', { changes: [good, [2, '3', 1]] }],
    ['null', { changes: [good, [2, null, 1]] }],
    ['fraction', { changes: [good, [2, 1.5, 1]] }],
    ['au-delà de 99', { changes: [good, [2, 100, 1]] }],
    ['identifiant texte', { changes: [good, ['2', 0, 1]] }],
    ['identifiant négatif', { changes: [[-1, 0, 1]] }],
    ['identifiant en double', { changes: [good, good] }],
    ['triplet court', { changes: [good, [2, 0]] }],
    ['liste vide', { changes: [] }],
  ]);
  const ok = [1, item(1, 2), item(1, 9)];
  ignored('items', [
    ['quantité texte', { changes: [ok, [2, item(2, 'beaucoup'), item(2, 9)]] }],
    ['quantité null', { changes: [ok, [2, item(2, null), item(2, 9)]] }],
    ['autre identifiant', { changes: [ok, [2, item(3, 1), item(2, 9)]] }],
    ['sans nom', { changes: [ok, [2, { id: 2, qty: 1 }, item(2, 9)]] }],
    ['« au moins » texte', { changes: [ok, [2, item(2, 1, { atLeast: 'oui' }), item(2, 9)]] }],
    ['objet absent', { changes: [ok, [2, 7, item(2, 9)]] }],
    ['rien avant ni après', { changes: [ok, [2, null, null]] }],
  ]);
});

test('trace abîmée : objectif ou quêtes mal formés', () => {
  const goal = { id: 'g', title: 'g', category: 'Autre', steps: [] };
  ignored('goal', [
    ['place négative', { goal, index: -1 }],
    ['sans titre', { goal: { ...goal, title: undefined }, index: 0 }],
    ['étape vide', { goal: { ...goal, steps: [null] }, index: 0 }],
  ]);
  ignored('quests', [
    ['identifiant négatif', { questIds: [2, -3] }],
    ['liste vide', { questIds: [] }],
  ]);
});

// --- Stockage refusé ---------------------------------------------------------------------------

test('stockage refusé à l’oubli d’une quête : « Annuler » n’est plus proposé de la session', () => {
  const undo = session();
  undo.pushUndo('perso-a', { kind: 'quests', label: '2 quêtes', questIds: [2, 3] });
  undo.pushUndo('perso-a', { kind: 'ocre', label: 'y', changes: [[2, 0, 1]] });
  withRenderedQuests([2, 3], ({ toggleQuestCompleted, diskQuests }) => {
    refuse = true;
    toggleQuestCompleted(2);
    assert.deepEqual(diskQuests(), [2, 3], 'le profil non enregistré ne prétend pas avoir changé');
    assert.deepEqual(questsLeft(undo), []);
    refuse = false;
    // L'ancienne trace restée sur le disque ne revient pas, même après une autre écriture
    assert.deepEqual(questsLeft(undo), []);
    undo.pushUndo('perso-a', { kind: 'quests', label: '1 quête', questIds: [8] });
    assert.deepEqual(questsLeft(undo), [[8]]);
    assert.equal(undo.readUndo('perso-a', 'ocre').length, 1, 'les autres gestes restent');
  });
});

test('stockage refusé : le joueur le lit, et la barre se rafraîchit', () => {
  const undo = session();
  undo.pushUndo('perso-a', { kind: 'quests', label: '2 quêtes validées', questIds: [2, 3] });
  withRenderedQuests([2, 3], ({ toggleQuestCompleted, diskQuests }) => {
    assert.match(bar('quests').text, /2 quêtes validées/);
    const snapshot = react.snapshot;
    const shown = snapshot();
    refuse = true;
    toggleQuestCompleted(2);
    assert.deepEqual(diskQuests(), [2, 3], 'le refus de stockage ne confirme pas le geste');
    assert.notEqual(snapshot(), shown, 'sans changement de cliché, React garde l’ancienne barre');
    const { text } = bar('quests');
    assert.match(text, /n'est plus proposé pour ce geste/);
    assert.doesNotMatch(text, /2 quêtes validées/);
  });
});

test('stockage refusé au moment du geste : le joueur le lit, aucun geste plus ancien ne prend sa place', () => {
  const undo = session();
  undo.pushUndo('perso-a', { kind: 'ocre', label: 'ancien geste', changes: [[2, 0, 1]] });
  refuse = true;
  undo.pushUndo('perso-a', { kind: 'ocre', label: 'nouveau geste', changes: [[3, 0, 1]] });
  refuse = false;
  assert.deepEqual(undo.readUndo('perso-a', 'ocre'), []);
  const { text } = bar('ocre');
  assert.match(text, /n'est plus proposé pour ce geste/);
  assert.doesNotMatch(text, /ancien geste/);
  assert.equal(bar('items').tree, null, 'les autres panneaux ne disent rien');
});

test('stockage refusé à « Annuler » ou à la fermeture : le geste ne revient pas', () => {
  const undo = session();
  undo.pushUndo('perso-a', { kind: 'ocre', label: 'x', changes: [[2, 0, 1]] });
  const [entry] = undo.readUndo('perso-a', 'ocre');
  refuse = true;
  undo.dropUndo('perso-a', entry.id);
  assert.deepEqual(undo.readUndo('perso-a', 'ocre'), []);
});
