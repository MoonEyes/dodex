import { OcreTrackerView } from './OcreTrackerView';
import { SectionNav } from './EclipseNav';
import { guides } from './NavigationItems';
import './GuidesHubView.css';
import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Upload } from 'lucide-react';
import { CheckCircle2, ChevronLeft, ChevronRight, Circle, Compass, Loader2, PanelRight, Sparkles, Trash2 } from './DofusGlyphs';
import {
  ActiveGuideFocus,
  CharacterProfile,
  CustomGuide,
  DofusCategory,
  LiveQuestSummary,
} from '../types/dofus';
import { DOFUS_ROADMAPS } from '../data/roadmaps';
import { PROGRESSION_GUIDES } from '../data/progressionGuides';
import { DOFUS_UI_ICONS, getOfficialQuestCategoryIcon } from '../data/uiIcons';
import { fetchQuestCategories, fetchQuestsByCategory } from '../services/dofusdb';
import { buildSeriesQuestsFromRoadmap, sortCategoryQuests } from '../services/questGuideEngine';
import { DofusRoadmapsView } from './DofusRoadmapsView';
import { AllQuestsView } from './AllQuestsView';
import { BeginnerGuideView } from './BeginnerGuideView';
import { QuestStepGuidePanel } from './QuestStepGuidePanel';
import { DofusPicker, PickerOption } from './DofusPicker';
import { CoordChip } from './CoordChip';

export type GuidesSubSection = 'active' | 'dofus' | 'series' | 'all-quests' | 'beginner' | 'custom' | 'ocre';

const ALL_CURATED = [...DOFUS_ROADMAPS, ...PROGRESSION_GUIDES];

interface GuidesHubViewProps {
  profile: CharacterProfile;
  customGuides: CustomGuide[];
  guideFocus: ActiveGuideFocus;
  activeSection: GuidesSubSection;
  selectedRoadmapId: string | null;
  activeCategorySeries: { id: number; name: string } | null;
  onChangeSection: (section: GuidesSubSection) => void;
  onChangeGuideFocus: (focus: ActiveGuideFocus) => void;
  onSelectRoadmap: (id: string | null) => void;
  onSelectCategorySeries: (cat: { id: number; name: string } | null) => void;
  onAddCustomGuide: (guide: Omit<CustomGuide, 'id' | 'createdAt'>) => void;
  onDeleteCustomGuide: (id: string) => void;
  onToggleQuest: (questId: number) => void;
  onSetQuestsCompleted: (questIds: number[], completed: boolean) => void;
  onToggleStep: (stepId: string) => void;
  onSetStepsCompleted: (stepIds: string[], completed: boolean) => void;
  onTogglePin: (questId: number) => void;
  onTravel: (x: number, y: number, label?: string) => void;
  onOpenLiveQuest: (questId: number, dplnSlug?: string) => void;
  onFollowInHud: (focus: ActiveGuideFocus) => void;
  onAskAi: (prompt: string) => void;
  onOpenExternal: (url: string) => void;
  onOpenStuffs: () => void;
}

export const GuidesHubView: React.FC<GuidesHubViewProps> = ({
  profile,
  customGuides,
  guideFocus,
  activeSection,
  selectedRoadmapId,
  activeCategorySeries,
  onChangeSection,
  onChangeGuideFocus,
  onSelectRoadmap,
  onSelectCategorySeries,
  onAddCustomGuide,
  onDeleteCustomGuide,
  onToggleQuest,
  onSetQuestsCompleted,
  onToggleStep,
  onSetStepsCompleted,
  onTogglePin,
  onTravel,
  onOpenLiveQuest,
  onFollowInHud,
  onAskAi,
  onOpenExternal,
  onOpenStuffs,
}) => {
  const [categories, setCategories] = useState<DofusCategory[]>([]);
  const [catSeriesQuests, setCatSeriesQuests] = useState<LiveQuestSummary[]>([]);
  const [loadingCatSeries, setLoadingCatSeries] = useState(false);
  const [hideDoneInChain, setHideDoneInChain] = useState(false);
  const [seriesFilter, setSeriesFilter] = useState('');

  // Custom guide creator state
  const [showCreateGuide, setShowCreateGuide] = useState(false);
  const [newGuideName, setNewGuideName] = useState('');
  const [newGuideStepsText, setNewGuideStepsText] = useState('');

  useEffect(() => {
    fetchQuestCategories().then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    if (guideFocus.kind !== 'category') return;
    let mounted = true;
    setLoadingCatSeries(true);
    fetchQuestsByCategory(guideFocus.categoryId)
      .then((list) => {
        if (mounted) setCatSeriesQuests(sortCategoryQuests(list));
      })
      .catch(() => {
        if (mounted) setCatSeriesQuests([]);
      })
      .finally(() => {
        if (mounted) setLoadingCatSeries(false);
      });
    return () => {
      mounted = false;
    };
  }, [guideFocus.kind === 'category' ? guideFocus.categoryId : 0]);

  const activeRoadmap = useMemo(() => {
    if (guideFocus.kind === 'roadmap') {
      return ALL_CURATED.find((r) => r.id === guideFocus.roadmapId) || ALL_CURATED[0];
    }
    return ALL_CURATED.find((r) => r.id === profile.activeRoadmapId) || ALL_CURATED[0];
  }, [guideFocus, profile.activeRoadmapId]);

  const activeCustomGuide = useMemo(() => {
    if (guideFocus.kind !== 'custom') return null;
    return customGuides.find((g) => g.id === guideFocus.customGuideId) || null;
  }, [guideFocus, customGuides]);

  const activeSeriesData = useMemo(() => {
    if (guideFocus.kind === 'category') {
      const catName =
        guideFocus.categoryName ||
        categories.find((c) => c.id === guideFocus.categoryId)?.name ||
        `Série #${guideFocus.categoryId}`;
      return {
        pickerValue: `cat:${guideFocus.categoryId}`,
        name: catName,
        iconUrl: getOfficialQuestCategoryIcon(catName),
        accent: 'var(--kg-accent)',
        quests: catSeriesQuests.map((q) => ({
          questId: q.id,
          name: q.name,
          level: q.levelMin,
          zone: catName,
          curatedQuest: undefined,
        })),
      };
    }

    if (guideFocus.kind === 'custom' && activeCustomGuide) {
      return {
        pickerValue: `custom:${activeCustomGuide.id}`,
        name: activeCustomGuide.name,
        iconUrl: DOFUS_UI_ICONS.questsScroll,
        accent: 'var(--kg-secondary)',
        quests: [] as Array<{ questId: number; name: string; level: number; zone: string; curatedQuest?: any }>,
      };
    }

    return {
      pickerValue: `roadmap:${activeRoadmap.id}`,
      name: activeRoadmap.name,
      iconUrl: activeRoadmap.iconUrl,
      accent: 'var(--kg-accent)',
      quests: buildSeriesQuestsFromRoadmap(activeRoadmap),
    };
  }, [guideFocus, activeRoadmap, activeCustomGuide, categories, catSeriesQuests]);

  const activeQuestIndex = useMemo(() => {
    if (activeSeriesData.quests.length === 0) return 0;
    const requestedId =
      guideFocus.kind === 'roadmap' || guideFocus.kind === 'category' ? guideFocus.questId : undefined;
    if (requestedId) {
      const idx = activeSeriesData.quests.findIndex((q) => q.questId === requestedId);
      if (idx >= 0) return idx;
    }
    const firstPending = activeSeriesData.quests.findIndex(
      (q) => !profile.completedQuestIds.includes(q.questId)
    );
    return firstPending >= 0 ? firstPending : 0;
  }, [activeSeriesData.quests, guideFocus, profile.completedQuestIds]);

  const currentQuest = activeSeriesData.quests[activeQuestIndex];
  const fallbackQuestId =
    !currentQuest && (guideFocus.kind === 'roadmap' || guideFocus.kind === 'category')
      ? guideFocus.questId
      : undefined;
  const currentQuestId = currentQuest?.questId ?? fallbackQuestId;

  const doneCount = activeSeriesData.quests.filter((q) =>
    profile.completedQuestIds.includes(q.questId)
  ).length;
  const seriesPct = activeSeriesData.quests.length
    ? Math.round((doneCount / activeSeriesData.quests.length) * 100)
    : 0;

  const pickerOptions: PickerOption[] = useMemo(
    () => [
      ...DOFUS_ROADMAPS.map((r) => {
        const qs = r.phases.flatMap((p) => p.quests);
        const done = qs.filter((q) => profile.completedQuestIds.includes(q.dofusdbId)).length;
        return {
          value: `roadmap:${r.id}`,
          label: r.name,
          subtitle: `${done}/${qs.length} quêtes · Niv. ${r.level}`,
          iconUrl: r.iconUrl,
          accentColor: r.bannerAccent,
          group: 'Séries Dofus (14)',
        };
      }),
      ...PROGRESSION_GUIDES.map((r) => {
        const qs = r.phases.flatMap((p) => p.quests);
        const done = qs.filter((q) => profile.completedQuestIds.includes(q.dofusdbId)).length;
        return {
          value: `roadmap:${r.id}`,
          label: r.name,
          subtitle: `${done}/${qs.length} quêtes · Niv. ${r.level}`,
          iconUrl: r.iconUrl,
          accentColor: r.bannerAccent,
          group: 'Parcours & Zones',
        };
      }),
      ...customGuides.map((cg) => ({
        value: `custom:${cg.id}`,
        label: cg.name,
        subtitle: `${cg.steps.length} étapes · Par ${cg.author}`,
        iconUrl: DOFUS_UI_ICONS.questsScroll,
        group: 'Mes Guides Perso',
      })),
      ...categories.map((cat) => ({
        value: `cat:${cat.id}`,
        label: cat.name,
        subtitle: 'Série officielle DofusDB',
        iconUrl: getOfficialQuestCategoryIcon(cat.name),
        group: 'Séries DofusDB par Zone',
      })),
    ],
    [profile.completedQuestIds, customGuides, categories]
  );

  const handleSelectPicker = (val: string) => {
    if (val.startsWith('roadmap:')) {
      onChangeGuideFocus({ kind: 'roadmap', roadmapId: val.slice('roadmap:'.length) });
    } else if (val.startsWith('cat:')) {
      const catId = Number(val.slice('cat:'.length));
      const cat = categories.find((c) => c.id === catId);
      onChangeGuideFocus({
        kind: 'category',
        categoryId: catId,
        categoryName: cat?.name || `Série #${catId}`,
      });
    } else if (val.startsWith('custom:')) {
      onChangeGuideFocus({ kind: 'custom', customGuideId: val.slice('custom:'.length) });
    }
  };

  const selectQuestAtIndex = (idx: number) => {
    const q = activeSeriesData.quests[idx];
    if (!q) return;
    if (guideFocus.kind === 'category') {
      onChangeGuideFocus({
        kind: 'category',
        categoryId: guideFocus.categoryId,
        categoryName: activeSeriesData.name,
        questId: q.questId,
      });
    } else {
      onChangeGuideFocus({
        kind: 'roadmap',
        roadmapId: activeRoadmap.id,
        questId: q.questId,
      });
    }
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGuideName.trim()) return;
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
    if (!file) return;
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
        // ignore
      }
    };
    reader.readAsText(file);
  };

  const counts: Partial<Record<GuidesSubSection, string | number>> = {
    active: seriesPct + '%', dofus: ALL_CURATED.length, series: categories.length || undefined,
    custom: customGuides.length || undefined,
  };

  const filteredSeries = categories.filter(
    (c) => !seriesFilter.trim() || c.name.toLowerCase().includes(seriesFilter.trim().toLowerCase())
  );

  const personalActions = (
    <div className="personal-actions">
      <button
        type="button"
        className="dofus-btn dofus-btn-primary"
        onClick={() => setShowCreateGuide((v) => !v)}
      >
        <Plus size={15} /> {showCreateGuide ? 'Fermer le formulaire' : 'Créer un guide'}
      </button>
      <label className="dofus-btn" style={{ cursor: 'pointer' }}>
        <Upload size={13} /> Importer JSON
        <input type="file" accept=".json" className="guide-file" onChange={handleImportGuideJson} />
      </label>
    </div>
  );

  return (
    <div className="anim-fade-up guides-hub" style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingBottom: 24 }}>
      {/* UNIFIED RUBRIQUE NAVIGATION BAR */}
      <SectionNav label="Guides et quêtes">
        {guides.map(sec => (
          <button type="button" key={sec.id} aria-pressed={activeSection === sec.id}
            className={activeSection === sec.id ? 'active' : ''}
            onClick={() => {
              onChangeSection(sec.id);
              if (sec.id === 'dofus') { onSelectCategorySeries(null); onSelectRoadmap(null); }
            }}>
            {sec.id === 'active' ? <img src={activeSeriesData.iconUrl} alt=""/> : sec.icon}
            {sec.label}{counts[sec.id] !== undefined && <b>{counts[sec.id]}</b>}
          </button>
        ))}
      </SectionNav>

      {/* =====================================================================
          RUBRIQUE 1: SUIVI ACTIF (2-COLUMN LIVE WALKTHROUGH COCKPIT!)
          ===================================================================== */}
      {activeSection === 'ocre' && <OcreTrackerView key={profile.id} profile={profile} onTravel={onTravel}/> }
      {activeSection === 'active' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Active Series Top Selector Bar */}
          <div
            className="dofus-panel-accent"
            style={{
              padding: '11px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 240 }}>
              <img
                src={activeSeriesData.iconUrl}
                alt=""
                style={{ width: 32, height: 32, objectFit: 'contain', flexShrink: 0 }}
              />
              <div style={{ flex: 1, maxWidth: 360 }}>
                <div style={{ fontSize: 9.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--kg-accent)', marginBottom: 3 }}>
                  Série active synchronisée avec le HUD Compact
                </div>
                <DofusPicker
                  compact
                  value={activeSeriesData.pickerValue}
                  options={pickerOptions}
                  onChange={handleSelectPicker}
                />
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {activeSeriesData.quests.length > 0 && (
                <div style={{ textAlign: 'right', marginRight: 4 }}>
                  <div className="tabular-nums" style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>
                    {seriesPct}%
                  </div>
                  <div className="tabular-nums" style={{ fontSize: 10, color: 'var(--kg-text-muted)' }}>
                    {doneCount}/{activeSeriesData.quests.length} quêtes
                  </div>
                </div>
              )}
              <button
                type="button"
                className="dofus-btn dofus-btn-primary"
                onClick={() => onFollowInHud(guideFocus)}
              >
                <PanelRight size={13} /> Suivre en HUD Compact
              </button>
              {guideFocus.kind === 'roadmap' && (
                <button
                  type="button"
                  className="dofus-btn"
                  onClick={() => {
                    onSelectRoadmap(activeRoadmap.id);
                    onChangeSection('dofus');
                  }}
                >
                  Fiche complète du Dofus
                </button>
              )}
            </div>
          </div>

          {/* Custom Guide Active Playback */}
          {guideFocus.kind === 'custom' && activeCustomGuide ? (
            <div className="dofus-panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div>
                  <h3 className="font-dofus" style={{ fontSize: 16, color: '#fff' }}>{activeCustomGuide.name}</h3>
                  <div style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>
                    Par {activeCustomGuide.author} · {activeCustomGuide.steps.length} étapes
                  </div>
                </div>
                <button
                  type="button"
                  className="dofus-btn dofus-btn-accent"
                  onClick={() => onFollowInHud(guideFocus)}
                >
                  <PanelRight size={12} /> Lancer en HUD
                </button>
              </div>
              {activeCustomGuide.steps.map((st, idx) => {
                const done = profile.completedStepIds.includes(st.id);
                return (
                  <div
                    key={st.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '8px 10px',
                      borderRadius: 9,
                      background: 'rgba(0,0,0,0.32)',
                      border: done ? '1px solid rgba(52,211,153,0.35)' : '1px solid rgba(255,255,255,0.06)',
                      opacity: done ? 0.6 : 1,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleStep(st.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        color: '#fff',
                        textAlign: 'left',
                        flex: 1,
                      }}
                    >
                      {done ? <CheckCircle2 size={15} style={{ color: '#34d399', flexShrink: 0 }} /> : <Circle size={15} style={{ color: 'var(--kg-text-dim)', flexShrink: 0 }} />}
                      <span style={{ fontSize: 12, textDecoration: done ? 'line-through' : 'none' }}>
                        {idx + 1}. {st.description}
                      </span>
                    </button>
                    {st.coords && st.coords.length > 0 && (
                      <div style={{ display: 'flex', gap: 4 }}>
                        {st.coords.map((c, ci) => (
                          <CoordChip key={ci} x={c.x} y={c.y} onTravel={onTravel} compact />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            /* 2-Column Cockpit: Left = Series Chain, Right = Real Step-by-Step Guide */
            <div className="guides-cockpit-grid">
              {/* LEFT: STICKY SERIES QUEST CHAIN */}
              <div className="dofus-panel guides-chain-sticky" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <span style={{ fontSize: 11, fontWeight: 800, color: '#fff' }}>
                    Série ({doneCount}/{activeSeriesData.quests.length})
                  </span>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--kg-text-muted)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={hideDoneInChain}
                      onChange={(e) => setHideDoneInChain(e.target.checked)}
                      style={{ accentColor: 'var(--kg-accent)' }}
                    />
                    À faire
                  </label>
                </div>

                <div className="dofus-progress-track" style={{ height: 4 }}>
                  <div className="dofus-progress-fill shimmer-bar" style={{ width: `${seriesPct}%` }} />
                </div>

                {loadingCatSeries ? (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 24, fontSize: 11, color: 'var(--kg-text-muted)' }}>
                    <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> Chargement…
                  </div>
                ) : (
                  <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 3 }}>
                    {activeSeriesData.quests.map((q, idx) => {
                      const done = profile.completedQuestIds.includes(q.questId);
                      if (hideDoneInChain && done) return null;
                      const isCurrent = idx === activeQuestIndex;
                      return (
                        <div
                          key={q.questId}
                          className="guide-row"
                          data-current={isCurrent}
                          onClick={() => selectQuestAtIndex(idx)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 6,
                            flexShrink: 0,
                            padding: '6px 8px',
                            borderRadius: 8,
                            cursor: 'pointer',
                            background: isCurrent
                              ? 'color-mix(in srgb, var(--kg-accent) 18%, rgba(0,0,0,0.45))'
                              : 'rgba(255,255,255,0.025)',
                            border: isCurrent
                              ? '1px solid color-mix(in srgb, var(--kg-accent) 48%, transparent)'
                              : '1px solid transparent',
                            opacity: done && !isCurrent ? 0.52 : 1,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: 1 }}>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleQuest(q.questId);
                              }}
                              style={{
                                background: 'none',
                                border: 'none',
                                cursor: 'pointer',
                                color: done ? '#34d399' : 'var(--kg-text-dim)',
                                display: 'flex',
                                flexShrink: 0,
                              }}
                              title={done ? 'Marquer non terminée' : 'Valider cette quête'}
                            >
                              {done ? <CheckCircle2 size={13} /> : <Circle size={13} />}
                            </button>
                            <button type="button" className="guide-title"
                              aria-current={isCurrent ? 'step' : undefined}
                              style={{
                                fontSize: 11,
                                fontWeight: isCurrent ? 700 : 500,
                                color: isCurrent ? '#fff' : 'var(--kg-text)',
                                textDecoration: done ? 'line-through' : 'none',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'normal',
                              }}
                            >
                              {idx + 1}. {q.name}
                            </button>
                          </div>
                          <span style={{ fontSize: 9.5, color: 'var(--kg-text-dim)', flexShrink: 0 }}>
                            N.{q.level}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* RIGHT: REAL ACTIONABLE STEP-BY-STEP WALKTHROUGH */}
              <div className="dofus-panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                {currentQuestId ? (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <img
                          src={activeSeriesData.iconUrl}
                          alt=""
                          style={{ width: 28, height: 28, objectFit: 'contain', flexShrink: 0 }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--kg-accent)' }}>
                            {activeSeriesData.name} · Quête {activeQuestIndex + 1}/{Math.max(1, activeSeriesData.quests.length)}
                          </div>
                          <h3 className="font-dofus" style={{ fontSize: 17, fontWeight: 800, color: '#fff', marginTop: 1 }}>
                            {currentQuest?.name || `Quête #${currentQuestId}`}
                          </h3>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <button
                          type="button"
                          className="dofus-btn-icon"
                          style={{ width: 28, height: 28 }}
                          disabled={activeQuestIndex <= 0}
                          onClick={() => selectQuestAtIndex(Math.max(0, activeQuestIndex - 1))}
                          title="Quête précédente de la série"
                        >
                          <ChevronLeft size={14} />
                        </button>
                        <button
                          type="button"
                          className="dofus-btn-icon"
                          style={{ width: 28, height: 28 }}
                          disabled={activeQuestIndex >= activeSeriesData.quests.length - 1}
                          onClick={() => selectQuestAtIndex(Math.min(activeSeriesData.quests.length - 1, activeQuestIndex + 1))}
                          title="Quête suivante de la série"
                        >
                          <ChevronRight size={14} />
                        </button>
                        <button
                          type="button"
                          className={`dofus-btn ${profile.completedQuestIds.includes(currentQuestId) ? 'dofus-btn-emerald' : ''}`}
                          onClick={() => {
                            const wasDone = profile.completedQuestIds.includes(currentQuestId);
                            onToggleQuest(currentQuestId);
                            if (!wasDone && activeQuestIndex < activeSeriesData.quests.length - 1) {
                              selectQuestAtIndex(activeQuestIndex + 1);
                            }
                          }}
                        >
                          {profile.completedQuestIds.includes(currentQuestId) ? (
                            <CheckCircle2 size={13} />
                          ) : (
                            <Circle size={13} />
                          )}
                          {profile.completedQuestIds.includes(currentQuestId) ? 'Terminée' : 'Valider quête'}
                        </button>
                      </div>
                    </div>

                    <QuestStepGuidePanel
                      questId={currentQuestId}
                      profile={profile}
                      curatedQuest={currentQuest?.curatedQuest}
                      mode="full"
                      onToggleStep={onToggleStep}
                      onSetStepsCompleted={onSetStepsCompleted}
                      onToggleQuest={onToggleQuest}
                      onTravel={onTravel}
                      onSelectPrerequisiteQuest={(pid) => {
                        const inIdx = activeSeriesData.quests.findIndex((q) => q.questId === pid);
                        if (inIdx >= 0) selectQuestAtIndex(inIdx);
                        else onOpenLiveQuest(pid);
                      }}
                      hasNextQuestInSeries={activeQuestIndex < activeSeriesData.quests.length - 1}
                      onNextQuestInSeries={() => selectQuestAtIndex(activeQuestIndex + 1)}
                      onOpenExternal={onOpenExternal}
                      onAskAi={onAskAi}
                    />
                  </>
                ) : (
                  <div style={{ padding: 28, textAlign: 'center', fontSize: 12, color: 'var(--kg-text-muted)' }}>
                    Choisis une série de quêtes à gauche pour commencer ton guide pas-à-pas.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          RUBRIQUE 2: DOFUS & PARCOURS (14 Dofus + 5 Parcours optimisés)
          ===================================================================== */}
      {activeSection === 'dofus' && (
        <DofusRoadmapsView
          profile={profile}
          customGuides={[]}
          selectedRoadmapId={selectedRoadmapId}
          onSelectRoadmap={(id) => {
            onSelectCategorySeries(null);
            onSelectRoadmap(id);
            if (id) onChangeGuideFocus({ kind: 'roadmap', roadmapId: id });
          }}
          activeCategorySeries={activeCategorySeries}
          onSelectCategorySeries={(cat) => {
            onSelectRoadmap(null);
            onSelectCategorySeries(cat);
            if (cat) onChangeGuideFocus({ kind: 'category', categoryId: cat.id, categoryName: cat.name });
          }}
          onToggleQuest={onToggleQuest}
          onSetQuestsCompleted={onSetQuestsCompleted}
          onToggleStep={onToggleStep}
          onSetStepsCompleted={onSetStepsCompleted}
          onTogglePin={onTogglePin}
          onTravel={onTravel}
          onOpenLiveQuest={onOpenLiveQuest}
          onFollowInHud={onFollowInHud}
          onAskAi={onAskAi}
          onOpenExternal={onOpenExternal}
        />
      )}

      {/* =====================================================================
          RUBRIQUE 3: SÉRIES OFFICIELLES DOFUSDB PAR ZONE
          ===================================================================== */}
      {activeSection === 'series' && (
        <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="dodex-page-header" style={{ padding: '2px 2px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                <img src={DOFUS_UI_ICONS.dofusGlaces} alt="" style={{ width: 32, height: 32, objectFit: 'contain' }} />
                <div>
                  <h2 className="font-dofus" style={{ fontSize: 20, fontWeight: 800, color: '#fff' }}>
                    Séries de Quêtes par Zone ({categories.length})
                  </h2>
                  <p style={{ fontSize: 12, color: 'var(--kg-text-muted)', marginTop: 2 }}>
                    Choisis une zone pour lancer le suivi étape par étape dans Suivi Actif ou directement en HUD Compact.
                  </p>
                </div>
              </div>
              <div style={{ position: 'relative', width: 290 }}>
                <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--kg-text-muted)' }} />
                <input
                  type="text"
                  className="dofus-input"
                  style={{ paddingLeft: 30, fontSize: 12 }}
                  placeholder="Filtrer (Incarnam, Astrub, Frigost, Pandala...)"
                  value={seriesFilter}
                  onChange={(e) => setSeriesFilter(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div
            className="stagger-grid"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(235px, 1fr))',
              gap: 10,
            }}
          >
            {filteredSeries.map((cat) => (
              <div
                key={cat.id}
                className="dofus-panel card-lift guide-zone"
                style={{
                  padding: '11px 12px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 9,
                }}
                onClick={() => {
                  onChangeGuideFocus({ kind: 'category', categoryId: cat.id, categoryName: cat.name });
                  onChangeSection('active');
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <img
                    src={getOfficialQuestCategoryIcon(cat.name)}
                    alt=""
                    style={{ width: 30, height: 30, objectFit: 'contain', flexShrink: 0 }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#fff', overflowWrap: 'anywhere', lineHeight: 1.25 }}>
                      {cat.name}
                    </div>
                    <button type="button" className="guide-zone-link" aria-label={`Ouvrir le suivi de ${cat.name}`}>
                      Ouvrir le suivi pas-à-pas <ChevronRight size={11} />
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  className="dofus-btn-icon"
                  style={{ width: 31, height: 31, flexShrink: 0 }}
                  title="Lancer cette série en HUD Compact"
                  onClick={(e) => {
                    e.stopPropagation();
                    onFollowInHud({ kind: 'category', categoryId: cat.id, categoryName: cat.name });
                  }}
                >
                  <PanelRight size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =====================================================================
          RUBRIQUE 4: BASE COMPLETE DES 1 998 QUÊTES LIVE
          ===================================================================== */}
      {activeSection === 'all-quests' && (
        <AllQuestsView
          profile={profile}
          onToggleQuest={onToggleQuest}
          onTogglePin={onTogglePin}
          onOpenLiveQuest={(qid) => onOpenLiveQuest(qid)}
          onFollowInHud={onFollowInHud}
        />
      )}

      {/* =====================================================================
          RUBRIQUE 5: ACADÉMIE DÉBUTANT 1 → 200
          ===================================================================== */}
      {activeSection === 'beginner' && (
        <BeginnerGuideView
          profile={profile}
          onTravel={onTravel}
          onOpenRoadmap={(id) => {
            onChangeGuideFocus({ kind: 'roadmap', roadmapId: id });
            onChangeSection('active');
          }}
          onOpenStuffs={onOpenStuffs}
        />
      )}

      {/* =====================================================================
          RUBRIQUE 6: MES GUIDES PERSO & IMPORTÉS
          ===================================================================== */}
      {activeSection === 'custom' && (
        <div className="anim-fade-up personal-guides" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="dodex-page-header" style={{ padding: '2px 2px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                <img src={DOFUS_UI_ICONS.trophyGold} alt="" style={{ width: 32, height: 32, objectFit: 'contain' }} />
                <div>
                  <h2 className="font-dofus" style={{ fontSize: 20, fontWeight: 800, color: '#fff' }}>
                    Mes guides
                  </h2>
                  <p style={{ fontSize: 12, color: 'var(--kg-text-muted)', marginTop: 2 }}>
                    Retrouve tes circuits et suis-les dans le HUD compact.
                  </p>
                </div>
              </div>
              {(customGuides.length > 0 || showCreateGuide) && personalActions}
            </div>

            {showCreateGuide && (
              <form onSubmit={handleCreateCustom} className="anim-fade-up" style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <input
                  type="text"
                  className="dofus-input"
                  placeholder="Nom de ton guide (ex: Circuit Quêtes Guilde, Farm Cania...)"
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
                    Enregistrer
                  </button>
                </div>
              </form>
            )}
          </div>

          {customGuides.length === 0 ? (
            !showCreateGuide && (
              <div className="dofus-panel personal-empty">
                <span className="personal-compass"><Compass size={36} aria-hidden="true" /></span>
                <h3>Ton premier parcours</h3>
                <p>Crée un guide étape par étape ou importe un fichier JSON de la communauté.</p>
                {personalActions}
              </div>
            )
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 10 }}>
              {customGuides.map((cg) => {
                const done = cg.steps.filter((s) => profile.completedStepIds.includes(s.id)).length;
                return (
                  <div key={cg.id} className="dofus-panel personal-card" style={{ padding: 13, display: 'flex', flexDirection: 'column', gap: 9 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <img src={DOFUS_UI_ICONS.questsScroll} alt="" style={{ width: 22, height: 22, objectFit: 'contain' }} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {cg.name}
                          </div>
                          <div style={{ fontSize: 10.5, color: 'var(--kg-text-muted)' }}>
                            Par {cg.author} · {done}/{cg.steps.length} étapes
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="dofus-btn-icon"
                        style={{ color: '#f87171' }}
                        onClick={() => onDeleteCustomGuide(cg.id)}
                        title="Supprimer ce guide"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <progress aria-label="Progression du guide" max={Math.max(1, cg.steps.length)} value={done} />
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="dofus-btn"
                        style={{ flex: 1 }}
                        onClick={() => {
                          onChangeGuideFocus({ kind: 'custom', customGuideId: cg.id });
                          onChangeSection('active');
                        }}
                      >
                        <Sparkles size={12} /> Ouvrir
                      </button>
                      <button
                        type="button"
                        className="dofus-btn dofus-btn-primary"
                        style={{ flex: 1 }}
                        onClick={() => onFollowInHud({ kind: 'custom', customGuideId: cg.id })}
                      >
                        <PanelRight size={12} /> Suivre en HUD
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
