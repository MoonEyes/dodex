import React from 'react';
import { BookOpen, ExternalLink } from 'lucide-react';
import { Loader2 } from './DofusGlyphs';
import { DungeonBoss } from '../data/dungeons';
import { DungeonGuide } from '../types/dofus';
import './DungeonTactics.css';

const ORDER = { principle: 0, boss: 1, strategy: 2, spells: 3, success: 4 };

/** Mécanique du combat et stratégie, telles que la page de guide les donne. */
export function DungeonTactics({ boss, guide, loading, compact }: {
  boss: DungeonBoss;
  guide: DungeonGuide | null;
  loading: boolean;
  compact?: boolean;
}) {
  const url = guide?.url ?? (boss.page ? `https://www.dofuspourlesnoobs.com/${boss.page}.html` : null);
  const sections = (guide?.sections ?? []).filter((s) => s.kind !== 'success').sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
  return (
    <section className={`boss-guide${compact ? ' boss-guide-compact' : ''}`} aria-label="Mécanique du combat">
      <header>
        <strong><BookOpen size={compact ? 11 : 14} /> Mécanique et stratégie</strong>
        {url && (
          <button type="button" onClick={() => (window.krosmoAPI ? window.krosmoAPI.openExternal(url) : window.open(url, '_blank'))}>
            Dofus pour les Noobs <ExternalLink size={10} />
          </button>
        )}
      </header>
      {loading ? (
        <p role="status"><Loader2 size={12} style={{ animation: 'spin 1s linear infinite' }} /> Lecture du guide…</p>
      ) : sections.length ? (<>
        {!boss.entrance && guide?.access && <p>{guide.access}</p>}
        {sections.map((s, i) => (
          <details key={boss.id + s.title + i} open={i === 0}>
            <summary>{s.title}</summary>
            <ul>{s.lines.map((line, k) => <li key={k}>{line}</li>)}</ul>
          </details>
        ))}
      </>) : (
        <p>Guide indisponible pour l’instant. Vérifie ta connexion ou ouvre la page.</p>
      )}
    </section>
  );
}
