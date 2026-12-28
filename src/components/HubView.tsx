import {progress} from './progress';
import { DofusUnityCanvas, getOfficialUnityColors } from './DofusUnityCanvas';
import { getWearableUnitySkins } from './CosmeticShowroom';
import { SectionNav } from './EclipseNav';
import './HubView.css';
import { EnergyField } from './LivingFx';
import { CinematicBackdrop } from './CinematicMedia';
import { PortalFxCanvas } from './UiMicroFx';
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Calendar, Pin, Egg, ScrollText, Shield } from 'lucide-react';
import { CheckCircle2, Circle, Compass, Flame, PanelRight, Sparkles, Swords } from './DofusGlyphs';
import { ActiveGuideFocus, CharacterProfile, DofusRoadmap, DofusWindowInfo } from '../types/dofus';
import { getClassById } from '../data/classes';
import { DOFUS_ROADMAPS } from '../data/roadmaps';
import { PROGRESSION_GUIDES } from '../data/progressionGuides';
import { DUNGEON_BOSSES } from '../data/dungeons';
import { useStuffStats } from '../utils/useStuffStats';
import { META_STUFFS, requiredLevel } from '../data/metaStuffs';
import { DOFUS_UI_ICONS, getOfficialQuestCategoryIcon } from '../data/uiIcons';
import { fetchGanymedeGuide, GanymedeGuideDetail, ganymedeProgressKey, getGanymedeGuideProgress } from '../services/ganymede';
import { DailyAlmanax, fetchTodayAlmanax, fetchUpcomingAlmanax } from '../services/dofusdb';
import { CoordChip } from './CoordChip';
import { DailiesTracker } from './DailiesTracker';
import { addItemsToShoppingList } from '../services/shoppingList';

interface HubViewProps {
  lite: boolean;
  onStudio: () => void;
  profile: CharacterProfile;
  activeRoadmap: DofusRoadmap;
  guideFocus: ActiveGuideFocus;
  dofusWindows: DofusWindowInfo[];
  onNavigate: (tab: 'progress' | 'dofus' | 'beginner' | 'dungeons' | 'stuffs' | 'fm' | 'quests' | 'hunt' | 'ocre' | 'wanted' | 'ai' | 'profiles' | 'settings') => void;
  onSelectRoadmap: (id: string) => void;
  onResumeActiveGuide: () => void;
  onFollowInHud: (focus: ActiveGuideFocus) => void;
  onOpenLiveQuest: (questId: number) => void;
  onTravel: (x: number, y: number, label?: string) => void;
  onEnterHud: () => void;
}

export const HubView: React.FC<HubViewProps> = ({
  profile, lite, onStudio,
  activeRoadmap,
  guideFocus,
  dofusWindows,
  onNavigate,
  onSelectRoadmap,
  onResumeActiveGuide,
  onFollowInHud,
  onOpenLiveQuest,
  onTravel,
  onEnterHud,
}) => {
  const [routineTab, setRoutineTab] = useState<'almanax' | 'zaaps'>('almanax');
  const [angle, turn] = useState(1);
  const [portalBoosted, setPortalBoosted] = useState(false);
  const look = React.useMemo(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('dodex_player_look_'+profile.id) || 'null');
      return saved?.classId === profile.classId && saved.gender === profile.gender ? saved : null;
    } catch { return null; }
  }, [profile.id, profile.classId, profile.gender]);
  const cls = getClassById(profile.classId);
  const allActiveQuests = activeRoadmap.phases.flatMap((p) => p.quests);
  const doneActive = allActiveQuests.filter((q) => profile.completedQuestIds.includes(q.dofusdbId)).length;
  const pctActive = allActiveQuests.length ? Math.round((doneActive / allActiveQuests.length) * 100) : 0;
  const nextQuest =
    allActiveQuests.find((q) => !profile.completedQuestIds.includes(q.dofusdbId));
  const nextCoord = nextQuest?.steps[0]?.coords?.[0];

  const {owned:unlockedDofusCount,title:badgeTitle,rank}=progress(profile);

  const doneAchCount = DUNGEON_BOSSES.flatMap(b=>b.achievements).filter(a=>profile.completedAchievements?.includes(a.id)).length;
  const totalAchCount = DUNGEON_BOSSES.reduce((acc, b) => acc + b.achievements.length, 0);

  const eligible = META_STUFFS.filter(s => requiredLevel(s) <= profile.level);
  const preferred = eligible.filter(s => s.recommendedClassIds.includes(profile.classId));
  const recommendedStuff = (preferred.length ? preferred : eligible)
    .sort((a,b) => requiredLevel(b)-requiredLevel(a))[0] ??
    [...META_STUFFS].sort((a,b)=>requiredLevel(a)-requiredLevel(b))[0];

  const recommendedStats = useStuffStats([recommendedStuff]).stats?.get(recommendedStuff.id);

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

  const [ganyDetail, setGanyDetail] = useState<GanymedeGuideDetail | null>(null);
  const [ganyProgTick, setGanyProgTick] = useState(0);

  useEffect(() => {
    if (guideFocus.kind !== 'ganymede') {
      setGanyDetail(null);
      return;
    }
    let alive = true;
    fetchGanymedeGuide(guideFocus.guideId)
      .then((d) => { if (alive) setGanyDetail(d); })
      .catch(() => { if (alive) setGanyDetail(null); });
    const onProg = () => setGanyProgTick((n) => n + 1);
    const onStorage = (e: StorageEvent) => {
      if (e.key === ganymedeProgressKey(profile.id)) onProg();
    };
    window.addEventListener('dodex:gany-progress', onProg);
    window.addEventListener('storage', onStorage);
    return () => {
      alive = false;
      window.removeEventListener('dodex:gany-progress', onProg);
      window.removeEventListener('storage', onStorage);
    };
  }, [guideFocus.kind === 'ganymede' ? guideFocus.guideId : 0, profile.id]);

  const ganySummary = useMemo(() => {
    if (guideFocus.kind !== 'ganymede') return null;
    const prog = getGanymedeGuideProgress(profile.id, guideFocus.guideId);
    const total = ganyDetail?.steps.length || 0;
    const stepIdx = total > 0 ? Math.min(prog.currentStepIndex, total - 1) : prog.currentStepIndex;
    const step = ganyDetail?.steps[stepIdx];
    const done = prog.doneStepIds.length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    const coord = step && (step.pos_x !== 0 || step.pos_y !== 0)
      ? { x: step.pos_x, y: step.pos_y, label: step.map || `Étape ${stepIdx + 1}` }
      : undefined;
    return {
      name: ganyDetail?.name || guideFocus.guideName || `Guide #${guideFocus.guideId}`,
      iconUrl: ganyDetail?.node_image || DOFUS_UI_ICONS.guidesDofus,
      stepNumber: stepIdx + 1,
      total,
      done,
      pct,
      coord,
    };
  }, [guideFocus, profile.id, ganyDetail, ganyProgTick]);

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
    <div className="anim-fade-up hub" style={{ display: 'flex', flexDirection: 'column', gap: 18, paddingBottom: 26 }}>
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
        <section className="ec-hero">
          <CinematicBackdrop scene="hero-eclipse" fallbackImage="hero-eclipse" className="scene-hero" />
          <EnergyField variant="hero"/>
          <div className="ec-orbit">
            <div className={`ec-disc ${portalBoosted ? 'is-boosted' : ''}`} aria-hidden="true">
              <PortalFxCanvas boosted={portalBoosted} />
            </div>
            <DofusUnityCanvas classId={profile.classId} gender={profile.gender} faceIndex={look?.faceIndex ?? 0}
              colors={look?.colors ?? getOfficialUnityColors(profile.classId,profile.gender)}
              extraSkins={getWearableUnitySkins(look?.cosmetics ?? {})} direction={angle}
              paused={lite || matchMedia('(prefers-reduced-motion: reduce)').matches}/>
            {[-1,1].map(d=><button key={d} aria-label={d<0?'Rotation gauche':'Rotation droite'} onClick={()=>turn(a=>(a+d+8)%8)}>{d<0?'‹':'›'}</button>)}
          </div>
          <div className="ec-intro">
            <small>{cls.name} · Niv. {profile.level} · {profile.server} · Rang {rank}{badgeTitle?' · '+badgeTitle:''}</small>
            <h1 className="font-dofus">Bienvenue, {profile.name}</h1>
            <p>{dofusWindows.length ? 'Dofus ouvert' : 'Dofus hors ligne'} · {profile.pinnedQuestIds.length === 0 ? 'Aucune quête épinglée' : profile.pinnedQuestIds.length === 1 ? '1 quête épinglée' : profile.pinnedQuestIds.length + ' quêtes épinglées'}</p>
            <button
              type="button"
              className="ec-resume"
              onClick={onResumeActiveGuide}
              onMouseEnter={() => setPortalBoosted(true)}
              onMouseLeave={() => setPortalBoosted(false)}
            >
              <span className="ec-resume-kicker">
                {ganySummary
                  ? 'Guide Ganymède · Principal'
                  : guideFocus.kind === 'tougli'
                    ? 'Guide Tougli · Barbofus'
                    : `Reprendre ma quête · ${activeRoadmap.name}`}
              </span>
              <strong>
                {ganySummary
                  ? ganySummary.name
                  : guideFocus.kind === 'tougli'
                    ? guideFocus.title || guideFocus.slug
                    : guideFocus.kind === 'category'
                      ? guideFocus.categoryName
                      : nextQuest?.name ?? 'Parcours terminé'}
              </strong>
              <span className="dofus-progress-track">
                <span className="dofus-progress-fill" style={{ width: Math.max(4, ganySummary ? ganySummary.pct : pctActive) + '%' }}/>
              </span>
              <small>
                {ganySummary
                  ? `Étape ${ganySummary.stepNumber}${ganySummary.total ? `/${ganySummary.total}` : ''} · ${ganySummary.done} validées (${ganySummary.pct}%)`
                  : `${doneActive}/${allActiveQuests.length} quêtes · ${pctActive}%`}
              </small>
            </button>
            <div>
              <button
                className="dofus-btn dofus-btn-primary"
                onClick={onStudio}
                onMouseEnter={() => setPortalBoosted(true)}
                onMouseLeave={() => setPortalBoosted(false)}
              >
                <Shield size={14}/> Atelier 3D
              </button>
              <button className="dofus-btn" onClick={onEnterHud}><PanelRight size={14}/> Mode HUD</button>
            </div>
          </div>
          <div className="ec-agenda">
            <small>Journal du jour</small>
            <button onClick={onResumeActiveGuide}><Compass size={17}/><span>Reprendre le guide<b>{guideFocus.kind === 'ganymede' ? (guideFocus.guideName || `Guide #${guideFocus.guideId}`) : guideFocus.kind === 'tougli' ? (guideFocus.title || guideFocus.slug) : guideFocus.kind === 'category' ? guideFocus.categoryName : nextQuest?.name ?? 'Parcours terminé'}</b></span><ArrowRight size={15}/></button>
            <button aria-pressed={almanaxDone} onClick={toggleAlmanaxDone}>{almanaxDone?<CheckCircle2 size={17}/>:<Circle size={17}/>}<span>Offrande de l’Almanax<b>{almanaxDone?'Validée aujourd’hui':'Marquer comme faite'}</b></span></button>
          </div>
        </section>

        {/* QUIET BORDERLESS TONAL KPI STRIP WITH OFFICIAL DOFUS ICONS */}
        <div className="stagger-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 10, position: 'relative', zIndex: 2 }}>
          {[
            { iconUrl: DOFUS_UI_ICONS.questsScroll, label: 'Quêtes validées', value: `${profile.completedQuestIds.length}`, sub: 'Sur 1 998 quêtes Dofus', color: 'var(--kg-highlight)', onClick: () => onNavigate('quests') },
            { iconUrl: DOFUS_UI_ICONS.dofusOcre, label: 'Dofus obtenus', value: `${unlockedDofusCount} / ${DOFUS_ROADMAPS.length}`, sub: 'Collection du perso', color: 'var(--kg-ambient-1)', onClick: () => onNavigate('progress') },
            { iconUrl: DOFUS_UI_ICONS.dungeonKey, label: 'Succès Boss', value: `${doneAchCount} / ${totalAchCount}`, sub: 'Donjons & Délocks', color: 'var(--kg-secondary)', onClick: () => onNavigate('dungeons') },
            { iconUrl: ganySummary ? ganySummary.iconUrl : activeRoadmap.iconUrl, label: ganySummary ? 'Guide Ganymède' : 'Série en cours', value: `${ganySummary ? ganySummary.pct : pctActive}%`, sub: ganySummary ? `Ét. ${ganySummary.stepNumber}${ganySummary.total ? `/${ganySummary.total}` : ''} · ${ganySummary.name}` : `${doneActive}/${allActiveQuests.length} · ${activeRoadmap.name}`, color: 'var(--kg-accent)', onClick: onResumeActiveGuide },
          ].map((kpi) => (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              className="dodex-surface-quiet hub-stat"
              style={{
                padding: '12px 14px',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, fontWeight: 600, color: 'var(--kg-text-muted)' }}>
                <span>{kpi.label}</span>
                <span className="hub-emblem" style={{ color: kpi.color }} aria-hidden="true">
                  <img src={kpi.iconUrl} alt="" />
                </span>
              </div>
              <div className="font-dofus tabular-nums" style={{ fontSize: 22, fontWeight: 800, color: kpi.color, marginTop: 4, letterSpacing: '-0.02em' }}>
                {kpi.value}
              </div>
              <div style={{ fontSize: 11, color: 'var(--kg-text-dim)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{kpi.sub}</div>
            </button>
          ))}
        </div>
      </div>

      {/* RESUME ACTIVE GUIDE + RECOMMENDED META STUFF */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: 12 }}>
        {/* Resume Card — Harmonized Obsidian Surface (Zero Clashing Outer Frame!) */}
        <div
          className="dofus-panel card-lift hub-feature"
          style={{
            padding: 15,
            background: `radial-gradient(ellipse 60% 70% at 10% 35%, color-mix(in srgb, var(--kg-accent) 12%, transparent) 0%, transparent 72%), linear-gradient(180deg, color-mix(in srgb, var(--kg-bg-elevated) 62%, var(--kg-bg-panel)) 0%, var(--kg-bg-panel) 100%)`,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 11,
          }}
        >
          <span className="hub-glint" aria-hidden="true" />
          <Compass className="hub-compass" size={112} strokeWidth={0.65} aria-hidden="true" />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span className="dofus-badge dofus-badge-gold">
                <Flame size={10} /> Reprendre ta progression
              </span>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--kg-accent)' }}>{ganySummary ? ganySummary.pct : pctActive}%</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 11, marginTop: 10 }}>
              <img
                src={
                  ganySummary
                    ? ganySummary.iconUrl
                    : guideFocus.kind === 'category'
                      ? getOfficialQuestCategoryIcon(guideFocus.categoryName)
                      : activeRoadmap.iconUrl
                }
                alt={ganySummary ? ganySummary.name : activeRoadmap.name}
                className="fx-egg-levitate"
                style={{ width: 46, height: 46, objectFit: 'contain' }}
              />
              <div>
                <h3 className="font-dofus" style={{ fontSize: 16, color: 'var(--kg-accent)' }}>
                  {ganySummary
                    ? ganySummary.name
                    : guideFocus.kind === 'tougli'
                      ? guideFocus.title || guideFocus.slug
                      : guideFocus.kind === 'category'
                        ? guideFocus.categoryName
                        : activeRoadmap.name}
                </h3>
                <div style={{ fontSize: 11.5, color: 'var(--kg-text-muted)' }}>
                  {ganySummary
                    ? (
                      <>
                        Étape active : <strong style={{ color: 'var(--kg-accent)' }}>{ganySummary.stepNumber}{ganySummary.total ? ` / ${ganySummary.total}` : ''}</strong> · Synchronisé avec le HUD
                      </>
                    )
                    : guideFocus.kind === 'tougli'
                      ? 'Guide Tougli (Barbofus) Dofus 3.8 · Synchronisé avec le HUD'
                      : guideFocus.kind === 'category'
                        ? 'Série officielle DofusDB · Synchronisée avec le HUD'
                        : (
                          <>
                            Prochaine étape : <strong style={{ color: 'var(--kg-accent)' }}>{nextQuest?.name || 'Terminé !'}</strong>
                          </>
                        )}
                </div>
              </div>
            </div>

            <div className="dofus-progress-track" style={{ marginTop: 10 }}>
              <div className="dofus-progress-fill shimmer-bar" style={{ width: `${ganySummary ? ganySummary.pct : pctActive}%` }} />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            {ganySummary?.coord ? (
              <CoordChip x={ganySummary.coord.x} y={ganySummary.coord.y} label={ganySummary.coord.label} onTravel={onTravel} />
            ) : nextCoord && guideFocus.kind === 'roadmap' ? (
              <CoordChip x={nextCoord.x} y={nextCoord.y} label={nextCoord.label || 'Prochaine map'} onTravel={onTravel} />
            ) : null}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
              <button
                type="button"
                className="dofus-btn dofus-btn-primary"
                onClick={() => onFollowInHud(guideFocus)}
              >
                <PanelRight size={13} /> HUD Compact
              </button>
              <button
                type="button"
                className="dofus-btn"
                onClick={onResumeActiveGuide}
              >
                Suivi Actif <ArrowRight size={13} />
              </button>
            </div>
          </div>
        </div>

        {/* Meta Stuff Quick Peek */}
        <div
          className="dofus-panel card-lift hub-feature"
          style={{
            padding: 15,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 11,
          }}
        >
          <span className="hub-glint" aria-hidden="true" />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span className="dofus-badge dofus-badge-green">
                <Shield size={10} /> {recommendedStuff.levelBracket > profile.level ? 'Prochain palier' : 'Équipement conseillé'}
              </span>
              <span className="dofus-badge">
                {recommendedStats ? `${recommendedStats.pa}/${recommendedStats.pm} • ` : ''}Niv. {requiredLevel(recommendedStuff)}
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
                  className="hub-gear"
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
            Ouvrir le Catalogue Stuffs (30 → 200) <ArrowRight size={13} />
          </button>
        </div>
      </div>

      {/* LES OUTILS DOFUS — 5×2 HAIRLINE BENTO WITH BIG OFFICIAL GAME SPRITES (ADAPTS TO ACTIVE DODEX THEME) */}
      <section className="hub-tools-wrap" aria-label="Les outils DODEX">
        <div className="hub-tools-head">
          <span className="hub-tools-eyebrow">
            LES <strong>OUTILS</strong>
          </span>
          <span style={{ fontSize: 11, color: 'var(--kg-text-dim)' }}>
            Accès direct aux modules Dofus 3.8
          </span>
        </div>

        <div className="hub-tools-bento">
          <button type="button" className="hub-tool-tile" onClick={onResumeActiveGuide}>
            <div className="hub-tool-stage">
              <div className="egg-trio">
                <img src={DOFUS_UI_ICONS.dofusPourpre} alt="" />
                <img src={DOFUS_UI_ICONS.dofusOcre} alt="" />
                <img src={DOFUS_UI_ICONS.dofusEmeraude} alt="" />
              </div>
            </div>
            <div>
              <div className="hub-tool-title">
                Guides GP &amp; Tougli <span className="hub-tool-badge">187</span>
              </div>
              <div className="hub-tool-desc">Ganymède GP0→GP89 &amp; Tougli 3.8 avec suivi Focus.</div>
            </div>
          </button>

          <button type="button" className="hub-tool-tile" onClick={() => onNavigate('dungeons')}>
            <div className="hub-tool-stage">
              <img src={DOFUS_UI_ICONS.bossCrown} alt="" />
            </div>
            <div>
              <div className="hub-tool-title">
                Donjons &amp; Boss <span className="hub-tool-badge">142</span>
              </div>
              <div className="hub-tool-desc">Mécaniques de délock, sorts et 790 succès à cocher.</div>
            </div>
          </button>

          <button type="button" className="hub-tool-tile" onClick={onStudio}>
            <div className="hub-tool-stage">
              <img className="pair" src={DOFUS_UI_ICONS.equipmentHat} alt="" />
              <img className="pair" src={DOFUS_UI_ICONS.equipmentShield} alt="" />
            </div>
            <div>
              <div className="hub-tool-title">Atelier Stuffs 3D</div>
              <div className="hub-tool-desc">Builds 30→200, Showroom Unity &amp; Garde-robe.</div>
            </div>
          </button>

          <button type="button" className="hub-tool-tile" onClick={() => onNavigate('ocre')}>
            <div className="hub-tool-stage">
              <img src={DOFUS_UI_ICONS.dofusOcre} alt="" />
            </div>
            <div>
              <div className="hub-tool-title">
                Archimonstres <span className="hub-tool-badge">286</span>
              </div>
              <div className="hub-tool-desc">Suivi de l’Éternelle Moisson, doublons et spawns.</div>
            </div>
          </button>

          <button type="button" className="hub-tool-tile" onClick={() => onNavigate('hunt')}>
            <div className="hub-tool-stage">
              <img src={DOFUS_UI_ICONS.treasureChest} alt="" />
            </div>
            <div>
              <div className="hub-tool-title">Chasse au Trésor</div>
              <div className="hub-tool-desc">Indices DofusDB live, radar 10 maps &amp; Phorreurs.</div>
            </div>
          </button>

          <button type="button" className="hub-tool-tile" onClick={() => onNavigate('wanted')}>
            <div className="hub-tool-stage">
              <img src={DOFUS_UI_ICONS.doplon} alt="" />
            </div>
            <div>
              <div className="hub-tool-title">
                Avis de recherche <span className="hub-tool-badge">82</span>
              </div>
              <div className="hub-tool-desc">Positions, Avitons et trajets /travel en 1 clic.</div>
            </div>
          </button>

          <button type="button" className="hub-tool-tile" onClick={() => onNavigate('fm')}>
            <div className="hub-tool-stage">
              <img src={DOFUS_UI_ICONS.runeGaPa} alt="" />
            </div>
            <div>
              <div className="hub-tool-title">Forgemagie</div>
              <div className="hub-tool-desc">Calculateur de puits, poids des runes &amp; exos.</div>
            </div>
          </button>

          <button type="button" className="hub-tool-tile" onClick={() => onNavigate('stuffs')}>
            <div className="hub-tool-stage">
              <img src={DOFUS_UI_ICONS.poutchIngball} alt="" />
            </div>
            <div>
              <div className="hub-tool-title">Poutch DPS</div>
              <div className="hub-tool-desc">Simule les dégâts réels de tes sorts Dofus 3.</div>
            </div>
          </button>

          <button type="button" className="hub-tool-tile" onClick={() => onNavigate('progress')}>
            <div className="hub-tool-stage">
              <img src={DOFUS_UI_ICONS.trophyGold} alt="" />
            </div>
            <div>
              <div className="hub-tool-title">Progression</div>
              <div className="hub-tool-desc">Collection Dofus, rang d’aventurier &amp; jalons.</div>
            </div>
          </button>

          <button type="button" className="hub-tool-tile" onClick={() => onNavigate('ai')}>
            <div className="hub-tool-stage">
              <img src={DOFUS_UI_ICONS.oracleMagic} alt="" />
            </div>
            <div>
              <div className="hub-tool-title">Oracle IA</div>
              <div className="hub-tool-desc">Assistant tactique Dofus 3.8 (local ou cloud).</div>
            </div>
          </button>
        </div>
      </section>

      {/* UNIFIED DAILY ROUTINE & WORLD TOOLS PANEL (Replaces 4 stacked vertical walls!) */}
      <div className="dofus-panel" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Compass size={14} style={{ color: 'var(--kg-accent)' }} />
            <span className="font-dofus" style={{ fontSize: 13.5, fontWeight: 800, color: '#fff' }}>
              Aujourd’hui
            </span>
          </div>
          <SectionNav label="Routine">
            {(
              [
                { id: 'almanax' as const, label: 'Almanax & quêtes', icon: DOFUS_UI_ICONS.roseDesSables },
                { id: 'zaaps' as const, label: 'Zaaps Favoris', icon: DOFUS_UI_ICONS.zaapPortal },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                className={`studio-seg-tab ${routineTab === t.id ? 'active' : ''}`}
                style={{ padding: '4.5px 9px', fontSize: 10.5 }}
                onClick={() => setRoutineTab(t.id)}
              >
                <img src={t.icon} alt="" style={{ width: 13, height: 13, objectFit: 'contain' }} />
                {t.label}
              </button>
            ))}
          </SectionNav>
        </div>

        {/* SUBTAB 1: ALMANAX 7J */}
        {routineTab === 'almanax' && (almanax || upcomingAlmanax.length > 0) && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
            {almanax && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 11, flex: 1, minWidth: 240 }}>
                  <div className="paperdoll-icon-box" style={{ width: 44, height: 44 }}>
                    {almanax.itemIconUrl && (
                      <img
                        src={almanax.itemIconUrl}
                        alt={almanax.itemName}
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                        style={{ width: 34, height: 34, objectFit: 'contain' }}
                      />
                    )}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                      <span className="dofus-badge dofus-badge-gold">
                        <Calendar size={10} /> Aujourd'hui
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

            {showWeekAlmanax && upcomingAlmanax.length > 1 && (
              <div style={{ paddingTop: 9, borderTop: '1px solid rgba(255,255,255,0.055)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7, gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--kg-text-dim)' }}>
                    Anticipation HDV 7 jours (clique pour cocher acheté)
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

        {/* SUBTAB 2: QUOTIDIENNES */}
        {routineTab === 'almanax' && <DailiesTracker profileId={profile.id} onTravel={onTravel} />}

        {/* SUBTAB 4: ZAAPS FAVORIS */}
        {routineTab === 'zaaps' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <CoordChip x={5} y={-18} label="Astrub" onTravel={onTravel} />
              <CoordChip x={-32} y={-56} label="Bonta" onTravel={onTravel} />
              <CoordChip x={-26} y={35} label="Brâkmar" onTravel={onTravel} />
              <CoordChip x={-78} y={-41} label="Frigost" onTravel={onTravel} />
              <CoordChip x={20} y={-29} label="Pandala" onTravel={onTravel} />
              <CoordChip x={-46} y={18} label="Otomaï" onTravel={onTravel} />
              <CoordChip x={-83} y={-15} label="Crocuzko" onTravel={onTravel} />
              <CoordChip x={25} y={-4} label="Wabbits" onTravel={onTravel} />
              <CoordChip x={35} y={12} label="Moon" onTravel={onTravel} />
              <CoordChip x={13} y={26} label="Sufokia" onTravel={onTravel} />
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="dofus-btn" style={{ padding: '4px 9px', fontSize: 10.5 }} onClick={() => onNavigate('wanted')}>
                <img src={DOFUS_UI_ICONS.doplon} alt="" style={{ width: 13, height: 13, objectFit: 'contain' }} /> Avis de recherche
              </button>
              <button type="button" className="dofus-btn" style={{ padding: '4px 9px', fontSize: 10.5 }} onClick={() => onNavigate('hunt')}>
                <img src={DOFUS_UI_ICONS.treasureChest} alt="" style={{ width: 13, height: 13, objectFit: 'contain' }} /> Chasse au Trésor
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4-PILLAR QUICK ACCESS DIRECTORY (Responsive & Mirrors Sidebar Rubriques!) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
        {[
          {
            title: 'Guides & Quêtes',
            desc: 'Suivi actif, 14 Dofus, séries par zone, 1 998 quêtes & débutant',
            img: DOFUS_UI_ICONS.guidesDofus,
            accent: 'var(--kg-accent)',
            tab: 'dofus' as const,
          },
          {
            title: 'Donjons & Boss',
            desc: `${DUNGEON_BOSSES.length} donjons : mécanique, stratégie, butin & succès`,
            img: DOFUS_UI_ICONS.dungeonKey,
            accent: '#EF4444',
            tab: 'dungeons' as const,
          },
          {
            title: 'Équipements',
            desc: `Studio Unity 3D, ${META_STUFFS.length} builds et apparences`,
            img: DOFUS_UI_ICONS.equipmentShield,
            accent: '#A855F7',
            tab: 'stuffs' as const,
          },
          {
            title: 'Dofus Ocre',
            desc: 'Suivre les captures de l’Éternelle Moisson',
            img: DOFUS_UI_ICONS.dofusOcre,
            accent: 'var(--kg-secondary)',
            tab: 'ocre' as const,
          },
        ].map((card) => (
          <button
            key={card.title}
            type="button"
            className="dofus-panel card-lift module-card"
            onClick={() => onNavigate(card.tab)}
            style={{
              padding: 14,
              textAlign: 'left',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              ['--mod-glow' as string]: `color-mix(in srgb, ${card.accent} 27%, transparent)`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div
                className="module-icon-well"
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  background: `linear-gradient(180deg, color-mix(in srgb, ${card.accent} 14%, transparent) 0%, color-mix(in srgb, ${card.accent} 5%, transparent) 100%)`,
                  border: `1px solid color-mix(in srgb, ${card.accent} 32%, transparent)`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: `inset 0 1px 0 rgba(255,255,255,0.16)`,
                }}
              >
                <img src={card.img} alt="" style={{ width: 26, height: 26, objectFit: 'contain' }} />
              </div>
              <ArrowRight size={14} className="module-arrow" style={{ color: 'var(--kg-text-dim)' }} />
            </div>
            <div className="font-dofus" style={{ fontSize: 13.2, fontWeight: 800, color: '#fff' }}>
              {card.title}
            </div>
            <div style={{ fontSize: 10.8, color: 'var(--kg-text-muted)', lineHeight: 1.42 }}>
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
            onClick={() => onNavigate('progress')}
          >
            Ma collection
          </button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6 }}>
          {DOFUS_ROADMAPS.map((rm) => {
            const qs = rm.phases.flatMap((ph) => ph.quests);
            const done = qs.filter((q) => profile.completedQuestIds.includes(q.dofusdbId)).length;
            const pct = qs.length > 0 ? Math.round((done / qs.length) * 100) : 0;
            const unlocked = pct === 100 || profile.ownedEggs?.includes(rm.id);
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
                    ? `1px solid var(--kg-accent)`
                    : isCurrent
                      ? `1px solid color-mix(in srgb, var(--kg-accent) 55%, transparent)`
                      : '1px solid rgba(255,255,255,0.06)',
                  background: unlocked
                    ? `color-mix(in srgb,var(--kg-accent) 13%,transparent)`
                    : isCurrent
                      ? `color-mix(in srgb,var(--kg-accent) 6%,transparent)`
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
                    filter: unlocked ? `drop-shadow(0 0 6px color-mix(in srgb,var(--kg-accent) 53%,transparent))` : 'none',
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
                  <div style={{ width: `${pct}%`, height: '100%', background: 'var(--kg-bright)' }} />
                </div>
              </button>
            );
          })}
        </div>
      </div>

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
                border: `1px solid color-mix(in srgb,var(--kg-accent) 27%,transparent)`,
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
