import { useEffect, useState } from 'react';
import { DungeonBoss } from '../data/dungeons';
import { DungeonGuide } from '../types/dofus';

const cache = new Map<string, Promise<DungeonGuide | null>>();

/** Mécanique et stratégie d'un donjon, lues sur sa page de guide et gardées pour le hors-ligne. */
export function fetchDungeonGuide(boss: DungeonBoss): Promise<DungeonGuide | null> {
  const page = boss.page;
  if (!page) return Promise.resolve(null);
  let task = cache.get(page);
  if (!task) {
    task = (window.krosmoAPI?.fetchDungeonGuide
      ? window.krosmoAPI.fetchDungeonGuide(page)
      : fetch(`/api/dpln-guide?dungeon=${page}`).then((r) => r.json()).then((r) => r.data as DungeonGuide | null)
    ).catch(() => null);
    cache.set(page, task);
    void task.then((guide) => { if (!guide) cache.delete(page); });
  }
  return task;
}

export function useDungeonGuide(boss?: DungeonBoss): { guide: DungeonGuide | null; loading: boolean } {
  const [state, setState] = useState<{ id?: string; guide: DungeonGuide | null }>({ guide: null });
  useEffect(() => {
    if (!boss) return;
    let stale = false;
    void fetchDungeonGuide(boss).then((guide) => { if (!stale) setState({ id: boss.id, guide }); });
    return () => { stale = true; };
  }, [boss?.id]);
  const ready = state.id === boss?.id;
  return { guide: ready ? state.guide : null, loading: Boolean(boss?.page) && !ready };
}

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Conseils de la page pour un succès précis : « Crocabulia (Duo) » → section « Succès Duo ». */
export function achievementAdvice(guide: DungeonGuide | null, achievementName: string): string[] {
  const challenge = plain(/\(([^)]+)\)$/.exec(achievementName)?.[1] || '');
  if (!challenge) return [];
  return guide?.sections.find((s) => s.kind === 'success' && plain(s.title).startsWith(`succes ${challenge}`))?.lines ?? [];
}
