import { DofusSlotItem, getExoSpec, MetaStuff, StuffItem } from '../data/metaStuffs';
import type { LiveItemDetail, LiveItemSet } from '../services/dofusdb';

export type InvestElement = 'vit' | 'str' | 'int' | 'cha' | 'agi';

export interface BuildInput {
  level: number;
  items: Array<StuffItem | undefined>;
  dofus: Array<DofusSlotItem | undefined>;
  parcho: boolean;
  investElement: InvestElement;
}

export interface ActiveSetBonus {
  set: LiveItemSet;
  count: number;
  total: number;
  bonus: { stats: string[]; numericStats: Record<number, number> };
}

export function activeBonuses(
  items: Array<StuffItem | undefined>,
  details: Map<number, LiveItemDetail>,
  sets: Map<number, LiveItemSet>,
): ActiveSetBonus[] {
  const counts = new Map<number, number>();
  const seen = new Set<number>();
  for (const it of items) {
    if (!it || seen.has(it.dofusdbId)) continue;
    seen.add(it.dofusdbId);
    const setId = details.get(it.dofusdbId)?.itemSetId ?? 0;
    if (setId > 0) counts.set(setId, (counts.get(setId) || 0) + 1);
  }
  const list: ActiveSetBonus[] = [];
  counts.forEach((count, setId) => {
    const set = sets.get(setId);
    const bonus = set?.bonusesByCount[count];
    if (count >= 2 && set && bonus && (bonus.stats.length || Object.keys(bonus.numericStats).length)) {
      list.push({ set, count, total: Math.max(count, set.itemIds.length), bonus });
    }
  });
  return list;
}

/**
 * Stats d'un équipement à partir des objets réels : base du perso, parchemins (100), points investis,
 * objets (jet maximum), Dofus/trophées, forgemagie exotique et bonus de panoplie.
 * Identifiants DofusDB : 123 = % sorts, 120 = % distance, 125 = % mêlée.
 */
const CONDITION_NAMES: Record<string, string> = {
  P: 'PA', M: 'PM', S: 'Force', I: 'Intelligence', C: 'Chance', A: 'Agilité', W: 'Sagesse', V: 'Vitalité',
};

/**
 * Parties non remplies d'une condition DofusDB simple (« CS>249 », « CP<12&CM<6 », « CS>399|CI>399 »).
 * Les autres conditions (quête, alignement, parenthèses) ne sont pas jugées.
 */
export function unmetConditions(expression: string, have: Record<string, number>): string[] {
  const either = expression.includes('|');
  if (either && expression.includes('&')) return [];
  const parts = expression.split(either ? '|' : '&').map((part) => {
    const match = part.match(/^C([PMSICAWV])([<>])(\d+)$/);
    if (!match) return null;
    const [, stat, sign, value] = match;
    const met = sign === '<' ? have[stat] < Number(value) : have[stat] > Number(value);
    const text = `${sign === '<' ? 'moins' : 'plus'} de ${value} ${CONDITION_NAMES[stat]}`;
    return { met, text };
  });
  const known = parts.filter((p): p is { met: boolean; text: string } => !!p);
  if (either) {
    return known.length === parts.length && known.every((p) => !p.met) ? [known.map((p) => p.text).join(' ou ')] : [];
  }
  return known.filter((p) => !p.met).map((p) => p.text);
}

/** Points de caractéristique nécessaires pour investir `value` dans Force, Intelligence, Chance ou Agilité. */
const pointCost = (value: number) => [0, 100, 200, 300].reduce((sum, from) => sum + Math.max(0, value - from), 0);

export function computeBuildStats(build: BuildInput, details: Map<number, LiveItemDetail>, sets: Map<number, LiveItemSet>) {
  const lvl = Math.min(200, Math.max(1, build.level));
  const parcho = build.parcho ? 100 : 0;
  const totals: Record<number, number> = {
    1: lvl >= 100 ? 7 : 6, 23: 3, 11: 55 + (lvl - 1) * 5,
    10: parcho, 15: parcho, 13: parcho, 14: parcho, 12: parcho, 48: 100,
  };
  const add = (stats: Record<number, number>) => {
    for (const [k, v] of Object.entries(stats)) totals[Number(k)] = (totals[Number(k)] || 0) + v;
  };
  const get = (id: number) => totals[id] || 0;

  const investBonus = Math.min(300, Math.floor(lvl * 1.5));
  if (build.investElement === 'vit') add({ 11: lvl * 5 });
  else {
    const stat = { str: 10, int: 15, cha: 13, agi: 14 }[build.investElement];
    add({ [stat]: investBonus });
    add({ 11: Math.max(0, lvl * 5 - investBonus * 2) });
  }

  for (const it of build.items) {
    if (!it) continue;
    const det = details.get(it.dofusdbId);
    if (det) add(det.numericStats);
    const exo = getExoSpec(it.exo);
    // Pas d'exo PA/PM/PO sur un objet qui donne déjà cette stat.
    if (exo && !Object.keys(exo.statEffects).some((k) => ['1', '23', '19'].includes(k) && (det?.numericStats[Number(k)] || 0) > 0)) {
      add(exo.statEffects);
    }
  }
  for (const d of build.dofus) {
    const det = d && details.get(d.dofusdbId);
    if (det) add(det.numericStats);
  }
  const bonuses = activeBonuses(build.items, details, sets);
  bonuses.forEach((b) => add(b.bonus.numericStats));

  // Une condition « plus de 299 Force » se remplit avec des points de caractéristique : on les prend
  // sur la vitalité tant qu'il en reste, et on le dit.
  const worn = [...build.items, ...build.dofus].map((it) => (it ? details.get(it.dofusdbId) : undefined));
  const invested: Record<number, number> = build.investElement === 'vit' ? {} : { [{ str: 10, int: 15, cha: 13, agi: 14 }[build.investElement]]: investBonus };
  let spare = build.investElement === 'vit' ? lvl * 5 : Math.max(0, lvl * 5 - investBonus * 2);
  const points: string[] = [];
  for (const det of worn) {
    const conditions = det?.conditions;
    if (!det || !conditions || (conditions.includes('|') && conditions.includes('&'))) continue;
    const either = conditions.includes('|');
    const options = conditions.split(either ? '|' : '&').flatMap((part) => {
      const match = part.match(/^C([SICAW])>(\d+)$/);
      if (!match) return [];
      const stat = { S: 10, I: 15, C: 13, A: 14, W: 12 }[match[1] as 'S']!;
      const deficit = Number(match[2]) + 1 - get(stat);
      const before = invested[stat] || 0;
      // La sagesse coûte 3 points ; les autres 1, puis 2, 3, 4 par tranche de 100.
      const cost = stat === 12 ? deficit * 3 : pointCost(before + deficit) - pointCost(before);
      return [{ stat, deficit, cost, name: CONDITION_NAMES[match[1]] }];
    });
    if (either && options.some((o) => o.deficit <= 0)) continue;
    const needed = either ? options.sort((a, b) => a.cost - b.cost).slice(0, 1) : options.filter((o) => o.deficit > 0);
    for (const option of needed) {
      if (option.cost > spare) continue;
      spare -= option.cost;
      invested[option.stat] = (invested[option.stat] || 0) + option.deficit;
      add({ [option.stat]: option.deficit, 11: -option.cost });
      points.push(`${option.cost} en ${option.name} (${det.name})`);
    }
  }

  // Conditions des objets (« PA < 12 », « Force > 249 ») : si elles ne sont pas remplies, le jeu désactive l'objet.
  const have: Record<string, number> = {
    P: Math.min(12, get(1)), M: Math.min(6, get(23)), S: get(10), I: get(15), C: get(13), A: get(14), W: get(12), V: get(11),
  };
  const warnings: string[] = [];
  for (const it of [...build.items, ...build.dofus]) {
    const det = it && details.get(it.dofusdbId);
    const missing = det?.conditions ? unmetConditions(det.conditions, have) : [];
    if (det && missing.length) warnings.push(`${det.name} exige ${missing.join(' et ')}`);
  }

  return {
    points,
    warnings,
    pa: Math.min(12, get(1)),
    pm: Math.min(6, get(23)),
    po: Math.min(6, get(19)),
    crit: get(18),
    vit: get(11),
    puiss: get(25),
    str: get(10),
    int: get(15),
    cha: get(13),
    agi: get(14),
    doCrit: get(86),
    doSort: get(123),
    doDist: get(120),
    doMelee: get(125),
    sag: get(12),
    pp: get(48) + Math.floor(get(13) / 10),
    soin: get(49),
    tacle: get(79) + Math.floor(get(14) / 10),
    fuite: get(78) + Math.floor(get(14) / 10),
    resNeutre: Math.min(50, get(37)),
    resTerre: Math.min(50, get(33)),
    resFeu: Math.min(50, get(34)),
    resEau: Math.min(50, get(35)),
    resAir: Math.min(50, get(36)),
    activeSetNames: bonuses.map((b) => `${b.set.name} (${b.count})`),
  };
}

export type BuildStats = ReturnType<typeof computeBuildStats>;

/** Élément dans lequel investir : celui du stuff, sinon la stat la plus présente sur ses objets. */
export function investFor(stuff: MetaStuff, details: Map<number, LiveItemDetail>): InvestElement {
  if (stuff.element.includes('Terre')) return 'str';
  if (stuff.element.includes('Feu')) return 'int';
  if (stuff.element.includes('Eau')) return 'cha';
  if (stuff.element.includes('Air')) return 'agi';
  if (stuff.element.includes('Tank')) return 'vit';
  const sum = (id: number) => stuff.items.reduce((n, it) => n + (details.get(it.dofusdbId)?.numericStats[id] || 0), 0);
  const ranked: Array<[InvestElement, number]> = [['str', sum(10)], ['int', sum(15)], ['cha', sum(13)], ['agi', sum(14)]];
  return ranked.sort((a, b) => b[1] - a[1])[0][0];
}

/** Signale un stuff dont l'étiquette (« Terre », « Air »…) est contredite par ce que donnent ses objets. */
export function elementNote(stuff: MetaStuff, details: Map<number, LiveItemDetail>): string | undefined {
  const names: Record<number, string> = { 10: 'Force', 15: 'Intelligence', 13: 'Chance', 14: 'Agilité' };
  const label = [['Terre', 10], ['Feu', 15], ['Eau', 13], ['Air', 14]].find(([word]) => stuff.element.includes(word as string));
  if (!label) return undefined;
  const sum = (id: number) => stuff.items.reduce((n, it) => n + (details.get(it.dofusdbId)?.numericStats[id] || 0), 0);
  const [top] = [10, 15, 13, 14].sort((a, b) => sum(b) - sum(a));
  const own = label[1] as number;
  if (sum(own) * 2 >= sum(top)) return undefined;
  return `Annoncé ${label[0]}, mais les objets donnent surtout de la stat ${names[top]} (${sum(top)}, contre ${sum(own)} en ${names[own]}).`;
}
