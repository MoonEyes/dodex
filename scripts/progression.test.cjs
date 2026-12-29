const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

require.extensions['.ts'] = (module, file) => module._compile(
  ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: 'CommonJS', target: 'ES2022' } }).outputText, file
);
const src = (...parts) => require(path.join(__dirname, '..', 'src', ...parts));

// Stockage fictif : la trace d'annulation doit survivre au rechargement de la page
const store = new Map();
global.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  key: (i) => [...store.keys()][i] ?? null,
  get length() { return store.size; },
};
/** Relit le module comme après un rechargement : rien ne reste en mémoire. */
const undo = () => {
  const file = path.join(__dirname, '..', 'src', 'services', 'undo.ts');
  delete require.cache[file];
  return require(file);
};

const companion = src('services', 'companion.ts');
const data = require('../src/data/questActivities.json');

const NOW = Date.UTC(2026, 11, 26, 18);
const said = (id, answer, patch = {}) => ({ id, at: NOW - 86_400_000, answer, level: 60, minutes: 30, mood: 'dofus', near: false, unsure: false, ...patch });

// --- Défaut 7 : « J'en suis à l'étape » --------------------------------------------------------

test('étapes validées : « Annuler » remet l’état d’avant, même après rechargement', () => {
  store.clear();
  const before = { 1: 3 };
  const after = { 1: 3, 2: 1, 3: 1 };
  undo().pushUndo('perso-a', { kind: 'ocre', label: '2 monstres cochés', changes: undo().countChanges(before, after) });
  const [entry] = undo().readUndo('perso-a', 'ocre');
  assert.deepEqual(undo().revertCounts(after, entry.changes), before);
  undo().dropUndo('perso-a', entry.id);
  assert.deepEqual(undo().readUndo('perso-a', 'ocre'), []);
});

test('étapes validées : ce qui a changé après le geste est gardé', () => {
  const { countChanges, revertCounts } = undo();
  const changes = countChanges({ 1: 3 }, { 1: 3, 2: 1, 3: 1 });
  // Depuis le geste : le 2 est passé à 2 (autre fenêtre), le 9 a été coché à la main, le 1 a baissé
  assert.deepEqual(revertCounts({ 1: 2, 2: 2, 3: 1, 9: 1 }, changes), { 1: 2, 2: 2, 9: 1 });
});

test('la trace d’annulation appartient à un personnage, et une trace abîmée est ignorée', () => {
  store.clear();
  undo().pushUndo('perso-a', { kind: 'ocre', label: 'x', changes: [[2, 0, 1]] });
  assert.deepEqual(undo().readUndo('perso-b', 'ocre'), []);
  assert.deepEqual(undo().readUndo('perso-a', 'goal'), []);
  undo().clearAllUndo();
  assert.deepEqual(undo().readUndo('perso-a', 'ocre'), []);
  for (const bad of ['{', 'null', '{}', '[null,{"kind":"ocre"},{"id":"1","kind":"goal","label":"x"}]']) {
    store.set(undo().undoKey('perso-a'), bad);
    for (const kind of ['ocre', 'items', 'goal', 'quests']) assert.deepEqual(undo().readUndo('perso-a', kind), [], bad);
  }
});

// --- Défaut 8 : objectif supprimé, « Tout valider », « Remplacer ces quantités » ----------------

test('objectif supprimé : il revient à sa place, sans toucher aux autres', () => {
  const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((id) => ({ id, title: id, category: 'Autre', steps: [{ id: `${id}1`, text: 'étape', done: true }] }));
  const { revertGoal } = undo();
  assert.deepEqual(revertGoal([a, c], b, 1), [a, b, c]);
  assert.deepEqual(revertGoal([c, d], b, 1), [c, b, d], 'un objectif créé après le geste reste');
  assert.deepEqual(revertGoal([], b, 1), [b]);
  assert.deepEqual(revertGoal([a, b], b, 0), [a, b], 'déjà revenu : pas de doublon');
});

test('« Tout valider » : la trace garde les seules quêtes cochées par ce geste, même après rechargement', () => {
  store.clear();
  undo().pushUndo('perso-a', { kind: 'quests', label: '2 quêtes d’avant validées', questIds: [2, 3] });
  assert.deepEqual(undo().readUndo('perso-a', 'quests').map((e) => e.questIds), [[2, 3]]);
});

test('« Remplacer ces quantités » : les anciennes quantités reviennent, les retouches restent', () => {
  const item = (id, qty, extra = {}) => ({ id, name: `Objet ${id}`, ...(qty === undefined ? {} : { qty }), ...extra });
  const before = [item(1, 500), item(2, 4, { atLeast: true }), item(3, undefined), item(4, 9)];
  const after = [item(1, 10), item(2, 4), item(3, 7), item(4, 9), item(5, 2)];
  const { itemChanges, revertItems } = undo();
  const changes = itemChanges(before, after);
  assert.deepEqual(revertItems(after, changes), before);
  // Depuis le geste : quantité du 1 corrigée à la main, 2 retiré, 6 ajouté
  const later = [item(1, 11), item(3, 7), item(4, 9), item(5, 2), item(6, 1)];
  assert.deepEqual(revertItems(later, changes), [item(1, 11), item(3, undefined), item(4, 9), item(6, 1)]);
});

// --- Défaut 9 : quantité inconnue --------------------------------------------------------------

test('un objet possédé en quantité inconnue est « à vérifier », jamais « à prévoir »', () => {
  const quest = [...data.quests[0]];
  quest[17] = [[1, 5], [2, 5], [3, 5], [4, 5], [5, 5]];
  const fake = { ...data, items: { 1: 'Sans quantité', 2: 'Au moins assez', 3: 'Au moins trop peu', 4: 'Jamais vu', 5: 'Deux' } };
  const items = companion.itemsFor(quest, fake, [{ id: 1 }, { id: 2, qty: 6, atLeast: true }, { id: 3, qty: 2, atLeast: true }, { id: 5, qty: 2 }]);
  const { missing, check } = companion.readiness(items);
  assert.deepEqual(check.map((i) => i.id), [1, 3]);
  assert.deepEqual(missing.map((i) => [i.id, i.need]), [[4, 5], [5, 3]]);
});

// --- Petites erreurs ---------------------------------------------------------------------------

test('29 étapes sur 50 donnent 58 %', () => {
  const { goalProgress } = src('services', 'goals.ts');
  const goal = (done, total) => [{ id: 'g', title: 'g', category: 'Autre', steps: Array.from({ length: total }, (_, i) => ({ id: `${i}`, text: 'x', done: i < done })) }];
  assert.equal(goalProgress(goal(29, 50))[0].percent, 58);
  for (let total = 1; total <= 200; total += 1) {
    for (let done = 0; done <= total; done += 1) {
      const { percent } = goalProgress(goal(done, total))[0];
      assert.ok(percent * total <= done * 100 && (percent + 1) * total > done * 100, `${done}/${total} : ${percent}`);
    }
  }
});

test('liste collée : « Blé,2,Orge,3 » donne Blé ×2 et Orge ×3, les autres formats restent lus', () => {
  const { parsePastedList } = src('services', 'pasteList.ts');
  const read = (text) => parsePastedList(text).map((e) => `${e.name}=${e.qty}`);
  const both = ['Blé=2', 'Orge=3'];
  for (const text of ['Blé,2,Orge,3', 'Blé;2;Orge;3', 'Blé, 2, Orge, 3', 'Blé : 2, Orge : 3', '2 Blé, 3 Orge', '2x Blé, 3x Orge', 'Blé x2, Orge x3', 'Blé (x2); Orge (x3)', 'Blé,2\nOrge,3']) {
    assert.deepEqual(read(text), both, text);
  }
  assert.deepEqual(read('Blé,2'), ['Blé=2']);
  assert.deepEqual(read('Blé, Orge'), ['Blé=1', 'Orge=1']);
  assert.deepEqual(read('Blé,20,Orge'), ['Blé=20', 'Orge=1']);
});

test('liste collée : la liste d’échange de DODEX garde son premier monstre', () => {
  const { parsePastedList } = src('services', 'pasteList.ts');
  const read = (text) => parsePastedList(text).map((e) => `${e.name}=${e.qty}`);
  assert.deepEqual(read('[Éternelle Moisson — Perso Fictif] Cherche (2) : Premier le Faux, Second la Fausse'), ['Premier le Faux=1', 'Second la Fausse=1']);
  assert.deepEqual(read('[Éternelle Moisson — Perso [Test]] Échange doublons (2) : Premier le Faux (x1), Second la Fausse (x3)'), ['Premier le Faux=1', 'Second la Fausse=3']);
  assert.deepEqual(read('[Éternelle Moisson — Perso Fictif] Cherche (1) : Premier le Faux'), ['Premier le Faux=1']);
  assert.deepEqual(read('[Objet Fictif] x2'), ['Objet Fictif=2']);
});

test('« trop dur » se retire seule, les autres réponses restent', () => {
  const quest = data.quests.find((q) => q[3] >= 50 && q[3] <= 60);
  const id = quest[0];
  const answers = [said(1, 'later'), said(id, 'hard', { level: 198 }), said(2, 'done')];
  const ask = (list) => companion.suggest({
    data: { ...data, quests: [[...quest.slice(0, 4), '', ...quest.slice(5)]] }, goalQuestIds: [], answers: list, now: NOW,
    situation: { minutes: 0, mood: 'xp' }, player: { level: 200, classId: 8, completedQuestIds: [] },
  });
  assert.equal(ask(answers).length, 0, 'au niveau 198, elle ne revient pas toute seule');
  assert.deepEqual(companion.setAsideAsHard(answers, 200), [id]);
  const rest = companion.forgetHard(answers, id);
  assert.deepEqual(rest, [answers[0], answers[2]]);
  assert.equal(ask(rest).length, 1);
  assert.deepEqual(companion.forgetHard([said(id, 'go'), said(id, 'later')], id), [said(id, 'go'), said(id, 'later')]);
  assert.deepEqual(companion.setAsideAsHard([said(id, 'hard'), said(id, 'done')], 60), []);
  assert.deepEqual(companion.setAsideAsHard([said(id, 'hard')], 65), [], 'cinq niveaux plus tard, elle est déjà revenue');
});

test('un niveau 1 ne reçoit aucune quête bien trop haute', () => {
  const player = { level: 1, classId: 8, completedQuestIds: [] };
  for (const minutes of [15, 30, 60, 0]) for (const mood of companion.MOODS) {
    const picks = companion.suggest({ data, goalQuestIds: [], answers: [], now: NOW, situation: { minutes, mood }, player, count: 50 });
    assert.ok(picks.length, `${mood}, ${minutes} min : au moins une proposition`);
    for (const { quest } of picks) assert.ok(quest[3] <= 21, `${quest[1]}, niv. ${quest[3]}`);
  }
});

// --- Restes du verdict de la PR #4 --------------------------------------------------------------

/** Charge un module qui utilise React, avec des hooks factices : assez pour l'appeler une fois. */
function withFakeReact(load) {
  const Module = require('node:module');
  const original = Module._load;
  const react = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
    useRef: () => ({ current: null }),
    useEffect: () => {},
    useLayoutEffect: () => {},
    useSyncExternalStore: (_subscribe, snapshot) => snapshot(),
  };
  react.default = react;
  const fakes = { react, 'react-dom': { createPortal: (child, target) => ({ child, target }) }, 'lucide-react': {} };
  Module._load = function (request, ...rest) {
    if (request.endsWith('.css')) return {};
    return fakes[request] ?? original.call(this, request, ...rest);
  };
  try {
    return load();
  } finally {
    Module._load = original;
  }
}

test('liste collée : une virgule ou un point-virgule en trop ne fait rien perdre', () => {
  const { parsePastedList } = src('services', 'pasteList.ts');
  const read = (text) => parsePastedList(text).map((e) => `${e.name}=${e.qty}`);
  const both = ['Blé=2', 'Orge=3'];
  for (const text of ['Blé,2,Orge,3,', 'Blé;2;Orge;3;', 'Blé,2,Orge,3, ', 'Blé,2,,Orge,3', 'Blé;2;;Orge;3', 'Blé,2,\nOrge,3,', '2 Blé, 3 Orge,']) {
    assert.deepEqual(read(text), both, text);
  }
  assert.deepEqual(read('Blé,2,'), ['Blé=2']);
  assert.deepEqual(read('Blé,,Orge'), ['Blé=1', 'Orge=1']);
});

test('deux barres « Annuler » vont dans la même pile, qui les range l’une sous l’autre', () => {
  store.clear();
  undo().pushUndo('perso-a', { kind: 'quests', label: 'x', questIds: [2] });
  undo().pushUndo('perso-a', { kind: 'ocre', label: 'y', changes: [[2, 0, 1]] });
  const added = [];
  const element = () => ({ className: '' });
  global.document = {
    body: { appendChild: (el) => added.push(el) },
    createElement: element,
    querySelector: (selector) => added.find((el) => `.${el.className}` === selector) ?? null,
  };
  require.extensions['.tsx'] = (module, file) => module._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: 'CommonJS', target: 'ES2022', jsx: 'react' } }).outputText, file
  );
  try {
    const bars = withFakeReact(() => {
      const { UndoBar } = src('components', 'UndoBar.tsx');
      return ['quests', 'ocre'].map((kind) => UndoBar({ profileId: 'perso-a', kind, onUndo: () => {} }));
    });
    assert.equal(added.length, 1, 'une seule pile créée');
    assert.ok(bars.every((bar) => bar.target === added[0]));
  } finally {
    delete global.document;
  }
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'components', 'UndoBar.css'), 'utf8');
  assert.match(css, /\.dodex-undo-stack \{[^}]*flex-direction: column/);
  assert.doesNotMatch(css.slice(css.indexOf('.dodex-undo.dodex-undo {')), /position: fixed/);
});

// Ce témoin concerne plusieurs gestes successifs. Les hooks factices
// ci-dessus suffisent à un rendu statique (UndoBar), mais ici chaque clic
// doit partir du profil affiché PUBLIC après le rendu précédent, comme dans
// React. Exécuter également les effets de commit : sans eux le callback
// d'une sélection non commise est, à juste titre, inactif.
function withRenderedProfileGestures(run) {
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
  global.document = { documentElement: { style: { setProperty() {}, removeProperty() {} } } };
  global.window = { addEventListener() {}, removeEventListener() {} };
  Module._load = function (request, ...rest) {
    return request === 'react' ? react : original.call(this, request, ...rest);
  };
  try {
    const { useAppState } = src('hooks', 'useAppState.ts');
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
    run(id => { view.toggleQuestCompleted(id); rendre(); });
  } finally {
    for (const s of slots) s.cleanup?.();
    Module._load = original;
    if (previousDocument === undefined) delete global.document; else global.document = previousDocument;
    if (previousWindow === undefined) delete global.window; else global.window = previousWindow;
  }
}

test('une quête décochée puis recochée après « Tout valider » est gardée par « Annuler »', () => {
  store.clear();
  const { STATE_KEYS } = src('services', 'backup.ts');
  store.set(STATE_KEYS.profiles, JSON.stringify([{
    id: 'perso-a', name: 'Fictif', classId: 8, gender: 'male', server: 'Fictif',
    level: 200, dofusWindowTitle: '', completedQuestIds: [2, 3],
    completedStepIds: [], pinnedQuestIds: [], activeRoadmapId: 'dofus-vulbis', notes: '', createdAt: NOW,
  }]));
  store.set(STATE_KEYS.activeProfile, 'perso-a');
  undo().pushUndo('perso-a', { kind: 'quests', label: '2 quêtes d’avant validées', questIds: [2, 3] });
  undo().pushUndo('perso-a', { kind: 'ocre', label: 'y', changes: [[2, 0, 1]] });
  const left = () => undo().readUndo('perso-a', 'quests').map((e) => e.questIds);
  const quests = () => JSON.parse(store.get(STATE_KEYS.profiles))[0].completedQuestIds;
  withRenderedProfileGestures(toggle => {
    toggle(9);
    assert.deepEqual(left(), [[2, 3]], 'une autre quête ne change rien');
    toggle(2);
    assert.ok(!quests().includes(2), 'la quête est réellement décochée');
    toggle(2);
    assert.ok(quests().includes(2), 'le deuxième geste, après rendu, la recochera réellement');
    assert.deepEqual(left(), [[3]]);
    toggle(3);
    assert.deepEqual(left(), [], 'plus rien à annuler : la barre part');
    assert.equal(undo().readUndo('perso-a', 'ocre').length, 1);
    assert.deepEqual(new Set(quests()), new Set([9, 2]), 'la quête recochée et la quête manuelle sont conservées');
  });
});

test('« Reproposer » après « J’y vais » ou « Pas maintenant » puis « Trop dur » repropose vraiment', () => {
  const quest = data.quests.find((q) => q[3] >= 50 && q[3] <= 60);
  const alone = [...quest.slice(0, 4), '', ...quest.slice(5)];
  const id = alone[0];
  for (const before of ['go', 'later']) {
    const rest = companion.forgetHard([said(7, 'later'), said(id, before, { at: NOW - 3_600_000 }), said(id, 'hard', { at: NOW - 60_000 })], id);
    assert.equal(companion.currentActivity(rest, []), null, `${before} : pas « En cours »`);
    const picks = companion.suggest({
      data: { ...data, quests: [alone] }, goalQuestIds: [], answers: rest, now: NOW,
      situation: { minutes: 0, mood: 'xp' }, player: { level: 60, classId: 8, completedQuestIds: [] },
    });
    assert.equal(picks.length, 1, `${before} : de nouveau proposée`);
    assert.deepEqual(rest, [said(7, 'later')]);
  }
  const done = said(id, 'done');
  assert.deepEqual(companion.forgetHard([done, said(id, 'go'), said(id, 'hard')], id), [done]);
});

test('recettes : une quantité inconnue ne compte pas pour 1 et ne va pas au panier', () => {
  const { findCrafts } = src('services', 'crafts.ts');
  const rows = [[9, 1, [1, 2], [5, 2]]];
  const [idea] = findCrafts(rows, new Map([[1, undefined], [2, 10]]));
  assert.deepEqual([idea.missing, idea.check, idea.times], [[], [{ id: 1, qty: 5 }], 0]);
  assert.deepEqual(findCrafts(rows, new Map([[1, undefined], [2, 10]]), 0), [], 'pas « réalisable maintenant »');
  const [short] = findCrafts(rows, new Map([[1, undefined], [2, 1]]));
  assert.deepEqual(short.missing, [{ id: 2, qty: 1 }], 'le panier ne reçoit que ce qui est sûr');
  assert.equal(findCrafts(rows, new Map([[1, undefined]])).length, 1, 'l’objet vu compte comme possédé');
  const [one] = findCrafts([[9, 1, [1], [1]]], new Map([[1, undefined]]));
  assert.deepEqual([one.times, one.check], [0, [{ id: 1, qty: 1 }]]);
});
