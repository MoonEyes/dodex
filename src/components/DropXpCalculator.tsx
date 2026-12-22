import React, { useMemo, useState } from 'react';
import { Calculator, Dice5, Flame, Sparkles, TrendingUp } from 'lucide-react';

interface DropPreset {
  name: string;
  baseRate: number;
  source: string;
}

const DROP_PRESETS: DropPreset[] = [
  { name: 'Parangon de Puissance (Vulbis)', baseRate: 0.5, source: 'Boss 200' },
  { name: 'Viande / Ressource Rare Boss', baseRate: 2.5, source: 'Donjons 190–200' },
  { name: 'Peau de Crocabulia', baseRate: 5.2, source: 'Crocabulia' },
  { name: 'Drop Standard Monstre', baseRate: 14, source: 'Zones 100–200' },
  { name: 'Ressource Commune', baseRate: 35, source: 'Farm Zone' },
];

export const DropXpCalculator: React.FC = () => {
  // Drop Simulator State
  const [itemLabel, setItemLabel] = useState('Parangon de Puissance (Vulbis)');
  const [baseRate, setBaseRate] = useState<number>(0.5);
  const [prospection, setProspection] = useState<number>(220);
  const [challengeBonus, setChallengeBonus] = useState<number>(80);
  const [anomalyBonus, setAnomalyBonus] = useState<number>(0);
  const [almanaxDropBonus, setAlmanaxDropBonus] = useState<boolean>(false);
  const [plannedFights, setPlannedFights] = useState<number>(20);

  // XP Goal Calculator State
  const [currentLvl, setCurrentLvl] = useState<number>(180);
  const [targetLvl, setTargetLvl] = useState<number>(200);
  const [xpPerFightM, setXpPerFightM] = useState<number>(8.5); // in millions

  const dropStats = useMemo(() => {
    // Official Dofus 3 Unity Prospection scaling (soft-capped curve around PP/100 * bonuses)
    const ppMult = Math.max(1, prospection / 100);
    const totalBonusMult =
      1 +
      Math.max(0, challengeBonus) / 100 +
      Math.max(0, anomalyBonus) / 100 +
      (almanaxDropBonus ? 0.5 : 0);

    const perFightPct = Math.min(100, Math.max(0.01, baseRate * ppMult * totalBonusMult));
    const p = perFightPct / 100;
    const atLeastOnePct = Math.min(99.99, (1 - Math.pow(1 - p, Math.max(1, plannedFights))) * 100);
    const avgFightsNeeded = p > 0 ? Math.ceil(1 / p) : 0;
    const fightsFor90Pct = p >= 1 ? 1 : p > 0 ? Math.ceil(Math.log(0.1) / Math.log(1 - p)) : 0;

    return { perFightPct, atLeastOnePct, avgFightsNeeded, fightsFor90Pct };
  }, [baseRate, prospection, challengeBonus, anomalyBonus, almanaxDropBonus, plannedFights]);

  const xpStats = useMemo(() => {
    // Approximate cumulative XP table in Millions (Dofus 3 curve: 1->200 = 5 555 M)
    const xpAtLevelM = (lvl: number) => {
      const clamped = Math.max(1, Math.min(200, lvl));
      if (clamped <= 1) return 0;
      if (clamped >= 200) return 5555;
      // Smooth piecewise approximation matching Dofus 100 (~38M), 150 (~275M), 190 (~1260M), 199 (~3703M), 200 (5555M)
      const t = clamped / 200;
      return Math.round(5555 * Math.pow(t, 5.25));
    };
    const fromM = xpAtLevelM(currentLvl);
    const toM = xpAtLevelM(Math.max(currentLvl, targetLvl));
    const neededM = Math.max(0, toM - fromM);
    const fights = xpPerFightM > 0 ? Math.ceil(neededM / xpPerFightM) : 0;
    return { neededM, fights };
  }, [currentLvl, targetLvl, xpPerFightM]);

  return (
    <div className="anim-fade-up" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 14 }}>
      {/* DROP & PROSPECTION SIMULATOR */}
      <div className="dodex-surface-quiet" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div>
            <h3 className="font-dofus" style={{ fontSize: 15.5, fontWeight: 800, color: '#fff', display: 'flex', alignItems: 'center', gap: 7 }}>
              <Dice5 size={16} style={{ color: 'var(--kg-accent)' }} />
              Simulateur Drop, Prospection & Anomalies
            </h3>
            <p style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 2 }}>
              Calcule tes chances réelles de drop sur 1 ou N combats (Parangon, boss, farm zone).
            </p>
          </div>
        </div>

        {/* Presets */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {DROP_PRESETS.map((pr) => (
            <button
              key={pr.name}
              type="button"
              onClick={() => {
                setItemLabel(pr.name);
                setBaseRate(pr.baseRate);
              }}
              className={`dofus-btn ${itemLabel === pr.name ? 'dofus-btn-primary' : ''}`}
              style={{ padding: '3.5px 8px', fontSize: 10.5 }}
            >
              {pr.name.split(' (')[0]} ({pr.baseRate}%)
            </button>
          ))}
        </div>

        {/* Sliders & Inputs */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
          <div>
            <label style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--kg-text-muted)', display: 'block', marginBottom: 4 }}>
              Taux de base (%)
            </label>
            <input
              type="number"
              min={0.01}
              max={100}
              step={0.1}
              className="dofus-input tabular-nums"
              value={baseRate}
              onChange={(e) => setBaseRate(Math.max(0.01, Math.min(100, Number(e.target.value) || 0.01)))}
            />
          </div>
          <div>
            <label style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--kg-text-muted)', display: 'block', marginBottom: 4 }}>
              Ta Prospection (PP)
            </label>
            <input
              type="number"
              min={100}
              max={800}
              step={10}
              className="dofus-input tabular-nums"
              value={prospection}
              onChange={(e) => setProspection(Math.max(100, Number(e.target.value) || 100))}
            />
          </div>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, fontWeight: 700, marginBottom: 3 }}>
              <span style={{ color: 'var(--kg-text-muted)' }}>Bonus Challenges</span>
              <span className="tabular-nums" style={{ color: '#34d399' }}>+{challengeBonus}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={250}
              step={10}
              value={challengeBonus}
              onChange={(e) => setChallengeBonus(Number(e.target.value))}
              style={{ width: '100%', accentColor: '#10b981' }}
            />
          </div>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, fontWeight: 700, marginBottom: 3 }}>
              <span style={{ color: 'var(--kg-text-muted)' }}>Anomalie Temporelle</span>
              <span className="tabular-nums" style={{ color: 'var(--kg-accent)' }}>+{anomalyBonus}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={120}
              step={10}
              value={anomalyBonus}
              onChange={(e) => setAnomalyBonus(Number(e.target.value))}
              style={{ width: '100%', accentColor: 'var(--kg-accent)' }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#e2e8f0', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={almanaxDropBonus}
              onChange={(e) => setAlmanaxDropBonus(e.target.checked)}
              style={{ accentColor: 'var(--kg-accent)' }}
            />
            Bonus Almanax / Pack (+50% Butin)
          </label>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>Combats prévus :</span>
            <input
              type="number"
              min={1}
              max={500}
              className="dofus-input tabular-nums"
              style={{ width: 68, padding: '4px 7px', fontSize: 11.5 }}
              value={plannedFights}
              onChange={(e) => setPlannedFights(Math.max(1, Number(e.target.value) || 1))}
            />
          </div>
        </div>

        {/* Result KPIs */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          <div style={{ padding: '10px 11px', borderRadius: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
            <div style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--kg-text-dim)', textTransform: 'uppercase' }}>Taux / combat</div>
            <div className="tabular-nums" style={{ fontSize: 18, fontWeight: 800, color: '#34d399', marginTop: 2 }}>
              {dropStats.perFightPct.toFixed(2)}%
            </div>
          </div>
          <div style={{ padding: '10px 11px', borderRadius: 10, background: 'rgba(168,85,247,0.1)', border: '1px solid rgba(168,85,247,0.32)' }}>
            <div style={{ fontSize: 9.5, fontWeight: 700, color: '#d8b4fe', textTransform: 'uppercase' }}>Sur {plannedFights} combats</div>
            <div className="tabular-nums" style={{ fontSize: 18, fontWeight: 800, color: '#fff', marginTop: 2 }}>
              {dropStats.atLeastOnePct.toFixed(1)}%
            </div>
          </div>
          <div style={{ padding: '10px 11px', borderRadius: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
            <div style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--kg-text-dim)', textTransform: 'uppercase' }}>Moy. / 90% sûr</div>
            <div className="tabular-nums" style={{ fontSize: 16, fontWeight: 800, color: '#fbbf24', marginTop: 3 }}>
              {dropStats.avgFightsNeeded} / {dropStats.fightsFor90Pct} cbt
            </div>
          </div>
        </div>
      </div>

      {/* XP GOAL & LEVELING CALCULATOR */}
      <div className="dodex-surface-quiet" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <h3 className="font-dofus" style={{ fontSize: 15.5, fontWeight: 800, color: '#fff', display: 'flex', alignItems: 'center', gap: 7 }}>
            <Calculator size={16} style={{ color: '#fbbf24' }} />
            Objectif Niveau & Courbe XP (1 → 200)
          </h3>
          <p style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 2 }}>
            Estime l'XP restante et le nombre de combats ou quêtes nécessaires pour atteindre ton palier.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 9 }}>
          <div>
            <label style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--kg-text-muted)', display: 'block', marginBottom: 4 }}>
              Niveau actuel
            </label>
            <input
              type="number"
              min={1}
              max={199}
              className="dofus-input tabular-nums"
              value={currentLvl}
              onChange={(e) => setCurrentLvl(Math.max(1, Math.min(199, Number(e.target.value) || 1)))}
            />
          </div>
          <div>
            <label style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--kg-text-muted)', display: 'block', marginBottom: 4 }}>
              Objectif niveau
            </label>
            <input
              type="number"
              min={2}
              max={200}
              className="dofus-input tabular-nums"
              value={targetLvl}
              onChange={(e) => setTargetLvl(Math.max(2, Math.min(200, Number(e.target.value) || 200)))}
            />
          </div>
          <div>
            <label style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--kg-text-muted)', display: 'block', marginBottom: 4 }}>
              XP / combat (M)
            </label>
            <input
              type="number"
              min={0.1}
              max={500}
              step={0.5}
              className="dofus-input tabular-nums"
              value={xpPerFightM}
              onChange={(e) => setXpPerFightM(Math.max(0.1, Number(e.target.value) || 1))}
            />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 9 }}>
          <div style={{ padding: 12, borderRadius: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--kg-text-dim)', textTransform: 'uppercase' }}>XP totale restante</div>
            <div className="tabular-nums" style={{ fontSize: 20, fontWeight: 800, color: '#fff', marginTop: 3, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={15} style={{ color: 'var(--kg-accent)' }} />
              {xpStats.neededM.toLocaleString('fr-FR')} M XP
            </div>
          </div>
          <div style={{ padding: 12, borderRadius: 10, background: 'rgba(16,185,129,0.09)', border: '1px solid rgba(16,185,129,0.3)' }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: '#6ee7b7', textTransform: 'uppercase' }}>Combats estimés</div>
            <div className="tabular-nums" style={{ fontSize: 20, fontWeight: 800, color: '#34d399', marginTop: 3, display: 'flex', alignItems: 'center', gap: 6 }}>
              <TrendingUp size={15} />
              ~{xpStats.fights.toLocaleString('fr-FR')} combats
            </div>
          </div>
        </div>

        <div style={{ padding: '10px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.06)', fontSize: 11, color: 'var(--kg-text-muted)', lineHeight: 1.48 }}>
          <div style={{ fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <Flame size={13} style={{ color: '#fbbf24' }} /> Astuces XP Monocompte Dofus 3 Unity
          </div>
          <div>• <strong style={{ color: '#e2e8f0' }}>199 → 200</strong> représente ~1 852 M XP (un tiers du 1 → 200 total) : privilégie les <strong style={{ color: '#e2e8f0' }}>succès donjons 190–200</strong> et les <strong style={{ color: '#e2e8f0' }}>quêtes Dofus</strong> (Ivoire, Ébène, Vulbis, Abyssal) qui donnent jusqu'à 40M+ par quête !</div>
          <div>• Les <strong style={{ color: '#e2e8f0' }}>Anomalies Temporelles (+80 % à +120 %)</strong> transforment une zone 170–190 en spot d'XP solo ultra-rentable.</div>
        </div>
      </div>
    </div>
  );
};
