import React from 'react';
import type { TabId } from '../../app/types';
import type { useAppState } from '../../hooks/useAppState';
import type { useAppUpdates } from '../../hooks/useAppUpdates';
import type { ActiveGuideFocus, DofusRoadmap, DofusWindowInfo, LiveQuestDetail, OverlayMode } from '../../types/dofus';
import type { Spot } from '../atlasTerrain';
import { HubView } from '../HubView';
import { GuidesHubView, GuidesSubSection } from '../GuidesHubView';
import { DungeonsView } from '../DungeonsView';
import { StuffsView, type StudioTab } from '../StuffsView';
import { TreasureHuntView } from '../TreasureHuntView';
import { OcreTrackerView } from '../OcreTrackerView';
import { AiAssistantView } from '../AiAssistantView';
import { ProfilesView } from '../ProfilesView';
import { SettingsView } from '../SettingsView';
import { WantedJobsView } from '../WantedJobsView';
import { DreamsView } from '../DreamsView';
import { restoreBackup } from '../../services/backup';

const WorldAtlas = React.lazy(() => import('../WorldAtlas'));
const ProgressView = React.lazy(() => import('../ProgressView'));

type AppState = ReturnType<typeof useAppState>;
type Updates = ReturnType<typeof useAppUpdates>;
type SetState<T> = React.Dispatch<React.SetStateAction<T>>;

export interface PageViewProps {
  pageId: TabId;
  app: AppState;
  updates: Updates;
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
  mapTarget: Spot | undefined;
  setMapTarget: SetState<Spot | undefined>;
  lastLoadedQuest: LiveQuestDetail | null;
  pendingAiPrompt: string | null;
  setPendingAiPrompt: SetState<string | null>;
  setActiveTab: SetState<TabId>;
  navigateTo: (target: TabId | 'beginner' | 'quests') => void;
  setLiveQuestModal: SetState<{ id: number; dplnSlug?: string } | null>;
  setCreatorWizardOpen: SetState<boolean>;
  setAdaptiveAmbiance: SetState<boolean>;
  handleFollowInHud: (focus: ActiveGuideFocus) => Promise<void>;
  handleTravel: (x: number, y: number, label?: string) => Promise<void>;
  handleModeChange: (mode: OverlayMode) => Promise<void>;
  handleOpenExternal: (url: string) => void;
  handleAskAi: (prompt: string) => void;
  /** Coche ou décoche une quête, puis propose de cocher celles d'avant. */
  onToggleQuest: (questId: number) => void;
  /** Demande confirmation avant d'effacer un personnage ou un guide perso. */
  onAskDelete: (target: { kind: 'profile' | 'guide'; id: string }) => void;
  onImportFromGame?: () => void;
}

/** Contenu de la page active (une des 13 rubriques). */
export function PageView({
  pageId,
  app,
  updates,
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
  mapTarget,
  setMapTarget,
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
  onToggleQuest,
  onAskDelete,
  onImportFromGame,
}: PageViewProps) {
  const {
    profiles,
    activeProfile,
    setActiveProfileId,
    updateProfile,
    createProfile,
    setQuestsCompleted,
    toggleStepCompleted,
    setStepsCompleted,
    togglePinnedQuest,
    toggleAchievement,
    settings,
    updateSettings,
    customGuides,
    addCustomGuide,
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
        onToggleQuest={onToggleQuest}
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
        onDeleteCustomGuide={(id) => onAskDelete({ kind: 'guide', id })}
        onToggleQuest={onToggleQuest}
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
        onDeleteProfile={(id) => onAskDelete({ kind: 'profile', id })}
        onOpenUnityCreator={() => setCreatorWizardOpen(true)}
        onImportFromGame={onImportFromGame}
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
          const { profiles: restored } = restoreBackup(backup, { settings, customGuides });
          sessionStorage.setItem('dodex-restored', String(restored.length));
        }}
        appVersion={window.krosmoAPI?.appVersion || '2.12.1'}
        updateInfo={updateInfo}
        updateProgress={updateProgress}
        checkingUpdate={checkingUpdate}
        updateCheckMsg={updateCheckMsg}
        onCheckUpdates={() => handleCheckUpdates(false)}
        onStartUpdateDownload={handleStartUpdateDownload}
        onInstallUpdate={handleInstallUpdate}
      />
    )}
    </>
  );
}
