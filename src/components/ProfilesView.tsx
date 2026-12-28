import { FilterGroup } from './EclipseNav';
import React, { useEffect, useState } from 'react';
import { ClipboardList, Edit3, Monitor, Plus, RefreshCw, Users } from 'lucide-react';
import { Check, CheckCircle2, Circle, Sparkles, Trash2 } from './DofusGlyphs';
import { CharacterProfile, DofusWindowInfo } from '../types/dofus';
import { DOFUS_CLASSES, DOFUS_SERVERS, getClassById } from '../data/classes';
import { DOFUS_ROADMAPS } from '../data/roadmaps';
import { DofusPicker } from './DofusPicker';
import { CinematicBackdrop } from './CinematicMedia';

interface ProfilesViewProps {
  profiles: CharacterProfile[];
  activeProfile: CharacterProfile;
  dofusWindows: DofusWindowInfo[];
  onRefreshWindows: () => void;
  onSelectProfile: (id: string) => void;
  onCreateProfile: (input: {
    name: string;
    classId: number;
    gender: 'male' | 'female';
    server: string;
    level: number;
    dofusWindowTitle: string;
    activeRoadmapId: string;
    notes: string;
  }) => void;
  onUpdateProfile: (id: string, patch: Partial<CharacterProfile>) => void;
  onDeleteProfile: (id: string) => void;
  onOpenUnityCreator?: () => void;
}

export const ProfilesView: React.FC<ProfilesViewProps> = ({
  profiles,
  activeProfile,
  dofusWindows,
  onRefreshWindows,
  onSelectProfile,
  onCreateProfile,
  onUpdateProfile,
  onDeleteProfile,
  onOpenUnityCreator,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [classId, setClassId] = useState(8);
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [server, setServer] = useState(DOFUS_SERVERS[0]);
  const [level, setLevel] = useState(200);
  const [dofusWindowTitle, setDofusWindowTitle] = useState('');
  const [notes, setNotes] = useState('');

  // Personal To-Do / Journal de bord per active character
  const todoKey = `dodex_char_todos_${activeProfile.id}`;
  const [todos, setTodos] = useState<{ id: number; text: string; done: boolean }[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(todoKey) || '[]');
    } catch {
      return [];
    }
  });
  const [todoInput, setTodoInput] = useState('');

  useEffect(() => {
    try {
      setTodos(JSON.parse(localStorage.getItem(todoKey) || '[]'));
    } catch {
      setTodos([]);
    }
  }, [todoKey]);

  const saveTodos = (next: { id: number; text: string; done: boolean }[]) => {
    setTodos(next);
    localStorage.setItem(todoKey, JSON.stringify(next));
  };

  const openCreate = () => {
    setEditingId(null);
    setName('');
    setClassId(8);
    setGender('male');
    setServer(DOFUS_SERVERS[0]);
    setLevel(200);
    setDofusWindowTitle('');
    setNotes('');
    setShowForm(true);
    onRefreshWindows();
  };

  const openEdit = (p: CharacterProfile) => {
    setEditingId(p.id);
    setName(p.name);
    setClassId(p.classId);
    setGender(p.gender);
    setServer(p.server);
    setLevel(p.level);
    setDofusWindowTitle(p.dofusWindowTitle);
    setNotes(p.notes);
    setShowForm(true);
    onRefreshWindows();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editingId) {
      onUpdateProfile(editingId, {
        name: name.trim(),
        classId,
        gender,
        server,
        level: Math.max(1, Math.min(200, level)),
        dofusWindowTitle: dofusWindowTitle.trim(),
        notes,
      });
    } else {
      onCreateProfile({
        name: name.trim(),
        classId,
        gender,
        server,
        level: Math.max(1, Math.min(200, level)),
        dofusWindowTitle: dofusWindowTitle.trim(),
        activeRoadmapId: 'dofus-vulbis',
        notes,
      });
    }
    setShowForm(false);
  };

  return (
    <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 22 }}>
      {/* Open Editorial Profiles Header with Living Ceremonial Archway */}
      <div className="dodex-page-header dodex-living-banner" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, padding: '16px 18px' }}>
        <CinematicBackdrop scene="banner-profiles" fallbackImage="hero-eclipse" className="scene-profiles" embers={18} />
        <div>
          <h2 className="font-dofus" style={{ fontSize: 21, fontWeight: 800, color: '#faf9fd', display: 'flex', alignItems: 'center', gap: 9, letterSpacing: '-0.025em' }}>
            <Users size={19} style={{ color: 'var(--kg-ambient-1)' }} />
            Personnages ({profiles.length})
          </h2>
          <p style={{ fontSize: 12, color: 'var(--kg-text-muted)', marginTop: 3 }}>
            Avancée 100 % séparée par personnage (quêtes, Dofus, succès Boss, Ocre & looks Unity).
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {onOpenUnityCreator && (
            <button type="button" className="dofus-btn dofus-btn-primary" onClick={onOpenUnityCreator}>
              <Sparkles size={14} /> Créateur Unity
            </button>
          )}
          <button type="button" className={onOpenUnityCreator ? 'dofus-btn' : 'dofus-btn dofus-btn-primary'} onClick={openCreate}>
            <Plus size={14} /> Rapide
          </button>
        </div>
      </div>

      {/* Create / Edit Modal Form */}
      {showForm && (
        <form onSubmit={handleSubmit} className="dofus-panel-accent" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 13 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h3 className="font-dofus" style={{ fontSize: 15, color: 'var(--kg-accent)' }}>
              {editingId ? 'Modifier le personnage' : 'Créer un nouveau personnage'}
            </h3>
            <FilterGroup label="Genre du personnage" style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                aria-pressed={gender === 'male'} className={`dofus-btn ${gender === 'male' ? 'dofus-btn-primary' : ''}`}
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() => setGender('male')}
              >
                Masculin
              </button>
              <button
                type="button"
                aria-pressed={gender === 'female'} className={`dofus-btn ${gender === 'female' ? 'dofus-btn-primary' : ''}`}
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() => setGender('female')}
              >
                Féminin
              </button>
            </FilterGroup>
          </div>

          {/* 20 Official Dofus Classes Grid */}
          <div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--kg-text-muted)', marginBottom: 7 }}>
              Classe officielle Dofus ({getClassById(classId).name} — {getClassById(classId).roles.join(', ')})
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))', gap: 7 }}>
              {DOFUS_CLASSES.map((c) => {
                const selected = c.id === classId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setClassId(c.id)}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 4,
                      padding: '7px 4px',
                      borderRadius: 9,
                      cursor: 'pointer',
                      border: selected ? `1.5px solid ${c.color}` : '1px solid rgba(255,255,255,0.08)',
                      background: selected ? `${c.color}24` : 'rgba(0,0,0,0.34)',
                      color: selected ? '#fff' : 'var(--kg-text-muted)',
                      transition: 'all 0.14s ease',
                    }}
                  >
                    <div style={{ position: 'relative', width: 38, height: 38 }}>
                      <img
                        src={gender === 'male' ? c.maleHeadUrl : c.femaleHeadUrl}
                        alt={c.name}
                        style={{ width: 38, height: 38, borderRadius: 8, objectFit: 'cover', background: 'var(--kg-bg-base)' }}
                      />
                      <img
                        src={c.symbolUrl}
                        alt=""
                        style={{
                          position: 'absolute',
                          right: -4,
                          bottom: -4,
                          width: 18,
                          height: 18,
                          borderRadius: 999,
                          background: 'var(--kg-bg-elevated)',
                          border: `1px solid ${c.color}`,
                        }}
                      />
                    </div>
                    <span style={{ fontSize: 10.5, fontWeight: 600 }}>{c.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
            <div>
              <label style={{ fontSize: 11, color: 'var(--kg-text-muted)', display: 'block', marginBottom: 4 }}>
                Pseudo du personnage
              </label>
              <input
                type="text"
                className="dofus-input"
                placeholder="Ex: Krosmo-Iop"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div>
              <label style={{ fontSize: 11, color: 'var(--kg-text-muted)', display: 'block', marginBottom: 4 }}>
                Serveur
              </label>
              <DofusPicker
                value={server}
                options={DOFUS_SERVERS.map((s) => ({ value: s, label: s }))}
                onChange={setServer}
              />
            </div>
          </div>

          {/* Multi-account Dofus window binding */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
              <label style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>
                Fenêtre Dofus liée (optionnel — idéal pour l'auto-travel multicompte)
              </label>
              <button
                type="button"
                className="dofus-btn"
                style={{ padding: '3px 8px', fontSize: 10.5 }}
                onClick={onRefreshWindows}
              >
                <RefreshCw size={11} /> Détecter ({dofusWindows.length})
              </button>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                type="text"
                className="dofus-input"
                style={{ flex: 1 }}
                placeholder="Vide = utilise automatiquement le nom du perso ou la fenêtre Dofus active"
                value={dofusWindowTitle}
                onChange={(e) => setDofusWindowTitle(e.target.value)}
              />
              {dofusWindows.map((w) => (
                <button
                  key={w.Id}
                  type="button"
                  className="dofus-btn"
                  style={{ fontSize: 11 }}
                  onClick={() => setDofusWindowTitle(w.MainWindowTitle)}
                >
                  <Monitor size={11} /> {w.MainWindowTitle}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label style={{ fontSize: 11, color: 'var(--kg-text-muted)', display: 'block', marginBottom: 4 }}>
              Notes personnelles / Objectifs en cours
            </label>
            <input
              type="text"
              className="dofus-input"
              placeholder="Ex: Il me manque le Parangon + 12 archis Ocre..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="dofus-btn" onClick={() => setShowForm(false)}>
              Annuler
            </button>
            <button type="submit" className="dofus-btn dofus-btn-primary">
              <Check size={14} /> {editingId ? 'Enregistrer' : 'Créer le profil'}
            </button>
          </div>
        </form>
      )}

      {/* Character Profile Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: 12 }}>
        {profiles.map((p) => {
          const cls = getClassById(p.classId);
          const isActive = p.id === activeProfile.id;

          return (
            <div
              key={p.id}
              className={`${isActive ? 'dofus-panel-accent' : 'dofus-panel'} card-lift profile-card`}
              style={{
                padding: 15,
                cursor: 'pointer',
                borderColor: isActive ? cls.color : undefined,
                position: 'relative',
                overflow: 'hidden',
              }}
              onClick={() => onSelectProfile(p.id)}
            >
              <img
                src={cls.unityAvatarUrl}
                alt=""
                aria-hidden="true"
                className="profile-hero-silhouette"
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 0,
                  height: '100%',
                  width: 156,
                  objectFit: 'cover',
                  objectPosition: 'center 20%',
                  opacity: 0.16,
                  pointerEvents: 'none',
                  maskImage: 'linear-gradient(to left, rgba(0,0,0,0.9) 0%, transparent 100%)',
                  WebkitMaskImage: 'linear-gradient(to left, rgba(0,0,0,0.9) 0%, transparent 100%)',
                }}
              />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, position: 'relative', zIndex: 2 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                  <div style={{ position: 'relative' }}>
                    <img
                      src={p.gender === 'male' ? cls.maleHeadUrl : cls.femaleHeadUrl}
                      alt={cls.name}
                      style={{
                        width: 52,
                        height: 52,
                        borderRadius: 11,
                        border: `2px solid ${cls.color}`,
                        background: 'var(--kg-bg-base)',
                        boxShadow: isActive ? `0 0 16px ${cls.color}44` : 'none',
                      }}
                    />
                    <img
                      src={cls.symbolUrl}
                      alt=""
                      style={{
                        position: 'absolute',
                        right: -5,
                        bottom: -5,
                        width: 22,
                        height: 22,
                        borderRadius: 999,
                        background: 'var(--kg-bg-elevated)',
                        border: `1.5px solid ${cls.color}`,
                      }}
                    />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <h3 className="font-dofus" style={{ fontSize: 15, color: '#fff' }}>
                        {p.name}
                      </h3>
                      {isActive && <span className="dofus-badge dofus-badge-green">Actif</span>}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--kg-text-muted)', marginTop: 2 }}>
                      {cls.name} · {p.server}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--kg-accent)', marginTop: 3, fontWeight: 600, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      <span>{p.completedQuestIds.length} quêtes</span>
                      <span style={{ color: '#f472b6' }}>{(p.completedAchievements || []).length} succès</span>
                      <span style={{ color: '#fbbf24' }}>
                        {(() => {
                          try {
                            const arr = JSON.parse(localStorage.getItem(`dodex_wanted_captured_${p.id}`) || '[]');
                            return `${Array.isArray(arr) ? arr.length : 0} avis`;
                          } catch {
                            return '0 avis';
                          }
                        })()}
                      </span>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 5 }} onClick={(e) => e.stopPropagation()}>
                  <button type="button" className="dofus-btn-icon" onClick={() => openEdit(p)} title="Modifier">
                    <Edit3 size={13} />
                  </button>
                  {profiles.length > 1 && (
                    <button
                      type="button"
                      className="dofus-btn-icon"
                      onClick={() => onDeleteProfile(p.id)}
                      title="Supprimer"
                      style={{ color: '#f87171' }}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>

              {p.notes && (
                <p style={{ fontSize: 11.5, color: 'var(--kg-text-muted)', marginTop: 9, fontStyle: 'italic' }}>
                  « {p.notes} »
                </p>
              )}

              {/* Dofus Egg Trophy Shelf per character */}
              <div
                style={{
                  marginTop: 10,
                  paddingTop: 10,
                  borderTop: '1px solid rgba(255,255,255,0.06)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  flexWrap: 'wrap',
                }}
              >
                {DOFUS_ROADMAPS.map((rm) => {
                  const allQ = rm.phases.flatMap((ph) => ph.quests);
                  const done = allQ.filter((q) => p.completedQuestIds.includes(q.dofusdbId)).length;
                  const unlocked = allQ.length > 0 && done === allQ.length;
                  const inProgress = done > 0 && !unlocked;
                  return (
                    <div
                      key={rm.id}
                      className="trophy-egg-slot"
                      title={`${rm.name} : ${done}/${allQ.length} quêtes`}
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 7,
                        background: unlocked ? `color-mix(in srgb,var(--kg-accent) 17%,transparent)` : 'rgba(0,0,0,0.48)',
                        border: unlocked
                          ? `1px solid var(--kg-accent)`
                          : inProgress
                            ? '1px dashed color-mix(in srgb, var(--kg-accent) 60%, transparent)'
                            : '1px solid rgba(255,255,255,0.065)',
                        boxShadow: unlocked ? `0 0 10px color-mix(in srgb,var(--kg-accent) 22%,transparent)` : 'none',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        opacity: unlocked ? 1 : inProgress ? 0.76 : 0.28,
                      }}
                    >
                      <img src={rm.iconUrl} alt={rm.name} style={{ width: 20, height: 20, objectFit: 'contain' }} />
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* Sleek Ghost Card to add a new character cleanly */}
        <button
          type="button"
          className="profile-add-ghost"
          onClick={() => (onOpenUnityCreator ? onOpenUnityCreator() : openCreate())}
        >
          <span
            style={{
              width: 38,
              height: 38,
              borderRadius: 11,
              display: 'grid',
              placeItems: 'center',
              background: 'color-mix(in srgb, var(--kg-accent) 14%, rgba(0,0,0,0.45))',
              border: '1px solid color-mix(in srgb, var(--kg-accent) 36%, transparent)',
              color: 'var(--kg-accent)',
            }}
          >
            <Plus size={18} />
          </span>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>Nouveau personnage</div>
            <div style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 2 }}>
              Créateur Unity 3D · Avancée 100 % séparée
            </div>
          </div>
        </button>
      </div>

      {/* Personal Journal / To-Do Objectives for Active Character */}
      <div className="dodex-surface-quiet" style={{ padding: 15, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <ClipboardList size={15} style={{ color: 'var(--kg-accent)' }} />
            <span className="font-dofus" style={{ fontSize: 14.5, fontWeight: 800, color: '#fff' }}>
              Journal & Objectifs de {activeProfile.name}
            </span>
          </div>
          <span style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>
            {todos.filter((t) => t.done).length} / {todos.length} terminés
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!todoInput.trim()) return;
            saveTodos([{ id: Date.now(), text: todoInput.trim(), done: false }, ...todos]);
            setTodoInput('');
          }}
          style={{ display: 'flex', gap: 7 }}
        >
          <input
            type="text"
            className="dofus-input"
            style={{ flex: 1 }}
            placeholder="Ex: FM Exo PA Anneau Padgref, Passer Crocabulia Duo, Vendre 200 Galets…"
            value={todoInput}
            onChange={(e) => setTodoInput(e.target.value)}
          />
          <button type="submit" className="dofus-btn dofus-btn-primary">
            <Plus size={13} /> Ajouter
          </button>
        </form>

        {todos.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', paddingTop: 2 }}>
            <span style={{ fontSize: 10.5, color: 'var(--kg-text-dim)', marginRight: 2 }}>Suggestions rapides :</span>
            {[
              'Terminer le Dofus Émeraude',
              'Capturer 10 Archimonstres',
              'Passer un donjon Duo',
              'FM Exo PA / PM',
            ].map((idea) => (
              <button
                key={idea}
                type="button"
                className="dofus-btn"
                style={{ padding: '4px 9px', fontSize: 11 }}
                onClick={() => saveTodos([{ id: Date.now() + Math.random(), text: idea, done: false }, ...todos])}
              >
                <Plus size={11} /> {idea}
              </button>
            ))}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {todos.map((td) => (
              <div
                key={td.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '7px 10px',
                  borderRadius: 9,
                  background: 'rgba(255,255,255,0.025)',
                  border: `1px solid ${td.done ? 'rgba(16,185,129,0.32)' : 'rgba(255,255,255,0.06)'}`,
                  opacity: td.done ? 0.6 : 1,
                }}
              >
                <button
                  type="button"
                  onClick={() => saveTodos(todos.map((x) => (x.id === td.id ? { ...x, done: !x.done } : x)))}
                  style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', cursor: 'pointer', color: '#fff', fontSize: 12, textAlign: 'left', flex: 1 }}
                >
                  {td.done ? (
                    <CheckCircle2 size={14} style={{ color: '#10b981', flexShrink: 0 }} />
                  ) : (
                    <Circle size={14} style={{ color: 'var(--kg-text-dim)', flexShrink: 0 }} />
                  )}
                  <span style={{ textDecoration: td.done ? 'line-through' : 'none' }}>{td.text}</span>
                </button>
                <button
                  type="button"
                  onClick={() => saveTodos(todos.filter((x) => x.id !== td.id))}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--kg-text-dim)', padding: 2 }}
                  title="Supprimer"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
