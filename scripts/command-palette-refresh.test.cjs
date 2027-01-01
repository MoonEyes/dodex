// Teste le composant de la palette et la mémoïsation de React, sans DOM ni service externe.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const file = path.join(__dirname, '..', 'src', 'components', 'CommandPalette.tsx');
const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.React, esModuleInterop: true },
}).outputText;
const noop = () => {};
const deny = () => assert.fail('Le test ne doit pas interroger de service');
const modules = {
  react: React, 'react-dom': { createPortal: child => child },
  'lucide-react': { Star: noop, PanelsTopLeft: noop, ArrowRight: noop, Loader2: noop, Search: noop, X: noop },
  './EclipseNav': { SectionNav: noop }, './Desk': { pages: [], Details: noop },
  '../services/dofusdb': { searchEquipmentItems: deny, searchQuests: deny },
  '../data/roadmaps': { DOFUS_ROADMAPS: [] }, '../data/progressionGuides': { PROGRESSION_GUIDES: [] },
  '../data/dungeons': { DUNGEON_BOSSES: [] }, '../data/metaStuffs': { META_STUFFS: [], requiredLevel: noop },
  '../data/zaaps': { DOFUS_ZAAPS: [] }, '../data/uiIcons': { DOFUS_UI_ICONS: {} },
  '../data/wantedAndJobs': { WANTED_MONSTERS: [] }, '../data/dreamsData': { DREAM_MODIFIERS: [] },
};
const componentModule = { exports: {} };
new Function('require', 'module', 'exports', 'document', code)(name => {
  assert.ok(Object.hasOwn(modules, name), 'Import inattendu : ' + name);
  return modules[name];
}, componentModule, componentModule.exports, { body: {} });
const { CommandPalette } = componentModule.exports;

// Deux rendus de la même fibre, mêmes objets et mêmes actions à l'exception de la prop testée.
// Le rendu serveur nous donne les vrais hooks React sans monter les effets du navigateur.
function renderPair(first, second) {
  const renders = [];
  function Probe() {
    const [pass, next] = React.useState(0);
    renders.push(CommandPalette(pass === 0 ? first : second));
    if (pass === 0) next(1);
    return null;
  }
  renderToStaticMarkup(React.createElement(Probe));
  assert.equal(renders.length, 2);
  return renders;
}
function find(tree, pred) {
  if (Array.isArray(tree)) {
    for (const child of tree) { const result = find(child, pred); if (result) return result; }
  } else if (React.isValidElement(tree)) {
    if (pred(tree)) return tree;
    return find(tree.props.children, pred);
  }
}
function row(tree, id) { return find(tree, e => e.props.className === 'ds-row' && e.key === id); }
function open(tree, id) {
  const entry = row(tree, id);
  assert.ok(entry, 'Ligne non trouvée : ' + id);
  const primary = find(entry, e => e.type === 'button');
  assert.equal(typeof primary?.props.onClick, 'function');
  primary.props.onClick();
}

const tools = [
  ['tool-treasure-hunt', 'onOpenHunt'], ['tool-ocre-tracker', 'onOpenOcre'],
  ['tool-wanted-jobs', 'onOpenWanted'], ['tool-dreams', 'onOpenDreams'],
  ['tool-beginner', 'onOpenBeginner'], ['tool-shopping-cart', 'onOpenCart'],
];
const cases = [
  ['boss-first', 'onSelectBoss', ['first']], ['stuff-kit', 'onSelectStuff', ['kit']],
  ['guide-story', 'onSelectGuide', ['story']], ['liveq-73', 'onOpenLiveQuest', [73]],
  ['coord--3-7', 'onTravel', [-3, 7, 'Exemple']], ...tools.map(([id, name]) => [id, name, []]),
];
function scene(mode, id) {
  const actions = [], calls = [];
  const entry = { id, title: 'Exemple', subtitle: 'Exemple local', group: 'Test' };
  const desk = { mode, favorites: [entry], history: [entry], marked: () => false,
    visit: e => actions.push(['visit', e.id]), floating: deny };
  const props = { desk, open: true, onPage: deny, onClose: () => actions.push(['close']) };
  const callback = version => (...args) => calls.push([version, ...args]);
  return { props, callback, calls, actions };
}
for (const mode of ['Favoris', 'Historique']) {
  for (const [id, name, args] of cases) {
    test(mode + ' : ' + name + ' utilise uniquement le nouveau rappel', () => {
      const { props, callback, calls, actions } = scene(mode, id);
      const oldProps = { ...props, [name]: callback('ancien') };
      const [oldTree, newTree] = renderPair(oldProps, { ...oldProps, [name]: callback('nouveau') });
      open(oldTree, id); open(newTree, id);
      assert.deepEqual(calls, [['ancien', ...args], ['nouveau', ...args]]);
      assert.deepEqual(actions, [['visit', id], ['close'], ['visit', id], ['close']]);
    });
  }
}
for (const [id, name] of tools) {
  test('Recherche : proposer puis retirer le raccourci facultatif ' + id, () => {
    const { props, callback, calls } = scene('Recherche', id);
    // Aucun favori/historique : le raccourci ne peut venir que du rappel disponible.
    props.desk.favorites = []; props.desk.history = [];
    const enabled = { ...props, [name]: callback('actif') };
    const [absent, added] = renderPair(props, enabled);
    assert.ok(!row(absent, id));
    open(added, id);
    assert.deepEqual(calls, [['actif']]);
    const [present, removed] = renderPair(enabled, props);
    assert.ok(row(present, id));
    assert.ok(!row(removed, id));
  });
}

test('un rappel inchangé fonctionne sur les deux rendus', () => {
  const id = 'guide-story', { props, callback, calls } = scene('Favoris', id);
  props.onSelectGuide = callback('stable');
  for (const tree of renderPair(props, { ...props })) open(tree, id);
  assert.deepEqual(calls, [['stable', 'story'], ['stable', 'story']]);
});
test('les pages déjà couvertes emploient la dernière navigation', () => {
  const id = 'page-index', { props, callback, calls } = scene('Historique', id);
  const [a, b] = renderPair({ ...props, onPage: callback('a') }, { ...props, onPage: callback('b') });
  open(a, id); open(b, id);
  assert.deepEqual(calls, [['a', 'index'], ['b', 'index']]);
});
test('une palette fermée ne conserve pas de ligne cliquable', () => {
  const id = 'guide-story', { props, callback } = scene('Favoris', id);
  props.onSelectGuide = callback('guide');
  const [a, b] = renderPair(props, { ...props, open: false });
  assert.ok(row(a, id)); assert.equal(b, null);
});
