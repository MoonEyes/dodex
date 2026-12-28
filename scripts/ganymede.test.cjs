const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// Étapes fictives, avec la forme des réponses de Ganymède.
const file = path.resolve(__dirname, '../src/utils/ganymedeGuide.ts');
const mod = { exports: {} };
new Function('module', 'exports', ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText)(mod, mod.exports);
const { ganymedePosition, ganymedeQuestIds, questsEndedBy } = mod.exports;

const at = (map, pos_x, pos_y) => ganymedePosition({ map, pos_x, pos_y });
const tag = (type, id, dofusdb) => ({ web_text: `<p><span data-type="custom-tag" class="tag-${type}" id="${id}" type="${type}" name="Nom &amp; suite" dofusdbid="${dofusdb}"></span></p>` });
const block = (id, status) => `<div data-type="quest-block" class="quest-block" title="Fictive" questid="${id}" questname="Fictive" status="${status}"><p>texte</p></div>`;

test('seule l’absence de carte veut dire « pas de position »', () => {
  assert.equal(at(null, 0, 0), null);
  assert.equal(at('nomap', 4, 5), null);
  assert.deepEqual(at('Douze', 0, 0), { x: 0, y: 0, world: 'Monde des Douze', mainWorld: true });
});

test('les autres mondes gardent leur position mais pas nos Zaaps', () => {
  assert.deepEqual(at('Srambad', 5, -1), { x: 5, y: -1, world: 'Srambad', mainWorld: false });
  assert.equal(at('Egouts Brakmar', 1, 2).mainWorld, false);
  assert.equal(at('Incarnam', 1, 2).mainWorld, false);
});

test('un bloc de quête retrouve son numéro DofusDB par les étiquettes du guide', () => {
  const ids = ganymedeQuestIds([tag('quest', 12, 900), tag('item', 13, 901), tag('quest', 14, 0), { web_text: '' }]);
  assert.deepEqual([...ids], [[12, 900]]);
});

test('seules les quêtes terminées et reconnues sont notées, une fois chacune', () => {
  const ids = new Map([[12, 900], [15, 902]]);
  const step = { web_text: block(12, 'end') + block(12, 'end') + block(15, 'in_progress') + block(99, 'end') };
  assert.deepEqual(questsEndedBy(step, ids), [900]);
  assert.deepEqual(questsEndedBy({ web_text: '' }, ids), []);
});
