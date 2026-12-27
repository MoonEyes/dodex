/** Une condition de départ : une seule des quêtes suffit. */
export interface PrereqGroup {
  questIds: number[];
  /** Vrai si une condition qui n'est pas une quête (niveau, alignement…) suffit aussi. */
  orOther: boolean;
}

// Au-delà, la condition n'est plus lisible : on revient à la simple liste des quêtes.
const MAX_GROUPS = 24;

const allRequired = (criterion: string): PrereqGroup[] =>
  [...new Set([...criterion.matchAll(/Q[fF]=(\d+)/g)].map((m) => Number(m[1])))].map((id) => ({
    questIds: [id],
    orOther: false,
  }));

// Deux conditions « autres » peuvent différer : elles ne se remplacent que si les quêtes sont les mêmes.
const covers = (a: PrereqGroup, b: PrereqGroup) =>
  a.questIds.every((id) => b.questIds.includes(id)) &&
  (!a.orOther || (b.orOther && a.questIds.length === b.questIds.length));

/** Tous les groupes sont nécessaires ; un groupe déjà garanti par un autre est retiré. */
function both(a: PrereqGroup[], b: PrereqGroup[]): PrereqGroup[] {
  const all = [...a, ...b];
  return all.filter((g, i) => !all.some((o, j) => j !== i && covers(o, g) && (!covers(g, o) || j < i)));
}

const either = (a: PrereqGroup[], b: PrereqGroup[]): PrereqGroup[] =>
  both(
    a.flatMap((x) =>
      b.map((y) => ({ questIds: [...new Set([...x.questIds, ...y.questIds])], orOther: x.orOther || y.orOther }))
    ),
    []
  );

/**
 * Lit les quêtes à terminer dans une condition comme « (Qf=1|Qf=2)&Qf=3 ».
 * « & » passe avant « | ». Une condition mal formée donne la simple liste des quêtes citées.
 */
export function parsePrereqGroups(criterion?: string): PrereqGroup[] {
  if (!criterion) return [];
  const tokens = criterion.match(/[()&|]|[^()&|\s][^()&|]*/g) ?? [];
  let at = 0;

  const chain = (sign: string, next: () => PrereqGroup[], join: typeof both): PrereqGroup[] => {
    let groups = next();
    while (tokens[at] === sign) {
      at += 1;
      groups = join(groups, next());
      if (groups.length > MAX_GROUPS) throw new Error('condition trop longue');
    }
    return groups;
  };
  const any = (): PrereqGroup[] => chain('|', () => chain('&', one, both), either);
  const one = (): PrereqGroup[] => {
    const token = tokens[at++];
    if (token === '(') {
      const groups = any();
      if (tokens[at++] !== ')') throw new Error('parenthèse manquante');
      return groups;
    }
    if (!token || /^[)&|]$/.test(token)) throw new Error('condition mal formée');
    const quest = /^Q[fF]=(\d+)/.exec(token);
    return [quest ? { questIds: [Number(quest[1])], orOther: false } : { questIds: [], orOther: true }];
  };

  try {
    const groups = any();
    if (at !== tokens.length) throw new Error('condition mal formée');
    return groups.filter((g) => g.questIds.length > 0);
  } catch {
    return allRequired(criterion);
  }
}
