import { EquipmentSlot, StuffItem } from '../data/metaStuffs';
import unityCosmeticsRaw from '../data/unityCosmetics.json';
import { UnityCosmeticItem } from '../components/CosmeticShowroom';

interface CosmeticsCatalog {
  hat?: UnityCosmeticItem[];
  cape?: UnityCosmeticItem[];
  shield?: UnityCosmeticItem[];
  weapon?: UnityCosmeticItem[];
  pet?: UnityCosmeticItem[];
  mount?: UnityCosmeticItem[];
}

const CATALOG = unityCosmeticsRaw as CosmeticsCatalog;

// Prefer colorable (Caméléon) Unity skins so build gear seamlessly harmonizes with player colors
function getPool(cat: 'hat' | 'cape' | 'shield' | 'weapon'): UnityCosmeticItem[] {
  const all = CATALOG[cat] || [];
  const colorable = all.filter((x) => x.colorable);
  return colorable.length >= 24 ? colorable : all;
}

const HAT_POOL = getPool('hat');
const CAPE_POOL = getPool('cape');
const SHIELD_POOL = getPool('shield');
const WEAPON_POOL = getPool('weapon');

function pickDeterministicSkin(pool: UnityCosmeticItem[], itemId: number, salt: number): number {
  if (!pool.length || !itemId) return 0;
  // Stable hash so every unique Dofus item consistently maps to its own distinct Unity skin
  let h = (itemId * 2654435761 + salt * 40503) >>> 0;
  h = ((h ^ (h >>> 16)) * 0x45d9f3b) >>> 0;
  const idx = h % pool.length;
  return pool[idx]?.skinId || 0;
}

export interface BuildUnityPreviewResult {
  extraSkins: number[];
  projectedSlots: Array<{
    slot: EquipmentSlot;
    itemName: string;
    iconUrl: string;
    skinId: number;
  }>;
  companion: {
    name: string;
    iconUrl: string;
  } | null;
}

/**
 * Resolves the active equipment build (Meta Opti, Meta Low-Cost, or Custom Creator)
 * into real, verified offline Dofus 3 Unity WebGL skins (Coiffe, Cape, Bouclier, Arme)
 * plus the equipped Familier/Montilier badge.
 */
export function resolveBuildUnityPreview(
  getSlotItem: (slot: EquipmentSlot) => StuffItem | undefined,
  getLiveIcon?: (dofusdbId: number, fallback: string) => string
): BuildUnityPreviewResult {
  const projectedSlots: BuildUnityPreviewResult['projectedSlots'] = [];
  const extraSkins: number[] = [];

  const slotMappings: Array<{
    slot: EquipmentSlot;
    pool: UnityCosmeticItem[];
    salt: number;
  }> = [
    { slot: 'Coiffe', pool: HAT_POOL, salt: 17 },
    { slot: 'Cape', pool: CAPE_POOL, salt: 31 },
    { slot: 'Bouclier', pool: SHIELD_POOL, salt: 53 },
    { slot: 'Arme', pool: WEAPON_POOL, salt: 79 },
  ];

  for (const { slot, pool, salt } of slotMappings) {
    const item = getSlotItem(slot);
    if (!item) continue;
    const skinId = pickDeterministicSkin(pool, item.dofusdbId, salt);
    if (skinId > 0) {
      extraSkins.push(skinId);
      projectedSlots.push({
        slot,
        itemName: item.name,
        iconUrl: getLiveIcon ? getLiveIcon(item.dofusdbId, item.iconUrl) : item.iconUrl,
        skinId,
      });
    }
  }

  const petItem = getSlotItem('Familier');
  const companion = petItem
    ? {
        name: petItem.name,
        iconUrl: getLiveIcon ? getLiveIcon(petItem.dofusdbId, petItem.iconUrl) : petItem.iconUrl,
      }
    : null;

  return {
    extraSkins,
    projectedSlots,
    companion,
  };
}
