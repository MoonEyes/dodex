// Rendu statique réel de Titlebar ; aucune API Electron ni interaction avec le jeu.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const ts = require('typescript');
const icons = require('lucide-react');
const runtime = require('react/jsx-runtime');
function load(relative, deps) {
  const filename = path.resolve(__dirname, '..', relative);
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    fileName: filename, reportDiagnostics: true,
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, esModuleInterop: true }
  });
  assert.equal(compiled.diagnostics.length, 0);
  const exports = {};
  vm.runInNewContext(compiled.outputText, { exports, require(id) {
    assert.ok(Object.hasOwn(deps, id), 'Unexpected import: ' + id); return deps[id];
  } }, { filename });
  return exports;
}
const common = { react: React, 'react/jsx-runtime': runtime };
const tooltip = load('src/components/DofusTooltip.tsx', {...common, 'react-dom': require('react-dom')});
const { Titlebar } = load('src/components/app/Titlebar.tsx', {
  ...common, 'lucide-react': icons, '../DofusGlyphs': icons,
  '../../data/uiIcons': { DOFUS_UI_ICONS: { hdvBourse: 'data:,icon' } },
  '../DodexEggLogo': { DodexEggLogo: () => null }, '../DofusTooltip': tooltip,
});
const noop = () => { throw new Error('No external callback may execute in this static test'); };
function render(focusMode, splitOpen, alwaysOnTop) {
  const props = {
    pageLink: () => ({}), onOpenSearch: noop, onToggleMaximize: noop, onModeChange: noop,
    updateInfo: null, updateProgress: {status:'idle'}, onShowUpdateModal: noop,
    dofusWindows: [], refreshDofusWindows: noop, showWindowsMenu: false, setShowWindowsMenu: noop,
    activeProfile: {}, updateProfile: noop, showToast: noop, lite:false, setLite: noop,
    focusMode, setFocusMode:noop, splitOpen, setSplitOpen:noop, splitTool:'guide', setSplitTool:noop,
    cartPendingCount:0, settings:{alwaysOnTop}, updateSettings:noop, isLocked:false, isMaximized:false
  };
  // React 18 emits its expected generic useLayoutEffect SSR warning from the real tooltip.
  const prev = console.error;
  console.error = (...args) => { if (!String(args[0]).includes('useLayoutEffect does nothing on the server')) prev(...args); };
  try {return renderToStaticMarkup(React.createElement(Titlebar, props)); } finally {console.error = prev;}
}
const checks = [['Mode Focus',0,'expand'], ['Panneau latéral',1,'columns2'], ['Épingler au premier plan',2,'pin']];
for (let mask=0;mask<8;mask++) {
  const state=[0,1,2].map(n=>!!(mask & (1<<n)));
  const html=render(...state);
  const buttons=[...html.matchAll(/<button\b[^>]*>[\s\S]*?<\/button>/g)].map(m=>m[0]);
  for(const [label,index,icon] of checks) test(mask+' '+label,()=>{
    const matching=buttons.filter(b=>b.includes('aria-label="'+label+'"'));
    assert.equal(matching.length,1, 'Expected exactly one accessible button');
    assert.ok(matching[0].includes('aria-pressed="'+state[index]+'"'));
    assert.ok(matching[0].includes('lucide-'+icon));
  });
  test(mask+' other labels and no tooltip shown initially',()=> {
    assert.ok(buttons.some(b=>b.includes('title="Réduire"')));
    assert.ok(buttons.some(b=>b.includes('title="Agrandir en plein écran"')));
    assert.ok(buttons.some(b=>b.includes('title="Fermer"')));
    assert.ok(!html.includes('role="tooltip"'));
  });
}
