import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Layers,
  Loader2,
  Lock,
  Map as MapIcon,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Search,
  ShoppingBag,
  Sparkles,
  Swords,
  Timer,
  Unlock,
  X,
  Zap,
} from 'lucide-react';
import { CharacterProfile, DofusWindowInfo, LiveQuestDetail, LiveQuestSummary } from '../types/dofus';
import { DOFUS_ROADMAPS } from '../data/roadmaps';
import { PROGRESSION_GUIDES } from '../data/progressionGuides';
import { DUNGEON_BOSSES } from '../data/dungeons';
import { META_STUFFS } from '../data/metaStuffs';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import { getClassById } from '../data/classes';
import { DOFUS_ZAAPS } from '../data/zaaps';
import {
  fetchAllDungeons,
  fetchDungeonLiveDetail,
  fetchQuestById,
  LiveDungeonDetail,
  LiveDungeonSummary,
  searchQuests,
} from '../services/dofusdb';
import { CoordChip } from './CoordChip';
import { DofusPicker, PickerOption } from './DofusPicker';
import { DofusTooltip } from './DofusTooltip';
import { DodexEggLogo } from './DodexEggLogo';
import { TreasureHuntView } from './TreasureHuntView';
import { ShoppingListPanel } from './ShoppingListPanel';
import { useShoppingList } from '../services/shoppingList';

const ALL_HUD_GUIDES = [...DOFUS_ROADMAPS, ...PROGRESSION_GUIDES];

interface CompactHudViewProps {
  profile: CharacterProfile;
  profiles: CharacterProfile[];
  selectedRoadmapId: string;
  initialSubTab?: HudSubTab;
  dofusWindows: DofusWindowInfo[];
  isLocked: boolean;
  windowOpacity: number;
  onChangeOpacity: (val: number) => void;
  onSelectProfile: (id: string) => void;
  onSelectRoadmap: (id: string) => void;
  onToggleQuest: (questId: number) => void;
  onToggleStep: (stepId: string) => void;
  onToggleAchievement: (achId: string) => void;
  onTravel: (x: number, y: number, label?: string) => void;
  onOpenLiveQuest: (questId: number, dplnSlug?: string) => void;
  onAskAi: (prompt: string) => void;
  onExpand: () => void;
  onToggleLock: () => void;
  onClose: () => void;
}

type HudSubTab = 'guide' | 'search' | 'hunt' | 'boss' | 'cart' | 'stuff' | 'zaaps';

export const CompactHudView: React.FC<CompactHudViewProps> = ({
  profile,
  selectedRoadmapId,
  initialSubTab,
  dofusWindows,
  isLocked,
  windowOpacity,
  onChangeOpacity,
  onSelectRoadmap,
  onToggleQuest,
  onToggleStep,
  onToggleAchievement,
  onTravel,
  onOpenLiveQuest,
  onAskAi,
  onExpand,
  onToggleLock,
  onClose,
}) => {
  const cls = getClassById(profile.classId);
  const [subTab, setSubTab] = useState<HudSubTab>(initialSubTab || 'guide');
  const { pendingCount: cartCount } = useShoppingList(profile.id);
  const [autoChainTravel, setAutoChainTravel] = useState<boolean>(
    () => localStorage.getItem('dodex_hud_autochain') === '1'
  );

  // Mini Farm Session Timer (Chrono + Combats/h + Kamas/h)
  const [farmOpen, setFarmOpen] = useState(false);
  const [farmRunning, setFarmRunning] = useState(false);
  const [farmSeconds, setFarmSeconds] = useState(0);
  const [farmFights, setFarmFights] = useState(0);
  const [farmKamas, setFarmKamas] = useState(0);

  useEffect(() => {
    localStorage.setItem('dodex_hud_autochain', autoChainTravel ? '1' : '0');
  }, [autoChainTravel]);

  useEffect(() => {
    if (!farmRunning) return;
    const t = setInterval(() => setFarmSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [farmRunning]);

  const formatTimer = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  };
  const farmHours = Math.max(1 / 60, farmSeconds / 3600);
  const kamasPerHour = farmSeconds >= 10 && farmKamas > 0 ? Math.round(farmKamas / farmHours) : 0;
  const fightsPerHour = farmSeconds >= 10 && farmFights > 0 ? Math.round(farmFights / farmHours) : 0;

  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab]);

  const roadmap = useMemo(
    () => ALL_HUD_GUIDES.find((r) => r.id === selectedRoadmapId) || ALL_HUD_GUIDES[0],
    [selectedRoadmapId]
  );

  const allQuests = useMemo(
    () =>
      roadmap.phases.flatMap((phase, pIdx) =>
        phase.quests.map((q) => ({ ...q, phaseTitle: phase.title, phaseIndex: pIdx + 1 }))
      ),
    [roadmap]
  );

  const firstPendingIdx = useMemo(() => {
    const idx = allQuests.findIndex((q) => !profile.completedQuestIds.includes(q.dofusdbId));
    return idx >= 0 ? idx : 0;
  }, [allQuests, profile.completedQuestIds]);

  const [focusedIdx, setFocusedIdx] = useState<number>(firstPendingIdx);
  const [bossId, setBossId] = useState<string>(DUNGEON_BOSSES[0].id);
  const [bossSearch, setBossSearch] = useState('');
  const [liveDungeons, setLiveDungeons] = useState<LiveDungeonSummary[]>([]);
  const [selectedLiveDungeon, setSelectedLiveDungeon] = useState<LiveDungeonSummary | null>(null);
  const [liveDungeonDetail, setLiveDungeonDetail] = useState<LiveDungeonDetail | null>(null);
  const [loadingHudDungeon, setLoadingHudDungeon] = useState(false);
  const [zaapFilter, setZaapFilter] = useState('');

  // Load all 207 official Dofus dungeons on demand when opening Boss tab
  useEffect(() => {
    if (subTab !== 'boss' || liveDungeons.length > 0) return;
    fetchAllDungeons().then(setLiveDungeons).catch(() => {});
  }, [subTab, liveDungeons.length]);

  useEffect(() => {
    if (!selectedLiveDungeon) {
      setLiveDungeonDetail(null);
      return;
    }
    let mounted = true;
    setLoadingHudDungeon(true);
    fetchDungeonLiveDetail(selectedLiveDungeon)
      .then((d) => {
        if (mounted) setLiveDungeonDetail(d);
      })
      .finally(() => {
        if (mounted) setLoadingHudDungeon(false);
      });
    return () => {
      mounted = false;
    };
  }, [selectedLiveDungeon?.id]);

  // LIVE QUEST SEARCH DIRECTLY IN COMPACT HUD!
  const [hudQuestQuery, setHudQuestQuery] = useState('');
  const [hudQuestResults, setHudQuestResults] = useState<LiveQuestSummary[]>([]);
  const [hudSearching, setHudSearching] = useState(false);
  const [hudLiveQuest, setHudLiveQuest] = useState<LiveQuestDetail | null>(null);
  const [hudLoadingQuest, setHudLoadingQuest] = useState(false);
  const [inlineMapUrl, setInlineMapUrl] = useState<string | null>(null);

  useEffect(() => {
    if (subTab !== 'search') return;
    const timer = setTimeout(() => {
      setHudSearching(true);
      searchQuests({ query: hudQuestQuery, limit: 18 })
        .then((res) => setHudQuestResults(res.quests))
        .catch(() => setHudQuestResults([]))
        .finally(() => setHudSearching(false));
    }, 240);
    return () => clearTimeout(timer);
  }, [hudQuestQuery, subTab]);

  const openQuestInHud = (questId: number) => {
    setHudLoadingQuest(true);
    setInlineMapUrl(null);
    fetchQuestById(questId)
      .then((detail) => setHudLiveQuest(detail))
      .catch(() => setHudLiveQuest(null))
      .finally(() => setHudLoadingQuest(false));
  };

  const safeIdx = Math.min(Math.max(0, focusedIdx), Math.max(0, allQuests.length - 1));
  const currentQuest = allQuests[safeIdx];
  const completedCount = allQuests.filter((q) => profile.completedQuestIds.includes(q.dofusdbId)).length;
  const pct = allQuests.length ? Math.round((completedCount / allQuests.length) * 100) : 0;
  const isCurrentDone = currentQuest ? profile.completedQuestIds.includes(currentQuest.dofusdbId) : false;

  const activeBoss = DUNGEON_BOSSES.find((b) => b.id === bossId) || DUNGEON_BOSSES[0];
  const completedAch = profile.completedAchievements || [];

  const recommendedStuff =
    META_STUFFS.find((s) => s.recommendedClassIds.includes(profile.classId) && s.levelBracket <= profile.level + 20) ||
    META_STUFFS[0];

  const filteredZaaps = DOFUS_ZAAPS.filter(
    (z) =>
      z.name.toLowerCase().includes(zaapFilter.toLowerCase()) ||
      z.region.toLowerCase().includes(zaapFilter.toLowerCase())
  );

  // Custom Picker Options (Zero ugly native selects!)
  const guideOptions: PickerOption[] = [
    ...DOFUS_ROADMAPS.map((r) => {
      const qs = r.phases.flatMap((p) => p.quests);
      const done = qs.filter((q) => profile.completedQuestIds.includes(q.dofusdbId)).length;
      return {
        value: r.id,
        label: r.name,
        subtitle: `${done}/${qs.length} quêtes • Niv. ${r.level}`,
        iconUrl: r.iconUrl,
        group: 'Quêtes des Dofus',
      };
    }),
    ...PROGRESSION_GUIDES.map((r) => ({
      value: r.id,
      label: r.name,
      subtitle: `Niv. ${r.level} • ${r.estimatedHours}`,
      iconUrl: r.iconUrl,
      group: 'Parcours & Zones',
    })),
  ];

  const bossOptions: PickerOption[] = DUNGEON_BOSSES.map((b) => ({
    value: b.id,
    label: b.name,
    subtitle: b.zone,
    badge: `Niv. ${b.level}`,
    iconUrl: b.imgUrl,
  }));

  return (
    <div
      className="dofus-shell"
      style={{
        borderRadius: 0,
        background: 'var(--kg-bg-base)',
        border: '1px solid rgba(255,255,255,0.065)',
      }}
    >
      <div className="dodex-grain-overlay" aria-hidden="true" />

      {/* ULTRA-CLEAN AIRY COMPACT HUD DRAG BAR (Capsule Controls + Sleek Opacity Pill) */}
      <div
        className="dofus-titlebar"
        style={{
          padding: '6px 9px',
          gap: 7,
          background: 'rgba(7, 7, 11, 0.88)',
          borderBottom: '1px solid rgba(255,255,255,0.05)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, flex: 1 }}>
          <DodexEggLogo size={20} />
          <DofusTooltip
            position="bottom"
            content={dofusWindows.length > 0 ? `Connecté à ${dofusWindows[0].MainWindowTitle}` : 'Client Dofus hors-ligne'}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: 999,
                background: dofusWindows.length > 0 ? '#22c55e' : '#52525b',
                boxShadow: dofusWindows.length > 0 ? '0 0 7px #22c55e' : 'none',
                display: 'inline-block',
                flexShrink: 0,
              }}
            />
          </DofusTooltip>

          {/* Stylish Animated OLED Opacity Slider matching Active DA */}
          <div
            className="no-drag"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '3px 9px',
              borderRadius: 999,
              background: 'rgba(255,255,255,0.032)',
              border: '1px solid rgba(255,255,255,0.06)',
              flex: 1,
              maxWidth: 140,
            }}
            title={`Opacité de l'overlay : ${Math.round(windowOpacity * 100)}%`}
          >
            <input
              type="range"
              className="dodex-slider"
              min={0.45}
              max={1}
              step={0.05}
              value={windowOpacity}
              onChange={(e) => onChangeOpacity(Number(e.target.value))}
              style={{
                width: '100%',
                background: `linear-gradient(90deg, var(--kg-accent) 0%, var(--kg-secondary) ${Math.round(((windowOpacity - 0.45) / 0.55) * 100)}%, rgba(255,255,255,0.12) ${Math.round(((windowOpacity - 0.45) / 0.55) * 100)}%)`,
              }}
            />
            <span className="tabular-nums" style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--kg-text-muted)', minWidth: 26, textAlign: 'right' }}>
              {Math.round(windowOpacity * 100)}%
            </span>
          </div>
        </div>

        <div className="no-drag" style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          <div className="titlebar-pill">
            <DofusTooltip position="bottom" content="Verrouiller clics (Alt+L)">
              <button
                type="button"
                className={`dofus-btn-icon ${isLocked ? 'active' : ''}`}
                style={{ width: 22, height: 22 }}
                onClick={onToggleLock}
              >
                {isLocked ? <Lock size={10} /> : <Unlock size={10} />}
              </button>
            </DofusTooltip>
            <DofusTooltip position="bottom" content="Vue complète (Alt+H)">
              <button type="button" className="dofus-btn-icon" style={{ width: 22, height: 22 }} onClick={onExpand}>
                <Maximize2 size={10} />
              </button>
            </DofusTooltip>
          </div>
          <button type="button" className="win-ctrl-btn close" style={{ width: 24, height: 24 }} onClick={onClose} title="Fermer">
            <X size={11} />
          </button>
        </div>
      </div>

      {/* AIRY 7 MICRO TABS WITH CLEAN UNDERLINE ACCENT */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, 1fr)',
          gap: 1,
          padding: '5px 5px 4px',
          background: 'rgba(255,255,255,0.015)',
          borderBottom: '1px solid rgba(255,255,255,0.05)',
          position: 'relative',
          zIndex: 2,
        }}
      >
        {(
          [
            { id: 'guide' as HudSubTab, label: 'Guides', img: DOFUS_UI_ICONS.guidesDofus },
            { id: 'search' as HudSubTab, label: 'Quêtes', img: DOFUS_UI_ICONS.questsScroll },
            { id: 'hunt' as HudSubTab, label: 'Chasse', img: DOFUS_UI_ICONS.treasureChest },
            { id: 'boss' as HudSubTab, label: 'Boss', img: DOFUS_UI_ICONS.dungeonKey },
            { id: 'cart' as HudSubTab, label: 'HDV', img: DOFUS_UI_ICONS.hdvBourse, badge: cartCount },
            { id: 'stuff' as HudSubTab, label: 'Stuff', img: DOFUS_UI_ICONS.equipmentShield },
            { id: 'zaaps' as HudSubTab, label: 'Zaaps', img: DOFUS_UI_ICONS.zaapPortal },
          ] as { id: HudSubTab; label: string; img: string; badge?: number }[]
        ).map((t) => {
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              style={{
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 3,
                padding: '5px 1px 6px',
                borderRadius: 8,
                fontSize: 9,
                fontWeight: 700,
                cursor: 'pointer',
                border: 'none',
                borderBottom: active ? '2px solid var(--kg-accent)' : '2px solid transparent',
                background: active ? 'color-mix(in srgb, var(--kg-accent) 14%, rgba(255,255,255,0.02))' : 'transparent',
                color: active ? '#faf9fd' : 'var(--kg-text-muted)',
                transition: 'all 0.14s ease',
              }}
            >
              {t.img ? (
                <img src={t.img} alt="" style={{ width: 14, height: 14, objectFit: 'contain', opacity: active ? 1 : 0.78 }} />
              ) : (
                <ShoppingBag size={14} style={{ color: active ? 'var(--kg-accent)' : undefined, opacity: active ? 1 : 0.8 }} />
              )}
              {t.label}
              {t.badge && t.badge > 0 ? (
                <span
                  className="tabular-nums"
                  style={{
                    position: 'absolute',
                    top: 2,
                    right: 3,
                    fontSize: 8,
                    fontWeight: 800,
                    padding: '0 3.5px',
                    borderRadius: 99,
                    background: 'var(--kg-accent)',
                    color: '#fff',
                  }}
                >
                  {t.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* SCROLLABLE AIRY HUD BODY */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '10px 11px', display: 'flex', flexDirection: 'column', gap: 10, position: 'relative', zIndex: 2 }}>
        {subTab === 'hunt' && (
          <TreasureHuntView compact onTravel={onTravel} />
        )}
        {subTab === 'cart' && (
          <ShoppingListPanel profileId={profile.id} compact onTravel={onTravel} />
        )}

        {/* TAB 1: GUIDES (CUSTOM DOFUSPICKER — ZERO UGLY SELECT!) */}
        {subTab === 'guide' && (
          <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <DofusPicker
              compact
              value={roadmap.id}
              options={guideOptions}
              onChange={(val) => {
                onSelectRoadmap(val);
                setFocusedIdx(0);
              }}
            />

            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <button
                    type="button"
                    className="dofus-btn-icon"
                    style={{ width: 20, height: 20 }}
                    disabled={safeIdx <= 0}
                    onClick={() => setFocusedIdx((i) => Math.max(0, i - 1))}
                  >
                    <ChevronLeft size={12} />
                  </button>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--kg-accent)' }}>
                    {safeIdx + 1} / {allQuests.length}
                  </span>
                  <button
                    type="button"
                    className="dofus-btn-icon"
                    style={{ width: 20, height: 20 }}
                    disabled={safeIdx >= allQuests.length - 1}
                    onClick={() => setFocusedIdx((i) => Math.min(allQuests.length - 1, i + 1))}
                  >
                    <ChevronRight size={12} />
                  </button>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    onClick={() => setAutoChainTravel((v) => !v)}
                    title="Enchaînement Auto-Travel : envoie automatiquement le /travel de l'étape suivante quand tu valides une étape"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                      padding: '2px 6px',
                      borderRadius: 6,
                      fontSize: 9.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: autoChainTravel
                        ? '1px solid rgba(16,185,129,0.5)'
                        : '1px solid rgba(255,255,255,0.08)',
                      background: autoChainTravel ? 'rgba(16,185,129,0.16)' : 'rgba(255,255,255,0.03)',
                      color: autoChainTravel ? '#6ee7b7' : 'var(--kg-text-dim)',
                    }}
                  >
                    <Zap size={9.5} />
                    Auto-Next
                  </button>
                  <span style={{ fontSize: 10, color: 'var(--kg-text-muted)' }}>
                    {completedCount}/{allQuests.length} ({pct}%)
                  </span>
                </div>
              </div>
              <div className="dofus-progress-track" style={{ height: 4 }}>
                <div className="dofus-progress-fill shimmer-bar" style={{ width: `${pct}%` }} />
              </div>
            </div>

            {currentQuest && (
              <div
                style={{
                  padding: '9px 10px',
                  borderRadius: 9,
                  background: 'linear-gradient(155deg, rgba(28, 32, 44, 0.88), rgba(14, 16, 22, 0.94))',
                  border: `1px solid ${
                    isCurrentDone
                      ? 'color-mix(in srgb, var(--kg-secondary) 55%, transparent)'
                      : 'color-mix(in srgb, var(--kg-accent) 40%, transparent)'
                  }`,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 9.5, color: 'var(--kg-accent)', fontWeight: 700, textTransform: 'uppercase' }}>
                      {currentQuest.zone}
                    </div>
                    <div
                      style={{
                        fontSize: 12.5,
                        fontWeight: 700,
                        color: '#fff',
                        marginTop: 1,
                        textDecoration: isCurrentDone ? 'line-through' : 'none',
                      }}
                    >
                      {currentQuest.name}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`dofus-btn ${isCurrentDone ? 'dofus-btn-emerald' : ''}`}
                    style={{ padding: '3px 7px', fontSize: 10, flexShrink: 0 }}
                    onClick={() => {
                      onToggleQuest(currentQuest.dofusdbId);
                      if (!isCurrentDone && safeIdx < allQuests.length - 1) {
                        const nextQ = allQuests[safeIdx + 1];
                        setFocusedIdx(safeIdx + 1);
                        if (autoChainTravel) {
                          const nextCoord = nextQ?.steps?.[0]?.coords?.[0];
                          if (nextCoord) onTravel(nextCoord.x, nextCoord.y, nextCoord.label || nextQ.name);
                        }
                      }
                    }}
                  >
                    {isCurrentDone ? <CheckCircle2 size={11} /> : <Circle size={11} />}
                    {isCurrentDone ? 'Fait' : 'OK'}
                  </button>
                </div>

                <div style={{ display: 'flex', gap: 4, marginTop: 5, flexWrap: 'wrap' }}>
                  <span className="dofus-badge">Niv. {currentQuest.level}</span>
                  {currentQuest.combatDifficulty && (
                    <span className="dofus-badge dofus-badge-gold">
                      <Swords size={9} /> {currentQuest.combatDifficulty}
                    </span>
                  )}
                  <button
                    type="button"
                    className="dofus-badge"
                    style={{ cursor: 'pointer', color: '#e2e8f0' }}
                    onClick={() => {
                      setSubTab('search');
                      openQuestInHud(currentQuest.dofusdbId);
                    }}
                  >
                    <Layers size={9} /> Étapes DofusDB
                  </button>
                </div>

                <div style={{ marginTop: 7, display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {currentQuest.steps.map((step, sIdx) => {
                    const done = profile.completedStepIds.includes(step.id);
                    return (
                      <div
                        key={step.id}
                        style={{
                          padding: '6px 8px',
                          borderRadius: 7,
                          background: 'rgba(0,0,0,0.34)',
                          border: '1px solid rgba(255,255,255,0.06)',
                          opacity: done ? 0.5 : 1,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6 }}>
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 5, flex: 1, minWidth: 0 }}>
                            <button
                              type="button"
                              onClick={() => {
                                onToggleStep(step.id);
                                if (!done && autoChainTravel) {
                                  const nextStep = currentQuest.steps[sIdx + 1];
                                  const nextCoord = nextStep?.coords?.[0];
                                  if (nextCoord) onTravel(nextCoord.x, nextCoord.y, nextCoord.label || nextStep.title);
                                }
                              }}
                              style={{ background: 'none', border: 'none', cursor: 'pointer', color: done ? 'var(--kg-secondary)' : 'var(--kg-text-muted)', marginTop: 1 }}
                            >
                              {done ? <CheckCircle2 size={12} /> : <Circle size={12} />}
                            </button>
                            <span style={{ fontSize: 11, fontWeight: 700, color: '#fff', textDecoration: done ? 'line-through' : 'none', lineHeight: 1.35 }}>
                              {sIdx + 1}. {step.title}
                            </span>
                          </div>
                          {step.coords && step.coords.length > 0 && (
                            <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap', justifyContent: 'flex-end', flexShrink: 0 }}>
                              {step.coords.map((c, ci) => (
                                <CoordChip key={ci} x={c.x} y={c.y} label={c.label} onTravel={onTravel} compact />
                              ))}
                            </div>
                          )}
                        </div>
                        <p style={{ fontSize: 10.5, color: 'var(--kg-text-muted)', marginTop: 3, paddingLeft: 17, lineHeight: 1.38 }}>
                          {step.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
              {allQuests.map((q, idx) => {
                const done = profile.completedQuestIds.includes(q.dofusdbId);
                const active = idx === safeIdx;
                const firstCoord = q.steps[0]?.coords?.[0];
                return (
                  <div
                    key={q.id}
                    onClick={() => setFocusedIdx(idx)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 5,
                      padding: '4px 7px',
                      borderRadius: 6,
                      cursor: 'pointer',
                      background: active ? 'color-mix(in srgb, var(--kg-accent) 18%, rgba(0,0,0,0.4))' : 'rgba(255,255,255,0.025)',
                      border: active ? '1px solid color-mix(in srgb, var(--kg-accent) 45%, transparent)' : '1px solid transparent',
                      opacity: done && !active ? 0.5 : 1,
                    }}
                  >
                    <span style={{ fontSize: 10.5, fontWeight: active ? 700 : 500, color: active ? '#fff' : 'var(--kg-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textDecoration: done ? 'line-through' : 'none' }}>
                      {done ? '✓ ' : `${idx + 1}. `}{q.name}
                    </span>
                    {firstCoord && (
                      <CoordChip x={firstCoord.x} y={firstCoord.y} label={firstCoord.label} onTravel={onTravel} compact />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: LIVE SEARCH FOR ANY OF THE 1,998 QUESTS DIRECTLY IN COMPACT HUD! */}
        {subTab === 'search' && (
          <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {hudLiveQuest ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <button
                    type="button"
                    className="dofus-btn"
                    style={{ padding: '3px 8px', fontSize: 10.5 }}
                    onClick={() => {
                      setHudLiveQuest(null);
                      setInlineMapUrl(null);
                    }}
                  >
                    <ArrowLeft size={11} /> Recherche
                  </button>
                  <button
                    type="button"
                    className={`dofus-btn ${profile.completedQuestIds.includes(hudLiveQuest.id) ? 'dofus-btn-emerald' : ''}`}
                    style={{ padding: '3px 8px', fontSize: 10.5 }}
                    onClick={() => onToggleQuest(hudLiveQuest.id)}
                  >
                    {profile.completedQuestIds.includes(hudLiveQuest.id) ? '✓ Terminée' : 'Valider quête'}
                  </button>
                </div>

                <div className="dofus-panel-accent" style={{ padding: 9 }}>
                  <div style={{ fontSize: 9.5, color: 'var(--kg-accent)', fontWeight: 700 }}>
                    Quête DofusDB #{hudLiveQuest.id} • Niv. {hudLiveQuest.levelMin}
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: '#fff', marginTop: 2 }}>
                    {hudLiveQuest.name}
                  </div>
                </div>

                {inlineMapUrl && (
                  <div className="dofus-panel" style={{ padding: 5, position: 'relative' }}>
                    <button
                      type="button"
                      className="dofus-btn-icon"
                      style={{ position: 'absolute', top: 8, right: 8, width: 20, height: 20, background: 'rgba(0,0,0,0.75)' }}
                      onClick={() => setInlineMapUrl(null)}
                    >
                      <X size={10} />
                    </button>
                    <img src={inlineMapUrl} alt="Map" style={{ width: '100%', borderRadius: 6 }} />
                  </div>
                )}

                {hudLiveQuest.steps.map((st, idx) => {
                  const sKey = `live-${hudLiveQuest.id}-${st.id}`;
                  const sDone = profile.completedStepIds.includes(sKey);
                  return (
                    <div
                      key={st.id}
                      className="dofus-panel"
                      style={{ padding: 8, opacity: sDone ? 0.55 : 1 }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => onToggleStep(sKey)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: sDone ? 'var(--kg-secondary)' : 'var(--kg-text-muted)' }}
                        >
                          {sDone ? <CheckCircle2 size={13} /> : <Circle size={13} />}
                        </button>
                        <span style={{ fontSize: 11, fontWeight: 700, color: '#fff' }}>
                          {idx + 1}. {st.name}
                        </span>
                      </div>
                      <div style={{ marginTop: 5, display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {st.objectives.map((obj) => (
                          <div
                            key={obj.id}
                            style={{
                              padding: '5px 7px',
                              borderRadius: 6,
                              background: 'rgba(0,0,0,0.34)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 5,
                            }}
                          >
                            <span style={{ fontSize: 10.5, color: 'var(--kg-text)', lineHeight: 1.35, flex: 1 }}>
                              {obj.text}
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
                              {typeof obj.posX === 'number' && typeof obj.posY === 'number' && (
                                <CoordChip x={obj.posX} y={obj.posY} onTravel={onTravel} compact />
                              )}
                              {obj.mapImgUrl && (
                                <button
                                  type="button"
                                  className="dofus-btn-icon"
                                  style={{ width: 20, height: 20 }}
                                  title="Aperçu de la map"
                                  onClick={() => setInlineMapUrl(obj.mapImgUrl!)}
                                >
                                  <MapIcon size={10} />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </>
            ) : (
              <>
                <div style={{ position: 'relative' }}>
                  <Search size={12} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--kg-text-muted)' }} />
                  <input
                    type="text"
                    className="dofus-input"
                    style={{ padding: '6px 8px 6px 27px', fontSize: 11 }}
                    placeholder="Chercher une des 1 998 quêtes (ex: dragon, wabbit...)"
                    value={hudQuestQuery}
                    onChange={(e) => setHudQuestQuery(e.target.value)}
                    autoFocus
                  />
                </div>

                {(hudSearching || hudLoadingQuest) && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 18, fontSize: 11, color: 'var(--kg-text-muted)' }}>
                    <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
                    {hudLoadingQuest ? 'Chargement des étapes...' : 'Recherche DofusDB...'}
                  </div>
                )}

                {!hudSearching && !hudLoadingQuest && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {hudQuestResults.map((q) => {
                      const done = profile.completedQuestIds.includes(q.id);
                      return (
                        <button
                          key={q.id}
                          type="button"
                          className="dofus-picker-option"
                          style={{
                            padding: '6px 8px',
                            background: 'rgba(255,255,255,0.03)',
                            border: '1px solid rgba(255,255,255,0.06)',
                            opacity: done ? 0.55 : 1,
                          }}
                          onClick={() => openQuestInHud(q.id)}
                        >
                          <img src={DOFUS_UI_ICONS.questsScroll} alt="" style={{ width: 16, height: 16, objectFit: 'contain' }} />
                          <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                            <div style={{ fontSize: 11, fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textDecoration: done ? 'line-through' : 'none' }}>
                              {q.name}
                            </div>
                          </div>
                          <span className="dofus-badge">Niv. {q.levelMin}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 3: BOSS & DÉLOCKS — TOUS LES 207 DONJONS LIVE + STRATS PRO! */}
        {subTab === 'boss' && (
          <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {/* Search bar across all 207 official dungeons */}
            <div style={{ position: 'relative' }}>
              <Search size={12} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--kg-text-muted)' }} />
              <input
                type="text"
                className="dofus-input"
                style={{ padding: '5px 8px 5px 27px', fontSize: 11 }}
                placeholder={`Rechercher parmi ${liveDungeons.length || 147} donjons & boss…`}
                value={bossSearch}
                onChange={(e) => setBossSearch(e.target.value)}
              />
            </div>

            {bossSearch.trim().length > 0 && liveDungeons.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 165, overflowY: 'auto' }}>
                {liveDungeons
                  .filter((d) => d.name.toLowerCase().includes(bossSearch.toLowerCase()))
                  .slice(0, 14)
                  .map((d) => {
                    const curated = DUNGEON_BOSSES.find(
                      (b) =>
                        d.name.toLowerCase().includes(b.name.toLowerCase()) ||
                        b.dungeonName.toLowerCase().includes(d.name.toLowerCase())
                    );
                    return (
                      <button
                        key={d.id}
                        type="button"
                        className="dofus-picker-option"
                        style={{ padding: '5px 7px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}
                        onClick={() => {
                          if (curated) {
                            setBossId(curated.id);
                            setSelectedLiveDungeon(null);
                          } else {
                            setSelectedLiveDungeon(d);
                          }
                          setBossSearch('');
                        }}
                      >
                        <img src={DOFUS_UI_ICONS.dungeonKey} alt="" style={{ width: 15, height: 15, objectFit: 'contain' }} />
                        <span style={{ flex: 1, textAlign: 'left', fontSize: 11, fontWeight: 600, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {d.name}
                        </span>
                        {curated && <span className="dofus-badge dofus-badge-gold" style={{ fontSize: 8.5 }}>Pro</span>}
                        <span className="dofus-badge" style={{ fontSize: 9 }}>Niv. {d.level}</span>
                      </button>
                    );
                  })}
              </div>
            ) : (
              <DofusPicker
                compact
                value={activeBoss.id}
                options={bossOptions}
                onChange={(val) => {
                  setBossId(val);
                  setSelectedLiveDungeon(null);
                }}
              />
            )}

            {selectedLiveDungeon ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                <div className="dofus-panel" style={{ padding: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <img
                      src={liveDungeonDetail?.boss?.imgUrl || DOFUS_UI_ICONS.dungeonKey}
                      alt={selectedLiveDungeon.name}
                      style={{ width: 38, height: 38, borderRadius: 8, background: 'rgba(0,0,0,0.45)', objectFit: 'contain', flexShrink: 0 }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {liveDungeonDetail?.boss?.name || selectedLiveDungeon.name}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--kg-text-muted)' }}>
                        {selectedLiveDungeon.name} • Niv. {selectedLiveDungeon.level}
                      </div>
                    </div>
                  </div>
                  {typeof liveDungeonDetail?.posX === 'number' && typeof liveDungeonDetail?.posY === 'number' && (
                    <CoordChip x={liveDungeonDetail.posX} y={liveDungeonDetail.posY} label={selectedLiveDungeon.name} onTravel={onTravel} compact />
                  )}
                </div>

                {loadingHudDungeon ? (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 14, fontSize: 11, color: 'var(--kg-text-muted)' }}>
                    <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> Stats live DofusDB…
                  </div>
                ) : liveDungeonDetail?.boss ? (
                  <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                      <div style={{ padding: '5px 6px', borderRadius: 6, background: 'rgba(0,0,0,0.36)', textAlign: 'center', fontSize: 10 }}>
                        <div style={{ color: '#f87171', fontWeight: 700 }}>PV</div>
                        <div style={{ color: '#fff', fontWeight: 800 }}>{liveDungeonDetail.boss.hp.toLocaleString('fr-FR')}</div>
                      </div>
                      <div style={{ padding: '5px 6px', borderRadius: 6, background: 'rgba(0,0,0,0.36)', textAlign: 'center', fontSize: 10 }}>
                        <div style={{ color: '#60a5fa', fontWeight: 700 }}>PA / PM</div>
                        <div style={{ color: '#fff', fontWeight: 800 }}>{liveDungeonDetail.boss.ap} / {liveDungeonDetail.boss.mp}</div>
                      </div>
                      <div style={{ padding: '5px 6px', borderRadius: 6, background: 'rgba(0,0,0,0.36)', textAlign: 'center', fontSize: 10 }}>
                        <div style={{ color: '#fbbf24', fontWeight: 700 }}>Esq. PM</div>
                        <div style={{ color: '#fff', fontWeight: 800 }}>{liveDungeonDetail.boss.mpDodge}</div>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 3 }}>
                      {[
                        { k: 'N', v: liveDungeonDetail.boss.resNeutral, c: '#94a3b8' },
                        { k: 'T', v: liveDungeonDetail.boss.resEarth, c: '#d97706' },
                        { k: 'F', v: liveDungeonDetail.boss.resFire, c: '#ef4444' },
                        { k: 'E', v: liveDungeonDetail.boss.resWater, c: '#38bdf8' },
                        { k: 'A', v: liveDungeonDetail.boss.resAir, c: '#22c55e' },
                      ].map((r) => (
                        <div
                          key={r.k}
                          style={{
                            padding: '4px 2px',
                            borderRadius: 6,
                            textAlign: 'center',
                            background: r.v < 0 ? 'rgba(34,197,94,0.16)' : 'rgba(0,0,0,0.4)',
                            border: r.v < 0 ? '1px solid rgba(34,197,94,0.45)' : '1px solid rgba(255,255,255,0.06)',
                          }}
                        >
                          <div style={{ fontSize: 8.5, color: r.c, fontWeight: 700 }}>{r.k}</div>
                          <div style={{ fontSize: 10.5, fontWeight: 800, color: r.v < 0 ? '#86efac' : '#fff' }}>{r.v}%</div>
                        </div>
                      ))}
                    </div>

                    {liveDungeonDetail.achievements.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10, fontWeight: 700, color: 'var(--kg-text-muted)' }}>
                          <Award size={11} style={{ color: 'var(--kg-accent)' }} /> Succès Officiels ({liveDungeonDetail.achievements.length})
                        </div>
                        {liveDungeonDetail.achievements.slice(0, 6).map((ach) => {
                          const key = `live-ach-${ach.id}`;
                          const done = completedAch.includes(key);
                          return (
                            <div
                              key={ach.id}
                              onClick={() => onToggleAchievement(key)}
                              style={{
                                padding: '5px 7px',
                                borderRadius: 6,
                                cursor: 'pointer',
                                background: 'rgba(0,0,0,0.34)',
                                border: done ? '1px solid var(--kg-secondary)' : '1px solid rgba(255,255,255,0.06)',
                                fontSize: 10,
                              }}
                            >
                              <div style={{ fontWeight: 700, color: done ? 'var(--kg-secondary)' : '#fff' }}>
                                {done ? '✓ ' : '○ '}{ach.name} ({ach.points} pts)
                              </div>
                              <div style={{ fontSize: 9.5, color: 'var(--kg-text-muted)', marginTop: 1 }}>{ach.description}</div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                ) : null}
              </div>
            ) : (
              <>
                <div className="dofus-panel" style={{ padding: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <img
                      src={activeBoss.imgUrl}
                      alt={activeBoss.name}
                      style={{ width: 38, height: 38, borderRadius: 8, background: 'rgba(0,0,0,0.45)', objectFit: 'contain', flexShrink: 0 }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {activeBoss.name}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--kg-text-muted)' }}>{activeBoss.zone}</div>
                    </div>
                  </div>
                  <CoordChip x={activeBoss.entrance.x} y={activeBoss.entrance.y} label={activeBoss.entrance.label} onTravel={onTravel} compact />
                </div>

                <div style={{ padding: 8, borderRadius: 8, background: 'rgba(229,169,60,0.09)', border: '1px solid rgba(229,169,60,0.28)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10.5, fontWeight: 700, color: 'var(--kg-accent)', marginBottom: 4 }}>
                    <Unlock size={11} /> Mécanique de Délock
                  </div>
                  <ul style={{ paddingLeft: 14, fontSize: 10.5, color: '#f1f5f9', display: 'flex', flexDirection: 'column', gap: 3, lineHeight: 1.38 }}>
                    {activeBoss.delockSteps.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10, fontWeight: 700, color: 'var(--kg-text-muted)' }}>
                    <Award size={11} style={{ color: 'var(--kg-accent)' }} /> Succès ({activeBoss.name})
                  </div>
                  {activeBoss.achievements.map((ach) => {
                    const done = completedAch.includes(ach.id);
                    return (
                      <div
                        key={ach.id}
                        onClick={() => onToggleAchievement(ach.id)}
                        style={{
                          padding: '6px 8px',
                          borderRadius: 7,
                          cursor: 'pointer',
                          background: 'rgba(0,0,0,0.34)',
                          border: done ? '1px solid var(--kg-secondary)' : '1px solid rgba(255,255,255,0.06)',
                          fontSize: 10.5,
                        }}
                      >
                        <div style={{ fontWeight: 700, color: done ? 'var(--kg-secondary)' : '#fff' }}>
                          {done ? '✓ ' : '○ '}{ach.name} ({ach.difficulty})
                        </div>
                        <div style={{ fontSize: 10, color: 'var(--kg-text-muted)', marginTop: 2 }}>{ach.tip}</div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 4: QUICK STUFF PREVIEW */}
        {subTab === 'stuff' && (
          <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div className="dofus-panel" style={{ padding: 8 }}>
              <div style={{ fontSize: 10, color: 'var(--kg-secondary)', fontWeight: 700 }}>
                {cls.name} • Palier Niv. {recommendedStuff.levelBracket}
              </div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#fff', marginTop: 1 }}>{recommendedStuff.name}</div>
              <div style={{ fontSize: 10.5, color: 'var(--kg-accent)', marginTop: 2, fontWeight: 700 }}>
                {recommendedStuff.statsSummary.pa} PA / {recommendedStuff.statsSummary.pm} PM • {recommendedStuff.statsSummary.vit} • {recommendedStuff.statsSummary.res}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
              {recommendedStuff.items.map((it) => (
                <div
                  key={it.slot}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 6px',
                    borderRadius: 6,
                    background: 'rgba(0,0,0,0.38)',
                    border: '1px solid rgba(255,255,255,0.07)',
                  }}
                >
                  <img src={it.iconUrl} alt="" style={{ width: 22, height: 22, objectFit: 'contain', flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 8.5, color: 'var(--kg-accent)', fontWeight: 700 }}>{it.slot}</div>
                    <div style={{ fontSize: 10, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {it.name}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button type="button" className="dofus-btn" style={{ width: '100%', padding: '5px', fontSize: 10.5 }} onClick={onExpand}>
              Ouvrir le Studio Paperdoll complet
            </button>
          </div>
        )}

        {/* TAB 5: ZAAPS & RACCOURCIS CLÉS */}
        {subTab === 'zaaps' && (
          <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              <CoordChip x={-32} y={-55} label="HDV Bonta" onTravel={onTravel} compact />
              <CoordChip x={-25} y={36} label="HDV Brâk" onTravel={onTravel} compact />
              <CoordChip x={-4} y={-24} label="Almanax" onTravel={onTravel} compact />
              <CoordChip x={-25} y={-36} label="Malle" onTravel={onTravel} compact />
              <CoordChip x={-30} y={-57} label="Atelier FM" onTravel={onTravel} compact />
            </div>
            <input
              type="text"
              className="dofus-input"
              style={{ padding: '5px 8px', fontSize: 11 }}
              placeholder="Filtrer un Zaap..."
              value={zaapFilter}
              onChange={(e) => setZaapFilter(e.target.value)}
              autoFocus
            />
            {filteredZaaps.map((z) => (
              <button
                key={`${z.x},${z.y}`}
                type="button"
                onClick={() => onTravel(z.x, z.y, z.name)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '5px 8px',
                  borderRadius: 6,
                  border: '1px solid rgba(255,255,255,0.07)',
                  background: 'rgba(255,255,255,0.03)',
                  color: '#fff',
                  fontSize: 11,
                  cursor: 'pointer',
                }}
              >
                <span>
                  <strong>{z.name}</strong> <span style={{ color: 'var(--kg-text-muted)', fontSize: 10 }}>({z.region})</span>
                </span>
                <span className="font-mono-coord" style={{ color: 'var(--kg-accent)', fontWeight: 700, fontSize: 10.5 }}>
                  [{z.x},{z.y}]
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* COLLAPSIBLE FARM SESSION TRACKER (CHRONO + KAMAS/H) */}
      {farmOpen && (
        <div
          className="anim-fade-up"
          style={{
            padding: '8px 10px',
            borderTop: '1px solid rgba(255,255,255,0.065)',
            background: 'rgba(10, 10, 16, 0.96)',
            display: 'flex',
            flexDirection: 'column',
            gap: 7,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Timer size={12} style={{ color: 'var(--kg-accent)' }} />
              <span className="tabular-nums" style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>
                {formatTimer(farmSeconds)}
              </span>
              {kamasPerHour > 0 && (
                <span className="tabular-nums" style={{ fontSize: 10, fontWeight: 700, color: '#fbbf24' }}>
                  {(kamasPerHour / 1000).toFixed(0)}k / h
                </span>
              )}
              {fightsPerHour > 0 && (
                <span className="tabular-nums" style={{ fontSize: 10, color: '#6ee7b7' }}>
                  {fightsPerHour} cbt/h
                </span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                type="button"
                className={`dofus-btn ${farmRunning ? '' : 'dofus-btn-primary'}`}
                style={{ padding: '2.5px 7px', fontSize: 10 }}
                onClick={() => setFarmRunning((r) => !r)}
              >
                {farmRunning ? <Pause size={10} /> : <Play size={10} />}
                {farmRunning ? 'Pause' : 'Start'}
              </button>
              <button
                type="button"
                className="dofus-btn"
                style={{ padding: '2.5px 6px', fontSize: 10 }}
                onClick={() => {
                  setFarmRunning(false);
                  setFarmSeconds(0);
                  setFarmFights(0);
                  setFarmKamas(0);
                }}
                title="Réinitialiser la session"
              >
                <RotateCcw size={10} />
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="dofus-btn"
              style={{ padding: '3px 8px', fontSize: 10.5, whiteSpace: 'nowrap' }}
              onClick={() => {
                if (!farmRunning) setFarmRunning(true);
                setFarmFights((c) => c + 1);
              }}
            >
              +1 Combat ({farmFights})
            </button>
            <input
              type="number"
              min={0}
              step={10000}
              placeholder="Kamas gagnés"
              className="dofus-input tabular-nums"
              style={{ flex: 1, padding: '3px 7px', fontSize: 10.5 }}
              value={farmKamas || ''}
              onChange={(e) => setFarmKamas(Math.max(0, Number(e.target.value) || 0))}
            />
          </div>
        </div>
      )}

      {/* ULTRA-SLIM FOOTER DOCK */}
      <div
        style={{
          padding: '4px 8px',
          borderTop: '1px solid rgba(255,255,255,0.06)',
          background: 'rgba(7, 7, 11, 0.96)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
        }}
      >
        <button
          type="button"
          onClick={() => setFarmOpen((v) => !v)}
          className="tabular-nums"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '2.5px 7px',
            borderRadius: 6,
            border: farmOpen || farmRunning
              ? '1px solid color-mix(in srgb, var(--kg-accent) 45%, transparent)'
              : '1px solid rgba(255,255,255,0.07)',
            background: farmOpen || farmRunning
              ? 'color-mix(in srgb, var(--kg-accent) 16%, rgba(255,255,255,0.03))'
              : 'rgba(255,255,255,0.03)',
            color: farmOpen || farmRunning ? '#fff' : 'var(--kg-text-muted)',
            fontSize: 10,
            fontWeight: 700,
            cursor: 'pointer',
          }}
          title="Chrono & Compteur Session Farm (Kamas/h)"
        >
          <Timer size={10.5} style={{ color: farmRunning ? '#34d399' : 'var(--kg-accent)' }} />
          {farmRunning || farmSeconds > 0 ? formatTimer(farmSeconds) : 'Farm'}
        </button>

        <button
          type="button"
          className="dofus-btn"
          style={{ padding: '3px 9px', fontSize: 10.5, borderRadius: 6 }}
          onClick={() =>
            onAskAi(
              subTab === 'boss'
                ? `Donne-moi le délock et la strat rapide pour ${activeBoss.name} avec un ${cls.name}.`
                : currentQuest
                  ? `Aide-moi sur "${currentQuest.name}" (${roadmap.name}).`
                  : `Conseils pour ${roadmap.name}.`
            )
          }
        >
          <Sparkles size={11} style={{ color: 'var(--kg-accent)' }} /> Oracle IA
        </button>
      </div>
    </div>
  );
};
