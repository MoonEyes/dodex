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
import { useAccountSync } from './hooks/useAccountSync';
import { useOverlayWindow } from './hooks/useOverlayWindow';
import { useCursorSpotlight } from './hooks/useCursorSpotlight';
import { useCardTilt } from './hooks/useCardTilt';
import { useClickSparkBurst } from './components/UiMicroFx';
import { markClipboardSelfWrite, useSmartClipboard } from './hooks/useSmartClipboard';
import { SmartClipboardToast } from './components/SmartClipboardToast';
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
import { initialPage, useDesk } from './components/Desk';
import { GuidesSubSection } from './components/GuidesHubView';
import { type StudioTab } from './components/StuffsView';
import { QuestLiveDrawer } from './components/QuestLiveDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CompactHudView } from './components/CompactHudView';
import { CommandPalette } from './components/CommandPalette';
import { SplitSideDrawer, SplitToolTab } from './components/SplitSideDrawer';
import { OnboardingResult, OnboardingWizard } from './components/OnboardingWizard';
import { UpdateModal } from './components/UpdateModal';
import { AccountPrompt } from './components/AccountPrompt';
import { AmbientStage } from './components/app/AmbientStage';
import { Titlebar } from './components/app/Titlebar';
import { Sidebar } from './components/app/Sidebar';
import { ContextBar } from './components/app/ContextBar';
import { PageView } from './components/app/PageView';
import { Toast, HudToast } from './components/app/Toast';
import { CinematicBurstOverlay, CinematicSplash } from './components/CinematicMedia';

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
    toggleQuestCompleted,
    setQuestsCompleted,
    setStepsCompleted,
    toggleStepCompleted,
    toggleAchievement,
    settings,
    updateSettings,
    customGuides,
  } = appState;

  const { toast, showToast } = useToast();
  const updates = useAppUpdates(showToast);
  const account = useAccountSync(needsOnboarding);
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
  useCardTilt();
  useClickSparkBurst();
  const { match: clipboardMatch, dismiss: dismissClipboard } = useSmartClipboard();
  useIdlePause();
  useClickRipple();
  useLavaGauges();
  useRewardToasts(activeProfile, showToast);

  const [creatorWizardOpen, setCreatorWizardOpen] = useState(false);

  // Les anciennes versions gardaient la clé API en clair dans les réglages : on la confie à Windows.
  useEffect(() => {
    const key = settings.aiApiKey?.trim();
    const ai = window.krosmoAPI?.ai;
    if (!key || !ai) return;
    const provider = settings.aiProvider === 'openai' || (settings.aiProvider !== 'gemini' && key.startsWith('sk-')) ? 'openai' : 'gemini';
    ai.setKey(provider, key).then((r) => r.ok && updateSettings({ aiApiKey: '' }));
  }, [settings.aiApiKey]);
  const [activeTab, setActiveTab] = useState<TabId>(()=>initialPage(activeProfile.id));
  const [studioTab, setStudioTab] = useState<StudioTab>('browse');
  const [guidesSection, setGuidesSection] = useState<GuidesSubSection>('active');
  const [selectedRoadmapId, setSelectedRoadmapId] = useState<string | null>(
    activeProfile.activeRoadmapId || 'dofus-vulbis'
  );
  const [activeCategorySeries, setActiveCategorySeries] = useState<{ id: number; name: string } | null>(null);
  const defaultGanymedeFocus: ActiveGuideFocus = {
    kind: 'ganymede',
    guideId: 2747,
    guideName: '[GP0] Guide complet Ganymède (NEW)',
  };

  const readProfileGuideFocus = (profileId: string): ActiveGuideFocus => {
    try {
      const raw = localStorage.getItem(`dodex_guide_focus_${profileId}`) || localStorage.getItem('dodex_guide_focus_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as ActiveGuideFocus;
        if (parsed && typeof parsed === 'object' && 'kind' in parsed) return parsed;
      }
    } catch {}
    return defaultGanymedeFocus;
  };

  const [guideFocus, setGuideFocus] = useState<ActiveGuideFocus>(() => readProfileGuideFocus(activeProfile.id));

  useEffect(() => {
    try {
      const serialized = JSON.stringify(guideFocus);
      localStorage.setItem(`dodex_guide_focus_${activeProfile.id}`, serialized);
      localStorage.setItem('dodex_guide_focus_v1', serialized);
    } catch {}
  }, [guideFocus, activeProfile.id]);

  const navigateTo = useCallback((target: AnyNavTarget) => {
    if (target === 'ocre') { setGuidesSection('ocre'); setActiveTab('dofus'); return; }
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

  const desk = useDesk(activeProfile.id, activeTab, setActiveTab, activeTab === 'stuffs' ? studioTab : activeTab === 'dofus' ? guidesSection : '');
  const pageLink = (id: TabId) => ({
    onClick: () => setActiveTab(id),
  });

  // Remonte proprement en haut de page lorsqu'on change de rubrique principale
  useEffect(() => {
    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab]);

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

  // Les deux fenêtres (grande fenêtre + HUD) se suivent : guide actif, ouverture d'un guide, question IA.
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
  const currentFocus = useRef(guideFocus);
  currentFocus.current = guideFocus;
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
        } else if (m.type === 'need-focus') {
          postToOtherWindow({ type: 'guide-focus', focus: currentFocus.current });
        } else if (m.type === 'open-guide') {
          void handleOpenInGuidesFromHud(m.focus as ActiveGuideFocus);
        } else if (m.type === 'ask-ai') {
          setPendingAiPrompt(m.prompt);
          setActiveTab('ai');
        }
      }),
    [handleOpenInGuidesFromHud]
  );
  // Le HUD qui s'ouvre a manqué le message envoyé au clic : il demande la quête à suivre (après s'être mis à l'écoute).
  useEffect(() => {
    if (IS_HUD_WINDOW) postToOtherWindow({ type: 'need-focus' });
  }, []);
  const handleTravel = useCallback(
    async (x: number, y: number, label?: string) => {
      const cmd = `/travel ${x} ${y}`;
      markClipboardSelfWrite(cmd);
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
    if (guideFocus.kind === 'ganymede') {
      return {
        label: guideFocus.guideName || `Guide Ganymède #${guideFocus.guideId}`,
        icon: DOFUS_UI_ICONS.guidesDofus,
      };
    }
    if (guideFocus.kind === 'tougli') {
      return {
        label: `Tougli · ${guideFocus.title || guideFocus.slug}`,
        icon: DOFUS_UI_ICONS.dofusEmeraude,
      };
    }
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

  // Discord Rich Presence (opt-in) : synchronise l'activité en cours dans DODEX
  useEffect(() => {
    if (IS_HUD_WINDOW || !settings.discordRpcEnabled || !window.krosmoAPI?.setDiscordActivity) return;
    const tabLabels: Record<TabId, string> = {
      hub: 'Accueil · Tableau de bord',
      dofus: activeMissionBanner.label ? `Guide · ${activeMissionBanner.label}` : 'Guides & Quêtes Dofus 3.8',
      dungeons: 'Boss & Donjons 3.8',
      stuffs: studioTab === 'showroom' ? 'Showroom Cosmétique Unity' : studioTab === 'poutch' ? 'Simulateur Poutch DPS' : 'Atelier Équipements',
      hunt: 'Chasse au Trésor & Phorreurs',
      fm: 'Forgemagie & Puits',
      wanted: 'Avis de Recherche (Avitons)',
      ai: 'Oracle IA Dofus',
      profiles: 'Profils Aventuriers',
      settings: 'Paramètres DODEX',
      progress: 'Suivi de Progression',
    };
    void window.krosmoAPI.setDiscordActivity({
      details: tabLabels[activeTab] || 'DODEX — Compagnon Dofus 3',
      state: `${activeProfile.name} · ${activeClass.name} Niv. ${activeProfile.level} · ${activeProfile.server}`,
    });
  }, [
    settings.discordRpcEnabled,
    activeTab,
    studioTab,
    activeMissionBanner.label,
    activeProfile.name,
    activeProfile.level,
    activeProfile.server,
    activeClass.name,
  ]);

  // Changement de personnage : reprend le guide Ganymède (ou le guide actif) propre à ce perso
  const handleSelectProfile = useCallback(
    (id: string) => {
      setActiveProfileId(id);
      const next = profiles.find((p) => p.id === id);
      if (next?.activeRoadmapId) setSelectedRoadmapId(next.activeRoadmapId);
      setActiveCategorySeries(null);
      setGuideFocus(readProfileGuideFocus(id));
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
          onToggleQuest={toggleQuestCompleted}
          onSetQuestsCompleted={setQuestsCompleted}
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
            if(tool==='search'){setGuidesSection('all-quests');setActiveTab('dofus')}
            handleModeChange('expanded');
          }}
          onToggleLock={() => window.krosmoAPI?.setClickThrough(!isLocked)}
          onClose={() => window.krosmoAPI?.close()}
        />
        </ErrorBoundary>

        {toast && <HudToast toast={toast} />}
        {clipboardMatch && (
          <SmartClipboardToast
            match={clipboardMatch}
            compact
            onDismiss={dismissClipboard}
            onTravel={handleTravel}
            onOpenQuest={(qid) => setLiveQuestModal({ id: qid })}
            onOpenBoss={(bid) => {
              setSelectedBossId(bid);
              handleModeChange('expanded');
              setActiveTab('dungeons');
            }}
            onOpenBuild={() => {
              handleModeChange('expanded');
              setStudioTab('meta');
              setActiveTab('stuffs');
            }}
          />
        )}
        <CinematicBurstOverlay />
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

        {/* Main Content Column with Slim Breadcrumb & Active Mission Bar */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0 }}>
          <ContextBar
            currentNavBreadcrumb={currentNavBreadcrumb}
            activeMissionBanner={activeMissionBanner}
            canGoBack={desk.back}
            canGoForward={desk.forward}
            onGoBack={() => desk.step(-1)}
            onGoForward={() => desk.step(1)}
            isFavorite={desk.marked(desk.route)}
            onToggleFavorite={() => desk.star(desk.route)}
            onOpenFavorites={() => {
              desk.show('Favoris');
              setPaletteOpen(true);
            }}
            onOpenActiveGuide={() => {
              setGuidesSection('active');
              setActiveTab('dofus');
            }}
          />

          <main
            onPointerMove={(e) => {
              if (lite || e.pointerType === 'touch') return;
              const el = (e.target as Element).closest<HTMLElement>('.card-lift,.dofus-btn,.hub-stat,.ec-hero');
              if (!el) return;
              const r = el.getBoundingClientRect();
              el.style.setProperty('--beam-x', e.clientX - r.left + 'px');
              el.style.setProperty('--beam-y', e.clientY - r.top + 'px');
            }}
            ref={mainScrollRef}
            className="dodex-main-content"
          >
            <ErrorBoundary key={activeTab}>
              <PageView
                pageId={activeTab}
                app={appState}
                updates={updates}
                account={account}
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
              />
            </ErrorBoundary>
          </main>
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
            onToggleQuest={toggleQuestCompleted}
            onSetQuestsCompleted={setQuestsCompleted}
            onOpenLiveQuest={(id) => setLiveQuestModal({ id })}
            onToggleAchievement={toggleAchievement}
            onToggleStep={toggleStepCompleted}
            onSetStepsCompleted={setStepsCompleted}
            onFollowInHud={handleFollowInHud}
            onTravel={handleTravel}
          />
        )}
      </div>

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
        onSelectGanymedeGuide={(guideId, guideName) => {
          setActiveCategorySeries(null);
          setGuideFocus({ kind: 'ganymede', guideId, guideName });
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
        onOpenOcre={() => navigateTo('ocre')}
        onOpenWanted={() => setActiveTab('wanted')}
        onOpenBeginner={() => navigateTo('beginner')}
        onOpenCart={() => {
          setSplitTool('cart');
          setSplitOpen(true);
        }}
        onOpenLiveQuest={(qid) => setLiveQuestModal({ id: qid })}
        onCopyItemName={(name) => {
          markClipboardSelfWrite(name);
          navigator.clipboard?.writeText(name);
          showToast('Nom copié', `${name} — prêt à coller en HDV`, 'info');
        }}
      />

      {/* Live DofusDB Quest Detail Drawer */}
      {liveQuestModal && (
        <QuestLiveDrawer
          questId={liveQuestModal.id}
          dplnSlug={liveQuestModal.dplnSlug}
          profile={activeProfile}
          isCompleted={activeProfile.completedQuestIds.includes(liveQuestModal.id)}
          completedStepIds={activeProfile.completedStepIds}
          onToggleQuest={toggleQuestCompleted}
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
          account={account}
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
                completedQuestIds: [...new Set([...activeProfile.completedQuestIds, ...res.completedQuestIds])],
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
              updateProfile(created.id, { completedQuestIds: res.completedQuestIds });
              localStorage.setItem(`dodex_player_look_${created.id}`, JSON.stringify(lookPayload));
              localStorage.setItem('dodex_player_look_v1', JSON.stringify(lookPayload));
              setSelectedRoadmapId(res.activeRoadmapId);
              if (needsOnboarding) completeOnboarding();
              setCreatorWizardOpen(false);
              showToast(`Personnage créé : ${res.name}`, `${getClassById(res.classId).name} Niv. ${res.level} • ${res.server}`, 'success');
            }
            setActiveTab('hub');
          }}
          onSkipOrClose={() => {
            if (needsOnboarding) completeOnboarding();
            setCreatorWizardOpen(false);
          }}
        />
      )}

      <AccountPrompt account={account} />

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
      {toast && <Toast toast={toast} />}
      {clipboardMatch && (
        <SmartClipboardToast
          match={clipboardMatch}
          onDismiss={dismissClipboard}
          onTravel={handleTravel}
          onOpenQuest={(qid) => setLiveQuestModal({ id: qid })}
          onOpenBoss={(bid) => {
            setSelectedBossId(bid);
            setActiveTab('dungeons');
          }}
          onOpenBuild={() => {
            setStudioTab('meta');
            setActiveTab('stuffs');
          }}
        />
      )}

      {/* Higgsfield Cinematic Splash & Reward VFX Burst */}
      <CinematicSplash />
      <CinematicBurstOverlay />

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

export default App;