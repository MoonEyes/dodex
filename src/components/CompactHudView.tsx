import { FilterGroup } from './EclipseNav';
import { NavRailCrest } from './NavRailCrest';
import './Companion.css';
import React, { useEffect, useMemo, useState } from 'react';
import { Award, ChevronUp, ExternalLink, Eye, ListChecks, Lock, Maximize2, PanelLeft, Pause, Play, RotateCcw, Search, Timer, Unlock, Volume2, VolumeX, X, Zap } from 'lucide-react';
import { CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Circle, Loader2, PanelRight, Sparkles } from './DofusGlyphs';
import { isSfxEnabled, toggleSfx } from '../services/uiSound';
import {
  ActiveGuideFocus,
  CharacterProfile,
  CustomGuide,
  DofusCategory,
  DofusWindowInfo,
  HudSizePreset,
  LiveQuestSummary,
} from '../types/dofus';
import { DOFUS_ROADMAPS } from '../data/roadmaps';
import { PROGRESSION_GUIDES } from '../data/progressionGuides';
import { DUNGEON_BOSSES, findDungeon, searchDungeons } from '../data/dungeons';
import { useDungeonGuide } from '../services/dungeonGuide';
import { DungeonTactics } from './DungeonTactics';
import { useStuffStats } from '../utils/useStuffStats';
import { META_STUFFS, requiredLevel } from '../data/metaStuffs';
import { DOFUS_UI_ICONS, getOfficialQuestCategoryIcon } from '../data/uiIcons';
import { getClassById } from '../data/classes';
import {
  fetchDungeonLiveDetail,
  fetchQuestCategories,
  fetchQuestsByCategory,
  LiveDungeonDetail,
  searchQuests,
} from '../services/dofusdb';
import { buildSeriesQuestsFromRoadmap, sortCategoryQuests } from '../services/questGuideEngine';
import { CoordChip } from './CoordChip';
import { DofusPicker, PickerOption } from './DofusPicker';
import { DofusTooltip } from './DofusTooltip';
import { DodexEggLogo } from './DodexEggLogo';
import { TreasureHuntView } from './TreasureHuntView';
import { ShoppingListPanel } from './ShoppingListPanel';
import { QuestStepGuidePanel } from './QuestStepGuidePanel';
import { GanymedeLivePlayer } from './GanymedeLiveGuideView';
import { TougliLivePlayer } from './TougliGuideView';
import { fetchGanymedeCatalog, GanymedeGuideSummary } from '../services/ganymede';
import { fetchTougliCatalog, TougliGuideSummary } from '../services/tougli';
import { EnergyField } from './LivingFx';
import { DailiesChip } from './DailiesChip';
import { useShoppingList } from '../services/shoppingList';

const ALL_HUD_GUIDES = [...DOFUS_ROADMAPS, ...PROGRESSION_GUIDES];

export type HudSubTab = 'guide' | 'search' | 'hunt' | 'boss' | 'cart' | 'stuff';

interface CompactHudViewProps {
  profile: CharacterProfile;
  profiles: CharacterProfile[];
  customGuides: CustomGuide[];
  guideFocus: ActiveGuideFocus;
  initialSubTab?: HudSubTab;
  dofusWindows: DofusWindowInfo[];
  isLocked: boolean;
  windowOpacity: number;
  onChangeOpacity: (val: number) => void;
  onSelectProfile: (id: string) => void;
  onChangeGuideFocus: (focus: ActiveGuideFocus) => void;
  onToggleQuest: (questId: number) => void;
  onSetQuestsCompleted: (questIds: number[], completed: boolean) => void;
  onToggleStep: (stepId: string) => void;
  onSetStepsCompleted: (stepIds: string[], completed: boolean) => void;
  onToggleAchievement: (achId: string) => void;
  onTravel: (x: number, y: number, label?: string) => void;
  onOpenInGuides: (focus: ActiveGuideFocus) => void;
  onOpenExternal: (url: string) => void;
  onAskAi: (prompt: string) => void;
  onExpand: (tool:HudSubTab, boss?:string) => void;
  onToggleLock: () => void;
  onClose: () => void;
}

export const CompactHudView: React.FC<CompactHudViewProps> = ({
  profile,
  customGuides,
  guideFocus,
  initialSubTab,
  dofusWindows,
  isLocked,
  windowOpacity,
  onChangeOpacity,
  onChangeGuideFocus,
  onToggleQuest,
  onSetQuestsCompleted,
  onToggleStep,
  onSetStepsCompleted,
  onToggleAchievement,
  onTravel,
  onOpenInGuides,
  onOpenExternal,
  onAskAi,
  onExpand,
  onToggleLock,
  onClose,
}) => {
  const cls = getClassById(profile.classId);
  const [subTab, setSubTab] = useState<HudSubTab>(initialSubTab || 'guide');
  const { pendingCount: cartCount } = useShoppingList(profile.id);

  const [sizePreset, setSizePreset] = useState<HudSizePreset>(() => {
    const saved = localStorage.getItem('dodex_hud_size_preset');
    return saved === 'micro' || saved === 'comfort' ? saved : 'compact';
  });
  useEffect(() => {
    window.krosmoAPI?.setHudSizePreset?.(sizePreset);
  }, [sizePreset]);
  const [showOpacityPopover, setShowOpacityPopover] = useState(false);
  const [sfxOn, setSfxOn] = useState<boolean>(() => isSfxEnabled());
  useEffect(() => {
    const onSfx = (e: Event) => setSfxOn(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener('dodex:sfx-changed', onSfx);
    return () => window.removeEventListener('dodex:sfx-changed', onSfx);
  }, []);
  const [seriesDrawerOpen, setSeriesDrawerOpen] = useState(false);
  const [showSeriesPicker, setShowSeriesPicker] = useState(false);

  const [autoChainTravel, setAutoChainTravel] = useState<boolean>(
    () => localStorage.getItem('dodex_hud_autochain') === '1'
  );

  // Mini Farm Session Timer
  const [farmOpen, setFarmOpen] = useState(false);
  const [farmRunning, setFarmRunning] = useState(false);
  const [farmSeconds, setFarmSeconds] = useState(0);
  const [farmFights, setFarmFights] = useState(0);
  const [farmKamas, setFarmKamas] = useState(0);

  // Live DofusDB quest categories & active category series
  const [categories, setCategories] = useState<DofusCategory[]>([]);
  const [gpGuides, setGpGuides] = useState<GanymedeGuideSummary[]>([]);
  const [tougliGuides, setTougliGuides] = useState<TougliGuideSummary[]>([]);
  const [categorySeriesQuests, setCategorySeriesQuests] = useState<LiveQuestSummary[]>([]);
  const [loadingCategorySeries, setLoadingCategorySeries] = useState(false);

  // Live quest search tab
  const [hudQuestQuery, setHudQuestQuery] = useState('');
  const [hudSearchCatId, setHudSearchCatId] = useState<number | null>(null);
  const [hudQuestResults, setHudQuestResults] = useState<LiveQuestSummary[]>([]);
  const [hudSearching, setHudSearching] = useState(false);

  // Boss & Zaaps
  const [bossId, setBossId] = useState<string>(DUNGEON_BOSSES[0].id);
  const [bossSearch, setBossSearch] = useState('');
  const [liveDungeonDetail, setLiveDungeonDetail] = useState<LiveDungeonDetail | null>(null);

  useEffect(() => {
    localStorage.setItem('dodex_hud_autochain', autoChainTravel ? '1' : '0');
  }, [autoChainTravel]);

  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    fetchQuestCategories().then(setCategories).catch(() => {});
    fetchGanymedeCatalog('gp').then(setGpGuides).catch(() => {});
    fetchTougliCatalog().then(setTougliGuides).catch(() => {});
  }, []);

  useEffect(() => {
    if (guideFocus.kind !== 'category') return;
    let mounted = true;
    setLoadingCategorySeries(true);
    fetchQuestsByCategory(guideFocus.categoryId)
      .then((list) => {
        if (mounted) setCategorySeriesQuests(sortCategoryQuests(list));
      })
      .catch(() => {
        if (mounted) setCategorySeriesQuests([]);
      })
      .finally(() => {
        if (mounted) setLoadingCategorySeries(false);
      });
    return () => {
      mounted = false;
    };
  }, [guideFocus.kind === 'category' ? guideFocus.categoryId : 0]);

  useEffect(() => {
    if (!farmRunning) return;
    const t = setInterval(() => setFarmSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [farmRunning]);

  // Apply persisted size preset when entering HUD
  const applySizePreset = (preset: HudSizePreset) => {
    setSizePreset(preset);
    localStorage.setItem('dodex_hud_size_preset', preset);

    if (preset === 'micro') {
      setFarmOpen(false);
      setSeriesDrawerOpen(false);
    }
  };

  // Boss choisi : caractéristiques et guide, chargés à l'ouverture de l'onglet
  const activeBoss = findDungeon(bossId) || DUNGEON_BOSSES[0];
  const shownBoss = subTab === 'boss' ? activeBoss : undefined;
  const { guide: bossGuide, loading: loadingBossGuide } = useDungeonGuide(shownBoss);
  useEffect(() => {
    if (!shownBoss) return;
    let mounted = true;
    setLiveDungeonDetail(null);
    fetchDungeonLiveDetail(shownBoss)
      .then((d) => {
        if (mounted) setLiveDungeonDetail(d);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [shownBoss?.id]);

  // Live Quest & Series Search
  useEffect(() => {
    if (subTab !== 'search') return;
    if (!hudSearchCatId && !hudQuestQuery.trim()) {
      setHudQuestResults([]);
      setHudSearching(false);
      return;
    }
    let valid=true;
    const timer = setTimeout(() => {
      setHudSearching(true);
      searchQuests({ query: hudQuestQuery, categoryId: hudSearchCatId, limit: 22 })
        .then((res) => {if(valid)setHudQuestResults(res.quests)})
        .catch(() => {if(valid)setHudQuestResults([])})
        .finally(() => {if(valid)setHudSearching(false)});
    }, 220);
    return () => {valid=false; clearTimeout(timer)};
  }, [hudQuestQuery, hudSearchCatId, subTab]);

  // Resolve Active Series (Roadmap, DofusDB Category Series, or Custom Guide)
  const activeRoadmap = useMemo(() => {
    if (guideFocus.kind === 'roadmap') {
      return ALL_HUD_GUIDES.find((r) => r.id === guideFocus.roadmapId) || ALL_HUD_GUIDES[0];
    }
    return ALL_HUD_GUIDES.find((r) => r.id === profile.activeRoadmapId) || ALL_HUD_GUIDES[0];
  }, [guideFocus, profile.activeRoadmapId]);

  const activeCustomGuide = useMemo(() => {
    if (guideFocus.kind !== 'custom') return null;
    return customGuides.find((g) => g.id === guideFocus.customGuideId) || null;
  }, [guideFocus, customGuides]);

  const seriesMeta = useMemo(() => {
    if (guideFocus.kind === 'ganymede') {
      const matched = gpGuides.find((g) => g.id === guideFocus.guideId);
      return {
        pickerValue: `gany:${guideFocus.guideId}`,
        name: guideFocus.guideName || matched?.name || `Guide Ganymède #${guideFocus.guideId}`,
        iconUrl: matched?.node_image || DOFUS_UI_ICONS.guidesDofus,
        accent: 'var(--kg-accent)',
        quests: [] as Array<{ questId: number; name: string; level: number; zone: string; curatedQuest?: any }>,
      };
    }

    if (guideFocus.kind === 'tougli') {
      const matched = tougliGuides.find((g) => g.url === guideFocus.slug);
      return {
        pickerValue: `tougli:${guideFocus.slug}`,
        name: guideFocus.title || matched?.title || guideFocus.slug,
        iconUrl: matched?.imageUrl || DOFUS_UI_ICONS.dofusEmeraude,
        accent: 'var(--kg-accent)',
        quests: [] as Array<{ questId: number; name: string; level: number; zone: string; curatedQuest?: any }>,
      };
    }

    if (guideFocus.kind === 'category') {
      const catName =
        guideFocus.categoryName ||
        categories.find((c) => c.id === guideFocus.categoryId)?.name ||
        `Série #${guideFocus.categoryId}`;
      const quests = categorySeriesQuests.map((q) => ({
        questId: q.id,
        name: q.name,
        level: q.levelMin,
        zone: catName,
        curatedQuest: undefined,
      }));
      return {
        pickerValue: `cat:${guideFocus.categoryId}`,
        name: catName,
        iconUrl: getOfficialQuestCategoryIcon(catName),
        accent: 'var(--kg-accent)',
        quests,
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

    const quests = buildSeriesQuestsFromRoadmap(activeRoadmap);
    return {
      pickerValue: `roadmap:${activeRoadmap.id}`,
      name: activeRoadmap.name,
      iconUrl: activeRoadmap.iconUrl,
      accent: 'var(--kg-accent)',
      quests,
    };
  }, [guideFocus, activeRoadmap, activeCustomGuide, categories, categorySeriesQuests, gpGuides, tougliGuides]);

  // Focused Quest index inside the active series
  const activeQuestIndex = useMemo(() => {
    if (seriesMeta.quests.length === 0) return 0;
    const requestedId =
      guideFocus.kind === 'roadmap' || guideFocus.kind === 'category' ? guideFocus.questId : undefined;
    if (requestedId) {
      const exact = seriesMeta.quests.findIndex((q) => q.questId === requestedId);
      if (exact >= 0) return exact;
    }
    const firstPending = seriesMeta.quests.findIndex((q) => !profile.completedQuestIds.includes(q.questId));
    return firstPending >= 0 ? firstPending : 0;
  }, [seriesMeta.quests, guideFocus, profile.completedQuestIds]);

  const currentSeriesQuest = seriesMeta.quests[activeQuestIndex];
  const fallbackDirectQuestId =
    !currentSeriesQuest && (guideFocus.kind === 'roadmap' || guideFocus.kind === 'category')
      ? guideFocus.questId
      : undefined;
  const activeQuestId = currentSeriesQuest?.questId ?? fallbackDirectQuestId;

  const seriesCompletedCount = useMemo(
    () => seriesMeta.quests.filter((q) => profile.completedQuestIds.includes(q.questId)).length,
    [seriesMeta.quests, profile.completedQuestIds]
  );
  const seriesPct = seriesMeta.quests.length
    ? Math.round((seriesCompletedCount / seriesMeta.quests.length) * 100)
    : 0;

  const selectQuestAtIndex = (nextIndex: number) => {
    const q = seriesMeta.quests[nextIndex];
    if (!q) return;
    if (guideFocus.kind === 'tougli') {
      const matched = tougliGuides.find((g) => g.url === guideFocus.slug);
      return {
        pickerValue: `tougli:${guideFocus.slug}`,
        name: guideFocus.title || matched?.title || guideFocus.slug,
        iconUrl: matched?.imageUrl || DOFUS_UI_ICONS.dofusEmeraude,
        accent: 'var(--kg-accent)',
        quests: [] as Array<{ questId: number; name: string; level: number; zone: string; curatedQuest?: any }>,
      };
    }

    if (guideFocus.kind === 'category') {
      onChangeGuideFocus({
        kind: 'category',
        categoryId: guideFocus.categoryId,
        categoryName: seriesMeta.name,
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

  // Unified Series Picker Options (Dofus Roadmaps + Progression + Custom Guides + DofusDB Zone Series!)
  const seriesPickerOptions: PickerOption[] = useMemo(() => {
    const opts: PickerOption[] = [
      ...gpGuides.map((g) => ({
        value: `gany:${g.id}`,
        label: g.name,
        subtitle: `Ganymède · Par ${g.user?.name || 'Ganymède'}`,
        iconUrl: g.node_image || DOFUS_UI_ICONS.guidesDofus,
        group: `Guides Ganymède (${gpGuides.length})`,
      })),
      ...tougliGuides.map((g) => ({
        value: `tougli:${g.url}`,
        label: g.title,
        subtitle: `Tougli · ${g.categoryFr} · Niv. ${g.optimalLevel}`,
        iconUrl: g.imageUrl || DOFUS_UI_ICONS.dofusEmeraude,
        group: `Guides Tougli (${tougliGuides.length})`,
      })),
      ...DOFUS_ROADMAPS.map((r) => {
        const qs = r.phases.flatMap((p) => p.quests);
        const done = qs.filter((q) => profile.completedQuestIds.includes(q.dofusdbId)).length;
        return {
          value: `roadmap:${r.id}`,
          label: r.name,
          subtitle: `${done}/${qs.length} quêtes · Niv. ${r.level}`,
          iconUrl: r.iconUrl,
          accentColor: r.bannerAccent,
          group: 'Séries Dofus',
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
    ];
    return opts;
  }, [profile.completedQuestIds, customGuides, categories, gpGuides, tougliGuides]);

  const handleSelectSeriesPicker = (val: string) => {
    if (val.startsWith('gany:')) {
      const id = Number(val.slice('gany:'.length));
      const found = gpGuides.find((g) => g.id === id);
      onChangeGuideFocus({ kind: 'ganymede', guideId: id, guideName: found?.name });
    } else if (val.startsWith('tougli:')) {
      const slug = val.slice('tougli:'.length);
      const found = tougliGuides.find((g) => g.url === slug);
      onChangeGuideFocus({ kind: 'tougli', slug, title: found?.title });
    } else if (val.startsWith('roadmap:')) {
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
    setSeriesDrawerOpen(false);
    setShowSeriesPicker(false);
  };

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

  const hudBoss = liveDungeonDetail?.bosses[0];
  const completedAch = profile.completedAchievements || [];
  const recommendedStuff =
    META_STUFFS.filter((s) => s.recommendedClassIds.includes(profile.classId) && requiredLevel(s) <= profile.level)
      .sort((a, b) => requiredLevel(b) - requiredLevel(a))[0] ||
    META_STUFFS[0];
  const recommendedStats = useStuffStats([recommendedStuff]).stats?.get(recommendedStuff.id);

  const normalizeText=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
  const localSeries=seriesPickerOptions.filter(o=>!o.value.startsWith('cat:') && normalizeText(o.label).includes(normalizeText(hudQuestQuery)))
    .sort((a,b)=>Number(b.value===seriesMeta.pickerValue)-Number(a.value===seriesMeta.pickerValue));

  const bossOptions: PickerOption[] = DUNGEON_BOSSES.map((b) => ({
    value: b.id,
    label: b.name,
    subtitle: b.zone,
    badge: `Niv. ${b.level}`,
    iconUrl: b.imgUrl,
  }));

  const hudTabs = [
              { id: 'guide' as HudSubTab, label: 'Guide', img: DOFUS_UI_ICONS.guidesDofus, fx: 'nav-fx-egg' },
              { id: 'search' as HudSubTab, label: 'Séries', img: DOFUS_UI_ICONS.questsScroll, fx: 'nav-fx-egg' },
              { id: 'hunt' as HudSubTab, label: 'Chasse', img: DOFUS_UI_ICONS.treasureChest, fx: 'nav-fx-chest' },
              { id: 'boss' as HudSubTab, label: 'Boss', img: DOFUS_UI_ICONS.dungeonKey, fx: 'nav-fx-key' },
              { id: 'cart' as HudSubTab, label: 'HDV', img: DOFUS_UI_ICONS.hdvBourse, badge: cartCount, fx: 'nav-fx-coin' },
              { id: 'stuff' as HudSubTab, label: 'Stuff', img: DOFUS_UI_ICONS.equipmentShield, fx: 'nav-fx-shield' },
            ] as { id: HudSubTab; label: string; img: string; badge?: number; fx: string }[];
  const isMicro = sizePreset === 'micro';
  const tool=isMicro?'guide':subTab;
  const fullName={guide:'Guide',search:'Quêtes',cart:'Panier HDV',hunt:'Chasse',stuff:'Atelier 3D',boss:'Donjon'}[tool];
  const expandTool=()=>tool==='guide'?onOpenInGuides(guideFocus):
    onExpand(tool,bossId);


  return (
    <div
      className="hud-game-shell dd-hud" data-size={sizePreset}
      style={{
        ['--kg-ambient-1' as string]: 'var(--kg-accent)',
        ['--hud-accent' as string]: 'var(--kg-accent)',
      }}
    >
      <div className="dodex-grain-overlay" aria-hidden="true" />

      {/* ULTRA-SLIM GAME-INTEGRATED DRAG HEADER */}
      <div
        className="dofus-titlebar"
        style={{
          padding: isMicro ? '4px 6px' : '5px 7px',
          gap: sizePreset === 'compact' ? 3 : 5,
          background: 'var(--kg-bg-panel)',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: sizePreset === 'compact' ? 3 : 5, minWidth: 0, flex: 1 }}>
          <DodexEggLogo size={isMicro ? 17 : 19} />
          <DofusTooltip
            position="bottom"
            content={dofusWindows.length > 0 ? `Lié à ${dofusWindows[0].MainWindowTitle}` : 'Dofus hors-ligne'}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: 999,
                background: dofusWindows.length > 0 ? '#22c55e' : '#52525b',
                boxShadow: dofusWindows.length > 0 ? '0 0 6px #22c55e' : 'none',
                display: 'inline-block',
                flexShrink: 0,
              }}
            />
          </DofusTooltip>

          {/* 3-Step Compact Size Preset Switcher: Micro / HUD / Large */}
          <FilterGroup label="Taille du compagnon" mini className="hud-size-pill no-drag" title="Taille de la fenêtre HUD">
            {(
              [
                { id: 'micro' as HudSizePreset, label: 'XS', tip: 'Micro GPS (264×228)' },
                { id: 'compact' as HudSizePreset, label: 'S', tip: 'Compact HUD (300×440)' },
                { id: 'comfort' as HudSizePreset, label: 'M', tip: 'Confort HUD (376×575)' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                className={`hud-size-btn ${sizePreset === p.id ? 'active' : ''}`}
                onClick={() => applySizePreset(p.id)}
                aria-pressed={sizePreset===p.id} title={p.tip}
              >
                {p.label}
              </button>
            ))}
          </FilterGroup>
          {!isMicro && <DailiesChip profileId={profile.id} />}
        </div>

        {/* Right Compact Window Controls */}
        <div className="no-drag" style={{ display: 'flex', alignItems: 'center', gap: 2, position: 'relative', flexShrink: 0 }}>
          {!isMicro && (
            <div className="titlebar-pill hud-snap" style={{ padding: 1 }}>
              <button
                type="button"
                className="dofus-btn-icon"
                style={{ width: 20, height: 20 }}
                onClick={() => window.krosmoAPI?.snapHudEdge?.('left')}
                title="Coller à gauche de l'écran"
              >
                <PanelLeft size={10} />
              </button>
              <button
                type="button"
                className="dofus-btn-icon"
                style={{ width: 20, height: 20 }}
                onClick={() => window.krosmoAPI?.snapHudEdge?.('right')}
                title="Coller à droite de l'écran"
              >
                <PanelRight size={10} />
              </button>
            </div>
          )}

          <div className="titlebar-pill" style={{ padding: 1 }}>
            {!isMicro && (
              <button
                type="button"
                className={`dofus-btn-icon ${farmOpen || farmRunning ? 'active' : ''}`}
                style={{ width: 20, height: 20 }}
                onClick={() => setFarmOpen((v) => !v)}
                title={farmOpen ? 'Masquer le chrono farm' : 'Chrono Farm (Kamas/h & Combats/h)'}
              >
                <Timer size={10} />
              </button>
            )}
            {!isMicro && (
              <button
                type="button"
                className={`dofus-btn-icon ${sfxOn ? 'active' : ''}`}
                style={{ width: 20, height: 20 }}
                onClick={() => setSfxOn(toggleSfx())}
                title={sfxOn ? 'Couper les micro-sons UI' : 'Activer les micro-sons UI'}
              >
                {sfxOn ? <Volume2 size={10} /> : <VolumeX size={10} />}
              </button>
            )}
            <button
              type="button"
              className={`dofus-btn-icon ${showOpacityPopover ? 'active' : ''}`}
              style={{ width: 20, height: 20 }}
              onClick={() => setShowOpacityPopover((v) => !v)}
              title={`Opacité : ${Math.round(windowOpacity * 100)}%`}
            >
              <Eye size={10} />
            </button>
            <button
              type="button"
              className={`dofus-btn-icon ${isLocked ? 'active' : ''}`}
              style={{ width: 20, height: 20 }}
              onClick={onToggleLock}
              title={isLocked ? 'Déverrouiller clics (Alt+L)' : 'Clic traversant (Alt+L)'}
            >
              {isLocked ? <Lock size={10} /> : <Unlock size={10} />}
            </button>
            <button
              type="button"
              className="dofus-btn-icon"
              style={{ width: 20, height: 20 }}
              onClick={expandTool}
              title={fullName + ' · Ouvrir en grand'}
            >
              <Maximize2 size={10} />
            </button>
          </div>

          <button
            type="button"
            className="win-ctrl-btn close"
            style={{ width: 21, height: 21 }}
            onClick={onClose}
            title="Fermer"
          >
            <X size={11} />
          </button>

          {/* Compact Floating Opacity Slider Popover */}
          {showOpacityPopover && (
            <div
              className="dofus-panel-accent anim-fade-up"
              style={{
                position: 'absolute',
                top: 28,
                right: 0,
                zIndex: 60,
                padding: '7px 10px',
                width: 175,
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, fontWeight: 700 }}>
                <span style={{ color: 'var(--kg-text-muted)' }}>Opacité overlay</span>
                <span className="tabular-nums" style={{ color: '#fff' }}>{Math.round(windowOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                className="dodex-slider"
                min={0.3}
                max={1}
                step={0.05}
                value={windowOpacity}
                onChange={(e) => onChangeOpacity(Number(e.target.value))}
                style={{
                  width: '100%',
                  background: `linear-gradient(90deg, var(--kg-accent) 0%, var(--kg-secondary) ${Math.round(((windowOpacity - 0.3) / 0.7) * 100)}%, rgba(255,255,255,0.14) ${Math.round(((windowOpacity - 0.3) / 0.7) * 100)}%)`,
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* SLIM OFFICIAL-ICON NAVIGATION RAIL (Hidden in Micro GPS mode for max screen space!) */}
      {!isMicro && (
        <div className="hud-tab-strip" role="group" aria-label="Outils du compagnon">
          {hudTabs.map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {setSubTab(t.id);setShowOpacityPopover(false);setFarmOpen(false)}}
                onKeyDown={e=>{
                  if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
                  e.preventDefault();
                  const tabs=Array.from(e.currentTarget.parentElement!.querySelectorAll('button'));
                  const next=tabs[(tabs.indexOf(e.currentTarget)+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length];
                  next.click();next.focus();
                }}
                aria-pressed={active} className={`hud-tab-btn ${active ? 'active' : ''}`}
                title={t.label}
              >
                <img
                  src={t.img}
                  alt=""
                  className={t.fx}
                  style={{ width: 17, height: 17, objectFit: 'contain', opacity: active ? 1 : 0.82 }}
                />
                <span className="hud-tab-label">{t.label}</span>
                {t.badge && t.badge > 0 ? (
                  <span
                    className="tabular-nums"
                    style={{
                      position: 'absolute',
                      top: 1,
                      right: 2,
                      fontSize: 7.5,
                      fontWeight: 800,
                      padding: '0 3px',
                      borderRadius: 99,
                      background: 'var(--kg-accent)',
                      color: 'var(--kg-on-accent, #08080c)',
                      lineHeight: 1.3,
                    }}
                  >
                    {t.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
          <div className="hud-crest-track" aria-hidden="true">
            <span style={{width:100/hudTabs.length+'%',transform:'translateX('+hudTabs.findIndex(t=>t.id===subTab)*100+'%)'}}>
              <NavRailCrest/>
            </span>
          </div>
        </div>
      )}

      <div className="dd-hud-body" data-tool={tool} key={isMicro?'micro':subTab}
        style={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden', // la lave des jauges dépasse de quelques pixels
          padding: isMicro ? '6px 7px' : '8px 9px',
          display: 'flex',
          flexDirection: 'column',
          gap: isMicro ? 6 : 8,
          position: 'relative',
          zIndex: 2,
        }}
      >
        {/* =============================================================
            TAB 1: ACTIVE GUIDE & SERIES WALKTHROUGH (OR MICRO GPS MODE)
            ============================================================= */}
        {(subTab === 'guide' || isMicro) && (
          <div className="anim-fade-up dd-guide-layout" style={{ display: 'flex', flexDirection: 'column', gap: isMicro ? 6 : 8 }}>
            {/* Optional Inline Series Switcher Popover (Opened on demand from Hero Header — Zero Redundant Bar!) */}
            {!isMicro && showSeriesPicker && (
              <div className="anim-fade-up" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <DofusPicker
                    compact
                    value={seriesMeta.pickerValue}
                    options={seriesPickerOptions}
                    onChange={handleSelectSeriesPicker}
                    placeholder="Changer de série de quêtes..."
                  />
                </div>
                <button
                  type="button"
                  className="dofus-btn-icon"
                  style={{ width: 24, height: 24 }}
                  onClick={() => setShowSeriesPicker(false)}
                  title="Fermer le sélecteur"
                >
                  <X size={11} />
                </button>
              </div>
            )}

            {/* LIVE GANYMÈDE OFFICIAL GUIDE DIRECTLY IN HUD */}
            {guideFocus.kind === 'ganymede' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="hud-quest-hero dd-custom-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: isMicro ? '6px 8px' : '8px 10px' }}>
                  {isMicro && <NavRailCrest/>}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                    <img src={seriesMeta.iconUrl} alt="" style={{ width: 22, height: 22, objectFit: 'contain', flexShrink: 0 }} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <button
                        type="button"
                        onClick={() => { if (isMicro) { setSubTab('guide'); applySizePreset('compact'); } setShowSeriesPicker((v) => isMicro || !v); }}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                          fontSize: 9.5,
                          color: 'var(--hud-accent)',
                          fontWeight: 800,
                          textTransform: 'uppercase',
                        }}
                      >
                        Ganymède Officiel
                        <ChevronDown size={10} />
                      </button>
                      <div style={{ fontSize: 12.2, fontWeight: 800, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {seriesMeta.name}
                      </div>
                    </div>
                  </div>
                  {!isMicro && (
                    <button
                      type="button"
                      onClick={() => setAutoChainTravel((v) => !v)}
                      aria-pressed={autoChainTravel}
                      title="Auto-travel à l'étape suivante"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 2.5,
                        padding: '2.5px 6px',
                        borderRadius: 6,
                        fontSize: 9,
                        fontWeight: 800,
                        cursor: 'pointer',
                        border: autoChainTravel ? '1px solid rgba(52,211,153,0.5)' : '1px solid rgba(255,255,255,0.08)',
                        background: autoChainTravel ? 'rgba(16,185,129,0.16)' : 'rgba(255,255,255,0.03)',
                        color: autoChainTravel ? '#6ee7b7' : 'var(--kg-text-dim)',
                      }}
                    >
                      <Zap size={10} /> Auto
                    </button>
                  )}
                </div>

                <GanymedeLivePlayer
                  guideId={guideFocus.guideId}
                  onSetQuestsCompleted={onSetQuestsCompleted}
                  profile={profile}
                  mode={isMicro ? 'micro' : 'hud'}
                  autoChainTravel={autoChainTravel}
                  onChangeGuideFocus={onChangeGuideFocus}
                  onTravel={onTravel}
                  onOpenExternal={onOpenExternal}
                />
              </div>
            ) : guideFocus.kind === 'tougli' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="hud-quest-hero dd-custom-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: isMicro ? '6px 8px' : '8px 10px' }}>
                  {isMicro && <NavRailCrest/>}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                    <img src={seriesMeta.iconUrl} alt="" style={{ width: 22, height: 22, objectFit: 'contain', flexShrink: 0 }} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <button
                        type="button"
                        onClick={() => { if (isMicro) { setSubTab('guide'); applySizePreset('compact'); } setShowSeriesPicker((v) => isMicro || !v); }}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                          fontSize: 9.5,
                          color: 'var(--hud-accent)',
                          fontWeight: 800,
                          textTransform: 'uppercase',
                        }}
                      >
                        Tougli · Barbofus
                        <ChevronDown size={10} />
                      </button>
                      <div style={{ fontSize: 12.2, fontWeight: 800, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {seriesMeta.name}
                      </div>
                    </div>
                  </div>
                </div>

                <TougliLivePlayer
                  slug={guideFocus.slug}
                  requestedQuestId={guideFocus.questId}
                  profile={profile}
                  mode={isMicro ? 'micro' : 'hud'}
                  autoChainTravel={autoChainTravel}
                  onChangeGuideFocus={onChangeGuideFocus}
                  onToggleQuest={onToggleQuest}
                  onToggleAchievement={onToggleAchievement}
                  onToggleStep={onToggleStep}
                  onSetStepsCompleted={onSetStepsCompleted}
                  onTravel={onTravel}
                  onOpenExternal={onOpenExternal}
                  onAskAi={onAskAi}
                />
              </div>
            ) : guideFocus.kind === 'custom' && activeCustomGuide ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="hud-quest-hero dd-custom-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  {isMicro && <NavRailCrest/>}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <img src={DOFUS_UI_ICONS.questsScroll} alt="" style={{ width: 22, height: 22, objectFit: 'contain' }} />
                    <div style={{ minWidth: 0 }}>
                      <button
                        type="button"
                        onClick={() => setShowSeriesPicker((v) => !v)}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                          fontSize: 9.5,
                          color: 'var(--hud-accent)',
                          fontWeight: 800,
                          textTransform: 'uppercase',
                        }}
                      >
                        Guide Perso · {activeCustomGuide.author}
                        <ChevronDown size={10} />
                      </button>
                      <div style={{ fontSize: 12.5, fontWeight: 800, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {activeCustomGuide.name}
                      </div>
                    </div>
                  </div>
                </div>
                {activeCustomGuide.steps.map((st, idx) => {
                  const done = profile.completedStepIds.includes(st.id);
                  return (
                    <div
                      key={st.id}
                      className="hud-timeline-row"
                      style={{
                        opacity: done ? 0.55 : 1,
                        padding: '6px 8px',
                        background: 'rgba(255,255,255,0.025)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onToggleStep(st.id);
                          if (!done && autoChainTravel) {
                            const nextCoord = activeCustomGuide.steps[idx + 1]?.coords?.[0];
                            if (nextCoord) onTravel(nextCoord.x, nextCoord.y, activeCustomGuide.steps[idx + 1].title);
                          }
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 6,
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          textAlign: 'left',
                          color: '#fff',
                          flex: 1,
                        }}
                      >
                        {done ? (
                          <CheckCircle2 size={13} style={{ color: '#34d399', flexShrink: 0, marginTop: 1 }} />
                        ) : (
                          <Circle size={13} style={{ color: 'var(--kg-text-dim)', flexShrink: 0, marginTop: 1 }} />
                        )}
                        <span style={{ fontSize: 10.8, lineHeight: 1.38, textDecoration: done ? 'line-through' : 'none' }}>
                          {idx + 1}. {st.description}
                        </span>
                      </button>
                      {st.coords?.[0] && (
                        <CoordChip x={st.coords[0].x} y={st.coords[0].y} onTravel={onTravel} compact />
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <>
                {/* UNIFIED HERO QUEST HEADER (Single Clean Block: Series Switcher + Active Quest + Progress Edge) */}
                <div className="hud-quest-hero dd-series-head" style={{ padding: isMicro ? '6px 8px 7px' : '9px 10px 10px' }}>
                  <EnergyField variant="header"/>
                  {isMicro && <NavRailCrest/>}
                  <div className="dd-quest-heading" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 7 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                      <button
                        type="button"
                        className="hud-series-icon-well"
                        onClick={() => {if(isMicro){setSubTab("guide");applySizePreset("compact")} setShowSeriesPicker(v=>isMicro || !v)}}
                        title={isMicro ? 'Changer de série en taille S' : 'Cliquer pour changer de série de quêtes'}
                        style={{
                          width: isMicro ? 26 : 34,
                          height: isMicro ? 26 : 34,
                          borderRadius: 10,
                          background: 'radial-gradient(circle at 30% 25%, color-mix(in srgb, var(--hud-accent) 28%, transparent), var(--kg-bg-base))',
                          border: '1px solid color-mix(in srgb, var(--hud-accent) 48%, transparent)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          cursor: isMicro ? 'default' : 'pointer',
                          boxShadow: '0 4px 14px color-mix(in srgb, var(--hud-accent) 24%, transparent)',
                        }}
                      >
                        <img
                          src={seriesMeta.iconUrl}
                          alt=""
                          style={{ width: isMicro ? 18 : 22, height: isMicro ? 18 : 22, objectFit: 'contain' }}
                        />
                      </button>

                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <button
                            type="button"
                            onClick={() => {if(isMicro){setSubTab("guide");applySizePreset("compact")} setShowSeriesPicker(v=>isMicro || !v)}}
                            style={{
                              background: 'none',
                              border: 'none',
                              padding: 0,
                              cursor: isMicro ? 'default' : 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 3,
                              fontSize: 9.5,
                              fontWeight: 800,
                              color: 'var(--hud-accent)',
                              textTransform: isMicro ? 'none' : 'uppercase',
                              letterSpacing: isMicro ? '0' : '0.06em',
                              maxWidth: '100%',
                              overflow: 'hidden',
                            }}
                            title={seriesMeta.name+' · Changer de série'}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {seriesMeta.name}
                            </span>
                            {!isMicro && <ChevronDown size={10} style={{ flexShrink: 0, opacity: 0.85 }} />}
                          </button>
                          {seriesMeta.quests.length > 0 && (
                            <span className="tabular-nums" style={{ fontSize: 9, fontWeight: 700, color: 'var(--kg-text-dim)', flexShrink: 0 }}>
                              {activeQuestIndex + 1}/{seriesMeta.quests.length}
                            </span>
                          )}
                        </div>
                        <div
                          style={{
                            fontSize: isMicro ? 11.5 : 13,
                            fontWeight: 800,
                            color: '#ffffff',
                            marginTop: 1,
                            letterSpacing: '-0.015em',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            textDecoration: activeQuestId && profile.completedQuestIds.includes(activeQuestId) ? 'line-through' : 'none',
                          }}
                          className="dd-quest-name" title={currentSeriesQuest?.name}
                        >
                          {loadingCategorySeries
                            ? 'Chargement de la série...'
                            : currentSeriesQuest?.name || 'Quête active'}
                        </div>
                      </div>
                    </div>

                    {/* Right Compact Quest Controls */}
                    <div className="dd-quest-actions" aria-label="Navigation entre les quêtes">
                      {!isMicro && (
                        <button
                          type="button"
                          onClick={() => setAutoChainTravel((v) => !v)}
                          aria-pressed={autoChainTravel} title="Envoi automatique du /travel à l’étape suivante"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 2.5,
                            padding: '2.5px 5.5px',
                            borderRadius: 6,
                            fontSize: 9,
                            fontWeight: 800,
                            cursor: 'pointer',
                            marginRight: 2,
                            border: autoChainTravel
                              ? '1px solid rgba(52,211,153,0.5)'
                              : '1px solid rgba(255,255,255,0.08)',
                            background: autoChainTravel ? 'rgba(16,185,129,0.16)' : 'rgba(255,255,255,0.03)',
                            color: autoChainTravel ? '#6ee7b7' : 'var(--kg-text-dim)',
                          }}
                        >
                          <Zap size={11} />
                          Auto
                        </button>
                      )}
                      {seriesMeta.quests.length > 1 && (
                        <>
                          <button
                            type="button"
                            className="dofus-btn-icon"
                            style={{ width: 20, height: 20 }}
                            disabled={activeQuestIndex <= 0}
                            onClick={() => selectQuestAtIndex(activeQuestIndex - 1)}
                            title="Quête précédente"
                          >
                            <ChevronLeft size={11} />
                          </button>
                          <button
                            type="button"
                            className="dofus-btn-icon"
                            style={{ width: 20, height: 20 }}
                            disabled={activeQuestIndex >= seriesMeta.quests.length - 1}
                            onClick={() => selectQuestAtIndex(activeQuestIndex + 1)}
                            title="Quête suivante"
                          >
                            <ChevronRight size={11} />
                          </button>
                        </>
                      )}
                      {activeQuestId && (
                        <button
                          type="button"
                          className="dofus-btn-icon"
                          style={{
                            width: 21,
                            height: 21,
                            color: profile.completedQuestIds.includes(activeQuestId) ? '#34d399' : 'var(--kg-text-muted)',
                            background: profile.completedQuestIds.includes(activeQuestId)
                              ? 'rgba(52,211,153,0.16)'
                              : 'rgba(255,255,255,0.05)',
                          }}
                          onClick={() => {
                            const wasDone = profile.completedQuestIds.includes(activeQuestId);
                            onToggleQuest(activeQuestId);
                            if (!wasDone && activeQuestIndex < seriesMeta.quests.length - 1) {
                              selectQuestAtIndex(activeQuestIndex + 1);
                            }
                          }}
                          title={profile.completedQuestIds.includes(activeQuestId)?'Décocher la quête':'Valider toute la quête'}
                        >
                          {profile.completedQuestIds.includes(activeQuestId) ? (
                            <CheckCircle2 size={12} />
                          ) : (
                            <Circle size={12} />
                          )}
                        </button>
                      )}
                      {!isMicro && seriesMeta.quests.length>0 && (
                      <button
                        className="dd-drawer" aria-expanded={seriesDrawerOpen} type="button"
                        onClick={() => setSeriesDrawerOpen((v) => !v)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3.5,
                          background: 'rgba(255,255,255,0.04)',
                          border: '1px solid rgba(255,255,255,0.07)',
                          borderRadius: 6,
                          cursor: 'pointer',
                          color: '#e2e8f0',
                          fontSize: 9.5,
                          fontWeight: 700,
                          padding: '1.5px 6px',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        <ListChecks size={10} style={{ color: 'var(--hud-accent)' }} />
                        <span className="tabular-nums">{seriesCompletedCount}/{seriesMeta.quests.length} quêtes</span>
                        {seriesDrawerOpen ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
                      </button>
                      )}
                    </div>
                  </div>
                  {!isMicro && <div className="dd-series-track" title={seriesPct+'% de la série'}>
                    <span style={{width:seriesPct+'%'}}/>
                  </div>}

                  {/* Collapsible Series Quest Chain inside Hero */}
                  {!isMicro && seriesDrawerOpen && seriesMeta.quests.length > 0 && (
                    <div
                      className="anim-fade-up"
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 2,
                        maxHeight: 155,
                        overflowY: 'auto',
                        marginTop: 7,
                        paddingTop: 6,
                        borderTop: '1px solid rgba(255,255,255,0.07)',
                      }}
                    >
                      {seriesMeta.quests.map((q, idx) => {
                        const done = profile.completedQuestIds.includes(q.questId);
                        const active = idx === activeQuestIndex;
                        return (
                          <div
                            key={q.questId}
                            className={`hud-timeline-row ${active ? 'active' : ''}`}
                            style={{ opacity: done && !active ? 0.5 : 1, padding: '3.5px 6px' }}
                            onClick={() => {
                              selectQuestAtIndex(idx);
                              setSeriesDrawerOpen(false);
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0, flex: 1 }}>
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
                              >
                                {done ? <CheckCircle2 size={11} /> : <Circle size={11} />}
                              </button>
                              <span
                                style={{
                                  fontSize: 10.2,
                                  fontWeight: active ? 700 : 500,
                                  color: active ? '#fff' : 'var(--kg-text)',
                                  textDecoration: done ? 'line-through' : 'none',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {idx + 1}. {q.name}
                              </span>
                            </div>
                            <span style={{ fontSize: 9, color: 'var(--kg-text-dim)', flexShrink: 0 }}>
                              N.{q.level}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Full-Bleed Razor-Thin Luminous Progress Edge along Hero Bottom */}
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      bottom: 0,
                      height: 2.5,
                      background: 'rgba(255,255,255,0.05)',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${Math.max(seriesPct, seriesCompletedCount > 0 ? 4 : 0)}%`,
                        background: 'var(--hud-accent)',
                        boxShadow: '0 0 8px var(--hud-accent)',
                        transition: 'width 0.35s ease',
                      }}
                    />
                  </div>
                </div>

                {/* REAL ACTIONABLE LIVE STEP-BY-STEP WALKTHROUGH */}
                {activeQuestId ? (
                  <QuestStepGuidePanel
                    questId={activeQuestId}
                    profile={profile}
                    curatedQuest={currentSeriesQuest?.curatedQuest}
                    mode={isMicro ? 'micro' : 'hud'}
                    autoChainTravel={autoChainTravel}
                    onToggleStep={onToggleStep}
                    onSetStepsCompleted={onSetStepsCompleted}
                    onToggleQuest={onToggleQuest}
                    onTravel={onTravel}
                    onSelectPrerequisiteQuest={(prereqId) => {
                      const inSeriesIdx = seriesMeta.quests.findIndex((q) => q.questId === prereqId);
                      if (inSeriesIdx >= 0) {
                        selectQuestAtIndex(inSeriesIdx);
                      } else {
                        onChangeGuideFocus({
                          kind: 'category',
                          categoryId: guideFocus.kind === 'category' ? guideFocus.categoryId : 4,
                          categoryName: 'Prérequis',
                          questId: prereqId,
                        });
                      }
                    }}
                    hasNextQuestInSeries={activeQuestIndex < seriesMeta.quests.length - 1}
                    onNextQuestInSeries={() => selectQuestAtIndex(activeQuestIndex + 1)}
                    onOpenExternal={onOpenExternal}
                    onAskAi={onAskAi}
                  />
                ) : (
                  <div style={{ padding: 14, textAlign: 'center', fontSize: 11, color: 'var(--kg-text-muted)' }}>
                    Aucune quête dans cette série.
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* =============================================================
            TAB 2: BROWSE ALL 1,998 QUESTS & OFFICIAL SERIES → FOLLOW IN HUD
            ============================================================= */}
        {!isMicro && subTab === 'search' && (
          <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div style={{ position: 'relative' }}>
              <Search
                size={12}
                style={{
                  position: 'absolute',
                  left: 9,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--kg-text-muted)',
                }}
              />
              <input
                type="text"
                className="dofus-input"
                style={{ padding: '5.5px 8px 5.5px 27px', fontSize: 11 }}
                placeholder="Quête ou série…"
                value={hudQuestQuery}
                onChange={(e) => setHudQuestQuery(e.target.value)}
              />
            </div>

            {/* Category Series Filter + Launch Entire Series Button */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <DofusPicker
                  compact
                  value={hudSearchCatId ? String(hudSearchCatId) : ''}
                  options={[
                    { value: '', label: `Toutes les séries (${categories.length})`, iconUrl: DOFUS_UI_ICONS.questsScroll },
                    ...categories.map((c) => ({
                      value: String(c.id),
                      label: c.name,
                      iconUrl: getOfficialQuestCategoryIcon(c.name),
                    })),
                  ]}
                  onChange={(val) => setHudSearchCatId(val ? Number(val) : null)}
                />
              </div>
              {hudSearchCatId && (
                <button
                  type="button"
                  className="dofus-btn dofus-btn-primary"
                  style={{ padding: '4.5px 8px', fontSize: 10, whiteSpace: 'nowrap' }}
                  onClick={() => {
                    const cat = categories.find((c) => c.id === hudSearchCatId);
                    onChangeGuideFocus({
                      kind: 'category',
                      categoryId: hudSearchCatId,
                      categoryName: cat?.name || `Série #${hudSearchCatId}`,
                    });
                    setSubTab('guide');
                  }}
                >
                  Suivre série
                </button>
              )}
            </div>

            {!hudSearchCatId && localSeries.length>0 && <>
              <div className="dd-caption">Parcours et séries <b>{localSeries.length}</b></div>
              {localSeries.map(o=><button type="button" className="dd-card dd-series" key={o.value}
                aria-current={seriesMeta.pickerValue===o.value?'true':undefined}
                onClick={()=>{handleSelectSeriesPicker(o.value);setSubTab('guide')}}>
                <img src={o.iconUrl} alt=""/><span>{o.label}<small>{o.subtitle}</small></span>
                {seriesMeta.pickerValue===o.value?<b>En cours</b>:<ChevronRight size={14}/>}
              </button>)}
            </>}
            {!hudSearching && (hudSearchCatId || !localSeries.length) && !hudQuestResults.length &&
              <div className="dd-caption">Aucune quête trouvée</div>}
            {hudSearching ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 18, fontSize: 11, color: 'var(--kg-text-muted)' }}>
                <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
                Recherche DofusDB…
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3.5 }}>
                {hudQuestResults.map((q) => {
                  const done = profile.completedQuestIds.includes(q.id);
                  const catName = categories.find((c) => c.id === q.categoryId)?.name || 'Série DofusDB';
                  return (
                    <button
                      key={q.id}
                      type="button"
                      className="dofus-picker-option"
                      style={{
                        padding: '5.5px 7px',
                        background: 'rgba(255,255,255,0.03)',
                        border: '1px solid rgba(255,255,255,0.06)',
                        opacity: done ? 0.55 : 1,
                      }}
                      onClick={() => {
                        onChangeGuideFocus({
                          kind: 'category',
                          categoryId: q.categoryId,
                          categoryName: catName,
                          questId: q.id,
                        });
                        setSubTab('guide');
                      }}
                    >
                      <img
                        src={q.isDungeonQuest ? DOFUS_UI_ICONS.dungeonKey : getOfficialQuestCategoryIcon(catName)}
                        alt=""
                        style={{ width: 17, height: 17, objectFit: 'contain', flexShrink: 0 }}
                      />
                      <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                        <div
                          style={{
                            fontSize: 10.8,
                            fontWeight: 700,
                            color: '#fff',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            textDecoration: done ? 'line-through' : 'none',
                          }}
                        >
                          {done ? '✓ ' : ''}{q.name}
                        </div>
                        <div style={{ fontSize: 9.2, color: 'var(--kg-text-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {catName}
                        </div>
                      </div>
                      <span className="dofus-badge" style={{ fontSize: 9 }}>N.{q.levelMin}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: CHASSE AU TRÉSOR */}
        {!isMicro && subTab === 'hunt' && <TreasureHuntView compact onTravel={onTravel} />}

        {/* TAB 4: PANIER HDV */}
        {!isMicro && subTab === 'cart' && <ShoppingListPanel profileId={profile.id} compact onTravel={onTravel} />}

        {/* TAB 5: BOSS & DÉLOCKS */}
        {!isMicro && subTab === 'boss' && (
          <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div style={{ position: 'relative' }}>
              <Search size={12} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--kg-text-muted)' }} />
              <input
                type="text"
                className="dofus-input"
                style={{ padding: '5px 8px 5px 27px', fontSize: 11 }}
                placeholder={`Rechercher parmi ${DUNGEON_BOSSES.length} donjons…`}
                value={bossSearch}
                onChange={(e) => setBossSearch(e.target.value)}
              />
            </div>

            {bossSearch.trim().length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 165, overflowY: 'auto' }}>
                {searchDungeons(bossSearch).slice(0, 14).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className="dofus-picker-option"
                    style={{ padding: '5px 7px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}
                    onClick={() => {
                      setBossId(d.id);
                      setBossSearch('');
                    }}
                  >
                    <img src={d.imgUrl || DOFUS_UI_ICONS.dungeonKey} alt="" style={{ width: 15, height: 15, objectFit: 'contain' }} />
                    <span style={{ flex: 1, textAlign: 'left', fontSize: 11, fontWeight: 600, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {d.name} <small style={{ color: 'var(--kg-text-muted)', fontWeight: 400 }}>{d.dungeonName}</small>
                    </span>
                    <span className="dofus-badge" style={{ fontSize: 9 }}>N.{d.level}</span>
                  </button>
                ))}
              </div>
            ) : (
              <DofusPicker
                compact
                value={activeBoss.id}
                options={bossOptions}
                onChange={setBossId}
              />
            )}

                <div className="dofus-panel" style={{ padding: 7, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 7 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                    <img
                      src={activeBoss.imgUrl}
                      alt={activeBoss.name}
                      style={{ width: 34, height: 34, borderRadius: 8, background: 'rgba(0,0,0,0.45)', objectFit: 'contain', flexShrink: 0 }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {activeBoss.name}
                      </div>
                      <div style={{ fontSize: 9.5, color: 'var(--kg-text-muted)' }}>{activeBoss.zone}</div>
                    </div>
                  </div>
                  {activeBoss.entrance
                    ? <CoordChip x={activeBoss.entrance.x} y={activeBoss.entrance.y} label={activeBoss.entrance.label} onTravel={onTravel} compact />
                    : <span className="dofus-badge" style={{ fontSize: 9 }}>Zone à part</span>}
                </div>

                {hudBoss && (
                  <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                      <div style={{ padding: '4px 6px', borderRadius: 6, background: 'rgba(0,0,0,0.36)', textAlign: 'center', fontSize: 10 }}>
                        <div style={{ color: '#f87171', fontWeight: 700 }}>PV</div>
                        <div style={{ color: '#fff', fontWeight: 800 }}>{hudBoss.hp ? hudBoss.hp[1].toLocaleString('fr-FR') : '?'}</div>
                      </div>
                      <div style={{ padding: '4px 6px', borderRadius: 6, background: 'rgba(0,0,0,0.36)', textAlign: 'center', fontSize: 10 }}>
                        <div style={{ color: '#60a5fa', fontWeight: 700 }}>PA / PM</div>
                        <div style={{ color: '#fff', fontWeight: 800 }}>{hudBoss.ap} / {hudBoss.mp}</div>
                      </div>
                      <div style={{ padding: '4px 6px', borderRadius: 6, background: 'rgba(0,0,0,0.36)', textAlign: 'center', fontSize: 10 }}>
                        <div style={{ color: '#fbbf24', fontWeight: 700 }}>Esq. PM</div>
                        <div style={{ color: '#fff', fontWeight: 800 }}>{hudBoss.mpDodge}</div>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 3 }}>
                      {[
                        { k: 'N', v: hudBoss.resNeutral, c: '#94a3b8' },
                        { k: 'T', v: hudBoss.resEarth, c: '#d97706' },
                        { k: 'F', v: hudBoss.resFire, c: '#ef4444' },
                        { k: 'E', v: hudBoss.resWater, c: '#38bdf8' },
                        { k: 'A', v: hudBoss.resAir, c: '#22c55e' },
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
                          <div style={{ fontSize: 10, fontWeight: 800, color: r.v < 0 ? '#86efac' : '#fff' }}>{r.v}%</div>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                <DungeonTactics compact boss={activeBoss} guide={bossGuide} loading={loadingBossGuide} />

                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10, fontWeight: 700, color: 'var(--kg-text-muted)' }}>
                    <Award size={11} style={{ color: 'var(--kg-accent)' }} /> Succès · {activeBoss.achievements.filter(a=>completedAch.includes(a.id)).length}/{activeBoss.achievements.length}
                  </div>
                  {activeBoss.achievements.map((ach) => {
                    const done = completedAch.includes(ach.id);
                    return (
                      <button type="button" className="dd-card dd-ach" aria-pressed={done}
                        key={ach.id}
                        onClick={() => onToggleAchievement(ach.id)}
                        style={{
                          padding: '5px 7px',
                          borderRadius: 7,
                          cursor: 'pointer',
                          background: 'rgba(0,0,0,0.34)',
                          border: done ? '1px solid var(--kg-secondary)' : '1px solid rgba(255,255,255,0.06)',
                          fontSize: 10,
                        }}
                      >
                        <span style={{ fontWeight: 700, color: done ? 'var(--kg-secondary)' : '#fff' }}>
                          {done ? '✓ ' : '○ '}{ach.name} ({ach.points} pts)
                        </span>
                        <span style={{ fontSize: 9.5, color: 'var(--kg-text-muted)', marginTop: 1 }}>{ach.tip}</span>
                      </button>
                    );
                  })}
                </div>
          </div>
        )}

        {/* TAB 6: QUICK STUFF */}
        {!isMicro && subTab === 'stuff' && (
          <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="dd-build dofus-panel">
              <div className="dd-build-top" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <div className="dd-caption">{cls.name} · Niv. {recommendedStuff.levelBracket}</div>
                <span
                  style={{
                    fontSize: 9,
                    fontWeight: 800,
                    padding: '1.5px 7px',
                    borderRadius: 99,
                    color: 'var(--kg-accent)',
                    background: 'color-mix(in srgb, var(--kg-accent) 14%, transparent)',
                    border: '1px solid color-mix(in srgb, var(--kg-accent) 34%, transparent)',
                  }}
                >
                  {recommendedStuff.element}
                </span>
              </div>
              <strong>{recommendedStuff.name}</strong>
              <div className="dd-stats">
                <b>{recommendedStats?.pa ?? '…'} PA</b>
                <b>{recommendedStats?.pm ?? '…'} PM</b>
                <b>{recommendedStats ? recommendedStats.vit.toLocaleString('fr-FR') + ' PV' : '…'}</b>
              </div>
            </div>

            <div className="dd-gear">
              {recommendedStuff.items.map((it) => (
                <div
                  className="dd-card" title={it.name} key={it.slot}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '5px 7px',
                    borderRadius: 8,
                    background: 'rgba(0,0,0,0.42)',
                    border: '1px solid rgba(255,255,255,0.075)',
                  }}
                >
                  <img src={it.iconUrl} alt="" style={{ width: 22, height: 22, objectFit: 'contain', flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 8.2, color: 'var(--kg-accent)', fontWeight: 700 }}>{it.slot}</div>
                    <div style={{ fontSize: 10, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {it.name}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Dofus & Trophées Strip */}
            {recommendedStuff.dofusSlots.length > 0 && (
              <div
                className="dofus-panel"
                style={{
                  padding: '8px 9px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 9.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--kg-accent)' }}>
                    Dofus &amp; Trophées ({recommendedStuff.dofusSlots.length})
                  </span>
                  <span style={{ fontSize: 9.5, color: 'var(--kg-text-dim)' }}>{recommendedStuff.budget}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 5 }}>
                  {recommendedStuff.dofusSlots.map((d) => (
                    <div
                      key={d.dofusdbId}
                      title={d.name}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 5,
                        borderRadius: 8,
                        background: 'radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--kg-accent) 14%, transparent), rgba(0,0,0,0.5))',
                        border: '1px solid color-mix(in srgb, var(--kg-accent) 26%, rgba(255,255,255,0.08))',
                      }}
                    >
                      <img src={d.iconUrl} alt={d.name} style={{ width: 24, height: 24, objectFit: 'contain' }} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Playstyle Summary & Secondary Stats */}
            <div
              className="dofus-panel"
              style={{
                padding: '8px 10px',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ fontSize: 10.5, color: 'var(--kg-text)', lineHeight: 1.42 }}>
                {recommendedStuff.tagline}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, fontSize: 9.5, color: 'var(--kg-text-muted)' }}>
                <span className="dofus-badge" style={{ fontSize: 9.5 }}>{recommendedStuff.statsSummary.primaryStat}</span>
                <span className="dofus-badge" style={{ fontSize: 9.5 }}>{recommendedStuff.statsSummary.crit}</span>
                <span className="dofus-badge" style={{ fontSize: 9.5 }}>+{recommendedStuff.statsSummary.po} PO</span>
              </div>
              <button
                type="button"
                className="dofus-btn dofus-btn-accent"
                style={{ width: '100%', justifyContent: 'center', marginTop: 2, padding: '6px 10px', fontSize: 11, fontWeight: 800 }}
                onClick={() => onExpand('stuff')}
              >
                <Maximize2 size={12} /> Ouvrir dans l&apos;Atelier 3D
              </button>
            </div>
          </div>
        )}
      </div>

      {/* COLLAPSIBLE FARM SESSION TRACKER */}
      {!isMicro && farmOpen && (
        <div
          className="anim-fade-up"
          style={{
            padding: '7px 9px',
            borderTop: '1px solid rgba(255,255,255,0.065)',
            background: 'var(--kg-bg-panel)',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Timer size={12} style={{ color: 'var(--kg-accent)' }} />
              <span className="tabular-nums" style={{ fontSize: 12.5, fontWeight: 800, color: '#fff' }}>
                {formatTimer(farmSeconds)}
              </span>
              {kamasPerHour > 0 && (
                <span className="tabular-nums" style={{ fontSize: 9.5, fontWeight: 700, color: '#fbbf24' }}>
                  {(kamasPerHour / 1000).toFixed(0)}k/h
                </span>
              )}
              {fightsPerHour > 0 && (
                <span className="tabular-nums" style={{ fontSize: 9.5, color: '#6ee7b7' }}>
                  {fightsPerHour} cbt/h
                </span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                type="button"
                className={`dofus-btn ${farmRunning ? '' : 'dofus-btn-primary'}`}
                style={{ padding: '2px 7px', fontSize: 10 }}
                onClick={() => setFarmRunning((r) => !r)}
              >
                {farmRunning ? <Pause size={10} /> : <Play size={10} />}
                {farmRunning ? 'Pause' : 'Start'}
              </button>
              <button
                type="button"
                className="dofus-btn"
                style={{ padding: '2px 6px', fontSize: 10 }}
                onClick={() => {
                  setFarmRunning(false);
                  setFarmSeconds(0);
                  setFarmFights(0);
                  setFarmKamas(0);
                }}
              >
                <RotateCcw size={10} />
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="dofus-btn"
              style={{ padding: '3px 7px', fontSize: 10, whiteSpace: 'nowrap' }}
              onClick={() => {
                if (!farmRunning) setFarmRunning(true);
                setFarmFights((c) => c + 1);
              }}
            >
              +1 Cbt ({farmFights})
            </button>
            <input
              type="number"
              min={0}
              step={10000}
              placeholder="Kamas gagnés"
              className="dofus-input tabular-nums"
              style={{ flex: 1, padding: '3px 7px', fontSize: 10 }}
              value={farmKamas || ''}
              onChange={(e) => setFarmKamas(Math.max(0, Number(e.target.value) || 0))}
            />
          </div>
        </div>
      )}
    </div>
  );
};
