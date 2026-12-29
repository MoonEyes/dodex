import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { CharacterProfile, PersonalGoal } from '../types/dofus';
import type { ProfilePatch } from '../hooks/useAppState';
import { goalProgress } from '../services/goals';
import { pushUndo, revertGoal } from '../services/undo';
import { UndoBar } from './UndoBar';

interface GoalsPanelProps {
  profile: CharacterProfile;
  update: (patch: ProfilePatch) => boolean;
}

const CATEGORIES = ['Quêtes', 'Donjons', 'Équipement', 'Métiers', 'Kamas', 'Autre'];
const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export const GoalsPanel: React.FC<GoalsPanelProps> = ({ profile, update }) => {
  const goals = profile.goals ?? [];
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const save = (change: (current: PersonalGoal[]) => PersonalGoal[] | null) => update(current => {
    const next = change(current.goals ?? []);
    return next === null ? null : { goals: next };
  });
  const edit = (id: string, change: (g: PersonalGoal) => PersonalGoal | null) => save(current => {
    const target = current.find(g => g.id === id);
    if (!target) return null;
    const next = change(target);
    return next === null ? null : current.map(g => g.id === id ? next : g);
  });

  const remove = (goal: PersonalGoal) => {
    let removed: { goal: PersonalGoal; index: number } | null = null;
    const saved = save(current => {
      const index = current.findIndex(g => g.id === goal.id);
      if (index < 0 || JSON.stringify(current[index]) !== JSON.stringify(goal)) return null;
      removed = { goal: current[index], index };
      return current.filter(g => g.id !== goal.id);
    });
    if (saved && removed) {
      const entry: { goal: PersonalGoal; index: number } = removed;
      pushUndo(profile.id, { kind: 'goal', label: `Objectif « ${entry.goal.title} » supprimé.`, ...entry });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <UndoBar profileId={profile.id} kind="goal" onUndo={(e) => { if (e.kind === 'goal') save(current => revertGoal(current, e.goal, e.index)); }} />
      <form
        className="pg-tools"
        style={{ justifyContent: 'flex-start' }}
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          const goal = { id: newId(), title: title.trim(), category, steps: [] };
          if (save(current => [...current, goal])) setTitle('');
        }}
      >
        <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Nouvel objectif, par exemple « Stuff niveau 150 »" aria-label="Nouvel objectif" style={{ flex: 1, minWidth: 200 }} />
        <select value={category} aria-label="Catégorie" onChange={(e) => setCategory(e.target.value)}>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <button type="submit" className="dofus-btn dofus-btn-primary" disabled={!title.trim()}><Plus size={13} /> Créer</button>
      </form>

      {goals.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
          {goalProgress(goals).map((c) => (
            <div key={c.category} style={{ minWidth: 140, flex: '1 1 140px' }}>
              <strong style={{ fontSize: 11.5 }}>{c.category} · {c.percent}%</strong>
              <div className="pg-meter"><i style={{ width: `${c.percent}%` }} /></div>
            </div>
          ))}
        </div>
      )}
      {!goals.length && <p className="pg-empty">Crée un objectif, puis découpe-le en petites étapes à cocher.</p>}

      <div className="pg-cards">
        {goals.map((g) => (
          <article key={g.id}>
            <small>{g.category} · {g.steps.filter((s) => s.done).length} / {g.steps.length}</small>
            <h3>{g.title}</h3>
            {g.steps.map((s) => (
              <label key={s.id} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, padding: '3px 0', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={s.done}
                  onChange={() => edit(g.id, x => x.steps.some(y => y.id === s.id)
                    ? { ...x, steps: x.steps.map(y => y.id === s.id ? { ...y, done: !s.done } : y) }
                    : null)}
                />
                <span style={{ textDecoration: s.done ? 'line-through' : 'none' }}>{s.text}</span>
              </label>
            ))}
            <form
              style={{ display: 'flex', gap: 6, marginTop: 8 }}
              onSubmit={(e) => {
                e.preventDefault();
                const text = (drafts[g.id] ?? '').trim();
                if (!text) return;
                const step = { id: newId(), text, done: false };
                if (edit(g.id, x => ({ ...x, steps: [...x.steps, step] }))) setDrafts(d => ({ ...d, [g.id]: '' }));
              }}
            >
              <input className="dofus-input" maxLength={160} aria-label={`Nouvelle étape de ${g.title}`} placeholder="Ajouter une étape" value={drafts[g.id] ?? ''} onChange={(e) => setDrafts((d) => ({ ...d, [g.id]: e.target.value }))} />
              <button type="submit" className="dofus-btn-icon" aria-label="Ajouter l'étape"><Plus size={13} /></button>
              <button type="button" className="dofus-btn-icon" aria-label={`Supprimer ${g.title}`} onClick={() => remove(g)}><Trash2 size={13} /></button>
            </form>
          </article>
        ))}
      </div>
    </div>
  );
};
