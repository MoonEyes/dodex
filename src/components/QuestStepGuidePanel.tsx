import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  Compass,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Lightbulb,
  Maximize2,
  MessageSquare,
  Navigation,
  ShoppingBag,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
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
import { CoordChip } from './CoordChip';
import { HintBubbleOverlay } from './HintBubbleOverlay';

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
  const [showAllSteps, setShowAllSteps] = useState(mode !== 'micro');
  const [showPrepDrawer, setShowPrepDrawer] = useState(mode === 'full');
  // Floating Immersive Hint Bubble state (used in browser; in Electron opens a native floating bubble window!)
  const [bubbleState, setBubbleState] = useState<{
    stepKey: string;
    images: DplnHintImage[];
    index: number;
    title: string;
    coords: WalkthroughObjectiveNode['coords'];
  } | null>(null);
  const [sentCart, setSentCart] = useState(false);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setDplnGuide(null);
    setBubbleState(null);
    setPreferRawDofusDb(false);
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
    if (!resolvedQuestName && !resolvedDplnSlug) return;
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
        if (autoChainTravel) {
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

  // =========================================================================
  // MICRO MODE (Ultra-compact in-game GPS card — 248px-wide friendly!)
  // =========================================================================
  if (mode === 'micro') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {/* Clear Step Counter + Visible Prev/Next Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
            <button
              type="button"
              className="dofus-btn"
              style={{
                width: 28,
                height: 26,
                padding: 0,
                opacity: safeObjIdx <= 0 ? 0.35 : 1,
                borderColor: safeObjIdx <= 0 ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.18)',
              }}
              disabled={safeObjIdx <= 0}
              onClick={() => setFocusedObjIdx((i) => Math.max(0, i - 1))}
              title="Étape précédente"
            >
              <ChevronLeft size={15} />
            </button>
            <span className="tabular-nums" style={{ fontSize: 11, fontWeight: 800, color: '#fff', whiteSpace: 'nowrap' }}>
              Étape {safeObjIdx + 1}/{Math.max(1, walkthrough.objectives.length)}
            </span>
            <button
              type="button"
              className="dofus-btn"
              style={{
                width: 28,
                height: 26,
                padding: 0,
                opacity: safeObjIdx >= walkthrough.objectives.length - 1 ? 0.35 : 1,
                borderColor:
                  safeObjIdx >= walkthrough.objectives.length - 1 ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.18)',
              }}
              disabled={safeObjIdx >= walkthrough.objectives.length - 1}
              onClick={() => setFocusedObjIdx((i) => Math.min(walkthrough.objectives.length - 1, i + 1))}
              title="Étape suivante"
            >
              <ChevronRight size={15} />
            </button>
          </div>
          <span className="tabular-nums" style={{ fontSize: 10, fontWeight: 700, color: allStepsDone ? '#34d399' : 'var(--kg-text-muted)' }}>
            {stats.done}/{stats.total} ✓
          </span>
        </div>

        <div className="dofus-progress-track" style={{ height: 3 }}>
          <div className="dofus-progress-fill" style={{ width: `${stats.pct}%` }} />
        </div>

        {activeObj ? (
          <div
            className="hud-step-focus-card"
            style={{
              padding: '7px 8px',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            {/* Action badge + objective text */}
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
              <img
                src={activeObj.actionIconUrl}
                alt=""
                style={{ width: 18, height: 18, objectFit: 'contain', flexShrink: 0, marginTop: 1 }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                  <span
                    style={{
                      fontSize: 8.5,
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      color: ACTION_META[activeObj.actionKind].color,
                    }}
                  >
                    {activeObj.actionLabel}
                  </span>
                  {activeObj.subAreaName && (
                    <span style={{ fontSize: 8.5, color: 'var(--kg-text-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      · {activeObj.subAreaName}
                    </span>
                  )}
                </div>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: '#fff',
                    lineHeight: 1.32,
                    marginTop: 1,
                    textDecoration: activeObjDone ? 'line-through' : 'none',
                    opacity: activeObjDone ? 0.65 : 1,
                  }}
                >
                  {activeObj.title}
                </div>
              </div>
            </div>

            {/* Required items for this objective */}
            {activeObj.items.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {activeObj.items.map((it, idx) => (
                  <span key={idx} className="dofus-badge dofus-badge-gold" style={{ fontSize: 9.5, gap: 4, padding: '1.5px 6px' }}>
                    {it.iconUrl && <img src={it.iconUrl} alt="" style={{ width: 12, height: 12, objectFit: 'contain' }} />}
                    {it.qty}× {it.name}
                  </span>
                ))}
              </div>
            )}

            {/* Most important route / combat hint */}
            {activeObj.guidanceTips.length > 0 && (
              <div
                style={{
                  fontSize: 9.8,
                  color:
                    activeObj.guidanceTips[0].tone === 'combat'
                      ? '#fca5a5'
                      : activeObj.guidanceTips[0].tone === 'route'
                        ? '#c4b5fd'
                        : 'var(--kg-text-muted)',
                  lineHeight: 1.32,
                  padding: '4px 6px',
                  borderRadius: 6,
                  background: 'rgba(0,0,0,0.34)',
                  border: '1px solid rgba(255,255,255,0.05)',
                }}
              >
                {activeObj.guidanceTips[0].text}
              </div>
            )}

            {/* 1-click Auto-Travel (ALL coords for this step!) + Zaap + Floating Indice Bubble + Validate CTA */}
            {(() => {
              const activeImgs = getObjImages(activeObj);
              const hintOpen = bubbleState?.stepKey === activeObj.stepKey;
              return (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                    {activeObj.route && !activeObj.route.preferWalkFromPrev && activeObj.route.zaapDistance > 0 && (
                      <button
                        type="button"
                        className="dofus-btn"
                        style={{ padding: '3px 6px', fontSize: 9.5, gap: 4 }}
                        onClick={() =>
                          onTravel(
                            activeObj.route!.nearestZaap.x,
                            activeObj.route!.nearestZaap.y,
                            `Zaap ${activeObj.route!.nearestZaap.name}`
                          )
                        }
                        title={`Zaap ${activeObj.route.nearestZaap.name} [${activeObj.route.nearestZaap.x},${activeObj.route.nearestZaap.y}]`}
                      >
                        <img src={DOFUS_UI_ICONS.zaapPortal} alt="" style={{ width: 11, height: 11, objectFit: 'contain' }} />
                        Zaap
                      </button>
                    )}
                    {activeObj.coords.map((c, ci) => (
                      <CoordChip key={ci} x={c.x} y={c.y} label={c.label} onTravel={onTravel} compact />
                    ))}
                    {activeImgs.length > 0 && (
                      <button
                        type="button"
                        className={`dofus-btn ${hintOpen ? 'dofus-btn-primary' : ''}`}
                        style={{
                          padding: '3px 7px',
                          fontSize: 9.5,
                          gap: 3.5,
                          background: hintOpen ? undefined : 'rgba(56,189,248,0.1)',
                          borderColor: hintOpen ? undefined : 'rgba(56,189,248,0.38)',
                          color: hintOpen ? undefined : '#7dd3fc',
                        }}
                        title="Ouvrir la bulle flottante avec la capture d'écran"
                        onClick={() => openHintBubbleForObj(activeObj, 0)}
                      >
                        <Eye size={10.5} />
                        Indice{activeImgs.length > 1 ? ` (${activeImgs.length})` : ''}
                      </button>
                    )}
                    <button
                      type="button"
                      className={`dofus-btn ${activeObjDone ? '' : 'dofus-btn-emerald'}`}
                      style={{ width: '100%', padding: '7.5px 10px', fontSize: 11.5, fontWeight: 800, marginTop: 2 }}
                      onClick={() => {
                        if (allStepsDone && !isQuestDone) {
                          handleValidateWholeQuest();
                        } else {
                          toggleObjective(activeObj, safeObjIdx, true);
                        }
                      }}
                    >
                      <Check size={14} />
                      {allStepsDone && !isQuestDone
                        ? hasNextQuestInSeries
                          ? 'Terminer → Quête suivante'
                          : 'Terminer la quête'
                        : activeObjDone
                          ? 'Étape validée (décocher)'
                          : safeObjIdx < walkthrough.objectives.length - 1
                            ? 'Valider → Étape suivante'
                            : 'Valider dernière étape'}
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        ) : (
          loading && (
            <div className="dodex-skeleton" style={{ height: 68, borderRadius: 9 }} />
          )
        )}
        {renderFloatingBubble()}
      </div>
    );
  }

  // =========================================================================
  // HUD MODE (Clean Game-Native Step Card + Unified Action Dock + Calm Timeline)
  // =========================================================================
  if (mode === 'hud') {
    const missingPrereqs = walkthrough.prerequisites.filter(
      (p) => !p.id || !profile.completedQuestIds.includes(p.id)
    );

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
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
                  onClick={() => setPreferRawDofusDb((v) => !v)}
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
                    background: !preferRawDofusDb ? 'rgba(56,189,248,0.14)' : 'rgba(255,255,255,0.05)',
                    border: !preferRawDofusDb ? '1px solid rgba(56,189,248,0.36)' : '1px solid rgba(255,255,255,0.1)',
                    color: !preferRawDofusDb ? '#7dd3fc' : 'var(--kg-text-muted)',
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

        {/* Clickable Missing Prerequisites */}
        {missingPrereqs.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
            {missingPrereqs.slice(0, 4).map((p, idx) => (
              <button
                key={idx}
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

        {/* RPG ACTIVE STEP HERO CARD */}
        {activeObj && (
          <div className="hud-step-focus-card" style={{ padding: '10px 11px', display: 'flex', flexDirection: 'column', gap: 8 }}>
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

              <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                <button
                  type="button"
                  className="dofus-btn"
                  style={{
                    width: 28,
                    height: 26,
                    padding: 0,
                    opacity: safeObjIdx <= 0 ? 0.35 : 1,
                    borderColor: safeObjIdx <= 0 ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.18)',
                  }}
                  disabled={safeObjIdx <= 0}
                  onClick={() => setFocusedObjIdx((i) => Math.max(0, i - 1))}
                  title="Étape précédente"
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  className="dofus-btn"
                  style={{
                    width: 28,
                    height: 26,
                    padding: 0,
                    opacity: safeObjIdx >= walkthrough.objectives.length - 1 ? 0.35 : 1,
                    borderColor:
                      safeObjIdx >= walkthrough.objectives.length - 1 ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.18)',
                  }}
                  disabled={safeObjIdx >= walkthrough.objectives.length - 1}
                  onClick={() => setFocusedObjIdx((i) => Math.min(walkthrough.objectives.length - 1, i + 1))}
                  title="Étape suivante"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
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
                {activeObj.title}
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
                      <span>{tip.text}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* UNIFIED BOTTOM ACTION DOCK: Coords + Zaap + Floating Indice Bubble (Top) | Big Clear Step Navigation Bar (Bottom) */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                paddingTop: 6,
                borderTop: '1px solid rgba(255,255,255,0.07)',
              }}
            >
              {(activeObj.coords.length > 0 || getObjImages(activeObj).length > 0) && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                  {activeObj.route && !activeObj.route.preferWalkFromPrev && activeObj.route.zaapDistance > 0 && (
                    <button
                      type="button"
                      className="dofus-btn"
                      style={{ padding: '4px 8px', fontSize: 10.5, gap: 4 }}
                      onClick={() =>
                        onTravel(
                          activeObj.route!.nearestZaap.x,
                          activeObj.route!.nearestZaap.y,
                          `Zaap ${activeObj.route!.nearestZaap.name}`
                        )
                      }
                      title={`Zaap ${activeObj.route.nearestZaap.name} (${activeObj.route.zaapDistance} maps)`}
                    >
                      <img src={DOFUS_UI_ICONS.zaapPortal} alt="" style={{ width: 12, height: 12, objectFit: 'contain' }} />
                      Zaap
                    </button>
                  )}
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
                          background: open ? undefined : 'rgba(56,189,248,0.1)',
                          borderColor: open ? undefined : 'rgba(56,189,248,0.4)',
                          color: open ? undefined : '#7dd3fc',
                        }}
                        title="Ouvrir la bulle flottante avec la capture d'écran de cette étape"
                        onClick={() => openHintBubbleForObj(activeObj, 0)}
                      >
                        <Eye size={12} />
                        Indice{imgs.length > 1 ? ` (${imgs.length})` : ''}
                      </button>
                    );
                  })()}
                </div>
              )}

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
                  title="Revenir à l'étape précédente"
                >
                  <ChevronLeft size={14} /> Préc.
                </button>

                <button
                  type="button"
                  className={`dofus-btn ${activeObjDone ? '' : 'dofus-btn-emerald'}`}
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
                        ? 'Valider → Suivante'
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
                  title="Passer à l'étape suivante sans valider"
                >
                  Suiv. <ChevronRight size={14} />
                </button>
              </div>
            </div>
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
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: focused ? 700 : 500,
                          color: focused ? '#fff' : '#cbd5e1',
                          textDecoration: done ? 'line-through' : 'none',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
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
                            background: 'rgba(56,189,248,0.12)',
                            color: '#7dd3fc',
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
  // FULL MODE (Rich Interactive Step-by-Step Walkthrough inside Guides / Drawer)
  // =========================================================================
  const links = buildVerifiedGuideLinks(walkthrough.name, walkthrough.questId, walkthrough.dplnSlug);

  return (
    <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Progress + Quick Actions Strip */}
      <div className="guide-tools"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
          padding: '8px 10px',
          borderRadius: 10,
          background: 'rgba(0,0,0,0.34)',
          border: '1px solid rgba(255,255,255,0.06)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 160 }}>
          <img src={DOFUS_UI_ICONS.questsScroll} alt="" style={{ width: 18, height: 18, objectFit: 'contain' }} />
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, fontWeight: 700, marginBottom: 3 }}>
              <span style={{ color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                Guide Pas-à-Pas{' '}
                {walkthrough.source === 'dpln'
                  ? `· DPLN Complet (${walkthrough.dplnTotalImages || 0} images)`
                  : walkthrough.source === 'fused'
                    ? '· DofusDB Live + Pro'
                    : walkthrough.source === 'live'
                      ? '· DofusDB Live'
                      : ''}
                {loadingDpln && <span style={{ color: '#7dd3fc', fontWeight: 600 }}>· Chargement DPLN…</span>}
              </span>
              <span className="tabular-nums" style={{ color: allStepsDone ? '#34d399' : 'var(--kg-accent)' }}>
                {stats.done}/{stats.total} étapes ({stats.pct}%)
              </span>
            </div>
            <div className="dofus-progress-track" style={{ height: 4 }}>
              <div className="dofus-progress-fill" style={{ width: `${stats.pct}%` }} />
            </div>
          </div>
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
              {!preferRawDofusDb ? 'Guide DPLN' : 'Voir Guide DPLN'}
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
              {sentCart ? 'Ajouté au Panier' : `+ Panier HDV (${walkthrough.prepItems.length})`}
            </button>
          )}
          {onAskAi && (
            <button
              type="button"
              className="dofus-btn"
              style={{ padding: '4px 9px', fontSize: 10.5 }}
              onClick={() =>
                onAskAi(`Guide tactique détaillé et astuces pour la quête "${walkthrough.name}" (#${walkthrough.questId}).`)
              }
            >
              <Sparkles size={11} style={{ color: 'var(--kg-accent)' }} />
              Astuce IA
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

      {/* Prep Items & Prerequisites Row */}
      {(walkthrough.prepItems.length > 0 || walkthrough.prerequisites.length > 0) && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
          {walkthrough.prepItems.length > 0 && (
            <div
              style={{
                padding: '8px 10px',
                borderRadius: 9,
                background: 'rgba(251, 191, 36, 0.06)',
                border: '1px solid rgba(251, 191, 36, 0.22)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10.5, fontWeight: 800, color: '#fde68a', marginBottom: 6 }}>
                <img src={DOFUS_UI_ICONS.hdvBourse} alt="" style={{ width: 14, height: 14, objectFit: 'contain' }} />
                Objets à préparer avant de partir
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
                padding: '8px 10px',
                borderRadius: 9,
                background: 'color-mix(in srgb, var(--kg-accent) 7%, transparent)',
                border: '1px solid color-mix(in srgb, var(--kg-accent) 24%, transparent)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10.5, fontWeight: 800, color: 'var(--kg-highlight, #f8f9fd)', marginBottom: 6 }}>
                <AlertTriangle size={12} />
                Prérequis de la quête
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {walkthrough.prerequisites.map((p, idx) => {
                  const pDone = Boolean(p.id && profile.completedQuestIds.includes(p.id));
                  return (
                    <button
                      key={idx}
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
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Step-by-Step Interactive Timeline */}
      {loading && walkthrough.objectives.length === 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          <div className="dodex-skeleton" style={{ height: 64, borderRadius: 9 }} />
          <div className="dodex-skeleton" style={{ height: 64, borderRadius: 9 }} />
        </div>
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
                        {obj.title}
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
                              <span>{tip.text}</span>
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
                        {obj.route && !obj.route.preferWalkFromPrev && obj.route.zaapDistance > 0 && (
                          <button
                            type="button"
                            className="dofus-btn"
                            style={{ padding: '4px 8px', fontSize: 10.5, gap: 4 }}
                            onClick={() =>
                              onTravel(
                                obj.route!.nearestZaap.x,
                                obj.route!.nearestZaap.y,
                                `Zaap ${obj.route!.nearestZaap.name}`
                              )
                            }
                            title={`Aller au Zaap ${obj.route.nearestZaap.name}`}
                          >
                            <img src={DOFUS_UI_ICONS.zaapPortal} alt="" style={{ width: 12, height: 12, objectFit: 'contain' }} />
                            Zaap
                          </button>
                        )}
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
                              background: hintOpen ? undefined : 'rgba(56,189,248,0.1)',
                              borderColor: hintOpen ? undefined : 'rgba(56,189,248,0.4)',
                              color: hintOpen ? undefined : '#7dd3fc',
                            }}
                            title="Ouvrir la bulle flottante avec la capture d'écran"
                            onClick={() => openHintBubbleForObj(obj, 0)}
                          >
                            <Eye size={12} />
                            Indice{imgs.length > 1 ? ` (${imgs.length})` : ''}
                          </button>
                        )}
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
                      className="dofus-btn dofus-btn-emerald guide-next"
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
