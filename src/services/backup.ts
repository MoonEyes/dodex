import { companionKey, isCompanionMemory } from './companion';
import type { AppSettings, CharacterProfile, CustomGuide, OwnedItem, PersonalGoal } from '../types/dofus';
import { ICON_MEMORY_KEY, isLearned } from './iconMemory';
import { withoutApiKey, withoutOracleTarget } from './settingsBackup';

type Check = (v: unknown) => boolean;

const isObject = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const isString = (v: unknown) => typeof v === 'string';
const isBoolean = (v: unknown) => typeof v === 'boolean';
const isNumber = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const between = (min: number, max: number): Check => (v) => isNumber(v) && (v as number) >= min && (v as number) <= max;
const oneOf = (...values: unknown[]): Check => (v) => values.includes(v);
const optional = (ok: Check): Check => (v) => v === undefined || ok(v);
const arrayOf = (ok: Check): Check => (v) => Array.isArray(v) && v.every(ok);
const withFields = (fields: Record<string, Check>): Check => (v) => isObject(v) && Object.entries(fields).every(([k, ok]) => ok(v[k]));
const recordOf = (value: Check, key = /^/): Check => (v) => isObject(v) && Object.entries(v).every(([k, x]) => key.test(k) && value(x));
const isPositive = between(0, Number.MAX_VALUE);
const BY_ID = /^\d+$/;

const isShoppingItem = withFields({
  key: isString, name: isString, qty: (v) => isPositive(v) && v !== 0, sources: arrayOf(isString), checked: isBoolean,
  itemId: optional(isNumber), iconUrl: optional(isString),
});
const isLook = withFields({
  classId: isNumber, gender: oneOf('male', 'female'), faceIndex: optional(isNumber),
  colors: optional(recordOf(isString)),
  // Toutes les pièces sont des numéros, sauf l'aura
  cosmetics: optional((v) => isObject(v) && Object.entries(v).every(([part, id]) => (part === 'auraId' ? isString(id) : isNumber(id)))),
});
const isSpot = withFields({
  x: isNumber, y: isNumber, name: isString, type: isString,
  detail: optional(isString), boss: optional(isString), quest: optional(isNumber), zone: optional(isNumber),
});

type ProfileData = [key: (id: string) => string, ok: Check];
/** Données que connaissait une sauvegarde sans `covers`. Liste figée : ne rien y ajouter. */
const FIRST_PROFILE_DATA: ProfileData[] = [
  [(id) => `dodex_ocre_counts_${id}`, recordOf(between(0, 99), BY_ID)],
  [(id) => `dodex_wanted_captured_${id}`, arrayOf(isString)],
  [(id) => `dodex_shopping_list_${id}`, arrayOf(isShoppingItem)],
  [(id) => `dodex_player_look_${id}`, isLook],
  [(id) => `dodex_dreams_run_${id}`, withFields({ floor: optional(isPositive), reflets: optional(isPositive) })],
  [(id) => `dodex_almanax_bought_${id}`, arrayOf(isString)],
  [(id) => `dodex_char_todos_${id}`, arrayOf(withFields({ id: isNumber, text: isString, done: isBoolean }))],
  [(id) => `dodex_beginner_milestones_${id}`, arrayOf(isString)],
  [(id) => `dodex.models.${id}`, recordOf(isNumber, BY_ID)],
  [(id) => `dodex.atlas.v1.${id}.pins`, arrayOf(isSpot)],
];
/** Données par personnage enregistrées hors du profil, avec la forme que leur écran sait lire. Toute nouvelle donnée à conserver s'ajoute ici. */
const PROFILE_DATA: ProfileData[] = [
  ...FIRST_PROFILE_DATA,
  [companionKey, isCompanionMemory],
];
const dataName = ([key]: ProfileData) => key('');

const isColor: Check = (v) => isString(v) && /^#[0-9a-f]{6}$/i.test(v as string);
/** Réglages connus. Un réglage inconnu ou mal formé est ignoré : celui de ce PC est gardé. */
const SETTINGS: Record<keyof Omit<AppSettings, 'aiApiKeys'>, Check> = {
  themePreset: isString,
  accentColor: isColor,
  secondaryColor: isColor,
  surfaceOpacity: between(0, 1),
  windowOpacity: between(0.25, 1),
  uiScale: between(0.75, 1.35),
  alwaysOnTop: isBoolean,
  autoTravelSend: isBoolean,
  autoTravelConfirm: isBoolean,
  chatOpenKey: oneOf(' ', 'Enter'),
  aiProvider: oneOf('local', 'gemini', 'openai', 'ollama'),
  aiModel: isString,
  ollamaUrl: isString,
};
const readSettings = (raw: unknown): Partial<AppSettings> =>
  Object.fromEntries(Object.entries(withoutApiKey(raw)).filter(([k, v]) => Object.hasOwn(SETTINGS, k) && SETTINGS[k as keyof typeof SETTINGS](v)));

/** Clés de l'état principal, partagées avec useAppState. */
export const STATE_KEYS = {
  profiles: 'krosmoguide_profiles_v1',
  activeProfile: 'krosmoguide_active_profile_v1',
  settings: 'krosmoguide_settings_v1',
  customGuides: 'krosmoguide_custom_guides_v1',
};
const PRICES = 'dodex_hdv_prices_v1';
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
  /** Données par personnage que la sauvegarde connaissait, présentes ou non. */
  covers: string[];
  /** Champs absents ou mal formés de chaque personnage : à la restauration, ceux de ce PC sont gardés. */
  damagedFields: Record<string, string[]>;
  /** Un personnage du fichier est illisible : ceux de ce PC absents de la sauvegarde sont gardés. */
  lostProfile: boolean;
}

const isOwnedItem = (v: unknown) => isObject(v) && typeof v.id === 'number' && isString(v.name);
const isGoal = (v: unknown) =>
  isObject(v) && isString(v.id) && isString(v.title) && isString(v.category) && Array.isArray(v.steps)
  && v.steps.every((s: unknown) => isObject(s) && isString(s.id) && isString(s.text) && typeof s.done === 'boolean');
/** Une quantité illisible redevient « à vérifier », l'objet reste. */
const readOwnedItem = ({ qty, atLeast, iconUrl, ...item }: Record<string, any>) => ({
  ...item,
  ...(isString(iconUrl) ? { iconUrl } : {}),
  ...(isPositive(qty) ? { qty } : {}),
  ...(isPositive(qty) && isBoolean(atLeast) ? { atLeast } : {}),
}) as OwnedItem;
const isBuild = (v: unknown) => isObject(v) && isString(v.id) && isObject(v.items) && Array.isArray(v.dofus);
const isStep = (v: unknown) => isObject(v) && isString(v.id) && isString(v.title);
const isGuide = (v: unknown) =>
  isObject(v) && !!text(v.id) && isString(v.name) && Array.isArray(v.steps) && v.steps.every(isStep);
const text = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const listOf = <T,>(v: unknown, ok: (x: unknown) => boolean): T[] => (Array.isArray(v) ? v.filter(ok) : []) as T[];
const uniqueById = <T extends { id: string }>(list: T[]): T[] => [...new Map(list.map((x) => [x.id, x])).values()];

function dataChecks(profiles: { id: string }[]): Map<string, Check> {
  const checks = new Map<string, Check>([[PRICES, recordOf(isPositive)], [ICON_MEMORY_KEY, arrayOf(isLearned)]]);
  for (const p of profiles) for (const [name, ok] of PROFILE_DATA) checks.set(name(p.id), ok);
  return checks;
}

const isValid = (raw: unknown, ok: Check): raw is string => typeof raw === 'string' && ok(readJson(raw));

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
export function createBackup(profiles: CharacterProfile[], settings: AppSettings, customGuides: CustomGuide[], lostProfile = false) {
  const extras: Record<string, string> = {};
  let partial = false;
  for (const [name, ok] of dataChecks(profiles)) {
    const raw = localStorage.getItem(name);
    if (isValid(raw, ok)) extras[name] = raw;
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
    settings: readSettings(settings),
    customGuides,
    builds: readBuilds().filter((b) => b.isMine),
    extras,
    // Une donnée absente du fichier n'est effacée à la restauration que si le fichier la connaissait
    covers: PROFILE_DATA.map(dataName),
    comfort,
    // Une donnée locale illisible manque au fichier : elle ne doit pas passer pour absente
    ...(partial ? { partial } : {}),
    // Un personnage illisible manque au fichier : la restauration ne doit pas l'effacer ailleurs
    ...(lostProfile ? { lostProfile } : {}),
  };
}

/**
 * Sauvegarde lue directement dans le stockage : elle marche même quand l'interface a planté.
 * Elle passe par `createBackup`, donc sans clé API ni configuration Cloud.
 */
export function createStoredBackup() {
  const raw = localStorage.getItem(STATE_KEYS.profiles);
  const stored = readJson(raw);
  const profiles = readLocalProfiles();
  return createBackup(
    profiles,
    readJson(localStorage.getItem(STATE_KEYS.settings)) as AppSettings,
    listOf<CustomGuide>(readJson(localStorage.getItem(STATE_KEYS.customGuides)), isGuide),
    raw !== null && !(Array.isArray(stored) && stored.length === profiles.length)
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
    ...(ownedItems === undefined ? {} : { ownedItems: listOf<Record<string, any>>(ownedItems, isOwnedItem).map(readOwnedItem) }),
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

/** Absents tant que le joueur n'a ni succès ni œuf. */
const EMPTY_WHEN_ABSENT = ['completedAchievements', 'ownedEggs'];
/** Champs que la lecture a dû corriger ou inventer. Avant la version 3, une absence ne veut rien dire. */
function damagedFieldsOf(raw: Record<string, any>, read: CharacterProfile, version: unknown): string[] {
  const clean = read as unknown as Record<string, unknown>;
  return [...new Set([...Object.keys(raw), ...Object.keys(clean)])].filter((k) => JSON.stringify(raw[k]) !== JSON.stringify(clean[k])
    && !(raw[k] === undefined && EMPTY_WHEN_ABSENT.includes(k) && isNumber(version) && (version as number) >= 3));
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
  const lostProfile = data.lostProfile !== undefined || profiles.length !== data.profiles.length;
  const damagedFields: Record<string, string[]> = {};
  for (const raw of readable) {
    const fields = damagedFieldsOf(raw, readProfile(raw), data.version);
    if (fields.length) damagedFields[raw.id] = [...(damagedFields[raw.id] ?? []), ...fields];
  }

  const extras: Record<string, string> = {};
  let damaged = data.partial !== undefined || lostProfile || Object.keys(damagedFields).length > 0;
  if (isObject(data.extras)) {
    for (const [name, ok] of dataChecks(profiles)) {
      const raw = data.extras[name];
      if (isValid(raw, ok)) extras[name] = raw;
      else if (raw !== undefined) damaged = true;
    }
  }
  return {
    profiles,
    settings: readSettings(data.settings),
    customGuides: uniqueById(listOf<CustomGuide>(data.customGuides, isGuide)),
    builds: uniqueById(
      listOf<Build>(data.builds, (b) => isBuild(b) && isObject(b) && isString(b.name) && isNumber(b.classId))
    ).map((b) => ({ ...b, isMine: true })),
    extras,
    comfort: Object.fromEntries(
      Object.entries(isObject(data.comfort) ? data.comfort : {}).filter(([name, raw]) => isComfort(name, raw, profiles))
    ),
    complete: isNumber(data.version) && data.version >= 3 && isObject(data.extras) && !damaged,
    covers: data.covers === undefined ? FIRST_PROFILE_DATA.map(dataName) : listOf<string>(data.covers, isString),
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
    for (const p of backup.profiles) for (const entry of PROFILE_DATA) if (backup.covers.includes(dataName(entry))) changes.set(entry[0](p.id), null);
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
