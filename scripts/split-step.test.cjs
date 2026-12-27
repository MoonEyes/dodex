const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

function load(relative, deps = {}) {
  const name = path.join(__dirname, '..', relative);
  const compiled = ts.transpileModule(fs.readFileSync(name, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', compiled)(
    name => name in deps ? deps[name] : name.endsWith('.css') ? {} : require(name), mod, mod.exports
  );
  return mod.exports;
}

const { splitStep } = load('src/utils/splitStep.ts');
const { StepTitle } = load('src/components/StepText.tsx', { '../utils/splitStep': { splitStep } });
const introduction = 'Parlez au gardien de la prison pour obtenir la permission de franchir la porte.';
const actions = [
  'Revenez ensuite auprès du capitaine avec le document original.',
  'Rejoignez ensuite le capitaine et attendez son signal.',
  'Prends maintenant le document remis par le capitaine.',
  'Allez ensuite trouver le capitaine avec le document original.',
  'Retourner à la taverne pour remettre la lettre à son propriétaire.',
  'Dépose la relique dans le coffre situé dans la salle principale.',
  'Échangez le document contre la clef remise par le capitaine.',
  'Remettez la potion au capitaine dès que la porte sera ouverte.',
  'Suis le chemin indiqué par le gardien jusque dans la salle finale.',
  'N\'oubliez pas la seconde clef avant de passer la porte principale.',
  'Ne repart pas avant d\'avoir obtenu la lettre signée officiellement.',
  'Rends-toi devant la salle principale, puis attends le dialogue.',
  'Informez le capitaine par le dialogue une fois en possession du colis.',
  'Vous devrez remettre une lettre au capitaine avant de quitter la prison.',
  'Il est nécessaire de porter deux objets dans votre inventaire.',
  'La porte est accessible uniquement après avoir terminé la quête.',
  'Le passage est bloqué si le personnage ne possède pas la clef.',
  'Cette porte est une ancienne fortification, rejoignez le capitaine.',
  'Ce monument est ancien et traversez ensuite la salle suivante.',
  'Ce bâtiment est une ancienne prison. Remettez la lettre au capitaine.',
  'Ce bâtiment est une ancienne prison ; descendez ensuite les escaliers.',
  'Le monument représente un ancien roi. Il faut porter un équipement spécial.',
  'Le capitaine vous demande de lui remettre le document original.',
  'C\'est une ancienne porte, mais il faudra apporter deux exemplaires.',
  'Cette zone abrite le gardien en [−12, 4], à côté du bâtiment principal.',
  'Sélectionnez la réponse « Je suis prêt » pour poursuivre cette étape.',
  'récupérer le document, puis le transmettre au commandant du fort.',
  'Cette porte est une ancienne fortification en direction du nord.',
  'Attention : la porte est une ancienne fortification à accès limité.',
  'Ce bâtiment est historique, l’accès est réservé au niveau 100.',
  "La réponse est le symbole historique rouge.",
  "La seule solution est le symbole emblématique rouge.",
  "La statue est un ancien repère d’orientation vers le temple.",
  "Le code est le premier nom historique du village royal.",
  "Le mot de passe est le surnom légendaire du premier roi local.",
  "Le symbole rouge est une ancienne indication de la destination.",
  "Le choix est la représentation ancienne du roi dans la salle.",
  "La combinaison est le dessin emblématique de la famille royale.",
  "L’ordre est la succession historique des statues dans le hall.",
];
for (const suffix of actions) {
  test('garde toute action ou condition visible : ' + suffix, () => {
    const input = introduction + ' ' + suffix;
    assert.deepEqual(splitStep(input), { head: input, rest: '' });
    const markup = renderToStaticMarkup(React.createElement(StepTitle, { text: input }));
    assert.doesNotMatch(markup, /<details/);
  });
}

const contexts = [
  [' ', 'Cette porte est une ancienne fortification tombée en ruines.'],
  [' ', 'Ce monument fut construit durant la période des royaumes anciens.'],
  [' ', 'La statue représente le dieu Iop dans une posture majestueuse.'],
  [' ', 'Le village tire son nom de la légende du premier roi local.'],
  [' ', 'Cette ville est célèbre dans tout le royaume des Douze.'],
  [' ', 'Cette demeure était autrefois une ancienne résidence du roi.'],
  [' ', 'Ce blason symbolise les origines de la famille royale.'],
  [', ', 'car cette porte est une ancienne fortification tombée en ruines.'],
];
for (const [separator, suffix] of contexts) {
  test('replie ce contexte descriptif sans perdre son texte : ' + suffix, () => {
    const input = separator === ', ' ? introduction.slice(0, -1) + separator + suffix : introduction + separator + suffix;
    const result = splitStep(input);
    assert.ok(result.rest, 'contexte descriptif non replié');
    assert.equal(result.head + ' ' + result.rest, input, 'le texte ne doit pas être réécrit');
    const markup = renderToStaticMarkup(React.createElement(StepTitle, { text: input }));
    assert.match(markup, /<details class="step-rest"/);
    assert.match(markup, /<summary>Détail<\/summary>/);
  });
}
test('consigne courte intacte', () => assert.deepEqual(splitStep('Parlez au gardien.'), { head:'Parlez au gardien.', rest:'' }));
test('parenthèses/énumération/points abréviatifs restent intactes', () => {
  for (const text of [
    'Parlez au docteur. Rendez-vous dans la salle principale auprès du Pr. Lemoine. Ce monument fut construit durant la période des royaumes anciens.',
    'Parlez au gardien de la prison pour obtenir (sans utiliser la permission. Cette porte est une ancienne fortification tombée en ruines.',
    'Parlez au gardien de la prison : obtenir une lettre : attestation complète. Cette porte est une ancienne fortification tombée en ruines.',
  ]) assert.equal(splitStep(text).head + (splitStep(text).rest ? ' ' + splitStep(text).rest : ''), text);
});
test('espaces typographiques et sauts de ligne conservés', () => {
  for (const gap of ['\u00a0', '\u202f', '  ', '\n', '\t']) {
    const input = introduction + gap + contexts[0][1];
    const result = splitStep(input);
    assert.deepEqual(result, { head: input, rest: '' });
  }
});

test('une explication « car… » sans consigne se replie, une explication utile reste visible', () => {
  const head = 'Prévenez le vieux pêcheur que son ami restera encore un moment sur le petit îlot';
  for (const lore of ['car elle est trop éloignée du continent.', 'car il est trop sévère et boit trop.']) {
    assert.deepEqual(splitStep(head + ' ' + lore), { head, rest: lore });
  }
  for (const useful of ['car il faudra revenir avec la lettre signée.', 'car vous pouvez obtenir la relique dans le coffre.',
    'car la grotte se trouve en [12,-4] sur cette île.', 'car il est parti. Rapportez son chapeau au village.', 'car le passage est bloqué au nord de cette île.']) {
    assert.equal(splitStep(head + ' ' + useful).rest, '', useful);
  }
});
