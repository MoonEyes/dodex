import React, { useEffect, useState } from 'react';
import { CalendarCheck2, RotateCcw } from 'lucide-react';
import { CheckCircle2, Circle, Coins } from './DofusGlyphs';
import { CoordChip } from './CoordChip';

interface DailyTask {
  id: string;
  title: string;
  zone: string;
  reward: string;
  x: number;
  y: number;
}

export const DAILY_TASKS: DailyTask[] = [
  { id: 'almanax', title: 'Offrande Almanax (Dolmanax)', zone: 'Sanctuaire', reward: 'XP + Kamas + Almaton', x: -4, y: -24 },
  { id: 'chasse', title: 'Chasse au Trésor journalière', zone: 'Malle aux Trésors', reward: 'XP + Coffre du jour (Kamatons)', x: -25, y: -36 },
  { id: 'frigost', title: 'Quêtes Journalières Frigost', zone: 'Bourgade', reward: 'Kamaglaces + XP', x: -78, y: -41 },
  { id: 'pandala', title: 'Rituels Quotidiens Pandala', zone: 'Pandala', reward: 'Galets + Ressources', x: 20, y: -29 },
  { id: 'sufokia', title: 'Mission Abysses de Sufokia', zone: 'Sufokia', reward: 'Kamas + XP', x: 13, y: 26 },
  { id: 'koli', title: 'Victoire Kolizéum du Jour', zone: 'Kolizéum', reward: 'Kolizétons', x: -13, y: -29 },
];

interface DailiesTrackerProps {
  profileId: string;
  onTravel: (x: number, y: number, label?: string) => void;
}

export const DailiesTracker: React.FC<DailiesTrackerProps> = ({ profileId, onTravel }) => {
  const today = new Date().toISOString().slice(0, 10);
  const storageKey = `dodex_dailies_${profileId}_${today}`;

  const [doneIds, setDoneIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      setDoneIds(JSON.parse(localStorage.getItem(storageKey) || '[]'));
    } catch {
      setDoneIds([]);
    }
  }, [storageKey]);

  const toggle = (id: string) => {
    setDoneIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      localStorage.setItem(storageKey, JSON.stringify(next));
      return next;
    });
  };

  const resetAll = () => {
    setDoneIds([]);
    localStorage.setItem(storageKey, '[]');
  };

  const pct = Math.round((doneIds.length / DAILY_TASKS.length) * 100);

  return (
    <div className="dofus-panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <CalendarCheck2 size={15} style={{ color: 'var(--kg-accent)' }} />
          <span className="font-dofus" style={{ fontSize: 14, color: '#fff' }}>
            Routine & Quêtes Journalières ({doneIds.length}/{DAILY_TASKS.length})
          </span>
          <span className="dofus-badge dofus-badge-gold tabular-nums">{pct}%</span>
        </div>
        {doneIds.length > 0 && (
          <button type="button" className="dofus-btn" style={{ padding: '3px 8px', fontSize: 10 }} onClick={resetAll}>
            <RotateCcw size={10} /> Réinitialiser
          </button>
        )}
      </div>

      <div className="dofus-progress-track" style={{ height: 5 }}>
        <div className="dofus-progress-fill shimmer-bar" style={{ width: `${pct}%` }} />
      </div>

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
};
