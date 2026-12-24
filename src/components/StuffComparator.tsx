import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Loader2, Scale } from 'lucide-react';
import {
  DofusSlotItem,
  EquipmentSlot,
  getExoSpec,
  META_STUFFS,
  requiredLevel,
  StuffItem,
} from '../data/metaStuffs';
import { DOFUS_STAT_ICONS } from '../data/uiIcons';
import {
  fetchItemsBatch,
  fetchItemSetsBatch,
  LiveItemDetail,
  LiveItemSet,
} from '../services/dofusdb';
import { DofusPicker, PickerOption } from './DofusPicker';

export interface ComparableBuild {
  id: string;
  name: string;
  group: string;
  level: number;
  items: Partial<Record<EquipmentSlot, StuffItem>>;
  dofus: (DofusSlotItem | undefined)[];
  parcho: boolean;
  investElement: 'vit' | 'str' | 'int' | 'cha' | 'agi';
  iconUrl?: string;
}

interface StuffComparatorProps {
  creatorBuild: ComparableBuild;
  savedBuilds: ComparableBuild[];
  initialBuildBId?: string | null;
}

interface ComputedBuildStats {
  pa: number;
  pm: number;
  po: number;
  crit: number;
  vit: number;
  puiss: number;
  str: number;
  int: number;
  cha: number;
  agi: number;
  doCrit: number;
  doSort: number;
  doDist: number;
  doMelee: number;
  sag: number;
  pp: number;
  soin: number;
  tacle: number;
  fuite: number;
  resNeutre: number;
  resTerre: number;
  resFeu: number;
  resEau: number;
  resAir: number;
  activeSetNames: string[];
}

function computeStatsForBuild(
  build: ComparableBuild,
  itemMap: Map<number, LiveItemDetail>,
  setMap: Map<number, LiveItemSet>
): ComputedBuildStats {
  const lvl = Math.min(200, Math.max(1, build.level));
  const totals: Record<number, number> = {
    1: lvl >= 100 ? 7 : 6,
    23: 3,
    11: 55 + (lvl - 1) * 5,
    10: build.parcho ? 100 : 0,
    15: build.parcho ? 100 : 0,
    13: build.parcho ? 100 : 0,
    14: build.parcho ? 100 : 0,
    12: build.parcho ? 100 : 0,
    19: 0,
    18: 0,
    25: 0,
    48: 100,
    86: 0,
    49: 0,
    78: 0,
    79: 0,
    33: 0,
    34: 0,
    35: 0,
    36: 0,
    37: 0,
    112: 0,
    114: 0,
    115: 0,
  };

  const investBonus = Math.min(300, Math.floor(lvl * 1.5));
  const vitInvest = Math.max(0, lvl * 5 - investBonus * 2);
  if (build.investElement === 'vit') totals[11] += lvl * 5;
  if (build.investElement === 'str') { totals[10] += investBonus; totals[11] += vitInvest; }
  if (build.investElement === 'int') { totals[15] += investBonus; totals[11] += vitInvest; }
  if (build.investElement === 'cha') { totals[13] += investBonus; totals[11] += vitInvest; }
  if (build.investElement === 'agi') { totals[14] += investBonus; totals[11] += vitInvest; }

  const setCounts = new Map<number, number>();
  const seenForSets = new Set<number>();

  for (const item of Object.values(build.items)) {
    if (!item) continue;
    const det = itemMap.get(item.dofusdbId);
    if (det) {
      for (const [k, v] of Object.entries(det.numericStats)) {
        const cid = Number(k);
        totals[cid] = (totals[cid] || 0) + v;
      }
      if (det.itemSetId > 0 && !seenForSets.has(det.id)) {
        seenForSets.add(det.id);
        setCounts.set(det.itemSetId, (setCounts.get(det.itemSetId) || 0) + 1);
      }
    }
    const exoSpec = getExoSpec(item.exo);
    if (exoSpec) {
      for (const [k, v] of Object.entries(exoSpec.statEffects)) {
        const cid = Number(k);
        totals[cid] = (totals[cid] || 0) + v;
      }
    }
  }

  for (const d of build.dofus) {
    if (!d) continue;
    const det = itemMap.get(d.dofusdbId);
    if (!det) continue;
    for (const [k, v] of Object.entries(det.numericStats)) {
      const cid = Number(k);
      totals[cid] = (totals[cid] || 0) + v;
    }
  }

  const activeSetNames: string[] = [];
  setCounts.forEach((count, setId) => {
    if (count < 2) return;
    const s = setMap.get(setId);
    if (!s) return;
    const bonus = s.bonusesByCount[count];
    if (bonus) {
      activeSetNames.push(`${s.name} (${count})`);
      for (const [k, v] of Object.entries(bonus.numericStats)) {
        const cid = Number(k);
        totals[cid] = (totals[cid] || 0) + v;
      }
    }
  });

  return {
    pa: Math.min(12, totals[1]),
    pm: Math.min(6, totals[23]),
    po: Math.min(6, totals[19]),
    crit: totals[18],
    vit: totals[11],
    puiss: totals[25],
    str: totals[10],
    int: totals[15],
    cha: totals[13],
    agi: totals[14],
    doCrit: totals[86],
    doSort: totals[112],
    doDist: totals[114],
    doMelee: totals[115],
    sag: totals[12],
    pp: totals[48] + Math.floor(totals[13] / 10),
    soin: totals[49],
    tacle: totals[79] + Math.floor(totals[14] / 10),
    fuite: totals[78] + Math.floor(totals[14] / 10),
    resNeutre: Math.min(50, totals[37]),
    resTerre: Math.min(50, totals[33]),
    resFeu: Math.min(50, totals[34]),
    resEau: Math.min(50, totals[35]),
    resAir: Math.min(50, totals[36]),
    activeSetNames,
  };
}

export const StuffComparator: React.FC<StuffComparatorProps> = ({ creatorBuild, savedBuilds, initialBuildBId }) => {
  const allComparable = useMemo<ComparableBuild[]>(() => {
    const metas: ComparableBuild[] = META_STUFFS.map((m) => ({
      id: `meta:${m.id}`,
      name: m.name,
      group: m.levelBracket >= 200 ? 'Builds Méta 200' : 'Paliers Leveling',
      level: requiredLevel(m),
      items: Object.fromEntries(m.items.map((it) => [it.slot, it])) as Partial<Record<EquipmentSlot, StuffItem>>,
      dofus: m.dofusSlots,
      parcho: true,
      investElement:
        m.element.includes('Terre')
          ? 'str'
          : m.element.includes('Feu')
            ? 'int'
            : m.element.includes('Eau')
              ? 'cha'
              : m.element.includes('Air')
                ? 'agi'
                : m.element.includes('Tank')
                  ? 'vit'
                  : 'int',
      iconUrl: m.items[0]?.iconUrl,
    }));
    return [creatorBuild, ...savedBuilds, ...metas];
  }, [creatorBuild, savedBuilds]);

  const [buildAId, setBuildAId] = useState<string>(
    Object.keys(creatorBuild.items).length > 0 ? creatorBuild.id : `meta:${META_STUFFS[0].id}`
  );
  const [buildBId, setBuildBId] = useState<string>(initialBuildBId || `meta:${META_STUFFS[1].id}`);

  useEffect(() => {
    if (initialBuildBId) setBuildBId(initialBuildBId);
  }, [initialBuildBId]);
  const [itemMap, setItemMap] = useState<Map<number, LiveItemDetail>>(new Map());
  const [setMap, setSetMap] = useState<Map<number, LiveItemSet>>(new Map());
  const [loading, setLoading] = useState(false);

  const buildA = allComparable.find((b) => b.id === buildAId) || allComparable[0];
  const buildB = allComparable.find((b) => b.id === buildBId) || allComparable[1] || allComparable[0];

  const allIds = useMemo(() => {
    const ids: number[] = [];
    for (const b of [buildA, buildB]) {
      for (const it of Object.values(b.items)) if (it?.dofusdbId) ids.push(it.dofusdbId);
      for (const d of b.dofus) if (d?.dofusdbId) ids.push(d.dofusdbId);
    }
    return Array.from(new Set(ids));
  }, [buildA, buildB]);

  useEffect(() => {
    let mounted = true;
    if (allIds.length === 0) return;
    setLoading(true);
    fetchItemsBatch(allIds)
      .then(async (map) => {
        if (!mounted) return;
        const fresh = new Map(map);
        setItemMap(fresh);
        const setIds = Array.from(fresh.values())
          .map((d) => d.itemSetId)
          .filter((x) => x > 0);
        if (setIds.length > 0) {
          const sets = await fetchItemSetsBatch(setIds);
          if (mounted) setSetMap(new Map(sets));
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [allIds.join(',')]);

  const statsA = useMemo(() => computeStatsForBuild(buildA, itemMap, setMap), [buildA, itemMap, setMap]);
  const statsB = useMemo(() => computeStatsForBuild(buildB, itemMap, setMap), [buildB, itemMap, setMap]);

  const pickerOptions: PickerOption[] = allComparable.map((b) => ({
    value: b.id,
    label: b.name,
    badge: `Niv. ${b.level}`,
    group: b.group,
    iconUrl: b.iconUrl,
  }));

  const rows: { label: string; iconUrl: string; a: number; b: number; suffix?: string }[] = [
    { label: 'PA', iconUrl: DOFUS_STAT_ICONS.pa, a: statsA.pa, b: statsB.pa },
    { label: 'PM', iconUrl: DOFUS_STAT_ICONS.pm, a: statsA.pm, b: statsB.pm },
    { label: 'Portée', iconUrl: DOFUS_STAT_ICONS.po, a: statsA.po, b: statsB.po },
    { label: 'Critique', iconUrl: DOFUS_STAT_ICONS.crit, a: statsA.crit, b: statsB.crit, suffix: '%' },
    { label: 'Vitalité', iconUrl: DOFUS_STAT_ICONS.vitality, a: statsA.vit, b: statsB.vit },
    { label: 'Puissance', iconUrl: DOFUS_STAT_ICONS.power, a: statsA.puiss, b: statsB.puiss },
    { label: 'Force', iconUrl: DOFUS_STAT_ICONS.strength, a: statsA.str, b: statsB.str },
    { label: 'Intelligence', iconUrl: DOFUS_STAT_ICONS.intelligence, a: statsA.int, b: statsB.int },
    { label: 'Chance', iconUrl: DOFUS_STAT_ICONS.chance, a: statsA.cha, b: statsB.cha },
    { label: 'Agilité', iconUrl: DOFUS_STAT_ICONS.agility, a: statsA.agi, b: statsB.agi },
    { label: 'Do Critiques', iconUrl: DOFUS_STAT_ICONS.critDamage, a: statsA.doCrit, b: statsB.doCrit },
    { label: '% Do Sorts', iconUrl: DOFUS_STAT_ICONS.damage, a: statsA.doSort, b: statsB.doSort, suffix: '%' },
    { label: '% Do Distance', iconUrl: DOFUS_STAT_ICONS.po, a: statsA.doDist, b: statsB.doDist, suffix: '%' },
    { label: '% Do Mêlée', iconUrl: DOFUS_STAT_ICONS.strength, a: statsA.doMelee, b: statsB.doMelee, suffix: '%' },
    { label: 'Sagesse', iconUrl: DOFUS_STAT_ICONS.wisdom, a: statsA.sag, b: statsB.sag },
    { label: 'Prospection', iconUrl: DOFUS_STAT_ICONS.prospecting, a: statsA.pp, b: statsB.pp },
    { label: 'Soins', iconUrl: DOFUS_STAT_ICONS.heal, a: statsA.soin, b: statsB.soin },
    { label: 'Tacle', iconUrl: DOFUS_STAT_ICONS.tackle, a: statsA.tacle, b: statsB.tacle },
    { label: 'Fuite', iconUrl: DOFUS_STAT_ICONS.escape, a: statsA.fuite, b: statsB.fuite },
    { label: 'Rés Neutre', iconUrl: DOFUS_STAT_ICONS.resNeutral, a: statsA.resNeutre, b: statsB.resNeutre, suffix: '%' },
    { label: 'Rés Terre', iconUrl: DOFUS_STAT_ICONS.resEarth, a: statsA.resTerre, b: statsB.resTerre, suffix: '%' },
    { label: 'Rés Feu', iconUrl: DOFUS_STAT_ICONS.resFire, a: statsA.resFeu, b: statsB.resFeu, suffix: '%' },
    { label: 'Rés Eau', iconUrl: DOFUS_STAT_ICONS.resWater, a: statsA.resEau, b: statsB.resEau, suffix: '%' },
    { label: 'Rés Air', iconUrl: DOFUS_STAT_ICONS.resAir, a: statsA.resAir, b: statsB.resAir, suffix: '%' },
  ];

  const renderGearStrip = (b: ComparableBuild, accent: string, setNames: string[]) => (
    <div className="dofus-panel" style={{ padding: 11, borderColor: `color-mix(in srgb, ${accent} 38%, transparent)` }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
        {Object.values(b.items)
          .filter((x): x is StuffItem => Boolean(x))
          .map((it) => {
            const exo = getExoSpec(it.exo);
            return (
              <div
                key={it.slot} className="work-mini"
                title={`${it.slot}: ${it.name}${exo ? ` (${exo.label})` : ''}`}
                style={{
                  position: 'relative',
                  width: 36,
                  height: 36,
                  borderRadius: 8,
                  background: 'rgba(0,0,0,0.6)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <img src={it.iconUrl} alt={it.name} style={{ width: 28, height: 28, objectFit: 'contain' }} />
                {exo && (
                  <span
                    className="exo-tag"
                    style={{ background: exo.color, color: exo.textColor, fontSize: 7, padding: '0 3px' }}
                  >
                    {exo.shortLabel}
                  </span>
                )}
              </div>
            );
          })}
        {Object.values(b.items).length === 0 && (
          <span style={{ fontSize: 11, color: 'var(--kg-text-dim)' }}>Aucun objet équipé dans ce build</span>
        )}
      </div>
      {setNames.length > 0 && (
        <div style={{ fontSize: 10, color: 'var(--kg-accent)', marginTop: 7 }}>
          Panoplies : {setNames.join(' • ')}
        </div>
      )}
    </div>
  );

  return (
    <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
      {/* Open Airy Comparator Header */}
      <div className="dodex-page-header" style={{ padding: '2px 2px 14px', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Scale size={16} style={{ color: 'var(--kg-ambient-1)' }} />
            <div>
              <span className="font-dofus" style={{ fontSize: 16, fontWeight: 800, color: '#faf9fd', letterSpacing: '-0.02em' }}>
                Comparateur de builds
              </span>
              <span style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginLeft: 8 }}>
                Écart central = A − B · Vert si A est supérieur, rouge si B est supérieur
              </span>
            </div>
          </div>
          {loading && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--kg-text-muted)' }}>
              <Loader2 size={12} style={{ animation: 'spin 1s linear infinite', color: 'var(--kg-accent)' }} /> Calcul…
            </span>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)', gap: 10, alignItems: 'center' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--kg-accent)', marginBottom: 4 }}>
              Build A · Référence
            </div>
            <DofusPicker value={buildA.id} options={pickerOptions} onChange={setBuildAId} />
          </div>

          <button
            type="button"
            className="dofus-btn-icon"
            style={{ marginTop: 16 }}
            title="Inverser Build A et Build B"
            onClick={() => {
              setBuildAId(buildB.id);
              setBuildBId(buildA.id);
            }}
          >
            <ArrowLeftRight size={14} />
          </button>

          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--kg-secondary)', marginBottom: 4 }}>
              Build B · Comparé
            </div>
            <DofusPicker value={buildB.id} options={pickerOptions} onChange={setBuildBId} />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
          {renderGearStrip(buildA, 'var(--kg-accent)', statsA.activeSetNames)}
          {renderGearStrip(buildB, 'var(--kg-secondary)', statsB.activeSetNames)}
        </div>
      </div>

      {/* Stat Comparison Table with Visual Differential Bars (+ / -) */}
      <div className="dofus-panel" style={{ padding: 14 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '8px 16px' }}>
          {rows.map((r) => {
            const diff = r.a - r.b;
            const maxAbs = Math.max(Math.abs(r.a), Math.abs(r.b), 1);
            const barPct = Math.min(100, Math.round((Math.abs(diff) / maxAbs) * 100));
            const diffColor = diff > 0 ? '#4ade80' : diff < 0 ? '#fb7185' : 'var(--kg-text-dim)';
            const sfx = r.suffix || '';
            return (
              <div
                key={r.label}
                className="dodex-surface-quiet compare-line"
                style={{
                  position: 'relative',
                  overflow: 'hidden',
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0, 1fr) 16% 23% 16%',
                  alignItems: 'center',
                  padding: '7px 10px 8px',
                  fontSize: 11.5,
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--kg-text-muted)', fontWeight: 500 }}>
                  <img src={r.iconUrl} alt="" style={{ width: 14, height: 14, objectFit: 'contain' }} />
                  {r.label}
                </span>
                <strong className="tabular-nums" style={{ textAlign: 'right', color: diff > 0 ? '#faf9fd' : '#cbd5e1' }}>
                  {r.a.toLocaleString('fr-FR')}{sfx}
                </strong>
                <span
                  className="tabular-nums"
                  style={{
                    textAlign: 'center',
                    fontWeight: 800,
                    fontSize: 10.5,
                    color: diffColor,
                    padding: '1px 6px',
                    borderRadius: 999,
                    background: diff > 0 ? 'rgba(34,197,94,0.12)' : diff < 0 ? 'rgba(244,63,94,0.12)' : 'transparent',
                    margin: '0 4px',
                  }}
                >
                  {diff > 0 ? `+${diff}${sfx}` : diff < 0 ? `${diff}${sfx}` : '='}
                </span>
                <strong className="tabular-nums" style={{ textAlign: 'right', color: diff < 0 ? '#faf9fd' : '#94a3b8' }}>
                  {r.b.toLocaleString('fr-FR')}{sfx}
                </strong>

                {/* Center-anchored visual differential bar */}
                {diff !== 0 && (
                  <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, background: 'rgba(255,255,255,0.025)' }}>
                    <div
                      style={{
                        position: 'absolute',
                        top: 0,
                        bottom: 0,
                        left: diff > 0 ? '50%' : `${50 - Math.max(4, barPct / 2)}%`,
                        width: `${Math.max(4, barPct / 2)}%`,
                        background: diffColor,
                        opacity: 0.78,
                        transition: 'width .3s ease, left .3s ease',
                      }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
