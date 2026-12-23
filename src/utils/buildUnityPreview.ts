import { EquipmentSlot, StuffItem } from '../data/metaStuffs';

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

// Never substitute showroom cosmetics for missing gear models.
export function resolveBuildUnityPreview(
  getSlotItem: (slot: EquipmentSlot) => StuffItem | undefined,
  getAppearance: (id: number) => number,
  getLiveIcon?: (dofusdbId: number, fallback: string) => string
): BuildUnityPreviewResult {
  const projectedSlots: BuildUnityPreviewResult['projectedSlots'] = [];
  const extraSkins: number[] = [];

  for (const slot of ['Coiffe', 'Cape', 'Bouclier', 'Arme'] as const) {
    const item = getSlotItem(slot);
    if (!item) continue;
    const skinId = getAppearance(item.dofusdbId);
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
