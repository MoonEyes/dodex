import { useEffect, useLayoutEffect, useState } from 'react';
import { AppSettings, CharacterProfile, CustomGuide } from '../types/dofus';
import { DEFAULT_SETTINGS, getThemePreset } from '../data/themes';
import { readApiKeys } from '../services/apiKeys';
import { STATE_KEYS } from '../services/backup';
import { forgetQuests } from '../services/undo';

const STORAGE_PROFILES = STATE_KEYS.profiles;
const STORAGE_ACTIVE_PROFILE = STATE_KEYS.activeProfile;
const STORAGE_SETTINGS = STATE_KEYS.settings;
const STORAGE_CUSTOM_GUIDES = STATE_KEYS.customGuides;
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
    const preset = getThemePreset(stored.themePreset ?? DEFAULT_SETTINGS.themePreset);
    // Previous installations could pair the default blue with the purple preset.
    const mismatch = stored.themePreset === 'unity-gold' &&
      stored.accentColor === DEFAULT_SETTINGS.accentColor && stored.secondaryColor === DEFAULT_SETTINGS.secondaryColor;
    // L'ancienne clé unique ne doit pas être réenregistrée.
    const { aiApiKey, ...kept } = stored as Partial<AppSettings> & { aiApiKey?: unknown };
    return {
      ...DEFAULT_SETTINGS,
      ...kept,
      aiApiKeys: readApiKeys(stored),
      themePreset: preset.id,
      accentColor: mismatch ? preset.accent : stored.accentColor ?? preset.accent,
      secondaryColor: mismatch ? preset.secondary : stored.secondaryColor ?? preset.secondary,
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

  useLayoutEffect(() => {
    const preset = getThemePreset(settings.themePreset);
    const root = document.documentElement;
    root.style.setProperty('--kg-accent', settings.accentColor);
    root.style.setProperty('--kg-secondary', settings.secondaryColor);
    const custom = settings.accentColor.toLowerCase() !== preset.accent.toLowerCase();
    const [r,g,b] = [1,3,5].map(i => {
      const c = parseInt(settings.accentColor.slice(i,i+2),16)/255;
      return c <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4;
    });
    const luminance = .2126*r + .7152*g + .0722*b;
    const foreground = luminance > .18 ? '#08080c' : '#ffffff';
    root.style.setProperty('--kg-highlight', custom ? 'color-mix(in srgb,var(--kg-accent) 25%,white)' : preset.highlight);
    root.style.setProperty('--kg-on-accent', custom ? foreground : preset.onAccent);
    if (custom && luminance < .15) root.style.setProperty('--kg-bright','color-mix(in srgb,var(--kg-accent) 35%,white)');
    else root.style.removeProperty('--kg-bright');
    root.style.setProperty('--kg-bg-base', preset.bgBase);
    root.style.setProperty('--kg-bg-panel', preset.bgPanel);
    root.style.setProperty('--kg-bg-elevated', preset.bgElevated);
    root.style.setProperty('--kg-surface-alpha', String(settings.surfaceOpacity));
    root.style.setProperty('--kg-scale', String(settings.uiScale));

  }, [settings]);

  useEffect(() => {
    localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(settings));
    if (window.krosmoAPI) {
      window.krosmoAPI.setOpacity(settings.windowOpacity);
      window.krosmoAPI.setAlwaysOnTop(settings.alwaysOnTop);
      window.krosmoAPI.setZoom?.(settings.uiScale);
    }
  }, [settings]);

  useEffect(() => {
    localStorage.setItem(STORAGE_CUSTOM_GUIDES, JSON.stringify(customGuides));
  }, [customGuides]);

  // Le HUD est une deuxième fenêtre : on reprend les changements faits dans l'autre fenêtre.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (!e.newValue) return;
      try {
        if (e.key === STORAGE_PROFILES) {
          const next = JSON.parse(e.newValue) as CharacterProfile[];
          if (next.length > 0) setProfiles(next);
        } else if (e.key === STORAGE_ACTIVE_PROFILE) {
          setActiveProfileId(e.newValue);
        } else if (e.key === STORAGE_SETTINGS) {
          setSettings((prev) => ({ ...prev, ...(JSON.parse(e.newValue!) as Partial<AppSettings>) }));
        } else if (e.key === STORAGE_CUSTOM_GUIDES) {
          setCustomGuides(JSON.parse(e.newValue) as CustomGuide[]);
        }
      } catch {
        // Valeur illisible : on garde l'état courant.
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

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
    forgetQuests(activeProfile.id, [questId]);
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
    forgetQuests(activeProfile.id, questIds);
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
    setCustomGuides,
    setProfiles,
  };
}
