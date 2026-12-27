import { FilterGroup, ChoicePanel } from './EclipseNav';
import React, { useEffect, useMemo, useState } from 'react';
import { MapPin, Search } from 'lucide-react';
import { CheckCircle2, Circle, Coins, Flame, Loader2, Sparkles } from './DofusGlyphs';
import { CharacterProfile } from '../types/dofus';
import { WANTED_MONSTERS } from '../data/wantedAndJobs';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import { CoordChip } from './CoordChip';
import { CinematicBackdrop } from './CinematicMedia';

interface WantedJobsViewProps {
  profile: CharacterProfile;
  onTravel: (x: number, y: number, label?: string) => void;
}


export const WantedJobsView: React.FC<WantedJobsViewProps> = ({ profile, onTravel }) => {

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

  return (
    <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 24 }}>
      {/* Editorial Header + Living Obsidian Forge Crucible */}
      <div
        className="dodex-page-header dodex-living-banner"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          padding: '16px 18px',
        }}
      >
        <CinematicBackdrop scene="banner-wanted" fallbackImage="banner-stuffs" className="scene-wanted" embers={18} />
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
            <img src={DOFUS_UI_ICONS.doplon} alt="" style={{ width: 24, height: 24, objectFit: 'contain' }} />
            Avis de recherche
          </h2>
          <p style={{ fontSize: 12, color: 'var(--kg-text-muted)', marginTop: 2 }}>
            Suivi des {WANTED_MONSTERS.length} avis de recherche officiels · Zones de recherche et doplons à récupérer.
          </p>
        </div>

      </div>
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
              <div className="tabular-nums" style={{ fontSize: 20, fontWeight: 800, color: '#fbbf24', marginTop: 2, display: 'flex', alignItems: 'center', gap: 7 }}>
                <img src={DOFUS_UI_ICONS.doplon} alt="" style={{ width: 20, height: 20, objectFit: 'contain' }} />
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
              <ChoicePanel label="Région" value={regionFilter} onSelect={setRegionFilter}
                options={regions.map(id => ({id,label:id}))}/>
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
                    <span className="tabular-nums" style={{ fontSize: 10.5, fontWeight: 700, color: '#fbbf24', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <img src={DOFUS_UI_ICONS.doplon} alt="" style={{ width: 14, height: 14, objectFit: 'contain' }} />
                      {w.doplons}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
    </div>
  );
};
