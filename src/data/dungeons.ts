import facts from './dungeonFacts.json';

/**
 * Tous les donjons à boss du jeu. Les faits viennent de DofusDB (`npm run build:dungeons`) ;
 * la mécanique des combats se lit en direct, voir services/dungeonGuide.ts.
 */
export interface DungeonBoss {
  id: string;
  dungeonId: number;
  name: string;
  dungeonName: string;
  level: number;
  zone: string;
  imgUrl: string;
  bossIds: number[];
  keyItemId?: number;
  /** Absente quand le donjon est dans une dimension ou une zone à part : les coordonnées y mèneraient ailleurs. */
  entrance?: { x: number; y: number; label: string };
  /** Page de guide Dofus pour les Noobs. */
  page?: string;
  achievements: { id: string; name: string; tip: string; points: number }[];
}

export const DUNGEON_BOSSES: DungeonBoss[] = facts;

const byId = new Map(DUNGEON_BOSSES.flatMap((b) => [[b.id, b], [`live:${b.dungeonId}`, b]] as [string, DungeonBoss][]));

/** Retrouve un donjon par son identifiant, y compris ceux des anciennes versions (« live:12 »). */
export const findDungeon = (id?: string | null): DungeonBoss | undefined => (id ? byId.get(id) : undefined);

const flat = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/[’‘]/g, "'").toLowerCase();

const searchable = DUNGEON_BOSSES.map((b) => ({ boss: b, text: flat(`${b.name} ${b.dungeonName} ${b.zone}`) }));

export function searchDungeons(query: string): DungeonBoss[] {
  const words = flat(query).split(/\s+/).filter(Boolean);
  const whole = words.join(' ');
  // Le boss qui porte ce nom passe avant les donjons qui le contiennent seulement.
  const rank = (b: DungeonBoss) => (flat(b.name) === whole ? 0 : flat(b.name).includes(whole) ? 1 : 2);
  return searchable.filter((s) => words.every((w) => s.text.includes(w))).map((s) => s.boss).sort((a, b) => rank(a) - rank(b));
}

const mentions = DUNGEON_BOSSES
  .filter((b) => !b.dungeonName.endsWith('(Aventure)'))
  .flatMap((b) => [...b.name.split(', '), b.dungeonName].map((n) => ({ boss: b, name: flat(n) })))
  .filter((m) => m.name.length >= 5)
  .sort((a, b) => b.name.length - a.name.length);

/** Le donjon dont un texte cite le boss ou le nom, en mots entiers ; le nom le plus long gagne. */
export function dungeonIn(text: string): DungeonBoss | undefined {
  const hay = ` ${flat(text).replace(/[^a-z0-9']+/g, ' ')} `;
  return mentions.find((m) => hay.includes(` ${m.name.replace(/[^a-z0-9']+/g, ' ')} `))?.boss;
}

const OLD_BOSSES: Record<string, string> = {
  croc: 'crocabulia', har: 'comte-harebourg', dant: 'dantinea', meno: 'capitaine-meno', kout: 'koutoulou', ily: 'ilyzaelle',
  sol: 'solar', beth: 'bethel', serv: 'servitude', gue: 'guerre', tot: 'minotot', moon: 'moon', mis: 'misere', kab: 'kabahal',
  rdv: 'reine-des-voleurs', cm: 'chene-mou', rm: 'royalmouth', dc: 'dragon-cochon', wa: 'wa-wabbit', br: 'bouftou-royal',
};
const OLD_CHALLENGES: Record<string, string> = {
  duo: 'Duo', blitz: 'Blitzkrieg', hardi: 'Hardi', statue: 'Statue', versatile: 'Versatile', premier: 'Premier',
  dernier: 'Dernier', liberte: 'Liberté', collant: 'Collant',
};

/** Avant la 2.13, vingt boss avaient leurs propres identifiants de succès : rend celui du vrai succès quand il existe. */
export function currentAchievementId(id: string): string {
  const [boss, challenge] = id.split('-');
  const real = findDungeon(OLD_BOSSES[boss])?.achievements.find((a) => a.name.endsWith(`(${OLD_CHALLENGES[challenge]})`));
  return real?.id ?? id;
}
