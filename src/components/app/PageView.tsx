import React from 'react';
import type { TabId } from '../../app/types';
import type { useAppState } from '../../hooks/useAppState';
import type { useAppUpdates } from '../../hooks/useAppUpdates';
import type { AccountSync } from '../../hooks/useAccountSync';
import type { ActiveGuideFocus, DofusRoadmap, DofusWindowInfo, LiveQuestDetail, OverlayMode } from '../../types/dofus';
import type { GuidesSubSection } from '../GuidesHubView';
import type { StudioTab } from '../StuffsView';
import { HubView } from '../HubView';
import { TreasureHuntView } from '../TreasureHuntView';

// Lazy-load heavy sections so initial startup and HUD launch stay ultra-fast
const GuidesHubView = React.lazy(() => import('../GuidesHubView').then((m) => ({ default: m.GuidesHubView })));
const DungeonsView = React.lazy(() => import('../DungeonsView').then((m) => ({ default: m.DungeonsView })));
const StuffsView = React.lazy(() => import('../StuffsView').then((m) => ({ default: m.StuffsView })));
const ForgemagieView = React.lazy(() => import('../ForgemagieView').then((m) => ({ default: m.ForgemagieView })));
const WantedJobsView = React.lazy(() => import('../WantedJobsView').then((m) => ({ default: m.WantedJobsView })));
const AiAssistantView = React.lazy(() => import('../AiAssistantView').then((m) => ({ default: m.AiAssistantView })));
const ProfilesView = React.lazy(() => import('../ProfilesView').then((m) => ({ default: m.ProfilesView })));
const SettingsView = React.lazy(() => import('../SettingsView').then((m) => ({ default: m.SettingsView })));
const ProgressView = React.lazy(() => import('../ProgressView'));

const ViewFallback: React.FC = () => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '8px 2px' }}>
    <div className="dodex-skeleton" style={{ height: 54, borderRadius: 12 }} />
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
      <div className="dodex-skeleton" style={{ height: 140, borderRadius: 12 }} />
      <div className="dodex-skeleton" style={{ height: 140, borderRadius: 12 }} />
      <div className="dodex-skeleton" style={{ height: 140, borderRadius: 12 }} />
    </div>
  </div>
);

type AppState = ReturnType<typeof useAppState>;
type Updates = ReturnType<typeof useAppUpdates>;
type SetState<T> = React.Dispatch<React.SetStateAction<T>>;

export interface PageViewProps {
  pageId: TabId;
  app: AppState;
  updates: Updates;
  account: AccountSync;
  dofusWindows: DofusWindowInfo[];
  refreshDofusWindows: () => void;
  lite: boolean;
  activeRoadmap: DofusRoadmap;
  guideFocus: ActiveGuideFocus;
  setGuideFocus: SetState<ActiveGuideFocus>;
  guidesSection: GuidesSubSection;
  setGuidesSection: SetState<GuidesSubSection>;
  studioTab: StudioTab;
  setStudioTab: SetState<StudioTab>;
  selectedRoadmapId: string | null;
  setSelectedRoadmapId: SetState<string | null>;
  activeCategorySeries: { id: number; name: string } | null;
  setActiveCategorySeries: SetState<{ id: number; name: string } | null>;
  selectedBossId: string | null;
  setSelectedBossId: SetState<string | null>;
  selectedStuffId: string | null;
  lastLoadedQuest: LiveQuestDetail | null;
  pendingAiPrompt: string | null;
  setPendingAiPrompt: SetState<string | null>;
  setActiveTab: SetState<TabId>;
  navigateTo: (target: TabId | 'beginner' | 'quests' | 'ocre') => void;
  setLiveQuestModal: SetState<{ id: number; dplnSlug?: string } | null>;
  setCreatorWizardOpen: SetState<boolean>;
  setAdaptiveAmbiance: SetState<boolean>;
  handleFollowInHud: (focus: ActiveGuideFocus) => Promise<void>;
  handleTravel: (x: number, y: number, label?: string) => Promise<void>;
  handleModeChange: (mode: OverlayMode) => Promise<void>;
  handleOpenExternal: (url: string) => void;
  handleAskAi: (prompt: string) => void;
}

/** Contenu de la page active (toutes les vues lourdes chargées à la demande). */
export function PageView({
  pageId,
  app,
  updates,
  account,
  dofusWindows,
  refreshDofusWindows,
  lite,
  activeRoadmap,
  guideFocus,
  setGuideFocus,
  guidesSection,
  setGuidesSection,
  studioTab,
  setStudioTab,
  selectedRoadmapId,
  setSelectedRoadmapId,
  activeCategorySeries,
  setActiveCategorySeries,
  selectedBossId,
  setSelectedBossId,
  selectedStuffId,
  lastLoadedQuest,
  pendingAiPrompt,
  setPendingAiPrompt,
  setActiveTab,
  navigateTo,
  setLiveQuestModal,
  setCreatorWizardOpen,
  setAdaptiveAmbiance,
  handleFollowInHud,
  handleTravel,
  handleModeChange,
  handleOpenExternal,
  handleAskAi,
}: PageViewProps) {
  const {
    profiles,
    activeProfile,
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
  } = app;
  const { updateInfo, updateProgress, checkingUpdate, updateCheckMsg, handleCheckUpdates, handleStartUpdateDownload, handleInstallUpdate } = updates;

  return (
    <>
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
      />
    )}

    <React.Suspense fallback={<ViewFallback />}>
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
          onDeleteCustomGuide={deleteCustomGuide}
          onToggleQuest={toggleQuestCompleted}
          onToggleAchievement={toggleAchievement}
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

      {pageId === 'progress' && (
        <ProgressView
          onWanted={() => setActiveTab('wanted')}
          key={activeProfile.id}
          profile={activeProfile}
          update={(patch) => updateProfile(activeProfile.id, patch)}
          boss={(id) => { setSelectedBossId(id); setActiveTab('dungeons'); }}
          toggle={toggleAchievement}
          guide={(id) => {
            setSelectedRoadmapId(id); setActiveCategorySeries(null); setGuideFocus({ kind: 'roadmap', roadmapId: id });
            updateProfile(activeProfile.id, { activeRoadmapId: id }); setGuidesSection('active'); setActiveTab('dofus');
          }}
        />
      )}

      {pageId === 'hunt' && (
        <TreasureHuntView
          onTravel={handleTravel}
          onEnterHud={() => handleModeChange('hud')}
        />
      )}

      {pageId === 'fm' && <ForgemagieView />}

      {pageId === 'wanted' && (
        <WantedJobsView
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
          onDeleteProfile={deleteProfile}
          onOpenUnityCreator={() => setCreatorWizardOpen(true)}
        />
      )}

      {pageId === 'settings' && (
        <SettingsView
          account={account}
          settings={settings}
          profiles={profiles}
          dofusWindows={dofusWindows}
          onUpdateSettings={(patch) => {
            updateSettings(patch);
            if (patch.themePreset || patch.accentColor) {
              setAdaptiveAmbiance(false);
            }
          }}
          onRefreshWindows={refreshDofusWindows}
          appVersion={window.krosmoAPI?.appVersion || '2.15.0'}
          updateInfo={updateInfo}
          updateProgress={updateProgress}
          checkingUpdate={checkingUpdate}
          updateCheckMsg={updateCheckMsg}
          onCheckUpdates={() => handleCheckUpdates(false)}
          onStartUpdateDownload={handleStartUpdateDownload}
          onInstallUpdate={handleInstallUpdate}
        />
      )}
    </React.Suspense>
    </>
  );
}
