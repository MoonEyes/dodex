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

 // Fixtures fictives de régression de rôles grammaticaux, sans données API DofusDB.
const roleCases = [
  ["transfert fronté avec objet fictif",987660,"Montrer à Mériana : un dessin du Dark Vlad",null,null,"Étape synthétique Forêt Maléfique",[[-6,-3]]],
  ["transfert postposé avec objet fictif",987661,"Rapporter un carnet sur Minotoror à la bibliothécaire d'Otomaï.",null,null,"Étape synthétique Arbre Hakam",[[-55,15],[-54,16]]],
  ["transfert fronté quantité fictive",987662,"Ramener à Théodoran : 2 cartes de la Foire du Trool",null,null,"Étape synthétique",[[-4,-24]]],
  ["juge Amayiro",987654,"Parler à Amayiro de la situation à Frigost","Amayiro",null,null,[[-33,-56]]],
  ["juge Kerubim",987654,"Rapporter les cawottes à Kerubim","Kerubim",null,null,[[6,-16]]],
  ["juge récit",987654,"Raconter votre voyage à Pandala","Amayiro",null,null,[[-33,-56]]],
  ["juge Menons",987654,"Menons l'enquête",null,"Village de Pandala",null,[[20,-29],[21,-29]]],
  ["juge Amenons",987654,"Amenons le colis",null,"Bourgade de Frigost",null,[[-78,-41],[-77,-42]]],
  ["NFD",987654,"Parler à Mériana",null,null,null,[[-6,-3]]],
  ["Moonstone",987654,"Moonstone",null,null,null,null],
  ["Almanaxien",987654,"Almanaxien",null,null,null,null],
  ["Moon proper",987654,"Combattre Moon",null,null,null,[[35,12],[33,5]]],
  ["Meno proper",987654,"Vaincre Méno",null,null,null,[[13,26],[23,24]]],
  ["Almanax proper",987654,"Se rendre à l’Almanax",null,null,null,[[-4,-24]]],
  ["transfert suffixe",987654,"Donner le masque de Moon à Mériana",null,null,null,[[-6,-3]]],
  ["transfert préposition de l'objet",987654,"Rapporter un sac à dos de Kerubim à Mériana",null,null,null,[[-6,-3]]],
  ["impératif",987654,"Rapportez une lettre du Dark Vlad à Kerubim",null,null,null,[[6,-16]]],
  ["destinataires coordonnés",987654,"Rapporter les objets à Mériana et à Kerubim",null,null,null,null],
  ["coordonnés sans seconde préposition",987654,"Apporter les lettres à Mériana ou Kerubim",null,null,null,null],
  ["destinataires actions",987654,"Montrer à Mériana : 1 lettre du Dark Vlad puis parler à Kerubim",null,null,null,null],
  ["destinations concordantes",987654,"Donner le colis à Mériana puis parler à Mériana",null,null,null,[[-6,-3]]],
  ["conflit PNJ",987654,"Rapporter le colis à Mériana","Kerubim",null,null,null],
  ["objet connu destinataire inconnu",987654,"Rapporter le masque de Moon à un inconnu",null,null,null,null],
  ["PNJ réel et objet connu",987654,"Rapporter le masque de Moon","Kerubim",null,null,[[6,-16]]],
  ["thème connu destinataire inconnu",987654,"Parler au marchand au sujet de Mériana",null,null,null,null],
  ["titre du destinataire",987654,"Parler à la bibliothécaire d’Otomaï",null,null,null,[[-55,15],[-54,16]]],
  ["titre direct",987654,"Interroger la Gardienne des Dragoeufs",null,null,null,[[-3,24]]],
  ["dialogue thème",987654,"Parler à Kerubim de Mériana",null,null,null,[[6,-16]]],
  ["dialogue avec",987654,"Discuter avec Mériana au sujet de Moon",null,null,null,[[-6,-3]]],
  ["sujet en après",987654,"Raconter à Amayiro votre voyage à Pandala","Amayiro",null,null,[[-33,-56]]],
  ["narration topic + NPC sans destination",987654,"Raconter votre voyage à Pandala",null,null,null,null],
  ["repli contexte",987654,"Parler au marchand",null,null,"Mériana",[[-6,-3]]],
  ["exploration spécifique",2085,"Explorer les traces de l’anomalie",null,null,null,null],
  ["combat cible",987654,"Vaincre Crocabulia",null,null,null,[[-81,-17]]],
  ["contexte conflit",987654,"Parler au marchand",null,"Mériana","Kerubim",null],
  ["transfert faible contexte",987654,"Rapporter le masque de Moon à un inconnu",null,null,"Pandala",[[20,-29],[21,-29]]],
  ["destination puis action générique",987654,"Donner la lettre du Dark Vlad à Mériana puis vaincre Moon",null,null,null,null],
  ["règle de quête spécifique sans destinataire",2079,"Ramener le Parangon de Puissance",null,null,null,[[-78,-41],[13,26]]],
  ["description de quête spécifique sans destinataire",2079,"Rapportez le Parangon obtenu pour débloquer la suite de la quête du Vulbis.",null,null,null,[[-78,-41],[13,26]]],
  ["adresse puis combat",1670,"Apportez les 4 masques Kannibouls et terminez le combat contre Moon.",null,null,null,[[35,12],[33,5]]],
  ["coordination avec titre composé",987654,"Montrer à Mériana et la Gardienne des Dragoeufs : une lettre du Dark Vlad",null,null,null,null],
  ["coordination en deux clauses collées",987654,"Montrer à Mériana : une lettre du Dark Vlad;parler à Kerubim",null,null,null,null],
  ["coordination sans second lieu connu",987654,"Montrer à Mériana et Kerubim : une lettre du Dark Vlad",null,null,null,null],
  ["apostrophe et NFC Otomaï",987663,"Apporter un insigne de Moon à la bibliothécaire d’Otomaï",null,null,null,[[-55,15],[-54,16]]],
  ["review récit Tek Abir",987654,"Raconter la visite du sanctuaire Crocabulia à Tek Abir.",null,null,null,[[6,-18]]],
  ["review visite et thème",987654,"Rendre visite à Kerubim Crépin et évoquer le Dark Vlad.",null,null,null,[[6,-16]]],
  ["review contrôle objet avec PNJ",987654,"Vérifier le récit de Moon et l’amulette du Minotoror.","Mériana",null,null,[[-6,-3]]],
  ["challenge vrai lieu contradictoire",987654,"Parler à Mériana au sanctuaire de Crocabulia.",null,null,null,null],
  ["récit postposé personne",987654,"Raconter son voyage à Mériana",null,null,null,[[-6,-3]]],
  ["annonce postposée personne",987654,"Annoncer le retour de Moon à Amayiro",null,null,null,[[-33,-56]]],
  ["récit lieu avec PNJ",987654,"Raconter son voyage à Frigost","Tek Abir",null,null,[[6,-18]]],
  ["deux récits destinataires",987654,"Raconter le récit de Moon à Tek Abir et à Mériana",null,null,null,null],
  ["narration conflit PNJ exact",987654,"Raconter la visite de Moon à Tek Abir","Mériana",null,null,null],
  ["lieu et NPC explicites",987654,"Explorer Pandala","Mériana",null,null,null],
  ["source faible contrôlée",987654,"Lire le récit du Dark Vlad","Kerubim",null,null,[[6,-16]]],
  ["source faible inconnue",987654,"Vérifier le récit de Moon et l’amulette du Minotoror",null,null,null,null],
  ["objet de règle spécifique conflict",2085,"Inspecter les traces","Mériana",null,null,null],
  ["combat second vraie cible",987654,"Rendre visite à Kerubim Crépin et affronter le Dark Vlad",null,null,null,null],
  ["review connecteur composé",987654,"Remettre une lettre à Oto Mustam et ensuite rapporter une cawotte à Amayiro.",null,null,null,null],
  ["review sujet question",987654,"Interroger Fallanster sur notre voyage à Sufokia.",null,null,null,[[4,-19]]],
  ["review PNJ et relecture",987654,"Relire le carnet de Frigost.","Oto Mustam",null,null,[[-26,36]]],
  ["review destinataire inconnu",987654,"Montrer au Gardien inconnu le souvenir de Crocabulia.",null,"Kerubim",null,[[6,-16]]],
  ["review destinataire institution",987654,"Raconter l’incident à la milice de Bonta",null,null,null,[[-33,-56]]],
  ["review mentions objet et zone",987654,"Relire les noms de Pandala et Moon",null,"Frigost",null,[[-78,-41],[-77,-42]]],
  ["objet inconnu aucun contexte",987654,"Montrer au Gardien inconnu le souvenir de Crocabulia.",null,null,null,null],
  ["nom composé destinataire",987654,"Montrer à la Gardienne des Dragoeufs le masque de Moon",null,null,null,[[-3,24]]],
  ["question sujet nu",987654,"Questionner Tek Abir sur Mériana",null,null,null,[[6,-18]]],
  ["dialogue inconnue sujet",987654,"Parler au marchand inconnu de Mériana",null,null,null,null],
  ["connecteur et puis",987654,"Donner le masque de Moon à Mériana et puis parler à Kerubim",null,null,null,null],
  ["destination nominale contre PNJ",987654,"Zaap Crocuzko","Mériana",null,null,null],
  ["thème inconnu contre PNJ",987654,"La lettre de Crocabulia","Mériana",null,null,[[-6,-3]]],
  ["objet du connu vers inconnu",987654,"Rapporter une lettre de Mériana à un marchand inconnu",null,null,null,null],
  ["faible sans contexte",987654,"Relire les noms de Pandala et Moon",null,null,null,null],
  ["coordonnée explicite après sujet",987654,"Interroger Fallanster sur notre voyage à Sufokia puis combattre Moon",null,null,null,null],
  ["choix de deux cibles",987654,"Raconter à Tek Abir ou parler à Kerubim",null,null,null,null],
  ["inconnu et clause objet",987654,"Montrer à un marchand le masque de Moon et relire le carnet de Frigost",null,null,null,null],
  ["déplacement explicite avant contexte",987654,"Visiter Crocuzko",null,null,"Mériana",[[-83,-15],[-84,-14]]],
  ["lieu nominal avec déterminant",987654,"Le Zaap Crocuzko",null,null,"Mériana",[[-83,-15],[-84,-14]]],
  ["retour explicite avant NPC",987654,"Retourner à Pandala","Mériana",null,null,null],
  ["titre inconnu et adjoint locatif 2",987664,"Parlez au guetteur de la troupe à proximité du port de Crocuzko pour obtenir un renseignement.",null,null,null,[[-83,-15],[-84,-14]]],
  ["titre inconnu puis adjoint locatif fictif",987654,"Parler au guide de la troupe près du port de Crocuzko pour obtenir une réponse.",null,null,null,[[-83,-15],[-84,-14]]],
  ["locatif dans le sujet de question",987654,"Interroger Fallanster sur notre voyage près de Sufokia.",null,null,null,[[4,-19]]],
  ["review adverbe après verbe",987654,"Parler à Kerubim Crépin et parler ensuite à Mériana.",null,null,null,null],
  ["review ponctuation connecteurs",987654,"Donner à Amayiro un colis puis, ensuite, remettre une lettre à Oto Mustam.",null,null,null,null],
  ["review transfert anonyme",987654,"Présenter à un explorateur anonyme un parchemin d’Otomaï.",null,null,null,null],
  ["review partenaire postposé",987654,"Discuter des événements de Frigost avec Kerubim Crépin.",null,null,null,[[6,-16]]],
  ["review entretien",987654,"S’entretenir avec Mériana au sujet de Moon.",null,null,null,[[-6,-3]]],
  ["review titre cité",987654,"Montrer à Mériana « Lettre à Kerubim ».",null,null,null,[[-6,-3]]],
  ["review récit institution et PNJ",987654,"Raconter notre voyage à la milice de Bonta.","Kerubim",null,null,[[6,-16]]],
  ["destinataire cité entier",987654,"Parler à « Kerubim Crépin ».",null,null,null,[[6,-16]]],
  ["objet cité avant destinataire",987654,"Apporter « Lettre à Mériana » à Kerubim.",null,null,null,[[6,-16]]],
  ["objet cité avec connecteur",987654,"Montrer à Mériana « Lettre puis parler à Kerubim ».",null,null,null,[[-6,-3]]],
  ["destinataire cité et objet cité",987654,"Montrer à « Mériana » : « Lettre à Kerubim ».",null,null,null,[[-6,-3]]],
  ["connecteur adverbes",987654,"Parler à Mériana, puis, ensuite, discuter avec Kerubim.",null,null,null,null],
  ["partenaire postposé coordonné",987654,"Discuter des événements de Frigost avec Kerubim et Mériana.",null,null,null,null],
  ["transfert anonyme contexte",987654,"Présenter à un explorateur anonyme un parchemin d’Otomaï.",null,null,"Pandala",[[20,-29],[21,-29]]],
  ["inconnu prépositionnel et nom objet",987654,"Soumettre à un agent inconnu un parchemin de Mériana.",null,null,null,null],
  ["déplacement débarquement",987654,"Débarquer à Crocuzko",null,null,"Mériana",[[-83,-15],[-84,-14]]],
  ["titre cité faible dernier recours",987654,"Lire le carnet « Crocuzko »",null,null,null,[[-83,-15],[-84,-14]]],
  ["titre cité faible et contexte",987654,"Lire le carnet « Crocuzko »",null,null,"Mériana",[[-6,-3]]],
  ["titre cité faible et PNJ",987654,"Lire le carnet « Crocuzko »","Mériana",null,null,[[-6,-3]]],
  ["lieu cité explicite",987654,"Aller à « Crocuzko »",null,null,"Mériana",[[-83,-15],[-84,-14]]],
  ["combat cible citée",987654,"Vaincre « Crocabulia »",null,null,null,[[-81,-17]]],
  ["coordination mixte D→Q",987654,"Parler à Mériana et « Kerubim ».",null,null,"Mériana",null],
  ["coordination mixte Q→D",987654,"Parler à « Kerubim » et Mériana.",null,null,"Kerubim",null],
  ["coordination deux inconnus",987654,"Parler à un marchand et un guetteur.",null,null,"Mériana",null],
  ["coordination connue/inconnue",987654,"Parler à Mériana et un marchand.",null,null,"Mériana",null],
  ["coordination ordre connu/inconnu",987654,"Parler à un marchand et Mériana.",null,null,"Mériana",null],
  ["citation objet coordonnée hors slot",987654,"Montrer à Mériana « Lettre à Kerubim » et « Carte de Frigost ».",null,null,null,[[-6,-3]]],
  ["citation destinataire puis objet",987654,"Montrer à « Mériana » « Lettre à Kerubim ».",null,null,null,[[-6,-3]]],
  ["objet introduit avant citation coordonnée",987654,"Montrer à Mériana un parchemin et « Lettre à Kerubim ».",null,null,null,[[-6,-3]]],
  ["citation locative contradictoire",987654,"Parler à « Mériana » au sanctuaire de Crocabulia.",null,null,"Mériana",null],
  ["coordination inachevée",987654,"Parler à Mériana et",null,null,"Mériana",null],
];
// Verbes hors liste, suites « et / puis » et lieu nommé contre un contexte différent.
const KER=[[6,-16]],MER=[[-6,-3]],BONTA=[[-33,-56]],CROCA=[[-81,-17]],KARD=[[4,0]];
roleCases.push(
  ["verbe hors liste contre étape",900000,"Prévenir Kerubim",null,null,"Expédition à Frigost",KER],
  ["verbe hors liste avec sujet",900000,"Prévenir Kerubim du retour de Moon",null,null,"Expédition à Frigost",KER],
  ["trouver un PNJ contre étape",900000,"Trouver Mériana",null,null,"Expédition à Frigost",MER],
  ["transmettre contre étape",900000,"Transmettre le message de Kerubim à Amayiro",null,null,"Voyage à Pandala",BONTA],
  ["éliminer contre étape",900000,"Éliminer Crocabulia",null,null,"Voyage à Pandala",CROCA],
  ["fouiller un lieu contre étape",900000,"Fouiller la Crypte de Kardorim",null,null,"Voyage à Pandala",KARD],
  ["libellé contre zone",900000,"Boss : Crocabulia",null,"Archipel des Écailles",null,CROCA],
  ["nettoyer contre zone",900000,"Nettoyer la Crypte de Kardorim",null,"Incarnam",null,KARD],
  ["objet d'un PNJ reste faible",900000,"Ramasser un carnet de Kerubim",null,"Frigost",null,[[-78,-41],[-77,-42]]],
  ["verbe hors liste et PNJ fourni",900000,"Éliminer Crocabulia","Mériana",null,null,MER],
  ["suite avec pronom",900000,"Parler à Kerubim et lui remettre la lettre","Kerubim Crépin",null,null,KER],
  ["suite avec pronom et objet connu",900000,"Parler à Kerubim et lui remettre la lettre du Dark Vlad",null,null,null,KER],
  ["suite élidée",900000,"Parler à Fallanster et l’aider",null,null,null,[[4,-19]]],
  ["suite sans lieu",900000,"Parler à Amayiro puis revenir",null,null,null,BONTA],
  ["suite à l'impératif",900000,"Parlez à Mériana et suivez ses conseils",null,null,null,MER],
  ["suite vers un autre lieu",900000,"Parler à Kerubim puis éliminer Crocabulia",null,null,null,null],
  ["suite vers un autre PNJ",900000,"Parler à Kerubim puis revenir voir Mériana",null,null,null,null],
  ["métier après et",900000,"Parler à Mériana et le boucher",null,null,"Mériana",null],
  ["aller voir avec objet",900000,"Aller voir Kerubim avec la lettre du Dark Vlad",null,null,null,KER],
  ["aller voir pour parler",900000,"Aller voir Amayiro pour lui parler de la Foire du Trool",null,null,null,BONTA],
  ["aller parler",900000,"Aller parler à Mériana des cawottes",null,null,null,MER],
  ["aller voir un lieu",900000,"Aller voir le sanctuaire de Crocabulia",null,null,null,CROCA],
  ["aller voir deux PNJ",900000,"Aller voir Kerubim et Mériana",null,null,null,null],
  ["chez",900000,"Libérer l’âme de Bolgrot chez Mériana",null,null,null,MER],
  ["étape passée",900000,"Parler à Mériana après avoir vaincu Moon",null,"Village de Pandala",null,MER],
  ["vendre un objet",900000,"Vendre une carte du Dark Vlad à Mériana",null,"Village de Pandala",null,MER],
  ["répondre",900000,"Répondre à Mériana",null,"Village de Pandala",null,MER],
  ["encore une fois",900000,"Parler encore une fois à Mériana",null,"Village de Pandala",null,MER],
  ["auprès de",900000,"Récupérer la récompense auprès de Mériana",null,"Village de Pandala",null,MER],
  ["bateau vers",900000,"Prendre le bateau vers Crocuzko",null,"Village de Pandala",null,[[-83,-15],[-84,-14]]],
  ["bateau vers une île",900000,"Prenez le bateau vers l'Île du Minotoror",null,null,"Un hiver à Frigost",[[-42,-17]]],
  ["vers un port",900000,"Naviguer vers le port de Crocuzko",null,null,"Un hiver à Frigost",[[-83,-15],[-84,-14]]],
  ["lieu situé",900000,"Découvrir la Crypte de Kardorim à Incarnam",null,null,null,KARD],
);
for (const [label, questId, text, npc, zone, stage, expected] of roleCases) {
  test('rôle : ' + label, () => assert.deepEqual(coords(hint(questId,text,npc ?? undefined,zone ?? undefined,stage ?? undefined)), expected));
}

// Propriété : aucune coordination de deux destinations distinctes ne
// choisit silencieusement le premier nom, quel que soit l'ordre,
// l'encadrement des noms ou la ponctuation du connecteur.
const quoteStyles = [x => x, x => '« ' + x + ' »', x => '“' + x + '”', x => '"' + x + '"'];
const recipientPairs = [['Mériana','Kerubim'], ['Amayiro','Oto Mustam']];
const joins = [' et ', ' ou ', ', ', ', puis ', ' et à '];
for (const pair of recipientPairs) {
  for (const [a,b] of [pair, pair.slice().reverse()]) {
    for (const quoteA of quoteStyles) for (const quoteB of quoteStyles) {
      for (const join of joins) {
        const objective = 'Parler à ' + quoteA(a) + join + quoteB(b) + '.';
        test('coordination invariante : ' + objective, () =>
          assert.deepEqual(coords(hint(id, objective, undefined, undefined, a)), null));
      }
    }
  }
}
