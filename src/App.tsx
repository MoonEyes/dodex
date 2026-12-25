import { NavRailCrest } from './components/NavRailCrest';
import {progress} from './components/progress';
import { initialPage, useDesk, Strip, Frame, Details, pages } from './components/Desk';
import './EclipsePolish.css';
import { FilterGroup, ChoicePanel } from './components/EclipseNav';
import { guides, workshop } from './components/NavigationItems';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Columns2,
  Compass,
  Copy,
  Download,
  Expand,
  Lock,
  Minus,
  Monitor,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRight,
  Pin,
  PinOff,
  Search,
  Settings,
  ShoppingBag,
  Square,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { ActiveGuideFocus, DofusWindowInfo, LiveQuestDetail, OverlayMode, UpdateInfo, UpdateProgress } from './types/dofus';
import { useAppState } from './hooks/useAppState';
import { getClassById } from './data/classes';
import { DOFUS_ROADMAPS } from './data/roadmaps';
import { PROGRESSION_GUIDES } from './data/progressionGuides';
import { DOFUS_UI_ICONS, getOfficialQuestCategoryIcon } from './data/uiIcons';
import { HubView } from './components/HubView';
import { GuidesHubView, GuidesSubSection } from './components/GuidesHubView';
import { DungeonsView } from './components/DungeonsView';
import { StuffsView, type StudioTab } from './components/StuffsView';
import { TreasureHuntView } from './components/TreasureHuntView';
import { OcreTrackerView } from './components/OcreTrackerView';
import { AiAssistantView } from './components/AiAssistantView';
import { ProfilesView } from './components/ProfilesView';
import { SettingsView } from './components/SettingsView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { restoreBackup } from './services/backup';
import { notifyShoppingListChanged } from './services/shoppingList';
import { QuestLiveDrawer } from './components/QuestLiveDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CompactHudView } from './components/CompactHudView';
import { DofusPicker } from './components/DofusPicker';
import { DofusTooltip } from './components/DofusTooltip';
import { CommandPalette } from './components/CommandPalette';
import { DodexEggLogo } from './components/DodexEggLogo';
import { SplitSideDrawer, SplitToolTab } from './components/SplitSideDrawer';
import { QuestsBeforePrompt } from './components/QuestsBeforePrompt';
import { type CaptureCatalog, questsBefore } from './services/captureImport';
import { OnboardingResult, OnboardingWizard, suggestRoadmapForLevel } from './components/OnboardingWizard';
import { UpdateModal } from './components/UpdateModal';
import { WantedJobsView } from './components/WantedJobsView';
import { DreamsView } from './components/DreamsView';
import { THEME_PRESETS } from './data/themes';
import { useShoppingList } from './services/shoppingList';

const WorldAtlas=React.lazy(()=>import('./components/WorldAtlas'));
const CaptureImport=React.lazy(()=>import('./components/CaptureImport'));
const ProgressView=React.lazy(()=>import('./components/ProgressView'));
type TabId = 'progress' | 'atlas' | 'hub' | 'dofus' | 'dungeons' | 'stuffs' | 'hunt' | 'ocre' | 'wanted' | 'dreams' | 'ai' | 'profiles' | 'settings';
type AnyNavTarget = TabId | 'beginner' | 'quests';

const ALL_GUIDES = [...DOFUS_ROADMAPS, ...PROGRESSION_GUIDES];

interface ToastState {
  id: number;
  title: string;
  subtitle?: string;
  tone: 'success' | 'warn' | 'info';
}

export function App() {
  const {
    profiles,
    activeProfile,
    needsOnboarding,
    completeOnboarding,
    setActiveProfileId,
    updateProfile,
    createProfile,
    deleteProfile,
    toggleQuestCompleted,
    setQuestsCompleted,
    toggleStepCompleted,
    setStepsCompleted,
    togglePinnedQuest,
    toggleAchievement,
    settings,
    updateSettings,
    customGuides,
    addCustomGuide,
    deleteCustomGuide,
    setCustomGuides,
    setProfiles,
  } = useAppState();

  const [creatorWizardOpen, setCreatorWizardOpen] = useState(false);
  const [captureImport, setCaptureImport] = useState<{ chooseObjective: boolean } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ kind: 'profile' | 'guide'; id: string } | null>(null);
  const profileToDelete = pendingDelete?.kind === 'profile' && profiles.find((p) => p.id === pendingDelete.id);
  const guideToDelete = pendingDelete?.kind === 'guide' && customGuides.find((g) => g.id === pendingDelete.id);
  // Change après une restauration : les pages ouvertes relisent le stockage au lieu de l'écraser.
  const [restoreCount, setRestoreCount] = useState(0);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateModalVisible, setUpdateModalVisible] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateCheckMsg, setUpdateCheckMsg] = useState<string | null>(null);
  const [updateProgress, setUpdateProgress] = useState<UpdateProgress>({
    status: 'idle',
    percent: 0,
    transferredBytes: 0,
    totalBytes: 0,
    speedBps: 0,
  });

  const [mapTarget,setMapTarget]=useState<import('./components/atlasTerrain').Spot>();
  const [activeTab, setActiveTab] = useState<TabId>(()=>initialPage(activeProfile.id));
  const [lite, setLite] = useState(() => localStorage.getItem('dodex-lite') === '1');
  useEffect(() => {
    document.documentElement.classList.toggle('ec-lite', lite);
    localStorage.setItem('dodex-lite', lite ? '1' : '0');
  }, [lite]);
  const [studioTab, setStudioTab] = useState<StudioTab>('browse');
  const navRef = useRef<HTMLElement>(null);
  const lastRailY = useRef<number>();
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width:860px)').matches);
  useEffect(() => {
    const media = matchMedia('(max-width:860px)');
    const sync = () => setNarrow(media.matches);
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  React.useLayoutEffect(() => {
    const nav = navRef.current;
    const crest = nav?.querySelector<SVGElement>('.nav-rail-crest');
    if (!nav || !crest) return;
    const y = crest.getBoundingClientRect().top - nav.getBoundingClientRect().top;
    if (lastRailY.current !== undefined && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      crest.animate([{ translate: '0 ' + (lastRailY.current - y) + 'px' }, { translate: '0 0' }],
        {duration:350, easing:'cubic-bezier(.2,.8,.2,1)'});
    }
    lastRailY.current = y;
  }, [activeTab]);
  const [guidesSection, setGuidesSection] = useState<GuidesSubSection>('active');
  const [selectedRoadmapId, setSelectedRoadmapId] = useState<string | null>(
    activeProfile.activeRoadmapId || 'dofus-vulbis'
  );
  const [activeCategorySeries, setActiveCategorySeries] = useState<{ id: number; name: string } | null>(null);
  const [guideFocus, setGuideFocus] = useState<ActiveGuideFocus>({
    kind: 'roadmap',
    roadmapId: activeProfile.activeRoadmapId || 'dofus-vulbis',
  });

  const navigateTo = useCallback((target: AnyNavTarget) => {
    if (target === 'quests') {
      setGuidesSection('all-quests');
      setActiveTab('dofus');
      return;
    }
    if (target === 'beginner') {
      setGuidesSection('beginner');
      setActiveTab('dofus');
      return;
    }
    setActiveTab(target);
  }, []);
  const [selectedBossId, setSelectedBossId] = useState<string | null>(null);
  const [selectedStuffId, setSelectedStuffId] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [showWindowsMenu, setShowWindowsMenu] = useState(false);
  const [liveQuestModal, setLiveQuestModal] = useState<{ id: number; dplnSlug?: string } | null>(null);
  const [lastLoadedQuest, setLastLoadedQuest] = useState<LiveQuestDetail | null>(null);
  const [pendingAiPrompt, setPendingAiPrompt] = useState<string | null>(null);
  const [overlayMode, setOverlayMode] = useState<OverlayMode>('expanded');
  const [isMaximized, setIsMaximized] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [dofusWindows, setDofusWindows] = useState<DofusWindowInfo[]>([]);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(
    () => localStorage.getItem('dodex_sidebar_collapsed') === '1'
  );
  const [uiDensity, setUiDensity] = useState<'comfort' | 'compact'>(() =>
    localStorage.getItem('dodex_ui_density') === 'compact' ? 'compact' : 'comfort'
  );
  const [adaptiveAmbiance, setAdaptiveAmbiance] = useState<boolean>(
    () => localStorage.getItem('dodex_adaptive_ambiance') !== '0'
  );
  const [splitOpen, setSplitOpen] = useState(false);
  const [splitTool, setSplitTool] = useState<SplitToolTab>('hunt');
  // Petite fenêtre : en arrivant sur les guides ou les équipements, on rend la place au contenu.
  // Le panneau se rouvre à la demande (Alt+S) et reste alors ouvert.
  useEffect(() => {
    if (window.innerWidth < 1400 && (activeTab === 'dofus' || activeTab === 'stuffs')) setSplitOpen(false);
  }, [activeTab]);
  const { pendingCount: cartPendingCount } = useShoppingList(activeProfile.id);
  const [focusMode, setFocusMode] = useState(false);
  const [showAppearanceMenu, setShowAppearanceMenu] = useState(false);
  const [hoveredThemeName, setHoveredThemeName] = useState<string | null>(null);
  const mainScrollRef = useRef<HTMLElement>(null);

  // 60fps Zero-Rerender Cursor Spotlight FX Tracker (delegated via rAF)
  useEffect(() => {
    let rafId = 0;
    let lastX = 0;
    let lastY = 0;
    let lastTarget: HTMLElement | null = null;

    const onPointerMove = (e: PointerEvent) => {
      lastX = e.clientX;
      lastY = e.clientY;
      const el = (e.target as HTMLElement | null)?.closest?.(
        '.card-lift, .dofus-btn, .dodex-surface-quiet, .theme-pill-card'
      ) as HTMLElement | null;
      lastTarget = el;
      if (!el || rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        if (!lastTarget) return;
        const rect = lastTarget.getBoundingClientRect();
        lastTarget.style.setProperty('--mx', `${Math.round(lastX - rect.left)}px`);
        lastTarget.style.setProperty('--my', `${Math.round(lastY - rect.top)}px`);
      });
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('dodex_sidebar_collapsed', sidebarCollapsed ? '1' : '0');
  }, [sidebarCollapsed]);

  useEffect(() => {
    localStorage.setItem('dodex_ui_density', uiDensity);
  }, [uiDensity]);

  useEffect(() => {
    localStorage.setItem('dodex_adaptive_ambiance', adaptiveAmbiance ? '1' : '0');
  }, [adaptiveAmbiance]);

  const desk=useDesk(activeProfile.id,activeTab,setActiveTab,activeTab==='stuffs'?studioTab:activeTab==='dofus'?guidesSection:'');
  const pageLink=(id:TabId)=>({
    onClick:()=>setActiveTab(id),
    onMouseDown:(e:React.MouseEvent)=>{if(e.button===1)e.preventDefault()},
    onAuxClick:(e:React.MouseEvent)=>{
      if(e.button===1){e.preventDefault();desk.openTab(id,true)}
    }
  });

  useEffect(()=>{
    function cycle(e:KeyboardEvent){
      if(!e.ctrlKey || e.key!=='Tab' || paletteOpen || document.querySelector('dialog[open]'))return;
      e.preventDefault();
      const docked=desk.tabs.filter(t=>!desk.panes.some(w=>w.entry.id==='page-'+t));
      const n=docked.length;
      if(n)setActiveTab(docked[(docked.indexOf(activeTab)+(e.shiftKey?-1:1)+n)%n]);
    }
    window.addEventListener('keydown',cycle);
    return ()=>window.removeEventListener('keydown',cycle);
  },[desk.tabs,desk.panes,activeTab,paletteOpen]);

  // Global keyboard shortcuts: Ctrl+K Command Palette, Alt+1..8 Tabs, Alt+B Sidebar, Alt+S Split-View
  useEffect(() => {
    const tabByKey: Record<string, AnyNavTarget> = {
      '0': 'progress',
      '9': 'atlas',
      '1': 'hub',
      '2': 'dofus',
      '3': 'dungeons',
      '4': 'stuffs',
      '5': 'quests',
      '6': 'hunt',
      '7': 'ocre',
      '8': 'ai',
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        desk.show('Recherche'); setPaletteOpen((v) => !v);
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const lower = e.key.toLowerCase();
        if (tabByKey[e.key]) {
          e.preventDefault();
          navigateTo(tabByKey[e.key]);
        } else if (lower === 'b') {
          e.preventDefault();
          setSidebarCollapsed((v) => !v);
        } else if (lower === 's') {
          e.preventDefault();
          setSplitOpen((v) => !v);
        } else if (lower === 'f') {
          e.preventDefault();
          setFocusMode((v) => !v);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigateTo]);

  const activeClass = getClassById(activeProfile.classId);

  const showToast = useCallback((title: string, subtitle?: string, tone: ToastState['tone'] = 'info') => {
    const id = Date.now();
    setToast({ id, title, subtitle, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3000);
  }, []);

  const [questsBeforePrompt, setQuestsBeforePrompt] = useState<{ profileId: string; questId: number; questName: string; missing: { id: number; name: string }[] } | null>(null);
  const toggleQuest = (questId: number) => {
    const completing = !activeProfile.completedQuestIds.includes(questId);
    toggleQuestCompleted(questId);
    setQuestsBeforePrompt(null);
    if (!completing) return;
    const { id: profileId, completedQuestIds } = activeProfile;
    import('./data/captureCatalog.json')
      .then((m) => {
        const catalog = m.default as unknown as CaptureCatalog;
        const names = new Map(catalog.quests.map(([id, name]) => [id, name]));
        const done = new Set(completedQuestIds);
        const missing = questsBefore([questId], catalog)
          .filter((id) => id !== questId && !done.has(id))
          .map((id) => ({ id, name: names.get(id) ?? `Quête ${id}` }));
        if (missing.length) setQuestsBeforePrompt({ profileId, questId, questName: names.get(questId) ?? 'cette quête', missing });
      })
      .catch(() => {});
  };
  // La question disparaît si le personnage change ou si la quête est décochée entre-temps
  const questsBeforeNode = questsBeforePrompt && questsBeforePrompt.profileId === activeProfile.id
    && activeProfile.completedQuestIds.includes(questsBeforePrompt.questId) && (
    <QuestsBeforePrompt
      questName={questsBeforePrompt.questName}
      missing={questsBeforePrompt.missing}
      onAccept={() => {
        setQuestsCompleted(questsBeforePrompt.missing.map((q) => q.id), true);
        setQuestsBeforePrompt(null);
      }}
      onDismiss={() => setQuestsBeforePrompt(null)}
    />
  );

  const previousProgress=useRef<{id:string;data:ReturnType<typeof progress>}>();
  useEffect(()=>{
    const before=previousProgress.current;
    const data=progress(activeProfile);
    previousProgress.current={id:activeProfile.id,data};
    if(before?.id!==activeProfile.id)return;
    const fresh=data.earned.filter(b=>!before.data.earned.some(x=>x.id===b.id));
    const eggs=data.eggs.filter(r=>r.owned&&!before.data.eggs.find(x=>x.id===r.id)?.owned);
    const rewards=[...eggs.map(e=>e.name),...fresh.map(b=>b.title)];
    if(data.rank>before.data.rank)rewards.push('Rang '+data.rank);
    if(rewards.length)showToast(eggs.length?'Collection enrichie':fresh.length?'Badge débloqué':'Nouveau rang',rewards.join(' · '),'success');
  },[activeProfile,showToast]);

  const handleCheckUpdates = useCallback(
    async (silent = false) => {
      if (!window.krosmoAPI?.checkForUpdates) {
        if (!silent) setUpdateCheckMsg('Disponible dans la version desktop Windows.');
        return;
      }
      setCheckingUpdate(true);
      if (!silent) setUpdateCheckMsg(null);
      try {
        const res = await window.krosmoAPI.checkForUpdates();
        if (res.ok && res.info) {
          setUpdateInfo(res.info);
          if (res.info.hasUpdate) {
            setUpdateModalVisible(true);
            setUpdateCheckMsg(null);
          } else if (!silent) {
            setUpdateCheckMsg(`DODEX v${res.info.currentVersion} est à jour.`);
          }
        } else if (!silent) {
          setUpdateCheckMsg(res.error || 'Vérification impossible.');
        }
      } finally {
        setCheckingUpdate(false);
      }
    },
    []
  );

  const handleStartUpdateDownload = useCallback(async () => {
    if (!updateInfo?.downloadUrl || !window.krosmoAPI?.downloadUpdate) return;
    setUpdateModalVisible(true);
    await window.krosmoAPI.downloadUpdate({
      downloadUrl: updateInfo.downloadUrl,
      assetName: updateInfo.assetName,
    });
  }, [updateInfo]);

  const handleCancelUpdateDownload = useCallback(async () => {
    await window.krosmoAPI?.cancelUpdateDownload?.();
  }, []);

  const installingRef = useRef(false);
  const handleInstallUpdate = useCallback(async () => {
    if (!updateProgress.filePath || !window.krosmoAPI?.installUpdate) return;
    if (installingRef.current) return;
    installingRef.current = true;
    // La décompression prend jusqu'à une minute : on l'affiche et on bloque un second clic.
    setUpdateProgress((p) => ({ ...p, status: 'installing' }));
    const res = await window.krosmoAPI.installUpdate(updateProgress.filePath);
    if (!res.ok) {
      installingRef.current = false;
      setUpdateProgress((p) => ({ ...p, status: 'ready' }));
      showToast('Erreur installation', res.error || "Impossible de lancer l'installeur", 'warn');
    }
  }, [updateProgress.filePath, showToast]);

  // Subscribe to native download progress & silently check GitHub Releases 3.5s after startup
  useEffect(() => {
    const offProgress = window.krosmoAPI?.onUpdateProgress?.((prog) => {
      setUpdateProgress(prog);
      if (prog.status === 'ready') {
        setUpdateModalVisible(true);
      }
    });
    const startupTimer = setTimeout(() => {
      handleCheckUpdates(true);
    }, 3500);
    return () => {
      clearTimeout(startupTimer);
      offProgress?.();
    };
  }, [handleCheckUpdates]);

  const refreshDofusWindows = useCallback(async () => {
    if (!window.krosmoAPI) return;
    const list = await window.krosmoAPI.listDofusWindows();
    setDofusWindows(list || []);
  }, []);

  useEffect(() => {
    refreshDofusWindows();
    const timer = setInterval(refreshDofusWindows, 12000);
    const offMode = window.krosmoAPI?.onModeChanged((m) => setOverlayMode(m));
    const offLock = window.krosmoAPI?.onLockChanged((locked) => {
      setIsLocked(locked);
      showToast(
        locked ? 'Overlay verrouillé (clic traversant)' : 'Overlay déverrouillé',
        locked ? 'Appuie sur Alt+L pour reprendre le contrôle' : undefined,
        'info'
      );
    });
    return () => {
      clearInterval(timer);
      offMode?.();
      offLock?.();
    };
  }, [refreshDofusWindows, showToast]);

  const handleModeChange = async (mode: OverlayMode) => {
    setOverlayMode(mode);
    await window.krosmoAPI?.setMode(mode);
  };

  const handleFollowInHud = useCallback(
    async (focus: ActiveGuideFocus) => {
      setGuideFocus(focus);
      if (focus.kind === 'roadmap') {
        setSelectedRoadmapId(focus.roadmapId);
        setActiveCategorySeries(null);
        updateProfile(activeProfile.id, { activeRoadmapId: focus.roadmapId });
      } else if (focus.kind === 'category') {
        setActiveCategorySeries({ id: focus.categoryId, name: focus.categoryName });
      }
      setOverlayMode('hud');
      await window.krosmoAPI?.setMode('hud');
    },
    [activeProfile.id, updateProfile]
  );

  const handleOpenInGuidesFromHud = useCallback(
    async (focus: ActiveGuideFocus) => {
      setGuideFocus(focus);
      if (focus.kind === 'roadmap') {
        setActiveCategorySeries(null);
        setSelectedRoadmapId(focus.roadmapId);
        updateProfile(activeProfile.id, { activeRoadmapId: focus.roadmapId });
      } else if (focus.kind === 'category') {
        setSelectedRoadmapId(null);
        setActiveCategorySeries({ id: focus.categoryId, name: focus.categoryName });
      } else {
        setSelectedRoadmapId(null);
        setActiveCategorySeries(null);
      }
      setGuidesSection('active');
      setActiveTab('dofus');
      setOverlayMode('expanded');
      await window.krosmoAPI?.setMode('expanded');
    },
    [activeProfile.id, updateProfile]
  );

  useEffect(()=>{
    const showMap=(event:Event)=>{
      const {x,y,label}=(event as CustomEvent).detail;
      setMapTarget({x,y,name:label || 'Destination',type:'Lieu'});
      setLiveQuestModal(null);
      setPaletteOpen(false);
      if(overlayMode!=='expanded')void handleModeChange('expanded');
      setActiveTab('atlas');
    };
    window.addEventListener('dodex-atlas',showMap);
    return ()=>window.removeEventListener('dodex-atlas',showMap);
  },[overlayMode]);
  const handleTravel = useCallback(
    async (x: number, y: number, label?: string) => {
      const cmd = `/travel ${x} ${y}`;
      if (window.krosmoAPI) {
        const preferredTitle = activeProfile.dofusWindowTitle || activeProfile.name;
        const res = await window.krosmoAPI.travel({
          x,
          y,
          autoSend: settings.autoTravelSend,
          preferredTitle,
          autoConfirm: settings.autoTravelConfirm,
          chatKey: settings.chatOpenKey,
        });

        if (res.status === 'sent') {
          showToast(
            `Auto-Travel : ${cmd}`,
            `${res.targetWindow?.split(' - ')[0] || 'Dofus'}${label ? ` • ${label}` : ''}`,
            'success'
          );
        } else if (res.status === 'dofus_not_found') {
          showToast(`${cmd} copié`, `Client Dofus non détecté.`, 'warn');
        } else if (res.error) {
          showToast(`${cmd} copié`, res.error, 'warn');
        } else {
          showToast(`${cmd} copié`, label, 'info');
        }
      } else {
        navigator.clipboard?.writeText(cmd);
        showToast(`${cmd} copié`, label, 'info');
      }
    },
    [activeProfile, settings, showToast]
  );

  const handleOpenExternal = (url: string) => {
    if (window.krosmoAPI) {
      window.krosmoAPI.openExternal(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleAskAi = (prompt: string) => {
    setPendingAiPrompt(prompt);
    setActiveTab('ai');
    if (overlayMode !== 'expanded') {
      handleModeChange('expanded');
    }
  };

  const activeRoadmap = useMemo(
    () => ALL_GUIDES.find((r) => r.id === selectedRoadmapId) || DOFUS_ROADMAPS[0],
    [selectedRoadmapId]
  );

  useEffect(() => {
    window.krosmoAPI?.isMaximized?.().then((m) => setIsMaximized(Boolean(m))).catch(() => {});
    const unsubMax = window.krosmoAPI?.onMaximizeChanged?.((m) => setIsMaximized(Boolean(m)));
    return () => {
      unsubMax?.();
    };
  }, []);

  const handleToggleMaximize = async () => {
    if (window.krosmoAPI?.toggleMaximize) {
      const next = await window.krosmoAPI.toggleMaximize();
      setIsMaximized(Boolean(next));
    }
  };

  const hudInitialSubTab = useMemo(() => {
    if (activeTab === 'hunt') return 'hunt' as const;
    if (activeTab === 'dungeons') return 'boss' as const;
    if (activeTab === 'stuffs') return 'stuff' as const;
    if (activeTab === 'dofus' && guidesSection === 'all-quests') return 'search' as const;
    return 'guide' as const;
  }, [activeTab, guidesSection]);

  const currentNavBreadcrumb = useMemo(() => {
    const guidesSubLabels: Record<GuidesSubSection, string> = {
      active: 'Suivi Actif',
      dofus: 'Dofus & Parcours',
      series: 'Séries par Zone',
      'all-quests': 'Base 1 998 Quêtes',
      beginner: 'Débutant 1→200',
      custom: 'Mes Guides',
    };
    const map: Record<TabId, { group: string; label: string }> = {
      progress: { group: 'Essentiel',label:'Progression' },
      atlas: { group: 'Essentiel', label:'Monde des Douze' },
      hub: { group: 'Essentiel', label: 'Accueil' },
      dofus: { group: 'Essentiel', label: `Guides & Quêtes › ${guidesSubLabels[guidesSection]}` },
      dungeons: { group: 'Combat & PvM', label: 'Donjons & Boss' },
      stuffs: { group: 'Combat & PvM', label: 'Équipements' },
      dreams: { group: 'Combat & PvM', label: 'Songes 200' },
      hunt: { group: 'Farm & Activités', label: 'Chasse au Trésor' },
      ocre: { group: 'Farm & Activités', label: 'Dofus Ocre' },
      wanted: { group: 'Farm & Activités', label: 'Avis & Brisage' },
      ai: { group: 'Assistant & Compte', label: 'Oracle IA' },
      profiles: { group: 'Assistant & Compte', label: 'Personnages' },
      settings: { group: 'Assistant & Compte', label: 'Paramètres' },
    };
    return map[activeTab];
  }, [activeTab, guidesSection]);

  const activeMissionBanner = useMemo(() => {
    if (guideFocus.kind === 'category') {
      return {
        label: guideFocus.categoryName,
        icon: getOfficialQuestCategoryIcon(guideFocus.categoryName),
      };
    }
    if (guideFocus.kind === 'custom') {
      const cg = customGuides.find((g) => g.id === guideFocus.customGuideId);
      return {
        label: cg?.name || 'Guide perso',
        icon: DOFUS_UI_ICONS.questsScroll,
      };
    }
    return {
      label: activeRoadmap.name,
      icon: activeRoadmap.iconUrl,
    };
  }, [guideFocus, activeRoadmap, customGuides]);

  // Adaptive Ambient Lighting Mood (smoothly shifts by Class, active Dofus, or Screen!)
  const ambientMood = useMemo(() => {
    if (!adaptiveAmbiance) {
      return {
        primary: settings.accentColor,
        secondary: settings.secondaryColor,
        label: 'Thème fixe',
      };
    }
    if (activeTab === 'dofus') {
      return {
        primary: activeRoadmap.bannerAccent || settings.accentColor,
        secondary: settings.secondaryColor,
        label: activeRoadmap.name,
      };
    }
    if (activeTab === 'ocre') {
      return {
        primary: '#F59E0B',
        secondary: '#EA580C',
        label: 'Dofus Ocre',
      };
    }
    if (activeTab === 'hunt') {
      return {
        primary: '#D97706',
        secondary: settings.accentColor,
        label: 'Chasse',
      };
    }
    if (activeTab === 'dungeons') {
      return {
        primary: '#E11D48',
        secondary: settings.accentColor,
        label: 'Donjons',
      };
    }
    if (activeTab === 'wanted') {
      return {
        primary: '#F59E0B',
        secondary: '#10B981',
        label: 'Avis & Brisage',
      };
    }
    if (activeTab === 'dreams') {
      return {
        primary: '#C026D3',
        secondary: '#A855F7',
        label: 'Songes Infinis',
      };
    }
    if (activeTab === 'hub' || activeTab === 'stuffs' || activeTab === 'profiles') {
      return {
        primary: activeClass.color,
        secondary: settings.accentColor,
        label: activeClass.name,
      };
    }
    return {
      primary: settings.accentColor,
      secondary: settings.secondaryColor,
      label: 'Nébuleuse',
    };
  }, [adaptiveAmbiance, activeTab, activeRoadmap, activeClass, settings.accentColor, settings.secondaryColor]);

  // NATIVE DOFUS 3 UNITY COMPACT HUD OVERLAY MODE
  if (overlayMode === 'hud') {
    return (
      <>
        <ErrorBoundary fullScreen onLeave={() => handleModeChange('expanded')} leaveLabel="Quitter le HUD">
        <CompactHudView
          profile={activeProfile}
          profiles={profiles}
          customGuides={customGuides}
          guideFocus={guideFocus}
          initialSubTab={hudInitialSubTab}
          dofusWindows={dofusWindows}
          isLocked={isLocked}
          windowOpacity={settings.windowOpacity}
          onChangeOpacity={(val) => updateSettings({ windowOpacity: val })}
          onSelectProfile={(id) => {
            setActiveProfileId(id);
            const next = profiles.find((p) => p.id === id);
            if (next?.activeRoadmapId) {
              setSelectedRoadmapId(next.activeRoadmapId);
              setGuideFocus({ kind: 'roadmap', roadmapId: next.activeRoadmapId });
            }
          }}
          onChangeGuideFocus={(nextFocus) => {
            setGuideFocus(nextFocus);
            if (nextFocus.kind === 'roadmap') {
              setSelectedRoadmapId(nextFocus.roadmapId);
              updateProfile(activeProfile.id, { activeRoadmapId: nextFocus.roadmapId });
            }
          }}
          onToggleQuest={toggleQuest}
          onToggleStep={toggleStepCompleted}
          onSetStepsCompleted={setStepsCompleted}
          onToggleAchievement={toggleAchievement}
          onTravel={handleTravel}
          onOpenInGuides={handleOpenInGuidesFromHud}
          onOpenExternal={handleOpenExternal}
          onAskAi={(prompt) => handleAskAi(prompt)}
          onExpand={(tool,boss) => {
            if(tool==='cart'){setSplitTool('cart');setSplitOpen(true)}
            if(tool==='hunt')setActiveTab('hunt');
            if(tool==='boss'){if(boss)setSelectedBossId(boss);setActiveTab('dungeons')}
            if(tool==='stuff'){setStudioTab('meta');setActiveTab('stuffs')}
            if(tool==='zaaps')setActiveTab('atlas');
            if(tool==='ocre')setActiveTab('ocre');
            if(tool==='search'){setGuidesSection('all-quests');setActiveTab('dofus')}
            handleModeChange('expanded');
          }}
          onToggleLock={() => window.krosmoAPI?.setClickThrough(!isLocked)}
          onClose={() => window.krosmoAPI?.close()}
        />
        </ErrorBoundary>

        {questsBeforeNode}
        {toast && (
          <div
            className="dofus-toast"
            style={{
              position: 'fixed',
              bottom: 38,
              left: 10,
              right: 10,
              zIndex: 90,
              padding: '6px 10px',
              borderColor:
                toast.tone === 'success' ? 'var(--kg-secondary)' : toast.tone === 'warn' ? '#f59e0b' : 'var(--kg-accent)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: '#fff' }}>
              <Compass size={12} style={{ color: 'var(--kg-accent)', flexShrink: 0 }} />
              <span>{toast.title}</span>
              {toast.subtitle && <span style={{ color: 'var(--kg-text-muted)', fontWeight: 500 }}>— {toast.subtitle}</span>}
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div
      className={`dofus-shell ${focusMode ? 'focus-mode' : ''}`}
      data-density={uiDensity}
      style={{
        ...(isMaximized ? { borderRadius: 0 } : {}),
        ['--kg-ambient-1' as string]: ambientMood.primary,
        ['--kg-ambient-2' as string]: ambientMood.secondary,
      }}
    >
      {/* Living Pitch-Black OLED Atmosphere Layer + Drifting Krosmoz Dust Motes */}
      <div className="dodex-ambient-stage" aria-hidden="true">
        <div
          className="dodex-ambient-orb-primary"
          style={{
            background: `radial-gradient(ellipse at center, ${ambientMood.primary} 0%, transparent 72%)`,
          }}
        />
        <div
          className="dodex-ambient-orb-secondary"
          style={{
            background: `radial-gradient(ellipse at center, ${ambientMood.secondary} 0%, transparent 72%)`,
          }}
        />
        {[
          { left: '9%', top: '78%', size: 2.5, dur: '13s', delay: '0s', blur: 0, tone: 'var(--kg-accent)' },
          { left: '21%', top: '86%', size: 4.5, dur: '19s', delay: '-5s', blur: 1.5, tone: 'var(--kg-secondary)' },
          { left: '34%', top: '74%', size: 2, dur: '15s', delay: '-3s', blur: 0, tone: 'var(--kg-highlight, #fff)' },
          { left: '47%', top: '88%', size: 3, dur: '17s', delay: '-8s', blur: 0.5, tone: 'var(--kg-accent)' },
          { left: '58%', top: '72%', size: 2, dur: '14s', delay: '-7s', blur: 0, tone: 'var(--kg-secondary)' },
          { left: '69%', top: '85%', size: 5, dur: '22s', delay: '-11s', blur: 1.8, tone: 'var(--kg-accent)' },
          { left: '79%', top: '76%', size: 2.5, dur: '15s', delay: '-2s', blur: 0, tone: 'var(--kg-highlight, #fff)' },
          { left: '90%', top: '69%', size: 3, dur: '18s', delay: '-9s', blur: 0.5, tone: 'var(--kg-secondary)' },
          { left: '28%', top: '52%', size: 2, dur: '16s', delay: '-12s', blur: 0, tone: 'var(--kg-accent)' },
          { left: '84%', top: '46%', size: 4, dur: '21s', delay: '-6s', blur: 1.4, tone: 'var(--kg-highlight, #fff)' },
        ].map((p, idx) => (
          <span
            key={idx}
            className="dodex-fx-dust"
            style={{
              left: p.left,
              top: p.top,
              width: p.size,
              height: p.size,
              background: p.tone,
              boxShadow: `0 0 ${p.size * 3.5}px ${p.tone}`,
              filter: p.blur ? `blur(${p.blur}px)` : undefined,
              ['--dur' as string]: p.dur,
              ['--delay' as string]: p.delay,
            }}
          />
        ))}
      </div>
      <div className="dodex-grain-overlay" aria-hidden="true" />
      {/* CLEAN STUDIO TITLEBAR (NO DUPLICATE CHARACTER DROPDOWN! CENTERED SEARCH PILL!) */}
      <header className="dofus-titlebar" onDoubleClick={handleToggleMaximize}>
        <button
          type="button"
          className="no-drag"
          {...pageLink('hub')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 9,
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            textAlign: 'left',
            flexShrink: 0,
          }}
        >
          <DodexEggLogo size={31} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span
                className="font-brand"
                style={{
                  fontSize: 15.5,
                  lineHeight: 1,
                  color: '#f8f7fc',
                  letterSpacing: '0.16em',
                }}
              >
                DODE
                <span
                  style={{
                    background: 'linear-gradient(135deg, var(--kg-accent) 0%, var(--kg-secondary) 100%)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                  }}
                >
                  X
                </span>
              </span>
              <span
                style={{
                  fontSize: 8,
                  fontWeight: 800,
                  letterSpacing: '0.08em',
                  padding: '1.5px 5px',
                  borderRadius: 4,
                  background: 'color-mix(in srgb, var(--kg-accent) 16%, rgba(255,255,255,0.04))',
                  border: '1px solid color-mix(in srgb, var(--kg-accent) 34%, transparent)',
                  color: 'color-mix(in srgb, var(--kg-accent) 85%, white 20%)',
                }}
              >
                UNITY
              </span>
            </div>
          </div>
        </button>

        {/* Centered Sleek Command Search Pill (Linear / Raycast style) */}
        <div className="no-drag" style={{ flex: '1 1 140px', minWidth: 0, maxWidth: 320, display: 'flex', justifyContent: 'center' }}>
          <button
            type="button"
            className="dodex-cmd-pill"
            onClick={() => {desk.show('Recherche');setPaletteOpen(true)}}
            title="Recherche globale rapide (Ctrl+K)"
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minWidth: 0, overflow: 'hidden' }}>
              <Search size={12} style={{ color: 'var(--kg-accent)', flexShrink: 0 }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                Rechercher quête, boss, stuff…
              </span>
            </span>
            <span style={{ fontSize: 9.5, fontWeight: 700, padding: '1px 5px', borderRadius: 5, background: 'rgba(255,255,255,0.06)', color: 'var(--kg-text-dim)', whiteSpace: 'nowrap', flexShrink: 0 }}>
              Ctrl K
            </span>
          </button>
        </div>

        {/* Right Controls — Sleek & Unified */}
        <div className="no-drag" style={{ display: 'flex', alignItems: 'center', gap: 4, position: 'relative', flexShrink: 0 }}>
          {updateInfo?.hasUpdate && (
            <button
              type="button"
              onClick={() => setUpdateModalVisible(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '4px 8px',
                borderRadius: 7,
                cursor: 'pointer',
                fontSize: 10.5,
                fontWeight: 800,
                border: '1px solid color-mix(in srgb, var(--kg-accent) 55%, transparent)',
                background: 'color-mix(in srgb, var(--kg-accent) 22%, rgba(16,16,24,0.85))',
                color: '#fff',
                marginRight: 2,
                whiteSpace: 'nowrap',
              }}
              title={`Mise à jour DODEX v${updateInfo.latestVersion} disponible`}
            >
              <Download size={11} />
              {updateProgress.status === 'downloading'
                ? `${updateProgress.percent}%`
                : updateProgress.status === 'installing'
                ? 'Installation…'
                : updateProgress.status === 'ready'
                ? 'Installer'
                : `MAJ v${updateInfo.latestVersion}`}
            </button>
          )}
          <button
            type="button"
            className={`dofus-badge ${dofusWindows.length > 0 ? 'dofus-badge-green' : ''}`}
            style={{ cursor: 'pointer', padding: '4px 8px', marginRight: 2, whiteSpace: 'nowrap', borderRadius: 7 }}
            onClick={() => {
              refreshDofusWindows();
              if (dofusWindows.length > 0) setShowWindowsMenu((v) => !v);
            }}
            title="Fenêtres Dofus détectées — cliquer pour lier une fenêtre multicompte"
          >
            <Monitor size={11} />
            {dofusWindows.length > 0
              ? `${dofusWindows[0].MainWindowTitle.split(' - ')[0]}${dofusWindows.length > 1 ? ` +${dofusWindows.length - 1}` : ''}`
              : 'Hors-ligne'}
          </button>

          {showWindowsMenu && dofusWindows.length > 0 && (
            <div
              className="dofus-panel-accent anim-fade-up"
              style={{
                position: 'absolute',
                top: 34,
                right: 145,
                zIndex: 60,
                padding: 8,
                width: 245,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--kg-accent)', padding: '0 4px 3px' }}>
                Lier fenêtre Dofus à {activeProfile.name}
              </div>
              {dofusWindows.map((w) => {
                const bound = activeProfile.dofusWindowTitle === w.MainWindowTitle;
                return (
                  <button
                    key={w.Id}
                    type="button"
                    className={`dofus-picker-option ${bound ? 'selected' : ''}`}
                    style={{ padding: '5px 7px', fontSize: 11, color: '#fff' }}
                    onClick={() => {
                      updateProfile(activeProfile.id, { dofusWindowTitle: w.MainWindowTitle });
                      setShowWindowsMenu(false);
                      showToast('Fenêtre liée', `${activeProfile.name} → ${w.MainWindowTitle.split(' - ')[0]}`, 'success');
                    }}
                  >
                    <Monitor size={12} style={{ color: 'var(--kg-secondary)', flexShrink: 0 }} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, textAlign: 'left' }}>
                      {w.MainWindowTitle}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <button type="button" className="dofus-btn ec-fx" aria-pressed={!lite}
            title={lite ? 'Réactiver les effets' : 'Mode performances · réduire les animations'}
            onClick={() => setLite(v => !v)}>{lite ? 'FX off' : 'FX'}</button>
          <div className="titlebar-pill">
            <DofusTooltip position="bottom" content={focusMode ? 'Quitter Mode Focus (Alt+F)' : 'Mode Focus plein cadre (Alt+F)'}>
              <button
                type="button"
                className={`dofus-btn-icon ${focusMode ? 'active' : ''}`}
                onClick={() => setFocusMode((v) => !v)}
              >
                <Expand size={12} />
              </button>
            </DofusTooltip>
            <DofusTooltip position="bottom" content="Panier Ressources HDV (Split-View)">
              <button
                type="button"
                className={`dofus-btn-icon ${splitOpen && splitTool === 'cart' ? 'active' : ''}`}
                style={{ position: 'relative' }}
                onClick={() => {
                  if (splitOpen && splitTool === 'cart') {
                    setSplitOpen(false);
                  } else {
                    setSplitTool('cart');
                    setSplitOpen(true);
                  }
                }}
              >
                <img src={DOFUS_UI_ICONS.hdvBourse} alt="" style={{ width: 15, height: 15, objectFit: 'contain' }} />
                {cartPendingCount > 0 && (
                  <span
                    className="tabular-nums"
                    style={{
                      position: 'absolute',
                      top: -3,
                      right: -3,
                      minWidth: 13,
                      height: 13,
                      padding: '0 3px',
                      borderRadius: 99,
                      background: 'var(--kg-accent)',
                      color: 'var(--kg-on-accent, #08080c)',
                      fontSize: 8.5,
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      lineHeight: 1,
                    }}
                  >
                    {cartPendingCount}
                  </span>
                )}
              </button>
            </DofusTooltip>
            <DofusTooltip position="bottom" content="Split-View rapide à droite (Alt+S)">
              <button
                type="button"
                className={`dofus-btn-icon ${splitOpen ? 'active' : ''}`}
                onClick={() => setSplitOpen((v) => !v)}
              >
                <Columns2 size={13} />
              </button>
            </DofusTooltip>
            <DofusTooltip position="bottom" content="Mode HUD Compact (Alt+H)">
              <button type="button" className="dofus-btn-icon" onClick={() => handleModeChange('hud')}>
                <PanelRight size={13} />
              </button>
            </DofusTooltip>
          </div>

          {/* Overlay Behavior Capsule */}
          <div className="titlebar-pill">
            <DofusTooltip position="bottom" content="Toujours au-dessus de Dofus">
              <button
                type="button"
                className={`dofus-btn-icon ${settings.alwaysOnTop ? 'active' : ''}`}
                onClick={() => updateSettings({ alwaysOnTop: !settings.alwaysOnTop })}
              >
                {settings.alwaysOnTop ? <Pin size={12} /> : <PinOff size={12} />}
              </button>
            </DofusTooltip>
            <DofusTooltip position="bottom" content="Verrouiller clics traversants (Alt+L)">
              <button
                type="button"
                className={`dofus-btn-icon ${isLocked ? 'active' : ''}`}
                onClick={() => window.krosmoAPI?.setClickThrough(!isLocked)}
              >
                {isLocked ? <Lock size={12} /> : <Unlock size={12} />}
              </button>
            </DofusTooltip>
          </div>

          <div style={{ width: 1, height: 14, background: 'rgba(255,255,255,0.07)', margin: '0 2px' }} />

          {/* Native-Feel Window Controls */}
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
            <button type="button" className="win-ctrl-btn" onClick={() => window.krosmoAPI?.minimize()} title="Réduire">
              <Minus size={13} />
            </button>
            <button
              type="button"
              className="win-ctrl-btn"
              onClick={handleToggleMaximize}
              title={isMaximized ? 'Restaurer la taille' : 'Agrandir en plein écran'}
            >
              {isMaximized ? <Copy size={11} /> : <Square size={11} />}
            </button>
            <button type="button" className="win-ctrl-btn close" onClick={() => window.krosmoAPI?.close()} title="Fermer">
              <X size={13} />
            </button>
          </div>
        </div>
      </header>

      {/* BODY LAYOUT */}
      <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden' }}>
        {/* Innovative Collapsible & Grouped Navigation Sidebar */}
        <aside className={`dodex-sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}>
          <nav ref={navRef} aria-label="Navigation principale" className="ec-main" style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {/* Sidebar Collapse Control */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: sidebarCollapsed ? 'center' : 'space-between',
                padding: sidebarCollapsed ? '0 0 4px' : '0 4px 4px',
              }}
            >
              <span className="sidebar-section-title" style={{ padding: '0 4px' }}>
                Essentiel
              </span>
              <button
                type="button"
                className="dofus-btn-icon sidebar-collapse-btn"
                style={{ width: 24, height: 24, flexShrink: 0 }}
                onClick={() => setSidebarCollapsed((v) => !v)}
                title={sidebarCollapsed ? 'Déplier la barre latérale (Alt+B)' : 'Replier la barre latérale (Alt+B)'}
              >
                {sidebarCollapsed ? <PanelLeftOpen size={13} /> : <PanelLeftClose size={13} />}
              </button>
            </div>

            {[
              { id: 'hub' as TabId, label: 'Accueil', img: '', isEgg: true, kbd: 'Alt+1', fx: 'nav-fx-egg' },
              { id: 'dofus' as TabId, label: 'Guides & Quêtes', img: DOFUS_UI_ICONS.guidesDofus, kbd: 'Alt+2', fx: 'nav-fx-egg' },
              { id: 'progress' as TabId, label: 'Progression', img: DOFUS_UI_ICONS.trophyGold, kbd: 'Alt+0', fx: 'nav-fx-egg' },
              { id: 'atlas' as TabId, label: 'Carte du monde', img: DOFUS_UI_ICONS.treasureCompass, kbd: 'Alt+9', fx: 'nav-fx-egg' },
            ].map((item) => {
              const active = activeTab === item.id;
              return (
                <div className="ec-row" key={item.id}>
                  <button
                  aria-label={item.label}
                  type="button"
                  title={`${item.label} (${item.kbd})`}
                  aria-current={active ? 'page' : undefined}
                  className={`nav-item ${active ? 'active' : ''}`}
                  {...pageLink(item.id)}
                >
                  {active && <NavRailCrest />}
                  <span className="nav-icon-wrap">
                    {item.isEgg ? (
                      <span className={item.fx} style={{ display: 'inline-flex' }}>
                        <DodexEggLogo size={19} />
                      </span>
                    ) : (
                      <img src={item.img} alt="" className={item.fx} style={{ width: 18, height: 18, objectFit: 'contain', flexShrink: 0 }} />
                    )}
                  </span>
                  <span className="sidebar-label">{item.label}
                    {active && item.id === 'dofus' && <small className="ec-current">{guides.find(g => g.id === guidesSection)?.label}</small>}
                  </span>
                  <span className="sidebar-label sidebar-kbd">{item.kbd.replace('Alt+', 'Alt ')}</span>
                </button>
                {item.id === 'dofus' && (
                  <ChoicePanel mode="rail" compact={sidebarCollapsed || narrow} label="Guides & Quêtes" options={guides}
                    value={active ? guidesSection : undefined} onSelect={section => {
                      if (section === 'dofus') { setActiveCategorySeries(null); setSelectedRoadmapId(null); }
                      setGuidesSection(section); setActiveTab('dofus'); mainScrollRef.current?.scrollTo(0,0);
                    }} />
                )}
                </div>
              );
            })}

            <div className="sidebar-section-title" style={{ marginTop: 6 }}>
              Combat & PvM
            </div>
            {(sidebarCollapsed || narrow) && <div className="sidebar-rail-divider" />}

            {[
              { id: 'dungeons' as TabId, label: 'Donjons & Boss', img: DOFUS_UI_ICONS.dungeonKey, kbd: 'Alt+3', fx: 'nav-fx-key' },
              { id: 'stuffs' as TabId, label: 'Équipements', img: DOFUS_UI_ICONS.equipmentShield, kbd: 'Alt+4', fx: 'nav-fx-shield' },
              { id: 'dreams' as TabId, label: 'Songes 200', img: DOFUS_UI_ICONS.songesInfinis, kbd: '', fx: 'nav-fx-dream' },
            ].map((item) => {
              const active = activeTab === item.id;
              return (
                <div className="ec-row" key={item.id}>
                  <button
                  aria-label={item.label}
                  type="button"
                  title={item.kbd ? `${item.label} (${item.kbd})` : item.label}
                  aria-current={active ? 'page' : undefined}
                  className={`nav-item ${active ? 'active' : ''}`}
                  {...pageLink(item.id)}
                >
                  {active && <NavRailCrest />}
                  <span className="nav-icon-wrap">
                    <img src={item.img} alt="" className={item.fx} style={{ width: 18, height: 18, objectFit: 'contain', flexShrink: 0 }} />
                  </span>
                  <span className="sidebar-label">{item.label}
                    {active && item.id === 'stuffs' && <small className="ec-current">{workshop.find(w => w.id === studioTab)?.label}</small>}
                  </span>
                  {item.kbd && <span className="sidebar-label sidebar-kbd">{item.kbd.replace('Alt+', 'Alt ')}</span>}
                </button>
                {item.id === 'stuffs' && (
                  <ChoicePanel mode="rail" compact={sidebarCollapsed || narrow} label="Équipements" options={workshop}
                    value={active ? studioTab : undefined} onSelect={tab => {
                      setStudioTab(tab); setActiveTab('stuffs'); mainScrollRef.current?.scrollTo(0,0);
                    }} />
                )}
                </div>
              );
            })}

            <div className="sidebar-section-title" style={{ marginTop: 6 }}>
              Farm & Activités
            </div>
            {(sidebarCollapsed || narrow) && <div className="sidebar-rail-divider" />}

            {[
              { id: 'hunt' as TabId, label: 'Chasse au Trésor', img: DOFUS_UI_ICONS.treasureChest, kbd: 'Alt+6', fx: 'nav-fx-chest' },
              { id: 'ocre' as TabId, label: 'Dofus Ocre', img: DOFUS_UI_ICONS.dofusOcre, kbd: 'Alt+7', fx: 'nav-fx-egg' },
              { id: 'wanted' as TabId, label: 'Avis & Brisage', img: DOFUS_UI_ICONS.doplon, kbd: '', fx: 'nav-fx-coin' },
            ].map((item) => {
              const active = activeTab === item.id;
              return (
                <div className="ec-row" key={item.id}>
                  <button
                  aria-label={item.label}
                  type="button"
                  title={item.kbd ? `${item.label} (${item.kbd})` : item.label}
                  aria-current={active ? 'page' : undefined}
                  className={`nav-item ${active ? 'active' : ''}`}
                  {...pageLink(item.id)}
                >
                  {active && <NavRailCrest />}
                  <span className="nav-icon-wrap">
                    <img src={item.img} alt="" className={item.fx} style={{ width: 18, height: 18, objectFit: 'contain', flexShrink: 0 }} />
                  </span>
                  <span className="sidebar-label">{item.label}</span>
                  {item.kbd && <span className="sidebar-label sidebar-kbd">{item.kbd.replace('Alt+', 'Alt ')}</span>}
                </button>
                </div>
              );
            })}

            <div className="sidebar-section-title" style={{ marginTop: 6 }}>
              Assistant & Compte
            </div>
            {(sidebarCollapsed || narrow) && <div className="sidebar-rail-divider" />}

            <button
              type="button"
              title="Oracle IA (Alt+8)"
              aria-current={activeTab === 'ai' ? 'page' : undefined}
              className={`nav-item ${activeTab === 'ai' ? 'active' : ''}`}
              {...pageLink('ai')}
            >
              {activeTab === 'ai' && <NavRailCrest />}
              <span className="nav-icon-wrap">
                <img src={DOFUS_UI_ICONS.oracleMagic} alt="" className="nav-fx-oracle" style={{ width: 18, height: 18, objectFit: 'contain', flexShrink: 0 }} />
              </span>
              <span className="sidebar-label">Oracle IA</span>
              <span className="sidebar-label sidebar-kbd">Alt 8</span>
            </button>

            <button
              type="button"
              title="Personnages"
              aria-current={activeTab === 'profiles' ? 'page' : undefined}
              className={`nav-item ${activeTab === 'profiles' ? 'active' : ''}`}
              {...pageLink('profiles')}
            >
              {activeTab === 'profiles' && <NavRailCrest />}
              <span className="nav-icon-wrap">
                <Users size={16} className="nav-fx-users" style={{ color: activeTab === 'profiles' ? 'var(--kg-accent)' : undefined }} />
              </span>
              <span className="sidebar-label">Personnages</span>
            </button>
            <button
              type="button"
              title="Paramètres"
              aria-current={activeTab === 'settings' ? 'page' : undefined}
              className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`}
              {...pageLink('settings')}
            >
              {activeTab === 'settings' && <NavRailCrest />}
              <span className="nav-icon-wrap">
                <Settings size={16} className="nav-fx-gear" style={{ color: activeTab === 'settings' ? 'var(--kg-accent)' : undefined }} />
              </span>
              <span className="sidebar-label">Paramètres</span>
            </button>
          </nav>

          {/* Minimalist Sidebar Footer: Single Clean Profile Card + Frosted Appearance Popover */}
          <div className="sidebar-expanded-only" style={{ position: 'relative' }}>
            {showAppearanceMenu && (
              <div
                className="dodex-glass-sheet"
                style={{
                  position: 'absolute',
                  bottom: 'calc(100% + 8px)',
                  left: 0,
                  width: '100%',
                  padding: '8px 9px',
                  zIndex: 55,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 7,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <span
                    style={{
                      fontSize: 10.5,
                      fontWeight: 700,
                      color: '#fff',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {hoveredThemeName || (THEME_PRESETS.find((t) => t.id === settings.themePreset)?.name ?? 'Améthyste')}
                  </span>
                  <button
                    type="button"
                    className="win-ctrl-btn"
                    style={{ width: 18, height: 18, flexShrink: 0 }}
                    onClick={() => setShowAppearanceMenu(false)}
                  >
                    <X size={10} />
                  </button>
                </div>

                {/* Ultra-Clean 5x2 Cohesive Accent Dots */}
                <FilterGroup mini label="Thème rapide"
                  style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6, justifyItems: 'center' }}
                  onMouseLeave={() => setHoveredThemeName(null)}
                >
                  {THEME_PRESETS.map((th) => {
                    const isCurrent = settings.themePreset === th.id && settings.accentColor.toLowerCase() === th.accent.toLowerCase();
                    return (
                      <button
                        key={th.id} aria-pressed={isCurrent}
                        type="button"
                        title={`${th.name} — ${th.subtitle}`}
                        onMouseEnter={() => setHoveredThemeName(th.name)}
                        onClick={() => {
                          updateSettings({
                            themePreset: th.id,
                            accentColor: th.accent,
                            secondaryColor: th.secondary,
                          });
                          setAdaptiveAmbiance(false);
                        }}
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: 99,
                          background:
                            th.id === 'obsidian-rose'
                              ? 'linear-gradient(135deg, #000000 0%, #27272a 55%, #f1f5f9 100%)'
                              : `linear-gradient(135deg, ${th.accent} 0%, ${th.secondary} 100%)`,
                          border: isCurrent ? '2px solid #ffffff' : th.id === 'obsidian-rose' ? '1.5px solid rgba(255,255,255,0.5)' : '1px solid rgba(255,255,255,0.22)',
                          cursor: 'pointer',
                          transform: isCurrent ? 'scale(1.12)' : 'scale(1)',
                          boxShadow: isCurrent ? `0 0 9px ${th.borderGlow}` : 'none',
                          transition: 'transform 0.12s ease, box-shadow 0.14s ease',
                        }}
                      />
                    );
                  })}
                </FilterGroup>

                <div style={{ height: 1, background: 'rgba(255,255,255,0.06)' }} />

                {/* Compact 1-Row Controls: Density + Ambiance */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                  <FilterGroup label="Densité de l’interface" mini style={{ display: 'inline-flex', gap: 2, background: 'rgba(0,0,0,0.4)', padding: 2, borderRadius: 6 }}>
                    {(
                      [
                        { id: 'comfort' as const, label: 'Confort' },
                        { id: 'compact' as const, label: 'Zen' },
                      ] as const
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        aria-pressed={uiDensity === d.id} onClick={() => setUiDensity(d.id)}
                        style={{
                          fontSize: 9.5,
                          fontWeight: 700,
                          padding: '2px 6px',
                          borderRadius: 4,
                          border: 'none',
                          cursor: 'pointer',
                          background: uiDensity === d.id ? 'color-mix(in srgb, var(--kg-accent) 28%, rgba(255,255,255,0.08))' : 'transparent',
                          color: uiDensity === d.id ? '#fff' : 'var(--kg-text-dim)',
                        }}
                      >
                        {d.label}
                      </button>
                    ))}
                  </FilterGroup>

                  <button
                    type="button"
                    onClick={() => setAdaptiveAmbiance((v) => !v)}
                    title="Teinte ambiante adaptative selon l'onglet/classe"
                    style={{
                      fontSize: 9.5,
                      fontWeight: 700,
                      padding: '2.5px 7px',
                      borderRadius: 5,
                      border: 'none',
                      cursor: 'pointer',
                      background: adaptiveAmbiance
                        ? `color-mix(in srgb, ${ambientMood.primary} 26%, rgba(255,255,255,0.06))`
                        : 'rgba(255,255,255,0.05)',
                      color: adaptiveAmbiance ? '#fff' : 'var(--kg-text-muted)',
                    }}
                  >
                    {adaptiveAmbiance ? 'Auto' : 'Fixe'}
                  </button>
                </div>
              </div>
            )}

            {/* Single Clean Profile + Quick Palette Trigger */}
            <div className="dodex-surface-quiet" style={{ padding: 9, display: 'flex', flexDirection: 'column', gap: 7 }}>
              <DofusPicker
                compact
                searchable={profiles.length > 4}
                value={activeProfile.id}
                options={profiles.map((p) => {
                  const c = getClassById(p.classId);
                  return {
                    value: p.id,
                    label: p.name,
                    subtitle: `${c.name} · ${p.server}`,
                    iconUrl: p.gender === 'male' ? c.maleHeadUrl : c.femaleHeadUrl,
                    accentColor: c.color,
                  };
                })}
                onChange={(val) => {
                  setActiveProfileId(val);
                  const next = profiles.find((p) => p.id === val);
                  if (next?.activeRoadmapId) {
                    setSelectedRoadmapId(next.activeRoadmapId);
                    setActiveCategorySeries(null);
                    setGuideFocus({ kind: 'roadmap', roadmapId: next.activeRoadmapId });
                  }
                }}
              />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 2px', fontSize: 10, color: 'var(--kg-text-muted)' }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <span>Q <strong className="tabular-nums" style={{ color: '#fff' }}>{activeProfile.completedQuestIds.length}</strong></span>
                  <span>S <strong className="tabular-nums" style={{ color: 'var(--kg-accent)' }}>{(activeProfile.completedAchievements || []).length}</strong></span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAppearanceMenu((v) => !v)}
                  title="Thèmes OLED, Densité & Ambiance Adaptative"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '2px 7px',
                    borderRadius: 6,
                    border: showAppearanceMenu
                      ? '1px solid color-mix(in srgb, var(--kg-accent) 45%, transparent)'
                      : '1px solid rgba(255,255,255,0.06)',
                    background: showAppearanceMenu
                      ? 'color-mix(in srgb, var(--kg-accent) 18%, rgba(255,255,255,0.04))'
                      : 'rgba(255,255,255,0.03)',
                    color: showAppearanceMenu ? '#fff' : 'var(--kg-text-muted)',
                    fontSize: 9.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <span
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 99,
                      background: ambientMood.primary,
                      boxShadow: `0 0 6px ${ambientMood.primary}`,
                    }}
                  />
                  <Palette size={10} />
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content Column with Permanent Breadcrumb & Active Mission Bar */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0 }}>
          <div className="dodex-context-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, fontSize: 11 }}>
              <span style={{ color: 'var(--kg-text-dim)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', fontSize: 9.5 }}>
                {currentNavBreadcrumb.group}
              </span>
              <span style={{ color: 'rgba(255,255,255,0.2)' }}>/</span>
              <span style={{ color: '#fff', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {currentNavBreadcrumb.label}
              </span>
            </div>

            {/* Always-Accessible Active Mission Pill (Zero Getting Lost!) */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              <button
                type="button"
                className="dodex-mission-pill"
                onClick={() => {
                  setGuidesSection('active');
                  setActiveTab('dofus');
                }}
                title="Ouvrir le Suivi Actif de ta série de quêtes"
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 99,
                    background: 'var(--kg-accent)',
                    boxShadow: '0 0 8px var(--kg-accent)',
                    flexShrink: 0,
                  }}
                />
                <img src={activeMissionBanner.icon} alt="" style={{ width: 14, height: 14, objectFit: 'contain', flexShrink: 0 }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {activeMissionBanner.label}
                </span>
              </button>
              <button
                type="button"
                className="dofus-btn"
                style={{ padding: '3px 8px', fontSize: 10, borderRadius: 7 }}
                onClick={() => {
                  setSplitTool('quest');
                  setSplitOpen(true);
                }}
                title="Afficher le guide actif en panneau latéral (Alt+S)"
              >
                <Columns2 size={11} /> Guide latéral
              </button>
              <button
                type="button"
                className="dofus-btn dofus-btn-primary"
                style={{ padding: '3px 8px', fontSize: 10, borderRadius: 7 }}
                onClick={() => handleFollowInHud(guideFocus)}
                title="Basculer sur le HUD Compact par-dessus Dofus (Alt+H)"
              >
                <PanelRight size={11} /> HUD
              </button>
            </div>
          </div>

        <Strip d={desk} open={m=>{desk.show(m);setPaletteOpen(true)}}/>
        {desk.tabs.filter(id=>id===activeTab||desk.panes.some(w=>w.entry.id==='page-'+id)).map(pageId=>
        <Frame key={desk.key+pageId+(pageId==='settings'?'':restoreCount)} d={desk} entry={pages.find(p=>p.id==='page-'+pageId)!} attach={()=>setActiveTab(pageId)}>
        <main onPointerMove={e => {
          if (lite || e.pointerType === 'touch') return;
          const el = (e.target as Element).closest<HTMLElement>('.card-lift,.dofus-btn,.hub-stat,.ec-hero');
          if (!el) return;
          const r = el.getBoundingClientRect();
          el.style.setProperty('--beam-x', (e.clientX-r.left)+'px');
          el.style.setProperty('--beam-y', (e.clientY-r.top)+'px');
        }} ref={pageId===activeTab?mainScrollRef:undefined} className="dodex-main-content">
          <ErrorBoundary key={pageId}>
          {pageId === 'hub' && (
            <HubView key={activeProfile.id} lite={lite}
              onStudio={() => {setStudioTab('meta'); navigateTo('stuffs');}}
              profile={activeProfile}
              activeRoadmap={activeRoadmap}
              guideFocus={guideFocus}
              dofusWindows={dofusWindows}
              onNavigate={tab => {
                if (tab === 'stuffs') setStudioTab('browse');
                navigateTo(tab);
              }}
              onSelectRoadmap={(id) => {
                setActiveCategorySeries(null);
                setSelectedRoadmapId(id);
                setGuideFocus({ kind: 'roadmap', roadmapId: id });
                updateProfile(activeProfile.id, { activeRoadmapId: id });
                setGuidesSection('dofus');
              }}
              onResumeActiveGuide={() => {
                setGuidesSection('active');
                setActiveTab('dofus');
              }}
              onFollowInHud={handleFollowInHud}
              onOpenLiveQuest={(id) => setLiveQuestModal({ id })}
              onTravel={handleTravel}
              onEnterHud={() => handleModeChange('hud')}
              onOpenExternal={handleOpenExternal}
            />
          )}

          {pageId === 'dofus' && (
            <GuidesHubView
              profile={activeProfile}
              customGuides={customGuides}
              guideFocus={guideFocus}
              activeSection={guidesSection}
              selectedRoadmapId={selectedRoadmapId}
              activeCategorySeries={activeCategorySeries}
              onChangeSection={setGuidesSection}
              onChangeGuideFocus={(nextFocus) => {
                setGuideFocus(nextFocus);
                if (nextFocus.kind === 'roadmap') {
                  setSelectedRoadmapId(nextFocus.roadmapId);
                  setActiveCategorySeries(null);
                  updateProfile(activeProfile.id, { activeRoadmapId: nextFocus.roadmapId });
                } else if (nextFocus.kind === 'category') {
                  setSelectedRoadmapId(null);
                  setActiveCategorySeries({ id: nextFocus.categoryId, name: nextFocus.categoryName });
                }
              }}
              onSelectRoadmap={(id) => {
                setActiveCategorySeries(null);
                setSelectedRoadmapId(id);
                if (id) {
                  updateProfile(activeProfile.id, { activeRoadmapId: id });
                  setGuideFocus({ kind: 'roadmap', roadmapId: id });
                }
              }}
              onSelectCategorySeries={(cat) => {
                setSelectedRoadmapId(null);
                setActiveCategorySeries(cat);
                if (cat) {
                  setGuideFocus({ kind: 'category', categoryId: cat.id, categoryName: cat.name });
                }
              }}
              onAddCustomGuide={addCustomGuide}
              onDeleteCustomGuide={(id) => setPendingDelete({ kind: 'guide', id })}
              onToggleQuest={toggleQuest}
              onSetQuestsCompleted={setQuestsCompleted}
              onToggleStep={toggleStepCompleted}
              onSetStepsCompleted={setStepsCompleted}
              onTogglePin={togglePinnedQuest}
              onTravel={handleTravel}
              onOpenLiveQuest={(id, dplnSlug) => setLiveQuestModal({ id, dplnSlug })}
              onFollowInHud={handleFollowInHud}
              onAskAi={handleAskAi}
              onOpenExternal={handleOpenExternal}
              onOpenStuffs={() => setActiveTab('stuffs')}
            />
          )}

          {pageId === 'dungeons' && (
            <DungeonsView
              profile={activeProfile}
              initialBossId={selectedBossId}
              onToggleAchievement={toggleAchievement}
              onTravel={handleTravel}
              onAskAi={handleAskAi}
              onOpenExternal={handleOpenExternal}
              onOpenLiveQuest={(id) => setLiveQuestModal({ id })}
            />
          )}

          {pageId === 'stuffs' && (
            <StuffsView
              studioTab={studioTab} setStudioTab={setStudioTab}
              profile={activeProfile}
              initialStuffId={selectedStuffId}
              onAskAi={handleAskAi}
              onOpenExternal={handleOpenExternal}
            />
          )}

          {pageId==='progress'&&<React.Suspense fallback={<p>Ouverture de la collection…</p>}>
            <ProgressView key={activeProfile.id} profile={activeProfile} update={patch=>updateProfile(activeProfile.id,patch)}
             boss={id=>{setSelectedBossId(id);setActiveTab('dungeons')}} toggle={toggleAchievement}
             guide={id=>{
               setSelectedRoadmapId(id);setActiveCategorySeries(null);setGuideFocus({kind:'roadmap',roadmapId:id});
               updateProfile(activeProfile.id,{activeRoadmapId:id});setGuidesSection('active');setActiveTab('dofus');
             }}/>
          </React.Suspense>}
          {pageId==='atlas'&&<React.Suspense fallback={<p>Ouverture de la carte…</p>}>
            <WorldAtlas character={activeProfile} guide={activeRoadmap} consume={()=>setMapTarget(undefined)} key={activeProfile.id} profile={activeProfile.id} target={mapTarget} onTravel={handleTravel}
              onBoss={id=>{setSelectedBossId(id);setActiveTab('dungeons')}}
              onQuest={id=>setLiveQuestModal({id})}/>
          </React.Suspense>}
          {pageId === 'hunt' && (
            <TreasureHuntView
              onTravel={handleTravel}
              onEnterHud={() => handleModeChange('hud')}
            />
          )}

          {pageId === 'ocre' && (
            <OcreTrackerView
              profile={activeProfile}
              onTravel={handleTravel}
            />
          )}

          {pageId === 'wanted' && (
            <WantedJobsView
              profile={activeProfile}
              onTravel={handleTravel}
            />
          )}

          {pageId === 'dreams' && (
            <DreamsView
              profile={activeProfile}
              onTravel={handleTravel}
            />
          )}

          {pageId === 'ai' && (
            <AiAssistantView
              profile={activeProfile}
              settings={settings}
              activeRoadmap={activeRoadmap}
              activeQuest={lastLoadedQuest}
              pendingPrompt={pendingAiPrompt}
              onConsumePendingPrompt={() => setPendingAiPrompt(null)}
              onTravel={handleTravel}
            />
          )}

          {pageId === 'profiles' && (
            <ProfilesView
              profiles={profiles}
              activeProfile={activeProfile}
              dofusWindows={dofusWindows}
              onRefreshWindows={refreshDofusWindows}
              onSelectProfile={(id) => setActiveProfileId(id)}
              onCreateProfile={createProfile}
              onUpdateProfile={updateProfile}
              onDeleteProfile={(id) => setPendingDelete({ kind: 'profile', id })}
              onOpenUnityCreator={() => setCreatorWizardOpen(true)}
              onImportFromGame={window.krosmoAPI?.readDofusWindow ? () => setCaptureImport({ chooseObjective: false }) : undefined}
            />
          )}

          {pageId === 'settings' && (
            <SettingsView
              settings={settings}
              profiles={profiles}
              customGuides={customGuides}
              dofusWindows={dofusWindows}
              onUpdateSettings={(patch) => {
                updateSettings(patch);
                if (patch.themePreset || patch.accentColor) {
                  setAdaptiveAmbiance(false);
                }
              }}
              onRefreshWindows={refreshDofusWindows}
              onRestoreBackup={(backup) => {
                const restored = restoreBackup(backup, { settings, customGuides });
                const [active] = restored.profiles;
                setProfiles(restored.profiles);
                setActiveProfileId(active.id);
                setCustomGuides(restored.customGuides);
                updateSettings(restored.settings);
                setSelectedRoadmapId(active.activeRoadmapId);
                setActiveCategorySeries(null);
                setGuideFocus({ kind: 'roadmap', roadmapId: active.activeRoadmapId });
                if (backup.settings.themePreset || backup.settings.accentColor) setAdaptiveAmbiance(false);
                setRestoreCount((n) => n + 1);
                notifyShoppingListChanged();
                showToast('Sauvegarde restaurée', `${restored.profiles.length} personnage(s)`, 'success');
              }}
              appVersion={window.krosmoAPI?.appVersion || '2.11.0'}
              updateInfo={updateInfo}
              updateProgress={updateProgress}
              checkingUpdate={checkingUpdate}
              updateCheckMsg={updateCheckMsg}
              onCheckUpdates={() => handleCheckUpdates(false)}
              onStartUpdateDownload={handleStartUpdateDownload}
              onInstallUpdate={handleInstallUpdate}
            />
          )}
          </ErrorBoundary>
        </main>
        </Frame>)}
        {/* Fenêtres flottantes détachées uniquement (détail de quête, boss, stuff, etc.) */}
        {desk.panes.filter(w=>w.detached&&!w.entry.id.startsWith('page-')).map(({entry})=>
          <Frame d={desk} key={entry.id} entry={entry}><Details e={entry}/></Frame>)}
        </div>

        {/* Optional Split-View Companion Right Dock (Alt+S) */}
        {splitOpen && (
          <SplitSideDrawer
            key={restoreCount}
            activeTool={splitTool}
            onChangeTool={setSplitTool}
            onClose={() => setSplitOpen(false)}
            profile={activeProfile}
            activeRoadmap={activeRoadmap}
            guideFocus={guideFocus}
            customGuides={customGuides}
            onChangeGuideFocus={(nextFocus) => {
              setGuideFocus(nextFocus);
              if (nextFocus.kind === 'roadmap') {
                setSelectedRoadmapId(nextFocus.roadmapId);
                updateProfile(activeProfile.id, { activeRoadmapId: nextFocus.roadmapId });
              }
            }}
            onToggleQuest={toggleQuest}
            onToggleStep={toggleStepCompleted}
            onSetStepsCompleted={setStepsCompleted}
            onFollowInHud={handleFollowInHud}
            onTravel={handleTravel}
          />
        )}
      </div>

      {profileToDelete && (
        <ConfirmDialog
          title={`Supprimer ${profileToDelete.name} ?`}
          confirmLabel="Supprimer le personnage"
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            deleteProfile(profileToDelete.id);
            setPendingDelete(null);
          }}
        >
          <p>
            Sa progression sera effacée : {profileToDelete.completedQuestIds.length} quête(s) et{' '}
            {(profileToDelete.completedAchievements || []).length} succès.
          </p>
          <p>Pour en garder une copie, exporte d&apos;abord une sauvegarde depuis les Paramètres.</p>
        </ConfirmDialog>
      )}
      {guideToDelete && (
        <ConfirmDialog
          title={`Supprimer « ${guideToDelete.name} » ?`}
          confirmLabel="Supprimer le guide"
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            deleteCustomGuide(guideToDelete.id);
            setPendingDelete(null);
          }}
        >
          <p>Ce guide perso et ses {guideToDelete.steps.length} étape(s) seront effacés.</p>
        </ConfirmDialog>
      )}

      {/* Global Ctrl+K Command Palette */}
      <CommandPalette key={desk.key} desk={desk} onPage={id=>{
        const [p,section]=id.split('/');
        if(p==='dofus'&&section)setGuidesSection(section as GuidesSubSection);
        if(p==='stuffs'&&section)setStudioTab(section as StudioTab);
        setActiveTab(p as TabId);
      }}
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onTravel={handleTravel}
        onSelectGuide={(id) => {
          setActiveCategorySeries(null);
          setSelectedRoadmapId(id);
          setGuideFocus({ kind: 'roadmap', roadmapId: id });
          updateProfile(activeProfile.id, { activeRoadmapId: id });
          setGuidesSection('active');
          setActiveTab('dofus');
        }}
        onSelectBoss={(bossId) => {
          setSelectedBossId(bossId);
          setActiveTab('dungeons');
        }}
        onSelectStuff={(stuffId) => {
          setSelectedStuffId(stuffId);
          setStudioTab('meta');
          setActiveTab('stuffs');
        }}
        onOpenHunt={() => setActiveTab('hunt')}
        onOpenOcre={() => setActiveTab('ocre')}
        onOpenWanted={() => setActiveTab('wanted')}
        onOpenDreams={() => setActiveTab('dreams')}
        onOpenBeginner={() => navigateTo('beginner')}
        onOpenCart={() => {
          setSplitTool('cart');
          setSplitOpen(true);
        }}
        onOpenLiveQuest={(qid) => setLiveQuestModal({ id: qid })}
      />

      {/* Live DofusDB Quest Detail Drawer */}
      {liveQuestModal && (
        <QuestLiveDrawer
          questId={liveQuestModal.id}
          dplnSlug={liveQuestModal.dplnSlug}
          profile={activeProfile}
          isCompleted={activeProfile.completedQuestIds.includes(liveQuestModal.id)}
          completedStepIds={activeProfile.completedStepIds}
          onToggleQuest={toggleQuest}
          onToggleStep={toggleStepCompleted}
          onSetStepsCompleted={setStepsCompleted}
          onTravel={handleTravel}
          onAskAi={handleAskAi}
          onOpenExternal={handleOpenExternal}
          onFollowInHud={handleFollowInHud}
          onSelectQuest={(qid) => setLiveQuestModal({ id: qid })}
          onClose={() => setLiveQuestModal(null)}
          onQuestLoaded={(q) => setLastLoadedQuest(q)}
        />
      )}

      {/* First-Launch Onboarding / Unity Character Creator Overlay */}
      {(needsOnboarding || creatorWizardOpen) && (
        <OnboardingWizard
          mode={needsOnboarding ? 'welcome' : 'create'}
          initialName={needsOnboarding ? activeProfile.name : ''}
          initialClassId={needsOnboarding ? activeProfile.classId : 8}
          initialGender={needsOnboarding ? activeProfile.gender : 'male'}
          initialServer={activeProfile.server}
          initialLevel={needsOnboarding ? activeProfile.level : 200}
          dofusWindows={dofusWindows}
          settings={settings}
          onUpdateSettings={updateSettings}
          onRefreshWindows={refreshDofusWindows}
          onComplete={(res: OnboardingResult) => {
            const lookPayload = {
              classId: res.classId,
              gender: res.gender,
              faceIndex: res.faceIndex,
              colors: res.colors,
              cosmetics: {},
            };
            if (needsOnboarding && profiles.length === 1 && activeProfile.id === 'profile-main-1') {
              updateProfile(activeProfile.id, {
                name: res.name,
                classId: res.classId,
                gender: res.gender,
                server: res.server,
                level: res.level,
                dofusWindowTitle: res.dofusWindowTitle,
                activeRoadmapId: res.activeRoadmapId,
              });
              localStorage.setItem(`dodex_player_look_${activeProfile.id}`, JSON.stringify(lookPayload));
              localStorage.setItem('dodex_player_look_v1', JSON.stringify(lookPayload));
              setSelectedRoadmapId(res.activeRoadmapId);
              completeOnboarding();
              showToast(`Bienvenue ${res.name} !`, `${getClassById(res.classId).name} Niv. ${res.level} • ${res.server}`, 'success');
            } else {
              const created = createProfile({
                name: res.name,
                classId: res.classId,
                gender: res.gender,
                server: res.server,
                level: res.level,
                dofusWindowTitle: res.dofusWindowTitle,
                activeRoadmapId: res.activeRoadmapId,
                notes: '',
              });
              localStorage.setItem(`dodex_player_look_${created.id}`, JSON.stringify(lookPayload));
              localStorage.setItem('dodex_player_look_v1', JSON.stringify(lookPayload));
              setSelectedRoadmapId(res.activeRoadmapId);
              if (needsOnboarding) completeOnboarding();
              setCreatorWizardOpen(false);
              showToast(`Personnage créé : ${res.name}`, `${getClassById(res.classId).name} Niv. ${res.level} • ${res.server}`, 'success');
            }
            setActiveTab('hub');
            if (res.importFromGame) setCaptureImport({ chooseObjective: res.chooseObjective });
          }}
          onSkipOrClose={() => {
            if (needsOnboarding) completeOnboarding();
            setCreatorWizardOpen(false);
          }}
        />
      )}

      {captureImport && !needsOnboarding && !creatorWizardOpen && (
        <React.Suspense fallback={null}>
          <CaptureImport
            key={activeProfile.id}
            profile={activeProfile}
            dofusWindows={dofusWindows}
            onValidate={(id, patch) => {
              const roadmap = captureImport.chooseObjective && patch.level ? suggestRoadmapForLevel(patch.level) : null;
              updateProfile(id, roadmap ? { ...patch, activeRoadmapId: roadmap } : patch);
              if (roadmap) setSelectedRoadmapId(roadmap);
              showToast('Progression récupérée', activeProfile.name, 'success');
            }}
            onClose={() => setCaptureImport(null)}
          />
        </React.Suspense>
      )}

      {/* In-App Automatic GitHub Update Card */}
      {updateInfo?.hasUpdate && updateModalVisible && (
        <UpdateModal
          updateInfo={updateInfo}
          progress={updateProgress}
          onStartDownload={handleStartUpdateDownload}
          onCancelDownload={handleCancelUpdateDownload}
          onInstallNow={handleInstallUpdate}
          onOpenReleasePage={() => handleOpenExternal(updateInfo.releaseUrl)}
          onDismiss={() => setUpdateModalVisible(false)}
        />
      )}

      {/* Floating Toast */}
      {questsBeforeNode}
      {toast && (
        <div
          className="dofus-toast"
          style={{
            position: 'fixed',
            bottom: 16,
            right: 16,
            zIndex: 90,
            maxWidth: 340,
            borderColor:
              toast.tone === 'success' ? 'var(--kg-secondary)' : toast.tone === 'warn' ? '#f59e0b' : 'var(--kg-accent)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 700, color: '#fff' }}>
            <Compass size={15} style={{ color: 'var(--kg-accent)', flexShrink: 0 }} />
            <span>{toast.title}</span>
          </div>
          {toast.subtitle && (
            <div style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 3, paddingLeft: 23 }}>
              {toast.subtitle}
            </div>
          )}
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

export default App;
