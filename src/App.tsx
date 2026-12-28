import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './EclipsePolish.css';
import './AliveUi.css';
import type { ActiveGuideFocus, LiveQuestDetail } from './types/dofus';
import type { AnyNavTarget, TabId } from './app/types';
import { getAmbientMood, getNavBreadcrumb } from './app/appView';
import { useAppState } from './hooks/useAppState';
import { useToast } from './hooks/useToast';
import { useUiPrefs } from './hooks/useUiPrefs';
import { useAppUpdates } from './hooks/useAppUpdates';
import { useOverlayWindow } from './hooks/useOverlayWindow';
import { useCursorSpotlight } from './hooks/useCursorSpotlight';
import { useIdlePause } from './hooks/useIdlePause';
import { IS_HUD_WINDOW } from './hooks/useOverlayWindow';
import { onWindowMessage, postToOtherWindow } from './hooks/useCrossWindow';
import { useClickRipple } from './hooks/useClickRipple';
import { useLavaGauges } from './hooks/useLavaGauges';
import { useRewardToasts } from './hooks/useRewardToasts';
import { useShellShortcuts } from './hooks/useShellShortcuts';
import { getClassById } from './data/classes';
import { DOFUS_ROADMAPS } from './data/roadmaps';
import { PROGRESSION_GUIDES } from './data/progressionGuides';
import { DOFUS_UI_ICONS, getOfficialQuestCategoryIcon } from './data/uiIcons';
import { useShoppingList } from './services/shoppingList';
import { initialPage, useDesk, Strip, Frame, Details, pages } from './components/Desk';
import { GuidesSubSection } from './components/GuidesHubView';
import { type StudioTab } from './components/StuffsView';
import { QuestLiveDrawer } from './components/QuestLiveDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CompactHudView } from './components/CompactHudView';
import { CommandPalette } from './components/CommandPalette';
import { SplitSideDrawer, SplitToolTab } from './components/SplitSideDrawer';
import { OnboardingResult, OnboardingWizard, suggestRoadmapForLevel } from './components/OnboardingWizard';
import { ConfirmDialog } from './components/ConfirmDialog';
import { QuestsBeforePrompt } from './components/QuestsBeforePrompt';
import { UndoBar } from './components/UndoBar';
import { clearAllUndo, pushUndo } from './services/undo';
import { type CaptureCatalog, questsBefore } from './services/captureImport';
import { UpdateModal } from './components/UpdateModal';
import { AmbientStage } from './components/app/AmbientStage';
import { Titlebar } from './components/app/Titlebar';
import { Sidebar } from './components/app/Sidebar';
import { ContextBar } from './components/app/ContextBar';
import { PageView } from './components/app/PageView';
import { Toast, HudToast } from './components/app/Toast';

const CaptureImport = React.lazy(() => import('./components/CaptureImport'));

const ALL_GUIDES = [...DOFUS_ROADMAPS, ...PROGRESSION_GUIDES];

export function App() {
  const appState = useAppState();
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
    setStepsCompleted,
    toggleStepCompleted,
    toggleAchievement,
    settings,
    updateSettings,
    customGuides,
    deleteCustomGuide,
  } = appState;

  const { toast, showToast } = useToast();
  const updates = useAppUpdates(showToast);
  const { updateInfo, updateModalVisible, setUpdateModalVisible, updateProgress, handleStartUpdateDownload, handleCancelUpdateDownload, handleInstallUpdate } = updates;
  const {
    overlayMode,
    setOverlayMode,
    isMaximized,
    isLocked,
    dofusWindows,
    refreshDofusWindows,
    handleModeChange,
    handleToggleMaximize,
  } = useOverlayWindow(showToast);
  const {
    lite,
    setLite,
    sidebarCollapsed,
    setSidebarCollapsed,
    uiDensity,
    setUiDensity,
    adaptiveAmbiance,
    setAdaptiveAmbiance,
  } = useUiPrefs();
  useCursorSpotlight();
  useIdlePause();
  useClickRipple();
  useLavaGauges();
  useRewardToasts(activeProfile, showToast);

  const [creatorWizardOpen, setCreatorWizardOpen] = useState(false);
  const [captureImport, setCaptureImport] = useState<{ chooseObjective: boolean } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ kind: 'profile' | 'guide'; id: string } | null>(null);
  const profileToDelete = pendingDelete?.kind === 'profile' && profiles.find((p) => p.id === pendingDelete.id);
  const guideToDelete = pendingDelete?.kind === 'guide' && customGuides.find((g) => g.id === pendingDelete.id);

  useEffect(() => {
    const restored = sessionStorage.getItem('dodex-restored');
    sessionStorage.removeItem('dodex-restored');
    if (restored) clearAllUndo();
    if (restored) showToast('Sauvegarde restaurée', `${restored} personnage(s)`, 'success');
  }, [showToast]);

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
  const promptShown = questsBeforePrompt && questsBeforePrompt.profileId === activeProfile.id
    && activeProfile.completedQuestIds.includes(questsBeforePrompt.questId);
  const questsBeforeNode = promptShown ? (
    <QuestsBeforePrompt
      questName={questsBeforePrompt.questName}
      missing={questsBeforePrompt.missing}
      onAccept={() => {
        const questIds = questsBeforePrompt.missing.map((q) => q.id).filter((id) => !activeProfile.completedQuestIds.includes(id));
        const n = questIds.length;
        // La trace après : cocher efface les traces plus anciennes de ces quêtes
        setQuestsCompleted(questIds, true);
        if (n) pushUndo(activeProfile.id, { kind: 'quests', label: `${n} quête${n > 1 ? 's' : ''} d’avant validée${n > 1 ? 's' : ''}.`, questIds });
        setQuestsBeforePrompt(null);
      }}
      onDismiss={() => setQuestsBeforePrompt(null)}
    />
  ) : (
    <UndoBar
      profileId={activeProfile.id}
      kind="quests"
      onUndo={(e) => { if (e.kind === 'quests') setQuestsCompleted(e.questIds, false); }}
    />
  );

  const [mapTarget,setMapTarget]=useState<import('./components/atlasTerrain').Spot>();
  const [activeTab, setActiveTab] = useState<TabId>(()=>initialPage(activeProfile.id));
  const [studioTab, setStudioTab] = useState<StudioTab>('browse');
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
  const [splitOpen, setSplitOpen] = useState(false);
  const [splitTool, setSplitTool] = useState<SplitToolTab>('hunt');
  // Petite fenêtre : en arrivant sur les guides ou les équipements, on rend la place au contenu.
  // Le panneau se rouvre à la demande (Alt+S) et reste alors ouvert.
  useEffect(() => {
    if (window.innerWidth < 1400 && (activeTab === 'dofus' || activeTab === 'stuffs')) setSplitOpen(false);
  }, [activeTab]);
  const { pendingCount: cartPendingCount } = useShoppingList(activeProfile.id);
  const [focusMode, setFocusMode] = useState(false);
  const mainScrollRef = useRef<HTMLElement>(null);

  const desk=useDesk(activeProfile.id,activeTab,setActiveTab,activeTab==='stuffs'?studioTab:activeTab==='dofus'?guidesSection:'');
  const pageLink=(id:TabId)=>({
    onClick:()=>setActiveTab(id),
    onMouseDown:(e:React.MouseEvent)=>{if(e.button===1)e.preventDefault()},
    onAuxClick:(e:React.MouseEvent)=>{
      if(e.button===1){e.preventDefault();desk.openTab(id,true)}
    }
  });

  useShellShortcuts({
    desk,
    activeTab,
    setActiveTab,
    paletteOpen,
    setPaletteOpen,
    navigateTo,
    setSidebarCollapsed,
    setSplitOpen,
    setFocusMode,
  });

  const activeClass = getClassById(activeProfile.classId);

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
      if (IS_HUD_WINDOW) {
        // Le HUD est une autre fenêtre : on demande à la grande fenêtre d'ouvrir ce guide, puis on la met devant.
        postToOtherWindow({ type: 'open-guide', focus });
        await window.krosmoAPI?.setMode('expanded');
        return;
      }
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
      if (IS_HUD_WINDOW) {
        postToOtherWindow({ type: 'atlas', detail: { x, y, label } });
        void handleModeChange('expanded');
        return;
      }
      setMapTarget({x,y,name:label || 'Destination',type:'Lieu'});
      setLiveQuestModal(null);
      setPaletteOpen(false);
      if(overlayMode!=='expanded')void handleModeChange('expanded');
      setActiveTab('atlas');
    };
    window.addEventListener('dodex-atlas',showMap);
    return ()=>window.removeEventListener('dodex-atlas',showMap);
  },[overlayMode]);

  // Les deux fenêtres (grande fenêtre + HUD) se suivent : guide actif, ouverture d'un guide, question IA, carte.
  const remoteFocus = useRef(false);
  const firstFocusSync = useRef(true);
  useEffect(() => {
    if (firstFocusSync.current) {
      firstFocusSync.current = false;
      return;
    }
    if (remoteFocus.current) {
      remoteFocus.current = false;
      return;
    }
    postToOtherWindow({ type: 'guide-focus', focus: guideFocus });
  }, [guideFocus]);
  useEffect(
    () =>
      onWindowMessage((m) => {
        if (m.type === 'guide-focus') {
          const focus = m.focus as ActiveGuideFocus;
          remoteFocus.current = true;
          setGuideFocus(focus);
          if (focus.kind === 'roadmap') setSelectedRoadmapId(focus.roadmapId);
        } else if (IS_HUD_WINDOW) {
          return;
        } else if (m.type === 'open-guide') {
          void handleOpenInGuidesFromHud(m.focus as ActiveGuideFocus);
        } else if (m.type === 'ask-ai') {
          setPendingAiPrompt(m.prompt);
          setActiveTab('ai');
        } else if (m.type === 'atlas') {
          window.dispatchEvent(new CustomEvent('dodex-atlas', { detail: m.detail }));
        }
      }),
    [handleOpenInGuidesFromHud]
  );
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
    if (IS_HUD_WINDOW) {
      postToOtherWindow({ type: 'ask-ai', prompt });
      handleModeChange('expanded');
      return;
    }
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

  const hudInitialSubTab = useMemo(() => {
    if (activeTab === 'hunt') return 'hunt' as const;
    if (activeTab === 'dungeons') return 'boss' as const;
    if (activeTab === 'stuffs') return 'stuff' as const;
    if (activeTab === 'dofus' && guidesSection === 'all-quests') return 'search' as const;
    return 'guide' as const;
  }, [activeTab, guidesSection]);


  const currentNavBreadcrumb = useMemo(() => getNavBreadcrumb(activeTab, guidesSection), [activeTab, guidesSection]);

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

  // Teinte ambiante adaptative (classe, guide actif ou rubrique)
  const ambientMood = useMemo(
    () => getAmbientMood(adaptiveAmbiance, activeTab, activeRoadmap, activeClass, settings),
    [adaptiveAmbiance, activeTab, activeRoadmap, activeClass, settings.accentColor, settings.secondaryColor]
  );

  // Changement de personnage : recale le guide suivi sur celui du profil
  const handleSelectProfile = useCallback(
    (id: string) => {
      setActiveProfileId(id);
      const next = profiles.find((p) => p.id === id);
      if (next?.activeRoadmapId) {
        setSelectedRoadmapId(next.activeRoadmapId);
        setActiveCategorySeries(null);
        setGuideFocus({ kind: 'roadmap', roadmapId: next.activeRoadmapId });
      }
    },
    [profiles, setActiveProfileId]
  );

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
        {toast && <HudToast toast={toast} />}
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
      <AmbientStage ambientMood={ambientMood} />
      <Titlebar
        pageLink={pageLink}
        onOpenSearch={() => {
          desk.show('Recherche');
          setPaletteOpen(true);
        }}
        onToggleMaximize={handleToggleMaximize}
        onModeChange={handleModeChange}
        updateInfo={updateInfo}
        updateProgress={updateProgress}
        onShowUpdateModal={() => setUpdateModalVisible(true)}
        dofusWindows={dofusWindows}
        refreshDofusWindows={refreshDofusWindows}
        showWindowsMenu={showWindowsMenu}
        setShowWindowsMenu={setShowWindowsMenu}
        activeProfile={activeProfile}
        updateProfile={updateProfile}
        showToast={showToast}
        lite={lite}
        setLite={setLite}
        focusMode={focusMode}
        setFocusMode={setFocusMode}
        splitOpen={splitOpen}
        setSplitOpen={setSplitOpen}
        splitTool={splitTool}
        setSplitTool={setSplitTool}
        cartPendingCount={cartPendingCount}
        settings={settings}
        updateSettings={updateSettings}
        isLocked={isLocked}
        isMaximized={isMaximized}
      />

      {/* BODY LAYOUT */}
      <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden' }}>
        <Sidebar
          pageLink={pageLink}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          guidesSection={guidesSection}
          setGuidesSection={setGuidesSection}
          studioTab={studioTab}
          setStudioTab={setStudioTab}
          mainScrollRef={mainScrollRef}
          onResetGuideSelection={() => {
            setActiveCategorySeries(null);
            setSelectedRoadmapId(null);
          }}
          sidebarCollapsed={sidebarCollapsed}
          setSidebarCollapsed={setSidebarCollapsed}
          settings={settings}
          updateSettings={updateSettings}
          uiDensity={uiDensity}
          setUiDensity={setUiDensity}
          adaptiveAmbiance={adaptiveAmbiance}
          setAdaptiveAmbiance={setAdaptiveAmbiance}
          ambientMood={ambientMood}
          profiles={profiles}
          activeProfile={activeProfile}
          onSelectProfile={handleSelectProfile}
        />

        {/* Main Content Column with Permanent Breadcrumb & Active Mission Bar */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0 }}>
          <ContextBar
            currentNavBreadcrumb={currentNavBreadcrumb}
            activeMissionBanner={activeMissionBanner}
            onOpenActiveGuide={() => {
              setGuidesSection('active');
              setActiveTab('dofus');
            }}
            onOpenSideGuide={() => {
              setSplitTool('quest');
              setSplitOpen(true);
            }}
            onFollowInHud={() => handleFollowInHud(guideFocus)}
          />


        <Strip d={desk} open={m=>{desk.show(m);setPaletteOpen(true)}}/>
        {desk.tabs.filter(id=>id===activeTab||desk.panes.some(w=>w.entry.id==='page-'+id)).map(pageId=>
        <Frame key={desk.key+pageId} d={desk} entry={pages.find(p=>p.id==='page-'+pageId)!} attach={()=>setActiveTab(pageId)}>
        <main onPointerMove={e => {
          if (lite || e.pointerType === 'touch') return;
          const el = (e.target as Element).closest<HTMLElement>('.card-lift,.dofus-btn,.hub-stat,.ec-hero');
          if (!el) return;
          const r = el.getBoundingClientRect();
          el.style.setProperty('--beam-x', (e.clientX-r.left)+'px');
          el.style.setProperty('--beam-y', (e.clientY-r.top)+'px');
        }} ref={pageId===activeTab?mainScrollRef:undefined} className="dodex-main-content">
          <ErrorBoundary key={pageId}>
            <PageView
              pageId={pageId}
              app={appState}
              updates={updates}
              dofusWindows={dofusWindows}
              refreshDofusWindows={refreshDofusWindows}
              lite={lite}
              activeRoadmap={activeRoadmap}
              guideFocus={guideFocus}
              setGuideFocus={setGuideFocus}
              guidesSection={guidesSection}
              setGuidesSection={setGuidesSection}
              studioTab={studioTab}
              setStudioTab={setStudioTab}
              selectedRoadmapId={selectedRoadmapId}
              setSelectedRoadmapId={setSelectedRoadmapId}
              activeCategorySeries={activeCategorySeries}
              setActiveCategorySeries={setActiveCategorySeries}
              selectedBossId={selectedBossId}
              setSelectedBossId={setSelectedBossId}
              selectedStuffId={selectedStuffId}
              mapTarget={mapTarget}
              setMapTarget={setMapTarget}
              lastLoadedQuest={lastLoadedQuest}
              pendingAiPrompt={pendingAiPrompt}
              setPendingAiPrompt={setPendingAiPrompt}
              setActiveTab={setActiveTab}
              navigateTo={navigateTo}
              setLiveQuestModal={setLiveQuestModal}
              setCreatorWizardOpen={setCreatorWizardOpen}
              setAdaptiveAmbiance={setAdaptiveAmbiance}
              handleFollowInHud={handleFollowInHud}
              handleTravel={handleTravel}
              handleModeChange={handleModeChange}
              handleOpenExternal={handleOpenExternal}
              handleAskAi={handleAskAi}
              onToggleQuest={toggleQuest}
              onAskDelete={setPendingDelete}
              onImportFromGame={window.krosmoAPI?.readDofusWindow ? () => setCaptureImport({ chooseObjective: false }) : undefined}
            />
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
            if (!deleteProfile(profileToDelete.id)) {
              showToast('Suppression non enregistrée', 'Relis les personnages avant de réessayer.', 'warn');
              setPendingDelete(null);
              return;
            }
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
              const saved = updateProfile(activeProfile.id, {
                name: res.name,
                classId: res.classId,
                gender: res.gender,
                server: res.server,
                level: res.level,
                dofusWindowTitle: res.dofusWindowTitle,
                activeRoadmapId: res.activeRoadmapId,
              });
              if (!saved) {
                showToast('Personnage non enregistré', 'Relis les personnages avant de réessayer.', 'warn');
                return;
              }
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
              if (!created) {
                showToast('Personnage non enregistré', 'Relis les personnages avant de réessayer.', 'warn');
                return;
              }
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
              if (!updateProfile(id, roadmap ? { ...patch, activeRoadmapId: roadmap } : patch)) {
                showToast('Progression non enregistrée', 'Relis le personnage avant de réessayer.', 'warn');
                return;
              }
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
      {toast && <Toast toast={toast} />}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

export default App;