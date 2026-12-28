import React, { useState } from 'react';
import { normalize } from '../services/captureImport';
import type { OcreMonsterEntry } from '../services/dofusdb';
import type { OcreCountsSetter } from '../hooks/useOcreCounts';
import { type OcreCounts, setCount, suggestMonsters } from '../services/ocre';

interface OcreQuickEntryProps {
  monsters: OcreMonsterEntry[];
  counts: OcreCounts;
  setCounts: OcreCountsSetter;
}

/** Début du nom puis Entrée pour ajouter, Maj + Entrée pour retirer. */
export const OcreQuickEntry: React.FC<OcreQuickEntryProps> = ({ monsters, counts, setCounts }) => {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const [last, setLast] = useState('');
  const suggestions = suggestMonsters(monsters, query, normalize);

  const change = (m: OcreMonsterEntry | undefined, delta: number) => {
    if (!m) return;
    const result = setCounts((prev) => setCount(prev, m.id, (prev[m.id] || 0) + delta));
    if (!result.ok) {
      // Même texte et même sélection : le joueur peut réessayer sans tout ressaisir.
      setLast(result.message);
      return;
    }
    const before = result.before[m.id] || 0;
    const after = result.after[m.id] || 0;
    setLast(`${before === after ? 'Quantité inchangée' : delta > 0 ? 'Ajouté' : 'Retiré'} : ${m.name} (${after})`);
    setQuery('');
    setIndex(0);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <input
        type="text"
        className="dofus-input"
        role="combobox"
        aria-label="Saisie rapide d'un monstre"
        aria-expanded={suggestions.length > 0}
        aria-controls="ocre-quick-list"
        aria-activedescendant={suggestions[index] ? `ocre-quick-${suggestions[index].id}` : undefined}
        placeholder="Début du nom, puis Entrée"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setIndex(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            change(suggestions[index], e.shiftKey ? -1 : 1);
          } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && suggestions.length) {
            e.preventDefault();
            setIndex((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + suggestions.length) % suggestions.length);
          }
        }}
      />
      <div id="ocre-quick-list" role="listbox" aria-label="Monstres proposés" style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        {suggestions.map((m, i) => (
          <button
            key={m.id}
            id={`ocre-quick-${m.id}`}
            type="button"
            role="option"
            aria-selected={i === index}
            className="dofus-btn"
            style={{ justifyContent: 'space-between', fontSize: 11.5, borderColor: i === index ? 'var(--kg-accent)' : undefined }}
            onClick={(e) => change(m, e.shiftKey ? -1 : 1)}
          >
            <span>{m.name}</span>
            <span className="tabular-nums">Ét. {m.stepNumber} · ×{counts[m.id] || 0}</span>
          </button>
        ))}
      </div>
      <p role="status" style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>{last || 'Entrée ajoute, Maj + Entrée retire.'}</p>
    </div>
  );
};
