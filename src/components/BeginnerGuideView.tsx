import { SectionNav, ChoicePanel } from './EclipseNav';
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Lightbulb, Map, ShieldCheck } from 'lucide-react';
import { AlertTriangle, CheckCircle2, Circle, Compass, Sparkles } from './DofusGlyphs';
import { CharacterProfile } from '../types/dofus';
import { DOFUS_STAT_ICONS, DOFUS_UI_ICONS } from '../data/uiIcons';
import { BEGINNER_LESSONS, BEGINNER_ROADMAP_STAGES, BeginnerLesson } from '../data/beginnerGuides';
import { CoordChip } from './CoordChip';

interface BeginnerGuideViewProps {
  profile: CharacterProfile;
  onTravel: (x: number, y: number, label?: string) => void;
  onOpenRoadmap: (roadmapId: string) => void;
  onOpenStuffs: () => void;
}

type AcademyMode = 'learn' | 'roadmap';

/**
 * Custom crisp SVG/CSS visual schematic rendered inside each beginner lesson
 * so brand-new players understand combat grid, elemental synergy, gear brackets & kamas flow visually!
 */
const LessonVisualSchematic: React.FC<{ lessonId: BeginnerLesson['id'] }> = ({ lessonId }) => {
  if (lessonId === 'combat') {
    // Visual Tactical Grid showing Player, Obstacle (blocks LDV), Enemy, PO & PM zones!
    const grid = [
      ['.', '.', '.', 'E', '.', '.'],
      ['.', 'M', 'M', 'X', '.', '.'],
      ['M', 'P', 'M', 'O', 'B', '.'],
      ['.', 'M', 'M', '.', '.', '.'],
    ];
    return (
      <div className="academy-visual-card" style={{ padding: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 6 }}>
          <span style={{ fontSize: 11, fontWeight: 800, color: '#fff', letterSpacing: '0.02em' }}>
            Schéma Visuel — Grille Tactique, PM & Ligne de Vue
          </span>
          <div style={{ display: 'flex', gap: 10, fontSize: 10, color: 'var(--kg-text-muted)', flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: '#a855f7' }} /> Toi
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: '#22c55e' }} /> Cases PM
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: '#52525b' }} /> Obstacle (Bloque LDV)
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: '#ef4444' }} /> Ennemi
            </span>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.1fr) minmax(0, 1fr)', gap: 12, alignItems: 'center' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 4 }}>
            {grid.flat().map((cell, idx) => {
              const styleByCell: Record<string, { bg: string; border: string; label: string; color: string }> = {
                P: { bg: 'rgba(168,85,247,0.34)', border: 'rgba(168,85,247,0.85)', label: 'TOI', color: '#fff' },
                M: { bg: 'rgba(34,197,94,0.18)', border: 'rgba(74,222,128,0.45)', label: 'PM', color: '#86efac' },
                O: { bg: 'rgba(82,82,91,0.55)', border: 'rgba(161,161,170,0.45)', label: 'MUR', color: '#d4d4d8' },
                B: { bg: 'rgba(239,68,68,0.08)', border: 'rgba(239,68,68,0.22)', label: 'BLOQ.', color: '#fca5a5' },
                E: { bg: 'rgba(239,68,68,0.28)', border: 'rgba(248,113,113,0.8)', label: 'MOB', color: '#fff' },
                X: { bg: 'rgba(96,165,250,0.16)', border: 'rgba(96,165,250,0.45)', label: 'PO ✓', color: '#93c5fd' },
                '.': { bg: 'rgba(255,255,255,0.025)', border: 'rgba(255,255,255,0.06)', label: '', color: 'transparent' },
              };
              const st = styleByCell[cell];
              return (
                <div
                  key={idx}
                  style={{
                    height: 36,
                    borderRadius: 7,
                    background: st.bg,
                    border: `1px solid ${st.border}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 9.5,
                    fontWeight: 800,
                    color: st.color,
                  }}
                >
                  {st.label}
                </div>
              );
            })}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div className="dodex-surface-quiet" style={{ padding: '8px 10px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <img src={DOFUS_STAT_ICONS.pm} alt="" style={{ width: 18, height: 18 }} />
              <div style={{ fontSize: 11, color: '#e4e4f0' }}>
                <strong>Étape 1 :</strong> Utilise 1 PM vers le haut pour contourner le mur.
              </div>
            </div>
            <div className="dodex-surface-quiet" style={{ padding: '8px 10px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <img src={DOFUS_STAT_ICONS.pa} alt="" style={{ width: 18, height: 18 }} />
              <div style={{ fontSize: 11, color: '#e4e4f0' }}>
                <strong>Étape 2 :</strong> Lance tes sorts en zone <strong>PO ✓</strong> sans obstacle.
              </div>
            </div>
            <div className="dodex-surface-quiet" style={{ padding: '8px 10px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <img src={DOFUS_STAT_ICONS.escape} alt="" style={{ width: 18, height: 18 }} />
              <div style={{ fontSize: 11, color: '#e4e4f0' }}>
                <strong>Étape 3 :</strong> Recule derrière le mur avec tes derniers PM !
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (lessonId === 'elements') {
    return (
      <div className="academy-visual-card" style={{ padding: 14 }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: '#fff', marginBottom: 10 }}>
          Formule Visuelle — Comment sont calculés tes dégâts en jeu
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          {[
            { icon: DOFUS_STAT_ICONS.damage, label: 'Base du Sort', val: 'ex. 35 dégâts' },
            { icon: DOFUS_STAT_ICONS.intelligence, label: 'Stat + Puissance', val: '× (1 + (Stat+Puiss)/100)' },
            { icon: DOFUS_STAT_ICONS.critDamage, label: '+ Dommages Fixes', val: '+ Do Élém / Do Crit' },
            { icon: DOFUS_STAT_ICONS.resFire, label: '− % Résistance Mob', val: 'Réduit le total final' },
          ].map((b, i) => (
            <React.Fragment key={b.label}>
              <div className="dodex-surface-quiet" style={{ flex: '1 1 130px', padding: '9px 10px', textAlign: 'center' }}>
                <img src={b.icon} alt="" style={{ width: 22, height: 22, objectFit: 'contain', margin: '0 auto 5px' }} />
                <div style={{ fontSize: 11, fontWeight: 800, color: '#fff' }}>{b.label}</div>
                <div style={{ fontSize: 10, color: 'var(--kg-text-muted)', marginTop: 2 }}>{b.val}</div>
              </div>
              {i < 3 && <ArrowRight size={14} style={{ color: 'var(--kg-accent)', flexShrink: 0 }} />}
            </React.Fragment>
          ))}
        </div>
      </div>
    );
  }

  if (lessonId === 'stuff') {
    const brackets = [
      { lvl: 'Niv. 20', name: 'Aventurier / Bouftou', ap: '6 PA / 3 PM', icon: DOFUS_UI_ICONS.adventurerHat },
      { lvl: 'Niv. 60', name: 'Gelano + Caracoiffe', ap: '8–9 PA / 4 PM', icon: 'https://api.dofusdb.fr/img/items/9001.png' },
      { lvl: 'Niv. 110', name: 'Trophées Remueur/Nomade', ap: '11 PA / 6 PM', icon: DOFUS_UI_ICONS.trophyGold },
      { lvl: 'Niv. 150', name: 'Frigost / Chêne Mou', ap: '11 PA / 6 PM', icon: 'https://api.dofusdb.fr/img/items/16349.png' },
      { lvl: 'Niv. 200', name: 'Endgame + Exos + Dofus', ap: '11–12 PA / 6 PM', icon: DOFUS_UI_ICONS.guidesDofus },
    ];
    return (
      <div className="academy-visual-card" style={{ padding: 14 }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: '#fff', marginBottom: 10 }}>
          Les 5 Grands Paliers d’Équipement (Ne gaspille pas tes Kamas entre-deux !)
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8 }}>
          {brackets.map((b) => (
            <div key={b.lvl} className="dodex-surface-quiet" style={{ padding: '10px 9px', textAlign: 'center' }}>
              <img src={b.icon} alt="" style={{ width: 32, height: 32, objectFit: 'contain', margin: '0 auto 5px' }} />
              <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--kg-accent)' }}>{b.lvl}</div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#fff', marginTop: 1 }}>{b.name}</div>
              <div style={{ fontSize: 10, color: '#6ee7b7', marginTop: 3, fontWeight: 700 }}>{b.ap}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
};

export const BeginnerGuideView: React.FC<BeginnerGuideViewProps> = ({
  profile,
  onTravel,
  onOpenRoadmap,
  onOpenStuffs,
}) => {
  const [mode, setMode] = useState<AcademyMode>('learn');
  const [activeLessonId, setActiveLessonId] = useState<BeginnerLesson['id']>('combat');

  const storageKey = `dodex_beginner_milestones_${profile.id}`;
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

  const toggleMilestone = (id: string) => {
    setDoneIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      localStorage.setItem(storageKey, JSON.stringify(next));
      return next;
    });
  };

  const activeLesson = useMemo(
    () => BEGINNER_LESSONS.find((l) => l.id === activeLessonId) || BEGINNER_LESSONS[0],
    [activeLessonId]
  );

  const totalMilestones = useMemo(
    () => BEGINNER_ROADMAP_STAGES.reduce((acc, s) => acc + s.milestones.length, 0),
    []
  );
  const completedCount = useMemo(
    () => BEGINNER_ROADMAP_STAGES.flatMap((s) => s.milestones).filter((m) => doneIds.includes(m.id)).length,
    [doneIds]
  );
  const progressPct = totalMilestones > 0 ? Math.round((completedCount / totalMilestones) * 100) : 0;

  return (
    <div className="anim-fade-up academy-view" style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 28 }}>
      {/* OPEN EDITORIAL HEADER */}
      <div
        className="dodex-page-header"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
          <img src={DOFUS_UI_ICONS.beginnerManual} alt="" style={{ width: 34, height: 34, objectFit: 'contain' }} />
          <div>
            <h2 className="font-dofus" style={{ fontSize: 21, fontWeight: 800, color: '#faf9fd', letterSpacing: '-0.025em' }}>
              Académie Débutant — Maîtriser Dofus 3
            </h2>
            <p style={{ fontSize: 12, color: 'var(--kg-text-muted)', marginTop: 2 }}>
              Fiches illustrées pour comprendre chaque mécanique + parcours complet pas à pas pour faire le jeu de 1 à 200.
            </p>
          </div>
        </div>

        {/* Mode Switcher */}
        <SectionNav label="Académie">
          <button
            type="button"
            className={`studio-seg-tab ${mode === 'learn' ? 'active' : ''}`}
            onClick={() => setMode('learn')}
          >
            <BookOpen size={12} /> Apprendre le jeu (6 fiches)
          </button>
          <button
            type="button"
            className={`studio-seg-tab ${mode === 'roadmap' ? 'active' : ''}`}
            onClick={() => setMode('roadmap')}
          >
            <Map size={12} /> Faire le jeu 1 → 200 ({progressPct}%)
          </button>
        </SectionNav>
      </div>

      {/* ================= TAB 1: ILLUSTRATED BEGINNER LESSONS ================= */}
      {mode === 'learn' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* 6 Lesson Selector Pills with Official Icons */}
          <div className="lesson-grid stagger-grid">
            {BEGINNER_LESSONS.map((lesson) => {
              const active = lesson.id === activeLesson.id;
              return (
                <button
                  key={lesson.id}
                  aria-pressed={active}
                  type="button"
                  onClick={() => setActiveLessonId(lesson.id)}
                  className="dodex-surface-quiet"
                  style={{
                    padding: '10px 11px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 9,
                    textAlign: 'left',
                    cursor: 'pointer',
                    background: active
                      ? `linear-gradient(135deg, ${lesson.accent}24, color-mix(in srgb, var(--kg-bg-elevated) 94%, transparent))`
                      : undefined,
                    borderColor: active ? `${lesson.accent}70` : undefined,
                  }}
                >
                  <img
                    src={lesson.iconUrl}
                    alt=""
                    style={{ width: 24, height: 24, objectFit: 'contain', flexShrink: 0 }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 800,
                        color: active ? '#fff' : '#d4d4e4',
                        overflowWrap: 'anywhere',
                      }}
                    >
                      {lesson.shortTitle}
                    </div>
                    <div style={{ fontSize: 10, color: active ? lesson.accent : 'var(--kg-text-dim)' }}>
                      Fiche illustrée
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Lesson Hero Panel */}
          <div
            key={activeLesson.id} className="dofus-panel-accent lesson-content"
            style={{
              padding: 18,
              borderColor: `${activeLesson.accent}45`,
              display: 'flex',
              flexDirection: 'column',
              gap: 15,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 13,
                    background: `${activeLesson.accent}1f`,
                    border: `1px solid ${activeLesson.accent}55`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <img src={activeLesson.iconUrl} alt="" style={{ width: 32, height: 32, objectFit: 'contain' }} />
                </div>
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.09em', color: activeLesson.accent }}>
                    {activeLesson.tagline}
                  </div>
                  <h3 className="font-dofus" style={{ fontSize: 19, fontWeight: 800, color: '#fff', marginTop: 2 }}>
                    {activeLesson.title}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                className="dofus-btn dofus-btn-primary"
                onClick={() => setMode('roadmap')}
              >
                <Compass size={12} /> Voir le Parcours 1 → 200
              </button>
            </div>

            <p style={{ fontSize: 13, color: '#d4d4e4', lineHeight: 1.55 }}>{activeLesson.summary}</p>

            {/* Interactive Visual Schematic / Diagram */}
            <LessonVisualSchematic lessonId={activeLesson.id} />

            {/* Illustrated Concept Tiles */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
              {activeLesson.visualTiles.map((tile) => (
                <div
                  key={tile.title}
                  className="dodex-surface-quiet"
                  style={{
                    padding: 13,
                    borderColor: `${tile.accent}35`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                      <div
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 10,
                          background: `${tile.accent}18`,
                          border: `1px solid ${tile.accent}44`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          overflow: 'hidden',
                        }}
                      >
                        <img
                          src={tile.iconUrl}
                          alt=""
                          style={{ width: 28, height: 28, objectFit: 'contain' }}
                        />
                      </div>
                      <span style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>{tile.title}</span>
                    </div>
                  </div>
                  {tile.badge && (
                    <span
                      style={{
                        alignSelf: 'flex-start',
                        fontSize: 9.5,
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: 99,
                        background: `${tile.accent}20`,
                        border: `1px solid ${tile.accent}48`,
                        color: tile.accent,
                      }}
                    >
                      {tile.badge}
                    </span>
                  )}
                  <p style={{ fontSize: 12, color: 'var(--kg-text-muted)', lineHeight: 1.48 }}>{tile.subtitle}</p>
                </div>
              ))}
            </div>

            {/* Golden Rules + Classic Mistake vs Pro Habit */}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(240px, 0.9fr)', gap: 12 }}>
              <div className="dodex-surface-quiet" style={{ padding: 13, display: 'flex', flexDirection: 'column', gap: 9 }}>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Lightbulb size={13} style={{ color: '#fbbf24' }} /> 3 Règles d’Or à retenir
                </div>
                {activeLesson.goldenRules.map((rule, idx) => (
                  <div key={rule.title} style={{ display: 'flex', gap: 9, alignItems: 'flex-start' }}>
                    <span
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: 99,
                        background: `${activeLesson.accent}25`,
                        border: `1px solid ${activeLesson.accent}55`,
                        color: '#fff',
                        fontSize: 10.5,
                        fontWeight: 800,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        marginTop: 1,
                      }}
                    >
                      {idx + 1}
                    </span>
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#fff' }}>{rule.title}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--kg-text-muted)', lineHeight: 1.45, marginTop: 1 }}>
                        {rule.text}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                <div
                  style={{
                    padding: 12,
                    borderRadius: 11,
                    background: 'rgba(244, 63, 94, 0.08)',
                    border: '1px solid rgba(244, 63, 94, 0.28)',
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#fda4af', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <AlertTriangle size={12} /> Erreur classique à éviter
                  </div>
                  <div style={{ fontSize: 11.5, color: '#fecdd3', lineHeight: 1.45 }}>
                    {activeLesson.quickMistake.bad}
                  </div>
                </div>

                <div
                  style={{
                    padding: 12,
                    borderRadius: 11,
                    background: 'rgba(16, 185, 129, 0.09)',
                    border: '1px solid rgba(52, 211, 153, 0.3)',
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#6ee7b7', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <ShieldCheck size={12} /> Le bon réflexe
                  </div>
                  <div style={{ fontSize: 11.5, color: '#d1fae5', lineHeight: 1.45 }}>
                    {activeLesson.quickMistake.good}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 2: COMPLETE BEGINNER GAME ROADMAP (1 -> 200) ================= */}
      {mode === 'roadmap' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
          {/* Global Progress Banner */}
          <div className="dofus-panel-accent" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 9 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <Sparkles size={15} style={{ color: 'var(--kg-accent)' }} />
                <div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#fff' }}>
                    Parcours Débutant Complet : Faire le jeu de 1 à 200 ({profile.name})
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--kg-text-muted)' }}>
                    Coche chaque étape au fur et à mesure — clique sur les coordonnées pour te téléporter en 1 clic dans Dofus.
                  </div>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span className="font-dofus tabular-nums" style={{ fontSize: 20, fontWeight: 800, color: '#fff' }}>
                  {completedCount}/{totalMilestones}
                </span>
                <span style={{ fontSize: 11, color: 'var(--kg-accent)', fontWeight: 700, marginLeft: 6 }}>
                  ({progressPct}%)
                </span>
              </div>
            </div>
            <div style={{ height: 7, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${progressPct}%`,
                  height: '100%',
                  borderRadius: 99,
                  background: 'linear-gradient(90deg, var(--kg-accent), var(--kg-secondary))',
                  transition: 'width 0.3s ease',
                }}
              />
            </div>
          </div>

          {/* 8 Illustrated Progression Stages */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
            {BEGINNER_ROADMAP_STAGES.map((stage, stageIdx) => {
              const stageDone = stage.milestones.filter((m) => doneIds.includes(m.id)).length;
              const isAllDone = stageDone === stage.milestones.length;
              return (
                <div
                  key={stage.id}
                  className="dofus-panel academy-stage"
                  style={{
                    padding: 15,
                    borderColor: isAllDone ? 'rgba(52, 211, 153, 0.35)' : `${stage.accent}30`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 11,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div
                        style={{
                          width: 46,
                          height: 46,
                          borderRadius: 12,
                          background: `${stage.accent}1a`,
                          border: `1px solid ${stage.accent}50`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <img src={stage.iconUrl} alt="" style={{ width: 32, height: 32, objectFit: 'contain' }} />
                      </div>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 800,
                              padding: '2px 7px',
                              borderRadius: 99,
                              background: `${stage.accent}24`,
                              border: `1px solid ${stage.accent}55`,
                              color: stage.accent,
                            }}
                          >
                            Étape {stageIdx + 1} · {stage.levelRange}
                          </span>
                          <span style={{ fontSize: 10.5, fontWeight: 700, color: '#6ee7b7' }}>
                            {stage.rewardLabel}
                          </span>
                        </div>
                        <h3 className="font-dofus" style={{ fontSize: 16, fontWeight: 800, color: '#fff', marginTop: 3 }}>
                          {stage.title}
                        </h3>
                        <p style={{ fontSize: 11.5, color: 'var(--kg-text-muted)' }}>{stage.subtitle}</p>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      {stage.roadmapId && (
                        <button
                          type="button"
                          className="dofus-btn"
                          style={{ padding: '5px 10px', fontSize: 11 }}
                          onClick={() => onOpenRoadmap(stage.roadmapId!)}
                        >
                          <img src={DOFUS_UI_ICONS.guidesDofus} alt="" style={{ width: 13, height: 13 }} />
                          Ouvrir Guide complet
                        </button>
                      )}
                      {stage.stuffBracket && (
                        <button
                          type="button"
                          className="dofus-btn"
                          style={{ padding: '5px 10px', fontSize: 11 }}
                          onClick={onOpenStuffs}
                        >
                          <img src={DOFUS_UI_ICONS.equipmentShield} alt="" style={{ width: 13, height: 13 }} />
                          Stuff Niv. {stage.stuffBracket}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Checkable Milestones */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {stage.milestones.map((ms) => {
                      const checked = doneIds.includes(ms.id);
                      return (
                        <div
                          key={ms.id}
                          className="dodex-surface-quiet"
                          style={{
                            padding: '9px 11px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            flexWrap: 'wrap',
                            opacity: checked ? 0.68 : 1,
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => toggleMilestone(ms.id)}
                            style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: 9,
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              textAlign: 'left',
                              flex: 1,
                              minWidth: 220,
                            }}
                          >
                            {checked ? (
                              <CheckCircle2 size={16} style={{ color: '#4ade80', flexShrink: 0, marginTop: 1 }} />
                            ) : (
                              <Circle size={16} style={{ color: 'var(--kg-text-dim)', flexShrink: 0, marginTop: 1 }} />
                            )}
                            <div>
                              <div
                                style={{
                                  fontSize: 12.5,
                                  fontWeight: 700,
                                  color: checked ? '#a1a1b5' : '#fff',
                                  textDecoration: checked ? 'line-through' : 'none',
                                }}
                              >
                                {ms.label}
                              </div>
                              <div style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 1 }}>
                                {ms.detail}
                              </div>
                            </div>
                          </button>

                          {ms.coord && (
                            <CoordChip
                              x={ms.coord.x}
                              y={ms.coord.y}
                              label={ms.coord.label}
                              onTravel={onTravel}
                              compact
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
