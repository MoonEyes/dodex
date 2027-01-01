import { FilterGroup, SectionNav, ChoicePanel } from './EclipseNav';
import React, { useEffect, useMemo, useState } from 'react';
import { Crosshair, Plus, RotateCcw, Search, Shield, Zap } from 'lucide-react';
import { Flame, Loader2, Swords, Trash2 } from './DofusGlyphs';
import { DOFUS_CLASSES, getClassById } from '../data/classes';
import { DOFUS_STAT_ICONS, DOFUS_UI_ICONS } from '../data/uiIcons';
import {
  fetchClassSpells,
  LiveClassSpell,
  LiveItemDetail,
  LiveSpellDamageLine,
} from '../services/dofusdb';
import { DofusPicker, PickerOption } from './DofusPicker';

export interface LiveCombatStats {
  pa: number;
  crit: number;
  puiss: number;
  str: number;
  int: number;
  cha: number;
  agi: number;
  doCrit: number;
  doSort: number;
  doDist: number;
  doMelee: number;
}

interface ComboEntry {
  uid: string;
  spellId: number;
  name: string;
  iconUrl: string;
  apCost: number;
  critProb: number;
  isWeapon?: boolean;
  normalLines: LiveSpellDamageLine[];
  critLines: LiveSpellDamageLine[];
  casts: number;
}

const EL_META: Record<
  LiveSpellDamageLine['element'],
  { color: string; iconUrl: string; statKey: keyof LiveCombatStats }
> = {
  Terre: { color: '#d97706', iconUrl: DOFUS_STAT_ICONS.strength, statKey: 'str' },
  Feu: { color: '#ef4444', iconUrl: DOFUS_STAT_ICONS.intelligence, statKey: 'int' },
  Eau: { color: '#38bdf8', iconUrl: DOFUS_STAT_ICONS.chance, statKey: 'cha' },
  Air: { color: '#22c55e', iconUrl: DOFUS_STAT_ICONS.agility, statKey: 'agi' },
  Neutre: { color: '#94a3b8', iconUrl: DOFUS_STAT_ICONS.strength, statKey: 'str' },
};

interface DamageSimulatorProps {
  classId: number;
  onChangeClass: (classId: number) => void;
  buildName: string;
  stats: LiveCombatStats;
  equippedWeapon?: LiveItemDetail | null;
}

export const DamageSimulator: React.FC<DamageSimulatorProps> = ({
  classId,
  onChangeClass,
  buildName,
  stats,
  equippedWeapon,
}) => {
  const [classSpells, setClassSpells] = useState<LiveClassSpell[]>([]);
  const [loadingSpells, setLoadingSpells] = useState<boolean>(true);
  const [elemFilter, setElemFilter] = useState<string>('Dégâts');
  const [spellSearch, setSpellSearch] = useState<string>('');
  const [combo, setCombo] = useState<ComboEntry[]>([]);

  const [poutchRes, setPoutchRes] = useState<number>(20);
  const [rangeMode, setRangeMode] = useState<'distance' | 'melee'>('distance');
  const [bonusPuiss, setBonusPuiss] = useState<number>(0);
  const [bonusDomFixe, setBonusDomFixe] = useState<number>(95);
  const [vulnPct, setVulnPct] = useState<number>(0);

  const resistanceId = React.useId();
  const cls = getClassById(classId);

  useEffect(() => {
    let mounted = true;
    setLoadingSpells(true);
    fetchClassSpells(classId)
      .then((list) => {
        if (!mounted) return;
        setClassSpells(list);
        // Pre-populate a realistic starter combo with the first 2 damage spells of this class
        const dmgSpells = list.filter((s) => s.normalLines.some((l) => !l.isHeal));
        const starters: ComboEntry[] = dmgSpells.slice(0, 2).map((sp, i) => ({
          uid: `start-${sp.id}-${i}`,
          spellId: sp.id,
          name: sp.name,
          iconUrl: sp.iconUrl,
          apCost: sp.apCost,
          critProb: sp.critProb,
          normalLines: sp.normalLines,
          critLines: sp.critLines,
          casts: i === 0 ? 2 : 1,
        }));
        setCombo(starters);
      })
      .finally(() => {
        if (mounted) setLoadingSpells(false);
      });
    return () => {
      mounted = false;
    };
  }, [classId]);

  const computeHit = (
    normalLines: LiveSpellDamageLine[],
    critLines: LiveSpellDamageLine[],
    baseCritProb: number,
    apCost: number,
    isWeapon = false
  ) => {
    const typeMod = isWeapon ? 1 : 1 + stats.doSort / 100;
    const rangeMod = rangeMode === 'distance' ? 1 + stats.doDist / 100 : 1 + stats.doMelee / 100;
    const resMod = Math.max(0.5, 1 - poutchRes / 100);
    const vulnMod = 1 + vulnPct / 100;
    const finalMult = typeMod * rangeMod * resMod * vulnMod;

    let normMin = 0;
    let normMax = 0;
    let critMin = 0;
    let critMax = 0;

    for (const line of normalLines) {
      if (line.isHeal) continue;
      const elemStat = stats[EL_META[line.element].statKey] as number;
      const mult = 1 + Math.max(0, elemStat + stats.puiss + bonusPuiss) / 100;
      normMin += Math.max(0, Math.floor((line.min * mult + bonusDomFixe) * finalMult));
      normMax += Math.max(0, Math.floor((line.max * mult + bonusDomFixe) * finalMult));
    }

    for (const line of critLines) {
      if (line.isHeal) continue;
      const elemStat = stats[EL_META[line.element].statKey] as number;
      const mult = 1 + Math.max(0, elemStat + stats.puiss + bonusPuiss) / 100;
      critMin += Math.max(0, Math.floor((line.min * mult + bonusDomFixe + stats.doCrit) * finalMult));
      critMax += Math.max(0, Math.floor((line.max * mult + bonusDomFixe + stats.doCrit) * finalMult));
    }

    const effCrit = baseCritProb > 0 ? Math.min(100, Math.max(0, baseCritProb + stats.crit)) : 0;
    const avgNorm = (normMin + normMax) / 2;
    const avgCrit = (critMin + critMax) / 2;
    const expected = Math.round(avgNorm * (1 - effCrit / 100) + avgCrit * (effCrit / 100));
    const perAp = apCost > 0 ? Math.round(expected / apCost) : expected;

    return { normMin, normMax, critMin, critMax, effCrit, expected, perAp };
  };

  const addSpellToCombo = (sp: LiveClassSpell) => {
    setCombo((prev) => {
      const existing = prev.find((c) => c.spellId === sp.id && !c.isWeapon);
      if (existing) {
        return prev.map((c) => (c.uid === existing.uid ? { ...c, casts: Math.min(6, c.casts + 1) } : c));
      }
      return [
        ...prev,
        {
          uid: `sp-${sp.id}-${Date.now()}`,
          spellId: sp.id,
          name: sp.name,
          iconUrl: sp.iconUrl,
          apCost: sp.apCost,
          critProb: sp.critProb,
          normalLines: sp.normalLines,
          critLines: sp.critLines,
          casts: 1,
        },
      ];
    });
  };

  const addWeaponToCombo = () => {
    if (!equippedWeapon?.weaponLines?.length) return;
    const normLines: LiveSpellDamageLine[] = equippedWeapon.weaponLines.map((w) => ({
      min: w.min,
      max: w.max,
      element: w.element,
      isSteal: w.isSteal,
    }));
    const bonus = equippedWeapon.critBonus || 0;
    const critLines: LiveSpellDamageLine[] = normLines.map((l) => ({
      ...l,
      min: l.min + bonus,
      max: l.max + bonus,
    }));
    setCombo((prev) => [
      ...prev,
      {
        uid: `wpn-${equippedWeapon.id}-${Date.now()}`,
        spellId: equippedWeapon.id,
        name: equippedWeapon.name,
        iconUrl: equippedWeapon.iconUrl,
        apCost: equippedWeapon.apCost || 4,
        critProb: equippedWeapon.critProb || 15,
        isWeapon: true,
        normalLines: normLines,
        critLines,
        casts: 1,
      },
    ]);
  };

  const filteredSpells = useMemo(() => {
    const q = spellSearch.trim().toLowerCase();
    return classSpells.filter((sp) => {
      if (q && !sp.name.toLowerCase().includes(q)) return false;
      const dmgLines = sp.normalLines.filter((l) => !l.isHeal);
      if (elemFilter === 'Dégâts') return dmgLines.length > 0;
      if (elemFilter === 'Tous') return true;
      return dmgLines.some((l) => l.element === elemFilter);
    });
  }, [classSpells, elemFilter, spellSearch]);

  const comboResults = useMemo(
    () =>
      combo.map((entry) => ({
        entry,
        ...computeHit(entry.normalLines, entry.critLines, entry.critProb, entry.apCost, entry.isWeapon),
      })),
    [combo, stats, poutchRes, rangeMode, bonusPuiss, bonusDomFixe, vulnPct]
  );

  const totalTurnAp = comboResults.reduce((s, r) => s + r.entry.apCost * r.entry.casts, 0);
  const totalTurnDmg = comboResults.reduce((s, r) => s + r.expected * r.entry.casts, 0);
  const maxHit = Math.max(1, ...comboResults.map((r) => r.critMax));

  const classOptions: PickerOption[] = DOFUS_CLASSES.map((c) => ({
    value: String(c.id),
    label: c.name,
    iconUrl: c.symbolUrl,
    accentColor: c.color,
  }));

  return (
    <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* TOP BAR: CLASS SPELLS + POUTCH CONTROLS + TURN COMBO SUMMARY */}
      <div className="dofus-panel-accent" style={{ padding: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', flex: '1 1 540px' }}>
            <div style={{ flex: '1 1 300px' }}>
              <h3 className="font-dofus" style={{ fontSize: 15, color: '#fff', display: 'flex', alignItems: 'center', gap: 7 }}>
                <img src={DOFUS_UI_ICONS.poutchIngball} alt="" style={{ width: 22, height: 22, objectFit: 'contain' }} />
                Poutch DPS · {cls.name}
              </h3>
              <p style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 2 }}>
                {classSpells.length} sorts · <strong style={{ color: '#fff' }}>{buildName}</strong> ({stats.pa} PA • {stats.crit}% Crit • +{stats.doCrit} Do Crit).
              </p>
            </div>
            <div style={{ width: 155 }}>
              <DofusPicker compact value={String(classId)} options={classOptions} onChange={(v) => onChangeClass(Number(v))} />
            </div>
          </div>

          <div className="combo-total" aria-live="polite" style={{ padding: '7px 13px', borderRadius: 10, background: 'rgba(0,0,0,0.55)', border: '1px solid rgba(255,255,255,0.08)', textAlign: 'right' }}>
            <div style={{ fontSize: 9.5, color: 'var(--kg-text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>
              Tour · {totalTurnAp}/{stats.pa} PA
            </div>
            <div key={totalTurnDmg} className="tabular-nums" style={{ fontSize: 18, fontWeight: 800, color: totalTurnAp > stats.pa ? '#f87171' : 'var(--kg-accent)' }}>
              {totalTurnDmg.toLocaleString('fr-FR')} <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--kg-text-muted)' }}>dégâts moy.</span>
            </div>
            {totalTurnAp > stats.pa && (
              <div className="combo-warning">Il manque {totalTurnAp - stats.pa} PA</div>
            )}
          </div>
        </div>

        {/* Poutch Settings */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, marginTop: 12 }}>
          <div style={{ padding: '8px 10px', borderRadius: 9, background: 'rgba(0,0,0,0.45)', border: '1px solid rgba(255,255,255,0.07)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 6 }}>
              <label htmlFor={resistanceId} style={{ color: 'var(--kg-text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Shield size={11} aria-hidden="true" /> Résistances Poutch
              </label>
              <strong className="tabular-nums" style={{ color: '#fff' }}>{poutchRes}%</strong>
            </div>
            <input
              id={resistanceId}
              type="range"
              aria-valuetext={`${poutchRes} %`}
              className="dodex-slider"
              min={0}
              max={50}
              step={5}
              value={poutchRes}
              onChange={(e) => setPoutchRes(Number(e.target.value))}
              style={{
                width: '100%',
                background: `linear-gradient(90deg, var(--kg-accent) ${poutchRes * 2}%, rgba(255,255,255,0.12) ${poutchRes * 2}%)`,
              }}
            />
            <FilterGroup label="Résistance de la cible" mini style={{ display: 'flex', gap: 4, marginTop: 6 }}>
              {[
                { l: 'Poutch 0%', v: 0 },
                { l: 'Mob 20%', v: 20 },
                { l: 'Boss 35%', v: 35 },
                { l: 'PvP 45%', v: 45 },
              ].map((p) => (
                <button
                  key={p.l}
                  type="button"
                  aria-pressed={poutchRes === p.v} className={`dofus-btn ${poutchRes === p.v ? 'dofus-btn-primary' : ''}`}
                  style={{ padding: '2px 5px', fontSize: 9.5, flex: 1 }}
                  onClick={() => setPoutchRes(p.v)}
                >
                  {p.l}
                </button>
              ))}
            </FilterGroup>
          </div>

          <div style={{ padding: '8px 10px', borderRadius: 9, background: 'rgba(0,0,0,0.45)', border: '1px solid rgba(255,255,255,0.07)', display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>Position</span>
              <FilterGroup label="Position de combat" mini style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  aria-pressed={rangeMode === 'distance'} className={`dofus-btn ${rangeMode === 'distance' ? 'dofus-btn-primary' : ''}`}
                  style={{ padding: '3px 8px', fontSize: 10 }}
                  onClick={() => setRangeMode('distance')}
                >
                  Distance ({stats.doDist >= 0 ? `+${stats.doDist}%` : `${stats.doDist}%`})
                </button>
                <button
                  type="button"
                  aria-pressed={rangeMode === 'melee'} className={`dofus-btn ${rangeMode === 'melee' ? 'dofus-btn-primary' : ''}`}
                  style={{ padding: '3px 8px', fontSize: 10 }}
                  onClick={() => setRangeMode('melee')}
                >
                  Mêlée ({stats.doMelee >= 0 ? `+${stats.doMelee}%` : `${stats.doMelee}%`})
                </button>
              </FilterGroup>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 5 }}>
              <label style={{ fontSize: 9.5, color: 'var(--kg-text-muted)' }}>
                Dom. Fixes
                <input type="number" className="dofus-input" style={{ padding: '3px 6px', fontSize: 11, marginTop: 2 }} value={bonusDomFixe} onChange={(e) => setBonusDomFixe(Number(e.target.value) || 0)} />
              </label>
              <label style={{ fontSize: 9.5, color: 'var(--kg-text-muted)' }}>
                Boost Puiss
                <input type="number" className="dofus-input" style={{ padding: '3px 6px', fontSize: 11, marginTop: 2 }} value={bonusPuiss} onChange={(e) => setBonusPuiss(Number(e.target.value) || 0)} />
              </label>
              <label style={{ fontSize: 9.5, color: 'var(--kg-text-muted)' }}>
                Vulné (%)
                <input type="number" className="dofus-input" style={{ padding: '3px 6px', fontSize: 11, marginTop: 2 }} value={vulnPct} onChange={(e) => setVulnPct(Number(e.target.value) || 0)} />
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* ACTIVE TURN ROTATION */}
      <div className="dofus-panel" style={{ padding: 13, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <span className="font-dofus" style={{ fontSize: 13, color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Swords size={13} style={{ color: 'var(--kg-accent)' }} /> Rotation du Tour ({combo.length} sorts)
          </span>
          <div style={{ display: 'flex', gap: 5 }}>
            {equippedWeapon?.weaponLines && equippedWeapon.weaponLines.length > 0 && (
              <button type="button" className="dofus-btn dofus-btn-primary" style={{ padding: '4px 9px', fontSize: 10.5 }} onClick={addWeaponToCombo}>
                <Plus size={11} /> Coup d'Arme ({equippedWeapon.name})
              </button>
            )}
            {combo.length > 0 && (
              <button type="button" className="dofus-btn" style={{ padding: '4px 8px', fontSize: 10.5 }} onClick={() => setCombo([])}>
                <RotateCcw size={10} /> Vider
              </button>
            )}
          </div>
        </div>

        {comboResults.length === 0 ? (
          <div style={{ fontSize: 11.5, color: 'var(--kg-text-dim)', padding: '10px 4px' }}>
            Clique sur n'importe quel sort officiel {cls.name} ci-dessous pour construire ta rotation de tour.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {comboResults.map(({ entry, normMin, normMax, critMin, critMax, effCrit, expected, perAp }, index) => {
              const primaryEl = entry.normalLines.find((l) => !l.isHeal)?.element || 'Neutre';
              const meta = EL_META[primaryEl];
              return (
                <div
                  key={entry.uid} className="combo-hit"
                  style={{
                    padding: '8px 10px',
                    borderRadius: 9,
                    background: 'rgba(0,0,0,0.48)',
                    border: '1px solid rgba(255,255,255,0.07)',
                    display: 'grid',
                    gridTemplateColumns: 'auto 1fr auto',
                    gap: 10,
                    alignItems: 'center',
                  }}
                >
                  <img src={entry.iconUrl} alt={entry.name} style={{ width: 34, height: 34, borderRadius: 7, objectFit: 'contain' }} />
                  <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 12, color: '#fff' }}>{entry.name}</strong>
                      <span className="dofus-badge">{entry.apCost} PA</span>
                      <span className="dofus-badge" style={{ color: meta.color }}>{primaryEl}</span>
                      <span style={{ fontSize: 10, color: 'var(--kg-text-muted)' }}>
                        Normal: <strong style={{ color: '#fff' }}>{normMin}–{normMax}</strong> • Crit ({effCrit}%): <strong style={{ color: 'var(--kg-accent)' }}>{critMin}–{critMax}</strong>
                      </span>
                    </div>
                    <div style={{ height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.06)', overflow: 'hidden', position: 'relative' }}>
                      <div style={{ position: 'absolute', inset: 0, width: `${Math.min(100, (critMax / maxHit) * 100)}%`, background: `${meta.color}40` }} />
                      <div style={{ position: 'absolute', inset: 0, width: `${Math.min(100, (expected / maxHit) * 100)}%`, background: meta.color, borderRadius: 99 }} />
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="dofus-badge tabular-nums"><Zap size={9} /> {perAp}/PA</span>
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={entry.casts}
                      onChange={(e) =>
                        setCombo((prev) =>
                          prev.map((c) => (c.uid === entry.uid ? { ...c, casts: Math.max(1, Math.min(6, Number(e.target.value) || 1)) } : c))
                        )
                      }
                      style={{ width: 38, padding: '3px 5px', borderRadius: 6, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', fontSize: 11, textAlign: 'center' }}
                      aria-label={`Nombre de lancers : ${entry.name} (ligne ${index + 1})`}
                      title="Nombre de lancers"
                    />
                    <strong className="tabular-nums" style={{ fontSize: 12, color: '#fff', minWidth: 58, textAlign: 'right' }}>
                      {(expected * entry.casts).toLocaleString('fr-FR')}
                    </strong>
                    <button type="button" aria-label={`Retirer ${entry.name} du combo (ligne ${index + 1})`} className="dofus-btn-icon" style={{ width: 24, height: 24, color: '#f87171' }} onClick={() => setCombo((p) => p.filter((x) => x.uid !== entry.uid))}>
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* OFFICIAL CLASS SPELLBOOK GRID (REAL DOFUS 3 SPELLS + LIVE HIT PREVIEW!) */}
      <div className="dofus-panel" style={{ padding: 13, display: 'flex', flexDirection: 'column', gap: 9 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 7 }}>
          <span className="font-dofus" style={{ fontSize: 13, color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Flame size={13} style={{ color: 'var(--kg-secondary)' }} /> Grimoire Officiel {cls.name} (DofusDB Live)
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
            <ChoicePanel label="Sorts" value={elemFilter} onSelect={setElemFilter}
              options={['Dégâts','Feu','Terre','Eau','Air','Neutre','Tous'].map(id => ({id,label:id}))}/>
            <div style={{ position: 'relative', width: 150 }}>
              <Search size={11} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--kg-text-muted)' }} />
              <input
                type="text"
                className="dofus-input"
                style={{ padding: '3.5px 8px 3.5px 24px', fontSize: 10.5 }}
                placeholder="Chercher un sort…"
                value={spellSearch}
                onChange={(e) => setSpellSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        {loadingSpells ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(225px, 1fr))', gap: 7 }}>
            {Array.from({ length: 8 }, (_, idx) => (
              <div
                key={idx}
                style={{
                  minHeight: 62,
                  padding: '8px 10px',
                  borderRadius: 10,
                  background: 'rgba(255,255,255,0.025)',
                  border: '1px solid rgba(255,255,255,0.06)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 9,
                }}
              >
                <div className="dodex-skeleton" style={{ width: 34, height: 34, borderRadius: 7, flexShrink: 0 }} />
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <div className="dodex-skeleton" style={{ height: 11, width: '68%' }} />
                  <div className="dodex-skeleton" style={{ height: 9, width: '48%' }} />
                  <div className="dodex-skeleton" style={{ height: 9, width: '56%' }} />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(225px, 1fr))', gap: 7, maxHeight: 330, overflowY: 'auto', paddingRight: 3 }}>
            {filteredSpells.map((sp) => {
              const dmgLines = sp.normalLines.filter((l) => !l.isHeal);
              const primaryEl = dmgLines[0]?.element;
              const hit = dmgLines.length > 0 ? computeHit(sp.normalLines, sp.critLines, sp.critProb, sp.apCost, false) : null;
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => dmgLines.length > 0 && addSpellToCombo(sp)}
                  className="cosmetic-tile spell-choice" disabled={!dmgLines.length}
                  style={{
                    minHeight: 62,
                    flexDirection: 'row',
                    justifyContent: 'flex-start',
                    padding: '7px 9px',
                    gap: 9,
                    textAlign: 'left',
                    opacity: dmgLines.length > 0 ? 1 : 0.55,
                    cursor: dmgLines.length > 0 ? 'pointer' : 'default',
                  }}
                >
                  <img src={sp.iconUrl} alt={sp.name} style={{ width: 34, height: 34, borderRadius: 7, objectFit: 'contain', flexShrink: 0 }} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: '#fff', lineHeight: 1.25, overflowWrap: 'anywhere' }}>
                      {sp.name}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 9.5, color: 'var(--kg-text-muted)', marginTop: 2 }}>
                      <span>{sp.apCost} PA</span>
                      <span>• {sp.minRange ? `${sp.minRange}-${sp.range}` : sp.range} PO</span>
                      {primaryEl && <span style={{ color: EL_META[primaryEl].color, fontWeight: 700 }}>• {primaryEl}</span>}
                    </div>
                    {hit && (
                      <div className="tabular-nums" style={{ fontSize: 10, color: 'var(--kg-accent)', fontWeight: 700, marginTop: 2 }}>
                        Moy. {hit.expected} <span style={{ color: 'var(--kg-text-dim)', fontWeight: 500 }}>({hit.normMin}–{hit.critMax})</span>
                      </div>
                    )}
                  </div>
                  {dmgLines.length > 0 && <Plus size={13} style={{ color: 'var(--kg-text-dim)', flexShrink: 0 }} />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
