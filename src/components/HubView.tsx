import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Circle,
  Compass,
  Flame,
  PanelRight,
  Pin,
  Shield,
  Sparkles,
} from 'lucide-react';
import { CharacterProfile, DofusRoadmap, DofusWindowInfo } from '../types/dofus';
import { getClassById } from '../data/classes';
import { DOFUS_ROADMAPS } from '../data/roadmaps';
import { PROGRESSION_GUIDES } from '../data/progressionGuides';
import { DUNGEON_BOSSES } from '../data/dungeons';
import { META_STUFFS } from '../data/metaStuffs';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import { DailyAlmanax, fetchTodayAlmanax, fetchUpcomingAlmanax } from '../services/dofusdb';
import { CoordChip } from './CoordChip';
import { DailiesTracker } from './DailiesTracker';
import { PortalsWidget } from './PortalsWidget';
import { addItemsToShoppingList } from '../services/shoppingList';

interface HubViewProps {
  profile: CharacterProfile;
  activeRoadmap: DofusRoadmap;
  dofusWindows: DofusWindowInfo[];
  onNavigate: (tab: 'dofus' | 'beginner' | 'dungeons' | 'stuffs' | 'quests' | 'hunt' | 'ocre' | 'wanted' | 'dreams' | 'ai' | 'profiles' | 'settings') => void;
  onSelectRoadmap: (id: string) => void;
  onOpenLiveQuest: (questId: number) => void;
  onTravel: (x: number, y: number, label?: string) => void;
  onEnterHud: () => void;
  onOpenExternal?: (url: string) => void;
}

export const HubView: React.FC<HubViewProps> = ({
  profile,
  activeRoadmap,
  dofusWindows,
  onNavigate,
  onSelectRoadmap,
  onOpenLiveQuest,
  onTravel,
  onEnterHud,
  onOpenExternal,
}) => {
  const cls = getClassById(profile.classId);
  const allActiveQuests = activeRoadmap.phases.flatMap((p) => p.quests);
  const doneActive = allActiveQuests.filter((q) => profile.completedQuestIds.includes(q.dofusdbId)).length;
  const pctActive = allActiveQuests.length ? Math.round((doneActive / allActiveQuests.length) * 100) : 0;
  const nextQuest =
    allActiveQuests.find((q) => !profile.completedQuestIds.includes(q.dofusdbId)) || allActiveQuests[0];
  const nextCoord = nextQuest?.steps[0]?.coords?.[0];

  const unlockedDofusCount = DOFUS_ROADMAPS.filter((rm) => {
    const qList = rm.phases.flatMap((p) => p.quests);
    return qList.length > 0 && qList.every((q) => profile.completedQuestIds.includes(q.dofusdbId));
  }).length;

  const doneAchCount = (profile.completedAchievements || []).length;
  const totalAchCount = DUNGEON_BOSSES.reduce((acc, b) => acc + b.achievements.length, 0);

  const recommendedStuff =
    META_STUFFS.find((s) => s.recommendedClassIds.includes(profile.classId) && s.levelBracket <= profile.level + 20) ||
    META_STUFFS[0];

  // Live Daily + 7-Day Upcoming Almanax (with per-day "Acheté / Préparé" monocompte checklist!)
  const [almanax, setAlmanax] = useState<DailyAlmanax | null>(null);
  const [upcomingAlmanax, setUpcomingAlmanax] = useState<DailyAlmanax[]>([]);
  const [showWeekAlmanax, setShowWeekAlmanax] = useState(true);
  const boughtStorageKey = `dodex_almanax_bought_${profile.id}`;
  const [boughtDates, setBoughtDates] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(boughtStorageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const todayKey = `dodex_almanax_${profile.id}_${new Date().toISOString().slice(0, 10)}`;
  const [almanaxDone, setAlmanaxDone] = useState<boolean>(() => localStorage.getItem(todayKey) === '1');
  const [almanaxCartSent, setAlmanaxCartSent] = useState(false);

  useEffect(() => {
    setAlmanaxDone(localStorage.getItem(todayKey) === '1');
  }, [todayKey]);

  useEffect(() => {
    fetchTodayAlmanax().then(setAlmanax);
    fetchUpcomingAlmanax(7).then((arr) => {
      setUpcomingAlmanax(arr);
      if (arr.length > 0) setAlmanax((prev) => prev || arr[0]);
    });
  }, []);

  const toggleBoughtDate = (dateStr: string) => {
    setBoughtDates((prev) => {
      const next = prev.includes(dateStr) ? prev.filter((d) => d !== dateStr) : [...prev, dateStr];
      try {
        localStorage.setItem(boughtStorageKey, JSON.stringify(next.slice(-30)));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const toggleAlmanaxDone = () => {
    const next = !almanaxDone;
    setAlmanaxDone(next);
    if (next) localStorage.setItem(todayKey, '1');
    else localStorage.removeItem(todayKey);
  };

  return (
    <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 18, paddingBottom: 26 }}>
      {/* OPEN CINEMATIC RIOT/APPLE HERO STAGE (Zero Heavy Box!) */}
      <div
        className="dodex-page-header"
        style={{
          padding: '6px 4px 18px',
          position: 'relative',
          overflow: 'hidden',
          gap: 16,
        }}
      >
        {/* Official Ankama Dofus 3 Unity Hero Silhouette fading seamlessly into open OLED space */}
        <img
          src={cls.unityAvatarUrl}
          alt=""
          aria-hidden="true"
          style={{
            position: 'absolute',
            right: -10,
            top: -12,
            height: '125%',
            width: 310,
            objectFit: 'cover',
            objectPosition: 'center 20%',
            opacity: 0.2,
            pointerEvents: 'none',
            maskImage: 'radial-gradient(ellipse 85% 95% at 75% 45%, rgba(0,0,0,0.95) 0%, transparent 80%)',
            WebkitMaskImage: 'radial-gradient(ellipse 85% 95% at 75% 45%, rgba(0,0,0,0.95) 0%, transparent 80%)',
          }}
        />

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, position: 'relative', zIndex: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 15 }}>
            <div
              style={{
                width: 68,
                height: 68,
                borderRadius: 16,
                padding: 3,
                background: `radial-gradient(circle at top, ${cls.color}36, rgba(8,8,12,0.9))`,
                border: `1.5px solid ${cls.color}aa`,
                boxShadow: `0 10px 26px ${cls.color}28`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                position: 'relative',
              }}
            >
              <img
                src={profile.gender === 'male' ? cls.maleHeadUrl : cls.femaleHeadUrl}
                alt={cls.name}
                style={{ width: '100%', height: '100%', borderRadius: 12, objectFit: 'contain' }}
              />
              <img
                src={cls.symbolUrl}
                alt=""
                style={{
                  position: 'absolute',
                  right: -6,
                  bottom: -6,
                  width: 22,
                  height: 22,
                  borderRadius: 999,
                  background: '#09090e',
                  border: `1.5px solid ${cls.color}`,
                }}
              />
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 800,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    color: cls.color,
                  }}
                >
                  {cls.name} · Niv. {profile.level} · {profile.server}
                </span>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 10,
                    fontWeight: 700,
                    color: dofusWindows.length > 0 ? '#6ee7b7' : 'var(--kg-text-dim)',
                  }}
                >
                  <span
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 99,
                      background: dofusWindows.length > 0 ? '#22c55e' : '#52525b',
                      boxShadow: dofusWindows.length > 0 ? '0 0 8px #22c55e' : 'none',
                    }}
                  />
                  {dofusWindows.length > 0 ? dofusWindows[0].MainWindowTitle.split(' - ')[0] : 'Dofus hors-ligne'}
                </span>
              </div>
              <h1 className="font-dofus" style={{ fontSize: 25, fontWeight: 800, color: '#faf9fd', marginTop: 3, letterSpacing: '-0.03em' }}>
                Bienvenue, {profile.name}
              </h1>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
            <button type="button" className="dofus-btn dofus-btn-primary" onClick={onEnterHud}>
              <PanelRight size={13} /> HUD In-Game
            </button>
            <button type="button" className="dofus-btn" onClick={() => onNavigate('beginner')}>
              <img src={DOFUS_UI_ICONS.beginnerManual} alt="" style={{ width: 14, height: 14, objectFit: 'contain' }} /> Débutant
            </button>
            <button type="button" className="dofus-btn" onClick={() => onNavigate('hunt')}>
              <img src={DOFUS_UI_ICONS.treasureChest} alt="" style={{ width: 14, height: 14, objectFit: 'contain' }} /> Chasse
            </button>
            <button type="button" className="dofus-btn" onClick={() => onNavigate('ocre')}>
              <img src={DOFUS_UI_ICONS.dofusOcre} alt="" style={{ width: 14, height: 14, objectFit: 'contain' }} /> Ocre
            </button>
            <button type="button" className="dofus-btn" onClick={() => onNavigate('ai')}>
              <Sparkles size={13} style={{ color: 'var(--kg-accent)' }} /> Oracle
            </button>
          </div>
        </div>

        {/* QUIET BORDERLESS TONAL KPI STRIP (Staggered Entrance!) */}
        <div className="stagger-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, position: 'relative', zIndex: 2 }}>
          {[
            { label: 'Quêtes validées', value: `${profile.completedQuestIds.length}`, sub: 'Sur 1 998 quêtes Dofus', color: '#faf9fd', target: 'quests' as const },
            { label: 'Dofus complétés', value: `${unlockedDofusCount} / ${DOFUS_ROADMAPS.length}`, sub: 'Collection du perso', color: 'var(--kg-ambient-1)', target: 'dofus' as const },
            { label: 'Succès Boss', value: `${doneAchCount} / ${totalAchCount}`, sub: 'Donjons & Délocks', color: 'var(--kg-secondary)', target: 'dungeons' as const },
            { label: 'Auto-Travel', value: '~0.3s', sub: 'Win32 Direct Unity', color: '#4ade80', target: 'hunt' as const },
          ].map((kpi) => (
            <button
              key={kpi.label}
              type="button"
              onClick={() => onNavigate(kpi.target)}
              className="dodex-surface-quiet"
              style={{
                padding: '11px 13px',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 10.5, fontWeight: 600, color: 'var(--kg-text-muted)' }}>
                <span>{kpi.label}</span>
                <span style={{ width: 6, height: 6, borderRadius: 99, background: kpi.color, opacity: 0.9 }} />
              </div>
              <div className="font-dofus tabular-nums" style={{ fontSize: 21, fontWeight: 800, color: kpi.color, marginTop: 4, letterSpacing: '-0.02em' }}>
                {kpi.value}
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--kg-text-dim)', marginTop: 1 }}>{kpi.sub}</div>
            </button>
          ))}
        </div>
      </div>

      {/* RESUME ACTIVE GUIDE + RECOMMENDED META STUFF */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: 12 }}>
        {/* Resume Card */}
        <div
          className="dofus-panel card-lift"
          style={{
            padding: 15,
            background: `linear-gradient(145deg, ${activeRoadmap.bannerAccent}1c 0%, rgba(16,18,25,0.95) 65%)`,
            borderColor: `${activeRoadmap.bannerAccent}55`,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 11,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span className="dofus-badge dofus-badge-gold">
                <Flame size={10} /> Reprendre ta progression
              </span>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--kg-accent)' }}>{pctActive}%</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 11, marginTop: 10 }}>
              <img
                src={activeRoadmap.iconUrl}
                alt={activeRoadmap.name}
                style={{ width: 44, height: 44, objectFit: 'contain' }}
              />
              <div>
                <h3 className="font-dofus" style={{ fontSize: 16, color: '#fff' }}>
                  {activeRoadmap.name}
                </h3>
                <div style={{ fontSize: 11.5, color: 'var(--kg-text-muted)' }}>
                  Prochaine étape : <strong style={{ color: '#fff' }}>{nextQuest?.name || 'Terminé !'}</strong>
                </div>
              </div>
            </div>

            <div className="dofus-progress-track" style={{ marginTop: 10 }}>
              <div className="dofus-progress-fill shimmer-bar" style={{ width: `${pctActive}%` }} />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            {nextCoord && (
              <CoordChip x={nextCoord.x} y={nextCoord.y} label={nextCoord.label || 'Prochaine map'} onTravel={onTravel} />
            )}
            <button
              type="button"
              className="dofus-btn"
              onClick={() => {
                onSelectRoadmap(activeRoadmap.id);
                onNavigate('dofus');
              }}
            >
              Ouvrir le guide <ArrowRight size={13} />
            </button>
          </div>
        </div>

        {/* Meta Stuff Quick Peek */}
        <div
          className="dofus-panel card-lift"
          style={{
            padding: 15,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 11,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span className="dofus-badge dofus-badge-green">
                <Shield size={10} /> Stuff Meta ATM ({cls.name})
              </span>
              <span className="dofus-badge">
                {recommendedStuff.statsSummary.pa}/{recommendedStuff.statsSummary.pm} • Niv. {recommendedStuff.levelBracket}
              </span>
            </div>
            <h3 className="font-dofus" style={{ fontSize: 15, color: '#fff', marginTop: 9 }}>
              {recommendedStuff.name}
            </h3>
            <p style={{ fontSize: 11.5, color: 'var(--kg-text-muted)', marginTop: 3 }}>
              {recommendedStuff.tagline}
            </p>
            <div style={{ display: 'flex', gap: 5, marginTop: 10, flexWrap: 'wrap' }}>
              {recommendedStuff.items.slice(0, 7).map((it) => (
                <div
                  key={it.slot}
                  title={`${it.slot} : ${it.name}`}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 7,
                    background: 'rgba(0,0,0,0.45)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <img src={it.iconUrl} alt={it.name} style={{ width: 26, height: 26, objectFit: 'contain' }} />
                </div>
              ))}
            </div>
          </div>

          <button type="button" className="dofus-btn" onClick={() => onNavigate('stuffs')}>
            Voir tous les Meilleurs Stuffs ATM <ArrowRight size={13} />
          </button>
        </div>
      </div>

      {/* LIVE DAILY + 7-DAY UPCOMING ALMANAX PLANNER (MONOCOMPTE HDV ANTICIPATION) */}
      {(almanax || upcomingAlmanax.length > 0) && (
        <div
          className="dofus-panel"
          style={{
            padding: '13px 15px',
            display: 'flex',
            flexDirection: 'column',
            gap: 11,
            borderColor: almanaxDone
              ? 'color-mix(in srgb, var(--kg-secondary) 44%, transparent)'
              : 'color-mix(in srgb, var(--kg-accent) 26%, rgba(255,255,255,0.06))',
          }}
        >
          {almanax && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 11, flex: 1, minWidth: 240 }}>
                <div className="paperdoll-icon-box" style={{ width: 46, height: 46 }}>
                  {almanax.itemIconUrl && (
                    <img
                      src={almanax.itemIconUrl}
                      alt={almanax.itemName}
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      style={{ width: 36, height: 36, objectFit: 'contain' }}
                    />
                  )}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                    <span className="dofus-badge dofus-badge-gold">
                      <Calendar size={10} /> Almanax du Jour
                    </span>
                    <span style={{ fontSize: 12.5, fontWeight: 700, color: '#fff' }}>
                      Offrande : <span style={{ color: 'var(--kg-accent)' }}>{almanax.quantity}× {almanax.itemName}</span>
                    </span>
                  </div>
                  <p style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 3, lineHeight: 1.4 }}>
                    <strong style={{ color: '#e2e8f0' }}>{almanax.bonusTitle} :</strong> {almanax.bonusDesc}
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                <CoordChip x={-4} y={-24} label="Sanctuaire Almanax" onTravel={onTravel} compact />
                <button
                  type="button"
                  className={`dofus-btn ${almanaxDone ? 'dofus-btn-emerald' : ''}`}
                  style={{ padding: '4.5px 10px', fontSize: 11 }}
                  onClick={toggleAlmanaxDone}
                >
                  {almanaxDone ? <CheckCircle2 size={13} /> : <Circle size={13} />}
                  {almanaxDone ? 'Fait' : 'Valider'}
                </button>
                {upcomingAlmanax.length > 1 && (
                  <button
                    type="button"
                    className="dofus-btn"
                    style={{ padding: '4.5px 9px', fontSize: 10.5 }}
                    onClick={() => setShowWeekAlmanax((v) => !v)}
                  >
                    {showWeekAlmanax ? 'Masquer 7j' : 'Prévoir 7j'}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 7-Day Upcoming HDV Anticipation Strip */}
          {showWeekAlmanax && upcomingAlmanax.length > 1 && (
            <div style={{ paddingTop: 9, borderTop: '1px solid rgba(255,255,255,0.055)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7, gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--kg-text-dim)' }}>
                  Offrandes des 7 prochains jours · Anticipation HDV (clique pour cocher acheté)
                </span>
                <button
                  type="button"
                  className={`dofus-btn ${almanaxCartSent ? 'dofus-btn-emerald' : ''}`}
                  style={{ padding: '2.5px 8px', fontSize: 10 }}
                  onClick={() => {
                    const pending = upcomingAlmanax
                      .slice(0, 7)
                      .filter((d) => !boughtDates.includes(d.date));
                    if (!pending.length) return;
                    addItemsToShoppingList(
                      profile.id,
                      pending.map((d) => ({ name: d.itemName, qty: d.quantity, iconUrl: d.itemIconUrl })),
                      'Almanax 7j'
                    );
                    setAlmanaxCartSent(true);
                    setTimeout(() => setAlmanaxCartSent(false), 2200);
                  }}
                >
                  {almanaxCartSent ? '✓ Envoyé au Panier HDV' : '+ Panier HDV (7j)'}
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 7 }}>
                {upcomingAlmanax.slice(1, 7).map((day) => {
                  const bought = boughtDates.includes(day.date);
                  const dObj = new Date(`${day.date}T12:00:00`);
                  const dayLabel = Number.isNaN(dObj.getTime())
                    ? day.date
                    : dObj.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
                  return (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() => toggleBoughtDate(day.date)}
                      className="dodex-surface-quiet"
                      title={`${day.bonusTitle} : ${day.bonusDesc}`}
                      style={{
                        padding: '8px 9px',
                        textAlign: 'left',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 5,
                        minWidth: 0,
                        width: '100%',
                        overflow: 'hidden',
                        borderColor: bought ? 'rgba(16,185,129,0.42)' : undefined,
                        background: bought ? 'rgba(16,185,129,0.08)' : undefined,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, width: '100%' }}>
                        <span style={{ fontSize: 9.5, fontWeight: 800, textTransform: 'uppercase', color: bought ? '#6ee7b7' : 'var(--kg-accent)' }}>
                          {dayLabel}
                        </span>
                        {bought ? (
                          <CheckCircle2 size={12} style={{ color: '#10b981', flexShrink: 0 }} />
                        ) : (
                          <Circle size={12} style={{ color: 'var(--kg-text-dim)', flexShrink: 0 }} />
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, width: '100%' }}>
                        {day.itemIconUrl && (
                          <img
                            src={day.itemIconUrl}
                            alt=""
                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                            style={{ width: 22, height: 22, objectFit: 'contain', flexShrink: 0 }}
                          />
                        )}
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: 11, fontWeight: 700, color: '#faf9fd', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textDecoration: bought ? 'line-through' : 'none' }}>
                            {day.quantity}× {day.itemName}
                          </div>
                          <div style={{ fontSize: 9.5, color: 'var(--kg-text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {day.bonusTitle}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* QUICK ACCESS MODULES GRID WITH OFFICIAL DOFUS ICONS */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10 }}>
        {[
          {
            title: 'Guides & Dofus',
            desc: `${DOFUS_ROADMAPS.length} Dofus + ${PROGRESSION_GUIDES.length} Parcours 1→200, Frigost, Pandala, Alignement`,
            img: DOFUS_UI_ICONS.guidesDofus,
            accent: '#E5A93C',
            tab: 'dofus' as const,
          },
          {
            title: 'Donjons & Boss (147)',
            desc: `100% des donjons officiels live : résistances, drops, clés craftables & ${DUNGEON_BOSSES.length} strats Pro`,
            img: DOFUS_UI_ICONS.dungeonKey,
            accent: '#EF4444',
            tab: 'dungeons' as const,
          },
          {
            title: 'Atelier Équipements',
            desc: `Portraits Dofus 3 Unity + ${META_STUFFS.length} builds (Niv. 30 → 200), icônes stats & Craft HDV`,
            img: DOFUS_UI_ICONS.equipmentShield,
            accent: '#A855F7',
            tab: 'stuffs' as const,
          },
          {
            title: 'Quêtes (1 998 Live)',
            desc: 'Base officielle DofusDB avec PNJ, objets & captures de maps',
            img: DOFUS_UI_ICONS.questsScroll,
            accent: '#38BDF8',
            tab: 'quests' as const,
          },
        ].map((card) => (
          <button
            key={card.title}
            type="button"
            className="dofus-panel card-lift"
            onClick={() => onNavigate(card.tab)}
            style={{
              padding: 13,
              textAlign: 'left',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: 7,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 9,
                  background: `${card.accent}1f`,
                  border: `1px solid ${card.accent}55`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <img src={card.img} alt="" style={{ width: 28, height: 28, objectFit: 'contain' }} />
              </div>
              <ArrowRight size={14} style={{ color: 'var(--kg-text-dim)' }} />
            </div>
            <div className="font-dofus" style={{ fontSize: 13.5, fontWeight: 700, color: '#fff' }}>
              {card.title}
            </div>
            <div style={{ fontSize: 11, color: 'var(--kg-text-muted)', lineHeight: 1.4 }}>
              {card.desc}
            </div>
          </button>
        ))}
      </div>

      {/* PINNED QUESTS QUICK ACCESS STRIP */}
      {profile.pinnedQuestIds.length > 0 && (
        <div className="dofus-panel" style={{ padding: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span className="font-dofus" style={{ fontSize: 13, color: 'var(--kg-accent)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Pin size={13} /> Quêtes Épinglées ({profile.pinnedQuestIds.length})
            </span>
            <button type="button" className="dofus-btn" style={{ padding: '3px 8px', fontSize: 10.5 }} onClick={() => onNavigate('quests')}>
              Base 1 998 quêtes
            </button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {profile.pinnedQuestIds.map((qid) => {
              const allKnownQuests = [...DOFUS_ROADMAPS, ...PROGRESSION_GUIDES].flatMap((g) =>
                g.phases.flatMap((p) => p.quests)
              );
              const found = allKnownQuests.find((q) => q.dofusdbId === qid);
              const done = profile.completedQuestIds.includes(qid);
              return (
                <button
                  key={qid}
                  type="button"
                  className="dofus-btn"
                  style={{
                    padding: '5px 10px',
                    fontSize: 11.5,
                    opacity: done ? 0.55 : 1,
                    borderColor: done ? 'var(--kg-secondary)' : 'color-mix(in srgb, var(--kg-accent) 40%, transparent)',
                  }}
                  onClick={() => onOpenLiveQuest(qid)}
                >
                  <img src={DOFUS_UI_ICONS.questsScroll} alt="" style={{ width: 14, height: 14, objectFit: 'contain' }} />
                  <span style={{ textDecoration: done ? 'line-through' : 'none' }}>
                    {found ? found.name : `Quête #${qid}`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* VITRINE INTERACTIVE DES 14 DOFUS */}
      <div className="dodex-surface-quiet" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
          <span style={{ fontSize: 11.5, fontWeight: 800, color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={13} style={{ color: 'var(--kg-accent)' }} />
            Collection des 14 Dofus ({unlockedDofusCount} / {DOFUS_ROADMAPS.length})
          </span>
          <button
            type="button"
            className="dofus-btn"
            style={{ padding: '3px 9px', fontSize: 10.5 }}
            onClick={() => onNavigate('dofus')}
          >
            Tous les guides
          </button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6 }}>
          {DOFUS_ROADMAPS.map((rm) => {
            const qs = rm.phases.flatMap((ph) => ph.quests);
            const done = qs.filter((q) => profile.completedQuestIds.includes(q.dofusdbId)).length;
            const pct = qs.length > 0 ? Math.round((done / qs.length) * 100) : 0;
            const unlocked = pct === 100;
            const isCurrent = activeRoadmap.id === rm.id;
            return (
              <button
                key={rm.id}
                type="button"
                onClick={() => {
                  onSelectRoadmap(rm.id);
                  onNavigate('dofus');
                }}
                title={`${rm.name} — ${done}/${qs.length} quêtes (${pct}%)`}
                style={{
                  padding: '7px 5px 6px',
                  borderRadius: 10,
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 4,
                  border: unlocked
                    ? `1px solid ${rm.bannerAccent}`
                    : isCurrent
                      ? `1px solid color-mix(in srgb, ${rm.bannerAccent} 55%, transparent)`
                      : '1px solid rgba(255,255,255,0.06)',
                  background: unlocked
                    ? `${rm.bannerAccent}20`
                    : isCurrent
                      ? `${rm.bannerAccent}10`
                      : 'rgba(255,255,255,0.02)',
                  transition: 'transform 0.14s ease, border-color 0.14s ease',
                }}
              >
                <img
                  src={rm.iconUrl}
                  alt={rm.name}
                  style={{
                    width: 28,
                    height: 28,
                    objectFit: 'contain',
                    opacity: unlocked ? 1 : pct > 0 ? 0.9 : 0.45,
                    filter: unlocked ? `drop-shadow(0 0 6px ${rm.bannerAccent}88)` : 'none',
                  }}
                />
                <span
                  style={{
                    fontSize: 9.5,
                    fontWeight: unlocked || isCurrent ? 800 : 600,
                    color: unlocked ? '#fff' : pct > 0 ? '#e2e8f0' : 'var(--kg-text-muted)',
                    maxWidth: '100%',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {rm.name.replace(/^Dofus\s+(du\s+|des\s+)?/i, '')}
                </span>
                <div style={{ width: '80%', height: 3, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                  <div style={{ width: `${pct}%`, height: '100%', background: rm.bannerAccent }} />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* FAVORITE ZAAPS 1-CLICK AUTO-TRAVEL STRIP + MONOCOMPTE TOOLS */}
      <div className="dodex-surface-quiet" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <span style={{ fontSize: 11.5, fontWeight: 800, color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <img src={DOFUS_UI_ICONS.zaapPortal} alt="" style={{ width: 15, height: 15, objectFit: 'contain' }} />
            Zaaps Favoris · Auto-Travel 1-Clic
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="dofus-btn"
              style={{ padding: '3.5px 9px', fontSize: 10.5 }}
              onClick={() => onNavigate('wanted')}
            >
              <img src={DOFUS_UI_ICONS.doplon} alt="" style={{ width: 13, height: 13, objectFit: 'contain' }} /> Avis & Brisage
            </button>
            <button
              type="button"
              className="dofus-btn"
              style={{ padding: '3.5px 9px', fontSize: 10.5 }}
              onClick={() => onNavigate('dreams')}
            >
              <img src={DOFUS_UI_ICONS.songesInfinis} alt="" style={{ width: 13, height: 13, objectFit: 'contain' }} /> Songes 200
            </button>
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <CoordChip x={5} y={-18} label="Astrub" onTravel={onTravel} />
          <CoordChip x={-32} y={-56} label="Bonta" onTravel={onTravel} />
          <CoordChip x={-26} y={35} label="Brâkmar" onTravel={onTravel} />
          <CoordChip x={-78} y={-41} label="Frigost" onTravel={onTravel} />
          <CoordChip x={20} y={-29} label="Pandala" onTravel={onTravel} />
          <CoordChip x={-46} y={18} label="Otomaï" onTravel={onTravel} />
          <CoordChip x={-83} y={-15} label="Crocuzko" onTravel={onTravel} />
        </div>
      </div>

      {/* DIMENSIONAL PORTALS TRACKER */}
      <PortalsWidget server={profile.server} onTravel={onTravel} onOpenExternal={onOpenExternal} />

      {/* DAILY QUESTS & ROUTINE PLANNER */}
      <DailiesTracker profileId={profile.id} onTravel={onTravel} />

      {/* QUICK FEATURED GUIDES STRIP */}
      <div className="dofus-panel" style={{ padding: 13 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 }}>
          <span className="font-dofus" style={{ fontSize: 13.5, color: 'var(--kg-accent)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Compass size={14} /> Guides Populaires & Progression 1 → 200
          </span>
          <button type="button" className="dofus-btn" style={{ padding: '4px 9px', fontSize: 11 }} onClick={() => onNavigate('dofus')}>
            Tout voir
          </button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
          {[PROGRESSION_GUIDES[0], DOFUS_ROADMAPS[0], PROGRESSION_GUIDES[1], PROGRESSION_GUIDES[2]].map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                onSelectRoadmap(g.id);
                onNavigate('dofus');
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 9,
                padding: '8px 10px',
                borderRadius: 8,
                background: 'rgba(0,0,0,0.32)',
                border: `1px solid ${g.bannerAccent}44`,
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <img src={g.iconUrl} alt={g.name} style={{ width: 30, height: 30, objectFit: 'contain' }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {g.name}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--kg-text-muted)' }}>Niv. {g.level} • {g.estimatedHours}</div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
