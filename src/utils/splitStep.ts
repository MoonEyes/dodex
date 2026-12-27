// Un détail replié doit être clairement du contexte. Une consigne inconnue reste visible :
// une liste de verbes d'action ne peut pas, à elle seule, reconnaître tous les impératifs.
const normalize = (text: string) => text.normalize('NFD')
  .replace(/\p{M}/gu, '')
  .replace(/[’‘ʼ]/g, "'")
  .replace(/[\p{Pd}\u2212]/gu, '-')
  .toLowerCase();

// Écarter les conditions, indications de lieu, dialogues, étapes et obligations,
// y compris lorsqu'elles sont écrites à l'infinitif ou à la deuxième personne.
const INSTRUCTION = /\b(?:vous|tu|toi|te|ton|ta|tes|votre|vos|puis|ensuite|maintenant|avant|apres|si|sinon|lorsque|quand|pendant|jusqu|uniquement|seulement|obligatoire|necessaire|requis|reserve|condition|niveau|attention|interdit|accessible|bloque|ferme|ouvrir|ouvert|clef|cle|inventaire|direction|nord|sud|ouest|vers|reponse|solution|repere|orientation|code|mot de passe|indice|choix|objectif|ordre|combinaison|indication|destination|itineraire|emplacement|couleur|rouge|bleu|vert|jaune|orange|violet|rose|noir|blanc|quantite|distance|acces)\b/;
const ACTION = /\b(?:parl(?:er|ez|e)|all(?:er|ez)|va|rends|rend(?:re|ez)|reven(?:ir|ez)|reviens|retourn(?:er|ez|e)|rejoign(?:ez|e)|rejoindre|pr(?:enez|ends|endre)|recuper(?:er|ez|e)|ramen(?:er|ez|e)|apport(?:er|ez|e)|remet(?:tre|tez|s)|depos(?:er|ez|e)|echang(?:er|ez|e)|suiv(?:re|ez)|suis|travers(?:er|ez|e)|pass(?:er|ez|e)|entr(?:er|ez|e)|sort(?:ir|ez|s)|descend(?:re|ez|s)|mont(?:er|ez|e)|attend(?:re|ez|s)|effectu(?:er|ez|e)|valid(?:er|ez|e)|equip(?:er|ez|e)|ouvr(?:ir|ez)|ouvres|ferm(?:er|ez)|utilis(?:er|ez|e|ant)|cliqu(?:er|ez|e)|combatt(?:re|ez|s)|vaincre|tuer|tuez|tue|batt(?:re|ez|s)|chois(?:ir|issez|is)|repond(?:re|ez|s)|donn(?:er|ez|e)|montr(?:er|ez|e)|demand(?:er|ez|e)|dev(?:oir|ez|ra|ront)|dois|doit|doivent|falloir|faut|faudra|pouv(?:oir|ez)|peux|peut|peuvent|oubli(?:er|ez|e)|pense(?:r|z)?|obten(?:ir|ez)|obtiens|port(?:er|ez)|poss(?:eder|ede|edez)|inform(?:er|ez|e)|select(?:ionner|ionnez))\b/;
// Le mot « est » n'est une direction que dans une expression de localisation.
const DIRECTION = /\b(?:a l'est|vers l'est|cote est|direction est)\b/;

const DESCRIPTIVE_SUBJECT = /^(?:ce|cet|cette|ces|le|la|les|un|une|des)\s+|^l'/;
const LORE_VERB = /\b(?:represente|representent|symbolise|symbolisent|commemore|commemorent|date de|datent de|tire son nom|tire leur nom|tirent leur nom|porte le nom|portent le nom|appartenait|appartenaient|servait|servaient)\b/;
// Le sens historique doit venir du prédicat descriptif lui-même, et non d'un
// simple mot comme « historique » placé n'importe où dans une consigne.
const HISTORICAL_PREDICATE = /\b(?:est|sont|etait|etaient|fut|furent)\s+(?:(?:autrefois|jadis)\s+|(?:un|une|des)\s+(?:ancien(?:ne)?s?|ancestral(?:e)?s?|vieux|vieille)\b|(?:celebre|repute(?:e)?|connu(?:e)?|emblematique|legendaire)\b)/;
const HISTORICAL_EVENT = /\b(?:fut|furent|etait|etaient)\s+(?:construit(?:e)?s?|fonde(?:e)?s?|baptise(?:e)?s?|erige(?:e)?s?)\b.*\b(?:autrefois|jadis|epoque|periode|ancien(?:ne)?s?|histoire|legende|ancestral(?:e)?s?)\b/;

function isContext(text: string): boolean {
  // Un deuxième énoncé, un dialogue, une liste ou des coordonnées peuvent porter
  // une action même si leur premier membre ressemble à du contexte.
  if (/[\d\[\](){},;:«»“”"\n\r]/.test(text)) return false;
  const plain = normalize(text).trim();
  const sentence = plain.replace(/^(?:car|puisque)\s+/, '').replace(/[.!?…]+$/, '');
  if (/[.!?…]/.test(sentence) || !sentence) return false;
  // Une explication « car… » d'une seule phrase, sans consigne ni lieu, n'est que du contexte.
  if (sentence !== plain.replace(/[.!?…]+$/, '') && !DIRECTION.test(sentence) && !INSTRUCTION.test(sentence) && !ACTION.test(sentence)) return true;
  // Un connecteur ou une référence de lieu peut introduire une autre action.
  if (/\b(?:et|ou|mais|que|qui|dont|afin|pour|a)\b/.test(sentence) || DIRECTION.test(sentence)) return false;
  if (INSTRUCTION.test(sentence) || ACTION.test(sentence)) return false;
  if (!DESCRIPTIVE_SUBJECT.test(sentence) && !/^(?:c'est|il s'agit d')\b/.test(sentence)) return false;
  return LORE_VERB.test(sentence) || HISTORICAL_PREDICATE.test(sentence) || HISTORICAL_EVENT.test(sentence);
}

/** Sépare la consigne de son contexte clairement descriptif, sans réécrire ni supprimer. */
export function splitStep(text: string): { head: string; rest: string } {
  const full = text.trim();
  if (full.length <= 100) return { head: full, rest: '' };
  // Une explication explicite peut suivre un point, ou introduire le contexte
  // avec « car » / « puisque ». Les virgules et autres signes restent dans le texte.
  const cut = /[.!?…](?=\s+\p{L})|,(?=\s+(?:car|puisque)\b)|\s+(?=(?:car|puisque)\b)/giu;
  for (let m = cut.exec(full); m; m = cut.exec(full)) {
    const end = /[.!?…,]/.test(m[0]) ? m.index + 1 : m.index;
    const head = full.slice(0, end).trim();
    const rest = full.slice(m.index + m[0].length).trim();
    const balanced = head.split('«').length === head.split('»').length && head.split('(').length === head.split(')').length;
    const isList = (head.match(/\./g) || []).length >= 3 || (head.includes(' : ') && rest.includes(' : '));
    // Le repli ne doit pas normaliser ou supprimer un séparateur typographique.
    if (head + ' ' + rest !== full) continue;
    if (head.length >= 50 && balanced && rest.length >= 25 && !isList && isContext(rest)) return { head, rest };
  }
  return { head: full, rest: '' };
}
