import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronUp, ExternalLink, Eye, Image as ImageIcon, Layers, Lightbulb, List, Maximize2, MessageSquare, X } from 'lucide-react';
import { AlertTriangle, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Circle, Compass, Navigation, ShoppingBag, Sparkles, Swords } from './DofusGlyphs';
import { CharacterProfile, DplnHintImage, DplnQuestGuide, LiveQuestDetail, RoadmapQuest } from '../types/dofus';
import { buildVerifiedGuideLinks, fetchQuestById } from '../services/dofusdb';
import { fetchDplnGuide } from '../services/dplnGuide';
import { addItemsToShoppingList } from '../services/shoppingList';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import {
  ACTION_META,
  buildUnifiedWalkthrough,
  getQuestStepCompletionStats,
  isObjectiveDone,
  WalkthroughObjectiveNode,
} from '../services/questGuideEngine';
import { unmetCriteria } from '../utils/questCriterion';
import { CoordChip } from './CoordChip';
import { HintBubbleOverlay } from './HintBubbleOverlay';
import { FireFx } from './FireFx';
import { EnergyField } from './LivingFx';

interface QuestStepGuidePanelProps {
  questId: number;
  profile: CharacterProfile;
  curatedQuest?: RoadmapQuest | null;
  mode: 'hud' | 'micro' | 'full';
  autoChainTravel?: boolean;
  onToggleStep: (stepId: string) => void;
  onSetStepsCompleted?: (stepIds: string[], completed: boolean) => void;
  onToggleQuest: (questId: number) => void;
  onTravel: (x: number, y: number, label?: string) => void;
  onSelectPrerequisiteQuest?: (questId: number) => void;
  onNextQuestInSeries?: () => void;
  hasNextQuestInSeries?: boolean;
  onOpenExternal?: (url: string) => void;
  onAskAi?: (prompt: string) => void;
}

import { RichInlineText, StepTitle, TipText } from './StepText';
import { splitStep } from '../utils/splitStep';
import { GanymedeStepCard } from './GanymedeStepCard';

export const QuestStepGuidePanel: React.FC<QuestStepGuidePanelProps> = ({
  questId,
  profile,
  curatedQuest,
  mode,
  autoChainTravel = false,
  onToggleStep,
  onSetStepsCompleted,
  onToggleQuest,
  onTravel,
  onSelectPrerequisiteQuest,
  onNextQuestInSeries,
  hasNextQuestInSeries = false,
  onOpenExternal,
  onAskAi,
}) => {
  const [liveDetail, setLiveDetail] = useState<LiveQuestDetail | null>(null);
  const [dplnGuide, setDplnGuide] = useState<DplnQuestGuide | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingDpln, setLoadingDpln] = useState(false);
  const [preferRawDofusDb, setPreferRawDofusDb] = useState(false);
  const [focusedObjIdx, setFocusedObjIdx] = useState(0);
  const [viewMode, setViewMode] = useState<'focus' | 'list'>(() =>
    localStorage.getItem('dodex_guide_view_mode') === 'list' ? 'list' : 'focus'
  );
  const [fullAutoChain, setFullAutoChain] = useState<boolean>(
    () => localStorage.getItem('dodex_hud_autochain') === '1'
  );
  const [showAllSteps, setShowAllSteps] = useState(mode !== 'micro');
  const [showPrepDrawer, setShowPrepDrawer] = useState(false);

  const effectiveAutoChain = mode === 'full' ? fullAutoChain : autoChainTravel;
  const switchViewMode = (next: 'focus' | 'list') => {
    setViewMode(next);
    try {
      localStorage.setItem('dodex_guide_view_mode', next);
    } catch {}
  };
  const toggleFullAutoChain = () => {
    setFullAutoChain((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('dodex_hud_autochain', next ? '1' : '0');
      } catch {}
      return next;
    });
  };
  // Floating Immersive Hint Bubble state (used in browser; in Electron opens a native floating bubble window!)
  const [microDetail,setMicroDetail]=useState<string>();
  // S et M : carte simple comme en XS ; la feuille de route détaillée s'ouvre à la demande.
  const [showRoute, setShowRoute] = useState(false);
  // Carte « Quête terminée » : se ferme toute seule, un clic la ferme aussi.
  const [doneCard, setDoneCard] = useState<{ id: number; name: string; kamas?: number; items: string[]; next: boolean } | null>(null);
  useEffect(() => {
    if (!doneCard) return undefined;
    const timer = window.setTimeout(() => setDoneCard(null), 3600);
    return () => window.clearTimeout(timer);
  }, [doneCard]);
  const [bubbleState, setBubbleState] = useState<{
    stepKey: string;
    images: DplnHintImage[];
    index: number;
    title: string;
    coords: WalkthroughObjectiveNode['coords'];
  } | null>(null);
  const [sentCart, setSentCart] = useState(false);
  const [stepCartKey, setStepCartKey] = useState<string | null>(null);
  const [shortcutNote, setShortcutNote] = useState('');
  // Compte les validations : chaque nouvelle valeur rejoue la gerbe de cristaux.
  const [burst, setBurst] = useState(0);
  const shortcutRef = useRef<(action: 'prev' | 'next' | 'validate' | 'copy' | 'hint') => void>();

  useEffect(() => {
    if (mode === 'full') return;
    return window.krosmoAPI?.onHudShortcut?.((action) => shortcutRef.current?.(action));
  }, [mode]);

  useEffect(() => {
    if (!shortcutNote) return;
    const timer = setTimeout(() => setShortcutNote(''), 2200);
    return () => clearTimeout(timer);
  }, [shortcutNote]);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setDplnGuide(null);
    setBubbleState(null);
    setPreferRawDofusDb(false);
    // Identifiant négatif : chapitre d'un guide, rien à demander à DofusDB.
    if (questId < 0) {
      setLiveDetail(null);
      setLoading(false);
      return;
    }
    fetchQuestById(questId)
      .then((res) => {
        if (mounted) setLiveDetail(res);
      })
      .catch(() => {
        if (mounted) setLiveDetail(null);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [questId]);

  // Automatically fetch full DofusPourLesNoobs walkthrough + screenshots for EVERY quest
  const resolvedQuestName = liveDetail?.name || curatedQuest?.name || '';
  const resolvedDplnSlug = curatedQuest?.dplnSlug;
  useEffect(() => {
    if (questId < 0 || (!resolvedQuestName && !resolvedDplnSlug)) return;
    let mounted = true;
    setLoadingDpln(true);
    fetchDplnGuide(resolvedQuestName, resolvedDplnSlug)
      .then((guide) => {
        if (mounted) setDplnGuide(guide);
      })
      .catch(() => {
        if (mounted) setDplnGuide(null);
      })
      .finally(() => {
        if (mounted) setLoadingDpln(false);
      });
    return () => {
      mounted = false;
    };
  }, [questId, resolvedQuestName, resolvedDplnSlug]);

  const walkthrough = useMemo(
    () => buildUnifiedWalkthrough(liveDetail, curatedQuest, undefined, dplnGuide, preferRawDofusDb),
    [liveDetail, curatedQuest, dplnGuide, preferRawDofusDb]
  );

  const getObjImages = (obj: WalkthroughObjectiveNode): DplnHintImage[] => {
    if (obj.hintImages && obj.hintImages.length > 0) return obj.hintImages;
    if (obj.mapImgUrl) return [{ url: obj.mapImgUrl, alt: obj.title }];
    return [];
  };

  const openHintBubbleForObj = (obj: WalkthroughObjectiveNode, startIdx = 0) => {
    const imgs = getObjImages(obj);
    if (imgs.length === 0) return;

    // In Electron Desktop: launch a dedicated floating always-on-top glass Bubble Window beside DODEX!
    if (window.krosmoAPI?.openHintBubble) {
      const rootStyle = getComputedStyle(document.documentElement);
      const accent = rootStyle.getPropertyValue('--kg-accent').trim() || '#ecc46a';
      const secondary = rootStyle.getPropertyValue('--kg-secondary').trim() || '#d48244';
      window.krosmoAPI.openHintBubble({
        images: imgs,
        index: startIdx,
        title: obj.title,
        coords: obj.coords,
        accent,
        secondary,
      });
      return;
    }

    // In Browser preview: open the matching draggable floating glass Bubble Overlay!
    setBubbleState((prev) =>
      prev?.stepKey === obj.stepKey
        ? null
        : {
            stepKey: obj.stepKey,
            images: imgs,
            index: startIdx,
            title: obj.title,
            coords: obj.coords,
          }
    );
  };

  const renderFloatingBubble = () => {
    if (!bubbleState) return null;
    return (
      <HintBubbleOverlay
        images={bubbleState.images}
        initialIndex={bubbleState.index}
        title={bubbleState.title}
        coords={bubbleState.coords}
        onTravel={onTravel}
        onClose={() => setBubbleState(null)}
      />
    );
  };

  const stats = useMemo(
    () =>
      walkthrough
        ? getQuestStepCompletionStats(walkthrough.objectives, profile.completedStepIds)
        : { done: 0, total: 0, pct: 0, firstPendingIndex: 0 },
    [walkthrough, profile.completedStepIds]
  );

  // Snap focused step to the first pending objective whenever questId or loaded guide source changes
  useEffect(() => {
    setMicroDetail(undefined);
    setFocusedObjIdx(stats.firstPendingIndex);
  }, [questId, liveDetail?.id, dplnGuide?.slug, preferRawDofusDb]);

  const isQuestDone = profile.completedQuestIds.includes(questId);

  const toggleObjective = (obj: WalkthroughObjectiveNode, objIdx: number, advance = false) => {
    const currentlyDone = isObjectiveDone(obj, profile.completedStepIds);
    if (currentlyDone) {
      // Uncheck both objective key and parent step key if parent was checked
      const keysToUncheck = [obj.stepKey];
      if (obj.parentStepKey && profile.completedStepIds.includes(obj.parentStepKey)) {
        keysToUncheck.push(obj.parentStepKey);
      }
      if (onSetStepsCompleted) {
        onSetStepsCompleted(keysToUncheck, false);
      } else {
        onToggleStep(obj.stepKey);
      }
      return;
    }

    // Check this objective
    setBurst((n) => n + 1);
    if (onSetStepsCompleted) {
      onSetStepsCompleted([obj.stepKey], true);
    } else {
      onToggleStep(obj.stepKey);
    }

    if (walkthrough) {
      const nextIdx = walkthrough.objectives.findIndex(
        (cand, idx) => idx > objIdx && !isObjectiveDone(cand, profile.completedStepIds)
      );
      if (nextIdx >= 0) {
        if (advance || mode !== 'full') {
          setFocusedObjIdx(nextIdx);
        }
        if (effectiveAutoChain) {
          const nextCoord = walkthrough.objectives[nextIdx]?.coords[0];
          if (nextCoord) {
            onTravel(nextCoord.x, nextCoord.y, nextCoord.label || walkthrough.objectives[nextIdx].title);
          }
        }
      }
    }
  };

  const handleValidateWholeQuest = () => {
    if (walkthrough && onSetStepsCompleted && !isQuestDone) {
      const allKeys = walkthrough.objectives.map((o) => o.stepKey);
      if (allKeys.length > 0) onSetStepsCompleted(allKeys, true);
    }
    onToggleQuest(questId);
    if (!isQuestDone && walkthrough) {
      setDoneCard({
        id: Date.now(),
        name: walkthrough.name,
        kamas: walkthrough.rewards.kamas,
        items: walkthrough.rewards.items.slice(0, 3).map((it) => (it.qty > 1 ? it.qty + '× ' : '') + it.name),
        next: Boolean(hasNextQuestInSeries && onNextQuestInSeries),
      });
    }
    if (!isQuestDone && hasNextQuestInSeries && onNextQuestInSeries) {
      onNextQuestInSeries();
    }
  };

  const handleAddPrepToCart = () => {
    if (!walkthrough || walkthrough.prepItems.length === 0) return;
    addItemsToShoppingList(
      profile.id,
      walkthrough.prepItems.map((it) => ({
        itemId: it.id,
        name: it.name,
        qty: it.qty,
        iconUrl: it.iconUrl,
      })),
      `Quête : ${walkthrough.name}`
    );
    setSentCart(true);
    setTimeout(() => setSentCart(false), 2000);
  };

  // Rattachée à la page : les conteneurs animés du HUD décaleraient un élément en position fixe.
  const burstFx = burst > 0 && createPortal(
    <span key={burst} className="step-burst" aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--a': `${i * 36}deg` } as React.CSSProperties} />)}
    </span>,
    document.body,
  );

  const doneCardFx = doneCard && createPortal(
    <div key={doneCard.id} className="quest-done-card" role="status" onClick={() => setDoneCard(null)}>
      <span className="qd-kicker">Quête terminée</span>
      <strong>{doneCard.name}</strong>
      {(doneCard.kamas || doneCard.items.length > 0) && (
        <span className="qd-rewards">
          {doneCard.kamas ? <b>+{doneCard.kamas.toLocaleString('fr-FR')} kamas</b> : null}
          {doneCard.items.map((it) => <b key={it}>{it}</b>)}
        </span>
      )}
      {doneCard.next && <small>Quête suivante…</small>}
      <i className="qd-bar" />
    </div>,
    document.body,
  );

  shortcutRef.current = undefined;
  if (!walkthrough) {
    return (
      <div style={{ padding: 12, textAlign: 'center', fontSize: 11, color: 'var(--kg-text-muted)' }}>
        Sélectionne une quête pour afficher le guide pas-à-pas.
      </div>
    );
  }

  const safeObjIdx = Math.min(Math.max(0, focusedObjIdx), Math.max(0, walkthrough.objectives.length - 1));
  const activeObj = walkthrough.objectives[safeObjIdx];
  const activeObjDone = activeObj ? isObjectiveDone(activeObj, profile.completedStepIds) : false;
  const allStepsDone = stats.total > 0 && stats.done === stats.total;

  shortcutRef.current = (action) => {
    if (!activeObj) return;
    const last = walkthrough.objectives.length - 1;
    const goTo = (idx: number) => {
      setMicroDetail(undefined);
      setFocusedObjIdx(Math.min(last, Math.max(0, idx)));
    };
    if (action === 'prev') goTo(safeObjIdx - 1);
    else if (action === 'next') goTo(safeObjIdx + 1);
    else if (action === 'validate') {
      if (allStepsDone && !isQuestDone) handleValidateWholeQuest();
      else if (activeObjDone) goTo(safeObjIdx + 1);
      else {
        setMicroDetail(undefined);
        toggleObjective(activeObj, safeObjIdx, true);
      }
    } else if (action === 'copy') {
      // Copie seule : envoyer des touches au jeu pendant qu'Alt est enfoncé déclencherait Alt+Espace / Alt+Entrée.
      const coord = activeObj.coords[0];
      if (!coord) return setShortcutNote('Pas de position pour cette étape');
      const command = `/travel ${coord.x} ${coord.y}`;
      window.krosmoAPI?.copyText(command);
      setShortcutNote(`Copié : ${command}`);
    } else if (getObjImages(activeObj).length > 0) openHintBubbleForObj(activeObj, 0);
    else setShortcutNote('Pas d’indice pour cette étape');
  };

  // =========================================================================
  // MICRO MODE (Ultra-compact in-game GPS card — 248px-wide friendly!)
  // =========================================================================
  if (mode === 'micro' || (mode === 'hud' && !showRoute)) {
    if (!activeObj) return <div className="xs-empty">{loading || loadingDpln ? 'Chargement des étapes…' : 'Aucune étape disponible.'}</div>;
    const open = microDetail === activeObj.stepKey;
    const hints = getObjImages(activeObj);
    const finish = allStepsDone && !isQuestDone;
    const count = walkthrough.objectives.length;
    const nextObj = safeObjIdx + 1 < count ? walkthrough.objectives[safeObjIdx + 1] : undefined;
    return (
      <section className={mode === 'hud' ? 'xs-step xs-step--wide' : 'xs-step'}>
        {burstFx}{doneCardFx}
        <div className="xs-status">
          <img src={activeObj.actionIconUrl} alt=""/>
          <strong>{activeObj.actionLabel}</strong>
          <span>Étape {safeObjIdx+1}/{count}</span>
          <button type="button" aria-expanded={open} onClick={()=>setMicroDetail(open?undefined:activeObj.stepKey)}>
            {open?'Retour':'Détails'}<ChevronDown size={11}/>
          </button>
        </div>
        <div className="xs-track" role="progressbar" aria-label="Étapes validées" aria-valuenow={stats.done} aria-valuemax={stats.total}>
          <i style={{width:stats.pct+'%'}}/>
        </div>
        <div className="xs-text" key={activeObj.stepKey+String(open)} tabIndex={0} aria-live="polite">
          {open && activeObj.subAreaName && <small>{activeObj.subAreaName}</small>}
          <strong>
            <RichInlineText text={open ? activeObj.title : splitStep(activeObj.title).head} onTravel={onTravel} />
          </strong>
          {!open && mode === 'hud' && activeObj.items.length > 0 && (
            <div className="xs-items-row">
              {activeObj.items.map((it, i) => (
                <span key={i} className="xs-item-pill">{it.qty}× {it.name}</span>
              ))}
              <button
                type="button"
                className={`xs-hdv-add ${stepCartKey === activeObj.stepKey ? 'added' : ''}`}
                title="Ajouter ces objets à ton Panier HDV"
                onClick={() => {
                  addItemsToShoppingList(
                    profile.id,
                    activeObj.items.map((it) => ({
                      itemId: it.id,
                      name: it.name,
                      qty: it.qty,
                      iconUrl: it.iconUrl,
                    })),
                    `Quête : ${walkthrough.name}`
                  );
                  setStepCartKey(activeObj.stepKey);
                  window.setTimeout(() => setStepCartKey((cur) => (cur === activeObj.stepKey ? null : cur)), 2000);
                }}
              >
                {stepCartKey === activeObj.stepKey ? <Check size={10} /> : <ShoppingBag size={10} />}
                {stepCartKey === activeObj.stepKey ? 'Ajouté HDV' : '+ Panier HDV'}
              </button>
            </div>
          )}
          {!open && mode === 'hud' && nextObj && (
            <button
              type="button"
              className="xs-next-peek"
              onClick={() => { setMicroDetail(undefined); setFocusedObjIdx(safeObjIdx + 1); }}
              title="Aperçu de l'étape suivante — cliquer pour y aller"
            >
              <span className="xs-next-kicker">À suivre</span>
              <span className="xs-next-title">{splitStep(nextObj.title).head}</span>
              {nextObj.coords[0] && (
                <span className="xs-next-coord font-mono-coord">[{nextObj.coords[0].x},{nextObj.coords[0].y}]</span>
              )}
            </button>
          )}
          {open && <>
            {activeObj.items.map((it,i)=><div key={i}>{it.qty} × {it.name}</div>)}
            {activeObj.guidanceTips.map((tip,i)=><p key={i}>{tip.text}</p>)}
            <small>{stats.done}/{stats.total} étapes validées</small>
          </>}
        </div>
        {!open && <div className="xs-links">
          {activeObj.coords.map((c,i)=><CoordChip key={i} x={c.x} y={c.y} label={c.label} onTravel={onTravel} compact/>)}
          {activeObj.route && !activeObj.route.preferWalkFromPrev && activeObj.route.fromPrevDistance !== 0 && activeObj.route.zaapDistance > 0 && (
            <button
              type="button"
              title={`Aller au Zaap ${activeObj.route.nearestZaap.name} [${activeObj.route.nearestZaap.x},${activeObj.route.nearestZaap.y}] (${activeObj.route.zaapDistance} maps)`}
              onClick={() =>
                onTravel(
                  activeObj.route!.nearestZaap.x,
                  activeObj.route!.nearestZaap.y,
                  `Zaap ${activeObj.route!.nearestZaap.name}`
                )
              }
            >
              <img src={DOFUS_UI_ICONS.zaapPortal} alt="" style={{ width: 12, height: 12, objectFit: 'contain' }} />
              Zaap {activeObj.route.nearestZaap.name}
            </button>
          )}
          {hints.length>0 && <button type="button" title="Afficher les indices (Alt+I)" onClick={()=>openHintBubbleForObj(activeObj,0)}><Eye size={12}/>Indice</button>}
        </div>}
        <div className="xs-actions">
          <button type="button" disabled={!safeObjIdx} title="Étape précédente (Alt+←)" onClick={()=>{setMicroDetail(undefined);setFocusedObjIdx(safeObjIdx-1)}}><ChevronLeft size={16}/></button>
          <span className="fx-fire-host" data-done={activeObjDone && !finish ? '1' : undefined}>
            <EnergyField variant="button" />
            <button type="button" className="xs-confirm" title="Valider (Alt+V)" aria-pressed={activeObjDone && !finish}
              onClick={()=>finish?handleValidateWholeQuest():toggleObjective(activeObj,safeObjIdx,true)}>
              <Check size={14}/>{finish?(hasNextQuestInSeries?'Finir et continuer':'Terminer la quête'):activeObjDone?'Décocher l’étape':'Valider l’étape'}
            </button>
            <FireFx />
          </span>
          <button type="button" disabled={safeObjIdx>=count-1} title="Étape suivante (Alt+→)" onClick={()=>{setMicroDetail(undefined);setFocusedObjIdx(safeObjIdx+1)}}><ChevronRight size={16}/></button>
        </div>
        {mode === 'hud' && (
          <button type="button" className="xs-more" onClick={() => setShowRoute(true)}>
            Feuille de route · {stats.done}/{stats.total}<ChevronDown size={12}/>
          </button>
        )}
        {shortcutNote && <div className="hud-shortcut-note" role="status">{shortcutNote}</div>}
        {renderFloatingBubble()}
      </section>
    );
  }

  // =========================================================================
  // HUD MODE (Clean Game-Native Step Card + Unified Action Dock + Calm Timeline)
  // =========================================================================
  if (mode === 'hud') {
    const missingPrereqs = walkthrough.prerequisites.filter(
      (group) => !group.anyOf.some((p) => p.id && profile.completedQuestIds.includes(p.id))
    );
    const otherCriteria = unmetCriteria(walkthrough.otherCriteria, profile.level);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, position: 'relative' }}>
        {burstFx}{doneCardFx}
        <button type="button" className="xs-more" onClick={() => setShowRoute(false)}>
          <ChevronUp size={12}/>Vue simple
        </button>
        {/* Compact Prep / Prereqs / DPLN Live Status Strip */}
        {(walkthrough.prepItems.length > 0 || missingPrereqs.length > 0 || loading || loadingDpln || dplnGuide) && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 5, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
              {walkthrough.prepItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowPrepDrawer((v) => !v)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '2.5px 7px',
                    borderRadius: 99,
                    fontSize: 9.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: showPrepDrawer ? 'rgba(251,191,36,0.16)' : 'rgba(251,191,36,0.08)',
                    border: '1px solid rgba(251,191,36,0.3)',
                    color: '#fde68a',
                  }}
                >
                  <img src={DOFUS_UI_ICONS.hdvBourse} alt="" style={{ width: 11, height: 11, objectFit: 'contain' }} />
                  À prévoir ({walkthrough.prepItems.length})
                </button>
              )}
              {missingPrereqs.length > 0 && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3.5,
                    padding: '2.5px 7px',
                    borderRadius: 99,
                    fontSize: 9.5,
                    fontWeight: 700,
                    background: 'rgba(245,158,11,0.09)',
                    border: '1px solid rgba(245,158,11,0.28)',
                    color: '#fbbf24',
                  }}
                >
                  <AlertTriangle size={9.5} /> {missingPrereqs.length} prérequis
                </span>
              )}
              {dplnGuide && liveDetail && (
                <button
                  type="button"
                  className="dd-guide-source" onClick={() => setPreferRawDofusDb((v) => !v)}
                  title={
                    preferRawDofusDb
                      ? 'Revenir au guide détaillé DofusPourLesNoobs avec images'
                      : 'Afficher les objectifs bruts DofusDB'
                  }
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '2.5px 7px',
                    borderRadius: 99,
                    fontSize: 9.2,
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: !preferRawDofusDb ? 'color-mix(in srgb,var(--kg-accent) 14%,transparent)' : 'rgba(255,255,255,0.05)',
                    border: !preferRawDofusDb ? '1px solid color-mix(in srgb,var(--kg-accent) 36%,transparent)' : '1px solid rgba(255,255,255,0.1)',
                    color: !preferRawDofusDb ? 'var(--kg-bright)' : 'var(--kg-text-muted)',
                  }}
                >
                  <ImageIcon size={9.5} />
                  {!preferRawDofusDb ? `DPLN · ${dplnGuide.totalImages} img` : 'DofusDB'}
                </button>
              )}
            </div>
            {(loading || loadingDpln) && (
              <span style={{ fontSize: 9.5, color: 'var(--hud-accent, var(--kg-accent))', fontWeight: 700 }}>
                {loadingDpln ? 'Guide DPLN…' : 'Sync DofusDB…'}
              </span>
            )}
          </div>
        )}

        {/* Clickable Missing Prerequisites & Non-Quest Criteria (Level, Alignment, etc.) */}
        {(missingPrereqs.length > 0 || otherCriteria.length > 0) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, alignItems: 'center' }}>
            {otherCriteria.map((c, idx) => (
              <span
                key={`oc-${idx}`}
                style={{
                  fontSize: 9.2,
                  fontWeight: 700,
                  padding: '2px 6.5px',
                  borderRadius: 6,
                  border: '1px solid color-mix(in srgb, var(--kg-accent) 32%, transparent)',
                  background: 'color-mix(in srgb, var(--kg-accent) 10%, rgba(0,0,0,0.4))',
                  color: 'var(--kg-highlight, #fde68a)',
                }}
              >
                {c.label}
              </span>
            ))}
            {missingPrereqs.slice(0, 4).map((group, groupIdx) => (
              <div key={groupIdx} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 3, flexBasis: group.anyOf.length > 1 ? '100%' : undefined }}>
                {group.anyOf.length > 1 && <span style={{ fontSize: 9.5, color: '#fde68a' }}>L'une de ces quêtes :</span>}
                {group.anyOf.slice(0, 4).map((p, idx) => (
                  <React.Fragment key={idx}>
                    {idx > 0 && <span style={{ fontSize: 9.5, color: '#fde68a' }}>ou</span>}
                    <button
                      type="button"
                      disabled={!p.id || !onSelectPrerequisiteQuest}
                      onClick={() => p.id && onSelectPrerequisiteQuest?.(p.id)}
                      style={{
                        fontSize: 9.5,
                        padding: '2px 7px',
                        borderRadius: 6,
                        border: '1px solid rgba(251,191,36,0.24)',
                        background: 'rgba(251,191,36,0.06)',
                        color: '#fef3c7',
                        cursor: p.id && onSelectPrerequisiteQuest ? 'pointer' : 'default',
                      }}
                    >
                      ○ {p.name}
                    </button>
                  </React.Fragment>
                ))}
                {group.anyOf.length > 4 && <span style={{ fontSize: 9.5, color: '#fde68a' }}>… (+{group.anyOf.length - 4})</span>}
                {group.orOther && <span style={{ fontSize: 9.5, color: '#fde68a' }}>ou une autre condition</span>}
              </div>
            ))}
          </div>
        )}

        {/* Collapsible Prep Items Drawer + 1-Click HDV */}
        {showPrepDrawer && walkthrough.prepItems.length > 0 && (
          <div
            className="anim-fade-up"
            style={{
              padding: '7px 8px',
              borderRadius: 9,
              background: 'rgba(251, 191, 36, 0.05)',
              border: '1px solid rgba(251, 191, 36, 0.2)',
              display: 'flex',
              flexDirection: 'column',
              gap: 5,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 800, color: '#fde68a' }}>
                <img src={DOFUS_UI_ICONS.hdvBourse} alt="" style={{ width: 13, height: 13, objectFit: 'contain' }} />
                À préparer avant de partir
              </span>
              <button
                type="button"
                className={`dofus-btn ${sentCart ? 'dofus-btn-emerald' : ''}`}
                style={{ padding: '2px 7px', fontSize: 9.5 }}
                onClick={handleAddPrepToCart}
              >
                {sentCart ? <Check size={10} /> : <ShoppingBag size={10} />}
                {sentCart ? 'Ajouté' : '+ Panier HDV'}
              </button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {walkthrough.prepItems.map((it, idx) => (
                <span key={idx} className="dofus-badge" style={{ fontSize: 9.5, gap: 4, padding: '2px 6px' }}>
                  {it.iconUrl && <img src={it.iconUrl} alt="" style={{ width: 13, height: 13, objectFit: 'contain' }} />}
                  <strong style={{ color: '#fde68a' }}>{it.qty}×</strong> {it.name}
                </span>
              ))}
            </div>
          </div>
        )}

        {shortcutNote && <div className="hud-shortcut-note" role="status">{shortcutNote}</div>}

        {/* RPG ACTIVE STEP HERO CARD */}
        {activeObj && (
          <div key={activeObj.stepKey} className="hud-step-focus-card step-enter" style={{ padding: '10px 11px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {/* Top Step Bar: Gem Icon + Action Tag + Step Nav */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                <div
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 7,
                    background: 'rgba(255,255,255,0.045)',
                    border: '1px solid rgba(255,255,255,0.09)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <img src={activeObj.actionIconUrl} alt="" style={{ width: 15, height: 15, objectFit: 'contain' }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                  <span
                    style={{
                      fontSize: 9.5,
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      letterSpacing: '0.07em',
                      color: ACTION_META[activeObj.actionKind].color,
                    }}
                  >
                    {activeObj.actionLabel}
                  </span>
                  <span className="tabular-nums" style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--kg-text-dim)' }}>
                    {safeObjIdx + 1}/{walkthrough.objectives.length}
                  </span>
                  {walkthrough.isDungeonQuest && (
                    <img src={DOFUS_UI_ICONS.dungeonKey} alt="Donjon" title="Quête de Donjon" style={{ width: 12, height: 12, objectFit: 'contain' }} />
                  )}
                </div>
              </div>

              <span className="dd-count" title="Étapes validées"><Check size={11}/>{stats.done}/{stats.total}</span>
            </div>

            {/* Clear Primary Objective Instruction */}
            <div>
              {activeObj.subAreaName && (
                <div style={{ fontSize: 9.5, fontWeight: 600, color: 'var(--kg-text-dim)', marginBottom: 2 }}>
                  {activeObj.subAreaName}
                </div>
              )}
              <div
                style={{
                  fontSize: 12.6,
                  fontWeight: 700,
                  color: '#ffffff',
                  lineHeight: 1.4,
                  letterSpacing: '-0.01em',
                  textDecoration: activeObjDone ? 'line-through' : 'none',
                  opacity: activeObjDone ? 0.6 : 1,
                }}
              >
                <StepTitle key={activeObj.stepKey} text={activeObj.title} onTravel={onTravel}/>
              </div>
            </div>

              {(activeObj.coords.length > 0 || getObjImages(activeObj).length > 0) && (
                <div className="dd-locations" style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                  {activeObj.coords.map((c, ci) => (
                    <CoordChip key={ci} x={c.x} y={c.y} label={c.label} onTravel={onTravel} compact />
                  ))}
                  {(() => {
                    const imgs = getObjImages(activeObj);
                    if (imgs.length === 0) return null;
                    const open = bubbleState?.stepKey === activeObj.stepKey;
                    return (
                      <button
                        type="button"
                        className={`dofus-btn ${open ? 'dofus-btn-primary' : ''}`}
                        style={{
                          padding: '4px 9px',
                          fontSize: 10.5,
                          gap: 4.5,
                          background: open ? undefined : 'var(--mist)',
                          borderColor: open ? undefined : 'var(--line)',
                          color: open ? undefined : 'var(--sun)',
                        }}
                        title="Ouvrir la bulle flottante avec la capture d'écran de cette étape"
                        onClick={() => openHintBubbleForObj(activeObj, 0)}
                      >
                        <Eye size={12} />
                        Indice
                      </button>
                    );
                  })()}
                </div>
              )}

            {/* Step navigation */}
            <div className="dd-step-nav"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                paddingTop: 6,
                borderTop: '1px solid rgba(255,255,255,0.07)',
              }}
            >
              {/* Prominent, Unmistakable Step Advance Controls */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className="dofus-btn"
                  style={{
                    padding: '7.5px 9px',
                    fontSize: 11,
                    opacity: safeObjIdx <= 0 ? 0.35 : 1,
                    flexShrink: 0,
                  }}
                  disabled={safeObjIdx <= 0}
                  onClick={() => setFocusedObjIdx((i) => Math.max(0, i - 1))}
                  title="Revenir à l'étape précédente (Alt+←)"
                >
                  <ChevronLeft size={14} />
                </button>

                <button
                  type="button"
                  className="dofus-btn dd-advance"
                  style={{
                    flex: 1,
                    padding: '8px 12px',
                    fontSize: 12,
                    fontWeight: 800,
                    justifyContent: 'center',
                  }}
                  onClick={() => {
                    if (allStepsDone && !isQuestDone) {
                      handleValidateWholeQuest();
                    } else {
                      toggleObjective(activeObj, safeObjIdx, true);
                    }
                  }}
                >
                  {activeObjDone ? <CheckCircle2 size={14} style={{ color: '#34d399' }} /> : <Check size={14} />}
                  {allStepsDone && !isQuestDone
                    ? hasNextQuestInSeries
                      ? 'Finir → Quête suivante'
                      : 'Terminer la quête'
                    : activeObjDone
                      ? 'Validée (décocher)'
                      : safeObjIdx < walkthrough.objectives.length - 1
                        ? 'Valider l’étape'
                        : 'Valider l’étape'}
                </button>

                <button
                  type="button"
                  className="dofus-btn"
                  style={{
                    padding: '7.5px 9px',
                    fontSize: 11,
                    opacity: safeObjIdx >= walkthrough.objectives.length - 1 ? 0.35 : 1,
                    flexShrink: 0,
                  }}
                  disabled={safeObjIdx >= walkthrough.objectives.length - 1}
                  onClick={() => setFocusedObjIdx((i) => Math.min(walkthrough.objectives.length - 1, i + 1))}
                  title="Passer à l'étape suivante sans valider (Alt+→)"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
            {/* Step Items Required */}
            {activeObj.items.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {activeObj.items.map((it, idx) => (
                  <span key={idx} className="dofus-badge dofus-badge-gold" style={{ fontSize: 10, gap: 4, padding: '2px 6px' }}>
                    {it.iconUrl && <img src={it.iconUrl} alt="" style={{ width: 14, height: 14, objectFit: 'contain' }} />}
                    {it.qty}× {it.name}
                  </span>
                ))}
              </div>
            )}

            {/* Calm, Harmonized Tonal Guidance Lines */}
            {activeObj.guidanceTips.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {activeObj.guidanceTips.map((tip, idx) => {
                  const toneMeta =
                    tip.tone === 'combat'
                      ? { accent: '#f87171', text: '#fecaca', icon: <Swords size={10.5} /> }
                      : tip.tone === 'route'
                        ? { accent: 'var(--hud-accent, var(--kg-accent))', text: '#e2e8f0', icon: <Compass size={10.5} /> }
                        : tip.tone === 'prep'
                          ? { accent: '#fbbf24', text: '#fef3c7', icon: <ShoppingBag size={10.5} /> }
                          : tip.tone === 'dialog'
                            ? { accent: '#38bdf8', text: '#e0f2fe', icon: <MessageSquare size={10.5} /> }
                            : { accent: '#34d399', text: '#d1fae5', icon: <Lightbulb size={10.5} /> };

                  return (
                    <div
                      key={idx}
                      className="hud-tip-line"
                      style={{
                        ['--tip-color' as string]: toneMeta.accent,
                        color: toneMeta.text,
                      }}
                    >
                      <span style={{ flexShrink: 0, marginTop: 1.5, color: toneMeta.accent }}>{toneMeta.icon}</span>
                      <TipText key={tip.text} text={tip.text} onTravel={onTravel}/>
                    </div>
                  );
                })}
              </div>
            )}

          </div>
        )}

        {/* Quiet Upcoming Steps Timeline */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <button
            type="button"
            onClick={() => setShowAllSteps((v) => !v)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '3px 4px',
              border: 'none',
              background: 'transparent',
              color: 'var(--kg-text-muted)',
              fontSize: 10,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, textTransform: 'uppercase', letterSpacing: '0.06em', fontSize: 9.5 }}>
              Feuille de route · {stats.done}/{stats.total}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <span className="tabular-nums" style={{ color: allStepsDone ? '#34d399' : 'var(--hud-accent, var(--kg-accent))' }}>
                {stats.pct}%
              </span>
              {showAllSteps ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
            </span>
          </button>

          {showAllSteps && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {walkthrough.objectives.map((obj, idx) => {
                const done = isObjectiveDone(obj, profile.completedStepIds);
                const focused = idx === safeObjIdx;
                const imgCount = getObjImages(obj).length;
                return (
                  <div
                    key={obj.stepKey}
                    className={`hud-timeline-row ${focused ? 'active' : ''}`}
                    style={{ opacity: done && !focused ? 0.45 : 1 }}
                    onClick={() => setFocusedObjIdx(idx)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: 1 }}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleObjective(obj, idx, false);
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          color: done ? '#34d399' : focused ? 'var(--hud-accent, var(--kg-accent))' : 'var(--kg-text-dim)',
                          display: 'flex',
                          flexShrink: 0,
                        }}
                        title={done ? 'Décocher' : 'Valider cette étape'}
                      >
                        {done ? <CheckCircle2 size={12.5} /> : <Circle size={12.5} />}
                      </button>
                      <img src={obj.actionIconUrl} alt="" style={{ width: 13, height: 13, objectFit: 'contain', flexShrink: 0, opacity: done ? 0.6 : 0.92 }} />
                      <span className="hud-timeline-label"
                        style={{
                          fontSize: 10.5,
                          fontWeight: focused ? 700 : 500,
                          color: focused ? '#fff' : '#cbd5e1',
                          textDecoration: done ? 'line-through' : 'none',
                        }}
                      >
                        <span style={{ color: 'var(--kg-text-dim)', marginRight: 3 }}>{idx + 1}.</span>
                        {obj.title}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
                      {imgCount > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFocusedObjIdx(idx);
                            openHintBubbleForObj(obj, 0);
                          }}
                          title={`${imgCount} indice${imgCount > 1 ? 's' : ''} visuel${imgCount > 1 ? 's' : ''}`}
                          style={{
                            border: 'none',
                            background: 'color-mix(in srgb,var(--kg-accent) 12%,transparent)',
                            color: 'var(--kg-bright)',
                            borderRadius: 5,
                            padding: '2px 4px',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 2,
                            fontSize: 9,
                            fontWeight: 700,
                          }}
                        >
                          <Eye size={9.5} />
                        </button>
                      )}
                      {obj.coords[0] && (
                        <CoordChip x={obj.coords[0].x} y={obj.coords[0].y} onTravel={onTravel} compact />
                      )}
                      {obj.coords.length > 1 && (
                        <span style={{ fontSize: 9, color: 'var(--kg-accent)', fontWeight: 800 }}>
                          +{obj.coords.length - 1}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {renderFloatingBubble()}
      </div>
    );
  }

  // =========================================================================
  // FULL MODE (Ganymède Focus Reader by default + Toggleable Full List View)
  // =========================================================================
  const links = walkthrough.questId > 0 ? buildVerifiedGuideLinks(walkthrough.name, walkthrough.questId, walkthrough.dplnSlug) : [];
  const missingPrereqs = walkthrough.prerequisites.filter(
    (group) => !group.anyOf.some((p) => p.id && profile.completedQuestIds.includes(p.id))
  );
  const missingPrereqsCount = missingPrereqs.length;
  const otherCriteria = unmetCriteria(walkthrough.otherCriteria, profile.level);

  const handleAddStepItemsToCart = (obj: WalkthroughObjectiveNode) => {
    if (obj.items.length === 0) return;
    addItemsToShoppingList(
      profile.id,
      obj.items.map((it) => ({
        itemId: it.id,
        name: it.name,
        qty: it.qty,
        iconUrl: it.iconUrl,
      })),
      `Quête : ${walkthrough.name}`
    );
    setStepCartKey(obj.stepKey);
    window.setTimeout(() => setStepCartKey((cur) => (cur === obj.stepKey ? null : cur)), 2000);
  };

  return (
    <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
      {burstFx}
      {doneCardFx}

      {/* Clean Ganymède Top Toolbar: Focus/List switch + Prep/Prereqs pills + Source/AI */}
      <div className="gany-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div className="gany-view-switch" role="group" aria-label="Mode d'affichage du guide">
            <button
              type="button"
              aria-pressed={viewMode === 'focus'}
              onClick={() => switchViewMode('focus')}
              title="Une étape claire à la fois (style Ganymède)"
            >
              <Layers size={12} /> Focus
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'list'}
              onClick={() => switchViewMode('list')}
              title="Afficher toutes les étapes d'un coup"
            >
              <List size={12} /> Liste ({walkthrough.objectives.length})
            </button>
          </div>

          {(walkthrough.prepItems.length > 0 || walkthrough.prerequisites.length > 0) && (
            <button
              type="button"
              className={`dofus-btn ${showPrepDrawer ? 'dofus-btn-primary' : ''}`}
              style={{ padding: '4px 9px', fontSize: 10.5 }}
              onClick={() => setShowPrepDrawer((v) => !v)}
            >
              <ShoppingBag size={11} />
              À prévoir
              {walkthrough.prepItems.length > 0 ? ` (${walkthrough.prepItems.length})` : ''}
              {missingPrereqsCount > 0 ? ` · ${missingPrereqsCount} prérequis` : ''}
            </button>
          )}

          {loadingDpln && (
            <span style={{ fontSize: 10.5, color: 'var(--kg-accent)', fontWeight: 600 }}>
              Chargement DPLN…
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
          {dplnGuide && liveDetail && (
            <button
              type="button"
              className={`dofus-btn ${!preferRawDofusDb ? 'dofus-btn-primary' : ''}`}
              style={{ padding: '4px 9px', fontSize: 10.5 }}
              onClick={() => setPreferRawDofusDb((v) => !v)}
              title="Basculer entre le guide détaillé DofusPourLesNoobs (avec images) et les objectifs bruts DofusDB"
            >
              <ImageIcon size={11} />
              {!preferRawDofusDb ? `DPLN · ${walkthrough.dplnTotalImages || 0} img` : 'DofusDB'}
            </button>
          )}
          {walkthrough.prepItems.length > 0 && (
            <button
              type="button"
              className={`dofus-btn ${sentCart ? 'dofus-btn-emerald' : ''}`}
              style={{ padding: '4px 9px', fontSize: 10.5 }}
              onClick={handleAddPrepToCart}
            >
              {sentCart ? <Check size={11} /> : <ShoppingBag size={11} />}
              {sentCart ? 'Ajouté HDV' : '+ Panier HDV'}
            </button>
          )}
          {onAskAi && (
            <button
              type="button"
              className="dofus-btn"
              style={{ padding: '4px 9px', fontSize: 10.5 }}
              onClick={() =>
                onAskAi(`Guide tactique détaillé et astuces pour « ${walkthrough.name} »${walkthrough.questId > 0 ? ` (quête #${walkthrough.questId})` : ''}.`)
              }
            >
              <Sparkles size={11} style={{ color: 'var(--kg-accent)' }} />
              IA
            </button>
          )}
          {onOpenExternal &&
            links.slice(0, 2).map((lk) => (
              <button
                key={lk.name}
                type="button"
                className="dofus-btn"
                style={{ padding: '4px 8px', fontSize: 10.5 }}
                onClick={() => onOpenExternal(lk.url)}
              >
                <ExternalLink size={10.5} /> {lk.name.replace('Dofus Pour Les Noobs', 'DPLN').replace('DofusDB Officiel', 'DofusDB')}
              </button>
            ))}
        </div>
      </div>

      {/* Always-visible compact Prerequisites & Requirements strip when missing prereqs or criteria exist */}
      {!showPrepDrawer && (missingPrereqs.length > 0 || otherCriteria.length > 0) && (
        <div
          className="anim-fade-up"
          style={{
            padding: '8px 11px',
            borderRadius: 11,
            background:
              'linear-gradient(135deg, color-mix(in srgb, var(--kg-accent) 9%, rgba(0,0,0,0.5)), rgba(10, 9, 14, 0.72))',
            border: '1px solid color-mix(in srgb, var(--kg-accent) 28%, rgba(255,255,255,0.08))',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--kg-accent)' }}>
              <AlertTriangle size={11.5} />
              Prérequis de lancement
              {missingPrereqsCount > 0 ? ` (${missingPrereqsCount} manquant${missingPrereqsCount > 1 ? 's' : ''})` : ''}
            </span>
            {otherCriteria.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                {otherCriteria.map((c, idx) => (
                  <span
                    key={`oc-full-${idx}`}
                    className="dofus-badge"
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      color: 'var(--kg-highlight, #fde68a)',
                      borderColor: 'color-mix(in srgb, var(--kg-accent) 34%, transparent)',
                      background: 'color-mix(in srgb, var(--kg-accent) 11%, rgba(0,0,0,0.4))',
                    }}
                  >
                    {c.label}
                  </span>
                ))}
              </div>
            )}
          </div>
          {missingPrereqs.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
              {missingPrereqs.map((group, groupIdx) => (
                <div
                  key={groupIdx}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 10.5,
                    flexBasis: group.anyOf.length > 1 ? '100%' : undefined,
                  }}
                >
                  {group.anyOf.length > 1 && (
                    <span style={{ color: 'var(--kg-text-muted)', fontWeight: 600 }}>L&apos;une de ces quêtes :</span>
                  )}
                  {group.anyOf.map((p, idx) => (
                    <React.Fragment key={idx}>
                      {idx > 0 && <span style={{ color: 'var(--kg-text-dim)', fontWeight: 700 }}>ou</span>}
                      <button
                        type="button"
                        disabled={!p.id || !onSelectPrerequisiteQuest}
                        onClick={() => p.id && onSelectPrerequisiteQuest?.(p.id)}
                        className="dofus-badge"
                        style={{
                          cursor: p.id && onSelectPrerequisiteQuest ? 'pointer' : 'default',
                          fontSize: 10.5,
                          borderColor: 'rgba(251, 191, 36, 0.34)',
                          background: 'rgba(251, 191, 36, 0.08)',
                          color: '#fef3c7',
                        }}
                      >
                        ○ {p.name}
                        {p.level ? ` (Niv. ${p.level})` : ''}
                      </button>
                    </React.Fragment>
                  ))}
                  {group.orOther && (
                    <span style={{ color: 'var(--kg-text-muted)', fontStyle: 'italic' }}>ou une autre condition</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Prep Items & Prerequisites Drawer (zero clutter unless needed!) */}
      {showPrepDrawer && (walkthrough.prepItems.length > 0 || walkthrough.prerequisites.length > 0) && (
        <div className="anim-fade-up" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
          {walkthrough.prepItems.length > 0 && (
            <div
              style={{
                padding: '9px 11px',
                borderRadius: 10,
                background: 'rgba(251, 191, 36, 0.06)',
                border: '1px solid rgba(251, 191, 36, 0.22)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 6 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5, fontWeight: 800, color: '#fde68a' }}>
                  <img src={DOFUS_UI_ICONS.hdvBourse} alt="" style={{ width: 14, height: 14, objectFit: 'contain' }} />
                  Objets à préparer avant de partir
                </span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {walkthrough.prepItems.map((it, idx) => (
                  <span key={idx} className="dofus-badge" style={{ gap: 5, fontSize: 10.5 }}>
                    {it.iconUrl && <img src={it.iconUrl} alt="" style={{ width: 15, height: 15, objectFit: 'contain' }} />}
                    <strong style={{ color: '#fde68a' }}>{it.qty}×</strong> {it.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {walkthrough.prerequisites.length > 0 && (
            <div
              style={{
                padding: '9px 11px',
                borderRadius: 10,
                background: 'color-mix(in srgb, var(--kg-accent) 7%, transparent)',
                border: '1px solid color-mix(in srgb, var(--kg-accent) 24%, transparent)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10.5, fontWeight: 800, color: 'var(--kg-highlight, #f8f9fd)', marginBottom: 6 }}>
                <AlertTriangle size={12} />
                Prérequis de la quête
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {walkthrough.prerequisites.map((group, groupIdx) => {
                  const isDone = (id?: number) => Boolean(id && profile.completedQuestIds.includes(id));
                  const groupDone = group.anyOf.some((p) => isDone(p.id));
                  return (
                    <div key={groupIdx} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 5, fontSize: 10.5, flexBasis: group.anyOf.length > 1 ? '100%' : undefined }}>
                      {group.anyOf.length > 1 && <span>{groupDone ? '✓ ' : ''}L'une de ces quêtes :</span>}
                      {group.anyOf.map((p, idx) => {
                        const pDone = isDone(p.id);
                        return (
                          <React.Fragment key={idx}>
                            {idx > 0 && <span>ou</span>}
                            <button
                              type="button"
                              disabled={!p.id || !onSelectPrerequisiteQuest}
                              onClick={() => p.id && onSelectPrerequisiteQuest?.(p.id)}
                              className={`dofus-badge ${pDone ? 'dofus-badge-green' : ''}`}
                              style={{
                                cursor: p.id && onSelectPrerequisiteQuest ? 'pointer' : 'default',
                                fontSize: 10.5,
                              }}
                            >
                              {pDone ? '✓ ' : '○ '}
                              {p.name}
                            </button>
                          </React.Fragment>
                        );
                      })}
                      {group.orOther && !groupDone && <span>ou une autre condition</span>}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* BODY: GANYMÈDE FOCUS READER OR FULL TIMELINE LIST */}
      {loading && walkthrough.objectives.length === 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          <div className="dodex-skeleton" style={{ height: 148, borderRadius: 14 }} />
          <div className="dodex-skeleton" style={{ height: 54, borderRadius: 10 }} />
        </div>
      ) : viewMode === 'focus' && activeObj ? (
        <GanymedeStepCard
          walkthrough={walkthrough}
          activeObj={activeObj}
          safeObjIdx={safeObjIdx}
          completedStepIds={profile.completedStepIds}
          isQuestDone={isQuestDone}
          allStepsDone={allStepsDone}
          stats={stats}
          autoChainTravel={fullAutoChain}
          onToggleAutoChain={toggleFullAutoChain}
          onSelectIndex={setFocusedObjIdx}
          onToggleObjective={toggleObjective}
          onValidateWholeQuest={handleValidateWholeQuest}
          hasNextQuestInSeries={hasNextQuestInSeries}
          onTravel={onTravel}
          getObjImages={getObjImages}
          onOpenHintBubble={openHintBubbleForObj}
          onAddStepItemsToCart={handleAddStepItemsToCart}
          stepCartAdded={stepCartKey === activeObj.stepKey}
          onSwitchToList={() => switchViewMode('list')}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {walkthrough.objectives.map((obj, idx) => {
            const done = isObjectiveDone(obj, profile.completedStepIds);
            const isNext = idx === stats.firstPendingIndex && !done;
            const actionMeta = ACTION_META[obj.actionKind];

            return (
              <div
                key={obj.stepKey}
                className={isNext ? 'guide-step quest-step-active-beacon' : 'guide-step'}
                style={{
                  padding: '11px 13px',
                  borderRadius: 12,
                  background: isNext
                    ? 'radial-gradient(ellipse 80% 55% at 10% 0%, color-mix(in srgb, var(--kg-accent) 12%, transparent) 0%, transparent 72%), linear-gradient(180deg, var(--kg-bg-elevated), var(--kg-bg-panel))'
                    : 'rgba(255,255,255,0.02)',
                  border: isNext
                    ? '1px solid rgba(255,255,255,0.09)'
                    : done
                      ? '1px solid rgba(52, 211, 153, 0.22)'
                      : '1px solid rgba(255,255,255,0.065)',
                  opacity: done ? 0.58 : 1,
                  transition: 'opacity 0.16s ease, border-color 0.16s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 9, flex: 1, minWidth: 210 }}>
                    <button
                      type="button"
                      className={`step-num-badge ${done ? 'done' : isNext ? 'active' : ''}`}
                      onClick={() => toggleObjective(obj, idx, false)}
                      title={done ? 'Marquer comme non faite' : 'Valider cette étape'}
                    >
                      {done ? <Check size={13} /> : idx + 1}
                    </button>

                    <img
                      src={obj.actionIconUrl}
                      alt=""
                      style={{ width: 20, height: 20, objectFit: 'contain', flexShrink: 0, marginTop: 2 }}
                    />

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: 9.5,
                            fontWeight: 800,
                            textTransform: 'uppercase',
                            letterSpacing: '0.07em',
                            color: actionMeta.color,
                          }}
                        >
                          {actionMeta.label}
                        </span>
                        {isNext && (
                          <span className="dofus-badge dofus-badge-gold" style={{ fontSize: 9, padding: '0.5px 6px' }}>
                            Étape active
                          </span>
                        )}
                        {obj.subAreaName && (
                          <span style={{ fontSize: 10.5, color: 'var(--kg-text-dim)' }}>· {obj.subAreaName}</span>
                        )}
                      </div>

                      <div
                        style={{
                          fontSize: 12.8,
                          fontWeight: 700,
                          color: '#fff',
                          marginTop: 3,
                          lineHeight: 1.44,
                          textDecoration: done ? 'line-through' : 'none',
                        }}
                      >
                        <StepTitle text={obj.title} onTravel={onTravel}/>
                      </div>

                      {/* Step items */}
                      {obj.items.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 5 }}>
                          {obj.items.map((it, iIdx) => (
                            <span key={iIdx} className="dofus-badge dofus-badge-gold" style={{ gap: 4, fontSize: 10.5 }}>
                              {it.iconUrl && <img src={it.iconUrl} alt="" style={{ width: 14, height: 14, objectFit: 'contain' }} />}
                              {it.qty}× {it.name}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Actionable Guidance Lines */}
                      {obj.guidanceTips.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 5 }}>
                          {obj.guidanceTips.map((tip, tIdx) => (
                            <div
                              key={tIdx}
                              style={{
                                fontSize: 11,
                                color:
                                  tip.tone === 'combat'
                                    ? '#fca5a5'
                                    : tip.tone === 'route'
                                      ? '#d8b4fe'
                                      : tip.tone === 'prep'
                                        ? '#fde68a'
                                        : tip.tone === 'dialog'
                                          ? '#bae6fd'
                                          : '#a7f3d0',
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: 5,
                                lineHeight: 1.4,
                              }}
                            >
                              <span style={{ flexShrink: 0, marginTop: 2 }}>
                                {tip.tone === 'combat' ? (
                                  <Swords size={11} />
                                ) : tip.tone === 'route' ? (
                                  <Navigation size={11} />
                                ) : tip.tone === 'prep' ? (
                                  <ShoppingBag size={11} />
                                ) : tip.tone === 'dialog' ? (
                                  <MessageSquare size={11} />
                                ) : (
                                  <Lightbulb size={11} />
                                )}
                              </span>
                              <TipText key={tip.text} text={tip.text} onTravel={onTravel}/>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Coords + Nearest Zaap + Floating Indice Bubble + Clear Validate Button */}
                  {(() => {
                    const imgs = getObjImages(obj);
                    const hintOpen = bubbleState?.stepKey === obj.stepKey;
                    return (
                      <div className="guide-actions" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', flexShrink: 0, maxWidth: '100%' }}>
                        {obj.coords.map((c, cIdx) => (
                          <CoordChip key={cIdx} x={c.x} y={c.y} label={c.label} onTravel={onTravel} compact />
                        ))}
                        {imgs.length > 0 && (
                          <button
                            type="button"
                            className={`dofus-btn guide-hint ${hintOpen ? 'dofus-btn-primary' : ''}`}
                            style={{
                              padding: '4px 9px',
                              fontSize: 11,
                              gap: 4.5,
                              background: hintOpen ? undefined : 'color-mix(in srgb,var(--kg-accent) 10%,transparent)',
                              borderColor: hintOpen ? undefined : 'color-mix(in srgb,var(--kg-accent) 40%,transparent)',
                              color: hintOpen ? undefined : 'var(--kg-bright)',
                            }}
                            title="Ouvrir la bulle flottante avec la capture d'écran"
                            onClick={() => openHintBubbleForObj(obj, 0)}
                          >
                            <Eye size={12} />
                            Indice{imgs.length > 1 ? ` (${imgs.length})` : ''}
                          </button>
                        )}
                        <button
                          type="button"
                          className="dofus-btn"
                          style={{ padding: '4px 8px', fontSize: 10.5 }}
                          title="Ouvrir cette étape en mode Focus (Ganymède)"
                          onClick={() => {
                            setFocusedObjIdx(idx);
                            switchViewMode('focus');
                          }}
                        >
                          <Layers size={11} /> Focus
                        </button>
                        {!isNext && (
                          <button
                            type="button"
                            className={`dofus-btn ${done ? 'dofus-btn-emerald' : ''}`}
                            style={{ padding: '4px 10px', fontSize: 11 }}
                            onClick={() => toggleObjective(obj, idx, true)}
                          >
                            {done ? <CheckCircle2 size={12.5} /> : <Check size={12.5} />}
                            {done ? 'Fait' : 'Valider'}
                          </button>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* Prominent Active Step Advance Footer Bar (Full Mode) */}
                {isNext && (
                  <div
                    style={{
                      marginTop: 10,
                      paddingTop: 10,
                      borderTop: '1px solid rgba(255,255,255,0.075)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>
                      Étape <strong style={{ color: '#fff' }}>{idx + 1}</strong> sur {walkthrough.objectives.length}
                    </span>
                    <button
                      type="button"
                      className="dofus-btn dofus-btn-accent guide-next"
                      style={{
                        padding: '8.5px 16px',
                        fontSize: 12.5,
                        fontWeight: 800,
                        gap: 7,
                      }}
                      onClick={() => {
                        if (idx === walkthrough.objectives.length - 1 && !isQuestDone) {
                          handleValidateWholeQuest();
                        } else {
                          toggleObjective(obj, idx, true);
                        }
                      }}
                    >
                      <Check size={15} />
                      {idx < walkthrough.objectives.length - 1
                        ? 'Valider → Étape suivante'
                        : hasNextQuestInSeries
                          ? 'Terminer → Quête suivante'
                          : 'Valider & Terminer la quête'}
                      <ChevronRight size={15} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Rewards Strip */}
      {(walkthrough.rewards.kamas || walkthrough.rewards.items.length > 0) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', paddingTop: 2 }}>
          <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--kg-text-muted)' }}>Récompenses :</span>
          {walkthrough.rewards.kamas && (
            <span className="dofus-badge dofus-badge-gold" style={{ gap: 4 }}>
              <img src={DOFUS_UI_ICONS.hdvBourse} alt="" style={{ width: 13, height: 13, objectFit: 'contain' }} />
              ~{walkthrough.rewards.kamas.toLocaleString('fr-FR')} Kamas
            </span>
          )}
          {walkthrough.rewards.items.map((rit, idx) => (
            <span key={idx} className="dofus-badge dofus-badge-green" style={{ gap: 4 }}>
              {rit.iconUrl && <img src={rit.iconUrl} alt="" style={{ width: 14, height: 14, objectFit: 'contain' }} />}
              {rit.name}
            </span>
          ))}
        </div>
      )}
      {renderFloatingBubble()}
    </div>
  );
};
