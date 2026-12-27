import React, { useEffect, useMemo, useState } from 'react';
import { CharacterProfile, DofusRoadmap } from '../types/dofus';
import {
  type ActivityData, type ActivityRow, type AnswerKind, type CompanionMemory, type Mood, type Suggestion, type TasteName,
  currentActivity, forgetHard, itemsFor, loadMemory, readiness, saveMemory, setAsideAsHard, suggest,
} from '../services/companion';
import { addItemsToShoppingList } from '../services/shoppingList';
import { CoordChip } from './CoordChip';
import './NowCard.css';

interface NowCardProps {
  profile: CharacterProfile;
  activeRoadmap: DofusRoadmap;
  onOpenQuest: (questId: number) => void;
  onToggleQuest: (questId: number) => void;
  onTravel: (x: number, y: number, label?: string) => void;
}

const TIMES: [minutes: number, label: string][] = [[15, '15 min'], [30, '30 min'], [60, '1 h'], [0, 'Plus']];
const MOOD_LABELS: [mood: Mood, label: string][] = [
  ['dofus', 'Avancer mon guide'], ['xp', 'Monter de niveau'], ['kamas', 'Gagner des kamas'], ['calme', 'Jouer tranquille'],
];
const WHY: Record<TasteName, string> = {
  near: 'utile à ton guide', xp: 'bonne expérience', kamas: 'bon gain de kamas', calm: 'tranquille', level: 'proche de ton niveau',
  fight: 'du combat', talk: 'de l’histoire', explore: 'de l’exploration', bring: 'des objets à rapporter', dungeon: 'un donjon',
  group: 'à faire en groupe', long: 'une longue quête', fits: 'remplit bien ton temps', unlocks: 'débloque d’autres quêtes',
};

function contents(q: ActivityRow): string {
  const parts: [number, string, string][] = [
    [q[7], 'personnage à voir', 'personnages à voir'], [q[8], 'objet à rapporter', 'objets à rapporter'],
    [q[9], 'combat', 'combats'], [q[10], 'lieu à découvrir', 'lieux à découvrir'],
  ];
  return parts.filter(([n]) => n > 0).map(([n, one, many]) => `${n} ${n > 1 ? many : one}`).join(' · ') || `${q[11]} objectif${q[11] > 1 ? 's' : ''}`;
}

/** « Que faire maintenant ? » : trois activités choisies par un modèle qui apprend des réponses du joueur. */
export const NowCard: React.FC<NowCardProps> = ({ profile, activeRoadmap, onOpenQuest, onToggleQuest, onTravel }) => {
  const [data, setData] = useState<ActivityData | null>(null);
  const [failed, setFailed] = useState(false);
  const [memory, setMemory] = useState<CompanionMemory>(() => loadMemory(profile.id));
  const [listed, setListed] = useState<number[]>([]);

  useEffect(() => {
    let mounted = true;
    import('../data/questActivities.json')
      .then((m) => mounted && setData(m.default as unknown as ActivityData))
      .catch(() => mounted && setFailed(true));
    return () => { mounted = false; };
  }, []);

  const change = (patch: Partial<CompanionMemory>) => {
    const next = { ...memory, ...patch };
    setMemory(next);
    saveMemory(profile.id, next);
  };

  const goalQuestIds = useMemo(() => activeRoadmap.phases.flatMap((p) => p.quests.map((q) => q.dofusdbId)), [activeRoadmap]);
  const suggestions = useMemo(() => (data ? suggest({
    data, goalQuestIds, answers: memory.answers, situation: { minutes: memory.minutes, mood: memory.mood },
    player: { level: profile.level, classId: profile.classId, completedQuestIds: profile.completedQuestIds },
  }) : []), [data, goalQuestIds, memory, profile.level, profile.classId, profile.completedQuestIds]);

  const chosen = currentActivity(memory.answers, profile.completedQuestIds);
  const current = chosen && data?.quests.find((q) => q[0] === chosen.id);

  const reply = (quest: ActivityRow, answer: AnswerKind, moment: { near: boolean; unsure: boolean }) => {
    change({ answers: [...memory.answers, {
      id: quest[0], at: Date.now(), answer, level: profile.level, minutes: memory.minutes, mood: memory.mood, near: moment.near, unsure: moment.unsure,
    }] });
    if (answer === 'go') onOpenQuest(quest[0]);
    if (answer === 'done') onToggleQuest(quest[0]);
  };

  const tooHard = data ? setAsideAsHard(memory.answers, profile.level).flatMap((id) => data.quests.filter((q) => q[0] === id && !profile.completedQuestIds.includes(id))) : [];

  if (failed) return null;

  const card = (quest: ActivityRow, extra: { near: boolean; unsure: boolean; suggestion?: Suggestion }) => {
    const items = itemsFor(quest, data!, profile.ownedItems);
    const { missing, check } = readiness(items);
    const under = quest[3] - profile.level;
    return (
      <article key={quest[0]} className="now-quest">
        <header>
          <strong className="font-dofus">{quest[1]}</strong>
          <small>{data!.zones[quest[2]]} · niv. {quest[3]} · {quest[6] ? '' : 'environ '}{quest[5] >= 120 ? `${Math.round(quest[5] / 60)} h` : `${quest[5]} min`}</small>
        </header>
        {!!extra.suggestion?.why.length && (
          <p className="now-why">Pourquoi : {extra.suggestion.why.map((w) => WHY[w.name] + (w.learned ? ' (appris de tes réponses)' : '')).join(', ')}</p>
        )}
        <ul className="now-ready" aria-label="Prêt ou pas ?">
          <li data-ok={under <= 0}>{under <= 0 ? 'Niveau suffisant' : `${under} niveau${under > 1 ? 'x' : ''} sous le niveau conseillé`}</li>
          {extra.unsure
            ? <li data-ok={false}>Condition à vérifier en jeu (alignement, objet, métier…)</li>
            : <li data-ok>Quêtes préalables faites</li>}
          {missing.length > 0 && (
            <li data-ok={false}>
              À prévoir : {missing.slice(0, 3).map((i) => `${i.need} × ${i.name}`).join(', ')}{missing.length > 3 ? ` et ${missing.length - 3} autres` : ''}
            </li>
          )}
          {check.length > 0 && (
            <li data-ok={false}>
              Quantité à vérifier : {check.slice(0, 3).map((i) => `${i.qty} × ${i.name}`).join(', ')}{check.length > 3 ? ` et ${check.length - 3} autres` : ''}
            </li>
          )}
          {items.length > 0 && !missing.length && !check.length && <li data-ok>Objets prêts</li>}
          {!!quest[13] && <li data-ok={false}>À faire en groupe</li>}
        </ul>
        <p className="now-how">{contents(quest)}</p>
        <div className="now-links">
          {quest[16] && <CoordChip x={quest[16][0]} y={quest[16][1]} label="Départ" onTravel={onTravel} />}
          {missing.length > 0 && (
            <button
              type="button" className="dofus-btn" disabled={listed.includes(quest[0])}
              onClick={() => {
                addItemsToShoppingList(profile.id, missing.map((i) => ({ itemId: i.id, name: i.name, qty: i.need })), quest[1]);
                setListed([...listed, quest[0]]);
              }}
            >
              {listed.includes(quest[0]) ? 'Dans la liste de courses' : 'Ajouter aux courses'}
            </button>
          )}
        </div>
        <div className="now-answers">
          {extra.suggestion
            ? <button type="button" className="dofus-btn dofus-btn-primary" onClick={() => reply(quest, 'go', extra)}>J’y vais</button>
            : <button type="button" className="dofus-btn dofus-btn-primary" onClick={() => onOpenQuest(quest[0])}>Comment faire</button>}
          <button type="button" className="dofus-btn" onClick={(e) => { if (e.detail < 2) reply(quest, 'done', extra); }}>Fait</button>
          <button type="button" className="dofus-btn" onClick={() => reply(quest, 'later', extra)}>Pas maintenant</button>
          <button type="button" className="dofus-btn" onClick={() => reply(quest, 'hard', extra)}>Trop dur</button>
        </div>
      </article>
    );
  };

  return (
    <section className="dofus-panel now-card" aria-label="Que faire maintenant ?">
      <div className="now-head">
        <h2 className="font-dofus">{current ? 'En cours' : 'Que faire maintenant ?'}</h2>
        {!current && (
          <>
            <div role="group" aria-label="Mon temps">
              {TIMES.map(([minutes, label]) => (
                <button key={minutes} type="button" className="now-chip" aria-pressed={memory.minutes === minutes} onClick={() => change({ minutes })}>{label}</button>
              ))}
            </div>
            <div role="group" aria-label="Mon envie">
              {MOOD_LABELS.map(([mood, label]) => (
                <button key={mood} type="button" className="now-chip" aria-pressed={memory.mood === mood} onClick={() => change({ mood })}>{label}</button>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="now-list">
        {!data && <p className="now-empty">Recherche des quêtes possibles…</p>}
        {current
          ? card(current, { near: chosen.near, unsure: chosen.unsure })
          : suggestions.map((s) => card(s.quest, { near: s.near, unsure: s.unsure, suggestion: s }))}
        {data && !current && !suggestions.length && <p className="now-empty">Rien ne tient dans ce temps. Essaie une durée plus longue.</p>}
      </div>
      {!current && tooHard.length > 0 && (
        <details className="now-note">
          <summary>{tooHard.length > 1 ? `${tooHard.length} quêtes écartées` : '1 quête écartée'} : « Trop dur »</summary>
          {tooHard.map((q) => (
            <p key={q[0]}>
              {q[1]} (niv. {q[3]})
              <button type="button" aria-label={`Reproposer ${q[1]}`} onClick={() => change({ answers: forgetHard(memory.answers, q[0]) })}>Reproposer</button>
            </p>
          ))}
        </details>
      )}
      {!current && data && (
        <p className="now-note">
          {memory.answers.length ? `${memory.answers.length} réponse${memory.answers.length > 1 ? 's' : ''} prise${memory.answers.length > 1 ? 's' : ''} en compte. ` : 'Réponds pour que les propositions te ressemblent. '}
          Tout reste sur ce PC. « Environ » : durée estimée.
          {memory.answers.length > 0 && <button type="button" onClick={() => window.confirm('Oublier toutes tes réponses ? Les propositions repartiront de zéro.') && change({ answers: [] })}>Oublier mes réponses</button>}
        </p>
      )}
    </section>
  );
};
