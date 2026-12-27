const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../src/data/questWalkthroughDetails.ts'), 'utf8');
const code = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const mod = { exports: {} };
new Function('require', 'module', 'exports', code)(() => { throw Error('import inattendu') }, mod, mod.exports);
const { matchExactObjectiveHint: hint } = mod.exports;
const id = 987654; // fixture, aucune quête réelle ni appel externe
const coords = h => h?.coords.map(({x,y}) => [x,y]) ?? null;
const kerubim = [[6,-16]];
const meriana = [[-6,-3]];
const metag = [[1,-15]];
const fallanster = [[4,-19]];
const crocuzko = [[-83,-15],[-84,-14]];
const trace = [[-81,-13],[-85,-16]];
const dragoeufs = [[-3,24],[-4,25]];
const cases = [
  ['objectif Kerubim prioritaire sur étape Mériana', [id,'Parler à Kerubim Crépin',undefined,undefined,'Mériana'], kerubim],
  ['objectif Metag prioritaire sur étape Crocabulia', [id,'Parler à Metag Robill',undefined,undefined,'Crocabulia'], metag],
  ['objectif Fallanster prioritaire sur étape Mériana', [id,'Parler à Fallanster',undefined,undefined,'Mériana'], fallanster],
  ['NPC explicite Kerubim prioritaire sur étape Mériana', [id,'Parler au marchand','Kerubim Crépin',undefined,'Mériana'], kerubim],
  ['objectif Kerubim prioritaire sur sous-zone Mériana', [id,'Parler à Kerubim Crépin',undefined,'Mériana',undefined], kerubim],
  ['NPC explicite prioritaire sur sous-zone', [id,'Interroger le marchand','Kerubim Crépin','Mériana',undefined], kerubim],
  ['indice explicite isolé', [id,'Parler à Kerubim Crépin'], kerubim],
  ['indice NPC isolé', [id,'Parler au marchand','Kerubim Crépin'], kerubim],
  ['indice contextuel unique dans étape', [id,'Parler au marchand',undefined,undefined,'Kerubim Crépin'], kerubim],
  ['indice contextuel unique dans sous-zone', [id,'Parler au marchand',undefined,'Kerubim Crépin'], kerubim],
  ['contexte ne remplace pas un explicite valide', [id,'Parler à Mériana',undefined,'Zone inconnue','Étape fictive'], meriana],
  ['objectif et NPC concordants', [id,'Parler à Kerubim','Kerubim Crépin',undefined,'Mériana'], kerubim],
  ['deux champs contextuels concordants', [id,'Parler au marchand',undefined,'Kerubim','Brocante Kerubim'], kerubim],
  ['objectif et NPC contradictoires', [id,'Parler à Kerubim','Mériana'], null],
  ['deux mentions explicites contradictoires', [id,'Parler à Kerubim puis Mériana'], null],
  ['deux indices contextuels contradictoires', [id,'Interroger le marchand',undefined,'Kerubim','Mériana'], null],
  ['contexte ne tranche pas une contradiction explicite', [id,'Parler à Kerubim et Mériana',undefined,undefined,'Kerubim'], null],
  ['absence totale', [id,'Parler au marchand fictif',undefined,'Zone inconnue','Étape fictive'], null],
  ['chaînes vides', [id,' ',undefined,' ',' '], null],
  ['casse et accent conservés', [id,'Parler à MÉRIANA'], meriana],
  ['règle spécifique anomalie seule', [2085,'Anomalie'], meriana],
  ['règle spécifique Crocuzko seule', [2085,'Crocuzko'], crocuzko],
  ['règle spécifique Trace seule', [2085,'Trace inconnue'], trace],
  ['spécifique Crocuzko explicite avant contexte anomalie', [2085,'Crocuzko',undefined,undefined,'Anomalie'], crocuzko],
  ['spécifique Trace explicite avant contexte anomalie', [2085,'Trace inconnue',undefined,undefined,'Anomalie'], trace],
  ['spécifique exploration explicite avant contexte Kerubim', [2078,'Explorer',undefined,undefined,'Kerubim'], dragoeufs],
  ['spécifique contexte seul si aucune preuve explicite', [2085,'Parler au marchand',undefined,undefined,'Crocuzko'], crocuzko],
  ['générique explicite avant spécifique contextuel', [2085,'Parler à Kerubim',undefined,undefined,'Anomalie'], kerubim],
  ['spécifiques explicites contradictoires entre champs', [2085,'Anomalie','Crocuzko'], null],
  ['plusieurs spécifiques contradictoires dans un champ', [2085,'Explorer les traces de l’anomalie'], null],
  ['spécifique et PNJ au même lieu ne sont pas contradictoires', [2085,'Anomalie','Mériana'], meriana],
  ['spécifique et générique même lieu conservent le spécifique', [2085,'Anomalie temporelle','Mériana'], meriana],
  ['motif composé par champs explicites du même niveau', [id,'Trouver une spécialiste','anomalie'], meriana],
  ['ne pas fabriquer un indice en combinant un explicite et une étape faible', [id,'Trouver une spécialiste',undefined,undefined,'anomalie'], null],
  ['motif composé par champs contextuels du même niveau', [id,'Interroger le marchand',undefined,'spécialiste','anomalie'], meriana],
];
for (const [label, args, expected] of cases) {
  test(label, () => assert.deepEqual(coords(hint(...args)), expected));
}

test('quand le spécifique et le générique désignent le même lieu, le conseil spécifique reste celui du catalogue', () => {
  const special = hint(2085, 'Anomalie');
  const reinforced = hint(2085,'Anomalie','Mériana');
  assert.ok(special);
  assert.deepEqual(reinforced, special);
});
test('les coordonnées multiples conservent leur ordre et leurs libellés historiques', () => {
  const alone = hint(2085,'Crocuzko');
  assert.ok(alone);
  assert.deepEqual(hint(2085,'Crocuzko',undefined,undefined,'Anomalie'), alone);
  assert.deepEqual(alone.coords.map(c => c.label), ['Zaap Crocuzko','Port Crocuzko']);
});
