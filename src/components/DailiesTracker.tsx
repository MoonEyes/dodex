import React, { useLayoutEffect, useRef, useState } from 'react';
import { CalendarCheck2, RotateCcw } from 'lucide-react';
import { CheckCircle2, Circle, Coins } from './DofusGlyphs';
import { CoordChip } from './CoordChip';

import { DAILY_TASKS, useDailies, updateDailies, type DailyId } from '../services/dailies';
export { DAILY_TASKS } from '../services/dailies';

interface DailiesTrackerProps {
  profileId: string;
  onTravel: (x: number, y: number, label?: string) => void;
}

export const DailiesTracker: React.FC<DailiesTrackerProps> = (props) =>
  <DailiesForProfile key={props.profileId} {...props} />;

function DailiesForProfile({ profileId, onTravel }: DailiesTrackerProps) {
  const snapshot = useDailies(profileId);
  const { doneIds, status } = snapshot;
  // Une ancienne fonction de clic n'agit plus après un changement de vue,
  // de personnage ou un démontage. Le jour au moment du geste reste la clé.
  const visible = useRef<typeof snapshot | null>(null);
  useLayoutEffect(() => {
    visible.current = snapshot;
    return () => { if (visible.current === snapshot) visible.current = null; };
  }, [snapshot]);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const remember = (result: ReturnType<typeof updateDailies>) => {
    setFailure(result.ok ? null : { key: result.key, message: result.message ?? 'Modification non enregistrée.' });
  };
  const toggle = (id: DailyId) => {
    if (status !== 'ok' || visible.current !== snapshot) return;
    remember(updateDailies(profileId, { kind: 'toggle', id, checked: !doneIds.includes(id) }));
  };
  const resetAll = () => {
    if (visible.current === snapshot) remember(updateDailies(profileId, { kind: 'reset', observed: snapshot }));
  };
  const pct = Math.round((doneIds.length / DAILY_TASKS.length) * 100);
  const verified = status === 'ok';

  return (
    <div className="dofus-panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <CalendarCheck2 size={15} style={{ color: 'var(--kg-accent)' }} />
          <span className="font-dofus" style={{ fontSize: 14, color: '#fff' }}>
            Routine & Quêtes Journalières ({verified ? doneIds.length : '—'}/{DAILY_TASKS.length})
          </span>
          <span className="dofus-badge dofus-badge-gold tabular-nums">{verified ? `${pct}%` : '—'}</span>
        </div>
        {((verified && doneIds.length > 0) || status === 'invalid') && (
          <button type="button" className="dofus-btn" style={{ padding: '3px 8px', fontSize: 10 }} onClick={resetAll}>
            <RotateCcw size={10} /> {status === 'invalid' ? 'Réinitialiser le suivi invalide' : 'Réinitialiser'}
          </button>
        )}
      </div>

      {status === 'invalid' && <p role="alert">Suivi invalide : rien ne sera écrasé sans réinitialisation explicite.</p>}
      {status === 'unavailable' && <p role="status">Suivi non vérifié : stockage indisponible.</p>}
      {failure?.key === snapshot.key && <p role="alert">{failure.message}</p>}
      {verified && <div className="dofus-progress-track" style={{ height: 5 }}>
        <div className="dofus-progress-fill shimmer-bar" style={{ width: `${pct}%` }} />
      </div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(245px, 1fr))', gap: 7 }}>
        {DAILY_TASKS.map((t) => {
          const done = doneIds.includes(t.id);
          return (
            <div
              key={t.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '7px 9px',
                borderRadius: 9,
                background: done ? 'rgba(34,197,94,0.08)' : 'rgba(0,0,0,0.42)',
                border: done ? '1px solid rgba(34,197,94,0.32)' : '1px solid rgba(255,255,255,0.065)',
                opacity: done ? 0.72 : 1,
                transition: 'all 0.15s ease',
              }}
            >
              <button
                type="button"
                onClick={() => toggle(t.id)}
                disabled={!verified}
                aria-pressed={verified ? done : undefined}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  minWidth: 0,
                  flex: 1,
                  textAlign: 'left',
                }}
              >
                {done ? (
                  <CheckCircle2 size={14} style={{ color: '#4ade80', flexShrink: 0 }} />
                ) : (
                  <Circle size={14} style={{ color: 'var(--kg-text-dim)', flexShrink: 0 }} />
                )}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: '#fff', textDecoration: done ? 'line-through' : 'none', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {t.title}
                  </div>
                  <div style={{ fontSize: 9.5, color: 'var(--kg-text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Coins size={9} style={{ color: 'var(--kg-secondary)' }} /> {t.reward}
                  </div>
                </div>
              </button>
              <CoordChip x={t.x} y={t.y} label={t.zone} onTravel={onTravel} compact />
            </div>
          );
        })}
      </div>
    </div>
  );
}
