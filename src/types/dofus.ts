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

export interface LiveObjective {
  id: number;
  text: string;
  posX?: number;
  posY?: number;
  mapId?: number;
  mapImgUrl?: string;
  items?: { id: number; name: string; qty: number; iconUrl?: string }[];
}

export interface LiveStep {
  id: number;
  name: string;
  description: string;
  optimalLevel: number;
  objectives: LiveObjective[];
  rewards: {
    kamas?: number;
    xp?: number;
    items: { id: number; name: string; qty: number; iconUrl?: string }[];
  };
}

export interface LiveQuestDetail extends LiveQuestSummary {
  startCriterion?: string;
  prerequisiteQuestIds: number[];
  steps: LiveStep[];
}

export type ThemePresetId =
  | 'unity-gold'
  | 'brakmar-crimson'
  | 'amakna-emerald'
  | 'bonta-azure'
  | 'pandala-jade'
  | 'frigost-frost'
  | 'obsidian-rose'
  | 'amber-vulbis'
  | 'jade-pandala'
  | 'ivory-onyx';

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
  aiApiKey: string;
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
  status: 'idle' | 'downloading' | 'ready' | 'error' | 'cancelled';
  percent: number;
  transferredBytes: number;
  totalBytes: number;
  speedBps: number;
  filePath?: string;
  error?: string;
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
  setClickThrough: (flag: boolean) => Promise<boolean>;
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
  openExternal: (url: string) => Promise<boolean>;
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
