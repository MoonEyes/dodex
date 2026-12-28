import type { PrereqGroup } from '../utils/questCriterion';

export interface DofusClass {
  id: number;
  name: string;
  title: string;
  roles: string[];
  color: string;
  symbolUrl: string;
  unityAvatarUrl: string;
  maleHeadUrl: string;
  femaleHeadUrl: string;
}

export interface Coord {
  x: number;
  y: number;
  label?: string;
  world?: string;
}

export interface GuideStep {
  id: string;
  title: string;
  description: string;
  coords?: Coord[];
  itemsNeeded?: { name: string; qty: number; iconUrl?: string }[];
  combatTip?: string;
  proTip?: string;
  npcName?: string;
  mapId?: number;
  mapImgUrl?: string;
}

export interface RoadmapQuest {
  id: string;
  dofusdbId: number;
  name: string;
  level: number;
  zone: string;
  estimatedMinutes: number;
  prerequisites?: string[];
  combatDifficulty?: 'Facile' | 'Moyen' | 'Difficile' | 'Tactique' | 'Donjon';
  dplnSlug?: string;
  summary: string;
  itemsToPrepare?: { name: string; qty: number; iconUrl?: string }[];
  steps: GuideStep[];
}

export interface RoadmapPhase {
  id: string;
  title: string;
  subtitle: string;
  optimizationTip?: string;
  quests: RoadmapQuest[];
}

export interface DofusRoadmap {
  id: string;
  name: string;
  subtitle: string;
  category: 'Primordial' | 'Majeur' | 'Secondaire' | 'Endgame';
  level: number;
  difficulty: 1 | 2 | 3 | 4 | 5;
  estimatedHours: string;
  iconUrl: string;
  bannerAccent: string;
  bonusText: string;
  prerequisites: string[];
  globalOptimizationTips: string[];
  verifiedSources: { name: string; url: string }[];
  phases: RoadmapPhase[];
}

export interface CharacterProfile {
  ownedEggs?: string[];
  displayBadge?: string;
  goalBadge?: string;
  id: string;
  name: string;
  classId: number;
  gender: 'male' | 'female';
  server: string;
  level: number;
  dofusWindowTitle: string;
  completedQuestIds: number[];
  completedStepIds: string[];
  completedAchievements?: string[];
  pinnedQuestIds: number[];
  activeRoadmapId: string;
  notes: string;
  createdAt: number;
}

export interface DofusCategory {
  id: number;
  name: string;
}

export interface LiveQuestSummary {
  id: number;
  name: string;
  categoryId: number;
  levelMin: number;
  levelMax: number;
  isDungeonQuest?: boolean;
  isPartyQuest?: boolean;
}

export type QuestActionKind =
  | 'talk'
  | 'travel'
  | 'fight'
  | 'dungeon'
  | 'bring_item'
  | 'craft'
  | 'interact'
  | 'discover'
  | 'escort'
  | 'other';

export interface LiveObjective {
  id: number;
  text: string;
  actionKind?: QuestActionKind;
  posX?: number;
  posY?: number;
  mapId?: number;
  mapImgUrl?: string;
  subAreaName?: string;
  npcName?: string;
  monsterNames?: string[];
  dungeonId?: number;
  dungeonName?: string;
  dialogHint?: string;
  extraCoords?: Coord[];
  items?: { id: number; name: string; qty: number; iconUrl?: string }[];
}

export interface LiveStep {
  id: number;
  name: string;
  description: string;
  dialogText?: string;
  optimalLevel: number;
  objectives: LiveObjective[];
  rewards: {
    kamas?: number;
    xp?: number;
    items: { id: number; name: string; qty: number; iconUrl?: string }[];
  };
}

export interface LiveQuestDetail extends LiveQuestSummary {
  categoryName?: string;
  startCriterion?: string;
  prerequisiteQuestIds: number[];
  prerequisiteQuests?: LiveQuestSummary[];
  /** Toutes nécessaires ; dans chacune, une seule quête suffit. */
  prerequisiteGroups?: PrereqGroup[];
  repeatType?: number;
  steps: LiveStep[];
}

export type HudSizePreset = 'micro' | 'compact' | 'comfort';

export type GuideProvider = 'ganymede' | 'tougli' | 'dodex';

export type ActiveGuideFocus =
  | { kind: 'roadmap'; roadmapId: string; questId?: number }
  | { kind: 'category'; categoryId: number; categoryName: string; questId?: number }
  | { kind: 'ganymede'; guideId: number; guideName?: string; stepIndex?: number }
  | { kind: 'tougli'; slug: string; title?: string; questId?: number }
  | { kind: 'custom'; customGuideId: string };

export type ThemePresetId =
  | 'noir-pur'
  | 'unity-gold'
  | 'brakmar-crimson'
  | 'amakna-emerald'
  | 'bonta-azure'
  | 'pandala-jade'
  | 'eclipse-or-violet'
  | 'frigost-frost'
  | 'obsidian-rose'
  | 'amber-vulbis'
  | 'jade-pandala'
  | 'ivory-onyx'
  | 'sufokia-abyss'
  | 'xelorium-chrono'
  | 'saharach-mirage'
  | 'sram-shadow'
  | 'enutrosor-gold'
  | 'ecaflipus-neon'
  | 'frigost-glacier'
  | 'midnight-slate';

export type OverlayMode = 'expanded' | 'hud';

export interface AppSettings {
  themePreset: ThemePresetId;
  accentColor: string;
  secondaryColor: string;
  surfaceOpacity: number;
  windowOpacity: number;
  uiScale: number;
  alwaysOnTop: boolean;
  autoTravelSend: boolean;
  autoTravelConfirm: boolean;
  chatOpenKey: ' ' | 'Enter';
  aiProvider: 'local' | 'chatgpt' | 'gemini' | 'openai' | 'ollama';
  aiApiKey: string;
  aiModel: string;
  ollamaUrl: string;
  minimizeToTray?: boolean;
  discordRpcEnabled?: boolean;
}

export interface TravelResult {
  status: 'sent' | 'dofus_not_found' | 'clipboard_only';
  command: string;
  targetWindow: string | null;
  error?: string;
}

export interface DofusWindowInfo {
  Id: number;
  ProcessName: string;
  MainWindowTitle: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  provider?: string;
  /** Réponse en erreur ou arrêtée : elle n'est pas renvoyée à l'IA. */
  failed?: boolean;
  code?: string;
  /** Pages d'où viennent les faits cités. */
  sources?: { label: string; url: string }[];
}

export interface CustomGuide {
  id: string;
  name: string;
  author: string;
  description: string;
  steps: GuideStep[];
  createdAt: number;
}

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  updateMode?: 'delta' | 'installer';
  releaseName: string;
  releaseNotes: string;
  releaseUrl: string;
  publishedAt: string;
  downloadUrl: string;
  assetName: string;
  assetSize: number;
}

export interface UpdateProgress {
  status: 'idle' | 'downloading' | 'ready' | 'error' | 'cancelled' | 'installing';
  percent: number;
  transferredBytes: number;
  totalBytes: number;
  speedBps: number;
  filePath?: string;
  error?: string;
}

export interface DplnHintImage {
  url: string;
  alt?: string;
}

export interface DplnWalkthroughStep {
  index: number;
  title: string;
  detail: string;
  coords: Coord[];
  dialogs: string[];
  combatNotes: string[];
  section?: string;
  images: DplnHintImage[];
  isCombat: boolean;
  kind: QuestActionKind;
}

/** Mécanique et stratégie d'un donjon, lues sur sa page Dofus pour les Noobs. */
export interface DungeonGuide {
  url: string;
  access?: string;
  sections: { kind: 'boss' | 'spells' | 'principle' | 'strategy' | 'success'; title: string; lines: string[] }[];
}

export interface DplnQuestGuide {
  url: string;
  slug: string;
  title: string;
  startPos?: Coord;
  prereqsText?: string;
  rewardsText?: string;
  prepLines: string[];
  steps: DplnWalkthroughStep[];
  totalImages: number;
}

export interface AiStatus {
  chatgpt: {
    connected: boolean;
    planEnabled: boolean;
    email: string;
    accounts: { clientId: string; email: string; active: boolean; signedIn: boolean }[];
    welcomePending: boolean;
  };
  keys: { openai: boolean; gemini: boolean };
}

export interface AiModel {
  id: string;
  label: string;
}

export type AiResult<T> = { ok: true; data: T } | { ok: false; code: string; error: string; partial?: string };

export interface AiChatRequest {
  requestId: string;
  provider: AppSettings['aiProvider'];
  model: string;
  instructions: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  ollamaUrl?: string;
}

export interface LocalAiStatus {
  supported: boolean;
  installed: boolean;
  model: string;
  totalBytes: number;
  progress: { step: 'engine' | 'model' | 'verify' | 'prepare'; received: number } | null;
  /** Un téléchargement commencé attend d'être repris. */
  paused: boolean;
  running: boolean;
  error: string;
}

/** Les clés et les jetons restent dans le processus principal : la page ne les relit jamais. */
export interface AiBridge {
  status: () => Promise<AiResult<AiStatus>>;
  signIn: (options?: { another?: boolean; consent?: boolean }) => Promise<AiResult<AiStatus>>;
  cancelSignIn: () => Promise<AiResult<void>>;
  signOut: () => Promise<AiResult<{ revoked: boolean; status: AiStatus }>>;
  useAccount: (clientId: string) => Promise<AiResult<AiStatus>>;
  ackWelcome: () => Promise<AiResult<AiStatus>>;
  setKey: (provider: 'openai' | 'gemini', key: string) => Promise<AiResult<AiStatus>>;
  models: (query: { provider: AppSettings['aiProvider']; ollamaUrl?: string }) => Promise<AiResult<AiModel[]>>;
  chat: (request: AiChatRequest) => Promise<AiResult<{ text: string; model: string }>>;
  cancel: (requestId: string) => Promise<AiResult<void>>;
  onDelta: (cb: (delta: { requestId: string; text: string }) => void) => () => void;
  /** IA gratuite installée en un clic et lancée par DODEX sur ce PC. */
  local: {
    status: () => Promise<AiResult<LocalAiStatus>>;
    install: () => Promise<AiResult<LocalAiStatus>>;
    cancel: () => Promise<AiResult<LocalAiStatus>>;
    remove: () => Promise<AiResult<LocalAiStatus>>;
    onChange: (cb: (status: LocalAiStatus) => void) => () => void;
  };
}

export interface AccountStatus {
  /** Faux tant que le projet Supabase officiel n'est pas renseigné dans electron/account-config.json. */
  configured: boolean;
  connected: boolean;
  userId: string;
  name: string;
}

export interface AccountSave {
  revision: string;
  updated_at: string;
  /** Vide si ce PC a déjà cette version. */
  data: { version: 1; data: Record<string, string> } | null;
}

/** Compte Discord : les jetons restent dans le processus principal. */
export interface AccountBridge {
  status: () => Promise<AiResult<AccountStatus>>;
  signIn: () => Promise<AiResult<AccountStatus>>;
  cancelSignIn: () => Promise<AiResult<void>>;
  signOut: () => Promise<AiResult<AccountStatus>>;
  deleteAccount: () => Promise<AiResult<AccountStatus>>;
  load: (known: string | null) => Promise<AiResult<AccountSave | null>>;
  store: (payload: { data: AccountSave['data']; expected: string | null }) => Promise<
    AiResult<{ ok: true; revision: string; updated_at: string } | { ok: false }>
  >;
}

export interface KrosmoAPI {
  ai?: AiBridge;
  account?: AccountBridge;
  isElectron: boolean;
  appVersion?: string;
  unityAssetsBaseUrl?: string;
  minimize: () => Promise<void>;
  toggleMaximize?: () => Promise<boolean>;
  isMaximized?: () => Promise<boolean>;
  close: () => Promise<void>;
  hide: () => Promise<void>;
  setAlwaysOnTop: (flag: boolean) => Promise<boolean>;
  setOpacity: (val: number) => Promise<number>;
  setZoom: (val: number) => Promise<number>;
  setMode: (mode: OverlayMode) => Promise<OverlayMode>;
  setHudSizePreset?: (preset: HudSizePreset) => Promise<HudSizePreset>;
  snapHudEdge?: (edge: 'left' | 'right') => Promise<void>;
  setClickThrough: (flag: boolean) => Promise<boolean>;
  setRespectReducedMotion?: (flag: boolean) => Promise<boolean>;
  setMinimizeToTray?: (flag: boolean) => Promise<boolean>;
  setDiscordRpcEnabled?: (flag: boolean) => Promise<{ enabled: boolean; connected: boolean }>;
  setDiscordActivity?: (payload: { details: string; state: string } | null) => Promise<boolean>;
  getDiscordRpcStatus?: () => Promise<{ enabled: boolean; connected: boolean }>;
  setKeybinds?: (map: Record<string, string>) => Promise<{ failed: string[]; defaults: Record<string, string> }>;
  listDofusWindows: () => Promise<DofusWindowInfo[]>;
  travel: (payload: {
    x: number;
    y: number;
    autoSend: boolean;
    preferredTitle?: string;
    autoConfirm?: boolean;
    chatKey?: string;
  }) => Promise<TravelResult>;
  copyText: (text: string) => Promise<boolean>;
  readClipboardText?: () => Promise<string>;
  openExternal: (url: string) => Promise<boolean>;
  fetchDplnGuide?: (payload: { questName: string; dplnSlug?: string }) => Promise<DplnQuestGuide | null>;
  fetchDungeonGuide?: (page: string) => Promise<DungeonGuide | null>;
  fetchTougliList?: () => Promise<unknown>;
  fetchTougliGuide?: (slug: string) => Promise<unknown>;
  onHudShortcut?: (cb: (action: 'prev' | 'next' | 'validate' | 'copy' | 'hint') => void) => () => void;
  openHintBubble?: (payload: {
    images: DplnHintImage[];
    index?: number;
    title: string;
    coords?: Coord[];
    accent?: string;
    secondary?: string;
  }) => Promise<boolean>;
  closeHintBubble?: () => Promise<boolean>;
  checkForUpdates?: () => Promise<{ ok: boolean; info?: UpdateInfo; error?: string }>;
  downloadUpdate?: (payload: { downloadUrl: string; assetName: string }) => Promise<{ ok: boolean; filePath?: string; error?: string }>;
  cancelUpdateDownload?: () => Promise<boolean>;
  installUpdate?: (filePath: string) => Promise<{ ok: boolean; error?: string }>;
  onUpdateProgress?: (cb: (progress: UpdateProgress) => void) => () => void;
  onModeChanged: (cb: (mode: OverlayMode) => void) => () => void;
  onLockChanged: (cb: (locked: boolean) => void) => () => void;
  onMaximizeChanged?: (cb: (maximized: boolean) => void) => () => void;
}

declare global {
  interface Window {
    krosmoAPI?: KrosmoAPI;
  }
}
