const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

// Données fictives uniquement, sans réseau ni DofusDB. Comme pour les autres
// essais de composants du dépôt, on pilote les hooks useState sans DOM.
const file = path.join(__dirname, '..', 'src', 'components', 'ProgressView.tsx');
const compiled = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  jsx: ts.JsxEmit.React, esModuleInterop: true,
} }).outputText;

const Icon = () => null;
const Child = () => null;
const noop = () => {};

function walk(node, fn) {
  if (Array.isArray(node)) { for (const child of node) walk(child, fn); return; }
  if (!node || typeof node !== 'object' || !('type' in node)) return;
  fn(node);
  walk(node.props?.children, fn);
}
function findIn(root, predicate) {
  let found;
  walk(root, x => { if (!found && predicate(x)) found = x; });
  return found;
}
function text(node) {
  if (node == null || typeof node === 'boolean') return '';
  if (Array.isArray(node)) return node.map(text).join('');
  if (typeof node === 'object' && 'props' in node) return text(node.props?.children);
  return String(node);
}

const quest = (id) => ({ dofusdbId: id, name: 'Quête fictive ' + id });
const baseEggs = () => [
  { id: 'egg-manual', name: 'Dofus Manuel Fictif', category: 'Série fictive', level: 10, iconUrl: '', bonusText: 'Bonus fictif A', list: [quest(101), quest(102)], done: 0, complete: false, manual: true, owned: true, next: quest(101) },
  { id: 'egg-open', name: 'Dofus Ouvert Fictif', category: 'Série fictive', level: 20, iconUrl: '', bonusText: 'Bonus fictif B', list: [quest(201), quest(202)], done: 1, complete: false, manual: false, owned: false, next: quest(202) },
  { id: 'egg-done', name: 'Dofus Terminé Fictif', category: 'Série fictive', level: 30, iconUrl: '', bonusText: 'Bonus fictif C', list: [quest(301)], done: 1, complete: true, manual: false, owned: true, next: undefined },
];

function harness({ eggs = baseEggs(), activeRoadmapId = 'egg-open' } = {}) {
  const slots = [];
  let cursor = 0, dirty = true, tree;
  const createElement = (type, props, ...children) => ({
    type,
    props: { ...props, children: children.length === 1 ? children[0] : children },
  });
  const react = {
    useState(initial) {
      const i = cursor++;
      if (!slots[i]) slots[i] = { value: typeof initial === 'function' ? initial() : initial };
      return [slots[i].value, value => {
        const next = typeof value === 'function' ? value(slots[i].value) : value;
        if (!Object.is(slots[i].value, next)) { slots[i].value = next; dirty = true; }
      }];
    },
  };
  const reactModule = { __esModule: true, default: { createElement }, createElement, ...react };
  const icons = { Award: Icon, BookOpen: Icon, Crown: Icon, Egg: Icon, Lock: Icon, Medal: Icon, Shield: Icon, Star: Icon, Trophy: Icon };
  const glyphs = { Check: Icon, ChevronRight: Icon, Swords: Icon };
  const calls = { guide: [], update: [] };
  const modules = {
    react: reactModule,
    'lucide-react': icons,
    './DofusGlyphs': glyphs,
    './EclipseNav': { FilterGroup: Child, SectionNav: Child },
    './StockPanel': { StockPanel: Child },
    './GoalsPanel': { GoalsPanel: Child },
    './progress': {
      challenges: [],
      progress: () => ({
        xp: 120, rank: 1, title: 'Titre fictif', wins: new Set(), earned: [], badges: [],
        eggs, owned: eggs.filter(e => e.owned).length,
      }),
    },
    './ProgressView.css': {},
  };
  const module = { exports: {} };
  new Function('require', 'exports', 'module', compiled)(name => {
    assert.ok(name in modules, 'Unexpected import: ' + name);
    return modules[name];
  }, module.exports, module);
  const ProgressView = module.exports.default;
  const props = {
    profile: {
      id: 'perso-fictif', name: 'Perso Fictif', classId: 1, gender: 'male', server: 'Fictif',
      level: 50, dofusWindowTitle: '', completedQuestIds: [], completedStepIds: [], pinnedQuestIds: [],
      activeRoadmapId, ownedEggs: eggs.filter(e => e.manual).map(e => e.id), notes: '', createdAt: 0,
    },
    update: patch => { calls.update.push(patch); return true; },
    guide: id => calls.guide.push(id),
    boss: noop,
    toggle: noop,
  };
  function render() {
    for (let n = 0; dirty && n < 20; n++) {
      dirty = false; cursor = 0;
      tree = ProgressView(props);
    }
    assert.equal(dirty, false, 'rendu convergent');
  }
  const cards = () => {
    const out = [];
    walk(tree, x => {
      if (x.type === 'button' && String(x.props.className).startsWith('pg-egg')) {
        out.push({ name: text(findIn(x, c => c.type === 'strong')), onClick: x.props.onClick, selected: x.props['aria-pressed'] === true });
      }
    });
    return out;
  };
  render();
  return {
    calls,
    clickFilter(label) {
      const btn = findIn(tree, x => x.type === 'button' && text(x) === label);
      assert.ok(btn, 'bouton filtre ' + label);
      btn.props.onClick();
      render();
    },
    clickCard(name) {
      const card = cards().find(c => c.name === name);
      assert.ok(card, 'carte ' + name);
      card.onClick();
      render();
    },
    cardNames() { return cards().map(c => c.name); },
    selectedCardNames() { return cards().filter(c => c.selected).map(c => c.name); },
    aside() { return findIn(tree, x => x.type === 'aside'); },
    asideTitle() { const h2 = this.aside() && findIn(this.aside(), x => x.type === 'h2'); return h2 ? text(h2) : undefined; },
    asideButtons() {
      const a = this.aside(), out = [];
      if (a) walk(a, x => { if (x.type === 'button') out.push(x.props); });
      return out;
    },
    emptyText() { const p = findIn(tree, x => String(x.props?.className).includes('pg-empty')); return p ? text(p) : ''; },
  };
}

test('ProgressView : filtrer « Obtenus » replace le détail et ses actions hors du Dofus masqué', () => {
  const h = harness({ activeRoadmapId: 'egg-open' });
  assert.match(h.asideTitle(), /Dofus Ouvert Fictif/);
  h.clickFilter('Obtenus');
  assert.deepEqual(h.cardNames(), ['Dofus Manuel Fictif', 'Dofus Terminé Fictif'], 'la grille est filtrée');
  assert.equal(h.asideTitle(), 'Dofus Manuel Fictif', 'repli sur le premier Dofus du filtre');
  assert.deepEqual(h.selectedCardNames(), [h.asideTitle()], 'la carte cochée correspond au détail');
  const buttons = h.asideButtons();
  assert.ok(buttons.length >= 1, 'actions du détail affichées');
  buttons[0].onClick();
  assert.deepEqual(h.calls.guide, ['egg-manual'], 'le guide ouvert est celui de la carte visible');
  buttons[1].onClick();
  assert.deepEqual(h.calls.update, [{ ownedEggs: [] }], 'l’action sur le Dofus vise la carte visible');
});

test('ProgressView : un choix encore dans le filtre est conservé, et un clic choisit la carte', () => {
  const h = harness({ activeRoadmapId: 'egg-done' });
  h.clickFilter('Obtenus');
  assert.equal(h.asideTitle(), 'Dofus Terminé Fictif');
  h.clickCard('Dofus Manuel Fictif');
  assert.equal(h.asideTitle(), 'Dofus Manuel Fictif');
  h.clickFilter('À obtenir');
  assert.equal(h.asideTitle(), 'Dofus Ouvert Fictif');
});

test('ProgressView : filtre « Obtenus » vide sans Dofus obtenu : pas de détail ni d’action hors filtre', () => {
  const eggs = baseEggs().map(e => ({ ...e, owned: false, manual: false, complete: false }));
  const h = harness({ eggs, activeRoadmapId: 'egg-open' });
  h.clickFilter('Obtenus');
  assert.deepEqual(h.cardNames(), []);
  assert.equal(h.aside(), undefined, 'aucun détail hors filtre');
  assert.deepEqual(h.asideButtons(), []);
  assert.equal(h.emptyText(), 'Aucun résultat pour ce filtre. Tu peux consulter les filtres « Tout » ou « À obtenir ».');
});
