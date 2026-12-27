import { ChatMessage, Coord, DofusRoadmap, LiveQuestDetail } from '../types/dofus';
import { DUNGEON_BOSSES, DungeonBoss, dungeonIn } from '../data/dungeons';
import { DOFUS_ROADMAPS } from '../data/roadmaps';
import { rewardText, WANTED_MONSTERS, WantedMonster } from '../data/wantedAndJobs';
import { DOFUS_ZAAPS, findNearestZaap } from '../data/zaaps';
import { fetchDungeonLiveDetail, fetchQuestById, searchQuests } from './dofusdb';
import { achievementAdvice, fetchDungeonGuide } from './dungeonGuide';
import { fetchDplnGuide } from './dplnGuide';
import type { AiContext } from './aiAssistant';

/** Un paquet de faits vérifiables que l'Oracle peut citer. */
export interface Fact {
  title: string;
  lines: string[];
  source?: { label: string; url: string };
}

const flat = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const plain = (text: string) => text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const cites = (question: string, name: string) => ` ${flat(question)} `.includes(` ${flat(name)} `);

/** Incarnam, Krosmoz, tutoriel et dimensions divines : leurs positions recouvrent celles d'une autre région. */
const APART_CATEGORIES = new Set([19, 23, 24, 34, 35, 36, 38]);

function place(coord?: Coord, apart = false): string {
  if (!coord) return '';
  if (apart) return `[${coord.x},${coord.y}]`;
  const { zaap, distance } = findNearestZaap(coord.x, coord.y);
  if (!distance) return `[${coord.x},${coord.y}] (au Zaap ${zaap.name})`;
  return `[${coord.x},${coord.y}] (Zaap le plus proche : ${zaap.name} [${zaap.x},${zaap.y}], ${distance} cartes)`;
}

async function dungeonFact(boss: DungeonBoss, question: string): Promise<Fact> {
  const [live, guide] = await Promise.all([fetchDungeonLiveDetail(boss).catch(() => null), fetchDungeonGuide(boss)]);
  const lines = [
    `Boss : ${boss.name}. Niveau ${boss.level}. Zone : ${boss.zone}.`,
    boss.entrance ? `Entrée du donjon : ${place(boss.entrance)}` : 'Entrée : dans une zone à part, sans position sur la carte du monde.',
  ];
  if (guide?.access) lines.push(`Accès : ${guide.access}`);
  if (live?.keyItem) lines.push(`Clé : ${live.keyItem.name}`);
  for (const b of live?.bosses ?? []) {
    const hp = b.hp ? `${b.hp[0] === b.hp[1] ? b.hp[0] : `${b.hp[0]} à ${b.hp[1]}`} PV, ` : '';
    const res: [string, number][] = [['Neutre', b.resNeutral], ['Terre', b.resEarth], ['Feu', b.resFire], ['Eau', b.resWater], ['Air', b.resAir]];
    const low = Math.min(...res.map(([, v]) => v));
    lines.push(
      `${b.name} : ${hp}${b.ap} PA, ${b.mp} PM. Résistances : ${res.map(([n, v]) => `${n} ${v} %`).join(', ')}. ` +
      `Élément conseillé pour le frapper : ${res.filter(([, v]) => v === low).map(([n]) => n).join(' ou ')} (${low} %).`
    );
  }
  const q = flat(question);
  for (const a of boss.achievements) {
    const challenge = flat(/\(([^)]+)\)$/.exec(a.name)?.[1] || '');
    if (/\bsucces\b/.test(q) || (challenge && ` ${q} `.includes(` ${challenge} `))) {
      lines.push(`Succès « ${a.name} » (${a.points} points) : ${a.tip}`);
      if (challenge && ` ${q} `.includes(` ${challenge} `)) lines.push(...achievementAdvice(guide, a.name).map((l) => `- ${l}`));
    }
  }
  const order = ['principle', 'strategy', 'spells', 'boss'];
  const sections = (guide?.sections ?? []).filter((s) => order.includes(s.kind)).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  for (const s of sections) lines.push(`${s.title} :`, ...s.lines.map((l) => `- ${l}`));
  return { title: `Donjon « ${boss.dungeonName} »`, lines, source: guide ? { label: 'Dofus pour les Noobs', url: guide.url } : undefined };
}

async function questFact(quest: LiveQuestDetail): Promise<Fact> {
  const guide = await fetchDplnGuide(quest.name).catch(() => null);
  const apart = APART_CATEGORIES.has(quest.categoryId);
  const lines = [`Niveau ${quest.levelMin}.${quest.categoryName ? ` Catégorie : ${quest.categoryName}.` : ''}`];
  if (guide?.startPos) lines.push(`Départ de la quête : ${place(guide.startPos, apart)}`);
  if (guide?.prereqsText) lines.push(`Prérequis : ${plain(guide.prereqsText)}`);
  if (guide?.prepLines.length) lines.push('À prévoir :', ...guide.prepLines.map((l) => `- ${plain(l)}`));
  if (guide?.steps.length) {
    lines.push('Déroulement :', ...guide.steps.map((s) => `- ${plain(s.detail || s.title)}`));
    return { title: `Quête « ${quest.name} »`, lines, source: { label: 'Dofus pour les Noobs', url: guide.url } };
  }
  quest.steps.forEach((step, index) => {
    if (quest.steps.length > 1) lines.push(`Étape ${index + 1} : ${plain(step.name)}`);
    step.objectives.forEach((o) => {
      const position = typeof o.posX === 'number' && typeof o.posY === 'number' ? { x: o.posX, y: o.posY } : undefined;
      const items = o.items?.map((i) => `${i.qty}× ${i.name}`).join(', ');
      lines.push(`- ${plain(o.text)}${o.npcName ? ` (PNJ : ${o.npcName})` : ''}${items ? ` (objets : ${items})` : ''}${position ? ` : ${place(position, apart)}` : ''}`);
    });
  });
  return { title: `Quête « ${quest.name} »`, lines, source: { label: 'DofusDB', url: `https://dofusdb.fr/fr/database/quest/${quest.id}` } };
}

function roadmapFact(roadmap: DofusRoadmap): Fact {
  const lines = [`Niveau ${roadmap.level}. ${roadmap.bonusText}`, ...roadmap.prerequisites.map((p) => `Prérequis : ${p}`), ...roadmap.globalOptimizationTips.slice(0, 4).map((t) => `Conseil : ${t}`)];
  roadmap.phases.forEach((phase) => {
    lines.push(`Phase : ${phase.title}`);
    phase.quests.forEach((q) => {
      const start = q.steps[0]?.coords?.[0];
      lines.push(`- ${q.name} (niveau ${q.level}, ${q.zone})${start ? ` : ${place(start)}` : ''}`);
    });
  });
  return { title: `Guide « ${roadmap.name} »`, lines };
}

const wantedLine = (w: WantedMonster) =>
  `- ${w.name}, niveau ${w.level}, ${w.region}${w.subarea ? ` (${w.subarea})` : ''}${w.spawnCoord ? ` ${place(w.spawnCoord)}` : ''}, récompense : ${rewardText(w) || 'inconnue'}`;

/** La quête nommée dans la question, cherchée dans DofusDB ; le nom entier doit y figurer. */
async function namedQuest(question: string): Promise<LiveQuestDetail | null> {
  const name = /[«"“]\s*([^»"”]{4,})\s*[»"”]/.exec(question)?.[1] || /qu[êe]tes?\s+(.{4,})/i.exec(question)?.[1];
  const query = name?.replace(/[?!.]+\s*$/, '').trim();
  if (!query) return null;
  const { quests } = await searchQuests({ query, limit: 20 });
  const match = quests.filter((q) => cites(question, q.name)).sort((a, b) => b.name.length - a.name.length)[0];
  return match ? fetchQuestById(match.id) : null;
}

async function factsIn(question: string, ctx: AiContext): Promise<Fact[]> {
  const q = flat(question);
  const facts: Fact[] = [];

  for (const [, x, y] of question.matchAll(/\[?\s*(-?\d{1,3})\s*[,;]\s*(-?\d{1,3})\s*\]?/g)) {
    const { zaap, distance } = findNearestZaap(Number(x), Number(y));
    facts.push({ title: 'Trajet', lines: [`Zaap le plus proche de [${x},${y}] : ${zaap.name} [${zaap.x},${zaap.y}], ${distance ? `à ${distance} cartes` : 'sur place'}.`] });
  }
  const zaap = /\bzaap/.test(q) && DOFUS_ZAAPS.find((z) => cites(question, z.name) || cites(question, z.name.split(' — ')[0]));
  if (zaap) facts.push({ title: `Zaap ${zaap.name}`, lines: [`[${zaap.x},${zaap.y}], ${zaap.region}`] });

  const quest = await namedQuest(question).catch(() => null);
  if (quest) facts.push(await questFact(quest));

  const boss = quest ? undefined : dungeonIn(question);
  if (boss) facts.push(await dungeonFact(boss, question));

  const roadmap = quest || boss ? undefined : DOFUS_ROADMAPS.find((r) => cites(question, r.name) || (/\bdofus\b/.test(q) && cites(question, r.name.replace(/^Dofus (des |du |de |la )?/i, ''))));
  if (roadmap) facts.push(roadmapFact(roadmap));

  const wanted = WANTED_MONSTERS.filter((w) => cites(question, w.name));
  if (wanted.length) facts.push({ title: 'Avis de recherche', lines: wanted.map(wantedLine) });
  else if (/\bavis\b|\brecherches?\b.*\bmilice|\bavitons?\b/.test(q)) {
    const value = (w: WantedMonster) => w.rewards.reduce((sum, r) => sum + (r.name === 'Aviton' ? r.count : 0), 0);
    const list = WANTED_MONSTERS.filter((w) => w.level <= ctx.profile.level).sort((a, b) => value(b) - value(a)).slice(0, 10);
    facts.push({ title: `Avis de recherche les plus rentables jusqu’au niveau ${ctx.profile.level}`, lines: list.map(wantedLine) });
  }

  const level = Number(/\b(?:niveau|niv|lvl)\s*(\d{1,3})\b/.exec(q)?.[1]) || ctx.profile.level;
  if (!boss && /\bdonjons?\b|\bboss\b/.test(q)) {
    const near = [...DUNGEON_BOSSES].filter((b) => b.level <= level).sort((a, b) => b.level - a.level).slice(0, 12);
    facts.push({ title: `Donjons jusqu’au niveau ${level}`, lines: near.map((b) => `- ${b.dungeonName} (${b.name}), niveau ${b.level}, ${b.zone}${b.entrance ? ` [${b.entrance.x},${b.entrance.y}]` : ''}`) });
  }
  if (!roadmap && /\bdofus\b/.test(q) && /\bordre\b|\bcommencer\b|\bpremiers?\b|\btous les\b/.test(q)) {
    facts.push({ title: 'Les Dofus classés par niveau', lines: [...DOFUS_ROADMAPS].sort((a, b) => a.level - b.level).map((r) => `- ${r.name}, niveau ${r.level} : ${r.bonusText}`) });
  }
  return facts;
}

/** Rassemble ce que DODEX sait sur la question ; à défaut, sur la question d'avant, puis sur ce qui est ouvert. */
export async function gatherFacts(question: string, history: ChatMessage[], ctx: AiContext): Promise<Fact[]> {
  let facts = await factsIn(question, ctx);
  // « Et en duo ? », « comment battre ce boss ? » : la question continue la précédente.
  if (!facts.length && /^\s*(et|il|elle|quel(le)?s? (est|sont) (son|sa|ses))\b|\b(ce|cette|ces|son|sa|ses|lui) /i.test(question)) {
    const previous = [...history].reverse().find((m) => m.role === 'user');
    if (previous) facts = await factsIn(`${previous.content} ${question}`, ctx);
  }
  if (ctx.activeQuest && !facts.some((f) => f.title.includes(ctx.activeQuest!.name))) facts.push(await questFact(ctx.activeQuest));
  else if (ctx.activeRoadmap && !facts.length) facts.push(roadmapFact(ctx.activeRoadmap));
  return facts;
}

/** Garde des lignes entières dans la limite donnée. */
export function factsText(facts: Fact[], limit: number): string {
  const kept: string[] = [];
  let size = 0;
  for (const line of facts.flatMap((f) => [`## ${f.title}`, ...f.lines])) {
    size += line.length + 1;
    if (size > limit) {
      kept.push('(suite non transmise)');
      break;
    }
    kept.push(line);
  }
  return kept.join('\n');
}

const COORD = /\[\s*(-?\d{1,3})\s*,\s*(-?\d{1,3})\s*\]/g;

/** Une position absente des données et de la question a pu être inventée : elle n'est plus cliquable et le dit. */
export function markUnknownCoords(answer: string, known: string): string {
  const seen = new Set([...known.matchAll(/(-?\d{1,3})\s*[,;]\s*(-?\d{1,3})/g)].map(([, x, y]) => `${Number(x)},${Number(y)}`));
  return answer.replace(COORD, (text, x, y) => (seen.has(`${Number(x)},${Number(y)}`) ? text : `${x} / ${y} (position non vérifiée)`));
}
