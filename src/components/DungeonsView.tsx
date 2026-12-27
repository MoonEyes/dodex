import { SectionNav, ChoicePanel } from './EclipseNav';
import './DungeonsView.css';
import React, { useEffect, useMemo, useState } from 'react';
import { Award, Hammer, Package, Search, ShieldAlert } from 'lucide-react';
import { AlertTriangle, CheckCircle2, Circle, Loader2, Sparkles, Swords } from './DofusGlyphs';
import { CharacterProfile, LiveQuestSummary } from '../types/dofus';
import { DUNGEON_BOSSES, DungeonBoss } from '../data/dungeons';
import { DOFUS_STAT_ICONS, DOFUS_UI_ICONS } from '../data/uiIcons';
import {
  fetchAllDungeons,
  fetchDungeonLiveDetail,
  fetchDungeonRelatedQuests,
  LiveDungeonDetail,
  LiveDungeonSummary,
} from '../services/dofusdb';
import { CoordChip } from './CoordChip';
import { CinematicBackdrop } from './CinematicMedia';
import { CraftOverlayModal } from './CraftOverlayModal';

interface DungeonsViewProps {
  profile: CharacterProfile;
  initialBossId?: string | null;
  onToggleAchievement: (achId: string) => void;
  onTravel: (x: number, y: number, label?: string) => void;
  onAskAi: (prompt: string) => void;
  onOpenExternal: (url: string) => void;
  onOpenLiveQuest?: (questId: number) => void;
}

type FilterMode = 'all' | 'pro' | 'low' | 'mid' | '200';

interface UnifiedDungeonItem {
  key: string;
  name: string;
  dungeonName: string;
  level: number;
  zone: string;
  imgUrl?: string;
  curated?: DungeonBoss;
  liveSummary?: LiveDungeonSummary;
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export const DungeonsView: React.FC<DungeonsViewProps> = ({
  profile,
  initialBossId,
  onToggleAchievement,
  onTravel,
  onAskAi,
  onOpenLiveQuest,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [allLiveDungeons, setAllLiveDungeons] = useState<LiveDungeonSummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selectedKey, setSelectedKey] = useState<string>(initialBossId ? (initialBossId.startsWith('live:') ? initialBossId : `cur:${initialBossId}`) : `cur:${DUNGEON_BOSSES[0].id}`);
  const [liveDetail, setLiveDetail] = useState<LiveDungeonDetail | null>(null);
  const [relatedQuests, setRelatedQuests] = useState<LiveQuestSummary[]>([]);
  const [loadingRelatedQuests, setLoadingRelatedQuests] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [craftKeyModal, setCraftKeyModal] = useState<{ itemId: number; itemName: string } | null>(null);

  const completedAch = profile.completedAchievements || [];

  useEffect(() => {
    setLoadingList(true);
    fetchAllDungeons()
      .then(setAllLiveDungeons)
      .finally(() => setLoadingList(false));
  }, []);

  useEffect(() => {
    if (initialBossId) {
      setSelectedKey((initialBossId.startsWith('live:') ? initialBossId : `cur:${initialBossId}`));
    }
  }, [initialBossId]);

  // Merge our 20 hand-crafted Pro Strategy guides with ALL 207 official DofusDB dungeons!
  const unifiedList = useMemo<UnifiedDungeonItem[]>(() => {
    const items: UnifiedDungeonItem[] = [];
    const matchedLiveIds = new Set<number>();

    for (const cb of DUNGEON_BOSSES) {
      const cbNorm = norm(cb.name);
      const dgNorm = norm(cb.dungeonName);
      const liveMatch = allLiveDungeons.find(
        (ld) => norm(ld.name).includes(cbNorm) || dgNorm.includes(norm(ld.name)) || norm(ld.name).includes(dgNorm)
      );
      if (liveMatch) matchedLiveIds.add(liveMatch.id);
      items.push({
        key: `cur:${cb.id}`,
        name: cb.name,
        dungeonName: cb.dungeonName,
        level: cb.level,
        zone: cb.zone,
        imgUrl: cb.imgUrl,
        curated: cb,
        liveSummary: liveMatch,
      });
    }

    for (const ld of allLiveDungeons) {
      if (matchedLiveIds.has(ld.id)) continue;
      items.push({
        key: `live:${ld.id}`,
        name: ld.name,
        dungeonName: ld.name,
        level: ld.level,
        zone: `Donjon Officiel Niv. ${ld.level}`,
        liveSummary: ld,
      });
    }

    return items.sort((a, b) => {
      // In 'all' mode with no search, sort by level descending for endgame visibility, or level ascending? Ascending 10->200 or Pro first!
      if (Boolean(a.curated) !== Boolean(b.curated) && filter === 'all' && !search.trim()) {
        return a.curated ? -1 : 1;
      }
      return b.level - a.level;
    });
  }, [allLiveDungeons, filter, search]);

  const filtered = useMemo(() => {
    const q = norm(search.trim());
    return unifiedList.filter((item) => {
      const matchSearch =
        !q ||
        norm(item.name).includes(q) ||
        norm(item.dungeonName).includes(q) ||
        norm(item.zone).includes(q);
      const matchFilter =
        filter === 'all'
          ? true
          : filter === 'pro'
            ? Boolean(item.curated)
            : filter === '200'
              ? item.level >= 190
              : filter === 'mid'
                ? item.level > 100 && item.level < 190
                : item.level <= 100;
      return matchSearch && matchFilter;
    });
  }, [unifiedList, search, filter]);

  const activeItem =
    unifiedList.find((u) => u.key === selectedKey || (u.liveSummary && 'live:'+u.liveSummary.id === selectedKey)) || filtered[0] || unifiedList[0];

  // Fetch live boss stats, resistances, drops, key & official achievements whenever activeItem changes
  useEffect(() => {
    if (!activeItem?.liveSummary) {
      setLiveDetail(null);
      return;
    }
    let mounted = true;
    setLoadingDetail(true);
    setLoadingRelatedQuests(true);
    fetchDungeonLiveDetail(activeItem.liveSummary)
      .then((det) => {
        if (mounted) setLiveDetail(det);
      })
      .finally(() => {
        if (mounted) setLoadingDetail(false);
      });
    fetchDungeonRelatedQuests(activeItem.liveSummary.id)
      .then((qs) => {
        if (mounted) setRelatedQuests(qs);
      })
      .finally(() => {
        if (mounted) setLoadingRelatedQuests(false);
      });
    return () => {
      mounted = false;
    };
  }, [activeItem?.key, activeItem?.liveSummary?.id]);

  const entranceCoord = activeItem?.curated?.entrance
    ? activeItem.curated.entrance
    : typeof liveDetail?.posX === 'number' && typeof liveDetail?.posY === 'number'
      ? { x: liveDetail.posX, y: liveDetail.posY, label: liveDetail.name }
      : null;

  const bossArtwork = activeItem?.curated?.imgUrl || liveDetail?.boss?.imgUrl || DOFUS_UI_ICONS.dungeonKey;
  const bossDisplayName = activeItem?.curated?.name || liveDetail?.boss?.name || activeItem?.name || '';

  return (
    <div className="anim-fade-up dungeon-view" style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 24 }}>
      {/* Open Editorial Dungeons Header */}
      <div className="dodex-page-header" style={{ padding: '2px 2px 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src={DOFUS_UI_ICONS.dungeonKey} alt="" style={{ width: 34, height: 34, objectFit: 'contain' }} />
            <div>
              <h2 className="font-dofus" style={{ fontSize: 18, color: '#fff' }}>
                Donjons &amp; Boss · {unifiedList.length} fiches
              </h2>
              <p style={{ fontSize: 11.5, color: 'var(--kg-text-muted)', marginTop: 1 }}>
                Résistances, butin, clés et succès. Choisis un boss pour préparer le combat.
              </p>
            </div>
          </div>

          <ChoicePanel<FilterMode> label="Donjons" value={filter} onSelect={setFilter} options={[
            { id:'all', label:'Tous les niveaux', badge:unifiedList.length },
            { id:'pro', label:'Guides stratégiques', badge:DUNGEON_BOSSES.length },
            { id:'low', label:'Niv. 1–100' }, { id:'mid', label:'Niv. 101–189' }, { id:'200', label:'Niv. 190–200' },
          ]}/>
        </div>

        <div className="boss-search" style={{ position: 'relative', marginTop: 10 }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--kg-text-muted)' }} />
          <input
            type="search" aria-label="Rechercher un donjon ou un boss"
            className="dofus-input"
            style={{ paddingLeft: 32 }}
            placeholder="Rechercher un donjon ou un boss…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <span role="status">{filtered.length} résultat{filtered.length !== 1 ? 's' : ''}</span>
        </div>
      </div>

      {/* Master-Detail Split (Responsive!) */}
      <div className="dungeons-master-grid">
        {/* Left Sticky Scrollable List of ALL Dungeons */}
        <div className="guides-chain-sticky" style={{ display: 'flex', flexDirection: 'column', gap: 5, overflowY: 'auto', paddingRight: 3 }}>
          {loadingList && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: 14, fontSize: 11.5, color: 'var(--kg-text-muted)' }}>
              <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> Chargement des donjons DofusDB…
            </div>
          )}
          {!loadingList && !filtered.length && (
            <div className="dofus-panel boss-empty">
              Aucun donjon trouvé.
              <button type="button" className="dofus-btn" onClick={() => { setSearch(''); setFilter('all'); }}>
                Réinitialiser les filtres
              </button>
            </div>
          )}
          {filtered.map((item) => {
            const active = activeItem?.key === item.key;
            return (
              <button
                key={item.key}
                aria-pressed={active}
                type="button"
                onClick={() => setSelectedKey(item.key)}
                className="dofus-panel card-lift boss-choice"
                style={{
                  padding: '8px 10px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 9,
                  flexShrink: 0,
                  cursor: 'pointer',
                  textAlign: 'left',
                  borderColor: active ? 'var(--kg-accent)' : undefined,
                  background: active
                    ? 'linear-gradient(135deg, color-mix(in srgb, var(--kg-accent) 18%, var(--kg-bg-elevated)), var(--kg-bg-panel))'
                    : undefined,
                }}
              >
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 8,
                    background: 'rgba(0,0,0,0.45)',
                    border: '1px solid rgba(255,255,255,0.09)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <img
                    src={item.imgUrl || DOFUS_UI_ICONS.dungeonKey}
                    alt=""
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (img.dataset.fb !== '1') {
                        img.dataset.fb = '1';
                        img.src = DOFUS_UI_ICONS.dungeonKey;
                      }
                    }}
                    style={{ width: 30, height: 30, objectFit: 'contain' }}
                  />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 700, color: '#fff', overflowWrap: 'anywhere', lineHeight: 1.32 }}>
                      {item.name}
                    </span>
                    <span style={{ flexShrink: 0 }} className="dofus-badge dofus-badge-gold">Niv. {item.level}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 2 }}>
                    {item.curated && (
                      <span className="dofus-badge dofus-badge-green" style={{ fontSize: 9, padding: '1px 5px', whiteSpace: 'nowrap', flexShrink: 0 }}>
                        Guide Strat
                      </span>
                    )}
                    <span style={{ fontSize: 10, color: 'var(--kg-text-muted)', overflowWrap: 'anywhere', lineHeight: 1.32 }}>
                      {item.zone}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Detailed Live Boss Sheet with Cinematic Open Boss Banner */}
        {activeItem && (
          <div className="dofus-panel anim-fade-up boss-sheet" key={activeItem.key} style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 15, position: 'relative', overflow: 'hidden' }}>
            <CinematicBackdrop scene="banner-dungeons" fallbackImage="banner-dungeons" className="scene-dungeons" />
            {/* Cinematic Radial Boss Watermark Backdrop */}
            <img
              src={bossArtwork}
              alt=""
              aria-hidden="true"
              style={{
                position: 'absolute',
                right: -10,
                top: -12,
                width: 195,
                height: 195,
                objectFit: 'contain',
                opacity: 0.12,
                filter: 'blur(0.5px)',
                pointerEvents: 'none',
                maskImage: 'radial-gradient(circle at 70% 35%, rgba(0,0,0,0.95) 0%, transparent 78%)',
                WebkitMaskImage: 'radial-gradient(circle at 70% 35%, rgba(0,0,0,0.95) 0%, transparent 78%)',
              }}
            />

            {/* Open Cinematic Boss Header */}
            <div className="boss-banner" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, paddingBottom: 14, borderBottom: '1px solid rgba(255,255,255,0.055)', position: 'relative', zIndex: 2 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div className="boss-portrait"
                  style={{
                    width: 74,
                    height: 74,
                    borderRadius: 16,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <img src={bossArtwork} alt={bossDisplayName} style={{ width: 60, height: 60, objectFit: 'contain' }} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--kg-accent)' }}>
                      Niv. {activeItem.level} · {activeItem.zone}
                    </span>
                    {activeItem.curated && <span className="dofus-badge dofus-badge-green">Guide Strat</span>}
                  </div>
                  <h3 className="font-dofus" style={{ fontSize: 22, fontWeight: 800, color: '#faf9fd', marginTop: 2, letterSpacing: '-0.025em' }}>
                    {bossDisplayName}
                  </h3>
                  <div style={{ fontSize: 12, color: 'var(--kg-text-muted)', marginTop: 1 }}>
                    {activeItem.dungeonName}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 8, flexWrap: 'wrap' }}>
                    {entranceCoord && (
                      <CoordChip x={entranceCoord.x} y={entranceCoord.y} label={entranceCoord.label} onTravel={onTravel} />
                    )}
                    {liveDetail?.keyItem && (
                      <button
                        type="button"
                        className="dofus-btn boss-key"
                        style={{ padding: '4px 8px', fontSize: 11 }}
                        onClick={() =>
                          setCraftKeyModal({
                            itemId: liveDetail.keyItem!.id,
                            itemName: liveDetail.keyItem!.name,
                          })
                        }
                      >
                        {liveDetail.keyItem.iconUrl && (
                          <img src={liveDetail.keyItem.iconUrl} alt="" style={{ width: 15, height: 15, objectFit: 'contain' }} />
                        )}
                        <Hammer size={11} /> Fabriquer la clé
                      </button>
                    )}
                    <button
                      type="button"
                      className="dofus-btn dofus-btn-primary boss-ai"
                      style={{ padding: '4px 9px', fontSize: 11 }}
                      onClick={() =>
                        onAskAi(
                          `Explique-moi le délock exact, la stratégie de combat et les astuces Duo/Succès pour le boss "${bossDisplayName}" (${activeItem.dungeonName}, Niv. ${activeItem.level}) avec ma classe !`
                        )
                      }
                    >
                      <Sparkles size={11} /> Stratégie IA
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* LIVE BOSS COMBAT STATS & RESISTANCES FROM DOFUSDB */}
            {loadingDetail ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: 'var(--kg-text-muted)', padding: '6px 0' }}>
                <Loader2 size={14} style={{ animation: 'spin 1s linear infinite', color: 'var(--kg-accent)' }} />
                Synchronisation des stats, faiblesses, drops et succès officiels…
              </div>
            ) : (
              liveDetail?.boss && (
                <div className="dofus-panel" style={{ padding: 11 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 9 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--kg-accent)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Statistiques & Faiblesses Officielles ({liveDetail.boss.name})
                    </span>
                    <div style={{ display: 'flex', gap: 10, fontSize: 12, fontWeight: 700 }} className="tabular-nums">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#fca5a5' }}>
                        <img src={DOFUS_STAT_ICONS.vitality} alt="PV" style={{ width: 15, height: 15, objectFit: 'contain' }} />
                        {liveDetail.boss.hp.toLocaleString('fr-FR')} PV
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#60a5fa' }}>
                        <img src={DOFUS_STAT_ICONS.pa} alt="PA" style={{ width: 15, height: 15, objectFit: 'contain' }} />
                        {liveDetail.boss.ap} PA
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#4ade80' }}>
                        <img src={DOFUS_STAT_ICONS.pm} alt="PM" style={{ width: 15, height: 15, objectFit: 'contain' }} />
                        {liveDetail.boss.mp} PM
                      </span>
                    </div>
                  </div>

                  {/* 5-Element Resistances with Official In-Game Icons */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
                    {[
                      { label: 'Neutre', val: liveDetail.boss.resNeutral, iconUrl: DOFUS_STAT_ICONS.resNeutral },
                      { label: 'Terre', val: liveDetail.boss.resEarth, iconUrl: DOFUS_STAT_ICONS.resEarth },
                      { label: 'Feu', val: liveDetail.boss.resFire, iconUrl: DOFUS_STAT_ICONS.resFire },
                      { label: 'Eau', val: liveDetail.boss.resWater, iconUrl: DOFUS_STAT_ICONS.resWater },
                      { label: 'Air', val: liveDetail.boss.resAir, iconUrl: DOFUS_STAT_ICONS.resAir },
                    ].map((r) => {
                      const isWeak = r.val <= 5;
                      return (
                        <div
                          key={r.label}
                          className="boss-resist"
                          style={{
                            padding: '7px 4px',
                            borderRadius: 8,
                            textAlign: 'center',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 2,
                            background: isWeak ? 'rgba(34,197,94,0.12)' : 'rgba(0,0,0,0.55)',
                            border: isWeak ? '1px solid rgba(34,197,94,0.45)' : '1px solid rgba(255,255,255,0.06)',
                          }}
                        >
                          <img src={r.iconUrl} alt="" style={{ width: 16, height: 16, objectFit: 'contain' }} />
                          <span>{r.label}</span>
                          <div className="tabular-nums" style={{ fontSize: 13, fontWeight: 800, color: isWeak ? '#86efac' : '#fff' }}>
                            {r.val}%
                          </div>
                          {isWeak && <div style={{ fontSize: 9, color: '#86efac', fontWeight: 700 }}>Faiblesse</div>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )
            )}

            {/* CURATED PRO DELOCK & STRATEGY (if available) */}
            {activeItem.curated && (
              <>
                <div className="boss-tactics" style={{ padding: 11, borderRadius: 9, background: 'color-mix(in srgb,var(--kg-accent) 8%,transparent)', border: '1px solid color-mix(in srgb,var(--kg-accent) 30%,transparent)' }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--kg-accent)', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                    <Swords size={14} /> Invulnérabilité & Délock
                  </div>
                  <ol style={{ paddingLeft: 18, fontSize: 12, color: 'var(--kg-text)', display: 'flex', flexDirection: 'column', gap: 5, lineHeight: 1.45 }}>
                    {activeItem.curated.delockSteps.map((st, i) => (
                      <li key={i}>{st}</li>
                    ))}
                  </ol>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                  <div className="dofus-panel" style={{ padding: 11 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--kg-secondary)', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                      <ShieldAlert size={13} /> Stratégie & Placement
                    </div>
                    <ul style={{ paddingLeft: 16, fontSize: 11.5, color: 'var(--kg-text-muted)', display: 'flex', flexDirection: 'column', gap: 5 }}>
                      {activeItem.curated.combatStrategy.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                    <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                      {activeItem.curated.recommendedClasses.map((c) => (
                        <span key={c} className="dofus-badge dofus-badge-green">{c}</span>
                      ))}
                    </div>
                  </div>

                  <div className="dofus-panel" style={{ padding: 11, borderColor: 'rgba(239,68,68,0.3)' }}>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: '#f87171', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                      <AlertTriangle size={13} /> Pièges & Dangers
                    </div>
                    <ul style={{ paddingLeft: 16, fontSize: 11.5, color: '#fecaca', display: 'flex', flexDirection: 'column', gap: 5 }}>
                      {activeItem.curated.dangerAlerts.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </>
            )}

            {/* LIVE BOSS DROPS */}
            {liveDetail?.boss && liveDetail.boss.drops.length > 0 && (
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 7 }}>
                  <Package size={14} style={{ color: 'var(--kg-accent)' }} /> Butin & Ressources du Boss
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 6 }}>
                  {liveDetail.boss.drops.map((dr) => (
                    <div
                      key={dr.itemId} className="boss-drop"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '6px 8px',
                        borderRadius: 8,
                        background: 'rgba(0,0,0,0.35)',
                        border: '1px solid rgba(255,255,255,0.06)',
                      }}
                    >
                      {dr.iconUrl && (
                        <img src={dr.iconUrl} alt="" style={{ width: 24, height: 24, objectFit: 'contain', flexShrink: 0 }} />
                      )}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 11, fontWeight: 600, color: '#fff', overflowWrap: 'anywhere', lineHeight: 1.35, marginBottom: 3 }}>
                          {dr.name}
                        </div>
                        <div className="tabular-nums" style={{ fontSize: 10, color: 'var(--kg-accent)', fontWeight: 700 }}>
                          {dr.rate} % de base
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ACHIEVEMENTS (CURATED TIPS + ALL LIVE DOFUSDB DUNGEON ACHIEVEMENTS!) */}
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <Award size={15} style={{ color: 'var(--kg-accent)' }} /> Succès du Donjon (Suivi sur {profile.name})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {activeItem.curated
                  ? activeItem.curated.achievements.map((ach) => {
                      const done = completedAch.includes(ach.id);
                      return (
                        <button type="button" className="boss-achievement" aria-pressed={done}
                          key={ach.id}
                          onClick={() => onToggleAchievement(ach.id)}
                          style={{
                            padding: '8px 10px',
                            borderRadius: 8,
                            cursor: 'pointer',
                            background: done ? 'color-mix(in srgb, var(--kg-secondary) 12%, rgba(0,0,0,0.35))' : 'rgba(0,0,0,0.32)',
                            border: done ? '1px solid color-mix(in srgb, var(--kg-secondary) 48%, transparent)' : '1px solid rgba(255,255,255,0.07)',
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: 9,
                          }}
                        >
                          <div style={{ color: done ? 'var(--kg-secondary)' : 'var(--kg-text-dim)', marginTop: 1 }}>
                            {done ? <CheckCircle2 size={15} /> : <Circle size={15} />}
                          </div>
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                              <strong style={{ fontSize: 12, color: '#fff', textDecoration: done ? 'line-through' : 'none' }}>
                                {ach.name}
                              </strong>
                              <span className="dofus-badge dofus-badge-gold">{ach.difficulty}</span>
                            </div>
                            <p style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 2, lineHeight: 1.4 }}>{ach.tip}</p>
                          </div>
                        </button>
                      );
                    })
                  : null}

                {liveDetail?.achievements.map((la) => {
                  const key = `live-ach-${la.id}`;
                  const done = completedAch.includes(key);
                  return (
                    <button type="button" className="boss-achievement" aria-pressed={done}
                      key={la.id}
                      onClick={() => onToggleAchievement(key)}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 8,
                        cursor: 'pointer',
                        background: done ? 'color-mix(in srgb, var(--kg-secondary) 12%, rgba(0,0,0,0.35))' : 'rgba(0,0,0,0.32)',
                        border: done ? '1px solid color-mix(in srgb, var(--kg-secondary) 48%, transparent)' : '1px solid rgba(255,255,255,0.07)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 9,
                      }}
                    >
                      <div style={{ color: done ? 'var(--kg-secondary)' : 'var(--kg-text-dim)' }}>
                        {done ? <CheckCircle2 size={15} /> : <Circle size={15} />}
                      </div>
                      {la.iconUrl && (
                        <img src={la.iconUrl} alt="" style={{ width: 22, height: 22, objectFit: 'contain', flexShrink: 0 }} />
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <strong style={{ fontSize: 12, color: '#fff', textDecoration: done ? 'line-through' : 'none' }}>
                            {la.name}
                          </strong>
                          <span className="dofus-badge">+{la.points} pts</span>
                        </div>
                        {la.description && (
                          <div style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 1 }}>{la.description}</div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* MONOCOMPTE SYNERGY: ALL QUESTS REQUIRING THIS DUNGEON! */}
            {(loadingRelatedQuests || relatedQuests.length > 0) && (
              <div style={{ paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.055)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--kg-accent)' }}>
                    Quêtes liées à ce Donjon ({relatedQuests.length}) · À prendre avant d'entrer !
                  </span>
                </div>
                {loadingRelatedQuests ? (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 6 }}>
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="dodex-skeleton" style={{ height: 34 }} />
                    ))}
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 6 }}>
                    {relatedQuests.map((q) => {
                      const done = profile.completedQuestIds.includes(q.id);
                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => onOpenLiveQuest?.(q.id)}
                          className="dodex-surface-quiet"
                          style={{
                            padding: '7px 9px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 7,
                            textAlign: 'left',
                            cursor: onOpenLiveQuest ? 'pointer' : 'default',
                            borderColor: done ? 'rgba(16,185,129,0.35)' : undefined,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                            {done ? (
                              <CheckCircle2 size={13} style={{ color: '#10b981', flexShrink: 0 }} />
                            ) : (
                              <img src={DOFUS_UI_ICONS.questsScroll} alt="" style={{ width: 14, height: 14, objectFit: 'contain', flexShrink: 0 }} />
                            )}
                            <span style={{ fontSize: 11.5, fontWeight: 600, color: done ? '#a7f3d0' : '#faf9fd', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textDecoration: done ? 'line-through' : 'none' }}>
                              {q.name}
                            </span>
                          </div>
                          <span className="tabular-nums" style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--kg-text-muted)', flexShrink: 0 }}>
                            Niv. {q.levelMin}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* In-App Key Craft Overlay Modal */}
      {craftKeyModal && (
        <CraftOverlayModal
          mode="single"
          itemId={craftKeyModal.itemId}
          itemName={craftKeyModal.itemName}
          onClose={() => setCraftKeyModal(null)}
        />
      )}
    </div>
  );
};
