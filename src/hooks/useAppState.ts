import { useEffect, useLayoutEffect, useMemo, useRef, useState, type SetStateAction } from 'react';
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

// L'évènement storage n'est pas émis dans la fenêtre qui écrit. Les autres
// instances de ce hook relisent le disque après une écriture locale réussie.
// Aucun abonné ne réécrit le snapshot reçu.
const profileListeners = new Set<() => void>();
function notifyProfileListeners(): void {
  for (const listener of [...profileListeners]) {
    try { listener(); } catch { /* La persistance a déjà réussi. */ }
  }
}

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


/** Un geste vise un profil nommé. Les champs construits depuis l'écran (p. ex.
 * ses objectifs) peuvent appliquer une intention à la version relue du profil. */
export type ProfilePatch = Partial<CharacterProfile> | ((profile: CharacterProfile) => Partial<CharacterProfile> | null);
type ProfilesRead =
  | { kind: 'valid'; raw: string; profiles: CharacterProfile[] }
  | { kind: 'absent' }
  | { kind: 'invalid' };
const object = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string';
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const texts = (v: unknown): boolean => Array.isArray(v) && v.every(text);
const numbers = (v: unknown): boolean => Array.isArray(v) && v.every(finite);
const optional = (v: unknown, check: (v: unknown) => boolean): boolean => v === undefined || check(v);
const identified = (v: unknown): v is Record<string, unknown> & { id: string } =>
  object(v) && text(v.id) && v.id.length > 0;
const uniqueIds = (v: { id: string }[]): boolean => new Set(v.map(x => x.id)).size === v.length;
const goalsValid = (v: unknown): boolean => Array.isArray(v) && v.every(g =>
  identified(g) && text(g.title) && text(g.category) && Array.isArray(g.steps)
  && g.steps.every(s => identified(s) && text(s.text) && typeof s.done === 'boolean')
  && uniqueIds(g.steps)) && uniqueIds(v);
const itemsValid = (v: unknown): boolean => Array.isArray(v) && v.every(i =>
  object(i) && finite(i.id) && text(i.name) && optional(i.qty, finite)
  && optional(i.atLeast, x => typeof x === 'boolean') && optional(i.iconUrl, text));

/** Le disque est partagé entre fenêtres. Ne pas "réparer" une valeur illisible
 * en la remplaçant par l'écran précédent, ni filtrer des lignes invalides. */
function parseProfiles(raw: string): CharacterProfile[] | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value) || !value.length || !value.every(p =>
      identified(p) && text(p.name) && finite(p.classId) && (p.gender === 'male' || p.gender === 'female')
      && text(p.server) && finite(p.level) && optional(p.dofusWindowTitle, text)
      && numbers(p.completedQuestIds) && texts(p.completedStepIds) && numbers(p.pinnedQuestIds)
      && text(p.activeRoadmapId) && text(p.notes) && finite(p.createdAt)
      && optional(p.completedAchievements, texts) && optional(p.ownedEggs, texts)
      && optional(p.goals, goalsValid) && optional(p.ownedItems, itemsValid)
      && optional(p.kamas, finite)) || !uniqueIds(value)) return null;
    return value as CharacterProfile[];
  } catch { return null; }
}
function readProfiles(): ProfilesRead {
  try {
    const raw = localStorage.getItem(STORAGE_PROFILES);
    if (raw === null) return { kind: 'absent' };
    const profiles = parseProfiles(raw);
    return profiles ? { kind: 'valid', raw, profiles } : { kind: 'invalid' };
  } catch { return { kind: 'invalid' }; }
}
function readActiveId(): string | null {
  try { return localStorage.getItem(STORAGE_ACTIVE_PROFILE); } catch { return null; }
}
const desiredId = <T>(list: T[], id: T, wanted: boolean): T[] =>
  wanted ? (list.includes(id) ? list : [...list, id]) : (list.includes(id) ? list.filter(x => x !== id) : list);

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

  const [initialProfiles] = useState(readProfiles);
  const [profiles, showProfiles] = useState<CharacterProfile[]>(() =>
    initialProfiles.kind === 'valid' ? initialProfiles.profiles : DEFAULT_PROFILES);
  const [activeProfileId, showActiveProfileId] = useState<string>(() => readActiveId() || DEFAULT_PROFILES[0].id);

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

  // Une réception de storage ne persiste RIEN : elle peut être plus ancienne
  // que la valeur effectivement sur disque. Initialisation seule, si la clé
  // était absente et l'est toujours (un JSON invalide ne doit pas être écrasé).
  useEffect(() => {
    const fresh = readProfiles();
    if (fresh.kind === 'valid') showProfiles(fresh.profiles);
    else if (fresh.kind === 'absent' && initialProfiles.kind === 'absent') {
      try { localStorage.setItem(STORAGE_PROFILES, JSON.stringify(DEFAULT_PROFILES)); notifyProfileListeners(); } catch {}
    }
  }, []);
  const selectionEpoch = useMemo(() => Symbol(activeProfile.id), [activeProfile.id]);
  const committedActive = useRef<symbol | null>(null);
  useLayoutEffect(() => {
    committedActive.current = selectionEpoch;
    return () => { committedActive.current = null; };
  }, [selectionEpoch]);

  const refreshProfilesAndSelection = () => {
    const current = readProfiles();
    if (current.kind !== 'valid') return;
    showProfiles(current.profiles);
    showActiveProfileId(readActiveId() ?? current.profiles[0].id);
  };
  useLayoutEffect(() => {
    profileListeners.add(refreshProfilesAndSelection);
    // Fermer aussi la fenêtre entre lecture initiale et commit.
    refreshProfilesAndSelection();
    return () => { profileListeners.delete(refreshProfilesAndSelection); };
  }, []);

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
      try {
        if (e.key === STORAGE_PROFILES || e.key === STORAGE_ACTIVE_PROFILE) {
          refreshProfilesAndSelection();
        } else if (e.key === STORAGE_SETTINGS && e.newValue) {
          setSettings((prev) => ({ ...prev, ...(JSON.parse(e.newValue!) as Partial<AppSettings>) }));
        } else if (e.key === STORAGE_CUSTOM_GUIDES && e.newValue) {
          setCustomGuides(JSON.parse(e.newValue) as CustomGuide[]);
        }
      } catch {
        // Valeur illisible : on garde l'état courant.
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);


  /** La lecture et l'écriture se font dans le geste, hors fonction de rendu
   * React (pas de réexécution de persistance en StrictMode). Les intentions
   * successives d'une fenêtre partent de la dernière valeur valide. Il ne
   * s'agit pas d'un verrou atomique pour deux fenêtres simultanées. */
  const mutateProfiles = (change: (current: CharacterProfile[]) => CharacterProfile[] | null, onValidatedWriteAttempt?: () => void): boolean => {
    const current = readProfiles();
    if (current.kind !== 'valid') return false;
    const before = JSON.stringify(current.profiles);
    try {
      const next = change(current.profiles);
      if (!next) { showProfiles(parseProfiles(before)!); return false; }
      const raw = JSON.stringify(next);
      const verified = parseProfiles(raw);
      if (!verified) { showProfiles(parseProfiles(before)!); return false; }
      if (raw !== before) {
        // Le prochain état est valide et différent ; l'écriture peut encore être refusée.
        onValidatedWriteAttempt?.();
        localStorage.setItem(STORAGE_PROFILES, raw);
        notifyProfileListeners();
      }
      showProfiles(verified);
      return true;
    } catch {
      showProfiles(parseProfiles(before)!);
      return false;
    }
  };

  const setActiveProfileId = (id: string): boolean => {
    const current = readProfiles();
    if (current.kind !== 'valid') return false;
    showProfiles(current.profiles);
    if (!current.profiles.some(p => p.id === id)) return false;
    try {
      if (readActiveId() !== id) {
        localStorage.setItem(STORAGE_ACTIVE_PROFILE, id);
        notifyProfileListeners();
      }
      showActiveProfileId(id);
      return true;
    } catch { return false; }
  };

  // Le setter historique n'a pas d'appelant interne. Un remplacement littéral
  // est refusé si son point de départ affiché n'est plus celui du disque.
  const setProfiles = (value: SetStateAction<CharacterProfile[]>): boolean =>
    mutateProfiles(current => {
      if (typeof value !== 'function' && JSON.stringify(current) !== JSON.stringify(profiles)) return null;
      const next = typeof value === 'function' ? value(current) : value;
      return Array.isArray(next) && next.length && next.every(identified) && uniqueIds(next) ? next : null;
    });

  const mutateNamedProfile = (id: string, patch: ProfilePatch, onValidatedWriteAttempt?: () => void): boolean =>
    mutateProfiles(current => {
      const profile = current.find(p => p.id === id);
      if (!profile) return null;
      const intent = typeof patch === 'function' ? patch(profile) : patch;
      if (!intent) return null;
      return current.map(p => p.id === id ? { ...p, ...intent, id: p.id } : p);
    }, onValidatedWriteAttempt);

  const updateProfile = (id: string, patch: ProfilePatch): boolean => mutateNamedProfile(id, patch);

  const createProfile = (input: Omit<CharacterProfile, 'id' | 'createdAt' | 'completedQuestIds' | 'completedStepIds' | 'pinnedQuestIds'>): CharacterProfile | null => {
    const newProfile: CharacterProfile = {
      ...input,
      id: 'profile-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      completedQuestIds: [],
      completedStepIds: [],
      pinnedQuestIds: [],
      createdAt: Date.now(),
    };
    if (!mutateProfiles(current => current.some(p => p.id === newProfile.id) ? null : [...current, newProfile])) return null;
    setActiveProfileId(newProfile.id);
    return newProfile;
  };

  const deleteProfile = (id: string): boolean => {
    let fallback: string | null = null;
    if (!mutateProfiles(current => {
      if (current.length <= 1 || !current.some(p => p.id === id)) return null;
      const filtered = current.filter(p => p.id !== id);
      fallback = filtered[0].id;
      return filtered;
    })) return false;
    const selected = readActiveId();
    if (selected === null || selected === id) { if (fallback) setActiveProfileId(fallback); }
    else showActiveProfileId(selected);
    return true;
  };

  const activeStillDisplayed = () => committedActive.current === selectionEpoch;
  const setQuestsCompleted = (questIds: number[], completed: boolean) => {
    if (!activeStillDisplayed()) return;
    let changed: number[] = [];
    let attempted = false;
    const ids = [...new Set(questIds)];
    mutateNamedProfile(activeProfile.id, p => {
      changed = ids.filter(id => p.completedQuestIds.includes(id) !== completed);
      const next = changed.reduce((list, id) => desiredId(list, id, completed), p.completedQuestIds);
      return { completedQuestIds: next };
    }, () => { attempted = true; });
    // Même si le stockage a refusé la retouche, ne plus proposer un ancien
    // « Annuler » sur les quêtes que le joueur vient réellement de viser.
    // Un profil disparu/invalide, un ancien geste ou un état déjà conforme
    // n'atteignent jamais la tentative validée.
    if (attempted && changed.length) forgetQuests(activeProfile.id, changed);
  };

  const toggleQuestCompleted = (questId: number) =>
    setQuestsCompleted([questId], !activeProfile.completedQuestIds.includes(questId));

  const setStepsCompleted = (stepIds: string[], completed: boolean) => {
    if (!activeStillDisplayed()) return;
    updateProfile(activeProfile.id, p => ({
      completedStepIds: [...new Set(stepIds)].reduce((list, id) => desiredId(list, id, completed), p.completedStepIds),
    }));
  };

  const toggleStepCompleted = (stepId: string) =>
    setStepsCompleted([stepId], !activeProfile.completedStepIds.includes(stepId));

  const togglePinnedQuest = (questId: number) => {
    if (!activeStillDisplayed()) return;
    const wanted = !activeProfile.pinnedQuestIds.includes(questId);
    updateProfile(activeProfile.id, p => ({ pinnedQuestIds: desiredId(p.pinnedQuestIds, questId, wanted) }));
  };

  const toggleAchievement = (achId: string) => {
    if (!activeStillDisplayed()) return;
    const wanted = !(activeProfile.completedAchievements ?? []).includes(achId);
    updateProfile(activeProfile.id, p => ({ completedAchievements: desiredId(p.completedAchievements ?? [], achId, wanted) }));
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
