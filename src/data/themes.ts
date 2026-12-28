import { AppSettings, ThemePresetId } from '../types/dofus';

export interface ThemePreset {
  id: ThemePresetId;
  name: string;
  subtitle: string;
  /** Primary signature hue */
  accent: string;
  /** Harmonious companion hue for aurora gradients & rim light */
  secondary: string;
  /** Crisp luminous specular highlight hue */
  highlight: string;
  /** Calibrated high-contrast foreground text on solid accent pills/CTAs */
  onAccent: '#ffffff' | '#08080c';
  bgBase: string;
  bgPanel: string;
  bgElevated: string;
  borderGlow: string;
}

/**
 * 10 bespoke, cinema-graded Pitch-Black OLED color directions.
 * Every palette pairs true ultra-dark obsidian surfaces with a handcrafted
 * tri-tone (accent -> secondary -> highlight) jewel harmony and calibrated contrast.
 */
export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'noir-pur',
    name: 'Aurore Boréale',
    subtitle: 'Noir pur #000, saphir électrique, cyan glacé & brume iris',
    accent: '#5B6CFF',
    secondary: '#3CE3E8',
    highlight: '#C7D2FE',
    onAccent: '#ffffff',
    bgBase: '#000000',
    bgPanel: '#06070B',
    bgElevated: '#0D0F18',
    borderGlow: 'rgba(91, 108, 255, 0.38)',
  },
  {
    id: 'pandala-jade',
    name: 'Éclipse Dorée',
    subtitle: 'Noir horloger #000, or 24K brossé, cuivre chaud & champagne',
    accent: '#ECC46A',
    secondary: '#D48244',
    highlight: '#FFF4D4',
    onAccent: '#08080c',
    bgBase: '#000000',
    bgPanel: '#070605',
    bgElevated: '#110E0B',
    borderGlow: 'rgba(236, 196, 106, 0.40)',
  },
  {
    id: 'eclipse-or-violet',
    name: 'Éclipse Or Violet',
    subtitle: 'Noir horloger #000, or brossé, violet améthyste & lilas nacré',
    accent: '#ECC46A',
    secondary: '#A855F7',
    highlight: '#F3E8FF',
    onAccent: '#08080c',
    bgBase: '#000000',
    bgPanel: '#08060c',
    bgElevated: '#120d1b',
    borderGlow: 'rgba(196, 148, 220, 0.42)',
  },
  {
    id: 'unity-gold',
    name: 'Nébuleuse',
    subtitle: 'Obsidienne pure, violet royal, orchidée magenta & cristal',
    accent: '#8B5CF6',
    secondary: '#E056FD',
    highlight: '#E9D5FF',
    onAccent: '#ffffff',
    bgBase: '#010103',
    bgPanel: '#07060B',
    bgElevated: '#100E19',
    borderGlow: 'rgba(139, 92, 246, 0.40)',
  },
  {
    id: 'brakmar-crimson',
    name: 'Arcane Rubis',
    subtitle: 'Noir charbon, rubis écarlate, corail ardent & or rose',
    accent: '#F43662',
    secondary: '#FF8547',
    highlight: '#FFD0DC',
    onAccent: '#ffffff',
    bgBase: '#020102',
    bgPanel: '#090608',
    bgElevated: '#130C10',
    borderGlow: 'rgba(244, 54, 98, 0.38)',
  },
  {
    id: 'xelorium-chrono',
    name: 'Prisme Polaire',
    subtitle: 'Noir profond, menthe boréale & violet cosmique iridescent',
    accent: '#2EE6B8',
    secondary: '#8B6BFF',
    highlight: '#C6FFF0',
    onAccent: '#08080c',
    bgBase: '#010203',
    bgPanel: '#06080C',
    bgElevated: '#0D1119',
    borderGlow: 'rgba(46, 230, 184, 0.36)',
  },
  {
    id: 'amakna-emerald',
    name: 'Émeraude',
    subtitle: 'Noir OLED, émeraude Dofus intense & jade lumineux',
    accent: '#18C98F',
    secondary: '#6EE7B7',
    highlight: '#D1FAE5',
    onAccent: '#08080c',
    bgBase: '#010202',
    bgPanel: '#060A08',
    bgElevated: '#0C1411',
    borderGlow: 'rgba(24, 201, 143, 0.36)',
  },
  {
    id: 'amber-vulbis',
    name: 'Flamme Vulbis',
    subtitle: 'Basalte noir, magma solaire, or liquide & braise rubis',
    accent: '#FF6B35',
    secondary: '#FFC145',
    highlight: '#FFE4B5',
    onAccent: '#08080c',
    bgBase: '#020101',
    bgPanel: '#090705',
    bgElevated: '#130F0B',
    borderGlow: 'rgba(255, 107, 53, 0.38)',
  },
  {
    id: 'frigost-glacier',
    name: 'Glacier Azur',
    subtitle: 'Noir polaire, azur cristallin, pervenche & givre diamant',
    accent: '#3FA7FF',
    secondary: '#7C8CFF',
    highlight: '#D8EEFF',
    onAccent: '#08080c',
    bgBase: '#010204',
    bgPanel: '#06080E',
    bgElevated: '#0D121D',
    borderGlow: 'rgba(63, 167, 255, 0.38)',
  },
  {
    id: 'jade-pandala',
    name: 'Sakura Nocturne',
    subtitle: 'Encre de nuit, soie cerisier, pêche dorée & pétale clair',
    accent: '#FF5E99',
    secondary: '#FFB085',
    highlight: '#FFD9E8',
    onAccent: '#08080c',
    bgBase: '#020102',
    bgPanel: '#090609',
    bgElevated: '#130D13',
    borderGlow: 'rgba(255, 94, 153, 0.36)',
  },
  {
    id: 'obsidian-rose',
    name: 'Carbone Platine',
    subtitle: 'Noir Leica #000, platine chaud brossé & titane pur',
    accent: '#EDEAE4',
    secondary: '#9E9A92',
    highlight: '#FFFFFF',
    onAccent: '#08080c',
    bgBase: '#000000',
    bgPanel: '#060607',
    bgElevated: '#0F0F12',
    borderGlow: 'rgba(237, 234, 228, 0.28)',
  },
];

// Backward-compatible fallback map for previously saved theme IDs
const LEGACY_THEME_MAP: Partial<Record<ThemePresetId, ThemePresetId>> = {
  'bonta-azure': 'obsidian-rose',
  'ivory-onyx': 'obsidian-rose',
  'sufokia-abyss': 'frigost-glacier',
  'frigost-frost': 'unity-gold',
  'saharach-mirage': 'amber-vulbis',
  'sram-shadow': 'unity-gold',
  'enutrosor-gold': 'pandala-jade',
  'ecaflipus-neon': 'brakmar-crimson',
  'midnight-slate': 'frigost-glacier',
};

export const DEFAULT_SETTINGS: AppSettings = {
  themePreset: 'noir-pur',
  accentColor: '#5B6CFF',
  secondaryColor: '#3CE3E8',
  surfaceOpacity: 1,
  windowOpacity: 0.99,
  uiScale: 1.0,
  alwaysOnTop: true,
  autoTravelSend: true,
  autoTravelConfirm: true,
  chatOpenKey: ' ',
  aiProvider: 'local',
  aiApiKey: '',
  aiModel: 'gemini-2.5-flash',
  ollamaUrl: 'http://localhost:11434',
  minimizeToTray: false,
  discordRpcEnabled: false,
};

export function getThemePreset(id: ThemePresetId): ThemePreset {
  const mappedId = LEGACY_THEME_MAP[id] || id;
  return THEME_PRESETS.find((t) => t.id === mappedId) || THEME_PRESETS[0];
}
