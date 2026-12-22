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
import { DofusWindowInfo, LiveQuestDetail, OverlayMode, UpdateInfo, UpdateProgress } from './types/dofus';
import { useAppState } from './hooks/useAppState';
import { getClassById } from './data/classes';
import { DOFUS_ROADMAPS } from './data/roadmaps';
import { PROGRESSION_GUIDES } from './data/progressionGuides';
import { DOFUS_UI_ICONS } from './data/uiIcons';
import { HubView } from './components/HubView';
import { DofusRoadmapsView } from './components/DofusRoadmapsView';
import { DungeonsView } from './components/DungeonsView';
import { StuffsView } from './components/StuffsView';
import { AllQuestsView } from './components/AllQuestsView';
import { TreasureHuntView } from './components/TreasureHuntView';
import { OcreTrackerView } from './components/OcreTrackerView';
import { AiAssistantView } from './components/AiAssistantView';
import { ProfilesView } from './components/ProfilesView';
import { SettingsView } from './components/SettingsView';
import { QuestLiveDrawer } from './components/QuestLiveDrawer';
import { CompactHudView } from './components/CompactHudView';
import { DofusPicker } from './components/DofusPicker';
import { DofusTooltip } from './components/DofusTooltip';
import { CommandPalette } from './components/CommandPalette';
import { DodexEggLogo } from './components/DodexEggLogo';
import { SplitSideDrawer, SplitToolTab } from './components/SplitSideDrawer';
import { OnboardingResult, OnboardingWizard } from './components/OnboardingWizard';
import { UpdateModal } from './components/UpdateModal';
import { WantedJobsView } from './components/WantedJobsView';
import { DreamsView } from './components/DreamsView';
import { BeginnerGuideView } from './components/BeginnerGuideView';
import { THEME_PRESETS } from './data/themes';
import { useShoppingList } from './services/shoppingList';

type TabId = 'hub' | 'beginner' | 'dofus' | 'dungeons' | 'stuffs' | 'quests' | 'hunt' | 'ocre' | 'wanted' | 'dreams' | 'ai' | 'profiles' | 'settings';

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
    toggleStepCompleted,
    togglePinnedQuest,
    toggleAchievement,
    settings,
    updateSettings,
    customGuides,
    addCustomGuide,
    deleteCustomGuide,
    setProfiles,
  } = useAppState();

  const [creatorWizardOpen, setCreatorWizardOpen] = useState(false);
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

  const [activeTab, setActiveTab] = useState<TabId>('hub');
  const [selectedRoadmapId, setSelectedRoadmapId] = useState<string | null>(
    activeProfile.activeRoadmapId || 'dofus-vulbis'
  );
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
  const { pendingCount: cartPendingCount } = useShoppingList(activeProfile.id);
  const [focusMode, setFocusMode] = useState(false);
  const [showAppearanceMenu, setShowAppearanceMenu] = useState(false);
  const mainScrollRef = useRef<HTMLElement>(null);

  useEffect(() => {
    localStorage.setItem('dodex_sidebar_collapsed', sidebarCollapsed ? '1' : '0');
  }, [sidebarCollapsed]);

  useEffect(() => {
    localStorage.setItem('dodex_ui_density', uiDensity);
  }, [uiDensity]);

  useEffect(() => {
    localStorage.setItem('dodex_adaptive_ambiance', adaptiveAmbiance ? '1' : '0');
  }, [adaptiveAmbiance]);

  useEffect(() => {
    mainScrollRef.current?.scrollTo({ top: 0 });
  }, [activeTab]);

  // Global keyboard shortcuts: Ctrl+K Command Palette, Alt+1..8 Tabs, Alt+B Sidebar, Alt+S Split-View
  useEffect(() => {
    const tabByKey: Record<string, TabId> = {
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
        setPaletteOpen((v) => !v);
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const lower = e.key.toLowerCase();
        if (tabByKey[e.key]) {
          e.preventDefault();
          setActiveTab(tabByKey[e.key]);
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
  }, []);

  const activeClass = getClassById(activeProfile.classId);

  const showToast = useCallback((title: string, subtitle?: string, tone: ToastState['tone'] = 'info') => {
    const id = Date.now();
    setToast({ id, title, subtitle, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3000);
  }, []);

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

  const handleInstallUpdate = useCallback(async () => {
    if (!updateProgress.filePath || !window.krosmoAPI?.installUpdate) return;
    const res = await window.krosmoAPI.installUpdate(updateProgress.filePath);
    if (!res.ok) {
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
    if (activeTab === 'quests') return 'search' as const;
    return 'guide' as const;
  }, [activeTab]);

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
        <CompactHudView
          profile={activeProfile}
          profiles={profiles}
          selectedRoadmapId={activeRoadmap.id}
          initialSubTab={hudInitialSubTab}
          dofusWindows={dofusWindows}
          isLocked={isLocked}
          windowOpacity={settings.windowOpacity}
          onChangeOpacity={(val) => updateSettings({ windowOpacity: val })}
          onSelectProfile={(id) => {
            setActiveProfileId(id);
            const next = profiles.find((p) => p.id === id);
            if (next?.activeRoadmapId) setSelectedRoadmapId(next.activeRoadmapId);
          }}
          onSelectRoadmap={(id) => {
            setSelectedRoadmapId(id);
            updateProfile(activeProfile.id, { activeRoadmapId: id });
          }}
          onToggleQuest={toggleQuestCompleted}
          onToggleStep={toggleStepCompleted}
          onToggleAchievement={toggleAchievement}
          onTravel={handleTravel}
          onOpenLiveQuest={(id, dplnSlug) => {
            handleModeChange('expanded');
            setLiveQuestModal({ id, dplnSlug });
          }}
          onAskAi={(prompt) => handleAskAi(prompt)}
          onExpand={() => handleModeChange('expanded')}
          onToggleLock={() => window.krosmoAPI?.setClickThrough(!isLocked)}
          onClose={() => window.krosmoAPI?.close()}
        />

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
      {/* Living Adaptive OLED Atmosphere Layer + Ultra-Fine Matte Cinema Grain */}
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
      </div>
      <div className="dodex-grain-overlay" aria-hidden="true" />
      {/* CLEAN STUDIO TITLEBAR (NO DUPLICATE CHARACTER DROPDOWN! CENTERED SEARCH PILL!) */}
      <header className="dofus-titlebar" onDoubleClick={handleToggleMaximize}>
        <button
          type="button"
          className="no-drag"
          onClick={() => setActiveTab('hub')}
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
        <div className="no-drag" style={{ flex: 1, maxWidth: 340, display: 'flex', justifyContent: 'center' }}>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              padding: '5px 11px',
              borderRadius: 9,
              border: '1px solid rgba(255, 255, 255, 0.075)',
              background: 'rgba(18, 18, 25, 0.72)',
              color: 'var(--kg-text-muted)',
              fontSize: 11.5,
              cursor: 'pointer',
              transition: 'border-color 0.15s ease, background 0.15s ease',
            }}
            title="Recherche globale rapide (Ctrl+K)"
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <Search size={12} style={{ color: 'var(--kg-accent)' }} />
              Rechercher quête, boss, stuff…
            </span>
            <span style={{ fontSize: 9.5, fontWeight: 700, padding: '1px 5px', borderRadius: 5, background: 'rgba(255,255,255,0.06)', color: 'var(--kg-text-dim)' }}>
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

          {/* Segmented View Modes Capsule */}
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
                      color: '#fff',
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
          <nav style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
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
                Aventure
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
              { id: 'hub' as TabId, label: 'Accueil', img: '', isEgg: true, kbd: 'Alt+1' },
              { id: 'beginner' as TabId, label: 'Débutant', img: DOFUS_UI_ICONS.beginnerManual, kbd: '' },
              { id: 'dofus' as TabId, label: 'Guides', img: DOFUS_UI_ICONS.guidesDofus, kbd: 'Alt+2' },
              { id: 'dungeons' as TabId, label: 'Donjons', img: DOFUS_UI_ICONS.dungeonKey, kbd: 'Alt+3' },
              { id: 'quests' as TabId, label: 'Quêtes', img: DOFUS_UI_ICONS.questsScroll, kbd: 'Alt+5' },
            ].map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={`${item.label} (${item.kbd})`}
                  className={`nav-item ${active ? 'active' : ''}`}
                  onClick={() => setActiveTab(item.id)}
                >
                  <span className="nav-icon-wrap">
                    {item.isEgg ? (
                      <DodexEggLogo size={18} />
                    ) : (
                      <img src={item.img} alt="" style={{ width: 17, height: 17, objectFit: 'contain', flexShrink: 0 }} />
                    )}
                  </span>
                  <span className="sidebar-label">{item.label}</span>
                  <span className="sidebar-label sidebar-kbd">{item.kbd.replace('Alt+', '⌥')}</span>
                  {active && (
                    <>
                      <span className="nav-sparkle nav-sparkle-1" />
                      <span className="nav-sparkle nav-sparkle-2" />
                      <span className="nav-sparkle nav-sparkle-3" />
                    </>
                  )}
                </button>
              );
            })}

            <div className="sidebar-section-title" style={{ marginTop: 4 }}>
              Atelier & Outils
            </div>
            {sidebarCollapsed && <div style={{ height: 1, background: 'rgba(255,255,255,0.06)', margin: '3px 4px' }} />}

            {[
              { id: 'stuffs' as TabId, label: 'Équipements', img: DOFUS_UI_ICONS.equipmentShield, kbd: 'Alt+4' },
              { id: 'hunt' as TabId, label: 'Chasse', img: DOFUS_UI_ICONS.treasureChest, kbd: 'Alt+6' },
              { id: 'ocre' as TabId, label: 'Ocre / Archis', img: DOFUS_UI_ICONS.dofusOcre, kbd: 'Alt+7' },
              { id: 'wanted' as TabId, label: 'Avis & Brisage', img: DOFUS_UI_ICONS.doplon, kbd: '' },
              { id: 'dreams' as TabId, label: 'Songes 200', img: DOFUS_UI_ICONS.songesInfinis, kbd: '' },
              { id: 'ai' as TabId, label: 'Oracle IA', img: DOFUS_UI_ICONS.oracleMagic, kbd: 'Alt+8' },
            ].map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.kbd ? `${item.label} (${item.kbd})` : item.label}
                  className={`nav-item ${active ? 'active' : ''}`}
                  onClick={() => setActiveTab(item.id)}
                >
                  <span className="nav-icon-wrap">
                    <img src={item.img} alt="" style={{ width: 17, height: 17, objectFit: 'contain', flexShrink: 0 }} />
                  </span>
                  <span className="sidebar-label">{item.label}</span>
                  {item.kbd && <span className="sidebar-label sidebar-kbd">{item.kbd.replace('Alt+', '⌥')}</span>}
                  {active && (
                    <>
                      <span className="nav-sparkle nav-sparkle-1" />
                      <span className="nav-sparkle nav-sparkle-2" />
                      <span className="nav-sparkle nav-sparkle-3" />
                    </>
                  )}
                </button>
              );
            })}

            <div style={{ height: 1, background: 'rgba(255,255,255,0.06)', margin: '4px 4px' }} />

            <button
              type="button"
              title="Personnages"
              className={`nav-item ${activeTab === 'profiles' ? 'active' : ''}`}
              onClick={() => setActiveTab('profiles')}
            >
              <span className="nav-icon-wrap">
                <Users size={15} style={{ color: activeTab === 'profiles' ? 'var(--kg-accent)' : undefined }} />
              </span>
              <span className="sidebar-label">Personnages</span>
              {activeTab === 'profiles' && (
                <>
                  <span className="nav-sparkle nav-sparkle-1" />
                  <span className="nav-sparkle nav-sparkle-2" />
                  <span className="nav-sparkle nav-sparkle-3" />
                </>
              )}
            </button>
            <button
              type="button"
              title="Paramètres"
              className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`}
              onClick={() => setActiveTab('settings')}
            >
              <span className="nav-icon-wrap">
                <Settings size={15} style={{ color: activeTab === 'settings' ? 'var(--kg-accent)' : undefined }} />
              </span>
              <span className="sidebar-label">Paramètres</span>
              {activeTab === 'settings' && (
                <>
                  <span className="nav-sparkle nav-sparkle-1" />
                  <span className="nav-sparkle nav-sparkle-2" />
                  <span className="nav-sparkle nav-sparkle-3" />
                </>
              )}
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
                  right: 0,
                  padding: 11,
                  zIndex: 50,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.09em', color: '#fff' }}>
                    Apparence OLED
                  </span>
                  <button
                    type="button"
                    className="win-ctrl-btn"
                    style={{ width: 20, height: 20 }}
                    onClick={() => setShowAppearanceMenu(false)}
                  >
                    <X size={11} />
                  </button>
                </div>

                {/* 10 OLED Curated Theme Swatches (5x2 grid) */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6, justifyItems: 'center' }}>
                  {THEME_PRESETS.map((th) => {
                    const isCurrent = settings.themePreset === th.id;
                    return (
                      <button
                        key={th.id}
                        type="button"
                        title={`${th.name} — ${th.subtitle}`}
                        onClick={() =>
                          updateSettings({
                            themePreset: th.id,
                            accentColor: th.accent,
                            secondaryColor: th.secondary,
                          })
                        }
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 99,
                          border: isCurrent ? '2px solid #ffffff' : '1px solid rgba(255,255,255,0.2)',
                          background: `linear-gradient(135deg, ${th.accent}, ${th.secondary})`,
                          cursor: 'pointer',
                          transform: isCurrent ? 'scale(1.12)' : 'scale(1)',
                          boxShadow: isCurrent ? `0 0 10px ${th.borderGlow}` : 'none',
                          transition: 'transform 0.14s ease, box-shadow 0.14s ease',
                        }}
                      />
                    );
                  })}
                </div>

                <div style={{ height: 1, background: 'rgba(255,255,255,0.06)' }} />

                {/* Density */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--kg-text-muted)' }}>Densité</span>
                  <div style={{ display: 'inline-flex', gap: 2, background: 'rgba(0,0,0,0.45)', padding: 2, borderRadius: 6 }}>
                    {(
                      [
                        { id: 'comfort' as const, label: 'Confort' },
                        { id: 'compact' as const, label: 'Zen' },
                      ] as const
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setUiDensity(d.id)}
                        style={{
                          fontSize: 9.5,
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: 4,
                          border: 'none',
                          cursor: 'pointer',
                          background: uiDensity === d.id ? 'color-mix(in srgb, var(--kg-accent) 30%, rgba(255,255,255,0.08))' : 'transparent',
                          color: uiDensity === d.id ? '#fff' : 'var(--kg-text-dim)',
                        }}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Adaptive Ambiance */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--kg-text-muted)' }}>Ambiance</span>
                  <button
                    type="button"
                    onClick={() => setAdaptiveAmbiance((v) => !v)}
                    style={{
                      fontSize: 9.5,
                      fontWeight: 700,
                      padding: '2.5px 8px',
                      borderRadius: 5,
                      border: 'none',
                      cursor: 'pointer',
                      background: adaptiveAmbiance
                        ? `color-mix(in srgb, ${ambientMood.primary} 28%, rgba(255,255,255,0.06))`
                        : 'rgba(0,0,0,0.45)',
                      color: adaptiveAmbiance ? '#fff' : 'var(--kg-text-dim)',
                    }}
                  >
                    {adaptiveAmbiance ? `Auto · ${ambientMood.label.replace('Dofus ', '')}` : 'Fixe'}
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
                    subtitle: `${c.name} • Niv. ${p.level} • ${p.server}`,
                    iconUrl: p.gender === 'male' ? c.maleHeadUrl : c.femaleHeadUrl,
                    accentColor: c.color,
                  };
                })}
                onChange={(val) => {
                  setActiveProfileId(val);
                  const next = profiles.find((p) => p.id === val);
                  if (next?.activeRoadmapId) setSelectedRoadmapId(next.activeRoadmapId);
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

        {/* Main Content */}
        <main ref={mainScrollRef} className="dodex-main-content">
          {activeTab === 'hub' && (
            <HubView
              profile={activeProfile}
              activeRoadmap={activeRoadmap}
              dofusWindows={dofusWindows}
              onNavigate={(tab) => setActiveTab(tab)}
              onSelectRoadmap={(id) => {
                setSelectedRoadmapId(id);
                updateProfile(activeProfile.id, { activeRoadmapId: id });
              }}
              onOpenLiveQuest={(id) => setLiveQuestModal({ id })}
              onTravel={handleTravel}
              onEnterHud={() => handleModeChange('hud')}
              onOpenExternal={handleOpenExternal}
            />
          )}

          {activeTab === 'dofus' && (
            <DofusRoadmapsView
              profile={activeProfile}
              customGuides={customGuides}
              onAddCustomGuide={addCustomGuide}
              onDeleteCustomGuide={deleteCustomGuide}
              selectedRoadmapId={selectedRoadmapId}
              onSelectRoadmap={(id) => {
                setSelectedRoadmapId(id);
                if (id) updateProfile(activeProfile.id, { activeRoadmapId: id });
              }}
              onToggleQuest={toggleQuestCompleted}
              onToggleStep={toggleStepCompleted}
              onTogglePin={togglePinnedQuest}
              onTravel={handleTravel}
              onOpenLiveQuest={(id, dplnSlug) => setLiveQuestModal({ id, dplnSlug })}
              onAskAi={handleAskAi}
              onOpenExternal={handleOpenExternal}
            />
          )}

          {activeTab === 'dungeons' && (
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

          {activeTab === 'stuffs' && (
            <StuffsView
              profile={activeProfile}
              initialStuffId={selectedStuffId}
              onAskAi={handleAskAi}
              onOpenExternal={handleOpenExternal}
            />
          )}

          {activeTab === 'quests' && (
            <AllQuestsView
              profile={activeProfile}
              onToggleQuest={toggleQuestCompleted}
              onTogglePin={togglePinnedQuest}
              onOpenLiveQuest={(id) => setLiveQuestModal({ id })}
            />
          )}

          {activeTab === 'hunt' && (
            <TreasureHuntView
              onTravel={handleTravel}
              onEnterHud={() => handleModeChange('hud')}
            />
          )}

          {activeTab === 'ocre' && (
            <OcreTrackerView
              profile={activeProfile}
              onTravel={handleTravel}
            />
          )}

          {activeTab === 'wanted' && (
            <WantedJobsView
              profile={activeProfile}
              onTravel={handleTravel}
            />
          )}

          {activeTab === 'beginner' && (
            <BeginnerGuideView
              profile={activeProfile}
              onTravel={handleTravel}
              onOpenRoadmap={(id) => {
                setSelectedRoadmapId(id);
                updateProfile(activeProfile.id, { activeRoadmapId: id });
                setActiveTab('dofus');
              }}
              onOpenStuffs={() => setActiveTab('stuffs')}
            />
          )}

          {activeTab === 'dreams' && (
            <DreamsView
              profile={activeProfile}
              onTravel={handleTravel}
            />
          )}

          {activeTab === 'ai' && (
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

          {activeTab === 'profiles' && (
            <ProfilesView
              profiles={profiles}
              activeProfile={activeProfile}
              dofusWindows={dofusWindows}
              onRefreshWindows={refreshDofusWindows}
              onSelectProfile={(id) => setActiveProfileId(id)}
              onCreateProfile={createProfile}
              onUpdateProfile={updateProfile}
              onDeleteProfile={deleteProfile}
              onOpenUnityCreator={() => setCreatorWizardOpen(true)}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              profiles={profiles}
              dofusWindows={dofusWindows}
              onUpdateSettings={updateSettings}
              onRefreshWindows={refreshDofusWindows}
              onTravel={handleTravel}
              onImportProfiles={(imported) => {
                setProfiles(imported);
                setActiveProfileId(imported[0].id);
              }}
              appVersion={window.krosmoAPI?.appVersion || '2.7.0'}
              updateInfo={updateInfo}
              updateProgress={updateProgress}
              checkingUpdate={checkingUpdate}
              updateCheckMsg={updateCheckMsg}
              onCheckUpdates={() => handleCheckUpdates(false)}
              onStartUpdateDownload={handleStartUpdateDownload}
              onInstallUpdate={handleInstallUpdate}
            />
          )}
        </main>

        {/* Optional Split-View Companion Right Dock (Alt+S) */}
        {splitOpen && (
          <SplitSideDrawer
            activeTool={splitTool}
            onChangeTool={setSplitTool}
            onClose={() => setSplitOpen(false)}
            profile={activeProfile}
            activeRoadmap={activeRoadmap}
            onToggleStep={toggleStepCompleted}
            onTravel={handleTravel}
          />
        )}
      </div>

      {/* Global Ctrl+K Command Palette */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onTravel={handleTravel}
        onSelectGuide={(id) => {
          setSelectedRoadmapId(id);
          updateProfile(activeProfile.id, { activeRoadmapId: id });
          setActiveTab('dofus');
        }}
        onSelectBoss={(bossId) => {
          setSelectedBossId(bossId);
          setActiveTab('dungeons');
        }}
        onSelectStuff={(stuffId) => {
          setSelectedStuffId(stuffId);
          setActiveTab('stuffs');
        }}
        onOpenHunt={() => setActiveTab('hunt')}
        onOpenOcre={() => setActiveTab('ocre')}
        onOpenWanted={() => setActiveTab('wanted')}
        onOpenDreams={() => setActiveTab('dreams')}
        onOpenBeginner={() => setActiveTab('beginner')}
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
          isCompleted={activeProfile.completedQuestIds.includes(liveQuestModal.id)}
          completedStepIds={activeProfile.completedStepIds}
          onToggleQuest={toggleQuestCompleted}
          onToggleStep={toggleStepCompleted}
          onTravel={handleTravel}
          onAskAi={handleAskAi}
          onOpenExternal={handleOpenExternal}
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
          }}
          onSkipOrClose={() => {
            if (needsOnboarding) completeOnboarding();
            setCreatorWizardOpen(false);
          }}
        />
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
