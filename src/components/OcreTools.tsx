import React, { useState } from 'react';
import type { OcreCountsSetter } from '../hooks/useOcreCounts';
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
  setCounts: OcreCountsSetter;
  canUseCounts?: boolean;
}

const PANEL: React.CSSProperties = { padding: 12, display: 'flex', flexDirection: 'column', gap: 8 };
const TITLE: React.CSSProperties = { fontSize: 12.5, color: '#fff' };

export const OcreTools: React.FC<OcreToolsProps> = ({ profileId, monsters, shown, counts, setCounts, canUseCounts = true }) => {
  const [step, setStep] = useState(0);
  const [traceError, setTraceError] = useState(false);
  const steps = [...new Set(monsters.map((m) => m.stepNumber))].sort((a, b) => a - b);
  const before = step ? missingBeforeStep(monsters, counts, step) : [];
  const stones = soulStonesFor(shown.filter((m) => !counts[m.id]));
  /** Applique un gros changement et garde de quoi l'annuler. */
  const apply = (label: (n: number) => string, change: (previous: OcreCounts) => OcreCounts) => {
    const result = setCounts(change);
    if (!result.ok) return false;
    const changes = countChanges(result.before, result.after);
    setTraceError(false);
    if (changes.length) {
      try { pushUndo(profileId, { kind: 'ocre', label: label(changes.length), changes }); }
      catch { setTraceError(true); }
    }
    return true;
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 10, alignItems: 'start' }}>
      {traceError && <p role="status">Quantités enregistrées, trace d’annulation indisponible.</p>}
      {canUseCounts && <UndoBar
        profileId={profileId}
        kind="ocre"
        onUndo={(e) => { if (e.kind === 'ocre') setCounts((prev) => revertCounts(prev, e.changes)); }}
      />}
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
            const applied = apply(
              (n) => `${n} monstre${n > 1 ? 's' : ''} coché${n > 1 ? 's' : ''} avant l'étape ${step}.`,
              // Le bouton valide les étapes d’avant, pas une liste figée de manquants.
              (prev) => missingBeforeStep(monsters, prev, step).reduce((acc, m) => setCount(acc, m.id, 1), prev)
            );
            if (applied) setStep(0);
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
            if (replace) return apply((n) => `${n} quantité${n > 1 ? 's' : ''} de monstres remplacée${n > 1 ? 's' : ''}.`, change);
            return setCounts(change).ok;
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
