const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const src = path.resolve(__dirname, '../src');
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  if (file.endsWith('.json')) return { default: JSON.parse(fs.readFileSync(file, 'utf8')) };
  const mod = { exports: {} };
  cache.set(file, mod);
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  new Function('require', 'module', 'exports', js)(
    (name) => (name === 'react' ? {} : load(path.resolve(path.dirname(file), name.endsWith('.json') ? name : name + '.ts'))), mod, mod.exports);
  return mod.exports;
}
const { parseSmartClipboard } = load(path.join(src, 'hooks/useSmartClipboard.ts'));

test('coordonnées, boss et code de stuff copiés sont reconnus', () => {
  assert.deepEqual([parseSmartClipboard('/travel 5 -18').x, parseSmartClipboard('[-25,-36]').y], [5, -36]);
  assert.equal(parseSmartClipboard('Moon').name, 'Moon');
  assert.equal(parseSmartClipboard('Comte Harebourg').kind, 'boss');
  assert.equal(parseSmartClipboard('DODEX2:abc').kind, 'build');
});
test('un texte ordinaire ne déclenche rien', () => {
  for (const text of ['moonlight sonata', 'Rendez-vous demain à midi', 'https://example.com/page', 'motdepasse123']) {
    assert.equal(parseSmartClipboard(text), null, text);
  }
});
