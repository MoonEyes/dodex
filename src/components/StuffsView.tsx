import { Inspection } from './Inspection';
import { FilterGroup, ChoicePanel, SectionNav } from './EclipseNav';
import { workshop } from './NavigationItems';
import './Equipment.css';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Copy, Crosshair, Globe, Hammer, Layers, Lock, MoreHorizontal, Palette, Pause, Play, Plus, RotateCcw, Save, Scale, Search, Share2, Shirt, Users, Wand2, Wrench, X } from 'lucide-react';
import { Check, ChevronLeft, ChevronRight, Coins, Flame, Loader2, ShoppingBag, Sparkles, Swords, Trash2 } from './DofusGlyphs';
import { CharacterProfile } from '../types/dofus';
import { DOFUS_CLASSES, getClassById } from '../data/classes';
import {
  buildLowCostVariant,
  DofusSlotItem,
  EquipmentSlot,
  EXO_SPECS,
  ExoKey,
  getExoSpec,
  META_STUFFS,
  requiredLevel,
  MetaStuff,
  SLOT_TYPE_IDS,
  StuffItem,
} from '../data/metaStuffs';
import { DOFUS_STAT_ICONS, DOFUS_UI_ICONS } from '../data/uiIcons';
import {
  fetchItemsBatch,
  fetchItemSetsBatch,
  LiveItemDetail,
  LiveItemSet,
  resolveDofusBookTextImport,
  searchEquipmentItems,
} from '../services/dofusdb';
import { activeBonuses, computeBuildStats } from '../utils/buildStats';
import { CharacterColors } from '../services/characterRenderer';
import { DofusPicker, PickerOption } from './DofusPicker';
import { DofusTooltip } from './DofusTooltip';
import { CinematicBackdrop } from './CinematicMedia';
import { CraftOverlayModal } from './CraftOverlayModal';
import { DofusUnityCanvas, getOfficialUnityColors } from './DofusUnityCanvas';
import { ComparableBuild, StuffComparator } from './StuffComparator';
import { CommunityBuild, CommunityCatalog, REMOVED_EXAMPLE_IDS } from './CommunityCatalog';
import { CosmeticShowroom, EquippedCosmetics, getWearableUnitySkins } from './CosmeticShowroom';
import { DamageSimulator } from './DamageSimulator';
import { StuffCatalogBrowser } from './StuffCatalogBrowser';
import { exportCharacterShowcasePng } from '../utils/exportShowcaseCard';
import { resolveBuildUnityPreview } from '../utils/buildUnityPreview';
import { fetchCloudCommunityBuilds, publishCloudCommunityBuild } from '../services/cloudSync';

interface StuffsViewProps {
  profile: CharacterProfile;
  studioTab: StudioTab;
  setStudioTab: (tab: StudioTab) => void;
  initialStuffId?: string | null;
  onAskAi: (prompt: string) => void;
  onOpenExternal: (url: string) => void;
}

export type StudioTab = 'browse' | 'meta' | 'creator' | 'showroom' | 'catalog' | 'compare' | 'poutch';

interface PersistedPlayerLook {
  classId: number;
  gender: 'male' | 'female';
  faceIndex: number;
  colors: CharacterColors;
  cosmetics: EquippedCosmetics;
}

const STORAGE_COMMUNITY = 'dodex_community_builds_v1';
const STORAGE_LOOK = 'dodex_player_look_v1';
const LEFT_SLOTS: EquipmentSlot[] = ['Amulette', 'Bouclier', 'Anneau 1', 'Ceinture', 'Bottes'];
const RIGHT_SLOTS: EquipmentSlot[] = ['Coiffe', 'Arme', 'Anneau 2', 'Cape', 'Familier'];
const ALL_SLOTS: EquipmentSlot[] = [...LEFT_SLOTS, ...RIGHT_SLOTS];

const ARMORY_STAT_FILTERS: { id: number | null; label: string }[] = [
  { id: null, label: 'Tous' },
  { id: 1, label: 'PA' },
  { id: 23, label: 'PM' },
  { id: 19, label: 'PO' },
  { id: 18, label: 'Crit' },
  { id: 10, label: 'Force' },
  { id: 15, label: 'Intel' },
  { id: 13, label: 'Chance' },
  { id: 14, label: 'Agi' },
  { id: 25, label: 'Puiss' },
];

export const StuffsView: React.FC<StuffsViewProps> = ({ studioTab, setStudioTab, profile, initialStuffId, onAskAi, onOpenExternal }) => {


  const loadLookForProfile = (p: CharacterProfile): PersistedPlayerLook | null => {
    try {
      const perProfile = localStorage.getItem(`dodex_player_look_${p.id}`);
      if (perProfile) return JSON.parse(perProfile);
      const legacy = localStorage.getItem(STORAGE_LOOK);
      if (legacy) {
        const parsed = JSON.parse(legacy) as PersistedPlayerLook;
        if (parsed.classId === p.classId && parsed.gender === p.gender) return parsed;
      }
    } catch {
      // ignore
    }
    return null;
  };

  // Persisted Player Character Look & Unity Cosmetics (synced per profile across Onboarding, Showroom, Meta & Creator!)
  const [savedLook] = useState<PersistedPlayerLook | null>(() => loadLookForProfile(profile));

  const [classId, setClassId] = useState<number>(savedLook?.classId || profile.classId);
  const [gender, setGender] = useState<'male' | 'female'>(savedLook?.gender || profile.gender);
  const [faceIndex, setFaceIndex] = useState<number>(savedLook?.faceIndex ?? 0);
  const [charColors, setCharColors] = useState<CharacterColors>(
    () => savedLook?.colors || getOfficialUnityColors(profile.classId, profile.gender)
  );
  const [cosmetics, setCosmetics] = useState<EquippedCosmetics>(() => savedLook?.cosmetics || {});

  useEffect(() => {
    const nextLook = loadLookForProfile(profile);
    if (nextLook) {
      setClassId(nextLook.classId);
      setGender(nextLook.gender);
      setFaceIndex(nextLook.faceIndex ?? 0);
      setCharColors(nextLook.colors || getOfficialUnityColors(profile.classId, profile.gender));
      setCosmetics(nextLook.cosmetics || {});
    } else {
      setClassId(profile.classId);
      setGender(profile.gender);
      setFaceIndex(0);
      setCharColors(getOfficialUnityColors(profile.classId, profile.gender));
      setCosmetics({});
    }
  }, [profile.id, profile.classId, profile.gender]);
  const [inspect, setInspect] = useState(false);
  const [hiddenSlots, hideSlots] = useState<string[]>([]);
  const modelKey = 'dodex.models.' + profile.id;
  const [models, setModels] = useState<Record<number,number>>({});
  useEffect(() => {
    hideSlots([]);
    try { setModels(JSON.parse(localStorage.getItem(modelKey) || '{}') ?? {}); }
    catch { setModels({}); }
  }, [modelKey]);
  const [paperdollLookMode, setPaperdollLookMode] = useState<'stuff' | 'apparat' | 'base'>('stuff');
  const [direction, setDirection] = useState<number>(1);
  const [animPaused, setAnimPaused] = useState<boolean>(false);
  const dragStartXRef = React.useRef<number | null>(null);

  // Meta Builds State
  const [levelFilter, setLevelFilter] = useState<string>('0');
  const [elementFilter, setElementFilter] = useState<string>('Tous');
  const [selectedId, setSelectedId] = useState<string>(initialStuffId || META_STUFFS[0].id);
  const [lowCostMode, setLowCostMode] = useState<boolean>(false);
  const [metaOverrides, setMetaOverrides] = useState<Partial<Record<EquipmentSlot, StuffItem>>>({});
  const [metaDofusOverrides, setMetaDofusOverrides] = useState<Record<number, DofusSlotItem | undefined>>({});

  // Dedicated Creator (Theorycraft from scratch) State
  const [creatorName, setCreatorName] = useState<string>(`Mon Build ${getClassById(profile.classId).name}`);
  const [creatorLevel, setCreatorLevel] = useState<number>(Math.min(200, Math.max(1, profile.level || 200)));
  const [creatorItems, setCreatorItems] = useState<Partial<Record<EquipmentSlot, StuffItem>>>({});
  const [creatorDofus, setCreatorDofus] = useState<(DofusSlotItem | undefined)[]>([
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
  ]);
  const [creatorDesc, setCreatorDesc] = useState<string>('');
  const [creatorVisibility, setCreatorVisibility] = useState<'public' | 'private'>('public');
  const [showPublishBar, setShowPublishBar] = useState<boolean>(false);
  const [publishToast, setPublishToast] = useState<boolean>(false);

  // Community & Personal Builds Store (persisted locally, ready for Supabase Cloud sync)
  const [communityBuilds, setCommunityBuilds] = useState<CommunityBuild[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_COMMUNITY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter((b) => !REMOVED_EXAMPLE_IDS.has(b?.id));
      }
    } catch {
      // ignore
    }
    return [];
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_COMMUNITY, JSON.stringify(communityBuilds));
  }, [communityBuilds]);

  // Pull live public builds from Supabase Cloud when configured & Catalog is opened
  useEffect(() => {
    if (studioTab !== 'catalog') return;
    fetchCloudCommunityBuilds().then((rows) => {
      if (!rows.length) return;
      setCommunityBuilds((prev) => {
        const existingIds = new Set(prev.map((b) => b.id));
        const merged = [...prev];
        for (const r of rows) {
          if (r.payload && !existingIds.has(r.id)) {
            merged.unshift({ ...r.payload, id: r.id, isMine: false });
          }
        }
        return merged;
      });
    });
  }, [studioTab]);

  // Comparator Jump Target
  const [compareTargetBId, setCompareTargetBId] = useState<string | null>(null);

  // Shared Simulation Controls
  const [parcho, setParcho] = useState(true);
  const [investElement, setInvestElement] = useState<'vit' | 'str' | 'int' | 'cha' | 'agi'>('int');

  // Shareable Import/Export + In-App Craft Modal
  const [copiedBuild, setCopiedBuild] = useState(false);
  const [showImportBar, setShowImportBar] = useState(false);
  const [showActionsMenu, setShowActionsMenu] = useState(false);
  useEffect(() => setShowActionsMenu(false), [studioTab]);
  const [importCode, setImportCode] = useState('');
  const [importError, setImportError] = useState('');
  const [importingBuild, setImportingBuild] = useState(false);
  const [importDetectedUrl, setImportDetectedUrl] = useState<string | null>(null);
  const [importSuccessMsg, setImportSuccessMsg] = useState<string | null>(null);
  const [exportingCard, setExportingCard] = useState(false);
  const [craftModal, setCraftModal] = useState<
    | { mode: 'single'; itemId: number; itemName: string }
    | { mode: 'full-build'; buildName: string; buildItemIds: number[] }
    | null
  >(null);

  // Live DofusDB Stats & Item Sets Cache
  const [itemDetailsMap, setItemDetailsMap] = useState<Map<number, LiveItemDetail>>(new Map());
  const [itemSetsMap, setItemSetsMap] = useState<Map<number, LiveItemSet>>(new Map());
  const [loadingStats, setLoadingStats] = useState(false);

  // Selected Slot & Auto-Populated Armory
  const [inspectedTarget, setInspectedTarget] = useState<
    { kind: 'equip'; slot: EquipmentSlot } | { kind: 'dofus'; index: number }
  >({ kind: 'equip', slot: 'Coiffe' });
  const [swapQuery, setSwapQuery] = useState('');
  const [armoryStatId, setArmoryStatId] = useState<number | null>(null);
  const [swapResults, setSwapResults] = useState<LiveItemDetail[]>([]);
  const [searchingSwap, setSearchingSwap] = useState(false);
  const [swapPage, setSwapPage] = useState({ total: 0, nextSkip: 0, key: '' });
  const [allLevels, setAllLevels] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [swapError, setSwapError] = useState(false);

  useEffect(() => {
    if (initialStuffId) {

      setSelectedId(initialStuffId);
      setLevelFilter('0');
      setElementFilter('Tous');
      setLowCostMode(false);
    }
  }, [initialStuffId]);

  const handleClassChange = (newClassId: number) => {
    setClassId(newClassId);
    setFaceIndex(0);
    setCharColors(getOfficialUnityColors(newClassId, gender));
  };

  const handleSaveLookToProfile = () => {
    const payload: PersistedPlayerLook = {
      classId,
      gender,
      faceIndex,
      colors: charColors,
      cosmetics,
    };
    localStorage.setItem(`dodex_player_look_${profile.id}`, JSON.stringify(payload));
    localStorage.setItem(STORAGE_LOOK, JSON.stringify(payload));
  };

  // Meta build resolution + Real Low-Cost Alternative Variant
  const filteredStuffs = useMemo(() => {
    const lvlNum = Number(levelFilter);
    return META_STUFFS.filter((s) => {
      const matchLevel = lvlNum === 0 ? true : s.levelBracket === lvlNum;
      const matchEl =
        elementFilter === 'Tous' ? true : s.element.toLowerCase().includes(elementFilter.toLowerCase());
      return matchLevel && matchEl;
    });
  }, [levelFilter, elementFilter]);

  const activeMetaStuff: MetaStuff =
    filteredStuffs.find((s) => s.id === selectedId) || filteredStuffs[0] || META_STUFFS[0];

  const lowCostVariant = useMemo(() => buildLowCostVariant(activeMetaStuff), [activeMetaStuff]);

  const [lastBuild, setLastBuild] = useState<'meta' | 'creator'>('meta');
  useEffect(() => {
    if (studioTab === 'meta' || studioTab === 'creator') setLastBuild(studioTab);
  }, [studioTab]);
  const buildMode = studioTab === 'meta' || studioTab === 'creator' ? studioTab : lastBuild;
  const isCreatorMode = buildMode === 'creator';
  const inWorkshop = ['meta','creator','poutch','compare'].includes(studioTab);
  const activeLevel = isCreatorMode ? creatorLevel : requiredLevel(activeMetaStuff);
  const activeBuildTitle = isCreatorMode
    ? creatorName || 'Mon Build Perso'
    : `${activeMetaStuff.name}${lowCostMode ? ' (Low-Cost)' : ''}`;

  const displayCls = getClassById(classId);

  const getSlotItem = (slot: EquipmentSlot): StuffItem | undefined => {
    if (isCreatorMode) {
      return creatorItems[slot];
    }
    if (metaOverrides[slot]) return metaOverrides[slot];
    const baseList = lowCostMode ? lowCostVariant.items : activeMetaStuff.items;
    return baseList.find((i) => i.slot === slot);
  };

  const getDofusItem = (index: number): DofusSlotItem | undefined => {
    if (isCreatorMode) {
      return creatorDofus[index];
    }
    if (index in metaDofusOverrides) return metaDofusOverrides[index];
    const baseList = lowCostMode ? lowCostVariant.dofusSlots : activeMetaStuff.dofusSlots;
    return baseList[index];
  };

  // Batch-fetch ALL equipped items' official DofusDB stats
  const allEquippedIds = useMemo(() => {
    const ids: number[] = [];
    for (const sl of ALL_SLOTS) {
      const it = getSlotItem(sl);
      if (it?.dofusdbId) ids.push(it.dofusdbId);
    }
    for (let i = 0; i < 6; i++) {
      const d = getDofusItem(i);
      if (d?.dofusdbId) ids.push(d.dofusdbId);
    }
    return ids;
  }, [isCreatorMode, creatorItems, creatorDofus, activeMetaStuff, lowCostMode, lowCostVariant, metaOverrides, metaDofusOverrides]);

  useEffect(() => {
    let mounted = true;
    if (allEquippedIds.length === 0) {
      setItemSetsMap(new Map());
      return;
    }
    setLoadingStats(true);
    fetchItemsBatch(allEquippedIds)
      .then(async (map) => {
        if (!mounted) return;
        const freshMap = new Map(map);
        setItemDetailsMap(freshMap);
        const setIds: number[] = [];
        for (const sl of ALL_SLOTS) {
          const it = getSlotItem(sl);
          const det = it ? freshMap.get(it.dofusdbId) : undefined;
          if (det && det.itemSetId > 0) setIds.push(det.itemSetId);
        }
        if (setIds.length > 0) {
          const sets = await fetchItemSetsBatch(setIds);
          if (mounted) setItemSetsMap(new Map(sets));
        } else if (mounted) {
          setItemSetsMap(new Map());
        }
      })
      .finally(() => {
        if (mounted) setLoadingStats(false);
      });
    return () => {
      mounted = false;
    };
  }, [allEquippedIds.join(',')]);

  // Bonus de panoplie et stats : même calcul que le catalogue et le comparateur (utils/buildStats).
  const activeSetBonuses = useMemo(
    () => activeBonuses(ALL_SLOTS.map(getSlotItem), itemDetailsMap, itemSetsMap),
    [isCreatorMode, creatorItems, activeMetaStuff, lowCostMode, lowCostVariant, metaOverrides, itemDetailsMap, itemSetsMap],
  );

  const computedStats = useMemo(
    () => computeBuildStats(
      { level: activeLevel, items: ALL_SLOTS.map(getSlotItem), dofus: [0, 1, 2, 3, 4, 5].map(getDofusItem), parcho, investElement },
      itemDetailsMap, itemSetsMap,
    ),
    [allEquippedIds, itemDetailsMap, itemSetsMap, activeLevel, parcho, investElement, isCreatorMode, creatorItems, metaOverrides, lowCostMode, lowCostVariant],
  );

  // Armurerie : tous les objets équipables de DofusDB, page par page.
  const armoryTypes = inspectedTarget.kind === 'equip' ? SLOT_TYPE_IDS[inspectedTarget.slot] : [23, 151, 217];
  const armoryOptions = { maxLevel: allLevels ? 200 : activeLevel, characteristicId: armoryStatId ?? undefined };
  const armoryKey = JSON.stringify([swapQuery, armoryTypes, armoryOptions]);
  const armoryKeyRef = useRef(armoryKey);
  armoryKeyRef.current = armoryKey;

  useEffect(() => {
    if (studioTab !== 'meta' && studioTab !== 'creator') return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setSearchingSwap(true);
      setSwapError(false);
      searchEquipmentItems(swapQuery, armoryTypes, armoryOptions)
        .then((res) => {
          if (cancelled) return;
          setSwapResults(res.items);
          setSwapPage({ total: res.total, nextSkip: res.nextSkip, key: armoryKey });
        })
        .catch(() => {
          if (cancelled) return;
          setSwapResults([]);
          setSwapPage({ total: 0, nextSkip: 0, key: armoryKey });
          setSwapError(true);
        })
        .finally(() => {
          if (!cancelled) setSearchingSwap(false);
        });
    }, swapQuery.trim() ? 220 : 60);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [armoryKey, studioTab]);

  const loadMoreItems = () => {
    const key = armoryKey;
    setLoadingMore(true);
    searchEquipmentItems(swapQuery, armoryTypes, { ...armoryOptions, skip: swapPage.nextSkip })
      .then((res) => {
        if (armoryKeyRef.current !== key) return;
        setSwapResults((prev) => [...prev, ...res.items]);
        setSwapPage({ total: res.total, nextSkip: res.nextSkip, key });
        setSwapError(false);
      })
      .catch(() => setSwapError(true))
      .finally(() => setLoadingMore(false));
  };

  const handleEquipSwap = (item: LiveItemDetail) => {
    if (inspectedTarget.kind === 'equip') {
      const slot = inspectedTarget.slot;
      const existing = getSlotItem(slot);
      const newItem: StuffItem = {
        slot,
        dofusdbId: item.id,
        name: item.name,
        level: item.level,
        iconUrl: item.iconUrl,
        exo: existing?.exo,
      };
      if (isCreatorMode) {
        setCreatorItems((prev) => ({ ...prev, [slot]: newItem }));
      } else {
        setMetaOverrides((prev) => ({ ...prev, [slot]: newItem }));
      }
    } else {
      const idx = inspectedTarget.index;
      const newD: DofusSlotItem = {
        dofusdbId: item.id,
        name: item.name,
        iconUrl: item.iconUrl,
      };
      if (isCreatorMode) {
        setCreatorDofus((prev) => {
          const next = [...prev];
          next[idx] = newD;
          return next;
        });
      } else {
        setMetaDofusOverrides((prev) => ({ ...prev, [idx]: newD }));
      }
    }
  };

  const handleUnequipSlot = (slot: EquipmentSlot) => {
    if (isCreatorMode) {
      setCreatorItems((prev) => {
        const next = { ...prev };
        delete next[slot];
        return next;
      });
    } else {
      setMetaOverrides((prev) => {
        const next = { ...prev };
        delete next[slot];
        return next;
      });
    }
  };

  const handleUnequipDofus = (idx: number) => {
    if (isCreatorMode) {
      setCreatorDofus((prev) => {
        const next = [...prev];
        next[idx] = undefined;
        return next;
      });
    } else {
      setMetaDofusOverrides((prev) => ({ ...prev, [idx]: undefined }));
    }
  };

  const handleSetItemExo = (slot: EquipmentSlot, exoKey: ExoKey) => {
    const current = getSlotItem(slot);
    if (!current) return;
    const updated: StuffItem = { ...current, exo: exoKey || undefined };
    if (isCreatorMode) {
      setCreatorItems((prev) => ({ ...prev, [slot]: updated }));
    } else {
      setMetaOverrides((prev) => ({ ...prev, [slot]: updated }));
    }
  };

  // Fork current Meta Build (Opti OR Low-Cost!) straight into Creator
  const handleForkMetaToCreator = () => {
    const itemsObj: Partial<Record<EquipmentSlot, StuffItem>> = {};
    for (const sl of ALL_SLOTS) {
      const it = getSlotItem(sl);
      if (it) itemsObj[sl] = { ...it };
    }
    const dofArr = Array.from({ length: 6 }, (_, i) => getDofusItem(i));
    setCreatorName(`${activeMetaStuff.name.split('—')[0].trim()}${lowCostMode ? ' (Low-Cost)' : ' (Perso)'}`);
    setCreatorLevel(requiredLevel(activeMetaStuff));
    setCreatorItems(itemsObj);
    setCreatorDofus(dofArr);
    setCreatorDesc(activeMetaStuff.whyMeta);
    setStudioTab('creator');
  };

  // Publish / Save Creator or Meta Build into Community Catalog (Public or Private)
  const handlePublishBuild = (e: React.FormEvent) => {
    e.preventDefault();
    const itemsObj: Partial<Record<EquipmentSlot, StuffItem>> = {};
    for (const sl of ALL_SLOTS) {
      const it = getSlotItem(sl);
      if (it) itemsObj[sl] = { ...it };
    }
    const dofArr = Array.from({ length: 6 }, (_, i) => getDofusItem(i));
    const entry: CommunityBuild = {
      id: `user-${Date.now()}`,
      name: (isCreatorMode ? creatorName : activeBuildTitle).trim() || `Build ${displayCls.name} ${activeLevel}`,
      author: profile.name || 'Joueur_DODEX',
      isMine: true,
      visibility: creatorVisibility,
      classId,
      gender,
      level: activeLevel,
      element:
        investElement === 'str'
          ? 'Terre / Mêlée'
          : investElement === 'int'
            ? 'Feu / Soin'
            : investElement === 'cha'
              ? 'Eau / Retrait'
              : investElement === 'agi'
                ? 'Air / Distance'
                : 'Tank / Placement',
      description: creatorDesc.trim() || `Build ${displayCls.name} niveau ${activeLevel} créé dans DODEX.`,
      createdAt: "À l'instant",
      items: itemsObj,
      dofus: dofArr,
      parcho,
      investElement,
    };
    setCommunityBuilds((prev) => [entry, ...prev]);
    if (entry.visibility === 'public') {
      publishCloudCommunityBuild({
        id: entry.id,
        author: entry.author,
        class_id: entry.classId,
        level: entry.level,
        title: entry.name,
        description: entry.description,
        visibility: entry.visibility,
        payload: entry,
      }).catch(() => {});
    }
    setShowPublishBar(false);
    setPublishToast(true);
    setTimeout(() => setPublishToast(false), 2200);
  };

  // Shareable Build Code Export / Import (supports full item + exo list!)
  const handleCopyBuildCode = () => {
    const itemsPayload: Record<string, [number, string?]> = {};
    for (const sl of ALL_SLOTS) {
      const it = getSlotItem(sl);
      if (it) itemsPayload[sl] = it.exo ? [it.dofusdbId, it.exo] : [it.dofusdbId];
    }
    const dofPayload: Record<number, number> = {};
    for (let i = 0; i < 6; i++) {
      const d = getDofusItem(i);
      if (d) dofPayload[i] = d.dofusdbId;
    }
    const payload = {
      v: 2,
      n: activeBuildTitle,
      c: classId,
      l: activeLevel,
      i: itemsPayload,
      d: dofPayload,
      p: [parcho ? 1 : 0, investElement],
    };
    const encoded = `DODEX2:${btoa(unescape(encodeURIComponent(JSON.stringify(payload))))}`;
    navigator.clipboard?.writeText(encoded).catch(() => {});
    setCopiedBuild(true);
    setTimeout(() => setCopiedBuild(false), 1800);
  };

  const runUniversalImport = async (rawSource: string) => {
    setImportError('');
    setImportDetectedUrl(null);
    const trimmed = rawSource.trim();
    if (!trimmed) {
      setImportError('Colle une liste d’équipements DofusBook, un Ctrl+A de page DofusBook, ou un code DODEX2.');
      return;
    }

    // 1. Native DODEX2 share code
    if (/^DODEX[12]:/i.test(trimmed)) {
      setImportingBuild(true);
      try {
        const raw = trimmed.replace(/^DODEX[12]:/i, '');
        const parsed = JSON.parse(decodeURIComponent(escape(atob(raw))));
        if (parsed.v === 2 && parsed.i) {
          const ids: number[] = [];
          for (const val of Object.values(parsed.i) as [number, string?][]) ids.push(Number(val[0]));
          for (const val of Object.values(parsed.d || {}) as number[]) ids.push(Number(val));
          const fetched = await fetchItemsBatch(ids.filter((x) => x > 0));
          const nextItems: Partial<Record<EquipmentSlot, StuffItem>> = {};
          for (const [slot, val] of Object.entries(parsed.i) as [EquipmentSlot, [number, string?]][]) {
            const det = fetched.get(Number(val[0]));
            if (det) {
              nextItems[slot] = { slot, dofusdbId: det.id, name: det.name, level: det.level, iconUrl: det.iconUrl, exo: val[1] };
            }
          }
          const nextDofus: (DofusSlotItem | undefined)[] = Array(6).fill(undefined);
          for (const [idx, id] of Object.entries(parsed.d || {})) {
            const det = fetched.get(Number(id));
            if (det) nextDofus[Number(idx)] = { dofusdbId: det.id, name: det.name, iconUrl: det.iconUrl };
          }
          if (typeof parsed.c === 'number') handleClassChange(parsed.c);
          setCreatorName(parsed.n || 'Build Importé');
          setCreatorLevel(Number(parsed.l) || 200);
          setCreatorItems(nextItems);
          setCreatorDofus(nextDofus);
          if (Array.isArray(parsed.p)) {
            setParcho(Boolean(parsed.p[0]));
            if (parsed.p[1]) setInvestElement(parsed.p[1]);
          }
          setStudioTab('creator');
          setImportCode('');
          setShowImportBar(false);
          setImportSuccessMsg(`Build "${parsed.n || 'Importé'}" chargé dans le Créateur !`);
          setTimeout(() => setImportSuccessMsg(null), 3200);
          return;
        } else if (parsed.b) {
          setSelectedId(parsed.b);
          if (typeof parsed.c === 'number') handleClassChange(parsed.c);
          setStudioTab('meta');
          setImportCode('');
          setShowImportBar(false);
          return;
        }
        throw new Error('Invalid');
      } catch {
        setImportError('Code DODEX2 invalide.');
      } finally {
        setImportingBuild(false);
      }
      return;
    }

    // 2. DofusBook / Freeform item list live resolver via DofusDB
    setImportingBuild(true);
    try {
      const res = await resolveDofusBookTextImport(trimmed);
      if (res.isUrlOnly && res.detectedUrl) {
        setImportDetectedUrl(res.detectedUrl);
        setImportError(
          'Un lien seul ne suffit pas : ouvre-le ci-dessous, fais Ctrl+A puis Ctrl+C sur la page du stuff, puis clique "Coller & Importer".'
        );
        return;
      }

      if (res.matched.length === 0) {
        setImportError(
          'Aucun équipement Dofus reconnu. Colle directement le texte d’une page DofusBook (Ctrl+A / Ctrl+C) ou une liste d’objets séparés par lignes/virgules.'
        );
        return;
      }

      const nextItems: Partial<Record<EquipmentSlot, StuffItem>> = {};
      const nextDofus: (DofusSlotItem | undefined)[] = Array(6).fill(undefined);
      let dofIdx = 0;
      let maxLvl = 1;

      for (const m of res.matched) {
        if (m.level > maxLvl) maxLvl = m.level;
        if (m.slot === 'Dofus') {
          if (dofIdx < 6) {
            nextDofus[dofIdx] = { dofusdbId: m.dofusdbId, name: m.name, iconUrl: m.iconUrl };
            dofIdx += 1;
          }
        } else {
          nextItems[m.slot] = {
            slot: m.slot,
            dofusdbId: m.dofusdbId,
            name: m.name,
            level: m.level,
            iconUrl: m.iconUrl,
            exo: m.exo,
          };
        }
      }

      setCreatorName(`Import (${displayCls.name} ${maxLvl})`);
      setCreatorLevel(Math.min(200, Math.max(20, maxLvl)));
      setCreatorItems(nextItems);
      setCreatorDofus(nextDofus);
      setStudioTab('creator');
      setImportCode('');
      setShowImportBar(false);
      setImportSuccessMsg(
        `${res.matched.length} équipements importés en live depuis DofusDB dans le Créateur !`
      );
      setTimeout(() => setImportSuccessMsg(null), 3600);
    } catch {
      setImportError('Erreur réseau lors de la résolution DofusDB.');
    } finally {
      setImportingBuild(false);
    }
  };

  const handleImportBuildCode = async (e: React.FormEvent) => {
    e.preventDefault();
    await runUniversalImport(importCode);
  };

  const handlePasteFromClipboardAndImport = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        setImportCode(text);
        await runUniversalImport(text);
      } else {
        setImportError('Presse-papiers vide.');
      }
    } catch {
      setImportError('Colle le texte manuellement avec Ctrl+V dans le champ ci-dessous.');
    }
  };

  // Build Comparator sources
  const creatorComparable = useMemo<ComparableBuild>(
    () => ({
      id: 'creator:live',
      name: `Créateur — ${creatorName || 'Mon Build'}`,
      group: 'Mon Créateur Live',
      level: creatorLevel,
      items: creatorItems,
      dofus: creatorDofus,
      parcho,
      investElement,
      iconUrl: Object.values(creatorItems)[0]?.iconUrl,
    }),
    [creatorName, creatorLevel, creatorItems, creatorDofus, parcho, investElement]
  );

  const savedComparable = useMemo<ComparableBuild[]>(
    () =>
      communityBuilds.map((b) => ({
        id: `comm:${b.id}`,
        name: `${b.name} (@${b.author})`,
        group: b.isMine ? 'Mes Builds Sauvegardés' : 'Catalogue Communauté',
        level: b.level,
        items: b.items,
        dofus: b.dofus,
        parcho: b.parcho,
        investElement: b.investElement,
        iconUrl: Object.values(b.items)[0]?.iconUrl,
      })),
    [communityBuilds]
  );

  const inspectedItem =
    inspectedTarget.kind === 'equip'
      ? getSlotItem(inspectedTarget.slot)
      : undefined;
  const inspectedItemId =
    inspectedTarget.kind === 'equip'
      ? inspectedItem?.dofusdbId || 0
      : getDofusItem(inspectedTarget.index)?.dofusdbId || 0;
  const inspectedDetail = inspectedItemId ? itemDetailsMap.get(inspectedItemId) || null : null;

  const buildUnityPreview = useMemo(
    () =>
      resolveBuildUnityPreview(
        getSlotItem,
        (id) => models[id] || (itemDetailsMap.get(id)?.appearanceId ?? 0),
        (id, fallback) => itemDetailsMap.get(id)?.iconUrl || fallback
      ),
    [
      isCreatorMode,
      creatorItems,
      metaOverrides,
      lowCostMode,
      lowCostVariant,
      activeMetaStuff,
      itemDetailsMap, models,
    ]
  );

  const extraUnitySkins = useMemo(() => {
    if (paperdollLookMode === 'base') return [];
    if (paperdollLookMode === 'apparat') return getWearableUnitySkins(cosmetics);
    // 'stuff' mode: project active build's Unity gear (Coiffe, Cape, Bouclier, Arme)
    return buildUnityPreview.projectedSlots.filter(x => !hiddenSlots.includes(x.slot)).map(x => x.skinId);
  }, [paperdollLookMode, cosmetics, buildUnityPreview, hiddenSlots]);

  const classPickerOptions: PickerOption[] = DOFUS_CLASSES.map((c) => ({
    value: String(c.id),
    label: c.name,
    subtitle: c.roles.join(' • '),
    iconUrl: c.symbolUrl,
    accentColor: c.color,
  }));

  const buildPickerOptions: PickerOption[] = filteredStuffs.map((s) => ({
    value: s.id,
    label: s.name,
    subtitle: `${s.element} • ${s.budget}`,
    badge: `Niv. ${requiredLevel(s)}`,
    iconUrl: s.items[0]?.iconUrl,
    group: s.levelBracket >= 200 ? 'Endgame Niveau 200' : 'Paliers Leveling',
  }));

  const elementOptions: PickerOption[] = [
    'Tous',
    'Multi',
    'Terre',
    'Feu',
    'Eau',
    'Air',
    'Tank',
    'PvP',
    'Farm',
  ].map((el) => ({ value: el, label: el === 'Tous' ? 'Tous éléments' : el }));

  const levelOptions: PickerOption[] = [0, 30, 60, 80, 100, 110, 125, 150, 165, 180, 199, 200].map((lvl) => ({
    value: String(lvl),
    label: lvl === 0 ? 'Tous niveaux' : `Niveau ${lvl}`,
  }));

  const renderJewelSlot = (slot: EquipmentSlot, tooltipPos: 'left' | 'right') => {
    const item = getSlotItem(slot);
    const live = item ? itemDetailsMap.get(item.dofusdbId) : undefined;
    const isSelected = inspectedTarget.kind === 'equip' && inspectedTarget.slot === slot;
    const exoSpec = getExoSpec(item?.exo);
    const isLowCostSwapped = !isCreatorMode && lowCostMode && !metaOverrides[slot] && lowCostVariant.swappedSlots.has(slot);

    return (
      <DofusTooltip
        key={slot}
        position={tooltipPos}
        content={
          item ? (
            <div>
              <div style={{ fontWeight: 700, color: '#fff', fontSize: 12 }}>{item.name}</div>
              <div style={{ fontSize: 10, color: 'var(--kg-accent)', marginBottom: 4 }}>
                {slot} • Niv. {item.level}
                {exoSpec ? ` • ${exoSpec.label}` : ''}
                {isLowCostSwapped ? ' • Variante Low-Cost' : ''}
              </div>
              {live?.stats.slice(0, 6).map((st, i) => (
                <div key={i} style={{ fontSize: 10.5, color: st.startsWith('-') ? '#fca5a5' : '#bbf7d0' }}>
                  {st}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>
              <strong>{slot}</strong> — Emplacement vide (cliquer pour équiper)
            </div>
          )
        }
      >
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            aria-pressed={isSelected} aria-label={item ? `${slot} · ${item.name}` : `${slot} vide`} className={`jewel-slot ${isSelected ? 'selected' : ''}`}
            style={{
              borderStyle: item ? 'solid' : 'dashed',
              borderColor: isSelected
                ? undefined
                : isLowCostSwapped
                  ? 'rgba(52,211,153,0.65)'
                  : item
                    ? undefined
                    : 'rgba(255,255,255,0.16)',
            }}
            onClick={() => setInspectedTarget({ kind: 'equip', slot })}
          >
            {item ? (
              <img
                src={live?.iconUrl || item.iconUrl} data-icon-backup={item.iconUrl}
                alt={item.name}
                onError={(e) => {
                  const img = e.currentTarget;
                  if (img.dataset.fb !== '1') {
                    img.dataset.fb = '1';
                    img.src = DOFUS_UI_ICONS.equipmentShield;
                  }
                }}
                style={{ width: 42, height: 42, objectFit: 'contain' }}
              />
            ) : (
              <Plus size={18} style={{ color: 'var(--kg-text-dim)' }} />
            )}

            {/* Colored Forgemagie / Exo Bubble */}
            {exoSpec && (
              <span
                className="exo-tag"
                style={{
                  background: exoSpec.color,
                  color: exoSpec.textColor,
                  boxShadow: `0 0 8px ${exoSpec.color}88`,
                }}
              >
                {exoSpec.shortLabel}
              </span>
            )}

            {/* Subtle Low-Cost Swapped Dot */}
            {isLowCostSwapped && !exoSpec && (
              <span
                className="exo-tag"
                style={{ background: '#10b981', color: '#022c22', fontSize: 7.5 }}
              >
                Eco
              </span>
            )}

            <span className="jewel-slot-label">{slot.replace('Anneau ', 'Ann. ')}</span>
          </button>

          {/* Quick Unequip X in Creator Mode */}
          {isCreatorMode && item && (
            <button
              type="button"
              title={`Retirer ${item.name}`}
              onClick={(e) => {
                e.stopPropagation();
                handleUnequipSlot(slot);
              }}
              style={{
                position: 'absolute',
                top: -6,
                left: -6,
                width: 16,
                height: 16,
                borderRadius: 99,
                border: '1px solid rgba(255,255,255,0.22)',
                background: 'rgba(10,12,18,0.95)',
                color: '#fca5a5',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                zIndex: 6,
              }}
            >
              <X size={10} />
            </button>
          )}
        </div>
      </DofusTooltip>
    );
  };

  const activeExoSpec = getExoSpec(inspectedItem?.exo);

  return (
    <div data-workshop={studioTab} className="anim-fade-up equipment-view" style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 26 }}>
      {/* OPEN EDITORIAL STUDIO HEADER WITH LIVING OBSIDIAN FORGE SCENE */}
      <div className="dodex-page-header dodex-living-banner" style={{ gap: 10, padding: '14px 16px' }}>
        <CinematicBackdrop scene="banner-stuffs" fallbackImage="banner-stuffs" className="scene-stuffs" embers={18} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', maxWidth: '100%' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexShrink: 0 }}>
              <img src={DOFUS_UI_ICONS.equipmentShield} alt="" style={{ width: 28, height: 28, objectFit: 'contain' }} />
              <h2 className="font-dofus" style={{ fontSize: 19, fontWeight: 800, color: '#faf9fd', whiteSpace: 'nowrap', letterSpacing: '-0.025em' }}>
                Atelier Équipements
              </h2>
            </div>

            <SectionNav label="Atelier Équipements">
              {workshop.filter(tab => ['browse','meta','showroom','catalog'].includes(tab.id)).map(tab => {
                const active = tab.id === 'meta' ? inWorkshop : studioTab === tab.id;
                return <button key={tab.id} type="button" aria-pressed={active} className={active ? 'active' : ''}
                  onClick={() => {setStudioTab(tab.id === 'meta' ? buildMode : tab.id); setShowActionsMenu(false);}}>
                  {tab.icon}{tab.id === 'meta' ? 'Atelier 3D' : tab.label}
                  {tab.id === 'catalog' && <b>{communityBuilds.length}</b>}
                </button>;
              })}
            </SectionNav>
          </div>

          {/* Zen Decluttered Primary Actions + Secondary Actions Menu */}
          {(studioTab === 'meta' || studioTab === 'creator') && (
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', position: 'relative' }}>
              <button
                type="button"
                className="dofus-btn"
                style={{ padding: '5px 9px', fontSize: 11 }}
                onClick={() =>
                  setCraftModal({
                    mode: 'full-build',
                    buildName: activeBuildTitle,
                    buildItemIds: ALL_SLOTS.map((sl) => getSlotItem(sl)?.dofusdbId).filter((x): x is number => Boolean(x)),
                  })
                }
              >
                <img src={DOFUS_UI_ICONS.hdvBourse} alt="" style={{ width: 14, height: 14, objectFit: 'contain' }} /> Craft HDV
              </button>
              <button
                type="button"
                className={`dofus-btn ${showImportBar ? 'dofus-btn-primary' : ''}`}
                style={{ padding: '5px 9px', fontSize: 11 }}
                onClick={() => {
                  setShowImportBar((v) => !v);
                  setShowActionsMenu(false);
                }}
              >
                <Share2 size={12} /> Importer un stuff
              </button>
              <button
                type="button"
                className={`dofus-btn ${showActionsMenu ? 'dofus-btn-primary' : ''}`}
                style={{ padding: '5px 9px', fontSize: 11 }}
                onClick={() => setShowActionsMenu((v) => !v)}
                title="Partager, Publier au Catalogue ou demander conseil à l'Oracle IA"
              >
                <MoreHorizontal size={13} />
                {copiedBuild ? 'Copié !' : publishToast ? 'Publié !' : 'Plus'}
              </button>

              {showActionsMenu && (
                <div
                  className="dofus-panel-accent anim-fade-up"
                  style={{
                    position: 'absolute',
                    top: 34,
                    right: 0,
                    zIndex: 45,
                    width: 210,
                    padding: 6,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 3,
                  }}
                >
                  <button
                    type="button"
                    className="dofus-picker-option"
                    style={{ padding: '6px 8px', fontSize: 11.5, color: '#fff', justifyContent: 'flex-start' }}
                    onClick={() => {
                      handleCopyBuildCode();
                      setShowActionsMenu(false);
                    }}
                  >
                    <Copy size={12} style={{ color: 'var(--kg-accent)' }} /> Partager code DODEX2
                  </button>
                  <button
                    type="button"
                    className="dofus-picker-option"
                    style={{ padding: '6px 8px', fontSize: 11.5, color: '#fff', justifyContent: 'flex-start' }}
                    onClick={() => {
                      setShowPublishBar((v) => !v);
                      setShowActionsMenu(false);
                    }}
                  >
                    <Save size={12} style={{ color: '#4ade80' }} /> Publier au Catalogue
                  </button>
                  <button
                    type="button"
                    className="dofus-picker-option"
                    style={{ padding: '6px 8px', fontSize: 11.5, color: '#fff', justifyContent: 'flex-start' }}
                    onClick={() => {
                      setShowActionsMenu(false);
                      onAskAi(
                        `Propose-moi le meilleur stuff méta ATM sur Dofus 3 Unity pour un ${displayCls.name} niveau ${activeLevel} (mode PvM optimisé et variante budget) avec les noms exacts de chaque objet.`
                      );
                    }}
                  >
                    <Sparkles size={12} style={{ color: 'var(--kg-secondary)' }} /> Conseil Oracle IA
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* CONTEXTUAL SUB-BAR FOR META BUILDS (RESPONSIVE!) */}
        {inWorkshop && <div className="workshop-modes">
          <SectionNav label="Outils du build">
            {workshop.filter(tab => ['meta','creator','compare','poutch'].includes(tab.id)).map(tab =>
              <button type="button" key={tab.id} aria-pressed={studioTab===tab.id} className={studioTab===tab.id?'active':''}
                onClick={()=>{setShowActionsMenu(false);setCompareTargetBId(null);setStudioTab(tab.id)}}>
                {tab.icon}{tab.label}
              </button>)}
          </SectionNav>
          <span title={activeBuildTitle}>{activeBuildTitle}</span>
        </div>}
        {studioTab === 'meta' && (
          <div className="stuffs-meta-bar">
            <DofusPicker
              value={String(classId)}
              options={classPickerOptions}
              onChange={(val) => handleClassChange(Number(val))}
            />

            <DofusPicker
              value={activeMetaStuff.id}
              options={buildPickerOptions}
              onChange={(val) => {
                setSelectedId(val);
                setMetaOverrides({});
                setMetaDofusOverrides({});
                setLowCostMode(false);
              }}
            />

            <DofusPicker value={elementFilter} options={elementOptions} onChange={setElementFilter} />
            <DofusPicker value={levelFilter} options={levelOptions} onChange={setLevelFilter} />

            {/* LIVE OPTI / LOW-COST TOGGLE + EDIT IN CREATOR */}
            <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
              <div
                style={{
                  display: 'inline-flex',
                  padding: 2,
                  borderRadius: 8,
                  background: 'rgba(0,0,0,0.55)',
                  border: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <button
                  type="button"
                  className={`dofus-btn ${!lowCostMode ? 'dofus-btn-primary' : ''}`}
                  style={{ border: 'none', padding: '4px 8px', fontSize: 10.5, whiteSpace: 'nowrap' }}
                  onClick={() => {
                    setLowCostMode(false);
                    setMetaOverrides({});
                    setMetaDofusOverrides({});
                  }}
                >
                  Opti
                </button>
                <button
                  type="button"
                  className={`dofus-btn ${lowCostMode ? 'dofus-btn-accent' : ''}`}
                  style={{ border: 'none', padding: '4px 8px', fontSize: 10.5, whiteSpace: 'nowrap' }}
                  title="Remplace en direct les items & Dofus chers par leurs équivalents Low-Cost sur le personnage et dans les stats"
                  onClick={() => {
                    setLowCostMode(true);
                    setMetaOverrides({});
                    setMetaDofusOverrides({});
                  }}
                >
                  <Coins size={11} /> Low-Cost
                </button>
              </div>

              <button
                type="button"
                className="dofus-btn"
                style={{ padding: '5px 8px', fontSize: 10.5 }}
                title="Copier ce build dans le créateur pour le personnaliser librement"
                onClick={handleForkMetaToCreator}
              >
                <Wand2 size={11} /> Éditer
              </button>
            </div>
          </div>
        )}

        {/* CONTEXTUAL SUB-BAR FOR CREATOR MODE (RESPONSIVE!) */}
        {studioTab === 'creator' && (
          <div className="stuffs-creator-bar">
            <input
              type="text"
              className="dofus-input"
              placeholder="Nom de ton build théorique (ex: Bellaphone 200 Feu Crit)…"
              value={creatorName}
              onChange={(e) => setCreatorName(e.target.value)}
            />

            <DofusPicker
              value={String(classId)}
              options={classPickerOptions}
              onChange={(val) => handleClassChange(Number(val))}
            />

            <div style={{ display: 'flex', alignItems: 'center', gap: 5, background: 'rgba(0,0,0,0.48)', padding: '3px 8px', borderRadius: 9, border: '1px solid rgba(255,255,255,0.08)' }}>
              <span style={{ fontSize: 10.5, color: 'var(--kg-text-muted)', fontWeight: 700 }}>Niv.</span>
              <input
                type="number"
                min={1}
                max={200}
                value={creatorLevel}
                onChange={(e) => setCreatorLevel(Math.min(200, Math.max(1, Number(e.target.value) || 1)))}
                style={{ width: 48, background: 'transparent', border: 'none', color: '#fff', fontWeight: 700, fontSize: 12, outline: 'none' }}
              />
              <button
                type="button"
                className="dofus-badge"
                style={{ cursor: 'pointer', fontSize: 9 }}
                onClick={() => setCreatorLevel(200)}
              >
                200
              </button>
            </div>

            <button
              type="button"
              className="dofus-btn"
              style={{ padding: '6px 9px', fontSize: 11, color: '#fca5a5' }}
              disabled={!Object.keys(creatorItems).length && !creatorDofus.some(Boolean)}
              title="Vider tous les emplacements pour partir de zéro"
              onClick={() => {
                setCreatorItems({});
                setCreatorDofus([undefined, undefined, undefined, undefined, undefined, undefined]);
              }}
            >
              <Trash2 size={12} /> Vider ({Object.keys(creatorItems).length + creatorDofus.filter(Boolean).length})
            </button>
          </div>
        )}

        {/* IMPORT BUILD BAR */}
        {/* LIVE IMPORT SUCCESS TOAST */}
        {importSuccessMsg && (
          <div
            className="anim-fade-up"
            style={{
              marginTop: 9,
              padding: '7px 10px',
              borderRadius: 8,
              background: 'rgba(16, 185, 129, 0.14)',
              border: '1px solid rgba(16, 185, 129, 0.36)',
              color: '#6ee7b7',
              fontSize: 11.5,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Check size={13} /> {importSuccessMsg}
          </div>
        )}

        {/* UNIVERSAL DOFUSBOOK / ITEM-LIST / DODEX2 IMPORTER */}
        {showImportBar && (
          <form
            onSubmit={handleImportBuildCode}
            className="anim-fade-up"
            style={{
              marginTop: 10,
              padding: 11,
              borderRadius: 10,
              background: 'rgba(0,0,0,0.58)',
              border: '1px solid color-mix(in srgb, var(--kg-accent) 36%, transparent)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: '#fff' }}>
                Importer un stuff — page DofusBook ou Huzounet, liste d’objets, code DODEX2
              </span>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="dofus-btn dofus-btn-accent"
                  style={{ padding: '3px 8px', fontSize: 10.5 }}
                  disabled={importingBuild}
                  onClick={handlePasteFromClipboardAndImport}
                >
                  <Copy size={11} /> Coller & Importer (1-clic)
                </button>
                <button
                  type="button"
                  className="dofus-btn"
                  style={{ padding: '3px 8px', fontSize: 10.5 }}
                  disabled={importingBuild}
                  onClick={() =>
                    runUniversalImport(
                      "Coiffe de Padgref\nCape du Professeur Xa\nAmulette du Strigide\nAnneau de Padgref (Exo PA)\nAlliance Gloursonne (Exo PM)\nCeinture du Strigide\nBottes du Strigide\nArc du Chaloeil\nBouclier d'Asse\nKokulte\nDofus Vulbis\nDofus Pourpre\nDofus Turquoise\nDofus Ocre\nDofus Nébuleux\nDofus Sylvestre"
                    )
                  }
                >
                  <Sparkles size={11} style={{ color: 'var(--kg-accent)' }} /> Exemple Multi Crit 200
                </button>
              </div>
            </div>

            <textarea
              className="dofus-input"
              rows={3}
              style={{ fontSize: 11.5, resize: 'vertical', lineHeight: 1.45 }}
              placeholder="Colle ici un Ctrl+A / Ctrl+C depuis une page de stuff (DofusBook, Huzounet), une liste d'équipements (ex: Coiffe de Padgref, Alliance Gloursonne Exo PA...) ou un code DODEX2:..."
              value={importCode}
              onChange={(e) => setImportCode(e.target.value)}
              autoFocus
            />

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ fontSize: 10.5, color: 'var(--kg-text-dim)' }}>
                Détecte automatiquement les 10 emplacements, les 6 Dofus/Trophées et les Exos (PA, PM, PO, % Do Sort/Dist/Mêlée).
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                {importDetectedUrl && (
                  <button
                    type="button"
                    className="dofus-btn"
                    style={{ padding: '5px 10px', fontSize: 11 }}
                    onClick={() => onOpenExternal(importDetectedUrl)}
                  >
                    Ouvrir la page ↗
                  </button>
                )}
                <button type="submit" className="dofus-btn dofus-btn-primary" disabled={importingBuild}>
                  {importingBuild ? <Loader2 size={12} className="anim-spin" /> : <Share2 size={12} />}
                  {importingBuild ? 'Résolution DofusDB...' : 'Importer dans le Créateur'}
                </button>
              </div>
            </div>

            {importError && <span style={{ fontSize: 11, color: '#fca5a5' }}>{importError}</span>}
          </form>
        )}

        {/* PUBLISH / SAVE TO CATALOG BAR (PUBLIC OR PRIVATE + DESCRIPTION!) */}
        {showPublishBar && (
          <form
            onSubmit={handlePublishBuild}
            className="anim-fade-up"
            style={{
              marginTop: 10,
              padding: 10,
              borderRadius: 10,
              background: 'rgba(0,0,0,0.55)',
              border: '1px solid rgba(168,85,247,0.32)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: '#fff' }}>
                Enregistrer / Publier dans le Catalogue DODEX
              </span>
              <FilterGroup label="Visibilité du build" style={{ display: 'flex', gap: 5 }}>
                <button
                  type="button"
                  aria-pressed={creatorVisibility === 'public'} className={`dofus-btn ${creatorVisibility === 'public' ? 'dofus-btn-emerald' : ''}`}
                  style={{ padding: '4px 9px', fontSize: 10.5 }}
                  onClick={() => setCreatorVisibility('public')}
                >
                  <Globe size={11} /> Public (Catalogue)
                </button>
                <button
                  type="button"
                  aria-pressed={creatorVisibility === 'private'} className={`dofus-btn ${creatorVisibility === 'private' ? 'dofus-btn-primary' : ''}`}
                  style={{ padding: '4px 9px', fontSize: 10.5 }}
                  onClick={() => setCreatorVisibility('private')}
                >
                  <Lock size={11} /> Privé (Moi seul)
                </button>
              </FilterGroup>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8 }}>
              <input
                type="text"
                className="dofus-input"
                placeholder="Petite description (ex: Build solo Songes 12/6, variante low-cost, tips de combo)…"
                value={creatorDesc}
                onChange={(e) => setCreatorDesc(e.target.value)}
              />
              <button type="submit" className="dofus-btn dofus-btn-primary">
                <Save size={12} /> {creatorVisibility === 'public' ? 'Publier en Public' : 'Sauver en Privé'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* TAB: CATALOGUE STUFFS (TOUTES CLASSES & TOUTES TRANCHES 30 -> 200) */}
      {studioTab === 'browse' && (
        <StuffCatalogBrowser
          selectedClassId={classId}
          onSelectClass={handleClassChange}
          onOpenBuildInStudio={(stuffId, lowCost) => {
            setLevelFilter('0');
            setElementFilter('Tous');
            setSelectedId(stuffId);
            setLowCostMode(Boolean(lowCost));
            setMetaOverrides({});
            setMetaDofusOverrides({});
            setStudioTab('meta');
          }}
          onAskAi={onAskAi}
          playerLevel={profile.level}
          onOpenExternal={onOpenExternal}
        />
      )}

      {/* TAB: SHOWROOM COSMÉTIQUE UNITY */}
      {studioTab === 'showroom' && (
        <CosmeticShowroom
          profileId={profile.id}
          classId={classId}
          gender={gender}
          faceIndex={faceIndex}
          colors={charColors}
          cosmetics={cosmetics}
          onChangeClass={handleClassChange}
          onChangeGender={(g) => {
            setGender(g);
            setCharColors(getOfficialUnityColors(classId, g));
          }}
          onChangeFace={setFaceIndex}
          onChangeColors={setCharColors}
          onChangeCosmetics={setCosmetics}
          onSaveLookToProfile={handleSaveLookToProfile}
        />
      )}

      {/* TAB: CATALOGUE COMMUNAUTAIRE */}
      {studioTab === 'catalog' && (
        <CommunityCatalog
          builds={communityBuilds}
          onToggleVisibility={(id) =>
            setCommunityBuilds((prev) =>
              prev.map((b) =>
                b.id === id ? { ...b, visibility: b.visibility === 'public' ? 'private' : 'public' } : b
              )
            )
          }
          onDeleteBuild={(id) => setCommunityBuilds((prev) => prev.filter((b) => b.id !== id))}
          onOpenInCreator={(b) => {
            handleClassChange(b.classId);
            setGender(b.gender);
            setCreatorName(b.name);
            setCreatorLevel(b.level);
            setCreatorItems(b.items);
            setCreatorDofus(b.dofus);
            setCreatorDesc(b.description);
            setParcho(b.parcho);
            setInvestElement(b.investElement);
            setStudioTab('creator');
          }}
          onCompareBuild={(b) => {
            setCompareTargetBId(`comm:${b.id}`);
            setStudioTab('compare');
          }}
          onStartCreateNew={() => {
            setStudioTab('creator');
            setShowPublishBar(true);
          }}
        />
      )}

      {/* TAB: COMPARATEUR DE BUILDS */}
      {studioTab === 'compare' && (
        <StuffComparator
          creatorBuild={isCreatorMode ? creatorComparable : {
            id: 'equipped:live', name: activeBuildTitle, group: 'Équipement actuel',
            level: activeLevel, parcho, investElement,
            items: Object.fromEntries(ALL_SLOTS.filter(slot=>getSlotItem(slot)).map(slot=>[slot,getSlotItem(slot)])),
            dofus: Array.from({length:6},(_,i)=>getDofusItem(i))
          }}
          savedBuilds={isCreatorMode ? savedComparable : [creatorComparable,...savedComparable]}
          initialBuildBId={compareTargetBId}
        />
      )}

      {/* TAB: SIMULATEUR DE DÉGÂTS SUR MANNEQUIN POUTCH (VRAIS SORTS DOFUS 3!) */}
      {studioTab === 'poutch' && (
        <DamageSimulator
          classId={classId}
          onChangeClass={handleClassChange}
          buildName={activeBuildTitle}
          stats={computedStats}
          equippedWeapon={(() => {
            const w = getSlotItem('Arme');
            return w ? itemDetailsMap.get(w.dofusdbId) || null : null;
          })()}
        />
      )}


      {/* TABS: BUILDS MÉTA & CRÉATEUR DE STUFF */}
      {(studioTab === 'meta' || studioTab === 'creator') && (
        <>
          {/* HERO ROW: LIVE PAPERDOLL + LIVE STATS (Balanced Responsive Grid) */}
          <div className="atelier-hero-grid">
            {/* LEFT: CLEAN PAPERDOLL + LIVE WEBGL DOFUS 3 UNITY MODEL */}
            <div className="dofus-panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12, minWidth: 0 }}>
              {/* Smoked-Glass Pedestal Toolbar */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                <FilterGroup label="Genre du modèle" mini className="titlebar-pill" style={{ padding: 2.5, gap: 3 }}>
                  <button
                    type="button"
                    aria-pressed={gender === 'male'} className={`studio-seg-tab ${gender === 'male' ? 'active' : ''}`}
                    style={{ padding: '3px 8px', fontSize: 10.5 }}
                    onClick={() => {
                      setGender('male');
                      setCharColors(getOfficialUnityColors(classId, 'male'));
                    }}
                  >
                    H
                  </button>
                  <button
                    type="button"
                    aria-pressed={gender === 'female'} className={`studio-seg-tab ${gender === 'female' ? 'active' : ''}`}
                    style={{ padding: '3px 8px', fontSize: 10.5 }}
                    onClick={() => {
                      setGender('female');
                      setCharColors(getOfficialUnityColors(classId, 'female'));
                    }}
                  >
                    F
                  </button>
                  <button
                    type="button"
                    className="studio-seg-tab"
                    style={{ padding: '3px 8px', fontSize: 10.5 }}
                    onClick={() => setFaceIndex((f) => (f + 1) % 8)}
                  >
                    Visage {faceIndex + 1}/8
                  </button>
                </FilterGroup>

                <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                  <button type="button" className="dofus-btn" style={{padding:'5px 9px',fontSize:11}} onClick={()=>setInspect(true)}>Inspection</button>
                  {inspect && <Inspection
                    close={()=>setInspect(false)} getItem={getSlotItem}
                    actual={id=>itemDetailsMap.get(id)?.appearanceId ?? 0}
                    models={models} assign={(id,value)=>{
                      const next={...models};
                      if(value) next[id]=value; else delete next[id];
                      localStorage.setItem(modelKey,JSON.stringify(next));
                      setModels(next);
                    }}
                    hidden={hiddenSlots} hide={hideSlots}
                    mode={paperdollLookMode} change={setPaperdollLookMode}
                    avatar={{classId,gender,faceIndex,direction,colors:charColors,extraSkins:extraUnitySkins,hasWings:paperdollLookMode==='apparat' && !!cosmetics.wing}}
                    turn={setDirection} paused={animPaused} pause={setAnimPaused}
                  />}
                  {/* 3-Mode Unity Paperdoll Switcher: Stuff équipé / Apparence / Modèle Nu */}
                  <FilterGroup label="Apparence du personnage" mini
                    className="titlebar-pill"
                    style={{ padding: 2, gap: 2 }}
                    title="Basculer l'apparence Unity WebGL : Stuff du build actif, Apparence ou Modèle nu"
                  >
                    {(
                      [
                        { id: 'stuff', label: 'Stuff' },
                        { id: 'apparat', label: 'Apparat' },
                        { id: 'base', label: 'Nu' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        aria-pressed={paperdollLookMode === m.id} className={`studio-seg-tab ${paperdollLookMode === m.id ? 'active' : ''}`}
                        style={{ padding: '2.5px 7px', fontSize: 10 }}
                        onClick={() => setPaperdollLookMode(m.id)}
                      >
                        {m.label}
                      </button>
                    ))}
                  </FilterGroup>
                  <button
                    type="button"
                    className="dofus-btn"
                    style={{ padding: '4px 9px', fontSize: 10.5 }}
                    disabled={exportingCard}
                    onClick={async () => {
                      setExportingCard(true);
                      try {
                        await exportCharacterShowcasePng({
                          characterName: profile.name,
                          className: displayCls.name,
                          classColor: displayCls.color,
                          classSymbolUrl: displayCls.symbolUrl,
                          level: activeLevel,
                          server: profile.server,
                          buildTitle: activeBuildTitle,
                          stats: computedStats,
                          itemIcons: ALL_SLOTS.map((sl) => {
                            const it = getSlotItem(sl);
                            if (!it) return null;
                            const live = itemDetailsMap.get(it.dofusdbId);
                            const exoSpec = getExoSpec(it.exo);
                            return {
                              name: it.name,
                              iconUrl: live?.iconUrl || it.iconUrl,
                              exo: exoSpec?.shortLabel,
                              exoColor: exoSpec?.color,
                            };
                          }).filter((x): x is NonNullable<typeof x> => x !== null),
                          dofusIcons: Array.from({ length: 6 }, (_, i) => getDofusItem(i))
                            .filter((x): x is DofusSlotItem => Boolean(x))
                            .map((d) => ({
                              name: d.name,
                              iconUrl: itemDetailsMap.get(d.dofusdbId)?.iconUrl || d.iconUrl,
                            })),
                        });
                      } finally {
                        setExportingCard(false);
                      }
                    }}
                    title="Exporter une Carte Showcase PNG haute résolution (1200×675) pour Discord / Guilde"
                  >
                    <Camera size={10} style={{ color: 'var(--kg-secondary)' }} /> {exportingCard ? 'Export...' : 'Carte PNG'}
                  </button>
                  <button
                    type="button"
                    className="dofus-btn"
                    style={{ padding: '4px 9px', fontSize: 10.5 }}
                    onClick={() => setStudioTab('showroom')}
                    title="Modifier les apparats et les couleurs"
                  >
                    <Palette size={10} style={{ color: 'var(--kg-accent)' }} /> Apparence
                  </button>
                  <button
                    type="button"
                    className="dofus-btn-icon"
                    style={{ width: 25, height: 25 }}
                    onClick={() => setAnimPaused((p) => !p)}
                    title={animPaused ? 'Reprendre animation' : 'Pause'}
                  >
                    {animPaused ? <Play size={10} /> : <Pause size={10} />}
                  </button>
                </div>
              </div>

              {/* 3-COLUMN PAPERDOLL */}
              <div style={{ display: 'grid', gridTemplateColumns: '60px minmax(0, 1fr) 60px', gap: 10, alignItems: 'center', flex: 1 }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20, paddingBottom: 10 }}>
                  {LEFT_SLOTS.map((sl) => renderJewelSlot(sl, 'right'))}
                </div>

                <div
                  className="char-pedestal"
                  style={{
                    cursor: 'grab',
                    userSelect: 'none',
                    ['--stage-color' as string]: displayCls.color,
                  }}
                  onPointerDown={(e) => {
                    dragStartXRef.current = e.clientX;
                  }}
                  onPointerMove={(e) => {
                    if (dragStartXRef.current === null) return;
                    const dx = e.clientX - dragStartXRef.current;
                    if (Math.abs(dx) >= 28) {
                      setDirection((d) => (d + (dx > 0 ? 1 : 7)) % 8);
                      dragStartXRef.current = e.clientX;
                    }
                  }}
                  onPointerUp={() => { dragStartXRef.current = null; }}
                  onPointerLeave={() => { dragStartXRef.current = null; }}
                >
                  <div
                    className="char-pedestal-ring"
                    style={{
                      background: `radial-gradient(ellipse at center, ${displayCls.color}40 0%, rgba(168,85,247,0.16) 55%, transparent 75%)`,
                    }}
                  />

                  {lowCostMode && !isCreatorMode && (
                    <span
                      className="dofus-badge"
                      style={{
                        position: 'absolute',
                        top: 8,
                        left: 8,
                        zIndex: 4,
                        fontSize: 9.5,
                        background: 'rgba(16,185,129,0.2)',
                        borderColor: 'rgba(52,211,153,0.5)',
                        color: '#6ee7b7',
                      }}
                    >
                      <Coins size={10} /> Version Low-Cost Active
                    </span>
                  )}

                  {!inspect && <DofusUnityCanvas
                    key={paperdollLookMode}
                    classId={classId}
                    gender={gender}
                    faceIndex={faceIndex}
                    direction={direction}
                    colors={charColors}
                    extraSkins={extraUnitySkins}
                    hasWings={Boolean(paperdollLookMode === 'apparat' && cosmetics.wing)}
                    scale={2.45}
                    paused={animPaused}
                  />}

                  {/* Live Equipped Familier / Montilier Companion Badge in Stuff Preview Mode */}
                  {paperdollLookMode === 'stuff' && buildUnityPreview.companion && (
                    <DofusTooltip
                      position="left"
                      content={`Familier / Montilier du build : ${buildUnityPreview.companion.name}`}
                    >
                      <div
                        style={{
                          position: 'absolute',
                          right: 10,
                          bottom: 42,
                          zIndex: 4,
                          width: 46,
                          height: 46,
                          borderRadius: 12,
                          background: 'rgba(8, 9, 14, 0.82)',
                          border: '1px solid rgba(255,255,255,0.12)',
                          backdropFilter: 'blur(8px)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          boxShadow: '0 8px 20px rgba(0,0,0,0.45)',
                        }}
                      >
                        <img
                          src={buildUnityPreview.companion.iconUrl}
                          alt={buildUnityPreview.companion.name}
                          style={{ width: 34, height: 34, objectFit: 'contain' }}
                        />
                      </div>
                    </DofusTooltip>
                  )}

                  <div
                    style={{
                      position: 'absolute',
                      bottom: 8,
                      left: 6,
                      right: 6,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      zIndex: 4,
                    }}
                  >
                    <button
                      type="button"
                      className="dofus-btn-icon"
                      style={{ width: 24, height: 24, background: 'rgba(5,6,9,0.85)' }}
                      onClick={() => setDirection((d) => (d + 7) % 8)}
                    >
                      <ChevronLeft size={13} />
                    </button>
                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        color: '#fff',
                        padding: '3px 10px',
                        borderRadius: 999,
                        background: 'rgba(5, 6, 9, 0.88)',
                        border: '1px solid rgba(255,255,255,0.1)',
                      }}
                    >
                      {displayCls.name} • Niv. {activeLevel}
                    </span>
                    <button
                      type="button"
                      className="dofus-btn-icon"
                      style={{ width: 24, height: 24, background: 'rgba(5,6,9,0.85)' }}
                      onClick={() => setDirection((d) => (d + 1) % 8)}
                    >
                      <ChevronRight size={13} />
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20, paddingBottom: 10 }}>
                  {RIGHT_SLOTS.map((sl) => renderJewelSlot(sl, 'left'))}
                </div>
              </div>

              {/* 6 DOFUS & TROPHIES SLOTS — 100% Symmetrical & Even Widths! */}
              <div className="atelier-dofus-row">
                {Array.from({ length: 6 }).map((_, idx) => {
                  const d = getDofusItem(idx);
                  const isSel = inspectedTarget.kind === 'dofus' && inspectedTarget.index === idx;
                  return (
                    <div key={idx} style={{ position: 'relative', minWidth: 0 }}>
                      <DofusTooltip
                        fullWidth
                        content={d ? <strong>{d.name}</strong> : 'Emplacement Dofus / Trophée libre (clic pour équiper)'}
                      >
                        <button
                          type="button"
                          onClick={() => setInspectedTarget({ kind: 'dofus', index: idx })}
                          aria-pressed={isSel} className={`paperdoll-dofus-slot ${isSel ? 'selected' : ''}`}
                        >
                          {d ? (
                            <>
                              <img
                                src={itemDetailsMap.get(d.dofusdbId)?.iconUrl || d.iconUrl} data-icon-backup={d.iconUrl}
                                alt={d.name}
                                onError={(e) => {
                                  const img = e.currentTarget;
                                  if (img.dataset.fb !== '1') {
                                    img.dataset.fb = '1';
                                    img.src = DOFUS_UI_ICONS.guidesDofus;
                                  }
                                }}
                                style={{ width: 28, height: 28, objectFit: 'contain', flexShrink: 0 }}
                              />
                              <span
                                style={{
                                  fontSize: 9,
                                  fontWeight: 600,
                                  color: isSel ? '#fff' : 'var(--kg-text-muted)',
                                  width: '100%',
                                  textAlign: 'center',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                  padding: '0 2px',
                                }}
                              >
                                {d.name.replace(/^Dofus (des |du |de la )?/i, '')}
                              </span>
                            </>
                          ) : (
                            <span style={{ fontSize: 9.5, fontWeight: 600, color: 'var(--kg-text-dim)' }}>+ Dofus</span>
                          )}
                        </button>
                      </DofusTooltip>
                      {isCreatorMode && d && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleUnequipDofus(idx);
                          }}
                          style={{
                            position: 'absolute',
                            top: -4,
                            right: -4,
                            width: 15,
                            height: 15,
                            borderRadius: 99,
                            border: 'none',
                            background: 'rgba(10,12,18,0.9)',
                            color: '#fca5a5',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                          }}
                        >
                          <X size={9} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* RIGHT: LIVE STATS SHEET WITH OFFICIAL IN-GAME ICONS */}
            <div className="dofus-panel" style={{ padding: 13, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 }}>
                  <span className="font-dofus" style={{ fontSize: 13.5, color: 'var(--kg-accent)' }}>
                    Caractéristiques Live
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <label className="dofus-badge" style={{ cursor: 'pointer', gap: 4 }}>
                      <input type="checkbox" checked={parcho} onChange={(e) => setParcho(e.target.checked)} style={{ accentColor: 'var(--kg-accent)' }} />
                      Parcho 100
                    </label>
                    {loadingStats ? (
                      <Loader2 size={12} style={{ animation: 'spin 1s linear infinite', color: 'var(--kg-accent)' }} />
                    ) : (
                      <span className="dofus-badge dofus-badge-green">Jets DofusDB</span>
                    )}
                  </div>
                </div>

                {computedStats.points.length > 0 && (
                  <p style={{ margin: 0, fontSize: 11, color: 'var(--kg-text-muted)', lineHeight: 1.4 }}>
                    Points à placer : {computedStats.points.join(' ; ')}.
                  </p>
                )}
                {computedStats.warnings.length > 0 && (
                  <p role="alert" style={{ margin: 0, fontSize: 11, color: '#fbbf24', lineHeight: 1.4 }}>
                    ⚠ Impossible tel quel en jeu : {computedStats.warnings.join(' ; ')}.
                  </p>
                )}

                {/* PA / PM / PO / CRIT Hero Gems */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 7 }}>
                  {[
                    { label: 'PA', val: computedStats.pa, iconUrl: DOFUS_STAT_ICONS.pa, color: '#60a5fa', bg: 'rgba(59,130,246,0.11)' },
                    { label: 'PM', val: computedStats.pm, iconUrl: DOFUS_STAT_ICONS.pm, color: '#4ade80', bg: 'rgba(34,197,94,0.11)' },
                    { label: 'PO', val: `+${computedStats.po}`, iconUrl: DOFUS_STAT_ICONS.po, color: '#e5b454', bg: 'rgba(229,180,84,0.11)' },
                    { label: 'Crit', val: `${computedStats.crit}%`, iconUrl: DOFUS_STAT_ICONS.crit, color: '#c084fc', bg: 'rgba(168,85,247,0.13)' },
                  ].map((g) => (
                    <div
                      key={g.label} className="work-stat"
                      style={{
                        padding: '8px 6px',
                        borderRadius: 10,
                        background: g.bg,
                        border: `1px solid ${g.color}3d`,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 3,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: g.color, fontSize: 10.5, fontWeight: 700 }}>
                        <img src={g.iconUrl} alt={g.label} style={{ width: 15, height: 15, objectFit: 'contain' }} />
                        {g.label}
                      </div>
                      <div className="tabular-nums" style={{ fontSize: 16.5, fontWeight: 800, color: '#fff' }}>
                        {g.val}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Capital Stat Investment */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 4, marginTop: 8 }}>
                  {[
                    { id: 'str', label: 'Force', c: '#d97706' },
                    { id: 'int', label: 'Intel', c: '#ef4444' },
                    { id: 'cha', label: 'Chance', c: '#38bdf8' },
                    { id: 'agi', label: 'Agilité', c: '#22c55e' },
                    { id: 'vit', label: 'Full Vit', c: '#ec4899' },
                  ].map((el) => (
                    <button
                      key={el.id}
                      type="button"
                      onClick={() => setInvestElement(el.id as any)}
                      style={{
                        padding: '4px 2px',
                        borderRadius: 6,
                        fontSize: 10,
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: investElement === el.id ? `1px solid ${el.c}` : '1px solid rgba(255,255,255,0.08)',
                        background: investElement === el.id ? `${el.c}2c` : 'rgba(0,0,0,0.38)',
                        color: investElement === el.id ? '#fff' : 'var(--kg-text-muted)',
                      }}
                    >
                      {el.label}
                    </button>
                  ))}
                </div>

                {/* Primary & Secondary Stats Grid with Proportional Visual Micro-Gauges */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 9 }}>
                  {[
                    { label: 'Vitalité', val: computedStats.vit.toLocaleString('fr-FR'), num: computedStats.vit, max: 5200, color: '#ec4899', iconUrl: DOFUS_STAT_ICONS.vitality },
                    { label: 'Puissance', val: computedStats.puiss, num: computedStats.puiss, max: 550, color: '#a855f7', iconUrl: DOFUS_STAT_ICONS.power },
                    { label: 'Force', val: computedStats.str, num: computedStats.str, max: 1400, color: '#d97706', iconUrl: DOFUS_STAT_ICONS.strength },
                    { label: 'Intelligence', val: computedStats.int, num: computedStats.int, max: 1400, color: '#ef4444', iconUrl: DOFUS_STAT_ICONS.intelligence },
                    { label: 'Chance', val: computedStats.cha, num: computedStats.cha, max: 1400, color: '#38bdf8', iconUrl: DOFUS_STAT_ICONS.chance },
                    { label: 'Agilité', val: computedStats.agi, num: computedStats.agi, max: 1400, color: '#22c55e', iconUrl: DOFUS_STAT_ICONS.agility },
                    { label: 'Do Critiques', val: `${computedStats.doCrit >= 0 ? '+' : ''}${computedStats.doCrit}`, num: computedStats.doCrit, max: 180, color: '#c084fc', iconUrl: DOFUS_STAT_ICONS.critDamage },
                    { label: 'Sagesse', val: computedStats.sag, num: computedStats.sag, max: 600, color: '#94a3b8', iconUrl: DOFUS_STAT_ICONS.wisdom },
                    { label: 'Prospection', val: computedStats.pp, num: computedStats.pp, max: 400, color: '#38bdf8', iconUrl: DOFUS_STAT_ICONS.prospecting },
                    { label: 'Soins', val: `${computedStats.soin >= 0 ? '+' : ''}${computedStats.soin}`, num: computedStats.soin, max: 180, color: '#f472b6', iconUrl: DOFUS_STAT_ICONS.heal },
                    { label: 'Tacle', val: computedStats.tacle, num: computedStats.tacle, max: 140, color: '#22c55e', iconUrl: DOFUS_STAT_ICONS.tackle },
                    { label: 'Fuite', val: computedStats.fuite, num: computedStats.fuite, max: 140, color: '#34d399', iconUrl: DOFUS_STAT_ICONS.escape },
                  ].map((row) => {
                    const ratio = Math.max(0, Math.min(100, Math.round((Math.max(0, row.num) / row.max) * 100)));
                    return (
                      <div
                        key={row.label}
                        className="dodex-surface-quiet work-stat-line"
                        style={{
                          position: 'relative',
                          overflow: 'hidden',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '6px 9px 7px',
                          borderRadius: 8,
                          fontSize: 11.5,
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--kg-text-muted)', fontWeight: 500 }}>
                          <img src={row.iconUrl} alt="" style={{ width: 14, height: 14, objectFit: 'contain' }} />
                          {row.label}
                        </span>
                        <strong className="tabular-nums" style={{ color: '#faf9fd', fontWeight: 700 }}>
                          {row.val}
                        </strong>
                        {/* Subtle proportional micro-gauge */}
                        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, background: 'rgba(255,255,255,0.03)' }}>
                          <div
                            style={{
                              height: '100%',
                              width: `${ratio}%`,
                              background: row.color,
                              opacity: 0.72,
                              transition: 'width 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* % Do Sort / % Do Dist / % Do Mêlée Strip */}
                {(computedStats.doSort !== 0 || computedStats.doDist !== 0 || computedStats.doMelee !== 0) && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5, marginTop: 7 }}>
                    {[
                      { label: '% Do Sorts', val: computedStats.doSort, color: '#c084fc' },
                      { label: '% Do Distance', val: computedStats.doDist, color: '#22d3ee' },
                      { label: '% Do Mêlée', val: computedStats.doMelee, color: '#fb923c' },
                    ].map((dm) => (
                      <div
                        key={dm.label}
                        style={{
                          padding: '4px 7px',
                          borderRadius: 7,
                          background: 'rgba(0,0,0,0.52)',
                          border: `1px solid ${dm.val > 0 ? `${dm.color}55` : 'rgba(255,255,255,0.05)'}`,
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: 10.5,
                        }}
                      >
                        <span style={{ color: 'var(--kg-text-muted)' }}>{dm.label}</span>
                        <strong className="tabular-nums" style={{ color: dm.val > 0 ? dm.color : 'var(--kg-text-dim)' }}>
                          {dm.val >= 0 ? `+${dm.val}%` : `${dm.val}%`}
                        </strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Active Set Bonuses */}
              {activeSetBonuses.length > 0 && (
                <div style={{ paddingTop: 7, borderTop: '1px solid rgba(255,255,255,0.07)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10.5, fontWeight: 700, color: 'var(--kg-accent)', marginBottom: 5 }}>
                    <Layers size={12} /> Panoplies Actives ({activeSetBonuses.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {activeSetBonuses.map((sb) => (
                      <div
                        key={sb.set.id}
                        style={{
                          padding: '5px 8px',
                          borderRadius: 7,
                          background: 'rgba(229,180,84,0.08)',
                          border: '1px solid rgba(229,180,84,0.24)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, color: '#fff' }}>
                          <span>{sb.set.name}</span>
                          <span className="dofus-badge dofus-badge-gold" style={{ fontSize: 9 }}>
                            {sb.count}/{sb.total}
                          </span>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 3 }}>
                          {sb.bonus.stats.map((st, idx) => (
                            <span key={idx} style={{ fontSize: 9.5, color: '#fde68a', background: 'rgba(0,0,0,0.4)', padding: '1px 5px', borderRadius: 4 }}>
                              {st}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 5-Element Resistances */}
              <div style={{ paddingTop: 7, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 5 }}>
                  {[
                    { name: 'Neutre', val: computedStats.resNeutre, c: '#94a3b8', iconUrl: DOFUS_STAT_ICONS.resNeutral },
                    { name: 'Terre', val: computedStats.resTerre, c: '#d97706', iconUrl: DOFUS_STAT_ICONS.resEarth },
                    { name: 'Feu', val: computedStats.resFeu, c: '#ef4444', iconUrl: DOFUS_STAT_ICONS.resFire },
                    { name: 'Eau', val: computedStats.resEau, c: '#38bdf8', iconUrl: DOFUS_STAT_ICONS.resWater },
                    { name: 'Air', val: computedStats.resAir, c: '#22c55e', iconUrl: DOFUS_STAT_ICONS.resAir },
                  ].map((r) => (
                    <div key={r.name} style={{ padding: '6px 4px', borderRadius: 8, background: 'rgba(0,0,0,0.56)', border: '1px solid rgba(255,255,255,0.055)', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                      <img src={r.iconUrl} alt={r.name} style={{ width: 15, height: 15, objectFit: 'contain' }} />
                      <div className="tabular-nums" style={{ fontSize: 12, fontWeight: 800, color: '#fff' }}>
                        {r.val}%
                      </div>
                      <div style={{ width: '100%', height: 3, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${(r.val / 50) * 100}%`, background: r.c }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* BOTTOM ROW: DOFUS 3 UNITY ITEM SHEET INSPECTOR + AIRY DOFUSDB ARMORY */}
          <div className="dofus-panel" style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 }}>
            {/* Left: Dofus 3 Unity Item Sheet + 1-Click Forgemagie / Exo Picker */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--kg-ambient-1)' }}>
                  Fiche {inspectedTarget.kind === 'equip' ? inspectedTarget.slot : `Dofus #${inspectedTarget.index + 1}`}
                </span>
                {inspectedDetail && (
                  <button
                    type="button"
                    className="dofus-btn"
                    style={{ padding: '4px 10px', fontSize: 10.5 }}
                    onClick={() =>
                      setCraftModal({
                        mode: 'single',
                        itemId: inspectedDetail.id,
                        itemName: inspectedDetail.name,
                      })
                    }
                  >
                    <Hammer size={11} style={{ color: 'var(--kg-accent)' }} /> Recette Craft
                  </button>
                )}
              </div>

              {inspectedDetail ? (
                <>
                  {/* Luminous Item Title Block */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      style={{
                        width: 56,
                        height: 56,
                        borderRadius: 13,
                        background: 'radial-gradient(circle at 32% 28%, color-mix(in srgb, var(--kg-ambient-1) 24%, transparent), rgba(6,6,10,0.92))',
                        border: '1px solid color-mix(in srgb, var(--kg-ambient-1) 42%, rgba(255,255,255,0.1))',
                        boxShadow: '0 8px 22px rgba(0,0,0,0.45)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <img
                        src={inspectedDetail.iconUrl}
                        alt={inspectedDetail.name}
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (img.dataset.fb !== '1') {
                            img.dataset.fb = '1';
                            img.src = DOFUS_UI_ICONS.equipmentShield;
                          }
                        }}
                        style={{ width: 44, height: 44, objectFit: 'contain' }}
                      />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <h4 className="font-dofus" style={{ fontSize: 16, fontWeight: 800, color: '#faf9fd', letterSpacing: '-0.02em' }}>
                        {inspectedDetail.name}
                      </h4>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 3, fontSize: 11, color: 'var(--kg-text-muted)' }}>
                        <span style={{ color: 'var(--kg-accent)', fontWeight: 700 }}>Niv. {inspectedDetail.level}</span>
                        {activeExoSpec && (
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 800,
                              padding: '1px 7px',
                              borderRadius: 999,
                              background: `${activeExoSpec.color}24`,
                              border: `1px solid ${activeExoSpec.color}66`,
                              color: activeExoSpec.color,
                            }}
                          >
                            {activeExoSpec.label}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Weapon Damage Lines */}
                  {inspectedDetail.weaponLines && inspectedDetail.weaponLines.length > 0 && (
                    <div className="dodex-surface-quiet" style={{ padding: '8px 11px', display: 'flex', flexDirection: 'column', gap: 6, borderColor: 'rgba(244,63,94,0.22)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                        <span style={{ fontSize: 10.5, fontWeight: 700, color: '#fda4af', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <Swords size={11} /> Dégâts Arme
                        </span>
                        <div style={{ display: 'flex', gap: 4 }}>
                          {inspectedDetail.apCost && <span className="dofus-badge">{inspectedDetail.apCost} PA</span>}
                          {inspectedDetail.range && <span className="dofus-badge">{inspectedDetail.range} PO</span>}
                          {inspectedDetail.critProb && <span className="dofus-badge dofus-badge-gold">Crit {inspectedDetail.critProb}%</span>}
                        </div>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                        {inspectedDetail.weaponLines.map((wl, i) => (
                          <span key={i} className="tabular-nums" style={{ fontSize: 10.5, fontWeight: 700, color: '#fde68a', padding: '2px 8px', borderRadius: 6, background: 'rgba(0,0,0,0.45)' }}>
                            {wl.min}–{wl.max} {wl.isSteal ? 'Vol' : 'Dom.'} {wl.element}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Clean 2-Column Dofus 3 Effects Sheet */}
                  <div className="dodex-surface-quiet" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px 12px', padding: '10px 12px' }}>
                    {inspectedDetail.stats.length > 0 ? (
                      inspectedDetail.stats.map((st, i) => (
                        <div
                          key={i}
                          style={{
                            fontSize: 11.5,
                            fontWeight: 500,
                            color: st.startsWith('-') ? '#fda4af' : '#86efac',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 5,
                          }}
                        >
                          <span style={{ width: 4, height: 4, borderRadius: 99, background: st.startsWith('-') ? '#f43f5e' : '#22c55e', flexShrink: 0 }} />
                          <span>{st}</span>
                        </div>
                      ))
                    ) : (
                      <div style={{ fontSize: 11.5, color: 'var(--kg-text-muted)', gridColumn: '1 / -1' }}>
                        Effet passif spécial — consulte le bonus en jeu.
                      </div>
                    )}
                  </div>

                  {/* Clean 1-Click Forgemagie / Exo Chips */}
                  {inspectedTarget.kind === 'equip' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--kg-text-dim)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                        Forgemagie / Exo
                      </span>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4.5 }}>
                        <button
                          type="button"
                          onClick={() => handleSetItemExo(inspectedTarget.slot, '')}
                          style={{
                            padding: '3.5px 8px',
                            borderRadius: 7,
                            fontSize: 10,
                            fontWeight: 700,
                            cursor: 'pointer',
                            border: !activeExoSpec ? '1px solid rgba(255,255,255,0.34)' : '1px solid rgba(255,255,255,0.06)',
                            background: !activeExoSpec ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.025)',
                            color: !activeExoSpec ? '#fff' : 'var(--kg-text-muted)',
                          }}
                        >
                          Aucun
                        </button>
                        {EXO_SPECS.map((ex) => {
                          const isOn = activeExoSpec?.key === ex.key;
                          return (
                            <button
                              key={ex.key}
                              type="button"
                              title={ex.label}
                              onClick={() => handleSetItemExo(inspectedTarget.slot, isOn ? '' : ex.key)}
                              style={{
                                padding: '3.5px 8px',
                                borderRadius: 7,
                                fontSize: 10,
                                fontWeight: 800,
                                cursor: 'pointer',
                                border: isOn ? `1px solid ${ex.color}` : '1px solid rgba(255,255,255,0.06)',
                                background: isOn ? ex.color : `${ex.color}1c`,
                                color: isOn ? ex.textColor : ex.color,
                                transition: 'all 0.14s ease',
                              }}
                            >
                              {ex.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="dodex-surface-quiet" style={{ padding: 16, borderStyle: 'dashed', fontSize: 11.5, color: 'var(--kg-text-muted)' }}>
                  Emplacement vide — clique sur n'importe quel objet dans l'Armurerie à droite pour l'équiper instantanément.
                </div>
              )}

              {/* Quiet Meta Synergy & Low-Cost Swap Bar */}
              {!isCreatorMode && (
                <div className="dodex-surface-quiet" style={{ padding: '10px 12px', fontSize: 11, display: 'flex', flexDirection: 'column', gap: 7 }}>
                  <p style={{ color: 'var(--kg-text-muted)', lineHeight: 1.45 }}>{activeMetaStuff.whyMeta}</p>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ color: '#e4e6ee', fontSize: 10.5 }}>
                      <strong style={{ color: '#6ee7b7' }}>Low-Cost :</strong> {activeMetaStuff.lowCostSwap}
                    </span>
                    <button
                      type="button"
                      className={`dofus-btn ${lowCostMode ? 'dofus-btn-primary' : 'dofus-btn-accent'}`}
                      style={{ padding: '3.5px 9px', fontSize: 10, flexShrink: 0 }}
                      onClick={() => {
                        setLowCostMode((v) => !v);
                        setMetaOverrides({});
                        setMetaDofusOverrides({});
                      }}
                    >
                      <Coins size={10} /> {lowCostMode ? 'Voir Opti' : 'Équiper Low-Cost'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Right: Airy Live DofusDB Armory */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, borderLeft: '1px solid rgba(255,255,255,0.055)', paddingLeft: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div>
                  <span style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--kg-text-dim)' }}>
                    Armurerie DofusDB · {allLevels ? 'tous niveaux' : `≤ Niv. ${activeLevel}`}
                  </span>
                  <div className="font-dofus" style={{ fontSize: 14.5, fontWeight: 800, color: '#faf9fd', marginTop: 1 }}>
                    {inspectedTarget.kind === 'equip' ? inspectedTarget.slot : 'Dofus & Trophées'}
                  </div>
                </div>
                {!isCreatorMode && (Object.keys(metaOverrides).length > 0 || Object.keys(metaDofusOverrides).length > 0) && (
                  <button
                    type="button"
                    className="dofus-btn"
                    style={{ padding: '4px 8px', fontSize: 10 }}
                    onClick={() => {
                      setMetaOverrides({});
                      setMetaDofusOverrides({});
                    }}
                  >
                    <RotateCcw size={10} /> Reset
                  </button>
                )}
              </div>

              <div style={{ position: 'relative' }}>
                <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--kg-text-muted)' }} />
                <input
                  type="text"
                  className="dofus-input"
                  style={{ paddingLeft: 30 }}
                  placeholder={`Filtrer par nom (${inspectedTarget.kind === 'equip' ? inspectedTarget.slot : 'Dofus / Trophée'})…`}
                  value={swapQuery}
                  onChange={(e) => setSwapQuery(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 11, color: 'var(--kg-text-muted)' }}>
                <span aria-live="polite">
                  {searchingSwap || swapPage.key !== armoryKey ? 'Recherche…' : `${swapResults.length} affiché(s) sur ${swapPage.total}`}
                </span>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                  <input type="checkbox" checked={allLevels} onChange={(e) => setAllLevels(e.target.checked)} />
                  Tous les niveaux
                </label>
              </div>

              <ChoicePanel label="Caractéristique" value={armoryStatId ?? 'all'} columns={3}
                options={ARMORY_STAT_FILTERS.map(sf => ({id:sf.id ?? 'all' as const,label:sf.label}))}
                onSelect={id => setArmoryStatId(id === 'all' ? null : id)}/>

              {searchingSwap ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
                  {Array.from({ length: 6 }, (_, idx) => (
                    <div key={idx} className="dodex-surface-quiet" style={{ padding: '8px 9px', display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div className="dodex-skeleton" style={{ width: 30, height: 30, borderRadius: 7, flexShrink: 0 }} />
                      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 5 }}>
                        <div className="dodex-skeleton" style={{ height: 10, width: '75%' }} />
                        <div className="dodex-skeleton" style={{ height: 8, width: '50%' }} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 7, maxHeight: 270, overflowY: 'auto', paddingRight: 2 }}>
                  {swapResults.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => handleEquipSwap(res)}
                      className="dodex-surface-quiet armory-result"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '7px 9px',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <img
                        src={res.iconUrl}
                        alt=""
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (img.dataset.fb !== '1') {
                            img.dataset.fb = '1';
                            img.src = DOFUS_UI_ICONS.equipmentShield;
                          }
                        }}
                        style={{ width: 30, height: 30, objectFit: 'contain', flexShrink: 0 }}
                      />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 11.5, fontWeight: 700, color: '#faf9fd', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {res.name}
                        </div>
                        <div style={{ fontSize: 9.5, color: 'var(--kg-text-muted)', marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          <span style={{ color: 'var(--kg-accent)', fontWeight: 700 }}>Niv. {res.level}</span> · {res.stats[0] || 'Équiper'}
                        </div>
                      </div>
                    </button>
                  ))}
                  {swapResults.length === 0 && (
                    <div style={{ gridColumn: '1 / -1', fontSize: 11.5, color: 'var(--kg-text-dim)', padding: 12 }}>
                      {swapError
                        ? 'DofusDB ne répond pas. Vérifie ta connexion puis réessaie.'
                        : 'Aucun objet trouvé pour ce filtre. Essaie un autre mot-clé, retire le filtre stat ou coche « Tous les niveaux ».'}
                    </div>
                  )}
                  {swapPage.key === armoryKey && swapPage.nextSkip < swapPage.total && (
                    <button type="button" className="dofus-btn" style={{ gridColumn: '1 / -1', justifyContent: 'center' }}
                      disabled={loadingMore} onClick={loadMoreItems}>
                      {loadingMore ? 'Chargement…' : swapError ? 'Échec, réessayer' : 'Voir plus d’objets'}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* IN-APP CRAFT & HDV SHOPPING LIST OVERLAY MODAL */}
      {craftModal && (
        <CraftOverlayModal
          mode={craftModal.mode}
          itemId={craftModal.mode === 'single' ? craftModal.itemId : undefined}
          itemName={craftModal.mode === 'single' ? craftModal.itemName : undefined}
          buildName={craftModal.mode === 'full-build' ? craftModal.buildName : undefined}
          buildItemIds={craftModal.mode === 'full-build' ? craftModal.buildItemIds : undefined}
          onClose={() => setCraftModal(null)}
        />
      )}
    </div>
  );
};
