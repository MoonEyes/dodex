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
  /** Relevés par l'import automatique depuis la fenêtre du jeu */
  kamas?: number;
  ownedItems?: OwnedItem[];
  goals?: PersonalGoal[];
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
  repeatType?: number;
  steps: LiveStep[];
}

export type HudSizePreset = 'micro' | 'compact' | 'comfort';

export type ActiveGuideFocus =
  | { kind: 'roadmap'; roadmapId: string; questId?: number }
  | { kind: 'category'; categoryId: number; categoryName: string; questId?: number }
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
  aiProvider: 'local' | 'gemini' | 'openai' | 'ollama';
  aiApiKeys: { gemini: string; openai: string };
  aiModel: string;
  ollamaUrl: string;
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
  /** Identifiant Windows de la fenêtre. */
  Handle?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  provider?: string;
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

export interface CaptureLine {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Une pastille verte cochée précède le texte : dans le Dofusdex, la quête ou le succès est fait. */
  ticked?: boolean;
}

/** Une case de banque ou d'inventaire : empreinte de l'icône, miniature et quantité (`null` si illisible). */
export interface CaptureSlot {
  /** Rang original dans la grille, avant retrait des cases vides ou sombres. */
  rank?: number;
  print: number[];
  icon: string;
  qty: number | null;
}

export interface CaptureArea { x0: number; y0: number; x1: number; y1: number }
export interface CaptureGrid {
  area: CaptureArea;
  slots: CaptureSlot[];
  dim: number;
  /** Géométrie du lecteur ; absente sur un ancien IPC, jamais preuve de continuité. */
  columns?: number;
  rows?: number;
  side?: number;
}

export interface CaptureReading {
  status: 'read' | 'unchanged' | 'interrupted' | 'blank' | 'not-found' | 'ambiguous' | 'error';
  lines?: CaptureLine[];
  /** Onglet ouvert du livre de quêtes et bord droit de sa liste ; `null` s'il n'est pas certain. */
  questTab?: { name: 'running' | 'finished' | 'hidden'; right: number } | null;
  /** Grilles d'objets visibles et leur place, dans le même repère que les lignes. Un coffre ouvert en montre deux. `dim` : objets trop sombres pour être vus. */
  grids?: CaptureGrid[];
  /** Cases trop petites pour lire leurs quantités. */
  tooSmall?: boolean;
}

export interface OwnedItem {
  id: number;
  name: string;
  iconUrl?: string;
  /** Absente tant que le joueur ne l'a pas indiquée. */
  qty?: number;
  /** `qty` est un minimum : une pile du même objet n'a pas pu être lue. */
  atLeast?: boolean;
}

export interface PersonalGoal {
  id: string;
  title: string;
  category: string;
  steps: { id: string; text: string; done: boolean }[];
}

export interface KrosmoAPI {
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
  setKeybinds?: (map: Record<string, string>) => Promise<{ failed: string[]; defaults: Record<string, string> }>;
  listDofusWindows: () => Promise<DofusWindowInfo[]>;
  readDofusWindow?: (payload: { title: string; id: number; handle: number; fresh: boolean }) => Promise<CaptureReading>;
  stopDofusReading?: () => Promise<void>;
  travel: (payload: {
    x: number;
    y: number;
    autoSend: boolean;
    preferredTitle?: string;
    autoConfirm?: boolean;
    chatKey?: string;
  }) => Promise<TravelResult>;
  copyText: (text: string) => Promise<boolean>;
  openExternal: (url: string) => Promise<boolean>;
  fetchDplnGuide?: (payload: { questName: string; dplnSlug?: string }) => Promise<DplnQuestGuide | null>;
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
