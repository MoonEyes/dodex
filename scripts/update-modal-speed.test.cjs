// Run from the repository root: node --test scripts/update-modal-speed.test.cjs
// No updater, network, Electron or image fetching: render the real component statically.
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const icons = require('lucide-react');
const ts = require('typescript');

const path = resolve(__dirname, '../src/components/UpdateModal.tsx');
const { outputText, diagnostics } = ts.transpileModule(readFileSync(path, 'utf8'), {
  fileName: path, reportDiagnostics: true,
  compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
});
assert.equal(diagnostics.length, 0);
const exportsObject = {};
const modules = { react: React, 'lucide-react': icons, './DofusGlyphs': icons };
vm.runInNewContext(outputText, { exports: exportsObject, require(id) {
  assert.ok(Object.hasOwn(modules, id), 'Unexpected dependency: ' + id);
  return modules[id];
} }, { filename: path });
const { UpdateModal } = exportsObject;
function render(speedBps, status = 'downloading') {
  return renderToStaticMarkup(React.createElement(UpdateModal, {
    updateInfo: { currentVersion: '1', latestVersion: '2', assetSize: 10485760, releaseNotes: '' },
    progress: { status, percent: 25, transferredBytes: 2621440, totalBytes: 10485760, speedBps },
  }));
}
const cases = [
  [1, '1 o/s'], [32, '32 o/s'], [1023, '1023 o/s'], [1024, '1 Ko/s'],
  [16384, '16 Ko/s'], [24576, '24 Ko/s'], [51200, '50 Ko/s'], [524288, '512 Ko/s'],
  [1048576, '1.0 Mo/s'], [1572864, '1.5 Mo/s'], [104857600, '100.0 Mo/s'],
  [0, 'Connexion…'], [-1, 'Connexion…'], [NaN, 'Connexion…'], [Infinity, 'Connexion…'],
  [0.25, '&lt; 1 o/s'],
];
for (const [speed, label] of cases) test('Downloading: ' + speed + ' -> ' + label, () => {
  const html = render(speed);
  assert.ok(html.includes('>' + label + '</span>'), 'Missing rate: ' + label);
  assert.ok(html.includes('25%'));
});
for (const status of ['ready', 'installing', 'error', 'idle']) test('No speed during ' + status, () => {
  const html = render(24576, status);
  assert.ok(!html.includes('/s</span>') && !html.includes('Connexion…'));
});
