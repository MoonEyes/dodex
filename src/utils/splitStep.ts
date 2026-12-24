// La suite n'est repliée que si c'est du contexte : jamais une position, une réplique ou une autre action.
const ACTION = /\[-?\d+\s*,\s*-?\d+|«|\b(?:parlez|allez|rendez|cliquez|retournez|reparlez|combattez|vaincre|utilisez|récupérez|prenez|prévoyez|donnez|montrez|tuez|battez|lancez|entrez|sortez|validez|achetez|équipez|équiper|choisissez|répondez|attention|il faut|il vous faut|vous devez|devrez|falloir|pensez)(?![a-zà-ÿ])/i;

/** Sépare une consigne longue en action courte + suite (contexte, histoire), sans rien réécrire ni supprimer. */
/** Les énumérations (noms de monstres, de quêtes) restent entières. */
function isList(head: string, rest: string): boolean {
  return (head.match(/\./g) || []).length >= 3 || (head.includes(' : ') && rest.includes(' : '));
}

export function splitStep(text: string): { head: string; rest: string } {
  const full = text.trim();
  if (full.length <= 100) return { head: full, rest: '' };
  const cut = /[.!?](?=\s+[A-ZÀ-Ý])|,(?=\s+(?:un|une|qui|mais|car|puisqu|afin)\b)|\s+(?=(?:car|mais|afin d|puisqu)\b)/g;
  for (let m = cut.exec(full); m; m = cut.exec(full)) {
    const end = /[.!?]/.test(m[0]) ? m.index + 1 : m.index;
    const head = full.slice(0, end).trim();
    const balanced = head.split('«').length === head.split('»').length && head.split('(').length === head.split(')').length;
    const rest = full.slice(m.index + m[0].length).trim();
    if (head.length >= 50 && balanced && rest.length >= 25 && !isList(head, rest) && !ACTION.test(rest)) return { head: head.replace(/,$/, ''), rest };
  }
  return { head: full, rest: '' };
}
