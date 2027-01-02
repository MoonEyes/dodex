// Calculs HDV du véritable CraftOverlayModal, sans montage, stockage ni réseau.
// Les fonctions locales sont extraites du TSX : aucun second calcul à maintenir.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const file = process.env.DODEX_CRAFT_SOURCE || path.join(__dirname, '../src/components/CraftOverlayModal.tsx');
const source = fs.readFileSync(file, 'utf8');
const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const names = ['prixUnitaireConnu', 'quantiteValide', 'quantitesTransferables', 'coutIngredient', 'coutTotalCraft', 'prixSaisi', 'economieCraft'];
const declarations = ast.statements.filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text));
assert.equal(declarations.length, names.length, 'les fonctions du composant doivent rester testables');
const code = ts.transpileModule(declarations.map(node => node.getText(ast)).join('\n'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const { prixUnitaireConnu, quantiteValide, quantitesTransferables, coutIngredient, coutTotalCraft, prixSaisi, economieCraft } = new Function(
  code + '\nreturn { prixUnitaireConnu, quantiteValide, quantitesTransferables, coutIngredient, coutTotalCraft, prixSaisi, economieCraft };',
)();

const ing = (id, quantity) => ({ id, quantity });

test('coût unitaire : valeurs finies, décimales et zéro', () => {
  assert.equal(coutIngredient(2, 1.5), 3);
  assert.equal(coutIngredient(0, 7), 0);
  assert.equal(coutIngredient(5, 0), 0);
  assert.equal(coutIngredient(1, Number.MAX_VALUE), Number.MAX_VALUE);
});

test('coût unitaire : produit hors limite ou valeur invalide', () => {
  assert.equal(coutIngredient(2, 1.7e308), null);
  for (const valeur of [NaN, Infinity, -Infinity, -1]) {
    assert.equal(coutIngredient(valeur, 5), null);
    assert.equal(coutIngredient(5, valeur), null);
  }
  assert.equal(coutIngredient(Infinity, 0), null);
});

test('total : somme cohérente, prix absent inconnu contrairement au zéro explicite', () => {
  assert.equal(coutTotalCraft([], {}), 0);
  assert.equal(coutTotalCraft([ing(1, 2), ing(2, 3), ing(3, 5)], { 1: 1.5, 2: 2 }), null);
  assert.equal(coutTotalCraft([ing(1, 2), ing(2, 3), ing(3, 5)], { 1: 1.5, 2: 2, 3: 0 }), 9);
  assert.equal(coutTotalCraft([ing(1, 0)], {}), null);
  assert.equal(coutTotalCraft([ing(1, 1)], { 1: Number.MAX_VALUE }), Number.MAX_VALUE);
  assert.equal(coutTotalCraft([ing(1, 2)], { 1: 0 }), 0);
});

test('total : aucun sous-total trompeur après une ligne invalide', () => {
  assert.equal(coutTotalCraft([ing(1, 2), ing(2, 2)], { 1: 5, 2: 1.7e308 }), null);
  assert.equal(coutTotalCraft([ing(1, 2), ing(2, 3)], { 1: 1.7e308, 2: 5 }), null);
  assert.equal(coutTotalCraft([ing(1, 1), ing(2, 1)], { 1: 1e308, 2: 1e308 }), null);
  assert.equal(coutTotalCraft([ing(1, Infinity)], {}), null);
  assert.equal(coutTotalCraft([ing(1, NaN)], { 1: 5 }), null);
});

test('saisie : effacement, décimale ou exposant fini ; jamais de montant inventé', () => {
  const champ = (value, badInput = false) => ({ value, validity: { badInput } });
  assert.equal(prixSaisi(champ('')), undefined);
  assert.equal(prixSaisi(champ('0')), 0);
  assert.equal(prixSaisi(champ('0.25')), 0.25);
  assert.equal(prixSaisi(champ('1.7e308')), 1.7e308);
  assert.equal(prixSaisi(champ('1e309')), null);
  assert.equal(prixSaisi(champ('-3')), null);
  assert.equal(prixSaisi(champ('NaN')), null);
  assert.equal(prixSaisi(champ('', true)), null);
  assert.equal(prixSaisi({ value: '30' }), 30);
});

test('rentabilité : uniquement deux estimations finies et strictement positives', () => {
  assert.equal(economieCraft(12, 9), 3);
  assert.equal(economieCraft(9, 12), -3);
  assert.equal(economieCraft(9, 9), 0);
  for (const x of [NaN, Infinity, -Infinity, -1, 0]) {
    assert.equal(economieCraft(x, 9), null);
    assert.equal(economieCraft(9, x), null);
  }
  assert.equal(economieCraft(9, null), null);
  assert.equal(economieCraft(Infinity, Infinity), null);
});

test('prix unitaires : uniquement les propriétés propres, numériques finies et non négatives', () => {
  const prix = Object.create({ 1: 8 });
  prix[2] = 0;
  prix[3] = 3.5;
  assert.equal(prixUnitaireConnu(prix, 1), undefined);
  assert.equal(prixUnitaireConnu(prix, 2), 0);
  assert.equal(prixUnitaireConnu(prix, 3), 3.5);
  for (const valeur of [undefined, null, false, '0', NaN, Infinity, -1]) {
    assert.equal(prixUnitaireConnu({ 4: valeur }, 4), undefined);
    assert.equal(coutTotalCraft([ing(3, 2), ing(4, 1)], { 3: 3.5, 4: valeur }), null);
  }
  assert.equal(coutTotalCraft([ing(3, 2), ing(2, 1)], prix), 7);
  assert.equal(coutIngredient(0, undefined), null);
});

test('transfert : toutes les quantités doivent être finies et non négatives indépendamment des prix', () => {
  for (const q of [Number.MAX_VALUE, 0, -0, 0.125]) {
    assert.equal(quantiteValide(q), true);
    assert.equal(quantitesTransferables([ing(1, q), ing(2, 1)]), true);
  }
  for (const q of [Infinity, -Infinity, NaN, -1, null, undefined, '5']) {
    assert.equal(quantiteValide(q), false);
    assert.equal(quantitesTransferables([ing(1, 2), ing(2, q)]), false);
    assert.equal(quantitesTransferables([ing(1, q), ing(2, 2)]), false);
  }
});
