// Isolated React 18 entry point; no Electron, remote service, game or network.
// Optional test dependencies: happy-dom and dom-accessibility-api.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

async function main() {
  const { Window } = require('happy-dom');
  const w = new Window({ settings: { disableCSSFileLoading: true, disableJavaScriptFileLoading: true } });
  global.window = w;
  global.document = w.document;
  global.HTMLElement = w.HTMLElement;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const React = require('react');
  const { createRoot } = require('react-dom/client');
  const { computeAccessibleName: name } = require('dom-accessibility-api');
  const ts = require('typescript');
  const host = document.createElement('div');
  document.body.appendChild(host);
  const el = React.createElement;
  const Icon = (props) => el('svg', { 'aria-hidden': 'true', ...props });
  const icons = new Proxy({}, { get: () => Icon });
  const label = 'Orbe « Écho » & Lune';
  const lines = [{ element: 'Feu', min: 2, max: 5 }];
  const spells = [1, 2].map(id => ({
    id, name: label, apCost: 2, critProb: 0, normalLines: lines, critLines: lines,
    minRange: 1, range: 2, iconUrl: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='
  }));
  let reads = 0;
  const dependencies = {
    react: React,
    'lucide-react': icons,
    './DofusGlyphs': icons,
    './DofusPicker': { DofusPicker: () => null },
    './EclipseNav': {
      FilterGroup: ({ children }) => el('div', null, children),
      SectionNav: () => null, ChoicePanel: () => null
    },
    '../data/classes': { DOFUS_CLASSES: [], getClassById: () => ({ name: 'Fictive' }) },
    '../data/uiIcons': { DOFUS_STAT_ICONS: {}, DOFUS_UI_ICONS: {} },
    '../services/dofusdb': { fetchClassSpells: async () => { reads++; return spells; } }
  };
  const loader = key => {
    if (!Object.hasOwn(dependencies, key)) throw new Error('Dépendance non isolée : ' + key);
    return dependencies[key];
  };
  const file = process.argv[2] || path.join(__dirname, '../src/components/DamageSimulator.tsx');
  const src = fs.readFileSync(file, 'utf8');
  const output = ts.transpileModule(src, {
    fileName: 'DamageSimulator.tsx', reportDiagnostics: true,
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS, esModuleInterop: true }
  });
  assert.equal((output.diagnostics || []).length, 0, 'transpilation');
  const mod = { exports: {} };
  vm.compileFunction(output.outputText, ['require', 'module', 'exports'])(loader, mod, mod.exports);
  const Sim = mod.exports.DamageSimulator;
  const stats = Object.fromEntries('pa crit puiss str int cha agi doCrit doSort doDist doMelee'.split(' ').map(k => [k, k === 'pa' ? 8 : 0]));
  const props = { classId: 1, onChangeClass: () => {}, buildName: 'Test local', stats };
  const root = createRoot(host);
  const results = [];
  const eq = (key, got, want) => results.push({ key, pass: got === want, got, want });
  try {
    await React.act(async () => root.render(el(React.Fragment, null,
      el('section', { id: 'one' }, el(Sim, props)), el('section', { id: 'two' }, el(Sim, props)))));
    const screen = x => host.querySelector('#' + x);
    const range = p => p.querySelector('input[type="range"]');
    const casts = p => [...p.querySelectorAll('input[title="Nombre de lancers"]')];
    const remove = p => [...p.querySelectorAll('button.dofus-btn-icon')].filter(e => e.parentElement.querySelector('input[title="Nombre de lancers"]'));
    const a = screen('one'), b = screen('two');
    const rangeLabel = p => [...p.querySelectorAll('label')].find(l => l.textContent.includes('Résistances Poutch'));
    eq('two separate profiles', reads, 2);
    for (const [prefix, p] of [['one', a], ['two', b]]) {
      eq(prefix + ' range name', name(range(p)), 'Résistances Poutch');
      eq(prefix + ' local label', !!rangeLabel(p) && rangeLabel(p).htmlFor === range(p).id && !!range(p).id, true);
      eq(prefix + ' percent', range(p).getAttribute('aria-valuetext'), '20 %');
      eq(prefix + ' default resistance', range(p).value, '20');
      eq(prefix + ' bounds', [range(p).min, range(p).max, range(p).step].join(':'), '0:50:5');
      eq(prefix + ' two amounts', casts(p).length, 2);
      eq(prefix + ' two actions', remove(p).length, 2);
      for (const [idx, input] of casts(p).entries()) eq(prefix + ' amount ' + idx, name(input), 'Nombre de lancers : ' + label + ' (ligne ' + (idx+1) + ')');
      for (const [idx, button] of remove(p).entries()) eq(prefix + ' remove ' + idx, name(button), 'Retirer ' + label + ' du combo (ligne ' + (idx+1) + ')');
    }
    eq('ids unique', range(a).id !== range(b).id, true);
    for (const [preset, value] of [['Poutch 0%', '0'], ['Boss 35%', '35'], ['PvP 45%', '45']]) {
      const button = [...a.querySelectorAll('button')].find(e => e.textContent.trim() === preset);
      await React.act(async () => button.click());
      eq(preset + ' native number', range(a).value, value);
      eq(preset + ' announced percent', range(a).getAttribute('aria-valuetext'), value + ' %');
      eq(preset + ' second instance', range(b).value, '20');
    }
    await React.act(async () => remove(a)[0].click());
    eq('independent amount retained', casts(a)[0].value, '1');
    eq('one row remains', remove(a).length, 1);
    eq('renumber after removal', name(remove(a)[0]), 'Retirer ' + label + ' du combo (ligne 1)');
    eq('second instance retains two', remove(b).length, 2);
    await React.act(async () => remove(a)[0].click());
    eq('empty combo', remove(a).length, 0);
  } finally { await React.act(async () => root.unmount()); await w.happyDOM.abort(); }
  for (const r of results) if (!r.pass) console.error(r.key + ': ' + JSON.stringify(r.got) + ' ≠ ' + JSON.stringify(r.want));
  console.log(results.filter(x => x.pass).length + '/' + results.length);
  process.exitCode = results.some(x => !x.pass) ? 1 : 0;
}
main().catch(e => { console.error(e); process.exitCode = 1; });
