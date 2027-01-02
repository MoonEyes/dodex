// Native node:test regression for the error view. We drive React's class-boundary
// state transition, then render the real returned JSX; this is not a browser test.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const filepath = path.resolve(__dirname, '../src/components/ErrorBoundary.tsx');
const source = fs.readFileSync(filepath, 'utf8');
const { outputText } = ts.transpileModule(source, {
  fileName: filepath,
  compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React,
    module: ts.ModuleKind.CommonJS, esModuleInterop: true },
});

function mount(props = {}) {
  const effects = { backups: 0, reloads: 0 };
  const exports = {};
  vm.runInNewContext(outputText, { exports,
    require(id) {
      if (id === 'react') return React;
      if (id === '../services/backup') return { downloadBackup() { effects.backups++; } };
      throw new Error('Unexpected import: ' + id);
    },
    window: { location: { reload() { effects.reloads++; } } },
  }, { filename: filepath });
  const children = React.createElement('span', null, 'page initiale');
  const boundary = new exports.ErrorBoundary({ children, ...props });
  function fallback(thrown) {
    // React merges the derived fragment with the previous state.
    boundary.state = { ...boundary.state, ...exports.ErrorBoundary.getDerivedStateFromError(thrown) };
    return boundary.render();
  }
  return { children, boundary, fallback, effects };
}

function elements(root, predicate) {
  if (!React.isValidElement(root)) return [];
  const matches = predicate(root) ? [root] : [];
  React.Children.forEach(root.props.children, child => matches.push(...elements(child, predicate)));
  return matches;
}

const unknown = 'Erreur inconnue';
const bad = [
  ['null', null], ['indéfini', undefined], ['faux', false], ['zéro', 0],
  ['texte vide', ''], ['texte brut', 'panne'], ['nombre', 42], ['bigint', 2n],
  ['symbole', Symbol('panne')], ['sans prototype', Object.create(null)],
  ['message absent', {}], ['message nul', { message: null }],
  ['message numérique', { message: 0 }], ['message tableau', { message: ['erreur'] }],
  ['message avec fausse méthode slice', { message: { slice() { return 'mensonge'; } } }],
  ['getter qui lève', { get message() { throw new Error('lecture impossible'); } }],
  ['conversion interdite', { toString() { throw new Error('conversion interdite'); } }],
  ['fonction sans message', function panne() {}],
];
const long = 'a'.repeat(301);
const good = [
  ['Error', new Error('panne du rendu'), 'panne du rendu'],
  ['champs indépendants du type Error', { message: 'panne' }, 'panne'],
  ['message hérité', Object.create({ message: 'hérité' }), 'hérité'],
  ['fonction porteuse de message', Object.assign(() => {}, { message: 'appel' }), 'appel'],
  ['message vide conservé', { message: '' }, ''],
  ['espaces conservés', { message: '  ' }, '  '],
  ['limite de 300', new Error(long.slice(0, 300)), long.slice(0, 300)],
  ['message tronqué', { message: long }, long.slice(0, 300)],
];
for (const [label, value, expected] of [...bad.map(([s, v]) => [s, v, unknown]), ...good]) {
  test('après erreur : ' + label, () => {
    const { fallback, effects } = mount();
    const view = fallback(value);
    assert.equal(view.props.role, 'alert');
    const codes = elements(view, e => e.type === 'code');
    assert.equal(codes.length, 1);
    assert.equal(codes[0].props.children, expected);
    assert.match(renderToStaticMarkup(view), /role="alert"/);
    assert.deepEqual(effects, { backups: 0, reloads: 0 });
  });
}
test('sans erreur les enfants sont conservés sans effet de bord', () => {
  const h = mount();
  assert.equal(h.boundary.render(), h.children);
  assert.deepEqual(h.effects, { backups: 0, reloads: 0 });
});
test('le message est du texte et non du balisage actif', () => {
  const h = mount();
  const html = renderToStaticMarkup(h.fallback(new Error('<b>alerte</b>')));
  assert.ok(html.includes('&lt;b&gt;alerte&lt;/b&gt;'));
  assert.ok(!html.includes('<b>alerte</b>'));
});
test('en plein écran sans pont natif, le secours propose la sortie fournie', () => {
  let exits = 0;
  const h = mount({ fullScreen: true, onLeave: () => { exits++; }, leaveLabel: 'Retour' });
  const view = h.fallback(new Error('x'));
  const buttons = elements(view, e => e.type === 'button');
  assert.match(renderToStaticMarkup(view), /DODEX a rencontré une erreur/);
  const leave = buttons.find(e => e.props.children === 'Retour');
  assert.ok(leave);
  assert.equal(buttons.some(e => e.props.children === 'Fermer DODEX'), false);
  assert.equal(exits, 0); leave.props.onClick(); assert.equal(exits, 1);
});
