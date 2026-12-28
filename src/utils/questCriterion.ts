/** Une condition de départ : une seule des quêtes suffit. */
export interface PrereqGroup {
  questIds: number[];
  /** Vrai si une condition qui n'est pas une quête (niveau, alignement…) suffit aussi. */
  orOther: boolean;
}

// Développer un « ou » peut doubler les groupes à chaque branche : au-delà, on n'en garde qu'un, toujours vrai.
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

/** Le groupe le plus parlant : sans « autre condition » si possible, puis le plus court. */
const clearest = (groups: PrereqGroup[]) =>
  [...groups].sort((a, b) => Number(a.orOther) - Number(b.orOther) || a.questIds.length - b.questIds.length).slice(0, 1);

/** Une seule branche suffit. */
function anyOf(branches: PrereqGroup[][]): PrereqGroup[] {
  let groups = branches[0];
  for (const branch of branches.slice(1)) {
    groups = either(groups, branch);
    if (groups.length > MAX_GROUPS) return branches.map(clearest).reduce(either);
  }
  return groups;
}

/**
 * Lit les quêtes à terminer dans une condition comme « (Qf=1|Qf=2)&Qf=3 ».
 * « & » passe avant « | ». Une condition mal formée donne la simple liste des quêtes citées.
 */
export function parsePrereqGroups(criterion?: string): PrereqGroup[] {
  if (!criterion) return [];
  const tokens = criterion.match(/[()&|]|[^()&|\s][^()&|]*/g) ?? [];
  let at = 0;

  const chain = (sign: string, next: () => PrereqGroup[]): PrereqGroup[][] => {
    const parts = [next()];
    while (tokens[at] === sign) {
      at += 1;
      parts.push(next());
    }
    return parts;
  };
  const any = (): PrereqGroup[] => anyOf(chain('|', () => chain('&', one).reduce(both)));
  const one = (): PrereqGroup[] => {
    const token = tokens[at++];
    if (token === '(') {
      const groups = any();
      if (tokens[at++] !== ')') throw new Error('parenthèse manquante');
      return groups;
    }
    if (!token || /^[)&|]$/.test(token)) throw new Error('condition mal formée');
    // La carte où l'on se trouve n'est pas un préalable : il suffit d'y aller.
    if (/^Pm=\d/.test(token)) return [];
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

export interface OtherCriterionBadge {
  kind: 'level' | 'alignment' | 'subscriber' | 'job' | 'achievement';
  label: string;
  /** Niveau à atteindre : la pastille ne sert plus une fois ce niveau passé. */
  minLevel?: number;
}

export const unmetCriteria = (criteria: OtherCriterionBadge[] | undefined, level: number) =>
  (criteria ?? []).filter((c) => !c.minLevel || level < c.minLevel);

/**
 * Extrait les conditions non-quêtes lisibles depuis `startCriterion` DofusDB
 * (niveau minimum/maximum, alignement Bonta/Brâkmar, rang, abonnement, métier, succès).
 */
export function parseOtherCriteria(criterion?: string): OtherCriterionBadge[] {
  if (!criterion) return [];
  const badges: OtherCriterionBadge[] = [];
  const seen = new Set<string>();
  const add = (kind: OtherCriterionBadge['kind'], label: string) => {
    const key = `${kind}:${label}`;
    if (seen.has(key)) return;
    seen.add(key);
    badges.push({ kind, label });
  };

  // Niveau minimum : PL>49 => Niv. 50+, PL>=100 => Niv. 100+
  let minLevel = 0;
  for (const m of criterion.matchAll(/\bPL\s*(>=|>)\s*(\d+)/g)) {
    const val = Number(m[2]);
    const needed = m[1] === '>' ? val + 1 : val;
    if (needed > minLevel) minLevel = needed;
  }
  if (minLevel > 1) badges.push({ kind: 'level', label: `Niv. ${minLevel}+`, minLevel });

  // Niveau maximum : PL<60 => Niv. max 59, PL<=50 => Niv. max 50
  let maxLevel = Infinity;
  for (const m of criterion.matchAll(/\bPL\s*(<=|<)\s*(\d+)/g)) {
    const val = Number(m[2]);
    const limit = m[1] === '<' ? val - 1 : val;
    if (limit > 0 && limit < maxLevel) maxLevel = limit;
  }
  if (maxLevel < Infinity) add('level', `Niv. max ${maxLevel}`);

  // Alignement (Ps=1 Bonta, Ps=2 Brâkmar) — seulement si un seul camp est exigé
  const hasBonta = /\bPs=1\b/.test(criterion);
  const hasBrak = /\bPs=2\b/.test(criterion);
  if (hasBonta && !hasBrak) add('alignment', 'Bontarien');
  else if (hasBrak && !hasBonta) add('alignment', 'Brâkmarien');

  // Rang d'alignement : Pa>19 => Rang align. 20+
  let minAlignRank = 0;
  for (const m of criterion.matchAll(/\bPa\s*(>=|>)\s*(\d+)/g)) {
    const val = Number(m[2]);
    const needed = m[1] === '>' ? val + 1 : val;
    if (needed > minAlignRank) minAlignRank = needed;
  }
  if (minAlignRank > 0) add('alignment', `Align. rang ${minAlignRank}+`);

  // Abonnement requis
  if (/\bPZ=1\b/.test(criterion)) add('subscriber', 'Abonné');

  // Métier requis
  if (/\bPJ[=>]/.test(criterion)) add('job', 'Métier requis');

  // Succès requis
  if (/\bOA=\d+/.test(criterion)) add('achievement', 'Succès requis');

  return badges;
}
