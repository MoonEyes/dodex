import type { DofusRoadmap } from '../types/dofus';

/** Quêtes déjà faites : pour chaque guide choisi, toutes celles jusqu'à la dernière finie, comprise. */
export function questsDoneUpTo(guides: DofusRoadmap[], lastDone: Record<string, number>): number[] {
  const ids = guides.flatMap((guide) => {
    const quests = guide.phases.flatMap((phase) => phase.quests).map((quest) => quest.dofusdbId);
    return quests.slice(0, quests.indexOf(lastDone[guide.id]) + 1);
  });
  return [...new Set(ids)];
}
