import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Coins,
  Dice5,
  Flame,
  Hammer,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { CharacterProfile } from '../types/dofus';
import {
  DOFUS_JOB_GUIDES,
  RUNE_WEIGHT_MAP,
  WANTED_MONSTERS,
} from '../data/wantedAndJobs';
import { LiveItemDetail, searchEquipmentItems } from '../services/dofusdb';
import { CoordChip } from './CoordChip';
import { DropXpCalculator } from './DropXpCalculator';

interface WantedJobsViewProps {
  profile: CharacterProfile;
  onTravel: (x: number, y: number, label?: string) => void;
}

type SubTab = 'wanted' | 'jobs' | 'brisage' | 'dropxp';

export const WantedJobsView: React.FC<WantedJobsViewProps> = ({ profile, onTravel }) => {
  const [subTab, setSubTab] = useState<SubTab>('wanted');

  // --- WANTED MONSTERS STATE ---
  const wantedStorageKey = `dodex_wanted_captured_${profile.id}`;
  const [capturedIds, setCapturedIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(wantedStorageKey) || '[]');
    } catch {
      return [];
    }
  });
  const [wantedQuery, setWantedQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState('Toutes');
  const [onlyMissing, setOnlyMissing] = useState(false);

  useEffect(() => {
    try {
      setCapturedIds(JSON.parse(localStorage.getItem(wantedStorageKey) || '[]'));
    } catch {
      setCapturedIds([]);
    }
  }, [wantedStorageKey]);

  const toggleCaptured = (id: string) => {
    setCapturedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      localStorage.setItem(wantedStorageKey, JSON.stringify(next));
      return next;
    });
  };

  const regions = useMemo(
    () => ['Toutes', ...Array.from(new Set(WANTED_MONSTERS.map((w) => w.region)))],
    []
  );

  const filteredWanted = useMemo(() => {
    const q = wantedQuery.trim().toLowerCase();
    return WANTED_MONSTERS.filter((w) => {
      if (regionFilter !== 'Toutes' && w.region !== regionFilter) return false;
      if (onlyMissing && capturedIds.includes(w.id)) return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        w.region.toLowerCase().includes(q) ||
        w.subarea.toLowerCase().includes(q) ||
        (w.dofusTag || '').toLowerCase().includes(q)
      );
    });
  }, [wantedQuery, regionFilter, onlyMissing, capturedIds]);

  const totalRemainingDoplons = useMemo(
    () =>
      WANTED_MONSTERS.filter((w) => !capturedIds.includes(w.id)).reduce(
        (acc, w) => acc + w.doplons,
        0
      ),
    [capturedIds]
  );

  // --- JOBS STATE ---
  const [selectedJobId, setSelectedJobId] = useState(DOFUS_JOB_GUIDES[0].id);
  const selectedJob =
    DOFUS_JOB_GUIDES.find((j) => j.id === selectedJobId) || DOFUS_JOB_GUIDES[0];

  // --- BRISAGE / RUNE ROI CALCULATOR STATE ---
  const [itemSearch, setItemSearch] = useState('Anneau');
  const [itemResults, setItemResults] = useState<LiveItemDetail[]>([]);
  const [searchingItems, setSearchingItems] = useState(false);
  const [selectedItem, setSelectedItem] = useState<LiveItemDetail | null>(null);
  const [craftCost, setCraftCost] = useState<number>(180000);
  const [brisageCoeff, setBrisageCoeff] = useState<number>(250);
  const [focusCharId, setFocusCharId] = useState<number | null>(null);

  useEffect(() => {
    if (subTab !== 'brisage') return;
    let active = true;
    const t = setTimeout(() => {
      setSearchingItems(true);
      searchEquipmentItems(itemSearch.trim() || 'Anneau', [], { maxLevel: 200, limit: 16 })
        .then((res) => {
          if (!active) return;
          setItemResults(res.slice(0, 14));
          if (!selectedItem && res.length > 0) setSelectedItem(res[0]);
        })
        .finally(() => {
          if (active) setSearchingItems(false);
        });
    }, 280);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [subTab, itemSearch]);

  const brisageAnalysis = useMemo(() => {
    if (!selectedItem) return null;
    const lvlFactor = Math.max(1, selectedItem.level) / 200;
    const lines = Object.entries(selectedItem.numericStats || {})
      .map(([cidStr, maxRoll]) => ({ charId: Number(cidStr), val: Number(maxRoll) }))
      .filter(({ charId, val }) => val > 0 && Boolean(RUNE_WEIGHT_MAP[charId]))
      .map(({ charId, val }) => {
        const spec = RUNE_WEIGHT_MAP[charId];
        const avgJet = Math.max(1, Math.round(val * 0.88));
        const rawSink = avgJet * spec.weight * (0.65 + 0.55 * lvlFactor);
        return {
          charId,
          label: spec.label,
          avgJet,
          rawSink,
          pricePerSink: spec.defaultPricePerSink,
        };
      });

    const totalRawSink = lines.reduce((acc, l) => acc + l.rawSink, 0);
    const coeffMult = Math.max(0.05, brisageCoeff / 100);

    let estimatedRuneValue = 0;
    if (focusCharId) {
      const target = lines.find((l) => l.charId === focusCharId);
      if (target) {
        // Focus converts other lines at 50% sink efficiency into the focused stat
        const effectiveSink = (target.rawSink + (totalRawSink - target.rawSink) * 0.5) * coeffMult;
        estimatedRuneValue = Math.round(effectiveSink * target.pricePerSink);
      }
    } else {
      estimatedRuneValue = Math.round(
        lines.reduce((acc, l) => acc + l.rawSink * coeffMult * l.pricePerSink, 0)
      );
    }

    const netProfit = estimatedRuneValue - craftCost;
    const roiPct = craftCost > 0 ? Math.round((netProfit / craftCost) * 100) : 0;
    const breakEvenCoeff =
      estimatedRuneValue > 0
        ? Math.max(10, Math.round((craftCost / (estimatedRuneValue / coeffMult)) * 100))
        : 0;

    return { lines, estimatedRuneValue, netProfit, roiPct, breakEvenCoeff };
  }, [selectedItem, brisageCoeff, craftCost, focusCharId]);

  return (
    <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 24 }}>
      {/* Editorial Header + Sub-tabs */}
      <div
        className="dodex-page-header"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          padding: '2px 2px 14px',
        }}
      >
        <div>
          <h2
            className="font-dofus"
            style={{
              fontSize: 21,
              fontWeight: 800,
              color: '#faf9fd',
              display: 'flex',
              alignItems: 'center',
              gap: 9,
              letterSpacing: '-0.025em',
            }}
          >
            <Target size={19} style={{ color: 'var(--kg-ambient-1)' }} />
            Avis de Recherche, Métiers & Brisage
          </h2>
          <p style={{ fontSize: 12, color: 'var(--kg-text-muted)', marginTop: 2 }}>
            Boîte à outils Kamas & progression Monocompte : {WANTED_MONSTERS.length} avis officiels, routes métiers 1→200 et simulateur de brisage.
          </p>
        </div>

        <div className="titlebar-pill" style={{ padding: 3, gap: 3 }}>
          {(
            [
              { id: 'wanted' as SubTab, label: `Avis (${capturedIds.length}/${WANTED_MONSTERS.length})`, icon: <Target size={12} /> },
              { id: 'jobs' as SubTab, label: 'Métiers 1→200', icon: <Hammer size={12} /> },
              { id: 'brisage' as SubTab, label: 'Brisage & Runes', icon: <Flame size={12} /> },
              { id: 'dropxp' as SubTab, label: 'Drop & XP', icon: <Dice5 size={12} /> },
            ] as const
          ).map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 11px',
                  borderRadius: 7,
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 11.5,
                  fontWeight: 700,
                  background: active ? 'var(--kg-accent)' : 'transparent',
                  color: active ? '#fff' : 'var(--kg-text-muted)',
                  transition: 'all 0.15s ease',
                }}
              >
                {t.icon}
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ================= TAB 1: AVIS DE RECHERCHE ================= */}
      {subTab === 'wanted' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Summary Strip */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
            <div className="dodex-surface-quiet" style={{ padding: '11px 13px' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--kg-text-dim)', textTransform: 'uppercase' }}>
                Capturés ({profile.name})
              </div>
              <div className="tabular-nums" style={{ fontSize: 20, fontWeight: 800, color: '#fff', marginTop: 2 }}>
                {capturedIds.length} <span style={{ fontSize: 12, color: 'var(--kg-text-muted)' }}>/ {WANTED_MONSTERS.length}</span>
              </div>
            </div>
            <div className="dodex-surface-quiet" style={{ padding: '11px 13px' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--kg-text-dim)', textTransform: 'uppercase' }}>
                Doplons encore à prendre
              </div>
              <div className="tabular-nums" style={{ fontSize: 20, fontWeight: 800, color: '#fbbf24', marginTop: 2 }}>
                {totalRemainingDoplons.toLocaleString('fr-FR')}
              </div>
            </div>
            <div className="dodex-surface-quiet" style={{ padding: '11px 13px' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--kg-text-dim)', textTransform: 'uppercase' }}>
                Milices rapides
              </div>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 5 }}>
                <CoordChip x={5} y={-19} label="Astrub" onTravel={onTravel} compact />
                <CoordChip x={-33} y={-56} label="Bonta" onTravel={onTravel} compact />
                <CoordChip x={-77} y={-42} label="Frigost" onTravel={onTravel} compact />
              </div>
            </div>
          </div>

          {/* Filters */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
              {regions.map((r) => {
                const active = regionFilter === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRegionFilter(r)}
                    style={{
                      padding: '4px 9px',
                      borderRadius: 7,
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: active
                        ? '1px solid color-mix(in srgb, var(--kg-accent) 55%, transparent)'
                        : '1px solid rgba(255,255,255,0.07)',
                      background: active
                        ? 'color-mix(in srgb, var(--kg-accent) 20%, rgba(255,255,255,0.04))'
                        : 'rgba(255,255,255,0.025)',
                      color: active ? '#fff' : 'var(--kg-text-muted)',
                    }}
                  >
                    {r}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--kg-text-muted)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={onlyMissing}
                  onChange={(e) => setOnlyMissing(e.target.checked)}
                />
                Manquants uniquement
              </label>
              <div style={{ position: 'relative', width: 210 }}>
                <Search size={12} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--kg-text-dim)' }} />
                <input
                  type="text"
                  className="dofus-input"
                  style={{ paddingLeft: 28, fontSize: 11.5 }}
                  placeholder="Rechercher un avis…"
                  value={wantedQuery}
                  onChange={(e) => setWantedQuery(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Wanted Grid */}
          <div className="stagger-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: 10 }}>
            {filteredWanted.map((w) => {
              const done = capturedIds.includes(w.id);
              return (
                <div
                  key={w.id}
                  className="dodex-surface-quiet card-lift"
                  style={{
                    padding: '12px 13px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    opacity: done ? 0.65 : 1,
                    borderColor: done ? 'rgba(16,185,129,0.38)' : undefined,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 13.5, fontWeight: 800, color: '#fff' }}>{w.name}</span>
                        <span className="dofus-badge tabular-nums">Niv. {w.level}</span>
                        {w.dofusTag && (
                          <span className="dofus-badge dofus-badge-gold">Dofus {w.dofusTag}</span>
                        )}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                        <MapPin size={11} style={{ color: 'var(--kg-accent)' }} />
                        {w.region} · {w.subarea}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleCaptured(w.id)}
                      className={`dofus-btn ${done ? 'dofus-btn-emerald' : ''}`}
                      style={{ padding: '4px 8px', fontSize: 10.5, flexShrink: 0 }}
                    >
                      {done ? <CheckCircle2 size={12} /> : <Circle size={12} />}
                      {done ? 'Capturé' : 'À faire'}
                    </button>
                  </div>

                  <p style={{ fontSize: 11, color: 'var(--kg-text-muted)', lineHeight: 1.4 }}>{w.tip}</p>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap', paddingTop: 4, borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      <CoordChip x={w.spawnCoord.x} y={w.spawnCoord.y} label="Zone spawn" onTravel={onTravel} compact />
                      <CoordChip x={w.questCoord.x} y={w.questCoord.y} label={w.questCoord.npc} onTravel={onTravel} compact />
                    </div>
                    <span className="tabular-nums" style={{ fontSize: 10.5, fontWeight: 700, color: '#fbbf24' }}>
                      {w.doplons} doplons
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= TAB 2: METIERS 1 -> 200 ================= */}
      {subTab === 'jobs' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 260px) minmax(0, 1fr)', gap: 14 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {DOFUS_JOB_GUIDES.map((job) => {
              const active = job.id === selectedJob.id;
              return (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => setSelectedJobId(job.id)}
                  className="dodex-surface-quiet"
                  style={{
                    padding: '10px 12px',
                    textAlign: 'left',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    borderColor: active ? job.accent : undefined,
                    background: active ? `${job.accent}18` : undefined,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 800, color: active ? '#fff' : '#d7d5e2' }}>
                      {job.name}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--kg-text-muted)' }}>
                      {job.kind} · Rentabilité {job.profitability.toLowerCase()}
                    </div>
                  </div>
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 99,
                      background: job.accent,
                      flexShrink: 0,
                    }}
                  />
                </button>
              );
            })}
          </div>

          <div className="dodex-surface-quiet" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <h3 className="font-dofus" style={{ fontSize: 18, fontWeight: 800, color: '#fff' }}>
                    Route {selectedJob.name} — 1 → 200
                  </h3>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: 99,
                      background: `${selectedJob.accent}22`,
                      color: selectedJob.accent,
                    }}
                  >
                    {selectedJob.kind} · {selectedJob.profitability}
                  </span>
                </div>
                <p style={{ fontSize: 12, color: 'var(--kg-text-muted)', marginTop: 3 }}>
                  {selectedJob.summary}
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              {selectedJob.steps.map((st, idx) => (
                <div
                  key={st.range}
                  style={{
                    padding: '11px 13px',
                    borderRadius: 11,
                    background: 'rgba(255,255,255,0.025)',
                    border: '1px solid rgba(255,255,255,0.065)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        className="tabular-nums"
                        style={{
                          fontSize: 11,
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: 7,
                          background: `${selectedJob.accent}24`,
                          color: selectedJob.accent,
                        }}
                      >
                        Niv. {st.range}
                      </span>
                      <span style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>{st.action}</span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 4 }}>
                      <strong style={{ color: '#e2e8f0' }}>Zone :</strong> {st.spot} — {st.tip}
                    </div>
                  </div>
                  {st.coord && (
                    <CoordChip
                      x={st.coord.x}
                      y={st.coord.y}
                      label={`Spot ${idx + 1}`}
                      onTravel={onTravel}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 3: BRISAGE & RUNES ROI ================= */}
      {subTab === 'brisage' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(250px, 320px) minmax(0, 1fr)', gap: 14 }}>
          {/* Left: Live DofusDB Item Picker */}
          <div className="dodex-surface-quiet" style={{ padding: 13, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: '#fff' }}>
              1. Choisis un objet à briser (DofusDB Live)
            </div>
            <div style={{ position: 'relative' }}>
              <Search size={12} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--kg-text-dim)' }} />
              <input
                type="text"
                className="dofus-input"
                style={{ paddingLeft: 28, fontSize: 11.5 }}
                placeholder="Ex: Anneau, Botte, Ceinture…"
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 420, overflowY: 'auto' }}>
              {searchingItems ? (
                <div style={{ padding: 20, textAlign: 'center', color: 'var(--kg-text-muted)', fontSize: 11.5 }}>
                  <Loader2 size={15} style={{ animation: 'spin 1s linear infinite', display: 'inline', marginRight: 6 }} />
                  Recherche DofusDB…
                </div>
              ) : (
                itemResults.map((it) => {
                  const active = selectedItem?.id === it.id;
                  return (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => {
                        setSelectedItem(it);
                        setFocusCharId(null);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '7px 8px',
                        borderRadius: 9,
                        textAlign: 'left',
                        cursor: 'pointer',
                        border: active
                          ? '1px solid var(--kg-accent)'
                          : '1px solid rgba(255,255,255,0.06)',
                        background: active
                          ? 'color-mix(in srgb, var(--kg-accent) 16%, rgba(255,255,255,0.03))'
                          : 'rgba(255,255,255,0.02)',
                      }}
                    >
                      <img src={it.iconUrl} alt="" style={{ width: 28, height: 28, objectFit: 'contain', flexShrink: 0 }} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 11.5, fontWeight: 700, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {it.name}
                        </div>
                        <div style={{ fontSize: 10, color: 'var(--kg-text-muted)' }}>Niv. {it.level}</div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Simulator & ROI */}
          <div className="dodex-surface-quiet" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {selectedItem && brisageAnalysis ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <img src={selectedItem.iconUrl} alt="" style={{ width: 42, height: 42, objectFit: 'contain' }} />
                    <div>
                      <div className="font-dofus" style={{ fontSize: 16.5, fontWeight: 800, color: '#fff' }}>
                        {selectedItem.name}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>
                        Niv. {selectedItem.level} • Atelier Concasseur Bonta [-30, -57]
                      </div>
                    </div>
                  </div>
                  <CoordChip x={-30} y={-57} label="Concasseur Bonta" onTravel={onTravel} compact />
                </div>

                {/* Controls: Craft Cost + Coeff Slider */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--kg-text-muted)', display: 'block', marginBottom: 4 }}>
                      Coût de craft / achat (Kamas)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={5000}
                      className="dofus-input tabular-nums"
                      value={craftCost}
                      onChange={(e) => setCraftCost(Math.max(0, Number(e.target.value) || 0))}
                    />
                  </div>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, marginBottom: 4 }}>
                      <span style={{ color: 'var(--kg-text-muted)' }}>Coefficient de brisage estimé</span>
                      <span className="tabular-nums" style={{ color: 'var(--kg-accent)' }}>{brisageCoeff}%</span>
                    </div>
                    <input
                      type="range"
                      min={30}
                      max={1500}
                      step={10}
                      value={brisageCoeff}
                      onChange={(e) => setBrisageCoeff(Number(e.target.value))}
                      style={{ width: '100%', accentColor: 'var(--kg-accent)' }}
                    />
                  </div>
                </div>

                {/* Focus Selection */}
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--kg-text-muted)', marginBottom: 6 }}>
                    Option Focus (clique sur une ligne pour concentrer 50 % du poids des autres lignes dessus) :
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => setFocusCharId(null)}
                      className={`dofus-btn ${focusCharId === null ? 'dofus-btn-primary' : ''}`}
                      style={{ padding: '4px 9px', fontSize: 11 }}
                    >
                      Sans Focus (Global)
                    </button>
                    {brisageAnalysis.lines.map((line) => (
                      <button
                        key={line.charId}
                        type="button"
                        onClick={() => setFocusCharId(line.charId)}
                        className={`dofus-btn ${focusCharId === line.charId ? 'dofus-btn-primary' : ''}`}
                        style={{ padding: '4px 9px', fontSize: 11 }}
                      >
                        Focus {line.label} ({line.avgJet})
                      </button>
                    ))}
                  </div>
                </div>

                {/* Big KPI Result Cards */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
                  <div style={{ padding: 12, borderRadius: 11, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
                    <div style={{ fontSize: 10, color: 'var(--kg-text-dim)', fontWeight: 700, textTransform: 'uppercase' }}>
                      Valeur Runes estimée
                    </div>
                    <div className="tabular-nums" style={{ fontSize: 19, fontWeight: 800, color: '#fbbf24', marginTop: 3, display: 'flex', alignItems: 'center', gap: 5 }}>
                      <Coins size={15} />
                      {brisageAnalysis.estimatedRuneValue.toLocaleString('fr-FR')} k
                    </div>
                  </div>
                  <div
                    style={{
                      padding: 12,
                      borderRadius: 11,
                      background: brisageAnalysis.netProfit >= 0 ? 'rgba(16,185,129,0.1)' : 'rgba(244,63,94,0.1)',
                      border: `1px solid ${brisageAnalysis.netProfit >= 0 ? 'rgba(16,185,129,0.35)' : 'rgba(244,63,94,0.35)'}`,
                    }}
                  >
                    <div style={{ fontSize: 10, color: 'var(--kg-text-dim)', fontWeight: 700, textTransform: 'uppercase' }}>
                      Bénéfice Net / ROI
                    </div>
                    <div
                      className="tabular-nums"
                      style={{
                        fontSize: 19,
                        fontWeight: 800,
                        color: brisageAnalysis.netProfit >= 0 ? '#34d399' : '#fb7185',
                        marginTop: 3,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 5,
                      }}
                    >
                      <TrendingUp size={15} />
                      {brisageAnalysis.netProfit >= 0 ? '+' : ''}
                      {brisageAnalysis.netProfit.toLocaleString('fr-FR')} k ({brisageAnalysis.roiPct}%)
                    </div>
                  </div>
                  <div style={{ padding: 12, borderRadius: 11, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
                    <div style={{ fontSize: 10, color: 'var(--kg-text-dim)', fontWeight: 700, textTransform: 'uppercase' }}>
                      Coeff min. rentable
                    </div>
                    <div className="tabular-nums" style={{ fontSize: 19, fontWeight: 800, color: '#c4b5fd', marginTop: 3, display: 'flex', alignItems: 'center', gap: 5 }}>
                      <Sparkles size={15} />
                      {brisageAnalysis.breakEvenCoeff}%
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div style={{ padding: 30, textAlign: 'center', color: 'var(--kg-text-muted)' }}>
                Sélectionne un équipement à gauche pour estimer sa rentabilité au brisage.
              </div>
            )}
          </div>
        </div>
      )}
      {/* ================= TAB 4: DROP & XP SIMULATOR ================= */}
      {subTab === 'dropxp' && <DropXpCalculator />}
    </div>
  );
};
