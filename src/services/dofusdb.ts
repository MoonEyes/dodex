import { cachedJson } from './offlineCache';
import { Coord, DofusCategory, LiveQuestDetail, LiveQuestSummary, LiveStep, QuestActionKind } from '../types/dofus';

const BASE = 'https://api.dofusdb.fr';
const npcCache = new Map<number, string>();
const itemCache = new Map<number, { name: string; iconUrl?: string }>();
const monsterCache = new Map<number, string>();
const monsterSubareaCache = new Map<number, number | null>();
const mapCoordCache = new Map<number, { x: number; y: number; subAreaName?: string } | null>();
const dungeonCoordCache = new Map<number, { x: number; y: number; name?: string } | null>();
const questDetailCache = new Map<number, LiveQuestDetail>();
const questSummaryCache = new Map<number, LiveQuestSummary>();
const categoryQuestsCache = new Map<number, LiveQuestSummary[]>();
const categoryQuestsRequests = new Map<number, object>();
let categoriesCache: DofusCategory[] | null = null;

// Réseau d'abord, dernière copie enregistrée si DofusDB ne répond pas.
const fetchJson = <T,>(url: string): Promise<T> => cachedJson<T>(url);

export async function fetchQuestCategories(): Promise<DofusCategory[]> {
  if (categoriesCache) return categoriesCache;
  try {
    const data = await fetchJson<{ data: Array<{ id: number; name?: { fr?: string } }> }>(
      `${BASE}/quest-categories?$limit=60&$sort[order]=1`
    );
    categoriesCache = data.data
      .map((c) => ({ id: c.id, name: c.name?.fr || `Catégorie #${c.id}` }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    return categoriesCache;
  } catch {
    return [
      { id: 4, name: 'Quêtes mondiales' },
      { id: 45, name: 'Archipel des Écailles' },
      { id: 3, name: 'Astrub' },
      { id: 19, name: 'Incarnam' },
      { id: 11, name: 'Île de Pandala' },
      { id: 27, name: 'Île de Frigost' },
      { id: 7, name: 'Île des Wabbits' },
      { id: 37, name: 'Île de Moon' },
      { id: 55, name: "Royaume d'Amakna" },
    ];
  }
}

export async function searchQuests(params: {
  query?: string;
  categoryId?: number | null;
  levelMin?: number;
  levelMax?: number;
  skip?: number;
  limit?: number;
}): Promise<{ total: number; quests: LiveQuestSummary[] }> {
  const qs = new URLSearchParams();
  qs.set('$limit', String(params.limit ?? 30));
  qs.set('$skip', String(params.skip ?? 0));
  qs.append('$select[]', 'id');
  qs.append('$select[]', 'name');
  qs.append('$select[]', 'categoryId');
  qs.append('$select[]', 'levelMin');
  qs.append('$select[]', 'levelMax');
  qs.append('$select[]', 'isDungeonQuest');
  qs.append('$select[]', 'isPartyQuest');

  if (params.categoryId) {
    qs.set('categoryId', String(params.categoryId));
  }
  if (params.query && params.query.trim().length > 0) {
    const normalized = params.query
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    qs.set('slug.fr[$search]', normalized);
  }
  if (params.levelMin && params.levelMin > 0) {
    qs.set('levelMin[$gte]', String(params.levelMin));
  }
  if (params.levelMax && params.levelMax < 200) {
    qs.set('levelMax[$lte]', String(params.levelMax));
  }

  const res = await fetchJson<{
    total: number;
    data: Array<{
      id: number;
      categoryId: number;
      levelMin: number;
      levelMax: number;
      isDungeonQuest?: boolean;
      isPartyQuest?: boolean;
      name?: { fr?: string };
    }>;
  }>(`${BASE}/quests?${qs.toString()}`);

  return {
    total: res.total,
    quests: res.data.map((q) => ({
      id: q.id,
      name: q.name?.fr || `Quête #${q.id}`,
      categoryId: q.categoryId,
      levelMin: q.levelMin ?? 1,
      levelMax: q.levelMax ?? 200,
      isDungeonQuest: Boolean(q.isDungeonQuest),
      isPartyQuest: Boolean(q.isPartyQuest),
    })),
  };
}

async function resolveNpcName(id: number): Promise<string> {
  if (npcCache.has(id)) return npcCache.get(id)!;
  try {
    const data = await fetchJson<{ name?: { fr?: string } }>(`${BASE}/npcs/${id}`);
    const name = data.name?.fr || `PNJ #${id}`;
    npcCache.set(id, name);
    return name;
  } catch {
    return `PNJ #${id}`;
  }
}

async function resolveItemInfo(id: number): Promise<{ name: string; iconUrl?: string }> {
  if (itemCache.has(id)) return itemCache.get(id)!;
  try {
    const data = await fetchJson<{ name?: { fr?: string }; img?: string; iconId?: number }>(
      `${BASE}/items/${id}`
    );
    const info = {
      name: data.name?.fr || `Objet #${id}`,
      iconUrl: data.img || (data.iconId ? `${BASE}/img/items/${data.iconId}.png` : undefined),
    };
    itemCache.set(id, info);
    return info;
  } catch {
    return { name: `Objet #${id}` };
  }
}

async function resolveMonsterName(id: number): Promise<string> {
  if (monsterCache.has(id)) return monsterCache.get(id)!;
  try {
    const data = await fetchJson<{ name?: { fr?: string }; subareas?: number[] }>(`${BASE}/monsters/${id}`);
    const name = data.name?.fr || `Monstre #${id}`;
    monsterCache.set(id, name);
    const firstSa = Array.isArray(data.subareas) && data.subareas.length > 0 ? Number(data.subareas[0]) : null;
    monsterSubareaCache.set(id, firstSa && firstSa > 0 ? firstSa : null);
    return name;
  } catch {
    return `Monstre #${id}`;
  }
}

async function resolveMapCoord(mapId: number): Promise<{ x: number; y: number; subAreaName?: string } | null> {
  if (!mapId || mapId <= 0) return null;
  if (mapCoordCache.has(mapId)) return mapCoordCache.get(mapId) || null;
  try {
    const m = await fetchJson<any>(`${BASE}/map-positions/${mapId}`);
    if (typeof m?.posX === 'number' && typeof m?.posY === 'number') {
      const res = {
        x: Number(m.posX),
        y: Number(m.posY),
        subAreaName: m.subArea?.name?.fr || undefined,
      };
      mapCoordCache.set(mapId, res);
      return res;
    }
    mapCoordCache.set(mapId, null);
    return null;
  } catch {
    mapCoordCache.set(mapId, null);
    return null;
  }
}

async function resolveDungeonEntranceCoord(dungeonId: number): Promise<{ x: number; y: number; name?: string } | null> {
  if (!dungeonId || dungeonId <= 0) return null;
  if (dungeonCoordCache.has(dungeonId)) return dungeonCoordCache.get(dungeonId) || null;
  try {
    const d = await fetchJson<any>(`${BASE}/dungeons/${dungeonId}`);
    const mapId = Number(d?.entranceMapId || 0);
    if (mapId > 0) {
      const coord = await resolveMapCoord(mapId);
      if (coord) {
        const res = { x: coord.x, y: coord.y, name: d?.name?.fr || undefined };
        dungeonCoordCache.set(dungeonId, res);
        return res;
      }
    }
    dungeonCoordCache.set(dungeonId, null);
    return null;
  } catch {
    dungeonCoordCache.set(dungeonId, null);
    return null;
  }
}

async function resolvePlaceholders(rawText: string): Promise<string> {
  if (!rawText) return '';
  let text = rawText;

  const npcMatches = [...text.matchAll(/\{npc,(\d+)(?:,([^}]+))?\}/g)];
  const itemMatches = [...text.matchAll(/\{item,(\d+)(?:,([^}]+))?\}/g)];
  const monsterMatches = [...text.matchAll(/\{monster,(\d+)(?:,([^}]+))?\}/g)];

  await Promise.all([
    ...npcMatches.map(async (m) => {
      const id = Number(m[1]);
      const name = m[2] || (await resolveNpcName(id));
      text = text.replace(m[0], name);
    }),
    ...itemMatches.map(async (m) => {
      const id = Number(m[1]);
      const info = m[2] ? { name: m[2] } : await resolveItemInfo(id);
      text = text.replace(m[0], info.name);
    }),
    ...monsterMatches.map(async (m) => {
      const id = Number(m[1]);
      const name = m[2] || (await resolveMonsterName(id));
      text = text.replace(m[0], name);
    }),
  ]);

  // Clean remaining Dofus markup tags like {map,x,y,1} or HTML tags
  text = text
    .replace(/\{map,(-?\d+),(-?\d+)[^}]*\}/g, '[$1,$2]')
    .replace(/\{[^,]+,\d+,([^}]+)\}/g, '$1')
    .replace(/<[^>]+>/g, '')
    .trim();

  return text;
}

function parsePrereqQuestIds(criterion?: string): number[] {
  if (!criterion) return [];
  const matches = [...criterion.matchAll(/Q[fF]=(\d+)/g)];
  return Array.from(new Set(matches.map((m) => Number(m[1]))));
}

function extractCoordsFromText(text: string): Coord[] {
  if (!text) return [];
  const seen = new Set<string>();
  const coords: Coord[] = [];
  for (const m of text.matchAll(/\[(-?\d+)\s*,\s*(-?\d+)\]/g)) {
    const x = Number(m[1]);
    const y = Number(m[2]);
    const key = `${x},${y}`;
    if (!seen.has(key)) {
      seen.add(key);
      coords.push({ x, y });
    }
  }
  return coords;
}

function classifyObjectiveAction(
  text: string,
  obj: any,
  hasItems: boolean,
  hasMonsters: boolean,
  hasDungeon: boolean,
  hasNpc: boolean
): QuestActionKind {
  const low = text.toLowerCase();
  const typeId = Number(obj?.typeId || 0);
  if (hasDungeon || /\b(donjon|vaincre le boss|gardien du donjon|salle du boss|sortir du donjon)\b/i.test(low)) {
    return 'dungeon';
  }
  if (
    hasMonsters ||
    typeId === 6 ||
    typeId === 7 ||
    /\b(vaincre|combattre|tuer|affronter|battre|éliminer|eliminer|repousser|triompher|défaire|defaire)\b/i.test(low)
  ) {
    return 'fight';
  }
  if (/\b(fabriquer|confectionner|crafter|forger|préparer la recette)\b/i.test(low) || typeId === 10) {
    return 'craft';
  }
  if (
    hasItems ||
    typeId === 2 ||
    typeId === 3 ||
    /\b(ramener|rapporter|apporter|donner|montrer|récupérer|recuperer|récolter|recolter|acheter|obtenir)\b/i.test(low)
  ) {
    return 'bring_item';
  }
  if (/\b(escorter|amener|conduire|accompagner)\b/i.test(low) || typeId === 11) {
    return 'escort';
  }
  if (/\b(découvrir|decouvrir|explorer|atteindre|se rendre|aller en|rejoindre|entrer dans|sortir de)\b/i.test(low) || typeId === 4 || typeId === 5) {
    return 'discover';
  }
  if (/\b(cliquer|examiner|inspecter|utiliser|activer|lire|fouiller|interagir|observer)\b/i.test(low) || typeId === 8 || typeId === 9) {
    return 'interact';
  }
  if (hasNpc || typeId === 1 || /\b(parler|discuter|interroger|questionner|revoir|consulter|demander|annoncer|informer)\b/i.test(low)) {
    return 'talk';
  }
  if (typeof (obj?.map?.posX ?? obj?.coords?.x) === 'number') {
    return 'travel';
  }
  return 'other';
}

export async function fetchQuestsByIds(ids: number[]): Promise<LiveQuestSummary[]> {
  const unique = Array.from(new Set(ids.filter((id) => id > 0)));
  if (unique.length === 0) return [];
  const missing = unique.filter((id) => !questSummaryCache.has(id));
  if (missing.length > 0) {
    const qs = new URLSearchParams();
    qs.set('$limit', String(Math.min(50, missing.length)));
    qs.append('$select[]', 'id');
    qs.append('$select[]', 'name');
    qs.append('$select[]', 'categoryId');
    qs.append('$select[]', 'levelMin');
    qs.append('$select[]', 'levelMax');
    qs.append('$select[]', 'isDungeonQuest');
    qs.append('$select[]', 'isPartyQuest');
    for (const id of missing.slice(0, 50)) {
      qs.append('id[$in][]', String(id));
    }
    try {
      const res = await fetchJson<{ data: any[] }>(`${BASE}/quests?${qs.toString()}`);
      for (const q of res.data || []) {
        const sum: LiveQuestSummary = {
          id: Number(q.id),
          name: q.name?.fr || `Quête #${q.id}`,
          categoryId: Number(q.categoryId || 0),
          levelMin: Number(q.levelMin ?? 1),
          levelMax: Number(q.levelMax ?? 200),
          isDungeonQuest: Boolean(q.isDungeonQuest),
          isPartyQuest: Boolean(q.isPartyQuest),
        };
        questSummaryCache.set(sum.id, sum);
      }
    } catch {
      // ignore partial failure
    }
  }
  return unique
    .map((id) => questSummaryCache.get(id))
    .filter((q): q is LiveQuestSummary => Boolean(q));
}

export async function fetchQuestsByCategory(categoryId: number, options?: { refresh?: boolean }): Promise<LiveQuestSummary[]> {
  if (!categoryId || categoryId <= 0) return [];
  // Réessayer relit la couche offlineCache, qui conserve ses propres règles
  // de repli et de temporisation. Une navigation ordinaire garde le cache.
  if (!options?.refresh && categoryQuestsCache.has(categoryId)) return categoryQuestsCache.get(categoryId)!;
  const request = {};
  categoryQuestsRequests.set(categoryId, request);
  try {
    const qs = new URLSearchParams();
    qs.set('categoryId', String(categoryId));
    qs.set('$limit', '50');
    qs.set('$sort[order]', '1');
    qs.append('$select[]', 'id');
    qs.append('$select[]', 'name');
    qs.append('$select[]', 'categoryId');
    qs.append('$select[]', 'levelMin');
    qs.append('$select[]', 'levelMax');
    qs.append('$select[]', 'isDungeonQuest');
    qs.append('$select[]', 'isPartyQuest');
    qs.append('$select[]', 'order');

    const first = await fetchJson<{ total: number; data: any[] }>(`${BASE}/quests?${qs.toString()}`);
    let rows = [...(first.data || [])];
    if (first.total > 50) {
      qs.set('$skip', '50');
      const second = await fetchJson<{ data: any[] }>(`${BASE}/quests?${qs.toString()}`).catch(() => ({ data: [] }));
      rows = [...rows, ...(second.data || [])];
    }

    const list: LiveQuestSummary[] = rows.map((q) => {
      const sum: LiveQuestSummary = {
        id: Number(q.id),
        name: q.name?.fr || `Quête #${q.id}`,
        categoryId: Number(q.categoryId || categoryId),
        levelMin: Number(q.levelMin ?? 1),
        levelMax: Number(q.levelMax ?? 200),
        isDungeonQuest: Boolean(q.isDungeonQuest),
        isPartyQuest: Boolean(q.isPartyQuest),
      };
      return sum;
    });

    // Ne jamais injecter une catégorie incohérente dans les deux caches.
    // Elle reste retournée au caller afin qu'il puisse signaler l'erreur.
    // Seule la dernière lecture lancée peut publier dans les caches partagés.
    if (categoryQuestsRequests.get(categoryId) === request && list.every(q =>
      Number.isSafeInteger(q.id) && q.id > 0 && q.categoryId === categoryId && typeof q.name === 'string')) {
      for (const sum of list) questSummaryCache.set(sum.id, sum);
      categoryQuestsCache.set(categoryId, list);
    }
    return list;
  } catch {
    return [];
  } finally {
    if (categoryQuestsRequests.get(categoryId) === request) categoryQuestsRequests.delete(categoryId);
  }
}

export async function fetchQuestById(questId: number): Promise<LiveQuestDetail> {
  if (questDetailCache.has(questId)) return questDetailCache.get(questId)!;

  const raw = await fetchJson<any>(`${BASE}/quests/${questId}`);
  const prereqIds = parsePrereqQuestIds(raw.startCriterion);

  const [categories, prereqQuests] = await Promise.all([
    fetchQuestCategories().catch(() => [] as DofusCategory[]),
    prereqIds.length > 0 ? fetchQuestsByIds(prereqIds) : Promise.resolve([] as LiveQuestSummary[]),
  ]);

  const rawSteps: any[] = Array.isArray(raw.steps) ? raw.steps : [];
  const steps: LiveStep[] = await Promise.all(
    rawSteps.map(async (st: any) => {
      const rawObjs: any[] = Array.isArray(st.objectives) ? st.objectives : [];
      const objectives = await Promise.all(
        rawObjs.map(async (obj: any) => {
          const text = await resolvePlaceholders(obj.text?.fr || obj.text?.en || '');
          const textCoords = extractCoordsFromText(text);
          const rawPosX = obj.map?.posX ?? obj.coords?.x;
          const rawPosY = obj.map?.posY ?? obj.coords?.y;
          const mapId = obj.map?.id ?? obj.mapId;
          let posX = typeof rawPosX === 'number' ? rawPosX : textCoords[0]?.x;
          let posY = typeof rawPosY === 'number' ? rawPosY : textCoords[0]?.y;
          let subAreaName = obj.map?.subArea?.name?.fr || undefined;

          if ((typeof posX !== 'number' || typeof posY !== 'number') && typeof mapId === 'number' && mapId > 0) {
            const resolvedMap = await resolveMapCoord(mapId);
            if (resolvedMap) {
              posX = resolvedMap.x;
              posY = resolvedMap.y;
              if (!subAreaName && resolvedMap.subAreaName) subAreaName = resolvedMap.subAreaName;
            }
          }

          const mapImgUrl =
            obj.map?.img?.['0.5'] ||
            obj.map?.img?.['0.25'] ||
            (mapId ? `${BASE}/img/maps/0.5/${mapId}.jpg` : undefined);

          const items: { id: number; name: string; qty: number; iconUrl?: string }[] = [];
          if (obj.need?.generated?.items?.length) {
            const needItems: number[] = obj.need.generated.items;
            const qtys: number[] = obj.need.generated.quantities || [];
            for (let i = 0; i < needItems.length; i++) {
              const info = await resolveItemInfo(needItems[i]);
              items.push({
                id: needItems[i],
                name: info.name,
                qty: qtys[i] || 1,
                iconUrl: info.iconUrl,
              });
            }
          }

          let npcName: string | undefined;
          const npcIds: number[] = Array.isArray(obj.need?.generated?.npcs) ? obj.need.generated.npcs : [];
          if (npcIds.length > 0 && npcIds[0] > 0) {
            npcName = await resolveNpcName(npcIds[0]);
          }

          const monsterNames: string[] = [];
          const monsterIds: number[] = Array.isArray(obj.need?.generated?.monsters) ? obj.need.generated.monsters : [];
          for (const mId of monsterIds.slice(0, 4)) {
            if (mId > 0) {
              monsterNames.push(await resolveMonsterName(mId));
            }
          }

          const dungeonIds: number[] = Array.isArray(obj.need?.generated?.dungeons) ? obj.need.generated.dungeons : [];
          const dungeonId = dungeonIds.length > 0 && dungeonIds[0] > 0 ? dungeonIds[0] : undefined;
          let dungeonName: string | undefined;

          // Live fallback coordinate resolution via Dungeon entrance or Monster subarea!
          if ((typeof posX !== 'number' || typeof posY !== 'number') && dungeonId) {
            const dCoord = await resolveDungeonEntranceCoord(dungeonId);
            if (dCoord) {
              posX = dCoord.x;
              posY = dCoord.y;
              dungeonName = dCoord.name;
            }
          }
          if ((typeof posX !== 'number' || typeof posY !== 'number') && monsterIds.length > 0) {
            const saId = monsterSubareaCache.get(monsterIds[0]);
            if (saId) {
              const saCoord = await fetchSubareaCoord(saId);
              if (saCoord) {
                posX = saCoord.x;
                posY = saCoord.y;
              }
            }
          }

          const extraCoords = textCoords.filter((c) => c.x !== posX || c.y !== posY);

          const dialogHintRaw =
            typeof obj.dialog === 'string'
              ? obj.dialog
              : obj.dialog?.fr || obj.dialog?.text?.fr || '';
          const dialogHint = dialogHintRaw ? await resolvePlaceholders(dialogHintRaw) : undefined;

          const actionKind = classifyObjectiveAction(
            text,
            obj,
            items.length > 0,
            monsterNames.length > 0,
            Boolean(dungeonId),
            Boolean(npcName)
          );

          return {
            id: obj.id,
            text: text || `Objectif #${obj.id}`,
            actionKind,
            posX: typeof posX === 'number' ? posX : undefined,
            posY: typeof posY === 'number' ? posY : undefined,
            mapId: typeof mapId === 'number' && mapId > 0 ? mapId : undefined,
            mapImgUrl,
            subAreaName,
            npcName,
            monsterNames: monsterNames.length ? monsterNames : undefined,
            dungeonId,
            dungeonName,
            dialogHint,
            extraCoords: extraCoords.length ? extraCoords : undefined,
            items: items.length ? items : undefined,
          };
        })
      );

      const rewardItems: { id: number; name: string; qty: number; iconUrl?: string }[] = [];
      let kamas = 0;
      if (Array.isArray(st.rewards)) {
        for (const r of st.rewards) {
          if (r.kamasRatio && r.kamasRatio > 0) {
            kamas += Math.round(r.kamasRatio * (st.optimalLevel || 100) * 100);
          }
          if (Array.isArray(r.items)) {
            for (const it of r.items) {
              if (it?.id) {
                rewardItems.push({
                  id: it.id,
                  name: it.name?.fr || `Objet #${it.id}`,
                  qty: 1,
                  iconUrl: it.img || (it.iconId ? `${BASE}/img/items/${it.iconId}.png` : undefined),
                });
              }
            }
          }
        }
      }

      const stepDialogRaw =
        typeof st.dialog === 'string' ? st.dialog : st.dialog?.fr || st.dialog?.text?.fr || '';

      return {
        id: st.id,
        name: st.name?.fr || `Étape #${st.id}`,
        description: await resolvePlaceholders(st.description?.fr || ''),
        dialogText: stepDialogRaw ? await resolvePlaceholders(stepDialogRaw) : undefined,
        optimalLevel: st.optimalLevel || raw.levelMin || 1,
        objectives,
        rewards: {
          kamas: kamas > 0 ? kamas : undefined,
          items: rewardItems,
        },
      };
    })
  );

  const categoryName = categories.find((c) => c.id === raw.categoryId)?.name;

  const detail: LiveQuestDetail = {
    id: raw.id,
    name: raw.name?.fr || `Quête #${raw.id}`,
    categoryId: raw.categoryId,
    categoryName,
    levelMin: raw.levelMin ?? 1,
    levelMax: raw.levelMax ?? 200,
    isDungeonQuest: Boolean(raw.isDungeonQuest),
    isPartyQuest: Boolean(raw.isPartyQuest),
    startCriterion: raw.startCriterion || '',
    prerequisiteQuestIds: prereqIds,
    prerequisiteQuests: prereqQuests.length ? prereqQuests : undefined,
    repeatType: Number(raw.repeatType || 0),
    steps,
  };

  questDetailCache.set(questId, detail);
  questSummaryCache.set(detail.id, {
    id: detail.id,
    name: detail.name,
    categoryId: detail.categoryId,
    levelMin: detail.levelMin,
    levelMax: detail.levelMax,
    isDungeonQuest: detail.isDungeonQuest,
    isPartyQuest: detail.isPartyQuest,
  });
  return detail;
}

export interface WeaponDamageLine {
  min: number;
  max: number;
  element: 'Neutre' | 'Terre' | 'Feu' | 'Eau' | 'Air';
  isSteal?: boolean;
}

export interface LiveItemDetail {
  conditions?: string;
  appearanceId?: number;
  id: number;
  name: string;
  level: number;
  iconUrl: string;
  description: string;
  stats: string[];
  numericStats: Record<number, number>; // characteristicId -> max roll
  typeId: number;
  itemSetId: number;
  apCost?: number;
  minRange?: number;
  range?: number;
  critProb?: number;
  critBonus?: number;
  weaponLines?: WeaponDamageLine[];
}

export interface LiveItemSet {
  id: number;
  name: string;
  itemIds: number[];
  bonusesByCount: Record<number, { stats: string[]; numericStats: Record<number, number> }>;
}

export interface LiveDungeonSummary {
  id: number;
  name: string;
  level: number;
  difficulty: number;
  entranceMapId: number;
  bossIds: number[];
  achievementIds: number[];
  keyItemId?: number;
}

export interface LiveBossStats {
  id: number;
  name: string;
  imgUrl: string;
  level: number;
  hp: number;
  ap: number;
  mp: number;
  xp: number;
  resNeutral: number;
  resEarth: number;
  resFire: number;
  resWater: number;
  resAir: number;
  apDodge: number;
  mpDodge: number;
  drops: { itemId: number; name: string; iconUrl: string; rate: number }[];
}

export interface LiveDungeonAchievement {
  id: number;
  name: string;
  description: string;
  points: number;
  iconUrl: string;
}

export interface LiveDungeonDetail extends LiveDungeonSummary {
  posX?: number;
  posY?: number;
  keyItem?: { id: number; name: string; iconUrl: string };
  boss?: LiveBossStats;
  achievements: LiveDungeonAchievement[];
}

const CHARAC_LABELS: Record<number, string> = {
  1: 'PA',
  10: 'Force',
  11: 'Vitalité',
  12: 'Sagesse',
  13: 'Chance',
  14: 'Agilité',
  15: 'Intelligence',
  16: 'Dommages',
  18: '% Critique',
  19: 'Portée',
  23: 'PM',
  25: 'Puissance',
  26: 'Invocations',
  33: '% Résistance Terre',
  34: '% Résistance Feu',
  35: '% Résistance Eau',
  36: '% Résistance Air',
  37: '% Résistance Neutre',
  44: 'Initiative',
  48: 'Prospection',
  49: 'Soins',
  78: 'Fuite',
  79: 'Tacle',
  84: 'Dommages Poussée',
  85: 'Résistance Poussée',
  86: 'Dommages Critiques',
  87: 'Résistance Critique',
  88: 'Dommages Terre',
  89: 'Dommages Feu',
  90: 'Dommages Eau',
  91: 'Dommages Air',
  92: 'Dommages Neutre',
  120: '% Dommages Distance',
  122: '% Dommages Armes',
  123: '% Dommages Sorts',
  125: '% Dommages Mêlée',
};

const fullItemDetailCache = new Map<number, LiveItemDetail>();

const ELEMENT_NAMES: Record<number, WeaponDamageLine['element']> = {
  0: 'Neutre',
  1: 'Terre',
  2: 'Feu',
  3: 'Eau',
  4: 'Air',
};

function parseEffectArray(effects: any[]): { stats: string[]; numericStats: Record<number, number>; weaponLines: WeaponDamageLine[] } {
  const stats: string[] = [];
  const numericStats: Record<number, number> = {};
  const weaponLines: WeaponDamageLine[] = [];

  if (Array.isArray(effects)) {
    for (const ef of effects) {
      // Weapon damage line (category === 2)
      if (ef.category === 2 && ef.elementId >= 0 && ef.elementId <= 4) {
        const min = Number(ef.from || 0);
        const max = Number(ef.to || min);
        if (min > 0 || max > 0) {
          weaponLines.push({
            min,
            max,
            element: ELEMENT_NAMES[ef.elementId] || 'Neutre',
            isSteal: ef.effectId >= 91 && ef.effectId <= 95 ? false : ef.effectId >= 91 && ef.effectId <= 100 && ef.effectId < 96,
          });
        }
        continue;
      }

      const charId = Number(ef.characteristic);
      const label = CHARAC_LABELS[charId];
      if (!label) continue;
      const from = Number(ef.from || 0);
      const to = Number(ef.to || 0);
      if (from === 0 && to === 0) continue;
      // Meilleur jet : le plus grand bonus, ou le plus petit malus (« -16 à -20 » → -16).
      const maxVal = to !== 0 ? Math.max(from, to) : from;
      numericStats[charId] = (numericStats[charId] || 0) + maxVal;
      const sign = from > 0 || to > 0 ? '+' : '';
      const range = to > from ? `${from} à ${to}` : `${from}`;
      stats.push(`${sign}${range} ${label}`);
    }
  }
  return { stats, numericStats, weaponLines };
}

function parseLiveItem(raw: any): LiveItemDetail {
  const { stats, numericStats, weaponLines } = parseEffectArray(raw.effects || []);

  return {
    id: raw.id,
    name: raw.name?.fr || `Objet #${raw.id}`,
    level: raw.level ?? 1,
    iconUrl: raw.img || (raw.iconId ? `${BASE}/img/items/${raw.iconId}.png` : ''),
    description: raw.description?.fr || '',
    stats: stats.slice(0, 14),
    conditions: raw.criterions || raw.criteria || undefined,
    numericStats,
    typeId: raw.typeId ?? 0,
    appearanceId: Number.isSafeInteger(raw.appearanceId) ? raw.appearanceId : 0,
    itemSetId: typeof raw.itemSetId === 'number' && raw.itemSetId > 0 ? raw.itemSetId : 0,
    apCost: raw.apCost > 0 ? raw.apCost : undefined,
    minRange: raw.minRange > 0 ? raw.minRange : undefined,
    range: raw.range > 0 ? raw.range : undefined,
    critProb: raw.criticalHitProbability > 0 ? raw.criticalHitProbability : undefined,
    critBonus: raw.criticalHitBonus > 0 ? raw.criticalHitBonus : undefined,
    weaponLines: weaponLines.length ? weaponLines : undefined,
  };
}

const itemSetCache = new Map<number, LiveItemSet>();

export async function fetchItemSetsBatch(setIds: number[]): Promise<Map<number, LiveItemSet>> {
  const result = new Map<number, LiveItemSet>();
  const missing: number[] = [];
  for (const id of Array.from(new Set(setIds.filter((x) => x > 0)))) {
    if (itemSetCache.has(id)) {
      result.set(id, itemSetCache.get(id)!);
    } else {
      missing.push(id);
    }
  }
  for (let k = 0; k < missing.length; k += 50) {
    const chunk = missing.slice(k, k + 50);
    const qs = new URLSearchParams();
    qs.set('$limit', String(chunk.length));
    for (const id of chunk) qs.append('id[$in][]', String(id));
    try {
      const res = await fetchJson<{ data: any[] }>(`${BASE}/item-sets?${qs.toString()}`);
      for (const raw of res.data) {
        const bonusesByCount: Record<number, { stats: string[]; numericStats: Record<number, number> }> = {};
        if (Array.isArray(raw.effects)) {
          raw.effects.forEach((arr: any, idx: number) => {
            if (Array.isArray(arr) && arr.length > 0) {
              const parsed = parseEffectArray(arr);
              bonusesByCount[idx + 1] = { stats: parsed.stats, numericStats: parsed.numericStats };
            }
          });
        }
        const setObj: LiveItemSet = {
          id: raw.id,
          name: raw.name?.fr || `Panoplie #${raw.id}`,
          itemIds: Array.isArray(raw.items) ? raw.items.map((it: any) => (typeof it === 'number' ? it : it.id)) : [],
          bonusesByCount,
        };
        itemSetCache.set(setObj.id, setObj);
        result.set(setObj.id, setObj);
      }
    } catch {
      // ignore partial failure
    }
  }
  return result;
}

let allDungeonsCache: LiveDungeonSummary[] | null = null;
const dungeonDetailCache = new Map<number, LiveDungeonDetail>();

export async function fetchAllDungeons(): Promise<LiveDungeonSummary[]> {
  if (allDungeonsCache) return allDungeonsCache;
  try {
    const first = await fetchJson<{ total: number; data: any[] }>(
      `${BASE}/dungeons?$limit=50&$skip=0&$sort[optimalPlayerLevel]=1`
    );
    const pages: Promise<{ data: any[] }>[] = [];
    for (let skip = 50; skip < Math.min(first.total, 260); skip += 50) {
      pages.push(
        fetchJson<{ data: any[] }>(`${BASE}/dungeons?$limit=50&$skip=${skip}&$sort[optimalPlayerLevel]=1`)
      );
    }
    const rest = await Promise.all(pages);
    const allRaw = [...first.data, ...rest.flatMap((p) => p.data)];

    const seen = new Set<string>();
    const list: LiveDungeonSummary[] = [];
    for (const d of allRaw) {
      const name = d.name?.fr;
      if (!name || !Array.isArray(d.bosses) || d.bosses.length === 0) continue;
      if (seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      list.push({
        id: d.id,
        name,
        level: d.optimalPlayerLevel || d.minLevel || 1,
        difficulty: d.difficulty || 1,
        entranceMapId: d.entranceMapId || 0,
        bossIds: d.bosses,
        achievementIds: Array.isArray(d.achievements) ? d.achievements : [],
        keyItemId: d.requiredObjects?.[0]?.id,
      });
    }
    allDungeonsCache = list.sort((a, b) => a.level - b.level);
    return allDungeonsCache;
  } catch {
    return [];
  }
}

export async function fetchDungeonLiveDetail(dungeon: LiveDungeonSummary): Promise<LiveDungeonDetail> {
  if (dungeonDetailCache.has(dungeon.id)) return dungeonDetailCache.get(dungeon.id)!;

  const [mapRes, bossRes, achRes, keyRes] = await Promise.all([
    dungeon.entranceMapId
      ? fetchJson<any>(`${BASE}/map-positions/${dungeon.entranceMapId}`).catch(() => null)
      : Promise.resolve(null),
    dungeon.bossIds[0]
      ? fetchJson<any>(`${BASE}/monsters/${dungeon.bossIds[0]}`).catch(() => null)
      : Promise.resolve(null),
    dungeon.achievementIds.length > 0
      ? fetchJson<{ data: any[] }>(
          `${BASE}/achievements?$limit=20&${dungeon.achievementIds
            .slice(0, 15)
            .map((id) => `id[$in][]=${id}`)
            .join('&')}`
        ).catch(() => ({ data: [] }))
      : Promise.resolve({ data: [] }),
    dungeon.keyItemId ? resolveItemInfo(dungeon.keyItemId).catch(() => null) : Promise.resolve(null),
  ]);

  let boss: LiveBossStats | undefined;
  if (bossRes) {
    const g = Array.isArray(bossRes.grades) && bossRes.grades.length > 0 ? bossRes.grades[bossRes.grades.length - 1] : null;
    const rawDrops: any[] = Array.isArray(bossRes.drops)
      ? bossRes.drops.filter((dr: any) => !dr.isGlobal && dr.objectId > 0).slice(0, 8)
      : [];
    const drops = await Promise.all(
      rawDrops.map(async (dr: any) => {
        const info = await resolveItemInfo(dr.objectId);
        const rate = Array.isArray(dr.percentDropsForGrades)
          ? Number(dr.percentDropsForGrades[dr.percentDropsForGrades.length - 1] || dr.maxPercentDrop || 0)
          : Number(dr.maxPercentDrop || 0);
        return {
          itemId: dr.objectId,
          name: info.name,
          iconUrl: info.iconUrl || '',
          rate: Math.round(rate * 10) / 10,
        };
      })
    );

    boss = {
      id: bossRes.id,
      name: bossRes.name?.fr || dungeon.name,
      imgUrl: bossRes.img || '',
      level: g?.level || dungeon.level,
      hp: g?.lifePoints || 0,
      ap: g?.actionPoints || 0,
      mp: g?.movementPoints || 0,
      xp: g?.xp || 0,
      resNeutral: g?.reductionNeutral ?? 0,
      resEarth: g?.reductionEarth ?? 0,
      resFire: g?.reductionFire ?? 0,
      resWater: g?.reductionWater ?? 0,
      resAir: g?.reductionAir ?? 0,
      apDodge: g?.paLostDodge ?? 0,
      mpDodge: g?.mpLostDodge ?? 0,
      drops,
    };
  }

  const achievements: LiveDungeonAchievement[] = (achRes?.data || []).map((a: any) => ({
    id: a.id,
    name: a.name?.fr || `Succès #${a.id}`,
    description: String(a.description?.fr || '')
      .replace(/le challenge\s+\[challenge,\d+\]/gi, 'le challenge demandé')
      .replace(/\[challenge,\d+\]/g, 'le challenge demandé'),
    points: a.points || 10,
    iconUrl: a.img || '',
  }));

  const detail: LiveDungeonDetail = {
    ...dungeon,
    posX: typeof mapRes?.posX === 'number' ? mapRes.posX : undefined,
    posY: typeof mapRes?.posY === 'number' ? mapRes.posY : undefined,
    keyItem:
      dungeon.keyItemId && keyRes
        ? { id: dungeon.keyItemId, name: keyRes.name, iconUrl: keyRes.iconUrl || '' }
        : undefined,
    boss,
    achievements,
  };

  dungeonDetailCache.set(dungeon.id, detail);
  return detail;
}

export async function fetchItemDetail(itemId: number): Promise<LiveItemDetail> {
  if (fullItemDetailCache.has(itemId)) return fullItemDetailCache.get(itemId)!;
  const raw = await fetchJson<any>(`${BASE}/items/${itemId}`);
  const detail = parseLiveItem(raw);
  fullItemDetailCache.set(itemId, detail);
  return detail;
}

export async function fetchItemsBatch(itemIds: number[]): Promise<Map<number, LiveItemDetail>> {
  const result = new Map<number, LiveItemDetail>();
  const missing: number[] = [];
  for (const id of Array.from(new Set(itemIds))) {
    if (fullItemDetailCache.has(id)) {
      result.set(id, fullItemDetailCache.get(id)!);
    } else if (id > 0) {
      missing.push(id);
    }
  }

  for (let k = 0; k < missing.length; k += 50) {
    const chunk = missing.slice(k, k + 50);
    const qs = new URLSearchParams();
    qs.set('$limit', String(chunk.length));
    for (const id of chunk) qs.append('id[$in][]', String(id));
    try {
      const res = await fetchJson<{ data: any[] }>(`${BASE}/items?${qs.toString()}`);
      for (const raw of res.data) {
        const d = parseLiveItem(raw);
        fullItemDetailCache.set(d.id, d);
        result.set(d.id, d);
      }
    } catch {
      // ignore partial failure
    }
  }
  return result;
}

/** Une page d'objets équipables. `nextSkip` sert à demander la suite, `total` compte tout ce qui correspond. */
export async function searchEquipmentItems(
  query: string,
  typeIds?: number[],
  options?: { maxLevel?: number; characteristicId?: number; limit?: number; skip?: number }
): Promise<{ items: LiveItemDetail[]; total: number; nextSkip: number }> {
  const words = query
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const skip = options?.skip ?? 0;

  if (!words.length && !typeIds?.length) return { items: [], total: 0, nextSkip: 0 };

  const qs = new URLSearchParams();
  qs.set('$limit', String(options?.limit ?? 40));
  qs.set('$skip', String(skip));
  qs.set('$sort[level]', '-1');
  qs.set('$sort[id]', '-1'); // ordre stable d'une page à l'autre
  // Chaque mot doit être dans le nom, quel que soit l'ordre.
  words.forEach((word, i) => qs.set(`$and[${i}][slug.fr][$search]`, word));
  if (options?.maxLevel && options.maxLevel > 0 && options.maxLevel < 200) {
    qs.set('level[$lte]', String(options.maxLevel));
  }
  if (options?.characteristicId && options.characteristicId > 0) {
    qs.append('effects.characteristic', String(options.characteristicId));
  }
  for (const tid of typeIds ?? []) qs.append('typeId[$in][]', String(tid));

  const res = await fetchJson<{ data: any[]; total: number }>(`${BASE}/items?${qs.toString()}`);
  const items = res.data
    .filter((raw) => Boolean(raw?.img || (raw?.iconId && Number(raw.iconId) > 0)))
    .map((raw) => {
      const d = parseLiveItem(raw);
      fullItemDetailCache.set(d.id, d);
      return d;
    });
  return { items, total: res.total ?? items.length, nextSkip: skip + res.data.length };
}

export interface RecipeIngredient {
  id: number;
  name: string;
  quantity: number;
  iconUrl: string;
}

export interface LiveRecipe {
  resultId: number;
  resultName: string;
  resultLevel: number;
  resultIconUrl: string;
  jobName: string;
  ingredients: RecipeIngredient[];
}

export interface DailyAlmanax {
  date: string;
  itemName: string;
  quantity: number;
  itemIconUrl: string;
  bonusTitle: string;
  bonusDesc: string;
  kamas: number;
}

const recipeCache = new Map<number, LiveRecipe | null>();
let almanaxCache: DailyAlmanax | null = null;

export async function fetchItemRecipe(itemId: number): Promise<LiveRecipe | null> {
  if (recipeCache.has(itemId)) return recipeCache.get(itemId)!;
  try {
    const res = await fetchJson<{ data: any[] }>(`${BASE}/recipes?resultId=${itemId}`);
    const raw = res.data?.[0];
    if (!raw || !Array.isArray(raw.ingredientIds) || raw.ingredientIds.length === 0) {
      recipeCache.set(itemId, null);
      return null;
    }

    const ingMap = new Map<number, { name: string; iconUrl: string }>();
    if (Array.isArray(raw.ingredients)) {
      for (const ing of raw.ingredients) {
        if (ing?.id) {
          ingMap.set(ing.id, {
            name: ing.name?.fr || `Ressource #${ing.id}`,
            iconUrl: ing.img || (ing.iconId ? `${BASE}/img/items/${ing.iconId}.png` : ''),
          });
        }
      }
    }

    const ingredients: RecipeIngredient[] = [];
    for (let i = 0; i < raw.ingredientIds.length; i++) {
      const id = Number(raw.ingredientIds[i]);
      const qty = Number(raw.quantities?.[i] || 1);
      const info = ingMap.get(id) || (await resolveItemInfo(id));
      ingredients.push({
        id,
        name: info.name,
        quantity: qty,
        iconUrl: info.iconUrl || '',
      });
    }

    const recipe: LiveRecipe = {
      resultId: raw.resultId,
      resultName: raw.resultName?.fr || raw.result?.name?.fr || `Objet #${itemId}`,
      resultLevel: raw.resultLevel || raw.result?.level || 1,
      resultIconUrl:
        raw.result?.img || (raw.result?.iconId ? `${BASE}/img/items/${raw.result.iconId}.png` : ''),
      jobName: raw.job?.name?.fr || 'Artisanat',
      ingredients,
    };
    recipeCache.set(itemId, recipe);
    return recipe;
  } catch {
    recipeCache.set(itemId, null);
    return null;
  }
}

export async function fetchRecipesBatch(itemIds: number[]): Promise<LiveRecipe[]> {
  const unique = Array.from(new Set(itemIds.filter((id) => id > 0)));
  const settled = await Promise.all(unique.map((id) => fetchItemRecipe(id)));
  return settled.filter((r): r is LiveRecipe => r !== null);
}

export async function fetchTodayAlmanax(): Promise<DailyAlmanax | null> {
  if (almanaxCache) return almanaxCache;
  try {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;
    const raw = await fetchJson<any>(`https://api.dofusdu.de/dofus3/v1/fr/almanax/${dateStr}`);
    const parsed: DailyAlmanax = {
      date: raw.date || dateStr,
      itemName: raw.tribute?.item?.name || 'Offrande du jour',
      quantity: Number(raw.tribute?.quantity || 1),
      itemIconUrl:
        raw.tribute?.item?.image_urls?.sd ||
        raw.tribute?.item?.image_urls?.icon ||
        'https://api.dofusdb.fr/img/items/23018.png',
      bonusTitle: raw.bonus?.type?.name || 'Bonus Méryde',
      bonusDesc: raw.bonus?.description || '',
      kamas: Number(raw.reward_kamas || 0),
    };
    almanaxCache = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function buildVerifiedGuideLinks(questName: string, questId: number, dplnSlug?: string) {
  const encoded = encodeURIComponent(questName);
  const slug =
    dplnSlug ||
    questName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

  return [
    {
      name: 'DofusDB Officiel',
      badge: 'Données live',
      url: `https://dofusdb.fr/fr/database/quest/${questId}`,
    },
    {
      name: 'Dofus Pour Les Noobs',
      badge: 'Guide illustré',
      url: dplnSlug
        ? `https://www.dofuspourlesnoobs.com/${slug}.html`
        : `https://www.dofuspourlesnoobs.com/search?q=${encoded}`,
    },
    {
      name: 'Papycha',
      badge: 'Soluce',
      url: `https://www.google.com/search?q=site:papycha.fr+${encoded}`,
    },
  ];
}

// ============================================================
// LIVE OFFICIAL CLASS SPELLS & DAMAGE LINES (ALL 20 CLASSES!)
// ============================================================

export interface LiveSpellDamageLine {
  min: number;
  max: number;
  element: 'Terre' | 'Feu' | 'Eau' | 'Air' | 'Neutre';
  isSteal?: boolean;
  isHeal?: boolean;
}

export interface LiveClassSpell {
  id: number;
  name: string;
  description: string;
  iconUrl: string;
  apCost: number;
  minRange: number;
  range: number;
  critProb: number;
  maxCastPerTurn: number;
  maxCastPerTarget: number;
  normalLines: LiveSpellDamageLine[];
  critLines: LiveSpellDamageLine[];
}

const classSpellsCache = new Map<number, LiveClassSpell[]>();

function parseSpellEffects(rawEffects: any[]): LiveSpellDamageLine[] {
  const lines: LiveSpellDamageLine[] = [];
  if (!Array.isArray(rawEffects)) return lines;
  const map: Record<number, { element: LiveSpellDamageLine['element']; isSteal?: boolean; isHeal?: boolean }> = {
    91: { element: 'Eau', isSteal: true },
    92: { element: 'Terre', isSteal: true },
    93: { element: 'Air', isSteal: true },
    94: { element: 'Feu', isSteal: true },
    95: { element: 'Neutre', isSteal: true },
    96: { element: 'Eau' },
    97: { element: 'Terre' },
    98: { element: 'Air' },
    99: { element: 'Feu' },
    100: { element: 'Neutre' },
    108: { element: 'Feu', isHeal: true },
  };
  for (const eff of rawEffects) {
    const spec = map[Number(eff?.effectId)];
    if (!spec) continue;
    const min = Number(eff.diceNum || 0);
    const max = Number(eff.diceSide || eff.diceNum || 0);
    if (min <= 0 && max <= 0) continue;
    lines.push({
      min: Math.min(min, max || min),
      max: Math.max(min, max || min),
      element: spec.element,
      isSteal: spec.isSteal,
      isHeal: spec.isHeal,
    });
  }
  return lines;
}

export async function fetchClassSpells(breedId: number): Promise<LiveClassSpell[]> {
  if (classSpellsCache.has(breedId)) return classSpellsCache.get(breedId)!;

  try {
    const varRes = await fetchJson<{ data: Array<{ spells?: any[] }> }>(
      `${BASE}/spell-variants?breedId=${breedId}&$limit=30`
    );

    const spellMeta: Array<{
      id: number;
      name: string;
      description: string;
      iconUrl: string;
      lastLevelId: number;
    }> = [];
    const seen = new Set<number>();

    for (const v of varRes.data || []) {
      for (const sp of v.spells || []) {
        if (!sp?.id || seen.has(sp.id)) continue;
        seen.add(sp.id);
        const lvls: number[] = Array.isArray(sp.spellLevels) ? sp.spellLevels : [];
        if (lvls.length === 0) continue;
        spellMeta.push({
          id: sp.id,
          name: sp.name?.fr || `Sort #${sp.id}`,
          description: sp.description?.fr || '',
          iconUrl: sp.img || (sp.iconId ? `${BASE}/img/spells/sort_${sp.iconId}.png` : ''),
          lastLevelId: lvls[lvls.length - 1],
        });
      }
    }

    // Batch-fetch all max-rank spell-levels in 1-2 parallel requests
    const levelMap = new Map<number, any>();
    const ids = spellMeta.map((s) => s.lastLevelId);
    const chunks: number[][] = [];
    for (let i = 0; i < ids.length; i += 35) chunks.push(ids.slice(i, i + 35));

    await Promise.all(
      chunks.map(async (chunk) => {
        const qs = chunk.map((id) => `id[$in][]=${id}`).join('&');
        const res = await fetchJson<{ data: any[] }>(`${BASE}/spell-levels?${qs}&$limit=50`);
        for (const sl of res.data || []) {
          levelMap.set(Number(sl.id), sl);
        }
      })
    );

    const parsed: LiveClassSpell[] = [];
    for (const sm of spellMeta) {
      const sl = levelMap.get(sm.lastLevelId);
      if (!sl) continue;
      const normalLines = parseSpellEffects(sl.effects || []);
      const critLines = parseSpellEffects(sl.criticalEffect || []);
      parsed.push({
        id: sm.id,
        name: sm.name,
        description: sm.description,
        iconUrl: sm.iconUrl,
        apCost: Number(sl.apCost || 0),
        minRange: Number(sl.minRange || 0),
        range: Number(sl.range || 0),
        critProb: Number(sl.criticalHitProbability || 0),
        maxCastPerTurn: Number(sl.maxCastPerTurn || 0),
        maxCastPerTarget: Number(sl.maxCastPerTarget || 0),
        normalLines,
        critLines: critLines.length > 0 ? critLines : normalLines,
      });
    }

    // Put damage-dealing spells first, then utility/heal spells
    parsed.sort((a, b) => {
      const aDmg = a.normalLines.some((l) => !l.isHeal) ? 1 : 0;
      const bDmg = b.normalLines.some((l) => !l.isHeal) ? 1 : 0;
      if (aDmg !== bDmg) return bDmg - aDmg;
      return a.name.localeCompare(b.name, 'fr');
    });

    classSpellsCache.set(breedId, parsed);
    return parsed;
  } catch {
    return [];
  }
}

// ==========================================
// TREASURE HUNT (CHASSE AU TRÉSOR) LIVE API
// ==========================================

/** Official DofusDB direction codes: 0 = Droite (Est), 2 = Bas (Sud), 4 = Gauche (Ouest), 6 = Haut (Nord) */
export type TreasureDirection = 0 | 2 | 4 | 6;

export interface TreasureClueCandidate {
  poiId: number;
  name: string;
  x: number;
  y: number;
  distance: number;
  allMatches: Array<{ x: number; y: number; distance: number }>;
}

export interface TreasureHuntLineResult {
  x: number;
  y: number;
  direction: TreasureDirection;
  clues: TreasureClueCandidate[];
  mapsByDistance: Record<number, { x: number; y: number; poiCount: number }>;
  totalMapsWithClues: number;
}

const treasureHuntCache = new Map<string, TreasureHuntLineResult>();
let allPoisCache: Array<{ id: number; name: string }> | null = null;

export async function fetchTreasureHuntClues(
  x: number,
  y: number,
  direction: TreasureDirection,
  world = 1
): Promise<TreasureHuntLineResult> {
  const key = `${x},${y},${direction},${world}`;
  const cached = treasureHuntCache.get(key);
  if (cached) return cached;

  try {
    const res = await fetchJson<{
      data: Array<{
        id: number;
        posX: number;
        posY: number;
        pois?: Array<{ id: number; name?: { fr?: string } }>;
      }>;
    }>(`${BASE}/treasure-hunt?x=${x}&y=${y}&direction=${direction}&world=${world}&$limit=50`);

    // Sort maps strictly by distance ascending so the FIRST match is ALWAYS the official Dofus target map!
    const validMaps = (res.data || [])
      .map((m) => {
        const dist = Math.abs(m.posX - x) + Math.abs(m.posY - y);
        return {
          posX: Number(m.posX),
          posY: Number(m.posY),
          distance: dist,
          pois: Array.isArray(m.pois) ? m.pois : [],
        };
      })
      .filter((m) => m.distance >= 1 && m.distance <= 10)
      .sort((a, b) => a.distance - b.distance);

    const mapsByDistance: Record<number, { x: number; y: number; poiCount: number }> = {};
    const clueMap = new Map<number, TreasureClueCandidate>();

    for (const m of validMaps) {
      if (!mapsByDistance[m.distance]) {
        mapsByDistance[m.distance] = { x: m.posX, y: m.posY, poiCount: m.pois.length };
      } else {
        mapsByDistance[m.distance].poiCount += m.pois.length;
      }

      for (const poi of m.pois) {
        const poiId = Number(poi.id);
        const name = poi.name?.fr?.trim();
        if (!poiId || !name) continue;

        const existing = clueMap.get(poiId);
        if (!existing) {
          clueMap.set(poiId, {
            poiId,
            name,
            x: m.posX,
            y: m.posY,
            distance: m.distance,
            allMatches: [{ x: m.posX, y: m.posY, distance: m.distance }],
          });
        } else {
          const alreadyHasCoord = existing.allMatches.some((a) => a.x === m.posX && a.y === m.posY);
          if (!alreadyHasCoord) {
            existing.allMatches.push({ x: m.posX, y: m.posY, distance: m.distance });
          }
        }
      }
    }

    const clues = Array.from(clueMap.values()).sort((a, b) => {
      if (a.distance !== b.distance) return a.distance - b.distance;
      return a.name.localeCompare(b.name, 'fr');
    });

    const result: TreasureHuntLineResult = {
      x,
      y,
      direction,
      clues,
      mapsByDistance,
      totalMapsWithClues: Object.keys(mapsByDistance).length,
    };

    treasureHuntCache.set(key, result);
    return result;
  } catch {
    return {
      x,
      y,
      direction,
      clues: [],
      mapsByDistance: {},
      totalMapsWithClues: 0,
    };
  }
}

export async function fetchAllTreasurePois(): Promise<Array<{ id: number; name: string }>> {
  if (allPoisCache) return allPoisCache;
  try {
    const [p1, p2, p3, p4] = await Promise.all([
      fetchJson<{ data: Array<{ id: number; name?: { fr?: string } }> }>(`${BASE}/point-of-interest?$limit=50&$skip=0`),
      fetchJson<{ data: Array<{ id: number; name?: { fr?: string } }> }>(`${BASE}/point-of-interest?$limit=50&$skip=50`),
      fetchJson<{ data: Array<{ id: number; name?: { fr?: string } }> }>(`${BASE}/point-of-interest?$limit=50&$skip=100`),
      fetchJson<{ data: Array<{ id: number; name?: { fr?: string } }> }>(`${BASE}/point-of-interest?$limit=50&$skip=150`),
    ]);
    const list = [...p1.data, ...p2.data, ...p3.data, ...p4.data]
      .map((p) => ({ id: Number(p.id), name: p.name?.fr?.trim() || '' }))
      .filter((p) => p.name.length > 0)
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    allPoisCache = list;
    return list;
  } catch {
    return [];
  }
}

// ==========================================
// ÉTERNELLE MOISSON (DOFUS OCRE — 286 ARCHIMONSTRES + 51 GARDIENS)
// ==========================================

export interface OcreMonsterEntry {
  id: number;
  name: string;
  stepNumber: number; // Official Otomaï step (1..18 in quest 439)
  kind: 'archimonstre' | 'gardien';
  level: number;
  imgUrl: string;
  subareaId: number | null;
  subareaName: string;
}

const OCRE_CACHE_KEY = 'dodex_ocre_catalog_v1';
let ocreMemoryCache: OcreMonsterEntry[] | null = null;
const subareaCoordCache = new Map<number, { x: number; y: number } | null>();

export async function fetchOcreMonsters(): Promise<OcreMonsterEntry[]> {
  if (ocreMemoryCache) return ocreMemoryCache;

  try {
    const raw = localStorage.getItem(OCRE_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length >= 280) {
        ocreMemoryCache = parsed;
        return parsed;
      }
    }
  } catch {
    // ignore cache error
  }

  try {
    const quest = await fetchJson<{
      steps?: Array<{
        objectives?: Array<{
          parameters?: { parameter1?: number };
        }>;
      }>;
    }>(`${BASE}/quests/439`);

    const stepMonsterPairs: Array<{ monsterId: number; stepNumber: number; kind: 'archimonstre' | 'gardien' }> = [];
    const seen = new Set<number>();

    const steps = quest.steps || [];
    for (let sIdx = 0; sIdx < Math.min(steps.length, 18); sIdx++) {
      const stepNumber = sIdx + 1;
      const kind: 'archimonstre' | 'gardien' = stepNumber <= 3 ? 'gardien' : 'archimonstre';
      for (const obj of steps[sIdx].objectives || []) {
        const mId = Number(obj.parameters?.parameter1 || 0);
        if (!mId || seen.has(mId)) continue;
        seen.add(mId);
        stepMonsterPairs.push({ monsterId: mId, stepNumber, kind });
      }
    }

    const monsterMap = new Map<number, any>();
    const allIds = stepMonsterPairs.map((p) => p.monsterId);
    const mChunks: number[][] = [];
    for (let i = 0; i < allIds.length; i += 45) mChunks.push(allIds.slice(i, i + 45));

    await Promise.all(
      mChunks.map(async (chunk) => {
        const qs = chunk.map((id) => `id[$in][]=${id}`).join('&');
        const res = await fetchJson<{ data: any[] }>(`${BASE}/monsters?${qs}&$limit=50`);
        for (const m of res.data || []) {
          monsterMap.set(Number(m.id), m);
        }
      })
    );

    const uniqueSubareas = new Set<number>();
    for (const m of monsterMap.values()) {
      const sa = Array.isArray(m.subareas) && m.subareas.length > 0 ? Number(m.subareas[0]) : 0;
      if (sa > 0) uniqueSubareas.add(sa);
    }

    const subareaNames = new Map<number, string>();
    const saList = Array.from(uniqueSubareas);
    const saChunks: number[][] = [];
    for (let i = 0; i < saList.length; i += 45) saChunks.push(saList.slice(i, i + 45));

    await Promise.all(
      saChunks.map(async (chunk) => {
        const qs = chunk.map((id) => `id[$in][]=${id}`).join('&');
        const res = await fetchJson<{ data: Array<{ id: number; name?: { fr?: string } }> }>(
          `${BASE}/subareas?${qs}&$limit=50`
        );
        for (const sa of res.data || []) {
          if (sa.name?.fr) subareaNames.set(Number(sa.id), sa.name.fr);
        }
      })
    );

    const entries: OcreMonsterEntry[] = [];
    for (const pair of stepMonsterPairs) {
      const m = monsterMap.get(pair.monsterId);
      if (!m) continue;
      const saId = Array.isArray(m.subareas) && m.subareas.length > 0 ? Number(m.subareas[0]) : null;
      const lvl = Number(m.grades?.[m.grades.length - 1]?.level || m.grades?.[0]?.level || 1);
      entries.push({
        id: pair.monsterId,
        name: m.name?.fr || `Monstre #${pair.monsterId}`,
        stepNumber: pair.stepNumber,
        kind: pair.kind,
        level: lvl,
        imgUrl: m.img || (m.gfxId ? `${BASE}/img/monsters/${m.gfxId}.png` : ''),
        subareaId: saId,
        subareaName: (saId && subareaNames.get(saId)) || 'Monde des Douze',
      });
    }

    ocreMemoryCache = entries;
    try {
      localStorage.setItem(OCRE_CACHE_KEY, JSON.stringify(entries));
    } catch {
      // ignore storage quota
    }
    return entries;
  } catch {
    return [];
  }
}

export async function fetchSubareaCoord(subareaId: number): Promise<{ x: number; y: number } | null> {
  if (subareaCoordCache.has(subareaId)) {
    return subareaCoordCache.get(subareaId) || null;
  }
  try {
    const res = await fetchJson<{ data: Array<{ posX: number; posY: number }> }>(
      `${BASE}/map-positions?subAreaId=${subareaId}&worldMap=1&$limit=5`
    );
    const first = res.data?.[0];
    if (first && typeof first.posX === 'number' && typeof first.posY === 'number') {
      const coord = { x: first.posX, y: first.posY };
      subareaCoordCache.set(subareaId, coord);
      return coord;
    }
    subareaCoordCache.set(subareaId, null);
    return null;
  } catch {
    return null;
  }
}

// ==========================================
// UNIVERSAL DOFUSBOOK / TEXT BUILD IMPORTER (LIVE DOFUSDB RESOLUTION)
// ==========================================

const WEAPON_TYPE_IDS = new Set([2, 3, 4, 5, 6, 7, 8, 19, 20, 21, 22, 114, 271]);
const DOFUS_TYPE_IDS = new Set([23, 151, 217]);
const PET_TYPE_IDS = new Set([18, 121, 196, 331, 332, 333]);

export interface ResolvedImportItem {
  dofusdbId: number;
  name: string;
  level: number;
  iconUrl: string;
  typeId: number;
  slot:
    | 'Coiffe'
    | 'Cape'
    | 'Amulette'
    | 'Anneau 1'
    | 'Anneau 2'
    | 'Ceinture'
    | 'Bottes'
    | 'Arme'
    | 'Bouclier'
    | 'Familier'
    | 'Dofus';
  exo?: string;
}

export interface DofusBookImportResult {
  matched: ResolvedImportItem[];
  unmatchedLines: string[];
  isUrlOnly: boolean;
  detectedUrl?: string;
}

function detectExoFromText(raw: string): string | undefined {
  const low = raw.toLowerCase();
  if (/\b(exo\s*pa|\+1\s*pa|\bpa\b)\b/.test(low) && /exo|fm|\+1/.test(low)) return 'Exo PA';
  if (/\b(exo\s*pm|\+1\s*pm|\bpm\b)\b/.test(low) && /exo|fm|\+1/.test(low)) return 'Exo PM';
  if (/\b(exo\s*po|\+1\s*po|\bpo\b)\b/.test(low) && /exo|fm|\+1/.test(low)) return 'Exo PO';
  if (/do\s*sort|%\s*sort/.test(low)) return '% Do Sorts';
  if (/do\s*dist|%\s*dist/.test(low)) return '% Do Dist';
  if (/do\s*m[êe]l[ée]e|%\s*m[êe]l[ée]e/.test(low)) return '% Do Mêlée';
  if (/r[ée]s\s*dist|%\s*r[ée]s/.test(low)) return '% Rés';
  if (/over\s*vit|\+\d+\s*vit/.test(low)) return 'Over Vita';
  if (/exo\s*crit|\+?\d+%?\s*crit/.test(low)) return 'Exo Crit';
  return undefined;
}

function mapTypeIdToSlot(typeId: number): ResolvedImportItem['slot'] | null {
  if (typeId === 16) return 'Coiffe';
  if (typeId === 17 || typeId === 81) return 'Cape';
  if (typeId === 1) return 'Amulette';
  if (typeId === 9) return 'Anneau 1';
  if (typeId === 10) return 'Ceinture';
  if (typeId === 11) return 'Bottes';
  if (typeId === 82) return 'Bouclier';
  if (PET_TYPE_IDS.has(typeId)) return 'Familier';
  if (WEAPON_TYPE_IDS.has(typeId)) return 'Arme';
  if (DOFUS_TYPE_IDS.has(typeId)) return 'Dofus';
  return null;
}

export async function resolveDofusBookTextImport(rawInput: string): Promise<DofusBookImportResult> {
  const trimmed = rawInput.trim();
  const urlMatch = trimmed.match(/https?:\/\/(?:www\.)?(?:dofusbook\.net|d-bk\.net|huzounet\.fr)\S+/i);
  const nonUrlLines = trimmed
    .split(/[\n,;•|]+/)
    .map((l) => l.replace(/https?:\/\/\S+/gi, '').trim())
    .filter((l) => l.length >= 3);

  if (urlMatch && nonUrlLines.length === 0) {
    return {
      matched: [],
      unmatchedLines: [],
      isUrlOnly: true,
      detectedUrl: urlMatch[0],
    };
  }

  // Filter out pure stat/noise lines from a full DofusBook Ctrl+A copy-paste
  const noiseRe =
    /^(\d+|niv\.?\s*\d+|lvl\.?\s*\d+|pa|pm|po|vitalit[ée]|force|intelligence|chance|agilit[ée]|puissance|sagesse|prospection|initiative|dommages|r[ée]sistances|caract[ée]ristiques|d[ée]g[âa]ts|sorts|dofusbook|equipement|[ée]quipement|panoplie|partager|exporter|copier|sauvegarder|modifier|supprimer|prix|kamas|\+\d+.*|-\d+.*)$/i;

  const candidates: Array<{ cleanName: string; rawLine: string; exo?: string }> = [];
  const seenClean = new Set<string>();

  for (const line of nonUrlLines) {
    const exo = detectExoFromText(line);
    const cleaned = line
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\b(exo\s*(pa|pm|po|crit)|over\s*vit[a-z]*|fm\s*\S+|niv\.?\s*\d+|lvl\.?\s*\d+)\b/gi, ' ')
      .replace(/^[-–—*•\d.)\s]+/, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (cleaned.length < 4 || cleaned.length > 56) continue;
    if (noiseRe.test(cleaned)) continue;
    if (/^\d[\d\s/%.,+-]*$/.test(cleaned)) continue;

    const normKey = cleaned.toLowerCase();
    if (seenClean.has(normKey)) continue;
    seenClean.add(normKey);
    candidates.push({ cleanName: cleaned, rawLine: line, exo });
    if (candidates.length >= 150) break;
  }

  const normalizeSlug = (s: string) =>
    s
      .toLowerCase()
      .replace(/œ/g, 'oe')
      .replace(/æ/g, 'ae')
      .replace(/[’'`]/g, ' ')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const matched: ResolvedImportItem[] = [];
  const unmatchedLines: string[] = [];
  let ringCount = 0;

  const addMatch = (raw: any, cand: (typeof candidates)[number]) => {
    let slot = mapTypeIdToSlot(Number(raw.typeId))!;
    if (slot === 'Anneau 1') {
      ringCount += 1;
      if (ringCount >= 2) slot = 'Anneau 2';
    }
    matched.push({
      dofusdbId: Number(raw.id),
      name: raw.name?.fr || cand.cleanName,
      level: Number(raw.level || 200),
      iconUrl: raw.img || (raw.iconId ? `${BASE}/img/items/${raw.iconId}.png` : ''),
      typeId: Number(raw.typeId),
      slot,
      exo: cand.exo,
    });
  };

  // 1. Noms exacts, demandés par paquets. DofusDB garde les apostrophes dans ses « slugs ».
  const slugOf = (name: string) =>
    name.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[’`]/g, "'")
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const exactBySlug = new Map<string, any>();
  const slugs = candidates.map((c) => slugOf(c.cleanName));
  for (let k = 0; k < slugs.length; k += 25) {
    const qs = new URLSearchParams();
    qs.set('$limit', '50');
    for (const slug of slugs.slice(k, k + 25)) qs.append('slug.fr[$in][]', slug);
    const res = await fetchJson<{ data: any[] }>(`${BASE}/items?${qs.toString()}`);
    for (const raw of res.data || []) {
      if (mapTypeIdToSlot(Number(raw.typeId)) === null) continue;
      const key = slugOf(raw.name?.fr || '');
      // Certains noms existent deux fois : garder l'objet qui a le plus d'effets.
      if ((raw.effects?.length ?? 0) >= (exactBySlug.get(key)?.effects?.length ?? -1)) exactBySlug.set(key, raw);
    }
  }
  const rest: typeof candidates = [];
  for (const cand of candidates) {
    const hit = exactBySlug.get(slugOf(cand.cleanName));
    if (hit) addMatch(hit, cand);
    else rest.push(cand);
  }

  // 2. Recherche approchée, réservée aux listes tapées à la main : sur une page entière copiée,
  //    elle prendrait des mots de menu pour des objets.
  const pastedPage = candidates.length > 28;
  if (pastedPage && matched.length >= 4) rest.length = 0;

  for (const cand of rest.slice(0, 28)) {
    const words = normalizeSlug(cand.cleanName).split(' ').filter((w) => w.length > 2 && !['des', 'les', 'aux', 'sur', 'par'].includes(w));
    if (!words.length) continue;
    const qs = new URLSearchParams();
    qs.set('$limit', '8');
    words.forEach((w, i) => qs.set(`$and[${i}][slug.fr][$search]`, w.length > 5 && w.endsWith('s') ? w.slice(0, -1) : w));
    const res = await fetchJson<{ data: any[] }>(`${BASE}/items?${qs.toString()}`);
    const valid = (res.data || []).filter((it) => mapTypeIdToSlot(Number(it.typeId)) !== null);
    if (!valid.length) {
      unmatchedLines.push(cand.cleanName);
      continue;
    }
    addMatch(valid.find((it) => normalizeSlug(it.name?.fr || '') === normalizeSlug(cand.cleanName)) || valid[0], cand);
  }

  return {
    matched,
    unmatchedLines,
    isUrlOnly: false,
    detectedUrl: urlMatch?.[0],
  };
}

// ==========================================
// 7-DAY UPCOMING ALMANAX & DUNGEON-QUEST SYNERGY (MONOCOMPTE)
// ==========================================

let upcomingAlmanaxCache: DailyAlmanax[] | null = null;
const dungeonQuestsCache = new Map<number, LiveQuestSummary[]>();

export async function fetchUpcomingAlmanax(days = 7): Promise<DailyAlmanax[]> {
  if (upcomingAlmanaxCache && upcomingAlmanaxCache.length >= days) {
    return upcomingAlmanaxCache.slice(0, days);
  }
  try {
    const arr = await cachedJson<any>(`https://api.dofusdu.de/dofus3/v1/fr/almanax?range[size]=${days}`);
    if (!Array.isArray(arr)) return [];

    const mapped: DailyAlmanax[] = arr.map((row: any) => ({
      date: String(row.date || ''),
      itemName: row.tribute?.item?.name || 'Offrande du jour',
      quantity: Number(row.tribute?.quantity || 1),
      itemIconUrl: row.tribute?.item?.image_urls?.icon || row.tribute?.item?.image_urls?.sd || '',
      bonusTitle: row.bonus?.type?.name || 'Bonus Almanax',
      bonusDesc: row.bonus?.description || '',
      kamas: Number(row.reward_kamas || 0),
    }))
      // Une copie enregistrée peut dater : les jours passés ne sont pas « à venir ».
      .filter((day) => !day.date || day.date >= new Date().toLocaleDateString('en-CA'));
    upcomingAlmanaxCache = mapped;
    return mapped;
  } catch {
    return [];
  }
}

export async function fetchDungeonRelatedQuests(dungeonId: number): Promise<LiveQuestSummary[]> {
  if (!dungeonId || dungeonId <= 0) return [];
  if (dungeonQuestsCache.has(dungeonId)) return dungeonQuestsCache.get(dungeonId)!;

  try {
    const objRes = await fetchJson<{ data: Array<{ stepId: number }> }>(
      `${BASE}/quest-objectives?need.generated.dungeons=${dungeonId}&$limit=35&$select[]=stepId`
    );
    const stepIds = Array.from(new Set((objRes.data || []).map((o) => Number(o.stepId)).filter((x) => x > 0)));
    if (stepIds.length === 0) {
      dungeonQuestsCache.set(dungeonId, []);
      return [];
    }

    const stepQs = stepIds.slice(0, 35).map((id) => `id[$in][]=${id}`).join('&');
    const stepRes = await fetchJson<{ data: Array<{ questId: number }> }>(
      `${BASE}/quest-steps?${stepQs}&$limit=40&$select[]=questId`
    );
    const questIds = Array.from(new Set((stepRes.data || []).map((s) => Number(s.questId)).filter((x) => x > 0)));
    if (questIds.length === 0) {
      dungeonQuestsCache.set(dungeonId, []);
      return [];
    }

    const qQs = questIds.slice(0, 25).map((id) => `id[$in][]=${id}`).join('&');
    const qRes = await fetchJson<{ data: any[] }>(
      `${BASE}/quests?${qQs}&$limit=30&$select[]=id&$select[]=name&$select[]=categoryId&$select[]=levelMin&$select[]=levelMax&$select[]=isDungeonQuest&$select[]=isPartyQuest`
    );

    const list: LiveQuestSummary[] = (qRes.data || [])
      .map((q) => ({
        id: Number(q.id),
        name: q.name?.fr || `Quête #${q.id}`,
        categoryId: Number(q.categoryId || 0),
        levelMin: Number(q.levelMin || 1),
        levelMax: Number(q.levelMax || 200),
        isDungeonQuest: Boolean(q.isDungeonQuest),
        isPartyQuest: Boolean(q.isPartyQuest),
      }))
      .sort((a, b) => a.levelMin - b.levelMin);

    dungeonQuestsCache.set(dungeonId, list);
    return list;
  } catch {
    return [];
  }
}
