import { useEffect, useState } from 'react';
import { AppSettings, CharacterProfile, CustomGuide } from '../types/dofus';
import { DEFAULT_SETTINGS, getThemePreset } from '../data/themes';

const STORAGE_PROFILES = 'krosmoguide_profiles_v1';
const STORAGE_ACTIVE_PROFILE = 'krosmoguide_active_profile_v1';
const STORAGE_SETTINGS = 'krosmoguide_settings_v1';
const STORAGE_CUSTOM_GUIDES = 'krosmoguide_custom_guides_v1';
const STORAGE_ONBOARDING = 'dodex_onboarding_completed_v1';

const DEFAULT_PROFILES: CharacterProfile[] = [
  {
    id: 'profile-main-1',
    name: 'Aventurier',
    classId: 8, // Iop
    gender: 'male',
    server: 'Dakal',
    level: 200,
    dofusWindowTitle: '',
    completedQuestIds: [],
    completedStepIds: [],
    pinnedQuestIds: [],
    activeRoadmapId: 'dofus-vulbis',
    notes: '',
    createdAt: Date.now(),
  },
];

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function useAppState() {
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean>(() => {
    if (localStorage.getItem(STORAGE_ONBOARDING) === '1') return false;
    const raw = localStorage.getItem(STORAGE_PROFILES);
    if (!raw) return true;
    try {
      const parsed = JSON.parse(raw) as CharacterProfile[];
      if (!Array.isArray(parsed) || parsed.length === 0) return true;
      // Also trigger welcome creator if the user never customized the default placeholder profile
      if (parsed.length === 1 && parsed[0].id === 'profile-main-1' && parsed[0].name === 'Aventurier') {
        return true;
      }
      return false;
    } catch {
      return true;
    }
  });

  const completeOnboarding = () => {
    localStorage.setItem(STORAGE_ONBOARDING, '1');
    setNeedsOnboarding(false);
  };

  const [profiles, setProfiles] = useState<CharacterProfile[]>(() => {
    const loaded = loadJson<CharacterProfile[]>(STORAGE_PROFILES, DEFAULT_PROFILES);
    return loaded.length > 0 ? loaded : DEFAULT_PROFILES;
  });

  const [activeProfileId, setActiveProfileId] = useState<string>(() => {
    const saved = localStorage.getItem(STORAGE_ACTIVE_PROFILE);
    return saved || DEFAULT_PROFILES[0].id;
  });

  const [settings, setSettings] = useState<AppSettings>(() => {
    const stored = loadJson<Partial<AppSettings>>(STORAGE_SETTINGS, {});
    // Auto-migrate to the new flagship OLED Nébuleuse Royale palette once
    const migratedFlag = localStorage.getItem('dodex_theme_nebula_v2');
    if (!migratedFlag) {
      localStorage.setItem('dodex_theme_nebula_v2', '1');
      return {
        ...DEFAULT_SETTINGS,
        ...stored,
        themePreset: 'unity-gold',
        accentColor: DEFAULT_SETTINGS.accentColor,
        secondaryColor: DEFAULT_SETTINGS.secondaryColor,
      };
    }
    return {
      ...DEFAULT_SETTINGS,
      ...stored,
    };
  });

  const [customGuides, setCustomGuides] = useState<CustomGuide[]>(() =>
    loadJson<CustomGuide[]>(STORAGE_CUSTOM_GUIDES, [])
  );

  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) || profiles[0];

  useEffect(() => {
    localStorage.setItem(STORAGE_PROFILES, JSON.stringify(profiles));
  }, [profiles]);

  useEffect(() => {
    localStorage.setItem(STORAGE_ACTIVE_PROFILE, activeProfile.id);
  }, [activeProfile.id]);

  useEffect(() => {
    localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(settings));
    const preset = getThemePreset(settings.themePreset);
    const root = document.documentElement;
    root.style.setProperty('--kg-accent', settings.accentColor);
    root.style.setProperty('--kg-secondary', settings.secondaryColor);
    root.style.setProperty('--kg-highlight', preset.highlight);
    root.style.setProperty('--kg-on-accent', preset.onAccent);
    root.style.setProperty('--kg-bg-base', preset.bgBase);
    root.style.setProperty('--kg-bg-panel', preset.bgPanel);
    root.style.setProperty('--kg-bg-elevated', preset.bgElevated);
    root.style.setProperty('--kg-surface-alpha', String(settings.surfaceOpacity));
    root.style.setProperty('--kg-scale', String(settings.uiScale));

    if (window.krosmoAPI) {
      window.krosmoAPI.setOpacity(settings.windowOpacity);
      window.krosmoAPI.setAlwaysOnTop(settings.alwaysOnTop);
      window.krosmoAPI.setZoom?.(settings.uiScale);
    }
  }, [settings]);

  useEffect(() => {
    localStorage.setItem(STORAGE_CUSTOM_GUIDES, JSON.stringify(customGuides));
  }, [customGuides]);

  const updateProfile = (id: string, patch: Partial<CharacterProfile>) => {
    setProfiles((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const createProfile = (input: Omit<CharacterProfile, 'id' | 'createdAt' | 'completedQuestIds' | 'completedStepIds' | 'pinnedQuestIds'>) => {
    const newProfile: CharacterProfile = {
      ...input,
      id: `profile-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      completedQuestIds: [],
      completedStepIds: [],
      pinnedQuestIds: [],
      createdAt: Date.now(),
    };
    setProfiles((prev) => [...prev, newProfile]);
    setActiveProfileId(newProfile.id);
    return newProfile;
  };

  const deleteProfile = (id: string) => {
    setProfiles((prev) => {
      if (prev.length <= 1) return prev;
      const filtered = prev.filter((p) => p.id !== id);
      if (activeProfileId === id) {
        setActiveProfileId(filtered[0].id);
      }
      return filtered;
    });
  };

  const toggleQuestCompleted = (questId: number) => {
    setProfiles((prev) =>
      prev.map((p) => {
        if (p.id !== activeProfile.id) return p;
        const exists = p.completedQuestIds.includes(questId);
        const next = exists
          ? p.completedQuestIds.filter((id) => id !== questId)
          : [...p.completedQuestIds, questId];
        return { ...p, completedQuestIds: next };
      })
    );
  };

  const setQuestsCompleted = (questIds: number[], completed: boolean) => {
    const idSet = new Set(questIds);
    setProfiles((prev) =>
      prev.map((p) => {
        if (p.id !== activeProfile.id) return p;
        const next = completed
          ? Array.from(new Set([...p.completedQuestIds, ...questIds]))
          : p.completedQuestIds.filter((id) => !idSet.has(id));
        return { ...p, completedQuestIds: next };
      })
    );
  };

  const toggleStepCompleted = (stepId: string) => {
    setProfiles((prev) =>
      prev.map((p) => {
        if (p.id !== activeProfile.id) return p;
        const exists = p.completedStepIds.includes(stepId);
        const next = exists
          ? p.completedStepIds.filter((id) => id !== stepId)
          : [...p.completedStepIds, stepId];
        return { ...p, completedStepIds: next };
      })
    );
  };

  const setStepsCompleted = (stepIds: string[], completed: boolean) => {
    const idSet = new Set(stepIds);
    setProfiles((prev) =>
      prev.map((p) => {
        if (p.id !== activeProfile.id) return p;
        const next = completed
          ? Array.from(new Set([...p.completedStepIds, ...stepIds]))
          : p.completedStepIds.filter((id) => !idSet.has(id));
        return { ...p, completedStepIds: next };
      })
    );
  };

  const togglePinnedQuest = (questId: number) => {
    const list = activeProfile.pinnedQuestIds;
    const exists = list.includes(questId);
    const next = exists ? list.filter((id) => id !== questId) : [...list, questId];
    updateProfile(activeProfile.id, { pinnedQuestIds: next });
  };

  const toggleAchievement = (achId: string) => {
    const list = activeProfile.completedAchievements || [];
    const exists = list.includes(achId);
    const next = exists ? list.filter((id) => id !== achId) : [...list, achId];
    updateProfile(activeProfile.id, { completedAchievements: next });
  };

  const updateSettings = (patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const addCustomGuide = (guide: Omit<CustomGuide, 'id' | 'createdAt'>) => {
    const created: CustomGuide = {
      ...guide,
      id: `guide-${Date.now()}`,
      createdAt: Date.now(),
    };
    setCustomGuides((prev) => [created, ...prev]);
    return created;
  };

  const deleteCustomGuide = (id: string) => {
    setCustomGuides((prev) => prev.filter((g) => g.id !== id));
  };

  return {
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
    setProfiles,
  };
}
