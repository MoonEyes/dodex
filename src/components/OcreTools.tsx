import React, { useState } from 'react';
import type { OcreMonsterEntry } from '../services/dofusdb';
import { type OcreCounts, missingBeforeStep, setCount, soulStonesFor } from '../services/ocre';
import { OcreQuickEntry } from './OcreQuickEntry';
import { PasteList } from './PasteList';
import { UndoBar } from './UndoBar';
import { countChanges, pushUndo, revertCounts } from '../services/undo';

interface OcreToolsProps {
  monsters: OcreMonsterEntry[];
  profileId: string;
  /** Monstres affichés par les filtres, base du calcul des pierres d'âme. */
  shown: OcreMonsterEntry[];
  counts: OcreCounts;
  setCounts: (change: (previous: OcreCounts) => OcreCounts) => void;
}

const PANEL: React.CSSProperties = { padding: 12, display: 'flex', flexDirection: 'column', gap: 8 };
const TITLE: React.CSSProperties = { fontSize: 12.5, color: '#fff' };

export const OcreTools: React.FC<OcreToolsProps> = ({ profileId, monsters, shown, counts, setCounts }) => {
  const [step, setStep] = useState(0);
  const steps = [...new Set(monsters.map((m) => m.stepNumber))].sort((a, b) => a - b);
  const before = step ? missingBeforeStep(monsters, counts, step) : [];
  const stones = soulStonesFor(shown.filter((m) => !counts[m.id]));
  /** Applique un gros changement et garde de quoi l'annuler. */
  const apply = (label: (n: number) => string, change: (previous: OcreCounts) => OcreCounts) => {
    const changes = countChanges(counts, change(counts));
    setCounts(change);
    if (changes.length) pushUndo(profileId, { kind: 'ocre', label: label(changes.length), changes });
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 10, alignItems: 'start' }}>
      <UndoBar
        profileId={profileId}
        kind="ocre"
        onUndo={(e) => { if (e.kind === 'ocre') setCounts((prev) => revertCounts(prev, e.changes)); }}
      />
      <section className="dofus-panel" style={PANEL}>
        <strong style={TITLE}>Saisie rapide</strong>
        <OcreQuickEntry monsters={monsters} counts={counts} setCounts={setCounts} />
      </section>

      <section className="dofus-panel" style={PANEL}>
        <label htmlFor="ocre-step" style={TITLE}><strong>J'en suis à l'étape</strong></label>
        <select id="ocre-step" className="dofus-input" value={step} onChange={(e) => setStep(Number(e.target.value))}>
          <option value={0}>Choisir…</option>
          {steps.map((s) => <option key={s} value={s}>Étape {s}</option>)}
        </select>
        <button
          type="button"
          className="dofus-btn dofus-btn-primary"
          disabled={!before.length}
          onClick={() => {
            apply(
              (n) => `${n} monstre${n > 1 ? 's' : ''} coché${n > 1 ? 's' : ''} avant l'étape ${step}.`,
              (prev) => before.reduce((acc, m) => (acc[m.id] ? acc : setCount(acc, m.id, 1)), prev)
            );
            setStep(0);
          }}
        >
          {step && !before.length ? 'Étapes précédentes déjà validées' : `Valider les étapes d'avant${before.length ? ` (${before.length} monstres)` : ''}`}
        </button>
      </section>

      <section className="dofus-panel" style={PANEL}>
        <strong style={TITLE}>Coller ma liste</strong>
        <PasteList
          label="Liste de monstres à coller"
          placeholder={'Un monstre par ligne :\nArabord la Cruche, 2'}
          catalog={monsters.map((m) => [m.id, m.name] as const)}
          onApply={(found, replace) => {
            const change = (prev: OcreCounts) => found.reduce((acc, f) => setCount(acc, f.id, replace ? f.qty : (acc[f.id] || 0) + f.qty), prev);
            if (replace) apply((n) => `${n} quantité${n > 1 ? 's' : ''} de monstres remplacée${n > 1 ? 's' : ''}.`, change);
            else setCounts(change);
          }}
        />
      </section>

      <section className="dofus-panel" style={PANEL}>
        <strong style={TITLE}>Pierres d'âme à prévoir</strong>
        {stones.length ? (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, fontSize: 11.5, color: 'var(--kg-text-muted)' }}>
            {stones.map((s) => (
              <li key={s.name} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}>
                <span>{s.name} (niv. {s.maxLevel} max)</span>
                <strong className="tabular-nums" style={{ color: '#fff' }}>{s.qty}</strong>
              </li>
            ))}
          </ul>
        ) : (
          <p style={{ fontSize: 11.5, color: 'var(--kg-text-muted)' }}>Aucun monstre manquant dans la liste affichée.</p>
        )}
        <p style={{ fontSize: 10.5, color: 'var(--kg-text-dim)' }}>Une pierre par monstre manquant affiché. Prévois plus grand si le groupe contient un monstre de plus haut niveau.</p>
      </section>
    </div>
  );
};
