import type { AppSettings, CharacterProfile, CustomGuide, OwnedItem, PersonalGoal } from '../types/dofus';
import { withoutApiKey, withoutOracleTarget } from './settingsBackup';

type Shape = 'object' | 'strings' | 'objects' | 'lists';

/** Données par personnage enregistrées hors du profil. Toute nouvelle donnée à conserver s'ajoute ici. */
const PROFILE_DATA: [key: (id: string) => string, shape: Shape][] = [
  [(id) => `dodex_ocre_counts_${id}`, 'object'],
  [(id) => `dodex_wanted_captured_${id}`, 'strings'],
  [(id) => `dodex_shopping_list_${id}`, 'objects'],
  [(id) => `dodex_player_look_${id}`, 'object'],
  [(id) => `dodex_dreams_run_${id}`, 'object'],
  [(id) => `dodex_almanax_bought_${id}`, 'strings'],
  [(id) => `dodex_char_todos_${id}`, 'objects'],
  [(id) => `dodex_beginner_milestones_${id}`, 'strings'],
  [(id) => `dodex.models.${id}`, 'object'],
  [(id) => `dodex.atlas.v1.${id}.pins`, 'objects'],
];
/** Clés de l'état principal, partagées avec useAppState. */
export const STATE_KEYS = {
  profiles: 'krosmoguide_profiles_v1',
  activeProfile: 'krosmoguide_active_profile_v1',
  settings: 'krosmoguide_settings_v1',
  customGuides: 'krosmoguide_custom_guides_v1',
};
const PRICES = 'dodex_hdv_prices_v1';
const ICONS = 'dodex_icon_prints_v1';
const BUILDS = 'dodex_community_builds_v1';

const AMBIANCE = 'dodex_adaptive_ambiance';
type Build = { id: string; isMine?: boolean };

export interface Backup {
  profiles: CharacterProfile[];
  settings: Partial<AppSettings>;
  customGuides: CustomGuide[];
  builds: Build[];
  extras: Record<string, string>;
  /** Affichage, bureau et suivi du jour. */
  comfort: Record<string, string>;
  /** Vrai à partir de la version 3 si rien n'est illisible : une donnée absente l'était aussi sur le PC sauvegardé. */
  complete: boolean;
  /** Champs absents ou mal formés de chaque personnage : à la restauration, ceux de ce PC sont gardés. */
  damagedFields: Record<string, string[]>;
  /** Un personnage du fichier est illisible : ceux de ce PC absents de la sauvegarde sont gardés. */
  lostProfile: boolean;
}

const isObject = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const isString = (v: unknown) => typeof v === 'string';
const isOwnedItem = (v: unknown) => isObject(v) && typeof v.id === 'number' && isString(v.name);
const isGoal = (v: unknown) =>
  isObject(v) && isString(v.id) && isString(v.title) && isString(v.category) && Array.isArray(v.steps)
  && v.steps.every((s: unknown) => isObject(s) && isString(s.id) && isString(s.text) && typeof s.done === 'boolean');
const isNumber = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const isBuild = (v: unknown) => isObject(v) && isString(v.id) && isObject(v.items) && Array.isArray(v.dofus);
const isStep = (v: unknown) => isObject(v) && isString(v.id) && isString(v.title);
const isGuide = (v: unknown) =>
  isObject(v) && !!text(v.id) && isString(v.name) && Array.isArray(v.steps) && v.steps.every(isStep);
const text = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const listOf = <T,>(v: unknown, ok: (x: unknown) => boolean): T[] => (Array.isArray(v) ? v.filter(ok) : []) as T[];
const uniqueById = <T extends { id: string }>(list: T[]): T[] => [...new Map(list.map((x) => [x.id, x])).values()];

function dataShapes(profiles: { id: string }[]): Map<string, Shape> {
  const shapes = new Map<string, Shape>([[PRICES, 'object'], [ICONS, 'lists']]);
  for (const p of profiles) for (const [name, shape] of PROFILE_DATA) shapes.set(name(p.id), shape);
  return shapes;
}

function hasShape(raw: unknown, shape: Shape): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const v = JSON.parse(raw);
    if (shape === 'object') return isObject(v);
    return Array.isArray(v) && v.every(shape === 'strings' ? isString : shape === 'lists' ? Array.isArray : isObject);
  } catch {
    return false;
  }
}

function readJson(raw: unknown): unknown {
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

const readBuilds = (): Build[] => listOf<Build>(readJson(localStorage.getItem(BUILDS)), isBuild);

const jsonOf = (ok: (v: unknown) => boolean) => (raw: string) => ok(readJson(raw));
const isFlag = (raw: string) => raw === '0' || raw === '1';
const isEntry = (v: unknown) => isObject(v) && isString(v.id) && isString(v.title);
const isDesk = (v: unknown) => isObject(v) && [v.favorites, v.history].every((l) => Array.isArray(l) && l.every(isEntry));
const DAY = String.raw`\d{4}-\d{2}-\d{2}`;

/** Sans Ctrl, Alt ou Super (ou F1 à F24), un raccourci global prendrait la touche à tous les logiciels, jeu compris. */
const isKeybinds = (v: unknown) => isObject(v)
  && Object.values(v).every((keys) => isString(keys) && /^(((Ctrl|Alt|Shift|Super)\+)*(Ctrl|Alt|Super)\+((Ctrl|Alt|Shift|Super)\+)*[^+]+|(Shift\+)?F\d{1,2})$/.test(keys as string));

/**
 * Confort : affichage, bureau et suivi du jour. Une valeur absente ou abîmée est ignorée,
 * sans rendre la sauvegarde incomplète ni rien effacer sur ce PC.
 */
const COMFORT: [name: RegExp, ok: (raw: string) => boolean][] = [
  [/^(dodex-lite|dodex_sidebar_collapsed|dodex_adaptive_ambiance|dodex_hud_autochain|dodex_hud_fade|dodex_respect_os_motion)$/, isFlag],
  [/^dodex_keybinds$/, jsonOf(isKeybinds)],
  [/^dodex_ui_density$/, (raw) => raw === 'compact' || raw === 'comfort'],
  [/^dodex_hud_size_preset$/, (raw) => raw === 'micro' || raw === 'compact' || raw === 'comfort'],
  [/^dodex_treasure_hunt_v1$/, jsonOf(isObject)],
  [/^dodex_portals_[^_]+$/, jsonOf((v) => Array.isArray(v) && v.every(isObject))],
  [new RegExp(`^dodex_hunts_done_${DAY}$`), (raw) => /^\d{1,4}$/.test(raw)],
];
/** Même chose, mais par personnage : ce qui suit son identifiant dans le nom de la clé. */
const PROFILE_COMFORT: [before: string, after: RegExp, ok: (raw: string) => boolean][] = [
  ['dodex.desk.1.', /^$/, jsonOf(isDesk)],
  ['dodex.desk.1.', /^\.tabs$/, jsonOf((v) => Array.isArray(v) && v.every(isString))],
  ['dodex.desk.1.', /^\.current$/, jsonOf(isString)],
  ['dodex_dailies_', new RegExp(`^_${DAY}$`), jsonOf((v) => Array.isArray(v) && v.every(isString))],
  ['dodex_almanax_', new RegExp(`^_${DAY}$`), isFlag],
];

function isComfort(name: string, raw: unknown, profiles: { id: string }[]): raw is string {
  if (typeof raw !== 'string') return false;
  return COMFORT.some(([pattern, ok]) => pattern.test(name) && ok(raw))
    || profiles.some((p) => PROFILE_COMFORT.some(([before, after, ok]) =>
      name.startsWith(before + p.id) && after.test(name.slice(before.length + p.id.length)) && ok(raw)));
}

/** DODEX 2.11.0 range tout le stockage dans `data` (fichier) ou `extras` (Cloud), guides et builds compris. */
function fromFlatStorage(data: Record<string, any>): Record<string, any> {
  const flat = isObject(data.data) ? data.data : data.extras;
  if (data.version !== 2 || !isObject(flat)) return data;
  return {
    ...data,
    extras: flat,
    comfort: flat,
    customGuides: data.customGuides ?? readJson(flat[STATE_KEYS.customGuides]),
    builds: data.builds ?? listOf<Build>(readJson(flat[BUILDS]), (b) => isObject(b) && b.isMine === true),
  };
}

/** Contenu commun au fichier JSON et au Cloud. Les clés API IA et la configuration Cloud n'y figurent jamais. */
export function createBackup(profiles: CharacterProfile[], settings: AppSettings, customGuides: CustomGuide[]) {
  const extras: Record<string, string> = {};
  let partial = false;
  for (const [name, shape] of dataShapes(profiles)) {
    const raw = localStorage.getItem(name);
    if (hasShape(raw, shape)) extras[name] = raw;
    else if (raw !== null) partial = true;
  }
  const comfort: Record<string, string> = {};
  const today = new Date().toISOString().slice(0, 10);
  for (let i = 0; i < localStorage.length; i++) {
    const name = localStorage.key(i) ?? '';
    const raw = localStorage.getItem(name);
    // Le suivi des jours passés ne sert plus à rien
    const day = new RegExp(`_(${DAY})$`).exec(name)?.[1];
    if ((!day || day === today) && isComfort(name, raw, profiles)) comfort[name] = raw;
  }
  return {
    version: 3,
    profiles,
    settings: withoutApiKey(settings),
    customGuides,
    builds: readBuilds().filter((b) => b.isMine),
    extras,
    comfort,
    // Une donnée locale illisible manque au fichier : elle ne doit pas passer pour absente
    ...(partial ? { partial } : {}),
  };
}

/**
 * Sauvegarde lue directement dans le stockage : elle marche même quand l'interface a planté.
 * Elle passe par `createBackup`, donc sans clé API ni configuration Cloud.
 */
export function createStoredBackup() {
  return createBackup(
    readLocalProfiles(),
    readJson(localStorage.getItem(STATE_KEYS.settings)) as AppSettings,
    listOf<CustomGuide>(readJson(localStorage.getItem(STATE_KEYS.customGuides)), isGuide)
  );
}

export function downloadBackup(backup = createStoredBackup()) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `dodex-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function readProfile(p: Record<string, any>): CharacterProfile {
  const { kamas, ownedItems, goals, ...rest } = p;
  return {
    ...rest,
    ...(isNumber(kamas) ? { kamas } : {}),
    ...(ownedItems === undefined ? {} : { ownedItems: listOf<OwnedItem>(ownedItems, isOwnedItem) }),
    ...(goals === undefined ? {} : { goals: listOf<PersonalGoal>(goals, isGoal) }),
    id: p.id,
    name: p.name,
    classId: isNumber(p.classId) ? p.classId : 8,
    gender: p.gender === 'female' ? 'female' : 'male',
    server: text(p.server),
    level: isNumber(p.level) ? Math.max(1, Math.min(200, p.level)) : 200,
    dofusWindowTitle: text(p.dofusWindowTitle),
    completedQuestIds: listOf<number>(p.completedQuestIds, isNumber),
    completedStepIds: listOf<string>(p.completedStepIds, isString),
    completedAchievements: listOf<string>(p.completedAchievements, isString),
    ownedEggs: listOf<string>(p.ownedEggs, isString),
    pinnedQuestIds: listOf<number>(p.pinnedQuestIds, isNumber),
    activeRoadmapId: text(p.activeRoadmapId, 'dofus-vulbis'),
    notes: text(p.notes),
    createdAt: isNumber(p.createdAt) ? p.createdAt : Date.now(),
  };
}

/** Champs que la lecture a dû corriger ou inventer. */
function damagedFieldsOf(raw: Record<string, any>, read: CharacterProfile): string[] {
  const clean = read as unknown as Record<string, unknown>;
  return [...new Set([...Object.keys(raw), ...Object.keys(clean)])].filter((k) => JSON.stringify(raw[k]) !== JSON.stringify(clean[k]));
}

const readLocalProfiles = (): CharacterProfile[] =>
  listOf<CharacterProfile>(readJson(localStorage.getItem(STATE_KEYS.profiles)), (p) => isObject(p) && !!text(p.id));

/** Lit une sauvegarde, anciennes versions comprises, sans rien enregistrer. `null` si aucun personnage n'est lisible. */
export function parseBackup(file: unknown): Backup | null {
  if (!isObject(file)) return null;
  const data = fromFlatStorage(file);
  const readable = listOf<Record<string, any>>(data.profiles, (p) => isObject(p) && !!text(p.id) && isString(p.name));
  const profiles = uniqueById(readable.map(readProfile));
  if (!profiles.length) return null;
  const lostProfile = profiles.length !== data.profiles.length;
  const damagedFields: Record<string, string[]> = {};
  for (const raw of readable) {
    const fields = damagedFieldsOf(raw, readProfile(raw));
    if (fields.length) damagedFields[raw.id] = [...(damagedFields[raw.id] ?? []), ...fields];
  }

  const extras: Record<string, string> = {};
  let damaged = data.partial !== undefined || lostProfile || Object.keys(damagedFields).length > 0;
  if (isObject(data.extras)) {
    for (const [name, shape] of dataShapes(profiles)) {
      const raw = data.extras[name];
      if (hasShape(raw, shape)) extras[name] = raw;
      else if (raw !== undefined) damaged = true;
    }
  }
  return {
    profiles,
    settings: withoutApiKey(data.settings),
    customGuides: uniqueById(listOf<CustomGuide>(data.customGuides, isGuide)),
    builds: uniqueById(
      listOf<Build>(data.builds, (b) => isBuild(b) && isObject(b) && isString(b.name) && isNumber(b.classId))
    ).map((b) => ({ ...b, isMine: true })),
    extras,
    comfort: Object.fromEntries(
      Object.entries(isObject(data.comfort) ? data.comfort : {}).filter(([name, raw]) => isComfort(name, raw, profiles))
    ),
    complete: isNumber(data.version) && data.version >= 3 && isObject(data.extras) && !damaged,
    damagedFields,
    lostProfile,
  };
}

/** Ajoute les éléments restaurés à ceux déjà présents ; à identifiant égal, la sauvegarde l'emporte. */
export function mergeById<T extends { id: string }>(restored: T[], current: T[]): T[] {
  const ids = new Set(restored.map((x) => x.id));
  return [...restored, ...current.filter((x) => !ids.has(x.id))];
}

/**
 * Enregistre toute la sauvegarde, puis renvoie les personnages, réglages et guides.
 * Recharger la page juste après, sinon l'interface en cours réécrit ses anciennes valeurs.
 * Si le stockage refuse une seule écriture, remet toutes les anciennes valeurs et lève l'erreur.
 */
export function restoreBackup(
  backup: Backup,
  current: { settings: AppSettings; customGuides: CustomGuide[] }
): { profiles: CharacterProfile[]; settings: AppSettings; customGuides: CustomGuide[] } {
  // Les clés API locales restent en place : la sauvegarde n'en contient jamais.
  // Le fournisseur, le modèle et l'adresse de l'Oracle aussi : une sauvegarde ne doit pas y envoyer ces clés.
  const settings = { ...current.settings, ...withoutOracleTarget(backup.settings) };
  const customGuides = mergeById(backup.customGuides, current.customGuides);
  const local = readLocalProfiles();
  const restored = backup.profiles.map((p) => {
    const old = local.find((l) => l.id === p.id) as unknown as Record<string, unknown> | undefined;
    const kept = old ? (backup.damagedFields[p.id] ?? []).filter((k) => old[k] !== undefined) : [];
    return { ...p, ...Object.fromEntries(kept.map((k) => [k, old![k]])) };
  });
  const profiles = backup.lostProfile ? mergeById(restored, local) : restored;

  const changes = new Map<string, string | null>();
  if (backup.complete) {
    for (const p of backup.profiles) for (const [name] of PROFILE_DATA) changes.set(name(p.id), null);
  }
  // Le thème restauré serait aussitôt remplacé par l'ambiance automatique, sauf si le joueur l'avait gardée
  if (backup.settings.themePreset || backup.settings.accentColor) changes.set(AMBIANCE, '0');
  for (const [name, value] of Object.entries({ ...backup.comfort, ...backup.extras })) changes.set(name, value);
  if (backup.builds.length) {
    changes.set(BUILDS, JSON.stringify(mergeById(backup.builds, readBuilds())));
  }
  changes.set(STATE_KEYS.profiles, JSON.stringify(profiles));
  changes.set(STATE_KEYS.activeProfile, backup.profiles[0].id);
  changes.set(STATE_KEYS.settings, JSON.stringify(settings));
  changes.set(STATE_KEYS.customGuides, JSON.stringify(customGuides));

  const previous = [...changes.keys()].map((name) => [name, localStorage.getItem(name)] as const);
  try {
    for (const [name, value] of changes) if (value === null) localStorage.removeItem(name);
    for (const [name, value] of changes) if (value !== null) localStorage.setItem(name, value);
  } catch (err) {
    for (const [name] of previous) localStorage.removeItem(name);
    for (const [name, value] of previous) if (value !== null) localStorage.setItem(name, value);
    throw err;
  }
  return { profiles, settings, customGuides };
}
