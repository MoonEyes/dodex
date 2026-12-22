import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Repeat2,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import { CharacterProfile } from '../types/dofus';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import { findNearestZaap } from '../data/zaaps';
import { fetchOcreMonsters, fetchSubareaCoord, OcreMonsterEntry } from '../services/dofusdb';
import { CoordChip } from './CoordChip';

interface OcreTrackerViewProps {
  profile: CharacterProfile;
  onTravel: (x: number, y: number, label?: string) => void;
}

type KindFilter = 'archimonstre' | 'gardien' | 'all';
type StatusFilter = 'all' | 'missing' | 'owned' | 'duplicates';

function normalizeFr(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export const OcreTrackerView: React.FC<OcreTrackerViewProps> = ({ profile, onTravel }) => {
  const storageKey = `dodex_ocre_counts_${profile.id}`;

  const [monsters, setMonsters] = useState<OcreMonsterEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState<Record<number, number>>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const [kindFilter, setKindFilter] = useState<KindFilter>('archimonstre');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [stepFilter, setStepFilter] = useState<number>(0); // 0 = all steps
  const [query, setQuery] = useState('');
  const [travelingId, setTravelingId] = useState<number | null>(null);
  const [resolvedCoords, setResolvedCoords] = useState<Record<number, { x: number; y: number }>>({});
  const [copiedMode, setCopiedMode] = useState<'missing' | 'duplicates' | null>(null);

  // Reload per-character counts if user switches active character profile
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      setCounts(raw ? JSON.parse(raw) : {});
    } catch {
      setCounts({});
    }
  }, [storageKey]);

  // Persist counts on change
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(counts));
    } catch {
      // ignore quota
    }
  }, [storageKey, counts]);

  // Load official 286 Archimonstres + 51 Gardiens from Quest 439
  useEffect(() => {
    let mounted = true;
    setLoading(true);
    fetchOcreMonsters()
      .then((list) => {
        if (mounted) setMonsters(list);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const updateCount = (monsterId: number, delta: number) => {
    setCounts((prev) => {
      const nextVal = Math.max(0, Math.min(99, (prev[monsterId] || 0) + delta));
      const next = { ...prev };
      if (nextVal === 0) delete next[monsterId];
      else next[monsterId] = nextVal;
      return next;
    });
  };

  const toggleOwnedQuick = (monsterId: number) => {
    setCounts((prev) => {
      const curr = prev[monsterId] || 0;
      const next = { ...prev };
      if (curr === 0) next[monsterId] = 1;
      else delete next[monsterId];
      return next;
    });
  };

  const handleZoneTravel = async (m: OcreMonsterEntry) => {
    if (!m.subareaId) return;
    const cached = resolvedCoords[m.subareaId];
    if (cached) {
      onTravel(cached.x, cached.y, `${m.name} (${m.subareaName})`);
      return;
    }
    setTravelingId(m.id);
    try {
      const coord = await fetchSubareaCoord(m.subareaId);
      if (coord) {
        setResolvedCoords((prev) => ({ ...prev, [m.subareaId!]: coord }));
        const z = findNearestZaap(coord.x, coord.y);
        onTravel(coord.x, coord.y, `${m.subareaName} (Zaap ${z.zaap.name})`);
      }
    } finally {
      setTravelingId(null);
    }
  };

  const archisOnly = useMemo(() => monsters.filter((m) => m.kind === 'archimonstre'), [monsters]);
  const gardiensOnly = useMemo(() => monsters.filter((m) => m.kind === 'gardien'), [monsters]);

  const stats = useMemo(() => {
    const ownedArchis = archisOnly.filter((m) => (counts[m.id] || 0) >= 1).length;
    const dupArchis = archisOnly.reduce((acc, m) => acc + Math.max(0, (counts[m.id] || 0) - 1), 0);
    const ownedGardiens = gardiensOnly.filter((m) => (counts[m.id] || 0) >= 1).length;
    const pct = archisOnly.length ? Math.round((ownedArchis / archisOnly.length) * 100) : 0;
    return {
      totalArchis: archisOnly.length,
      ownedArchis,
      missingArchis: Math.max(0, archisOnly.length - ownedArchis),
      dupArchis,
      totalGardiens: gardiensOnly.length,
      ownedGardiens,
      pct,
    };
  }, [archisOnly, gardiensOnly, counts]);

  const availableSteps = useMemo(() => {
    const base =
      kindFilter === 'archimonstre' ? archisOnly : kindFilter === 'gardien' ? gardiensOnly : monsters;
    const map = new Map<number, { total: number; owned: number }>();
    for (const m of base) {
      const curr = map.get(m.stepNumber) || { total: 0, owned: 0 };
      curr.total += 1;
      if ((counts[m.id] || 0) >= 1) curr.owned += 1;
      map.set(m.stepNumber, curr);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [kindFilter, archisOnly, gardiensOnly, monsters, counts]);

  const filtered = useMemo(() => {
    const normQ = normalizeFr(query);
    return monsters.filter((m) => {
      if (kindFilter !== 'all' && m.kind !== kindFilter) return false;
      if (stepFilter > 0 && m.stepNumber !== stepFilter) return false;
      const c = counts[m.id] || 0;
      if (statusFilter === 'missing' && c > 0) return false;
      if (statusFilter === 'owned' && c < 1) return false;
      if (statusFilter === 'duplicates' && c < 2) return false;
      if (normQ) {
        const hay = `${normalizeFr(m.name)} ${normalizeFr(m.subareaName)} etape ${m.stepNumber}`;
        if (!hay.includes(normQ)) return false;
      }
      return true;
    });
  }, [monsters, kindFilter, stepFilter, statusFilter, counts, query]);

  const handleCopyTradeList = (mode: 'missing' | 'duplicates') => {
    const list =
      mode === 'missing'
        ? archisOnly.filter((m) => (counts[m.id] || 0) === 0).map((m) => m.name)
        : archisOnly
            .filter((m) => (counts[m.id] || 0) >= 2)
            .map((m) => `${m.name} (x${(counts[m.id] || 0) - 1})`);

    const text =
      mode === 'missing'
        ? `[Éternelle Moisson — ${profile.name}] Cherche (${list.length}) : ${list.join(', ')}`
        : `[Éternelle Moisson — ${profile.name}] Échange doublons (${list.length}) : ${list.join(', ')}`;

    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedMode(mode);
    setTimeout(() => setCopiedMode(null), 2200);
  };

  return (
    <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 26 }}>
      {/* OPEN EDITORIAL OCRE HEADER */}
      <div className="dodex-page-header" style={{ gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <img src={DOFUS_UI_ICONS.dofusOcre} alt="Dofus Ocre" style={{ width: 38, height: 38, objectFit: 'contain' }} />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h2 className="font-dofus" style={{ fontSize: 21, fontWeight: 800, color: '#faf9fd', letterSpacing: '-0.025em' }}>
                  Éternelle Moisson
                </h2>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: 'rgba(245, 158, 11, 0.14)',
                    border: '1px solid rgba(245, 158, 11, 0.32)',
                    color: '#fcd34d',
                  }}
                >
                  Dofus Ocre · {profile.name}
                </span>
              </div>
              <p style={{ fontSize: 12, color: 'var(--kg-text-muted)', marginTop: 2 }}>
                Suivi des {stats.totalArchis || 286} Archimonstres & {stats.totalGardiens || 51} Gardiens (Quête #439) · doublons & auto-travel de zone.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <CoordChip x={-55} y={15} label="Otomaï (Arbre Hakam)" compact onTravel={onTravel} />
            <button
              type="button"
              className="dofus-btn"
              style={{ padding: '5px 10px', fontSize: 11 }}
              onClick={() => handleCopyTradeList('missing')}
              title="Copier la liste de tes archimonstres manquants pour Discord / Canal Commerce"
            >
              {copiedMode === 'missing' ? <Check size={12} style={{ color: '#4ade80' }} /> : <Copy size={12} />}
              {copiedMode === 'missing' ? 'Manquants copiés !' : `Copier Manquants (${stats.missingArchis})`}
            </button>
            <button
              type="button"
              className="dofus-btn dofus-btn-primary"
              style={{ padding: '5px 10px', fontSize: 11 }}
              onClick={() => handleCopyTradeList('duplicates')}
              title="Copier la liste de tes doublons échangeables"
            >
              {copiedMode === 'duplicates' ? <Check size={12} /> : <Repeat2 size={12} />}
              {copiedMode === 'duplicates' ? 'Doublons copiés !' : `Exporter Doublons (${stats.dupArchis})`}
            </button>
          </div>
        </div>

        {/* QUIET KPI STRIP */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
          {[
            { label: 'Archimonstres', val: `${stats.ownedArchis} / ${stats.totalArchis || 286}`, accent: '#fcd34d' },
            { label: 'Manquants', val: `${stats.missingArchis}`, accent: '#f87171' },
            { label: 'Doublons échange', val: `${stats.dupArchis}`, accent: 'var(--kg-accent)' },
            { label: 'Gardiens Donjon', val: `${stats.ownedGardiens} / ${stats.totalGardiens || 51}`, accent: '#6ee7b7' },
          ].map((k) => (
            <div
              key={k.label}
              className="dodex-surface-quiet"
              style={{
                padding: '8px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>{k.label}</span>
              <span className="tabular-nums" style={{ fontSize: 14.5, fontWeight: 800, color: k.accent }}>
                {k.val}
              </span>
            </div>
          ))}
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: 'var(--kg-text-muted)', marginBottom: 4 }}>
            <span>Progression globale Dofus Ocre</span>
            <strong className="tabular-nums" style={{ color: '#fff' }}>{stats.pct}%</strong>
          </div>
          <div className="dofus-progress-track">
            <div className="dofus-progress-fill" style={{ width: `${stats.pct}%` }} />
          </div>
        </div>
      </div>

      {/* CLEAN BORDERLESS FILTER STRIP */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          {/* Kind Switcher */}
          <div style={{ display: 'inline-flex', gap: 3, padding: 3, borderRadius: 9, background: 'rgba(0,0,0,0.5)', border: '1px solid rgba(255,255,255,0.07)' }}>
            {(
              [
                { id: 'archimonstre', label: `Archimonstres (${stats.totalArchis || 286})` },
                { id: 'gardien', label: `Gardiens (${stats.totalGardiens || 51})` },
                { id: 'all', label: 'Tous' },
              ] as const
            ).map((k) => (
              <button
                key={k.id}
                type="button"
                className={`dofus-btn ${kindFilter === k.id ? 'dofus-btn-primary' : ''}`}
                style={{
                  border: 'none',
                  padding: '4px 9px',
                  fontSize: 11,
                  background: kindFilter === k.id ? undefined : 'transparent',
                }}
                onClick={() => {
                  setKindFilter(k.id);
                  setStepFilter(0);
                }}
              >
                {k.label}
              </button>
            ))}
          </div>

          {/* Status Pills */}
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {(
              [
                { id: 'all', label: 'Tous' },
                { id: 'missing', label: 'Manquants' },
                { id: 'owned', label: 'Possédés' },
                { id: 'duplicates', label: 'Doublons (2+)' },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                className={`dofus-btn ${statusFilter === st.id ? 'dofus-btn-emerald' : ''}`}
                style={{ padding: '4px 9px', fontSize: 11 }}
                onClick={() => setStatusFilter(st.id)}
              >
                {st.label}
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div style={{ position: 'relative', flex: 1, minWidth: 190, maxWidth: 310 }}>
            <Search
              size={13}
              style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--kg-text-dim)' }}
            />
            <input
              type="text"
              className="dofus-input"
              style={{ paddingLeft: 30, paddingTop: 6, paddingBottom: 6, fontSize: 12 }}
              placeholder="Chercher un archi ou une zone..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        {/* Otomaï Step Selector Strip */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, overflowX: 'auto', paddingBottom: 2 }}>
          <button
            type="button"
            className={`dofus-btn ${stepFilter === 0 ? 'dofus-btn-primary' : ''}`}
            style={{ padding: '3px 8px', fontSize: 10.5, whiteSpace: 'nowrap', flexShrink: 0 }}
            onClick={() => setStepFilter(0)}
          >
            Toutes étapes
          </button>
          {availableSteps.map(([stepNum, info]) => {
            const complete = info.owned >= info.total;
            const active = stepFilter === stepNum;
            return (
              <button
                key={stepNum}
                type="button"
                className={`dofus-btn ${active ? 'dofus-btn-primary' : ''}`}
                style={{
                  padding: '3px 8px',
                  fontSize: 10.5,
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  borderColor: complete && !active ? 'rgba(16,185,129,0.4)' : undefined,
                  color: complete && !active ? '#6ee7b7' : undefined,
                }}
                onClick={() => setStepFilter(stepNum)}
              >
                Ét. {stepNum} <span className="tabular-nums" style={{ opacity: 0.78 }}>{info.owned}/{info.total}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* MONSTERS GRID */}
      {loading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(265px, 1fr))', gap: 8 }}>
          {Array.from({ length: 12 }, (_, idx) => (
            <div
              key={idx}
              className="dofus-panel"
              style={{ padding: '9px 10px', display: 'flex', alignItems: 'center', gap: 10 }}
            >
              <div className="dodex-skeleton" style={{ width: 44, height: 44, borderRadius: 10, flexShrink: 0 }} />
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="dodex-skeleton" style={{ height: 12, width: '72%' }} />
                <div className="dodex-skeleton" style={{ height: 10, width: '52%' }} />
                <div className="dodex-skeleton" style={{ height: 10, width: '40%' }} />
              </div>
              <div className="dodex-skeleton" style={{ width: 58, height: 24, borderRadius: 8 }} />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="dofus-panel" style={{ padding: '34px 16px', textAlign: 'center', color: 'var(--kg-text-muted)', fontSize: 12 }}>
          Aucun monstre ne correspond à tes filtres actuels.
          <div style={{ marginTop: 10 }}>
            <button
              type="button"
              className="dofus-btn"
              onClick={() => {
                setQuery('');
                setStatusFilter('all');
                setStepFilter(0);
              }}
            >
              <RotateCcw size={12} /> Réinitialiser les filtres
            </button>
          </div>
        </div>
      ) : (
        <div className="stagger-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(265px, 1fr))', gap: 8 }}>
          {filtered.map((m) => {
            const count = counts[m.id] || 0;
            const owned = count >= 1;
            const isDup = count >= 2;
            const knownCoord = m.subareaId ? resolvedCoords[m.subareaId] : undefined;

            return (
              <div
                key={m.id}
                className="dofus-panel"
                style={{
                  padding: '9px 10px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  borderColor: isDup
                    ? 'color-mix(in srgb, var(--kg-accent) 55%, transparent)'
                    : owned
                      ? 'rgba(16, 185, 129, 0.42)'
                      : 'rgba(255,255,255,0.065)',
                  background: isDup
                    ? 'color-mix(in srgb, var(--kg-accent) 10%, rgba(12,12,18,0.92))'
                    : owned
                      ? 'rgba(16, 185, 129, 0.06)'
                      : undefined,
                }}
              >
                {/* Clickable Portrait -> quick toggle 0 <-> 1 */}
                <button
                  type="button"
                  onClick={() => toggleOwnedQuick(m.id)}
                  title={owned ? 'Cliquer pour retirer' : 'Cliquer pour marquer capturé'}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 10,
                    background: 'rgba(0,0,0,0.55)',
                    border: owned ? '1.5px solid #10b981' : '1px solid rgba(255,255,255,0.1)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    position: 'relative',
                    cursor: 'pointer',
                    flexShrink: 0,
                    padding: 2,
                  }}
                >
                  {m.imgUrl ? (
                    <img
                      src={m.imgUrl}
                      alt={m.name}
                      loading="lazy"
                      style={{
                        width: 38,
                        height: 38,
                        objectFit: 'contain',
                        opacity: owned ? 1 : 0.72,
                      }}
                    />
                  ) : (
                    <Sparkles size={16} style={{ color: 'var(--kg-text-dim)' }} />
                  )}
                  {owned && (
                    <CheckCircle2
                      size={13}
                      style={{
                        position: 'absolute',
                        right: -4,
                        bottom: -4,
                        color: '#10b981',
                        background: '#050507',
                        borderRadius: 99,
                      }}
                    />
                  )}
                </button>

                {/* Info */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color: owned ? '#fff' : '#e4e6ee',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                      title={m.name}
                    >
                      {m.name}
                    </span>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                      fontSize: 10.5,
                      color: 'var(--kg-text-muted)',
                      marginTop: 2,
                    }}
                  >
                    <MapPin size={10} style={{ color: 'var(--kg-accent)', flexShrink: 0 }} />
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {m.subareaName}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                    <span
                      className="tabular-nums"
                      style={{
                        fontSize: 9.5,
                        fontWeight: 700,
                        padding: '1px 5px',
                        borderRadius: 5,
                        background: 'rgba(255,255,255,0.06)',
                        color: '#a1a1aa',
                      }}
                    >
                      Ét. {m.stepNumber} • Niv. {m.level}
                    </span>

                    {m.subareaId && (
                      <button
                        type="button"
                        onClick={() => handleZoneTravel(m)}
                        disabled={travelingId === m.id}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                          fontSize: 9.5,
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: 5,
                          background: 'color-mix(in srgb, var(--kg-accent) 16%, transparent)',
                          border: '1px solid color-mix(in srgb, var(--kg-accent) 36%, transparent)',
                          color: '#e4e6ee',
                          cursor: 'pointer',
                        }}
                        title={`Auto-travel vers ${m.subareaName}`}
                      >
                        {travelingId === m.id ? (
                          <Loader2 size={9} className="anim-spin" />
                        ) : (
                          <Navigation size={9} style={{ color: 'var(--kg-accent)' }} />
                        )}
                        {knownCoord ? `[${knownCoord.x},${knownCoord.y}]` : 'Zone'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Count Stepper (- 0 +) */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 3,
                    flexShrink: 0,
                  }}
                >
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                      padding: 2,
                      borderRadius: 8,
                      background: 'rgba(0,0,0,0.52)',
                      border: '1px solid rgba(255,255,255,0.09)',
                    }}
                  >
                    <button
                      type="button"
                      className="dofus-btn-icon"
                      style={{ width: 20, height: 20 }}
                      disabled={count === 0}
                      onClick={() => updateCount(m.id, -1)}
                      title="Retirer 1"
                    >
                      <Minus size={10} />
                    </button>
                    <span
                      className="tabular-nums"
                      style={{
                        minWidth: 18,
                        textAlign: 'center',
                        fontSize: 12,
                        fontWeight: 800,
                        color: isDup ? 'var(--kg-accent)' : owned ? '#4ade80' : '#71717a',
                      }}
                    >
                      {count}
                    </span>
                    <button
                      type="button"
                      className="dofus-btn-icon"
                      style={{ width: 20, height: 20 }}
                      onClick={() => updateCount(m.id, 1)}
                      title="Ajouter 1 (doublon si > 1)"
                    >
                      <Plus size={10} />
                    </button>
                  </div>
                  {isDup && (
                    <span style={{ fontSize: 8.5, fontWeight: 800, color: 'var(--kg-accent)', textTransform: 'uppercase' }}>
                      Doublon
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
