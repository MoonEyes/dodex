import {
  Coord,
  DofusRoadmap,
  DplnHintImage,
  DplnQuestGuide,
  LiveObjective,
  LiveQuestDetail,
  LiveQuestSummary,
  QuestActionKind,
  RoadmapQuest,
} from '../types/dofus';
import { DOFUS_ROADMAPS } from '../data/roadmaps';
import { PROGRESSION_GUIDES } from '../data/progressionGuides';
import { DUNGEON_BOSSES } from '../data/dungeons';
import { findNearestZaap, Zaap } from '../data/zaaps';
import { getOfficialActionIcon } from '../data/uiIcons';
import { matchExactObjectiveHint } from '../data/questWalkthroughDetails';

const ALL_CURATED_GUIDES: DofusRoadmap[] = [...DOFUS_ROADMAPS, ...PROGRESSION_GUIDES];

export interface CuratedQuestMatch {
  roadmap: DofusRoadmap;
  phaseTitle: string;
  phaseOptimizationTip?: string;
  quest: RoadmapQuest;
}

export interface WalkthroughItem {
  id?: number;
  name: string;
  qty: number;
  iconUrl?: string;
}

export interface WalkthroughRouteInfo {
  target: Coord;
  nearestZaap: Zaap;
  zaapDistance: number;
  fromPrevDistance?: number;
  fromPrevDirection?: string;
  preferWalkFromPrev: boolean;
}

export interface WalkthroughObjectiveNode {
  /** Shared persistent validation key across Guides, Drawer, and Compact HUD */
  stepKey: string;
  /** Parent DofusDB step key (if applicable) for backward-compatible step validation */
  parentStepKey?: string;
  stageIndex: number;
  stageTitle: string;
  stageDescription?: string;
  objectiveIndex: number;
  actionKind: QuestActionKind;
  actionLabel: string;
  actionIconUrl: string;
  title: string;
  npcName?: string;
  monsterNames?: string[];
  subAreaName?: string;
  coords: Coord[];
  route?: WalkthroughRouteInfo;
  mapImgUrl?: string;
  hintImages?: DplnHintImage[];
  detailText?: string;
  dialogs?: string[];
  items: WalkthroughItem[];
  guidanceTips: Array<{ tone: 'route' | 'combat' | 'prep' | 'dialog' | 'tip'; text: string }>;
}

export interface UnifiedQuestWalkthrough {
  questId: number;
  name: string;
  level: number;
  zone: string;
  categoryId?: number;
  categoryName?: string;
  isDungeonQuest?: boolean;
  isPartyQuest?: boolean;
  combatDifficulty?: RoadmapQuest['combatDifficulty'];
  dplnSlug?: string;
  dplnUrl?: string;
  dplnTotalImages?: number;
  source: 'dpln' | 'fused' | 'live' | 'curated';
  curatedMatch?: CuratedQuestMatch;
  prerequisites: Array<{ id?: number; name: string; level?: number }>;
  prepItems: WalkthroughItem[];
  rewards: {
    kamas?: number;
    items: WalkthroughItem[];
  };
  phaseTip?: string;
  objectives: WalkthroughObjectiveNode[];
}

export const ACTION_META: Record<QuestActionKind, { label: string; color: string }> = {
  talk: { label: 'Parler', color: '#38bdf8' },
  travel: { label: 'Trajet', color: '#a855f7' },
  discover: { label: 'Explorer', color: '#c084fc' },
  fight: { label: 'Combat', color: '#f87171' },
  dungeon: { label: 'Donjon', color: '#fb923c' },
  bring_item: { label: 'Apporter', color: '#fbbf24' },
  craft: { label: 'Craft', color: '#34d399' },
  interact: { label: 'Interagir', color: '#22d3ee' },
  escort: { label: 'Escorte', color: '#60a5fa' },
  other: { label: 'Objectif', color: '#94a3b8' },
};

export function findCuratedQuestById(questId: number): CuratedQuestMatch | undefined {
  for (const roadmap of ALL_CURATED_GUIDES) {
    for (const phase of roadmap.phases) {
      const quest = phase.quests.find((q) => q.dofusdbId === questId);
      if (quest) {
        return {
          roadmap,
          phaseTitle: phase.title,
          phaseOptimizationTip: phase.optimizationTip,
          quest,
        };
      }
    }
  }
  return undefined;
}

function getCardinalDirection(fromX: number, fromY: number, toX: number, toY: number): string {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const parts: string[] = [];
  if (dy < 0) parts.push(`${Math.abs(dy)} Nord`);
  if (dy > 0) parts.push(`${dy} Sud`);
  if (dx > 0) parts.push(`${dx} Est`);
  if (dx < 0) parts.push(`${Math.abs(dx)} Ouest`);
  return parts.join(', ');
}

function computeRouteInfo(target: Coord, prevCoord?: Coord): WalkthroughRouteInfo {
  const { zaap, distance } = findNearestZaap(target.x, target.y);
  let fromPrevDistance: number | undefined;
  let fromPrevDirection: string | undefined;
  if (prevCoord) {
    fromPrevDistance = Math.abs(target.x - prevCoord.x) + Math.abs(target.y - prevCoord.y);
    if (fromPrevDistance > 0) {
      fromPrevDirection = getCardinalDirection(prevCoord.x, prevCoord.y, target.x, target.y);
    }
  }
  const preferWalkFromPrev =
    typeof fromPrevDistance === 'number' &&
    fromPrevDistance > 0 &&
    fromPrevDistance <= Math.min(5, distance + 1);

  return {
    target,
    nearestZaap: zaap,
    zaapDistance: distance,
    fromPrevDistance,
    fromPrevDirection,
    preferWalkFromPrev,
  };
}

function findMatchingBossDelock(text: string, dungeonName?: string): string | undefined {
  const hay = `${text} ${dungeonName || ''}`.toLowerCase();
  for (const boss of DUNGEON_BOSSES) {
    const bn = boss.name.toLowerCase();
    const dn = boss.dungeonName.toLowerCase();
    if ((bn.length >= 4 && hay.includes(bn)) || (dn.length >= 5 && hay.includes(dn))) {
      const firstDelock = boss.delockSteps[0];
      return firstDelock ? `Délock ${boss.name} : ${firstDelock}` : undefined;
    }
  }
  return undefined;
}

function inferActionFromText(text: string): QuestActionKind {
  const low = text.toLowerCase();
  if (/\b(donjon|boss|sanctuaire|gardien)\b/.test(low)) return 'dungeon';
  if (/\b(combat|vaincre|tuer|affronter|éliminer|eliminer|battre|monstre|vague)\b/.test(low)) return 'fight';
  if (/\b(craft|fabriquer|forger|recette)\b/.test(low)) return 'craft';
  if (/\b(ramener|rapporter|apporter|donner|préparer|preparer|drop|acheter|récolter|recolter)\b/.test(low)) return 'bring_item';
  if (/\b(escorter|accompagner)\b/.test(low)) return 'escort';
  if (/\b(cliquer|examiner|inspecter|activer|utiliser|fouiller|nid|autel)\b/.test(low)) return 'interact';
  if (/\b(parler|discuter|rencontrer|interroger|demander|chaman|gardienne)\b/.test(low)) return 'talk';
  if (/\b(rejoindre|aller|explorer|découvrir|se rendre|zaap)\b/.test(low)) return 'discover';
  return 'other';
}

function buildObjectiveGuidanceTips(
  obj: LiveObjective,
  actionKind: QuestActionKind,
  route?: WalkthroughRouteInfo,
  stepDialog?: string,
  curatedCombatTip?: string,
  curatedProTip?: string
): WalkthroughObjectiveNode['guidanceTips'] {
  const tips: WalkthroughObjectiveNode['guidanceTips'] = [];

  if (route) {
    if (route.fromPrevDistance === 0) {
      tips.push({ tone: 'route', text: 'Même map que l’étape précédente — reste sur place.' });
    } else if (route.preferWalkFromPrev && route.fromPrevDirection) {
      tips.push({
        tone: 'route',
        text: `À ${route.fromPrevDistance} map${route.fromPrevDistance! > 1 ? 's' : ''} (${route.fromPrevDirection}) — inutile de reprendre un Zaap.`,
      });
    } else if (route.zaapDistance === 0) {
      tips.push({
        tone: 'route',
        text: `Directement au Zaap ${route.nearestZaap.name} [${route.nearestZaap.x},${route.nearestZaap.y}].`,
      });
    } else {
      tips.push({
        tone: 'route',
        text: `Zaap ${route.nearestZaap.name} [${route.nearestZaap.x},${route.nearestZaap.y}] puis ${route.zaapDistance} map${route.zaapDistance > 1 ? 's' : ''}.`,
      });
    }
  }

  if (obj.dialogHint || stepDialog) {
    const dlg = (obj.dialogHint || stepDialog || '').trim();
    if (dlg.length > 0 && dlg.length <= 220) {
      tips.push({ tone: 'dialog', text: dlg });
    }
  }

  if (actionKind === 'bring_item' && obj.items && obj.items.length > 0) {
    tips.push({
      tone: 'prep',
      text: `Prépare les ${obj.items.length} ressource${obj.items.length > 1 ? 's' : ''} avant le trajet pour éviter un aller-retour HDV.`,
    });
  } else if (actionKind === 'escort') {
    tips.push({
      tone: 'tip',
      text: 'Escorte : évite les Zaaps/téléportations qui font perdre le PNJ suiveur, avance map par map.',
    });
  }

  if (actionKind === 'dungeon') {
    const delock = findMatchingBossDelock(obj.text, obj.dungeonName);
    if (delock) {
      tips.push({ tone: 'combat', text: delock });
    } else {
      tips.push({
        tone: 'prep',
        text: 'Pense à ta clef (ou Trousseau de clefs) avant d’entrer dans le donjon.',
      });
    }
  }

  if ((actionKind === 'fight' || actionKind === 'dungeon') && curatedCombatTip) {
    tips.push({ tone: 'combat', text: curatedCombatTip });
  } else if (actionKind === 'fight' && obj.monsterNames && obj.monsterNames.length > 0) {
    tips.push({
      tone: 'combat',
      text: `Cible(s) : ${obj.monsterNames.join(', ')} — vérifie ton stuff & compagnon avant de lancer.`,
    });
  }

  if (curatedProTip) {
    tips.push({ tone: 'tip', text: curatedProTip });
  }

  return tips;
}

export function buildUnifiedWalkthrough(
  liveDetail: LiveQuestDetail | null,
  curatedQuest?: RoadmapQuest | null,
  curatedMatchOverride?: CuratedQuestMatch,
  dplnGuide?: DplnQuestGuide | null,
  preferRawDofusDb = false
): UnifiedQuestWalkthrough | null {
  const questId = liveDetail?.id ?? curatedQuest?.dofusdbId;
  if (!questId) return null;

  const curatedMatch = curatedMatchOverride || findCuratedQuestById(questId);
  const rq = curatedQuest || curatedMatch?.quest;

  const objectives: WalkthroughObjectiveNode[] = [];
  const prepMap = new Map<string, WalkthroughItem>();

  const addPrep = (item: WalkthroughItem) => {
    const key = item.id ? `id:${item.id}` : `name:${item.name.toLowerCase()}`;
    const prev = prepMap.get(key);
    if (prev) {
      prev.qty = Math.max(prev.qty, item.qty);
      if (!prev.iconUrl && item.iconUrl) prev.iconUrl = item.iconUrl;
    } else {
      prepMap.set(key, { ...item });
    }
  };

  if (rq?.itemsToPrepare) {
    for (const it of rq.itemsToPrepare) {
      addPrep({ name: it.name, qty: it.qty, iconUrl: it.iconUrl });
    }
  }

  let totalKamas = 0;
  const rewardItems: WalkthroughItem[] = [];
  const seenRewardIds = new Set<number>();

  // Always harvest official DofusDB rewards & prep items (with official item icons)
  if (liveDetail && liveDetail.steps.length > 0) {
    for (const st of liveDetail.steps) {
      if (st.rewards.kamas) totalKamas += st.rewards.kamas;
      for (const rit of st.rewards.items) {
        if (!seenRewardIds.has(rit.id)) {
          seenRewardIds.add(rit.id);
          rewardItems.push(rit);
        }
      }
      for (const obj of st.objectives || []) {
        for (const it of obj.items || []) {
          addPrep(it);
        }
      }
    }
  }

  // Also parse "À prévoir" item lines from DofusPourLesNoobs if not already in prepMap
  if (dplnGuide?.prepLines?.length) {
    for (const line of dplnGuide.prepLines) {
      const m = line.match(/^(\d+)\s*[x×]\s+([^(.]{3,65})/i);
      if (m) {
        const qty = Number(m[1]);
        const name = m[2].replace(/[.;:,]+$/, '').trim();
        if (
          qty > 0 &&
          name &&
          !/^(combat|vague|qu[êe]te|donjon|alli[ée]|personnage|joueur)/i.test(name)
        ) {
          const alreadyHas = [...prepMap.values()].some(
            (p) => p.name.toLowerCase() === name.toLowerCase()
          );
          if (!alreadyHas) {
            addPrep({ name, qty });
          }
        }
      }
    }
  }

  let prevCoord: Coord | undefined;
  const useDplnSteps = Boolean(!preferRawDofusDb && dplnGuide && dplnGuide.steps.length > 0);

  if (useDplnSteps && dplnGuide) {
    let lastKnown: Coord | undefined;
    dplnGuide.steps.forEach((st, position) => {
      const actionKind = st.kind || inferActionFromText(st.detail);
      const meta = ACTION_META[actionKind];
      const coords: Coord[] = st.coords.map((c) => ({ ...c }));
      const primaryCoord = coords[0];
      const route = primaryCoord ? computeRouteInfo(primaryCoord, prevCoord) : undefined;
      if (primaryCoord) prevCoord = primaryCoord;

      const guidanceTips: WalkthroughObjectiveNode['guidanceTips'] = [];

      // 1. Only show the remaining continuation detail (never repeat the 1st sentence already shown as title!)
      if (st.detail && st.detail.length > st.title.length + 10) {
        let restDetail = st.detail;
        const cleanTitlePrefix = st.title.replace(/…$/, '').trim();
        if (cleanTitlePrefix.length >= 16 && restDetail.startsWith(cleanTitlePrefix)) {
          restDetail = restDetail.slice(cleanTitlePrefix.length).replace(/^[\s.,;–—-]+/, '').trim();
        }
        if (restDetail.length >= 14) {
          guidanceTips.push({ tone: 'tip', text: restDetail });
        }
      }

      // 2. Nearest Zaap or direct walk hint
      if (route) {
        if (route.fromPrevDistance === 0) {
          guidanceTips.push({ tone: 'route', text: 'Même map que l’étape précédente — reste sur place.' });
        } else if (route.preferWalkFromPrev && route.fromPrevDirection) {
          guidanceTips.push({
            tone: 'route',
            text: `À ${route.fromPrevDistance} map${route.fromPrevDistance! > 1 ? 's' : ''} (${route.fromPrevDirection}) — pas besoin de Zaap.`,
          });
        } else if (route.zaapDistance === 0) {
          guidanceTips.push({
            tone: 'route',
            text: `Directement au Zaap ${route.nearestZaap.name} [${route.nearestZaap.x},${route.nearestZaap.y}].`,
          });
        } else {
          guidanceTips.push({
            tone: 'route',
            text: `Zaap ${route.nearestZaap.name} [${route.nearestZaap.x},${route.nearestZaap.y}] (${route.zaapDistance} map${route.zaapDistance > 1 ? 's' : ''}).`,
          });
        }
      }

      // Pas de position sur cette étape : rappeler la dernière, sans la faire passer pour la sienne.
      if (!primaryCoord && lastKnown) {
        guidanceTips.push({ tone: 'route', text: `Dernière position indiquée : [${lastKnown.x},${lastKnown.y}].` });
      }
      if (primaryCoord) lastKnown = primaryCoord;
      if (st.section) guidanceTips.unshift({ tone: 'tip', text: st.section });

      // 3. Exact dialogue choices (« ... »)
      for (const dlg of st.dialogs.slice(0, 3)) {
        guidanceTips.push({ tone: 'dialog', text: `Répondre : « ${dlg} »` });
      }

      // 4. Boss delock / monster spell breakdown
      if (actionKind === 'dungeon') {
        const delock = findMatchingBossDelock(st.detail);
        if (delock) guidanceTips.push({ tone: 'combat', text: delock });
      }
      for (const note of st.combatNotes.slice(0, 4)) {
        guidanceTips.push({ tone: 'combat', text: note });
      }

      // 5. Inline item quantities mentioned in this specific DPLN step
      const stepItems: WalkthroughItem[] = [];
      const itemRe = /(\d+)\s*[x×]\s+([A-ZÉÈÊÀÂÎÔÙÇ][^.,;()]{2,45})/g;
      let im: RegExpExecArray | null;
      while ((im = itemRe.exec(st.detail)) !== null) {
        const qty = Number(im[1]);
        const name = im[2].trim();
        if (qty > 0 && name && !/^(combat|vague|tour|case|po|pa|pm|pv|kamas|xp)/i.test(name)) {
          const matchedPrep = [...prepMap.values()].find(
            (p) => p.name.toLowerCase() === name.toLowerCase()
          );
          if (!stepItems.some((x) => x.name.toLowerCase() === name.toLowerCase())) {
            stepItems.push({
              id: matchedPrep?.id,
              name,
              qty,
              iconUrl: matchedPrep?.iconUrl,
            });
          }
        }
      }

      objectives.push({
        stepKey: `dpln-${questId}-${st.index}`,
        stageIndex: position + 1,
        stageTitle: `Étape ${position + 1}`,
        objectiveIndex: 1,
        actionKind,
        actionLabel: meta.label,
        actionIconUrl: getOfficialActionIcon(actionKind),
        title: st.title,
        detailText: st.detail !== st.title ? st.detail : undefined,
        dialogs: st.dialogs,
        coords,
        route,
        hintImages: st.images.length > 0 ? st.images : undefined,
        mapImgUrl: st.images[0]?.url,
        items: stepItems,
        guidanceTips,
      });
    });
  } else if (liveDetail && liveDetail.steps.length > 0) {
    // Collect curated combat/pro tips to attach intelligently to matching live objectives
    const curatedCombatTips = (rq?.steps || [])
      .map((s) => s.combatTip)
      .filter((t): t is string => Boolean(t));
    const curatedProTips = (rq?.steps || [])
      .map((s) => s.proTip)
      .filter((t): t is string => Boolean(t));
    let usedCombatTip = false;
    let usedProTip = false;

    liveDetail.steps.forEach((st, sIdx) => {
      if (st.rewards.kamas) totalKamas += st.rewards.kamas;
      for (const rit of st.rewards.items) {
        if (!seenRewardIds.has(rit.id)) {
          seenRewardIds.add(rit.id);
          rewardItems.push(rit);
        }
      }

      const parentStepKey = `live-${liveDetail.id}-${st.id}`;
      const objs = st.objectives || [];

      if (objs.length === 0) {
        const actionKind = inferActionFromText(`${st.name} ${st.description}`);
        const meta = ACTION_META[actionKind];
        objectives.push({
          stepKey: parentStepKey,
          parentStepKey,
          stageIndex: sIdx + 1,
          stageTitle: st.name,
          stageDescription: st.description,
          objectiveIndex: 1,
          actionKind,
          actionLabel: meta.label,
          actionIconUrl: getOfficialActionIcon(actionKind),
          title: st.name,
          coords: [],
          items: [],
          guidanceTips: st.description ? [{ tone: 'tip', text: st.description }] : [],
        });
        return;
      }

      objs.forEach((obj, oIdx) => {
        const actionKind = obj.actionKind || inferActionFromText(obj.text);
        const meta = ACTION_META[actionKind];

        const coords: Coord[] = [];
        if (typeof obj.posX === 'number' && typeof obj.posY === 'number') {
          coords.push({
            x: obj.posX,
            y: obj.posY,
            label: obj.npcName || obj.subAreaName || st.name,
          });
        }
        if (obj.extraCoords) {
          for (const ec of obj.extraCoords) {
            if (!coords.some((c) => c.x === ec.x && c.y === ec.y)) {
              coords.push(ec);
            }
          }
        }
        // Match exact landmark / quest-specific coordinates & actionable guidance when DofusDB is vague!
        const exactHint = matchExactObjectiveHint(
          liveDetail.id,
          obj.text,
          obj.npcName,
          obj.subAreaName,
          st.name
        );
        if (coords.length === 0 && exactHint?.coords.length) {
          for (const hc of exactHint.coords) {
            coords.push(hc);
          }
        }
        // Fallback to curated DODEX guide's starting coordinates on first objective if still empty
        if (coords.length === 0 && sIdx === 0 && oIdx === 0 && rq?.steps?.[0]?.coords?.length) {
          for (const cc of rq.steps[0].coords) {
            coords.push(cc);
          }
        }
        // Also try matching curated steps for later objectives without coordinates
        if (coords.length === 0 && rq?.steps?.length) {
          const matchedCurated = rq.steps[Math.min(sIdx, rq.steps.length - 1)];
          if (matchedCurated?.coords?.length) {
            coords.push(matchedCurated.coords[0]);
          }
        }

        const primaryCoord = coords[0];
        const route = primaryCoord ? computeRouteInfo(primaryCoord, prevCoord) : undefined;
        if (primaryCoord) prevCoord = primaryCoord;

        const items: WalkthroughItem[] = (obj.items || []).map((it) => {
          addPrep(it);
          return it;
        });

        let attachedCombatTip: string | undefined;
        if (!usedCombatTip && (actionKind === 'fight' || actionKind === 'dungeon') && curatedCombatTips.length > 0) {
          attachedCombatTip = curatedCombatTips[0];
          usedCombatTip = true;
        }
        let attachedProTip: string | undefined;
        if (exactHint?.tip) {
          attachedProTip = exactHint.tip;
        } else if (!usedProTip && sIdx === 0 && oIdx === 0 && curatedProTips.length > 0) {
          attachedProTip = curatedProTips[0];
          usedProTip = true;
        }

        const guidanceTips = buildObjectiveGuidanceTips(
          obj,
          actionKind,
          route,
          oIdx === 0 ? st.dialogText : undefined,
          attachedCombatTip,
          attachedProTip
        );

        objectives.push({
          stepKey: `live-obj-${liveDetail.id}-${st.id}-${obj.id}`,
          parentStepKey,
          stageIndex: sIdx + 1,
          stageTitle: st.name,
          stageDescription: st.description,
          objectiveIndex: oIdx + 1,
          actionKind,
          actionLabel: meta.label,
          actionIconUrl: getOfficialActionIcon(actionKind),
          title: obj.text,
          npcName: obj.npcName,
          monsterNames: obj.monsterNames,
          subAreaName: obj.subAreaName,
          coords,
          route,
          mapImgUrl: obj.mapImgUrl,
          items,
          guidanceTips,
        });
      });
    });
  } else if (rq) {
    rq.steps.forEach((st, idx) => {
      const actionKind = inferActionFromText(`${st.title} ${st.description}`);
      const meta = ACTION_META[actionKind];
      const coords = st.coords || [];
      const primaryCoord = coords[0];
      const route = primaryCoord ? computeRouteInfo(primaryCoord, prevCoord) : undefined;
      if (primaryCoord) prevCoord = primaryCoord;

      const items: WalkthroughItem[] = (st.itemsNeeded || []).map((it) => {
        addPrep(it);
        return it;
      });

      const guidanceTips: WalkthroughObjectiveNode['guidanceTips'] = [];
      if (route) {
        if (route.preferWalkFromPrev && route.fromPrevDirection) {
          guidanceTips.push({
            tone: 'route',
            text: `À ${route.fromPrevDistance} map${route.fromPrevDistance! > 1 ? 's' : ''} (${route.fromPrevDirection}) de l’étape précédente.`,
          });
        } else {
          guidanceTips.push({
            tone: 'route',
            text: `Zaap ${route.nearestZaap.name} [${route.nearestZaap.x},${route.nearestZaap.y}] (${route.zaapDistance} map${route.zaapDistance > 1 ? 's' : ''}).`,
          });
        }
      }
      if (st.description) {
        guidanceTips.push({ tone: 'tip', text: st.description });
      }
      if (st.combatTip) {
        guidanceTips.push({ tone: 'combat', text: st.combatTip });
      }
      if (st.proTip) {
        guidanceTips.push({ tone: 'tip', text: st.proTip });
      }

      objectives.push({
        stepKey: st.id,
        stageIndex: idx + 1,
        stageTitle: st.title,
        objectiveIndex: 1,
        actionKind,
        actionLabel: meta.label,
        actionIconUrl: getOfficialActionIcon(actionKind),
        title: st.title,
        npcName: st.npcName,
        coords,
        route,
        mapImgUrl: st.mapImgUrl,
        items,
        guidanceTips,
      });
    });
  }

  const prerequisites: UnifiedQuestWalkthrough['prerequisites'] = [];
  if (liveDetail?.prerequisiteQuests && liveDetail.prerequisiteQuests.length > 0) {
    for (const pq of liveDetail.prerequisiteQuests) {
      prerequisites.push({ id: pq.id, name: pq.name, level: pq.levelMin });
    }
  } else if (liveDetail?.prerequisiteQuestIds && liveDetail.prerequisiteQuestIds.length > 0) {
    for (const pid of liveDetail.prerequisiteQuestIds) {
      prerequisites.push({ id: pid, name: `Quête #${pid}` });
    }
  } else if (rq?.prerequisites) {
    for (const p of rq.prerequisites) {
      prerequisites.push({ name: p });
    }
  }

  return {
    questId,
    name: liveDetail?.name || rq?.name || `Quête #${questId}`,
    level: liveDetail?.levelMin ?? rq?.level ?? 1,
    zone: rq?.zone || liveDetail?.categoryName || 'Monde des Douze',
    categoryId: liveDetail?.categoryId,
    categoryName: liveDetail?.categoryName,
    isDungeonQuest: liveDetail?.isDungeonQuest || rq?.combatDifficulty === 'Donjon',
    isPartyQuest: liveDetail?.isPartyQuest,
    combatDifficulty: rq?.combatDifficulty,
    dplnSlug: dplnGuide?.slug || rq?.dplnSlug,
    dplnUrl: dplnGuide?.url,
    dplnTotalImages: dplnGuide?.totalImages,
    source: useDplnSteps ? 'dpln' : liveDetail && rq ? 'fused' : liveDetail ? 'live' : 'curated',
    curatedMatch,
    prerequisites,
    prepItems: [...prepMap.values()],
    rewards: {
      kamas: totalKamas > 0 ? totalKamas : undefined,
      items: rewardItems,
    },
    phaseTip: curatedMatch?.phaseOptimizationTip,
    objectives,
  };
}

export function getQuestStepCompletionStats(
  objectives: WalkthroughObjectiveNode[],
  completedStepIds: string[]
): { done: number; total: number; pct: number; firstPendingIndex: number } {
  const total = objectives.length;
  if (total === 0) return { done: 0, total: 0, pct: 0, firstPendingIndex: 0 };
  let done = 0;
  let firstPendingIndex = -1;
  objectives.forEach((obj, idx) => {
    const isDone =
      completedStepIds.includes(obj.stepKey) ||
      Boolean(obj.parentStepKey && completedStepIds.includes(obj.parentStepKey));
    if (isDone) {
      done += 1;
    } else if (firstPendingIndex === -1) {
      firstPendingIndex = idx;
    }
  });
  return {
    done,
    total,
    pct: Math.round((done / total) * 100),
    firstPendingIndex: firstPendingIndex === -1 ? Math.max(0, total - 1) : firstPendingIndex,
  };
}

export function isObjectiveDone(obj: WalkthroughObjectiveNode, completedStepIds: string[]): boolean {
  return (
    completedStepIds.includes(obj.stepKey) ||
    Boolean(obj.parentStepKey && completedStepIds.includes(obj.parentStepKey))
  );
}

export function buildSeriesQuestsFromRoadmap(roadmap: DofusRoadmap): Array<{
  questId: number;
  name: string;
  level: number;
  zone: string;
  phaseTitle: string;
  phaseIndex: number;
  curatedQuest: RoadmapQuest;
}> {
  return roadmap.phases.flatMap((phase, pIdx) =>
    phase.quests.map((q) => ({
      questId: q.dofusdbId,
      name: q.name,
      level: q.level,
      zone: q.zone,
      phaseTitle: phase.title,
      phaseIndex: pIdx + 1,
      curatedQuest: q,
    }))
  );
}

export function sortCategoryQuests(quests: LiveQuestSummary[]): LiveQuestSummary[] {
  return [...quests].sort((a, b) => {
    if (a.levelMin !== b.levelMin) return a.levelMin - b.levelMin;
    return a.id - b.id;
  });
}
