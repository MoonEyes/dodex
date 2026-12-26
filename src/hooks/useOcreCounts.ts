import { useEffect, useState } from 'react';
import { type OcreMonsterEntry, fetchOcreMonsters } from '../services/dofusdb';
import type { OcreCounts } from '../services/ocre';

function read(key: string): OcreCounts {
  try {
    return JSON.parse(localStorage.getItem(key) || '{}') || {};
  } catch {
    return {};
  }
}

/** Archimonstres et gardiens possédés par personnage, partagés entre la page Ocre et le HUD. */
export function useOcreCounts(profileId: string) {
  const key = `dodex_ocre_counts_${profileId}`;
  const [state, setState] = useState(() => ({ key, counts: read(key) }));
  // Au changement de personnage, relire avant tout affichage pour ne jamais mélanger deux suivis
  const current = state.key === key ? state : { key, counts: read(key) };
  if (current !== state) setState(current);

  // Le HUD est une autre fenêtre : sans cette relecture, chacune effacerait les comptes de l'autre
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) setState({ key, counts: read(key) });
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key]);

  const setCounts = (change: (previous: OcreCounts) => OcreCounts) =>
    setState((s) => {
      const counts = change(s.key === key ? s.counts : read(key));
      try {
        localStorage.setItem(key, JSON.stringify(counts));
      } catch {
        // stockage plein : le suivi reste affiché
      }
      return { key, counts };
    });

  return { counts: current.counts, setCounts };
}

export function useOcreMonsters() {
  const [monsters, setMonsters] = useState<OcreMonsterEntry[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let mounted = true;
    fetchOcreMonsters()
      .then((list) => { if (mounted) setMonsters(list); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);
  return { monsters, loading };
}
