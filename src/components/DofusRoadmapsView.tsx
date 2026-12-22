import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  Flame,
  Info,
  Layers,
  Lightbulb,
  Pin,
  Plus,
  Shield,
  ShoppingBag,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Upload,
} from 'lucide-react';
import { CharacterProfile, CustomGuide, DofusRoadmap } from '../types/dofus';
import { DOFUS_ROADMAPS } from '../data/roadmaps';
import { PROGRESSION_GUIDES } from '../data/progressionGuides';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import { CoordChip } from './CoordChip';
import { addItemsToShoppingList } from '../services/shoppingList';

const ALL_GUIDES: DofusRoadmap[] = [...PROGRESSION_GUIDES, ...DOFUS_ROADMAPS];

interface DofusRoadmapsViewProps {
  profile: CharacterProfile;
  customGuides?: CustomGuide[];
  onAddCustomGuide?: (guide: Omit<CustomGuide, 'id' | 'createdAt'>) => void;
  onDeleteCustomGuide?: (id: string) => void;
  selectedRoadmapId: string | null;
  onSelectRoadmap: (id: string | null) => void;
  onToggleQuest: (questId: number) => void;
  onToggleStep: (stepId: string) => void;
  onTogglePin: (questId: number) => void;
  onTravel: (x: number, y: number, label?: string) => void;
  onOpenLiveQuest: (questId: number, dplnSlug?: string) => void;
  onAskAi: (prompt: string) => void;
  onOpenExternal: (url: string) => void;
  isHudMode?: boolean;
}

export const DofusRoadmapsView: React.FC<DofusRoadmapsViewProps> = ({
  profile,
  customGuides = [],
  onAddCustomGuide,
  onDeleteCustomGuide,
  selectedRoadmapId,
  onSelectRoadmap,
  onToggleQuest,
  onToggleStep,
  onTogglePin,
  onTravel,
  onOpenLiveQuest,
  onAskAi,
  onOpenExternal,
  isHudMode = false,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<string>('Tous');
  const [hideCompleted, setHideCompleted] = useState(false);
  const [showCreateGuide, setShowCreateGuide] = useState(false);
  const [newGuideName, setNewGuideName] = useState('');
  const [newGuideStepsText, setNewGuideStepsText] = useState('');

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGuideName.trim() || !onAddCustomGuide) return;
    const lines = newGuideStepsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const steps = (lines.length ? lines : ['Étape 1 — Parler au PNJ en [5,-18]']).map((line, i) => {
      const coords = [...line.matchAll(/\[(-?\d+)\s*,\s*(-?\d+)\]/g)].map((m) => ({
        x: Number(m[1]),
        y: Number(m[2]),
      }));
      return {
        id: `cg-step-${Date.now()}-${i}`,
        title: `Étape ${i + 1}`,
        description: line,
        coords: coords.length ? coords : undefined,
      };
    });
    onAddCustomGuide({
      name: newGuideName.trim(),
      author: profile.name,
      description: `${steps.length} étapes personnalisées`,
      steps,
    });
    setNewGuideName('');
    setNewGuideStepsText('');
    setShowCreateGuide(false);
  };

  const handleImportGuideJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onAddCustomGuide) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const rawSteps: any[] = Array.isArray(parsed.steps) ? parsed.steps : [];
        const steps = rawSteps.map((s, idx) => {
          const text = String(s.description || s.text || s.web_text || s.name || `Étape ${idx + 1}`);
          const coords =
            Array.isArray(s.coords) && s.coords.length
              ? s.coords
              : typeof s.pos_x === 'number' && typeof s.pos_y === 'number'
                ? [{ x: s.pos_x, y: s.pos_y }]
                : [...text.matchAll(/\[(-?\d+)\s*,\s*(-?\d+)\]/g)].map((m) => ({
                    x: Number(m[1]),
                    y: Number(m[2]),
                  }));
          return {
            id: `imp-${Date.now()}-${idx}`,
            title: String(s.title || s.name || `Étape ${idx + 1}`),
            description: text.replace(/<[^>]+>/g, ''),
            coords: coords.length ? coords : undefined,
          };
        });
        if (steps.length > 0) {
          onAddCustomGuide({
            name: String(parsed.name || file.name.replace(/\.json$/i, '')),
            author: String(parsed.author || 'Communauté'),
            description: String(parsed.description || `${steps.length} étapes importées`),
            steps,
          });
        }
      } catch {
        // ignore invalid json
      }
    };
    reader.readAsText(file);
  };

  const selectedRoadmap = useMemo(
    () => ALL_GUIDES.find((r) => r.id === selectedRoadmapId) || null,
    [selectedRoadmapId]
  );

  const getRoadmapStats = (roadmap: DofusRoadmap) => {
    const allQuests = roadmap.phases.flatMap((p) => p.quests);
    const done = allQuests.filter((q) => profile.completedQuestIds.includes(q.dofusdbId)).length;
    const pct = allQuests.length ? Math.round((done / allQuests.length) * 100) : 0;
    return { done, total: allQuests.length, pct };
  };

  if (selectedRoadmap) {
    const stats = getRoadmapStats(selectedRoadmap);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingBottom: 20 }}>
        {/* Back bar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <button type="button" className="dofus-btn" onClick={() => onSelectRoadmap(null)}>
            <ArrowLeft size={14} /> Tous les Dofus
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 11.5,
                color: 'var(--kg-text-muted)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={hideCompleted}
                onChange={(e) => setHideCompleted(e.target.checked)}
                style={{ accentColor: 'var(--kg-accent)' }}
              />
              Masquer terminées
            </label>
            <button
              type="button"
              className="dofus-btn dofus-btn-primary"
              onClick={() =>
                onAskAi(
                  `Aide-moi à optimiser mon avancée sur le ${selectedRoadmap.name} (${stats.done}/${stats.total} quêtes faites). Quelles étapes puis-je optimiser ou faire en parallèle ?`
                )
              }
            >
              <Sparkles size={13} /> Optimiser avec l'IA
            </button>
          </div>
        </div>

        {/* Cinematic Riot-Style Dofus Hero Banner with SVG Progress Ring */}
        <div
          className="dodex-cinematic-banner"
          style={{
            padding: isHudMode ? 14 : '20px 22px',
            borderColor: `${selectedRoadmap.bannerAccent}38`,
            background: `radial-gradient(ellipse 65% 110% at 88% 35%, ${selectedRoadmap.bannerAccent}24 0%, transparent 72%), linear-gradient(135deg, ${selectedRoadmap.bannerAccent}14 0%, rgba(10,10,16,0.84) 64%)`,
          }}
        >
          {/* Ambient watermark artwork */}
          <img
            src={selectedRoadmap.iconUrl}
            alt=""
            aria-hidden="true"
            style={{
              position: 'absolute',
              right: -12,
              top: -16,
              width: 170,
              height: 170,
              objectFit: 'contain',
              opacity: 0.12,
              filter: 'blur(1px)',
              pointerEvents: 'none',
            }}
          />

          <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap', position: 'relative', zIndex: 2 }}>
            <div
              style={{
                width: isHudMode ? 52 : 70,
                height: isHudMode ? 52 : 70,
                borderRadius: 16,
                background: `radial-gradient(circle at 35% 30%, ${selectedRoadmap.bannerAccent}28, rgba(5,5,9,0.85))`,
                border: `1.5px solid ${selectedRoadmap.bannerAccent}70`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: `0 10px 28px ${selectedRoadmap.bannerAccent}26`,
                flexShrink: 0,
              }}
            >
              <img
                src={selectedRoadmap.iconUrl}
                alt={selectedRoadmap.name}
                style={{ width: isHudMode ? 40 : 54, height: isHudMode ? 40 : 54, objectFit: 'contain' }}
              />
            </div>

            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: selectedRoadmap.bannerAccent }}>
                  {selectedRoadmap.category} · Niv. {selectedRoadmap.level}
                </span>
                <span className="dofus-badge" style={{ fontSize: 10 }}>
                  <Clock size={10} /> {selectedRoadmap.estimatedHours}
                </span>
              </div>
              <h2 className="font-dofus" style={{ fontSize: isHudMode ? 18 : 23, fontWeight: 800, color: '#faf9fd', marginTop: 3, letterSpacing: '-0.025em' }}>
                {selectedRoadmap.name}
              </h2>
              <p style={{ fontSize: 12, color: 'var(--kg-text-muted)', marginTop: 4, lineHeight: 1.45 }}>
                {selectedRoadmap.bonusText}
              </p>
            </div>

            {/* Circular SVG Progress Ring + Dynamic Remaining Time */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, flexShrink: 0 }}>
              <div style={{ position: 'relative', width: 64, height: 64 }}>
                <svg width="64" height="64" viewBox="0 0 64 64" style={{ transform: 'rotate(-90deg)' }}>
                  <circle cx="32" cy="32" r="26" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5" />
                  <circle
                    cx="32"
                    cy="32"
                    r="26"
                    fill="none"
                    stroke={selectedRoadmap.bannerAccent}
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 26}
                    strokeDashoffset={2 * Math.PI * 26 * (1 - stats.pct / 100)}
                    style={{ transition: 'stroke-dashoffset 0.55s cubic-bezier(0.22, 1, 0.36, 1)' }}
                  />
                </svg>
                <div
                  className="tabular-nums"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    lineHeight: 1.05,
                  }}
                >
                  <span style={{ fontSize: 13.5, fontWeight: 800, color: '#faf9fd' }}>{stats.pct}%</span>
                  <span style={{ fontSize: 9, color: 'var(--kg-text-muted)' }}>
                    {stats.done}/{stats.total}
                  </span>
                </div>
              </div>
              {(() => {
                const remMins = selectedRoadmap.phases
                  .flatMap((ph) => ph.quests)
                  .filter((q) => !profile.completedQuestIds.includes(q.dofusdbId))
                  .reduce((acc, q) => acc + (q.estimatedMinutes || 20), 0);
                if (remMins <= 0) {
                  return <span style={{ fontSize: 9.5, fontWeight: 800, color: '#34d399' }}>Complété ✓</span>;
                }
                const hrs = remMins >= 60 ? `${Math.floor(remMins / 60)}h${remMins % 60 > 0 ? String(remMins % 60).padStart(2, '0') : ''}` : `${remMins} min`;
                return (
                  <span className="tabular-nums" style={{ fontSize: 9.5, color: 'var(--kg-text-muted)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    <Clock size={9.5} /> ~{hrs} rest.
                  </span>
                );
              })()}
            </div>
          </div>

          {/* Quiet Borderless Prerequisites & Pro Optimization Tips */}
          {!isHudMode && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10, marginTop: 15, position: 'relative', zIndex: 2 }}>
              <div className="dodex-surface-quiet" style={{ padding: 11 }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: selectedRoadmap.bannerAccent, display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
                  <Shield size={13} /> Prérequis & Préparation
                </div>
                <ul style={{ paddingLeft: 16, fontSize: 11.5, color: 'var(--kg-text-muted)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {selectedRoadmap.prerequisites.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>

              <div style={{ padding: 10, borderRadius: 8, background: 'rgba(0,0,0,0.32)', border: '1px solid rgba(255,255,255,0.06)' }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--kg-secondary)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
                  <Flame size={13} /> Optimisations Pro (Route Rapide)
                </div>
                <ul style={{ paddingLeft: 16, fontSize: 11.5, color: 'var(--kg-text-muted)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {selectedRoadmap.globalOptimizationTips.map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Verified sources */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {selectedRoadmap.verifiedSources.map((src) => (
              <button
                key={src.name}
                type="button"
                className="dofus-btn"
                style={{ padding: '4px 9px', fontSize: 11 }}
                onClick={() => onOpenExternal(src.url)}
              >
                <ExternalLink size={11} /> {src.name}
              </button>
            ))}
          </div>
        </div>

        {/* Phases & Quests */}
        {selectedRoadmap.phases.map((phase, pIdx) => {
          const visibleQuests = hideCompleted
            ? phase.quests.filter((q) => !profile.completedQuestIds.includes(q.dofusdbId))
            : phase.quests;

          return (
            <div key={phase.id} style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div>
                  <h3 className="font-dofus" style={{ fontSize: 14, color: 'var(--kg-accent)' }}>
                    {phase.title}
                  </h3>
                  <p style={{ fontSize: 11.5, color: 'var(--kg-text-muted)' }}>{phase.subtitle}</p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {phase.quests.some((q) => !profile.completedQuestIds.includes(q.dofusdbId)) && (
                    <button
                      type="button"
                      className="dofus-btn"
                      style={{ padding: '3px 8px', fontSize: 10 }}
                      onClick={() => {
                        for (const q of phase.quests) {
                          if (!profile.completedQuestIds.includes(q.dofusdbId)) {
                            onToggleQuest(q.dofusdbId);
                          }
                        }
                      }}
                      title="Marquer toutes les quêtes de cette phase comme déjà terminées"
                    >
                      <CheckCircle2 size={11} style={{ color: '#34d399' }} /> Valider phase
                    </button>
                  )}
                  <span className="dofus-badge">
                    Phase {pIdx + 1} • {phase.quests.filter((q) => profile.completedQuestIds.includes(q.dofusdbId)).length}/{phase.quests.length}
                  </span>
                </div>
              </div>

              {phase.optimizationTip && (
                <div
                  style={{
                    padding: '8px 11px',
                    borderRadius: 8,
                    background: 'color-mix(in srgb, var(--kg-secondary) 11%, rgba(0,0,0,0.35))',
                    border: '1px solid color-mix(in srgb, var(--kg-secondary) 32%, transparent)',
                    fontSize: 11.5,
                    color: '#d9f9d4',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <Info size={14} style={{ flexShrink: 0, color: 'var(--kg-secondary)' }} />
                  <span>{phase.optimizationTip}</span>
                </div>
              )}

              {visibleQuests.map((quest) => {
                const isDone = profile.completedQuestIds.includes(quest.dofusdbId);
                const isPinned = profile.pinnedQuestIds.includes(quest.dofusdbId);

                return (
                  <div
                    key={quest.id}
                    className="dofus-panel"
                    style={{
                      padding: isHudMode ? 10 : 13,
                      borderColor: isDone
                        ? 'color-mix(in srgb, var(--kg-secondary) 45%, transparent)'
                        : undefined,
                      opacity: isDone ? 0.68 : 1,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 9, flex: 1, minWidth: 180 }}>
                        <button
                          type="button"
                          className="dofus-btn-icon"
                          onClick={() => onToggleQuest(quest.dofusdbId)}
                          title={isDone ? 'Marquer comme non terminée' : 'Marquer cette quête comme terminée'}
                          style={{
                            color: isDone ? 'var(--kg-secondary)' : 'var(--kg-text-muted)',
                            marginTop: 1,
                          }}
                        >
                          {isDone ? <CheckCircle2 size={17} /> : <Circle size={17} />}
                        </button>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                            <span
                              style={{
                                fontSize: 13.5,
                                fontWeight: 700,
                                color: '#fff',
                                textDecoration: isDone ? 'line-through' : 'none',
                              }}
                            >
                              {quest.name}
                            </span>
                            <span className="dofus-badge">Niv. {quest.level}</span>
                            {quest.combatDifficulty && (
                              <span className="dofus-badge dofus-badge-gold">
                                <Swords size={10} /> {quest.combatDifficulty}
                              </span>
                            )}
                            <span className="dofus-badge">~{quest.estimatedMinutes} min</span>
                          </div>
                          <p style={{ fontSize: 11.5, color: 'var(--kg-text-muted)', marginTop: 3 }}>
                            {quest.zone} — {quest.summary}
                          </p>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <button
                          type="button"
                          className={`dofus-btn-icon ${isPinned ? 'active' : ''}`}
                          onClick={() => onTogglePin(quest.dofusdbId)}
                          title="Épingler dans le HUD rapide"
                        >
                          <Pin size={13} />
                        </button>
                        <button
                          type="button"
                          className="dofus-btn"
                          style={{ padding: '5px 9px', fontSize: 11 }}
                          onClick={() => onOpenLiveQuest(quest.dofusdbId, quest.dplnSlug)}
                        >
                          <Layers size={12} /> Étapes DofusDB & Maps
                        </button>
                      </div>
                    </div>

                    {/* Items to prepare */}
                    {quest.itemsToPrepare && quest.itemsToPrepare.length > 0 && (
                      <div style={{ marginTop: 8, paddingLeft: 36, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                        {quest.itemsToPrepare.map((it, idx) => (
                          <span key={idx} className="dofus-badge dofus-badge-gold">
                            Préparer : {it.qty}x {it.name}
                          </span>
                        ))}
                        <button
                          type="button"
                          className="dofus-btn"
                          style={{ padding: '2.5px 8px', fontSize: 10 }}
                          onClick={() => {
                            addItemsToShoppingList(
                              profile.id,
                              (quest.itemsToPrepare || []).map((i) => ({ name: i.name, qty: i.qty, iconUrl: i.iconUrl })),
                              quest.name
                            );
                          }}
                          title="Envoyer ces ressources au Panier HDV global"
                        >
                          <ShoppingBag size={10.5} /> + Panier HDV
                        </button>
                      </div>
                    )}

                    {/* Optimized Steps */}
                    <div style={{ marginTop: 10, paddingLeft: isHudMode ? 4 : 36, display: 'flex', flexDirection: 'column', gap: 7 }}>
                      {quest.steps.map((step) => {
                        const stepDone = profile.completedStepIds.includes(step.id);
                        return (
                          <div
                            key={step.id}
                            style={{
                              padding: '8px 10px',
                              borderRadius: 8,
                              background: 'rgba(0,0,0,0.28)',
                              border: '1px solid rgba(255,255,255,0.06)',
                              opacity: stepDone ? 0.6 : 1,
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7, flex: 1 }}>
                                <button
                                  type="button"
                                  onClick={() => onToggleStep(step.id)}
                                  style={{
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    color: stepDone ? 'var(--kg-secondary)' : 'var(--kg-text-dim)',
                                    marginTop: 2,
                                  }}
                                >
                                  {stepDone ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                                </button>
                                <div>
                                  <div
                                    style={{
                                      fontSize: 12,
                                      fontWeight: 600,
                                      color: 'var(--kg-text)',
                                      textDecoration: stepDone ? 'line-through' : 'none',
                                    }}
                                  >
                                    {step.title}
                                  </div>
                                  <p style={{ fontSize: 11.5, color: 'var(--kg-text-muted)', marginTop: 2, lineHeight: 1.45 }}>
                                    {step.description}
                                  </p>
                                </div>
                              </div>

                              {step.coords && step.coords.length > 0 && (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                                  {step.coords.map((c, ci) => (
                                    <CoordChip
                                      key={ci}
                                      x={c.x}
                                      y={c.y}
                                      label={c.label}
                                      onTravel={onTravel}
                                      compact={isHudMode}
                                    />
                                  ))}
                                </div>
                              )}
                            </div>

                            {step.combatTip && (
                              <div style={{ marginTop: 6, paddingLeft: 22, fontSize: 11, color: '#fca5a5', display: 'flex', alignItems: 'flex-start', gap: 5 }}>
                                <Swords size={12} style={{ marginTop: 2, flexShrink: 0 }} />
                                <span><strong>Combat :</strong> {step.combatTip}</span>
                              </div>
                            )}
                            {step.proTip && (
                              <div style={{ marginTop: 4, paddingLeft: 22, fontSize: 11, color: '#a7f3d0', display: 'flex', alignItems: 'flex-start', gap: 5 }}>
                                <Lightbulb size={12} style={{ marginTop: 2, flexShrink: 0 }} />
                                <span><strong>Astuce :</strong> {step.proTip}</span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    );
  }

  // Roadmap Grid Overview
  const categories = ['Tous', 'Progression & Zones', 'Primordial', 'Majeur', 'Secondaire', 'Endgame'];
  const filteredRoadmaps =
    categoryFilter === 'Tous'
      ? ALL_GUIDES
      : categoryFilter === 'Progression & Zones'
        ? PROGRESSION_GUIDES
        : DOFUS_ROADMAPS.filter((r) => r.category === categoryFilter);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 22 }}>
      {/* Open Editorial Guides Header */}
      <div className="dodex-page-header" style={{ padding: isHudMode ? '4px 2px 10px' : '2px 2px 15px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Trophy size={13} style={{ color: 'var(--kg-ambient-1)' }} />
              <span style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--kg-ambient-1)' }}>
                Guides Optimisés · DofusDB Live
              </span>
            </div>
            <h2 className="font-dofus" style={{ fontSize: isHudMode ? 17 : 22, fontWeight: 800, marginTop: 3, color: '#faf9fd', letterSpacing: '-0.025em' }}>
              Guides de Progression & Dofus
            </h2>
            <p style={{ fontSize: 12, color: 'var(--kg-text-muted)', marginTop: 3 }}>
              Route 1→200, Frigost, Pandala, Alignement 1→100 + les 14 Dofus majeurs — clique sur{' '}
              <span className="font-mono-coord" style={{ color: 'var(--kg-accent)' }}>[x,y]</span> pour l'auto-travel instantané.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`dofus-btn ${categoryFilter === cat ? 'dofus-btn-primary' : ''}`}
                style={{ padding: '5px 10px', fontSize: 11.5 }}
                onClick={() => setCategoryFilter(cat)}
              >
                {cat}
              </button>
            ))}
            {onAddCustomGuide && (
              <>
                <button
                  type="button"
                  className="dofus-btn"
                  style={{ padding: '5px 9px', fontSize: 11 }}
                  onClick={() => setShowCreateGuide((v) => !v)}
                >
                  <Plus size={12} /> Créer guide
                </button>
                <label className="dofus-btn" style={{ padding: '5px 9px', fontSize: 11, cursor: 'pointer' }}>
                  <Upload size={12} /> Importer JSON
                  <input type="file" accept=".json" style={{ display: 'none' }} onChange={handleImportGuideJson} />
                </label>
              </>
            )}
          </div>
        </div>

        {showCreateGuide && (
          <form onSubmit={handleCreateCustom} className="anim-fade-up" style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <input
              type="text"
              className="dofus-input"
              placeholder="Nom de ton guide perso (ex: Farm Archis Cania, Circuit Quêtes Guilde...)"
              value={newGuideName}
              onChange={(e) => setNewGuideName(e.target.value)}
              required
            />
            <textarea
              className="dofus-input"
              rows={4}
              style={{ resize: 'vertical', fontFamily: 'Inter, sans-serif' }}
              placeholder={'Une étape par ligne. Les coordonnées [x,y] deviennent automatiquement des boutons Auto-Travel !\nExemple :\nParler à Fallanster en [4,-19]\nAller chez Mériana en [-6,-3]'}
              value={newGuideStepsText}
              onChange={(e) => setNewGuideStepsText(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
              <button type="button" className="dofus-btn" onClick={() => setShowCreateGuide(false)}>
                Annuler
              </button>
              <button type="submit" className="dofus-btn dofus-btn-primary">
                Enregistrer mon guide
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Custom / Imported Community Guides Section */}
      {customGuides.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="font-dofus" style={{ fontSize: 13.5, color: 'var(--kg-secondary)' }}>
            Mes Guides Personnalisés & Importés ({customGuides.length})
          </div>
          {customGuides.map((cg) => (
            <div key={cg.id} className="dofus-panel" style={{ padding: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <img src={DOFUS_UI_ICONS.questsScroll} alt="" style={{ width: 20, height: 20 }} />
                  <div>
                    <strong style={{ fontSize: 13, color: '#fff' }}>{cg.name}</strong>
                    <div style={{ fontSize: 10.5, color: 'var(--kg-text-muted)' }}>
                      Par {cg.author} • {cg.steps.length} étapes
                    </div>
                  </div>
                </div>
                {onDeleteCustomGuide && (
                  <button
                    type="button"
                    className="dofus-btn-icon"
                    style={{ color: '#f87171' }}
                    onClick={() => onDeleteCustomGuide(cg.id)}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {cg.steps.map((st) => {
                  const done = profile.completedStepIds.includes(st.id);
                  return (
                    <div
                      key={st.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '6px 8px',
                        borderRadius: 7,
                        background: 'rgba(0,0,0,0.32)',
                        opacity: done ? 0.55 : 1,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                        <button
                          type="button"
                          onClick={() => onToggleStep(st.id)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: done ? 'var(--kg-secondary)' : 'var(--kg-text-dim)' }}
                        >
                          {done ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                        </button>
                        <span style={{ fontSize: 11.5, color: '#fff', textDecoration: done ? 'line-through' : 'none' }}>
                          {st.description}
                        </span>
                      </div>
                      {st.coords && st.coords.length > 0 && (
                        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                          {st.coords.map((c, ci) => (
                            <CoordChip key={ci} x={c.x} y={c.y} onTravel={onTravel} compact />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Showcase Collection Cards Grid (Staggered Motion + Giant Watermark + Bottom Luminous Bar) */}
      <div
        className="stagger-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: isHudMode ? '1fr' : 'repeat(auto-fill, minmax(295px, 1fr))',
          gap: 12,
        }}
      >
        {filteredRoadmaps.map((roadmap) => {
          const stats = getRoadmapStats(roadmap);
          const isComplete = stats.total > 0 && stats.done === stats.total;
          return (
            <div
              key={roadmap.id}
              className="dofus-panel card-lift"
              onClick={() => onSelectRoadmap(roadmap.id)}
              style={{
                padding: '14px 14px 16px',
                cursor: 'pointer',
                position: 'relative',
                overflow: 'hidden',
                borderColor: isComplete
                  ? 'color-mix(in srgb, var(--kg-secondary) 48%, transparent)'
                  : `${roadmap.bannerAccent}26`,
                background: `radial-gradient(ellipse 75% 85% at 96% 18%, ${roadmap.bannerAccent}1a 0%, transparent 65%), linear-gradient(160deg, rgba(16,16,24,0.82) 0%, rgba(8,8,13,0.92) 100%)`,
              }}
            >
              {/* Subtle Giant Egg Watermark */}
              <img
                src={roadmap.iconUrl}
                alt=""
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  right: -12,
                  bottom: -14,
                  width: 96,
                  height: 96,
                  objectFit: 'contain',
                  opacity: 0.085,
                  pointerEvents: 'none',
                }}
              />

              <div style={{ display: 'flex', alignItems: 'center', gap: 12, position: 'relative', zIndex: 2 }}>
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 12,
                    background: `radial-gradient(circle at 35% 30%, ${roadmap.bannerAccent}28, rgba(5,5,9,0.88))`,
                    border: `1px solid ${roadmap.bannerAccent}58`,
                    boxShadow: `0 6px 18px ${roadmap.bannerAccent}20`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <img
                    src={roadmap.iconUrl}
                    alt={roadmap.name}
                    style={{ width: 36, height: 36, objectFit: 'contain' }}
                  />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <h3 className="font-dofus" style={{ fontSize: 14.5, fontWeight: 800, color: '#faf9fd', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {roadmap.name}
                    </h3>
                    <span className="tabular-nums" style={{ fontSize: 10.5, fontWeight: 800, color: isComplete ? '#4ade80' : roadmap.bannerAccent, flexShrink: 0 }}>
                      {stats.pct}%
                    </span>
                  </div>
                  <p style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {roadmap.subtitle}
                  </p>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, fontSize: 10, color: 'var(--kg-text-dim)' }}>
                    <span style={{ color: roadmap.bannerAccent, fontWeight: 700 }}>{roadmap.category}</span>
                    <span>· Niv. {roadmap.level}</span>
                    <span>· {stats.done}/{stats.total} quêtes</span>
                  </div>
                </div>
              </div>

              {/* Sleek Full-Bleed Bottom Progress Edge */}
              <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, background: 'rgba(255,255,255,0.04)' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${Math.max(stats.pct, stats.done > 0 ? 4 : 0)}%`,
                    background: `linear-gradient(90deg, ${roadmap.bannerAccent}, var(--kg-accent))`,
                    boxShadow: `0 0 10px ${roadmap.bannerAccent}88`,
                    transition: 'width 0.4s cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
