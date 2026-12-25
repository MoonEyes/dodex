import { useEffect, useMemo, useState } from 'react';
import { MetaStuff, requiredLevel } from '../data/metaStuffs';
import { fetchItemSetsBatch, fetchItemsBatch } from '../services/dofusdb';
import { BuildStats, computeBuildStats, elementNote, investFor } from './buildStats';

export type StuffStats = BuildStats & { note?: string };

/** Stats réelles des stuffs donnés. `null` pendant le chargement ou si DofusDB ne répond pas. */
export function useStuffStats(stuffs: MetaStuff[]): { stats: Map<string, StuffStats> | null; failed: boolean } {
  const key = stuffs.map((s) => s.id).join(',');
  const [result, setResult] = useState<{ key: string; stats: Map<string, StuffStats> | null }>({ key: '', stats: null });

  useEffect(() => {
    let mounted = true;
    (async () => {
      const ids = stuffs.flatMap((s) => [...s.items, ...s.dofusSlots].map((i) => i.dofusdbId));
      const details = await fetchItemsBatch(ids);
      // Un seul objet manquant fausserait les totaux : mieux vaut ne rien afficher.
      if (ids.some((id) => !details.has(id))) throw new Error('objets manquants');
      const setIds = [...details.values()].map((d) => d.itemSetId).filter((id) => id > 0);
      const sets = await fetchItemSetsBatch(setIds);
      if (setIds.some((id) => !sets.has(id))) throw new Error('panoplies manquantes');
      const stats = new Map(stuffs.map((s): [string, StuffStats] => [s.id, {
        ...computeBuildStats(
          { level: requiredLevel(s), items: s.items, dofus: s.dofusSlots, parcho: true, investElement: investFor(s, details) },
          details, sets,
        ),
        note: elementNote(s, details),
      }]));
      if (mounted) setResult({ key, stats });
    })().catch(() => { if (mounted) setResult({ key, stats: null }); });
    return () => { mounted = false; };
  }, [key]);

  return useMemo(() => ({
    stats: result.key === key ? result.stats : null,
    failed: result.key === key && !result.stats,
  }), [result, key]);
}
