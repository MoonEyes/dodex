import React from 'react';
import type { DofusRoadmap } from '../types/dofus';

interface GuideProgressPickerProps {
  guides: DofusRoadmap[];
  lastDone: Record<string, number>;
  doneCount: number;
  onChange: (lastDone: Record<string, number>) => void;
}

/** « Où en es-tu ? » : la dernière quête finie de chaque guide, facultatif. */
export const GuideProgressPicker: React.FC<GuideProgressPickerProps> = ({ guides, lastDone, doneCount, onChange }) => {
  const pick = (guideId: string, value: string) => {
    const next = { ...lastDone };
    if (value) next[guideId] = Number(value);
    else delete next[guideId];
    onChange(next);
  };

  return (
    <details>
      <summary style={{ fontSize: 12.5, fontWeight: 700, color: '#fff', cursor: 'pointer' }}>
        Où en es-tu ? <span style={{ fontWeight: 500, color: 'var(--kg-text-muted)' }}>(facultatif)</span>
      </summary>
      <p style={{ fontSize: 11, color: 'var(--kg-text-muted)', margin: '4px 0 8px' }}>
        Choisis la dernière quête finie de chaque guide : les précédentes seront cochées avec elle.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 8 }}>
        {guides.map((guide) => {
          const quests = guide.phases.flatMap((phase) => phase.quests);
          return (
            <label key={guide.id} style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, fontSize: 11, fontWeight: 600, color: '#d7d5e2' }}>
              {guide.name}
              <select
                className="dofus-input"
                value={lastDone[guide.id] ?? ''}
                onChange={(e) => pick(guide.id, e.target.value)}
              >
                <option value="">Pas commencé</option>
                {quests.map((quest, i) => (
                  <option key={quest.id} value={quest.dofusdbId}>
                    {i === quests.length - 1 ? 'Terminé' : `Jusqu'à « ${quest.name} »`}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
      </div>
      <p role="status" style={{ fontSize: 11, fontWeight: 700, color: '#34d399', marginTop: 8 }}>
        {doneCount === 0 ? 'Aucune quête cochée' : doneCount === 1 ? '1 quête sera cochée' : `${doneCount} quêtes seront cochées`}
      </p>
    </details>
  );
};
