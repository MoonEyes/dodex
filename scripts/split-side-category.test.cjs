const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const React = require('react');
const ts = require('typescript');

// Le dépôt n'installe pas de DOM de test. Ce petit ordonnanceur exerce le
// composant JSX exact avec effets de layout et promesses contrôlés. Il ne
// prétend pas simuler un navigateur ni un appel au service de quêtes.
const file = path.join(__dirname, '..', 'src', 'components', 'SplitSideDrawer.tsx');
const source = fs.readFileSync(file, 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  jsx: ts.JsxEmit.React, esModuleInterop: true,
} }).outputText;

const same = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
const category = (id, questId) => ({ kind: 'category', categoryId: id, categoryName: 'Catégorie ' + id, questId });
const item = (id, categoryId) => ({ id, categoryId, name: 'Quête ' + id, levelMin: 1, levelMax: 1 });
const noop = () => {};
const Icon = () => null;
const Child = () => null;
const Hunt = () => null;
const Cart = () => null;

function deferred() {
  let resolve, reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}
function walk(tree, fn) {
  if (Array.isArray(tree)) { for (const x of tree) walk(x, fn); return; }
  if (!React.isValidElement(tree)) return;
  fn(tree); walk(tree.props.children, fn);
}
function text(tree) {
  if (Array.isArray(tree)) return tree.map(text).join('');
  if (React.isValidElement(tree)) return text(tree.props.children);
  return typeof tree === 'string' || typeof tree === 'number' ? String(tree) : '';
}

function harness(fetchCategory) {
  const slots = [], pendingEffects = [];
  let cursor = 0, dirty = true, tree, preCommit, props, mounted = true;
  const requests = [], actions = [];
  const schedule = (fn, deps) => {
    const i = cursor++, prev = slots[i];
    if (!prev || !same(prev.deps, deps)) pendingEffects.push({ i, prev, fn, deps });
  };
  const hooks = {
    ...React,
    useState(initial) {
      const i = cursor++;
      if (!slots[i]) slots[i] = { value: typeof initial === 'function' ? initial() : initial };
      return [slots[i].value, value => {
        if (!mounted) return;
        const next = typeof value === 'function' ? value(slots[i].value) : value;
        if (!Object.is(slots[i].value, next)) { slots[i].value = next; dirty = true; }
      }];
    },
    useRef(initial) {
      const i = cursor++;
      return slots[i] ??= { current: initial };
    },
    useMemo(fn, deps) {
      const i = cursor++, prev = slots[i];
      if (!prev || !same(prev.deps, deps)) slots[i] = { value: fn(), deps };
      return slots[i].value;
    },
    useLayoutEffect: schedule, useEffect: schedule,
  };
  const module = { exports: {} };
  const modules = {
    react: hooks,
    'lucide-react': { Columns2: Icon, Search: Icon, X: Icon },
    './DofusGlyphs': { ChevronLeft: Icon, ChevronRight: Icon, PanelRight: Icon, ShoppingBag: Icon },
    '../data/uiIcons': { DOFUS_UI_ICONS: {}, getOfficialQuestCategoryIcon: () => '' },
    '../data/zaaps': { DOFUS_ZAAPS: [{ x: 1, y: 2, name: 'Zaap fictif', region: 'Région fictive' }] },
    '../services/dofusdb': {
      fetchQuestsByCategory: fetchCategory || function(id, options) { const d = deferred(); requests.push({ ...d, id, options }); return d.promise; },
    },
    '../services/questGuideEngine': {
      buildSeriesQuestsFromRoadmap: () => [{ questId: 900, name: 'Parcours fictif' }],
      sortCategoryQuests: list => [...list].sort((a, b) => a.id - b.id),
    },
    '../services/shoppingList': { useShoppingList: () => ({ pendingCount: 0 }) },
    './TreasureHuntView': { TreasureHuntView: Hunt },
    './ShoppingListPanel': { ShoppingListPanel: Cart },
    './QuestStepGuidePanel': { QuestStepGuidePanel: Child },
  };
  new Function('require', 'exports', 'module', compiled)(name => {
    assert.ok(name in modules, 'Unexpected import: ' + name); return modules[name];
  }, module.exports, module);
  const component = module.exports.SplitSideDrawer;
  const record = kind => (...args) => actions.push([kind, ...args]);
  props = {
    activeTool: 'quest', guideFocus: category(1), profile: { id: 'a', completedQuestIds: [] },
    activeRoadmap: { id: 'roadmap', name: 'Parcours local', iconUrl: '' },
    onChangeTool: record('tool'), onClose: noop, onChangeGuideFocus: record('focus'),
    onToggleQuest: record('quest'), onToggleStep: record('step'), onSetStepsCompleted: record('steps'),
    onFollowInHud: record('hud'), onTravel: record('travel'),
  };
  function render() {
    let count = 0;
    while (dirty) {
      assert.ok(++count < 20, 'boucle de rendu');
      dirty = false; cursor = 0; pendingEffects.length = 0;
      tree = component(props);
      if (count === 1) preCommit = tree;
      const effects = [...pendingEffects];
      for (const e of effects) e.prev?.cleanup?.();
      for (const { i, fn, deps } of effects) slots[i] = { deps, cleanup: fn() };
    }
  }
  async function flush() {
    for (let i = 0; i < 8; i++) { render(); await Promise.resolve(); }
    render();
  }
  const find = (predicate, root = tree) => {
    let found; walk(root, x => { if (!found && predicate(x)) found = x; }); return found;
  };
  const child = (root = tree) => find(x => x.type === Child, root)?.props;
  const retry = () => find(x => x.type === 'button' && text(x).includes('Réessayer'))?.props.onClick;
  const change = async patch => { props = { ...props, ...patch }; dirty = true; await flush(); };
  const start = () => flush();
  const settle = async (index, value, reject = false) => {
    reject ? requests[index].reject(value) : requests[index].resolve(value);
    await flush();
  };
  const unmount = () => {
    mounted = false; for (const slot of slots) slot?.cleanup?.();
  };
  return {
    actions, requests, start, change, settle, child, retry, flush, unmount,
    find, text: () => text(tree), preCommitChild: () => child(preCommit),
  };
}
async function ready() {
  const h = harness(); await h.start();
  await h.settle(0, [item(101, 1), item(102, 1)]);
  assert.equal(h.child()?.questId, 101);
  return h;
}

test('la catégorie courante seule peut afficher et actionner ses quêtes', async () => {
  const h = await ready();
  await h.change({ guideFocus: category(2) });
  assert.equal(h.preCommitChild(), undefined);
  assert.equal(h.child(), undefined);
  assert.match(h.text(), /Chargement/);
  await h.settle(1, [item(201, 2), item(202, 2)]);
  assert.equal(h.child()?.questId, 201);
  h.child().onNextQuestInSeries();
  assert.deepEqual(h.actions, [['focus', category(2, 202)]]);
});
test('les cinq rappels conservés de la quête précédente sont inertes au commit', async () => {
  const h = await ready(), old = h.child();
  await h.change({ guideFocus: category(2) });
  old.onNextQuestInSeries(); old.onToggleQuest(101); old.onToggleStep('fictif:101');
  old.onSetStepsCompleted(['fictif:101'], true); old.onTravel(1, 2, 'fictif');
  assert.deepEqual(h.actions, []);
  await h.settle(1, [item(201, 2)]);
  old.onToggleQuest(101); h.child().onToggleQuest(201);
  assert.deepEqual(h.actions, [['quest', 201]]);
});
test('une panne de B ne laisse jamais les quêtes de A et permet de relire', async () => {
  const h = await ready();
  await h.change({ guideFocus: category(2) });
  await h.settle(1, new Error('fictif'), true);
  assert.equal(h.child(), undefined);
  assert.match(h.text(), /Impossible de charger/);
  h.retry()(); await h.flush();
  assert.deepEqual(h.requests.map(r => r.id), [1, 2, 2]);
  assert.deepEqual(h.requests.map(r => r.options), [undefined, undefined, { refresh: true }]);
  assert.match(h.text(), /Chargement/);
  await h.settle(2, [item(201, 2)]);
  assert.equal(h.child()?.questId, 201);
});
test('une réponse vide n’est ni une ancienne liste ni une preuve de catégorie vide', async () => {
  const h = await ready();
  await h.change({ guideFocus: category(2) });
  await h.settle(1, []);
  assert.equal(h.child(), undefined);
  assert.match(h.text(), /Aucune quête reçue/);
  assert.ok(h.retry());
  h.retry()(); await h.flush();
  await h.settle(2, [item(201, 2)]);
  assert.equal(h.child()?.questId, 201);
});
test('une réponse de catégorie contradictoire ne rend aucune quête actionnable', async () => {
  const h = await ready(); await h.change({ guideFocus: category(2) });
  await h.settle(1, [item(201, 2), item(102, 1)]);
  assert.equal(h.child(), undefined);
  assert.match(h.text(), /Impossible de charger/);
  assert.ok(h.retry());
});
test('une réponse mal formée ou un identifiant non valide ne crée pas de quête', async () => {
  for (const value of [null, {}, [item(0, 2)], [item(NaN, 2)], [null]]) {
    const h = await ready(); await h.change({ guideFocus: category(2) });
    await h.settle(1, value);
    assert.equal(h.child(), undefined);
    assert.match(h.text(), /Impossible de charger/);
  }
});
test('A vers B vers A : seule la nouvelle tentative A peut publier', async () => {
  const h = harness(); await h.start();
  await h.change({ guideFocus: category(2) });
  await h.change({ guideFocus: category(1) });
  assert.deepEqual(h.requests.map(r => r.id), [1, 2, 1]);
  await h.settle(0, [item(101, 1)]); await h.settle(1, [item(201, 2)]);
  assert.equal(h.child(), undefined);
  await h.settle(2, [item(103, 1)]);
  assert.equal(h.child()?.questId, 103);
});
test('le bouton de relire d’une ancienne catégorie n’en relit pas une nouvelle', async () => {
  const h = await ready(); await h.change({ guideFocus: category(2) });
  await h.settle(1, new Error('fictif'), true);
  const old = h.retry();
  await h.change({ guideFocus: category(3) });
  old(); await h.flush();
  assert.deepEqual(h.requests.map(r => r.id), [1, 2, 3]);
});
test('la navigation dans la même catégorie ne relance pas la lecture et invalide l’ancien enfant', async () => {
  const h = await ready(), old = h.child();
  await h.change({ guideFocus: category(1, 102) });
  assert.equal(h.child()?.questId, 102);
  assert.equal(h.requests.length, 1);
  old.onToggleQuest(101); h.child().onToggleQuest(102);
  assert.deepEqual(h.actions, [['quest', 102]]);
});
test('un changement de personnage ou d’outil invalide les rappels, sans relire la catégorie', async () => {
  const h = await ready(), old = h.child();
  await h.change({ profile: { id: 'b', completedQuestIds: [] } });
  old.onToggleQuest(101);
  const current = h.child();
  await h.change({ activeTool: 'hunt' });
  assert.equal(h.child(), undefined);
  assert.ok(h.find(x => x.type === Hunt));
  current.onTravel(1, 2, 'fictif');
  assert.equal(h.requests.length, 1);
  assert.deepEqual(h.actions, []);
});
test('parcours local et autres outils gardent leurs actions, réponse de catégorie tardive ignorée', async () => {
  const h = harness(); await h.start();
  await h.change({ guideFocus: { kind: 'roadmap', roadmapId: 'roadmap' } });
  assert.equal(h.child()?.questId, 900);
  await h.settle(0, [item(101, 1)]);
  assert.equal(h.child()?.questId, 900);
  h.child().onToggleQuest(900);
  await h.change({ activeTool: 'cart' });
  assert.ok(h.find(x => x.type === Cart));
  await h.change({ activeTool: 'zaaps' });
  const button = h.find(x => x.type === 'button' && text(x).includes('Zaap fictif'));
  button.props.onClick();
  assert.deepEqual(h.actions, [['quest', 900], ['travel', 1, 2, 'Zaap Zaap fictif']]);
});
test('un panneau démonté ne transmet plus les rappels de quête', async () => {
  const h = await ready(), old = h.child();
  h.unmount();
  old.onToggleQuest(101); old.onNextQuestInSeries(); old.onTravel(1, 2, 'fictif');
  assert.deepEqual(h.actions, []);
});


// Exerce aussi le VRAI service, avec une couche de transport fictive.
// Le premier harnais remplaçait ce service et ne voyait pas son cache mémoire.
function categoryService(cachedJson) {
  const serviceSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'services', 'dofusdb.ts'), 'utf8');
  const js = ts.transpileModule(serviceSource, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText;
  const mod = { exports: {} };
  new Function('require', 'exports', 'module', js)(name => {
    assert.equal(name, './offlineCache'); return { cachedJson };
  }, mod.exports, mod);
  return mod.exports;
}
const rawQuest = (id, categoryId, name = 'Quête fiction ' + id) => ({ id, categoryId, name: { fr: name }, levelMin: 1, levelMax: 1 });

test('réessayer relit réellement une catégorie vide ou incohérente, sans polluer le cache des résumés', async () => {
  for (const first of [
    { total: 0, data: [] },
    { total: 1, data: [rawQuest(701, 9)] },
    { total: 1, data: [rawQuest(0, 1)] },
  ]) {
    let calls = 0;
    const service = categoryService(async () => ++calls === 1 ? first : { total: 1, data: [rawQuest(702, 1)] });
    const h = harness(service.fetchQuestsByCategory); await h.start();
    assert.equal(h.child(), undefined); assert.ok(h.retry()); assert.equal(calls, 1);
    h.retry()(); await h.flush();
    assert.equal(calls, 2); assert.equal(h.child()?.questId, 702);
    h.child().onToggleQuest(702); assert.deepEqual(h.actions, [['quest', 702]]);
    h.unmount();
  }
  const calls = [];
  const service = categoryService(async url => {
    const u = new URL(url); calls.push(u.search);
    return u.searchParams.has('categoryId') ? { total: 2, data: [rawQuest(701, 1), rawQuest(702, 9)] } : { data: [rawQuest(702, 1)] };
  });
  const invalid = await service.fetchQuestsByCategory(1);
  assert.equal(invalid[1].categoryId, 9); // Le caller garde son diagnostic explicite.
  assert.equal((await service.fetchQuestsByIds([702]))[0].categoryId, 1);
  assert.equal(calls.length, 2);
});

test('la navigation normale conserve le cache, le rafraîchissement refusé ne l’écrase pas', async () => {
  let calls = 0;
  const service = categoryService(async () => {
    ++calls;
    if (calls === 2) throw Error('fiction');
    return { total: 1, data: [rawQuest(701, 1, calls === 1 ? 'Dernier bon' : 'Rafraîchi')] };
  });
  assert.equal((await service.fetchQuestsByCategory(1))[0].name, 'Dernier bon');
  assert.equal((await service.fetchQuestsByCategory(1))[0].name, 'Dernier bon');
  assert.equal(calls, 1);
  assert.deepEqual(await service.fetchQuestsByCategory(1, { refresh: true }), []);
  assert.equal((await service.fetchQuestsByCategory(1))[0].name, 'Dernier bon');
  assert.equal((await service.fetchQuestsByCategory(1, { refresh: true }))[0].name, 'Rafraîchi');
  assert.equal((await service.fetchQuestsByCategory(1))[0].name, 'Rafraîchi');
  assert.equal(calls, 3);
});

test('une lecture en retard ne remplace pas les caches de la dernière lecture lancée', async () => {
  const pending = [];
  const service = categoryService(() => { const d = deferred(); pending.push(d); return d.promise; });
  const older = service.fetchQuestsByCategory(1), newer = service.fetchQuestsByCategory(1);
  pending[1].resolve({ total: 1, data: [rawQuest(701, 1, 'Nouvelle')] }); await newer;
  pending[0].resolve({ total: 1, data: [rawQuest(701, 1, 'Ancienne')] }); await older;
  assert.equal((await service.fetchQuestsByCategory(1))[0].name, 'Nouvelle');
  assert.equal((await service.fetchQuestsByIds([701]))[0].name, 'Nouvelle');
  assert.equal(pending.length, 2);
});
