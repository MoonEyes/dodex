import React from 'react';
import { CalendarCheck2 } from 'lucide-react';
import { DAILY_TASKS, useDailies } from '../services/dailies';

/** Rappel discret des quotidiennes restantes (même stockage que l'onglet Quotidiennes). Rien à afficher une fois tout fait. */
export const DailiesChip: React.FC<{ profileId: string }> = ({ profileId }) => {
  const { doneIds: done, status } = useDailies(profileId);
  if (status !== 'ok') {
    return (
      <span className="hud-dailies" title="Quotidiennes : état non vérifié">
        <CalendarCheck2 size={10} /> ?
      </span>
    );
  }
  const left = DAILY_TASKS.filter((t) => !done.includes(t.id));
  if (!left.length) return null;
  return (
    <span className="hud-dailies" title={'Quotidiennes à faire :\n' + left.map((t) => '• ' + t.title).join('\n')}>
      <CalendarCheck2 size={10} />
      {left.length}
    </span>
  );
};
