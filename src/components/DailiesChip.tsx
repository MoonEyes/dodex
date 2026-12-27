import React, { useEffect, useState } from 'react';
import { CalendarCheck2 } from 'lucide-react';
import { DAILY_TASKS } from './DailiesTracker';

/** Rappel discret des quotidiennes restantes (même stockage que l'onglet Quotidiennes). Rien à afficher une fois tout fait. */
export const DailiesChip: React.FC<{ profileId: string }> = ({ profileId }) => {
  const read = () => {
    const key = `dodex_dailies_${profileId}_${new Date().toISOString().slice(0, 10)}`;
    try {
      return JSON.parse(localStorage.getItem(key) || '[]') as string[];
    } catch {
      return [];
    }
  };
  const [done, setDone] = useState<string[]>(read);
  useEffect(() => {
    setDone(read());
    const refresh = () => setDone(read());
    const timer = window.setInterval(refresh, 20000);
    window.addEventListener('storage', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('storage', refresh);
    };
  }, [profileId]);
  const left = DAILY_TASKS.filter((t) => !done.includes(t.id));
  if (!left.length) return null;
  return (
    <span className="hud-dailies" title={'Quotidiennes à faire :\n' + left.map((t) => '• ' + t.title).join('\n')}>
      <CalendarCheck2 size={10} />
      {left.length}
    </span>
  );
};
