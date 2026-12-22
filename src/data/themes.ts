import { AppSettings, ThemePresetId } from '../types/dofus';

export interface ThemePreset {
  id: ThemePresetId;
  name: string;
  subtitle: string;
  accent: string;
  secondary: string;
  bgBase: string;
  bgPanel: string;
  bgElevated: string;
  borderGlow: string;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'unity-gold',
    name: 'OLED Nébuleuse Royale',
    subtitle: 'Obsidienne pure, améthyste velours & orchidée satinée',
    accent: '#A855F7',
    secondary: '#EC4899',
    bgBase: '#040406',
    bgPanel: '#0A0A0F',
    bgElevated: '#12121A',
    borderGlow: 'rgba(168, 85, 247, 0.36)',
  },
  {
    id: 'brakmar-crimson',
    name: 'OLED Braise Impériale',
    subtitle: 'Noir volcanique OLED, cramoisi velours & braise',
    accent: '#E11D48',
    secondary: '#F97316',
    bgBase: '#060304',
    bgPanel: '#0F080A',
    bgElevated: '#180D11',
    borderGlow: 'rgba(225, 29, 72, 0.36)',
  },
  {
    id: 'amakna-emerald',
    name: 'OLED Émeraude Krosmoz',
    subtitle: 'Obsidienne pure, émeraude Dofus & jade lumineux',
    accent: '#10B981',
    secondary: '#84CC16',
    bgBase: '#030604',
    bgPanel: '#080F0B',
    bgElevated: '#101A14',
    borderGlow: 'rgba(16, 185, 129, 0.34)',
  },
  {
    id: 'bonta-azure',
    name: 'OLED Monochrome Titane',
    subtitle: 'Noir pur OLED, titane brossé & argent minimaliste',
    accent: '#71717A',
    secondary: '#E4E6EE',
    bgBase: '#040405',
    bgPanel: '#0A0A0D',
    bgElevated: '#131318',
    borderGlow: 'rgba(228, 230, 238, 0.24)',
  },
  {
    id: 'pandala-jade',
    name: 'OLED Champagne & Noir',
    subtitle: 'Obsidienne pure, or champagne mat & ambre doux',
    accent: '#D4AF6A',
    secondary: '#B48A4E',
    bgBase: '#050506',
    bgPanel: '#0C0B0E',
    bgElevated: '#151419',
    borderGlow: 'rgba(212, 175, 106, 0.3)',
  },
  {
    id: 'frigost-frost',
    name: 'OLED Pourpre & Ambre',
    subtitle: 'Obsidienne profonde, magenta royal & champagne',
    accent: '#C026D3',
    secondary: '#D4AF6A',
    bgBase: '#050407',
    bgPanel: '#0D0912',
    bgElevated: '#16101E',
    borderGlow: 'rgba(192, 38, 211, 0.34)',
  },
  {
    id: 'obsidian-rose',
    name: 'OLED Obsidienne Rose',
    subtitle: 'Noir pur velours, carmin subtil & pétale satiné',
    accent: '#F43F5E',
    secondary: '#FB7185',
    bgBase: '#060405',
    bgPanel: '#10090C',
    bgElevated: '#190F14',
    borderGlow: 'rgba(244, 63, 94, 0.34)',
  },
  {
    id: 'amber-vulbis',
    name: 'OLED Braise Vulbis',
    subtitle: 'Basalte sombre, ambre draconique & or ardent',
    accent: '#F97316',
    secondary: '#FBBF24',
    bgBase: '#060403',
    bgPanel: '#100B08',
    bgElevated: '#1A120C',
    borderGlow: 'rgba(249, 115, 22, 0.34)',
  },
  {
    id: 'jade-pandala',
    name: 'OLED Jade Pandala',
    subtitle: 'Noir bambou OLED, jade impérial & menthe douce',
    accent: '#14B8A6',
    secondary: '#34D399',
    bgBase: '#030606',
    bgPanel: '#081010',
    bgElevated: '#0F1B1B',
    borderGlow: 'rgba(20, 184, 166, 0.34)',
  },
  {
    id: 'ivory-onyx',
    name: 'OLED Ivoire & Onyx',
    subtitle: 'Minimalisme haute précision, ivoire mat & or pâle',
    accent: '#E7E2D8',
    secondary: '#C9A462',
    bgBase: '#050505',
    bgPanel: '#0C0C0D',
    bgElevated: '#151517',
    borderGlow: 'rgba(231, 226, 216, 0.24)',
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  themePreset: 'unity-gold',
  accentColor: '#A855F7',
  secondaryColor: '#EC4899',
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
};

export function getThemePreset(id: ThemePresetId): ThemePreset {
  return THEME_PRESETS.find((t) => t.id === id) || THEME_PRESETS[0];
}
