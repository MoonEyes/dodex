import type { GanymedeStep } from '../services/ganymede';

export interface GanymedePosition {
  x: number;
  y: number;
  world: string;
  /** Monde des Douze : le seul où nos Zaaps ont un sens. */
  mainWorld: boolean;
}

const WORLD_LABEL: Record<string, string> = {
  Douze: 'Monde des Douze',
  Canopee: 'Canopée',
  Ereboria: 'Éréboria',
  Xelorium: 'Xélorium',
  Misere: 'Misère',
  Epave: 'Épave',
  'Maitre Corbac': 'Maître Corbac',
  'Canaux Mephitiques': 'Canaux méphitiques',
  'Egouts Brakmar': 'Égouts de Brâkmar',
};

export const ganymedeWorldLabel = (map: string): string => WORLD_LABEL[map] || map;

/**
 * Position d'une étape. Comme dans l'application Ganymède, seule l'absence de carte veut dire
 * « pas de position » : [0,0] est un vrai lieu, et /travel sert aussi dans les autres mondes.
 */
export function ganymedePosition(step: Pick<GanymedeStep, 'map' | 'pos_x' | 'pos_y'> | null | undefined): GanymedePosition | null {
  const map = step?.map?.trim();
  if (!step || !map || map.toLowerCase() === 'nomap') return null;
  if (!Number.isFinite(step.pos_x) || !Number.isFinite(step.pos_y)) return null;
  return { x: step.pos_x, y: step.pos_y, world: ganymedeWorldLabel(map), mainWorld: map.toLowerCase() === 'douze' };
}

const attribute = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`, 'i'))?.[1];

/**
 * Les blocs de quête ne portent que le numéro interne de Ganymède ; les étiquettes de quête du même
 * guide donnent, elles, ce numéro et celui de DofusDB. On relie les deux.
 */
export function ganymedeQuestIds(steps: Pick<GanymedeStep, 'web_text'>[]): Map<number, number> {
  const ids = new Map<number, number>();
  for (const step of steps) {
    for (const [tag] of (step.web_text || '').matchAll(/<span\b[^>]*\bdata-type="custom-tag"[^>]*>/gi)) {
      if (attribute(tag, 'type') !== 'quest') continue;
      const own = Number(attribute(tag, 'id'));
      const dofusdb = Number(attribute(tag, 'dofusdbid'));
      if (own > 0 && dofusdb > 0) ids.set(own, dofusdb);
    }
  }
  return ids;
}

/** Quêtes (numéros DofusDB) que l'étape termine. */
export function questsEndedBy(step: Pick<GanymedeStep, 'web_text'>, ids: Map<number, number>): number[] {
  const ended = new Set<number>();
  for (const [tag] of (step.web_text || '').matchAll(/<div\b[^>]*\bdata-type="quest-block"[^>]*>/gi)) {
    if (attribute(tag, 'status') !== 'end') continue;
    const id = ids.get(Number(attribute(tag, 'questid')));
    if (id) ended.add(id);
  }
  return [...ended];
}
