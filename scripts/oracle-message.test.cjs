const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

const load = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    fileName: filename,
  });
  module._compile(outputText, filename);
};
require.extensions['.ts'] = load;
require.extensions['.tsx'] = load;

const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { OracleMessage } = require('../src/components/OracleMessage.tsx');
const { CoordChip } = require('../src/components/CoordChip.tsx');

const h = React.createElement;
const onTravel = () => {};
const render = text => renderToStaticMarkup(h(OracleMessage, { text, onTravel }));

// Ancien algorithme (innerHTML), conservé ici comme référence de rendu.
const oldHtml = s => ({
  __html: s
    .replace(/\*\*([^*]+)\*\*/g, '<strong style="color:#fff">$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em style="color:var(--kg-accent)">$1</em>'),
});
function oldRender(text) {
  const regex = /\[(-?\d+)\s*,\s*(-?\d+)\]/g;
  return renderToStaticMarkup(h(React.Fragment, null, text.split('\n').map((line, lIdx) => {
    const parts = [];
    let lastIndex = 0;
    let match;
    const push = (key, s) => parts.push(h('span', { key, dangerouslySetInnerHTML: oldHtml(s) }));
    while ((match = regex.exec(line)) !== null) {
      if (match.index > lastIndex) push(`t${lastIndex}`, line.slice(lastIndex, match.index));
      parts.push(h('span', { key: `c${match.index}`, style: { display: 'inline-block', margin: '0 3px', verticalAlign: 'middle' } },
        h(CoordChip, { x: Number(match[1]), y: Number(match[2]), onTravel, compact: true })));
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < line.length) push(`e${lastIndex}`, line.slice(lastIndex));
    return h('div', { key: lIdx, style: { minHeight: line.trim() ? undefined : 6, lineHeight: 1.55 } }, parts);
  })));
}
// React échappe les guillemets, l'ancienne chaîne HTML les laissait bruts.
const same = text => assert.equal(
  render(text).replace(/&#x27;/g, "'").replace(/&quot;/g, '"'),
  oldRender(text).replace(/&#x27;/g, "'").replace(/&quot;/g, '"'),
  JSON.stringify(text)
);

test('benign text renders exactly like before', () => {
  for (const text of [
    '',
    'Texte simple',
    "L'étape \"clé\"\n\n• puce\n  - sous-puce\r\n1. liste",
    '**gras** et *italique*',
    '**un** et **deux**',
    '*autour **gras** autour*',
    '**avant *dedans* après**',
    '***les deux***',
    '* puce étoile\n2 * 3 = 6',
    'Va en [-83,-15] puis [ 1,2] et [5 , -18].',
    '[1,2][3,4]',
    '**gras [1,2] coupé** et *ital [3,4] coupé*',
    '• **Départ** : *Quête* en [-6,-3]',
  ]) same(text);
});
test('every short mix of asterisks, letters, spaces and newlines renders like before', () => {
  let level = [''];
  for (let length = 1; length <= 8; length++) {
    level = level.flatMap(s => ['*', 'a', ' ', '\n'].map(c => s + c));
    for (const text of level) same(text);
  }
});
test('HTML from a provider is displayed literally', () => {
  for (const [text, literal] of [
    ['<img src=x onerror=alert(1)>', '&lt;img src=x onerror=alert(1)&gt;'],
    ['<script>alert(1)</script>', '&lt;script&gt;alert(1)&lt;/script&gt;'],
    ['**<img src=x onerror=alert(1)>**', '<strong style="color:#fff">&lt;img src=x onerror=alert(1)&gt;</strong>'],
    ['*<script>x</script>*', '<em style="color:var(--kg-accent)">&lt;script&gt;x&lt;/script&gt;</em>'],
    ['" onmouseover="alert(1)', '&quot; onmouseover=&quot;alert(1)'],
    ['&lt;b&gt;', '&amp;lt;b&amp;gt;'],
  ]) {
    const html = render(text);
    assert.ok(html.includes(literal), html);
    assert.equal(/<(img|script)/.test(html), false, html);
  }
});
test('a tag split by a coordinate stays text and keeps the chip', () => {
  const html = render('<img src=x [1,2] onerror=alert(1)>');
  assert.ok(html.includes('&lt;img src=x '));
  assert.ok(html.includes(' onerror=alert(1)&gt;'));
  assert.ok(html.includes('coord-chip'));
  assert.equal(html.includes('<img'), false);
});
test('the assistant view no longer injects HTML', () => {
  for (const file of ['AiAssistantView', 'OracleMessage']) {
    const source = fs.readFileSync(`src/components/${file}.tsx`, 'utf8');
    assert.equal(source.includes('dangerouslySetInnerHTML'), false);
  }
});
