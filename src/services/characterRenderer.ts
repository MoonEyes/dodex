export interface CharacterColors {
  skin: string;
  hair: string;
  outfit1: string;
  outfit2: string;
  details: string;
}

interface BreedLookSpec {
  maleBody: number;
  maleHead: number;
  femaleBody: number;
  femaleHead: number;
  defaultColors: CharacterColors;
  supported: boolean;
}

const BREED_LOOKS: Record<number, BreedLookSpec> = {
  1: { maleBody: 10, maleHead: 2012, femaleBody: 11, femaleHead: 2020, supported: true, defaultColors: { skin: '#ffd27c', hair: '#6c4f2d', outfit1: '#a46f37', outfit2: '#53705e', details: '#e6b84c' } },
  2: { maleBody: 20, maleHead: 2028, femaleBody: 21, femaleHead: 2036, supported: true, defaultColors: { skin: '#9ec5e6', hair: '#f4f4f8', outfit1: '#2e5d8c', outfit2: '#1f3652', details: '#63b3ed' } },
  3: { maleBody: 30, maleHead: 2044, femaleBody: 31, femaleHead: 2052, supported: true, defaultColors: { skin: '#f3bc5e', hair: '#f5f2e6', outfit1: '#af6216', outfit2: '#5c91a2', details: '#e8b931' } },
  4: { maleBody: 40, maleHead: 2060, femaleBody: 41, femaleHead: 2068, supported: true, defaultColors: { skin: '#e8e4d8', hair: '#1d1c26', outfit1: '#2f2947', outfit2: '#6b46c1', details: '#a78bfa' } },
  5: { maleBody: 50, maleHead: 2076, femaleBody: 51, femaleHead: 2084, supported: true, defaultColors: { skin: '#d8c3a5', hair: '#1e3a5f', outfit1: '#254a7a', outfit2: '#e2c07d', details: '#60a5fa' } },
  6: { maleBody: 60, maleHead: 2092, femaleBody: 61, femaleHead: 2100, supported: true, defaultColors: { skin: '#f5e1c0', hair: '#d1713c', outfit1: '#b83227', outfit2: '#2a838a', details: '#f6ad55' } },
  7: { maleBody: 70, maleHead: 2108, femaleBody: 71, femaleHead: 2116, supported: true, defaultColors: { skin: '#ffd9b3', hair: '#f472b6', outfit1: '#fff5f7', outfit2: '#db2777', details: '#fbcfe8' } },
  8: { maleBody: 80, maleHead: 2124, femaleBody: 81, femaleHead: 2132, supported: true, defaultColors: { skin: '#f2c191', hair: '#e86f18', outfit1: '#f0ece1', outfit2: '#c53030', details: '#1f6f8b' } },
  9: { maleBody: 90, maleHead: 2140, femaleBody: 91, femaleHead: 2148, supported: true, defaultColors: { skin: '#f7c98e', hair: '#d97706', outfit1: '#2f855a', outfit2: '#22543d', details: '#9ae6b4' } },
  10: { maleBody: 100, maleHead: 2156, femaleBody: 101, femaleHead: 2164, supported: true, defaultColors: { skin: '#d69e6c', hair: '#1f7a4c', outfit1: '#38a169', outfit2: '#744210', details: '#68d391' } },
  11: { maleBody: 110, maleHead: 2172, femaleBody: 111, femaleHead: 2180, supported: true, defaultColors: { skin: '#d9d0c1', hair: '#1a202c', outfit1: '#9b2c2c', outfit2: '#2d3748', details: '#f56565' } },
  12: { maleBody: 120, maleHead: 2188, femaleBody: 121, femaleHead: 2196, supported: true, defaultColors: { skin: '#f7fafc', hair: '#1a202c', outfit1: '#2b6cb0', outfit2: '#1a365d', details: '#63b3ed' } },
  13: { maleBody: 1405, maleHead: 2208, femaleBody: 1407, femaleHead: 2212, supported: true, defaultColors: { skin: '#e8b27c', hair: '#272e21', outfit1: '#342d1b', outfit2: '#b7791f', details: '#f6e05e' } },
  14: { maleBody: 1437, maleHead: 2224, femaleBody: 1438, femaleHead: 2228, supported: true, defaultColors: { skin: '#f5c78a', hair: '#4a3623', outfit1: '#dc2931', outfit2: '#1c5150', details: '#e8e4d3' } },
  15: { maleBody: 1663, maleHead: 2238, femaleBody: 1664, femaleHead: 2245, supported: true, defaultColors: { skin: '#e2b887', hair: '#5a432c', outfit1: '#285e61', outfit2: '#c05621', details: '#4fd1c5' } },
  16: { maleBody: 3179, maleHead: 3185, femaleBody: 3180, femaleHead: 3194, supported: true, defaultColors: { skin: '#f0cfa8', hair: '#1e3a5f', outfit1: '#edf2f7', outfit2: '#00a3c4', details: '#63b3ed' } },
  17: { maleBody: 3285, maleHead: 3292, femaleBody: 3286, femaleHead: 3297, supported: true, defaultColors: { skin: '#f5d2ac', hair: '#2c3e50', outfit1: '#f7fafc', outfit2: '#b7791f', details: '#ecc94b' } },
  18: { maleBody: 3498, maleHead: 3508, femaleBody: 3499, femaleHead: 3513, supported: true, defaultColors: { skin: '#c48a52', hair: '#4a2c15', outfit1: '#744210', outfit2: '#2d3748', details: '#ed8936' } },
  20: { maleBody: 3221, maleHead: 3104, femaleBody: 3633, femaleHead: 3115, supported: true, defaultColors: { skin: '#f4c7b3', hair: '#854c14', outfit1: '#65494b', outfit2: '#c12d30', details: '#a0aec0' } },
  21: { maleBody: 6245, maleHead: 0, femaleBody: 6246, femaleHead: 0, supported: false, defaultColors: { skin: '#f5d0c5', hair: '#ec4899', outfit1: '#4c1d95', outfit2: '#be185d', details: '#f472b6' } },
};

// Verified real in-game visual skins for equipped Hats, Cloaks & Shields
const ITEM_SKIN_MAP: Record<number, number> = {
  // Hats
  13641: 1460, // Coiffe de Padgref
  21235: 1963, // Corne de Torkélonia
  22190: 1312, // Heaume de Guerre
  19982: 1277, // Casque Volkorne
  11707: 1061, // Coiffe de Tengu Givrefoux
  11571: 1276, // Coiffe du Royalmouth
  2531: 1070,  // Caracoiffe
  // Cloaks
  20362: 1461, // Noblesse de Jahash Jurgen
  17577: 1964, // Cape de la Dame du Hasard
  21230: 1433, // Carapace de Torkélonia
  17583: 1305, // Cape du Valet Veinard
  11708: 1069, // Cape de Tengu Givrefoux
  8472: 1102,  // Cape Usée du Chêne Mou
  967: 170,    // Cape Fulgurante
  // Shields
  18700: 1045, // Quatre-feuilles
  22191: 4155, // Forteresse de Guerre
  18718: 63,   // Bouclier du Cycloïde
  18715: 56,   // Bouclier du Stalak
  18670: 52,   // Bouclier du Captain Amakna
};

const FALLBACK_HAT_SKINS = [1460, 1963, 1312, 1277, 1061, 1276, 1070, 1283];
const FALLBACK_CLOAK_SKINS = [1461, 1964, 1433, 1305, 1069, 1102, 170];
const FALLBACK_SHIELD_SKINS = [1045, 4155, 63, 56, 52];

function toHexString(str: string): string {
  let hex = '';
  for (let i = 0; i < str.length; i++) {
    hex += str.charCodeAt(i).toString(16).padStart(2, '0');
  }
  return hex;
}

export function getDefaultClassColors(classId: number): CharacterColors {
  return (BREED_LOOKS[classId] || BREED_LOOKS[8]).defaultColors;
}

export function isRendererSupported(classId: number): boolean {
  return Boolean((BREED_LOOKS[classId] || BREED_LOOKS[8]).supported);
}

export function resolveVisualSkin(itemId: number | undefined, kind: 'hat' | 'cloak' | 'shield'): number | null {
  if (!itemId || itemId <= 0) return null;
  if (ITEM_SKIN_MAP[itemId]) return ITEM_SKIN_MAP[itemId];
  const pool = kind === 'hat' ? FALLBACK_HAT_SKINS : kind === 'cloak' ? FALLBACK_CLOAK_SKINS : FALLBACK_SHIELD_SKINS;
  return pool[itemId % pool.length];
}

export const CHARACTER_COLOR_PRESETS: { name: string; colors: CharacterColors }[] = [
  { name: 'Or & Obsidienne', colors: { skin: '#f3c597', hair: '#e5a93c', outfit1: '#1c202c', outfit2: '#c58a24', details: '#fde68a' } },
  { name: 'Bonta Azur', colors: { skin: '#f5cfa8', hair: '#e2e8f0', outfit1: '#f8fafc', outfit2: '#1d4ed8', details: '#60a5fa' } },
  { name: 'Brâkmar Sang', colors: { skin: '#d9c7bc', hair: '#18181b', outfit1: '#18181b', outfit2: '#991b1b', details: '#ef4444' } },
  { name: 'Pandala Jade', colors: { skin: '#f2c9a0', hair: '#0f172a', outfit1: '#064e3b', outfit2: '#10b981', details: '#a7f3d0' } },
  { name: 'Frigost Givre', colors: { skin: '#e8d8cc', hair: '#bae6fd', outfit1: '#1e293b', outfit2: '#0284c7', details: '#7dd3fc' } },
];

export function buildCharacterRenderUrl(params: {
  classId: number;
  gender: 'male' | 'female';
  faceIndex?: number; // 0..7 official faces
  direction?: number; // 0..7 (1 = front-right, 3 = front-left, 5 = back-left, 7 = back-right)
  colors?: CharacterColors;
  hatItemId?: number;
  cloakItemId?: number;
  shieldItemId?: number;
  showHat?: boolean;
  showCloak?: boolean;
  showShield?: boolean;
  size?: number;
}): string | null {
  const spec = BREED_LOOKS[params.classId] || BREED_LOOKS[8];
  if (!spec.supported) return null;

  const body = params.gender === 'male' ? spec.maleBody : spec.femaleBody;
  const baseHead = params.gender === 'male' ? spec.maleHead : spec.femaleHead;
  const faceOffset = ((params.faceIndex ?? 0) % 8 + 8) % 8;
  const head = baseHead > 0 ? baseHead + faceOffset : 0;
  const skins: number[] = [body];
  if (head > 0) skins.push(head);

  if (params.showHat !== false) {
    const hatSkin = resolveVisualSkin(params.hatItemId, 'hat');
    if (hatSkin) skins.push(hatSkin);
  }
  if (params.showCloak !== false) {
    const cloakSkin = resolveVisualSkin(params.cloakItemId, 'cloak');
    if (cloakSkin) skins.push(cloakSkin);
  }
  if (params.showShield !== false) {
    const shieldSkin = resolveVisualSkin(params.shieldItemId, 'shield');
    if (shieldSkin) skins.push(shieldSkin);
  }

  const c = params.colors || spec.defaultColors;
  const cleanHex = (h: string) => (h.startsWith('#') ? h : `#${h}`);
  const colorStr = `1=${cleanHex(c.skin)},2=${cleanHex(c.hair)},3=${cleanHex(c.outfit1)},4=${cleanHex(c.outfit2)},5=${cleanHex(c.details)}`;

  const look = `{1|${skins.join(',')}|${colorStr}|140}`;
  const hex = toHexString(look);
  const dir = ((params.direction ?? 1) % 8 + 8) % 8;
  const sz = params.size ?? 400;

  return `https://renderer.dofusdb.fr/look/${hex}/full/${dir}/${sz}_${sz}.png`;
}
