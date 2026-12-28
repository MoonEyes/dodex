import React, { useEffect } from 'react';
import { Eye, Lightbulb, List, MessageSquare, Sparkles as LucideSparkles, Zap } from 'lucide-react';
import { Check, CheckCircle2, ChevronLeft, ChevronRight, Compass, Navigation, ShoppingBag, Swords } from './DofusGlyphs';
import { DplnHintImage } from '../types/dofus';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import { ACTION_META, UnifiedQuestWalkthrough, WalkthroughObjectiveNode } from '../services/questGuideEngine';
import { CoordChip } from './CoordChip';
import { RichInlineText } from './StepText';
import { splitStep } from '../utils/splitStep';
import './GanymedeGuide.css';

interface GanymedeStepCardProps {
  walkthrough: UnifiedQuestWalkthrough;
  activeObj: WalkthroughObjectiveNode;
  safeObjIdx: number;
  completedStepIds: string[];
  isQuestDone: boolean;
  allStepsDone: boolean;
  stats: { done: number; total: number; pct: number; firstPendingIndex: number };
  autoChainTravel: boolean;
  onToggleAutoChain: () => void;
  onSelectIndex: (idx: number) => void;
  onToggleObjective: (obj: WalkthroughObjectiveNode, idx: number, advance: boolean) => void;
  onValidateWholeQuest: () => void;
  hasNextQuestInSeries: boolean;
  onTravel: (x: number, y: number, label?: string) => void;
  getObjImages: (obj: WalkthroughObjectiveNode) => DplnHintImage[];
  onOpenHintBubble: (obj: WalkthroughObjectiveNode, startIdx: number) => void;
  onAddStepItemsToCart: (obj: WalkthroughObjectiveNode) => void;
  stepCartAdded: boolean;
  onSwitchToList: () => void;
}

export const GanymedeStepCard: React.FC<GanymedeStepCardProps> = ({
  walkthrough,
  activeObj,
  safeObjIdx,
  completedStepIds,
  isQuestDone,
  allStepsDone,
  stats,
  autoChainTravel,
  onToggleAutoChain,
  onSelectIndex,
  onToggleObjective,
  onValidateWholeQuest,
  hasNextQuestInSeries,
  onTravel,
  getObjImages,
  onOpenHintBubble,
  onAddStepItemsToCart,
  stepCartAdded,
  onSwitchToList,
}) => {
  const total = walkthrough.objectives.length;
  const activeDone =
    completedStepIds.includes(activeObj.stepKey) ||
    Boolean(activeObj.parentStepKey && completedStepIds.includes(activeObj.parentStepKey));
  const actionMeta = ACTION_META[activeObj.actionKind];
  const hintImages = getObjImages(activeObj);

  const [showContextNote, setShowContextNote] = React.useState(false);

  // Reset collapsed context note when moving to another step
  useEffect(() => {
    setShowContextNote(false);
  }, [activeObj.stepKey]);

  // Separate guidance tips cleanly by role (avoid duplicating route or dialogue already in the title!)
  const titleLower = activeObj.title.toLowerCase();
  const dialogTips = activeObj.guidanceTips.filter((t) => {
    if (t.tone !== 'dialog') return false;
    const quoted = t.text.match(/«([^»]+)»/)?.[1]?.trim().toLowerCase();
    return !(quoted && titleLower.includes(quoted));
  });
  const combatTips = activeObj.guidanceTips.filter((t) => t.tone === 'combat');
  const prepTips = activeObj.guidanceTips.filter((t) => t.tone === 'prep');
  const noteTips = activeObj.guidanceTips.filter((t) => t.tone === 'tip');
  const fallbackRouteTips = !activeObj.route
    ? activeObj.guidanceTips.filter((t) => t.tone === 'route')
    : [];

  // Keyboard navigation in Focus Mode (← / → / Enter) when not typing inside an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target as HTMLElement | null)?.isContentEditable) {
        return;
      }
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowLeft') {
        if (safeObjIdx > 0) {
          e.preventDefault();
          onSelectIndex(safeObjIdx - 1);
        }
      } else if (e.key === 'ArrowRight') {
        if (safeObjIdx < total - 1) {
          e.preventDefault();
          onSelectIndex(safeObjIdx + 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [safeObjIdx, total, onSelectIndex]);

  const upcomingSteps = walkthrough.objectives
    .map((obj, idx) => ({ obj, idx }))
    .slice(safeObjIdx + 1, safeObjIdx + 4);

  const isLastStep = safeObjIdx === total - 1;
  const finishReady = (allStepsDone || (isLastStep && !activeDone && stats.done === total - 1)) && !isQuestDone;

  return (
    <div className="gany-shell">
      {/* SEGMENTED INTERACTIVE STEPPER */}
      <div className="gany-stepper">
        <div className="gany-stepper-head">
          <span style={{ color: 'var(--kg-text-muted)', fontWeight: 700 }}>
            Étape <strong style={{ color: '#fff' }}>{safeObjIdx + 1}</strong> / {total}
            {activeObj.subAreaName ? (
              <span style={{ color: 'var(--kg-text-dim)', fontWeight: 600 }}> · {activeObj.subAreaName}</span>
            ) : null}
          </span>
          <span className="tabular-nums" style={{ fontWeight: 800, color: allStepsDone ? '#34d399' : 'var(--kg-accent)' }}>
            {stats.done}/{stats.total} validées ({stats.pct}%)
          </span>
        </div>

        <div className="gany-segments" role="tablist" aria-label="Étapes de la quête">
          {walkthrough.objectives.map((obj, idx) => {
            const done =
              completedStepIds.includes(obj.stepKey) ||
              Boolean(obj.parentStepKey && completedStepIds.includes(obj.parentStepKey));
            const active = idx === safeObjIdx;
            return (
              <button
                key={obj.stepKey}
                type="button"
                role="tab"
                aria-selected={active}
                className={`gany-seg ${active ? 'active' : done ? 'done' : ''}`}
                title={`Étape ${idx + 1} : ${splitStep(obj.title).head}`}
                onClick={() => onSelectIndex(idx)}
              />
            );
          })}
        </div>
      </div>

      {/* HERO FOCUS STEP CARD */}
      <article key={activeObj.stepKey} className="gany-card step-enter">
        {/* Card Header */}
        <div className="gany-card-head">
          <div className="gany-step-badge">
            <button
              type="button"
              className={`gany-step-num ${activeDone ? 'done' : ''}`}
              title={activeDone ? 'Décocher cette étape' : 'Valider cette étape'}
              onClick={() => onToggleObjective(activeObj, safeObjIdx, false)}
              style={{ border: 'none', cursor: 'pointer' }}
            >
              {activeDone ? <Check size={14} /> : safeObjIdx + 1}
            </button>

            <span
              className="gany-action-pill"
              style={{ ['--action-color' as string]: actionMeta.color }}
            >
              <img src={activeObj.actionIconUrl} alt="" />
              {actionMeta.label}
            </span>

            {activeObj.npcName && (
              <span className="dofus-badge" style={{ fontSize: 10.5 }}>
                PNJ · <strong style={{ color: '#fff' }}>{activeObj.npcName}</strong>
              </span>
            )}
          </div>

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 10.5,
              fontWeight: 700,
              color: autoChainTravel ? 'var(--kg-accent)' : 'var(--kg-text-muted)',
              cursor: 'pointer',
              padding: '3px 8px',
              borderRadius: 99,
              background: autoChainTravel
                ? 'color-mix(in srgb, var(--kg-accent) 14%, transparent)'
                : 'rgba(255,255,255,0.03)',
              border: autoChainTravel
                ? '1px solid color-mix(in srgb, var(--kg-accent) 40%, transparent)'
                : '1px solid rgba(255,255,255,0.07)',
            }}
            title="Envoie automatiquement le /travel de l'étape suivante dès que tu valides celle-ci"
          >
            <input
              type="checkbox"
              checked={autoChainTravel}
              onChange={onToggleAutoChain}
              style={{ accentColor: 'var(--kg-accent)' }}
            />
            <Zap size={11} /> Auto-travel suivant
          </label>
        </div>

        {/* BIG CRYSTAL-CLEAR INSTRUCTION */}
        <div className={`gany-instruction ${activeDone ? 'done' : ''}`}>
          <RichInlineText text={activeObj.title} onTravel={onTravel} />
        </div>

        {/* GPS & ZAAP ACTION STRIP */}
        {(activeObj.coords.length > 0 || activeObj.route || fallbackRouteTips.length > 0) && (
          <div className="gany-gps-strip">
            {activeObj.coords.map((c, ci) => (
              <CoordChip key={ci} x={c.x} y={c.y} label={c.label} onTravel={onTravel} />
            ))}

            {activeObj.route && (
              activeObj.route.fromPrevDistance === 0 ? (
                <span className="gany-walk-pill">
                  <Compass size={12} /> Même map — reste sur place
                </span>
              ) : activeObj.route.zaapDistance === 0 ? (
                <span className="gany-walk-pill">
                  <img src={DOFUS_UI_ICONS.zaapPortal} alt="" style={{ width: 13, height: 13, objectFit: 'contain' }} />
                  Sur le Zaap {activeObj.route.nearestZaap.name}
                </span>
              ) : activeObj.route.preferWalkFromPrev && activeObj.route.fromPrevDirection ? (
                <span className="gany-walk-pill">
                  <Navigation size={12} /> À pied : {activeObj.route.fromPrevDistance} map
                  {activeObj.route.fromPrevDistance! > 1 ? 's' : ''} ({activeObj.route.fromPrevDirection})
                </span>
              ) : (
                <button
                  type="button"
                  className="gany-zaap-btn"
                  title={`Voyager au Zaap ${activeObj.route.nearestZaap.name} [${activeObj.route.nearestZaap.x},${activeObj.route.nearestZaap.y}]`}
                  onClick={() =>
                    onTravel(
                      activeObj.route!.nearestZaap.x,
                      activeObj.route!.nearestZaap.y,
                      `Zaap ${activeObj.route!.nearestZaap.name}`
                    )
                  }
                >
                  <img src={DOFUS_UI_ICONS.zaapPortal} alt="" style={{ width: 14, height: 14, objectFit: 'contain' }} />
                  Zaap {activeObj.route.nearestZaap.name}
                  <span className="font-mono-coord" style={{ opacity: 0.85 }}>
                    [{activeObj.route.nearestZaap.x},{activeObj.route.nearestZaap.y}]
                  </span>
                  {activeObj.route.zaapDistance > 0 && (
                    <span style={{ fontSize: 10, opacity: 0.78 }}>
                      · {activeObj.route.zaapDistance} map{activeObj.route.zaapDistance > 1 ? 's' : ''}
                    </span>
                  )}
                </button>
              )
            )}

            {fallbackRouteTips.map((rt, i) => (
              <span key={i} style={{ fontSize: 11.5, color: 'var(--kg-text-muted)' }}>
                <RichInlineText text={rt.text} onTravel={onTravel} />
              </span>
            ))}
          </div>
        )}

        {/* ITEMS REQUIRED AT THIS SPECIFIC STEP */}
        {activeObj.items.length > 0 && (
          <div className="gany-callout gany-callout-prep" style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <ShoppingBag size={14} style={{ flexShrink: 0 }} />
              <strong style={{ fontSize: 11.5 }}>Objets à prévoir :</strong>
              {activeObj.items.map((it, i) => (
                <span key={i} className="dofus-badge dofus-badge-gold" style={{ gap: 4, fontSize: 11 }}>
                  {it.iconUrl && <img src={it.iconUrl} alt="" style={{ width: 14, height: 14, objectFit: 'contain' }} />}
                  <strong>{it.qty}×</strong> {it.name}
                </span>
              ))}
            </div>
            <button
              type="button"
              className={`dofus-btn ${stepCartAdded ? 'dofus-btn-emerald' : ''}`}
              style={{ padding: '3px 9px', fontSize: 10.5 }}
              onClick={() => onAddStepItemsToCart(activeObj)}
            >
              {stepCartAdded ? <Check size={11} /> : <ShoppingBag size={11} />}
              {stepCartAdded ? 'Ajouté au Panier' : '+ Panier HDV'}
            </button>
          </div>
        )}

        {/* STRUCTURED CALLOUTS (Dialogue / Combat / Notes) */}
        {(dialogTips.length > 0 || combatTips.length > 0 || prepTips.length > 0 || noteTips.length > 0) && (
          <div className="gany-callouts">
            {dialogTips.map((tip, i) => (
              <div key={`dlg-${i}`} className="gany-callout gany-callout-dialog">
                <MessageSquare size={14} style={{ flexShrink: 0, marginTop: 2, color: '#38bdf8' }} />
                <div>
                  <RichInlineText text={tip.text} onTravel={onTravel} />
                </div>
              </div>
            ))}

            {combatTips.map((tip, i) => (
              <div key={`cmb-${i}`} className="gany-callout gany-callout-combat">
                <Swords size={14} style={{ flexShrink: 0, marginTop: 2, color: '#f87171' }} />
                <div>
                  <RichInlineText text={tip.text} onTravel={onTravel} />
                </div>
              </div>
            ))}

            {prepTips.map((tip, i) => (
              <div key={`prp-${i}`} className="gany-callout gany-callout-prep">
                <ShoppingBag size={14} style={{ flexShrink: 0, marginTop: 2, color: '#fbbf24' }} />
                <div>
                  <RichInlineText text={tip.text} onTravel={onTravel} />
                </div>
              </div>
            ))}

            {noteTips.length > 0 && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowContextNote((v) => !v)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 9px',
                    borderRadius: 8,
                    border: '1px solid rgba(255,255,255,0.08)',
                    background: 'rgba(255,255,255,0.025)',
                    color: 'var(--kg-text-muted)',
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Lightbulb size={12} style={{ color: 'var(--kg-accent)' }} />
                  {showContextNote ? 'Masquer le détail / contexte' : 'Lire le détail / contexte de l’étape'}
                </button>
                {showContextNote && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 6 }}>
                    {noteTips.map((tip, i) => (
                      <div key={`not-${i}`} className="gany-callout gany-callout-note">
                        <Lightbulb size={13} style={{ flexShrink: 0, marginTop: 2, color: 'var(--kg-accent)' }} />
                        <div>
                          <RichInlineText text={tip.text} onTravel={onTravel} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* INLINE CLICKABLE SCREENSHOT HINTS */}
        {hintImages.length > 0 && (
          <div className="gany-hints-row">
            {hintImages.slice(0, 4).map((img, i) => (
              <button
                key={i}
                type="button"
                className="gany-hint-thumb"
                title="Ouvrir l'indice en bulle flottante"
                onClick={() => onOpenHintBubble(activeObj, i)}
              >
                <img src={img.url} alt={img.alt || `Indice ${i + 1}`} loading="lazy" />
                <Eye size={12} style={{ color: 'var(--kg-accent)' }} />
                <span>Indice {hintImages.length > 1 ? i + 1 : ''}</span>
              </button>
            ))}
          </div>
        )}

        {/* STICKY GANYMÈDE NAVIGATION FOOTER */}
        <div className="gany-footer">
          <button
            type="button"
            className="dofus-btn"
            style={{ minHeight: 42, padding: '0 13px', fontWeight: 700 }}
            disabled={safeObjIdx <= 0}
            onClick={() => onSelectIndex(safeObjIdx - 1)}
            title="Étape précédente (←)"
          >
            <ChevronLeft size={16} /> Précédent
          </button>

          <button
            type="button"
            className={`dofus-btn gany-main-cta ${activeDone && !finishReady ? 'dofus-btn-emerald' : 'dofus-btn-accent'}`}
            onClick={() => {
              if (allStepsDone && !isQuestDone) {
                onValidateWholeQuest();
              } else if (isLastStep && !activeDone) {
                onToggleObjective(activeObj, safeObjIdx, false);
                if (!isQuestDone && stats.done >= total - 1) {
                  onValidateWholeQuest();
                }
              } else {
                onToggleObjective(activeObj, safeObjIdx, true);
              }
            }}
          >
            {activeDone && !finishReady ? <CheckCircle2 size={16} /> : <Check size={16} />}
            {allStepsDone && !isQuestDone
              ? hasNextQuestInSeries
                ? 'Terminer → Quête suivante'
                : 'Terminer la quête'
              : activeDone
                ? 'Étape validée (décocher)'
                : isLastStep
                  ? hasNextQuestInSeries
                    ? 'Valider & Quête suivante'
                    : 'Valider & Terminer'
                  : 'Valider & Étape suivante'}
            {(!activeDone || finishReady) && <ChevronRight size={16} />}
          </button>

          <button
            type="button"
            className="dofus-btn"
            style={{ minHeight: 42, padding: '0 13px', fontWeight: 700 }}
            disabled={safeObjIdx >= total - 1}
            onClick={() => onSelectIndex(safeObjIdx + 1)}
            title="Étape suivante sans valider (→)"
          >
            Suivant <ChevronRight size={16} />
          </button>
        </div>
      </article>

      {/* COMPACT UPCOMING QUEUE (NEXT 3 STEPS) */}
      {upcomingSteps.length > 0 && (
        <div className="gany-upcoming">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 2 }}>
            <span style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--kg-text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <LucideSparkles size={11} style={{ color: 'var(--kg-accent)' }} /> Prochaines étapes
            </span>
            <button
              type="button"
              className="dofus-btn"
              style={{ padding: '2px 8px', fontSize: 10 }}
              onClick={onSwitchToList}
            >
              <List size={11} /> Voir les {total} étapes
            </button>
          </div>
          {upcomingSteps.map(({ obj, idx }) => {
            const done =
              completedStepIds.includes(obj.stepKey) ||
              Boolean(obj.parentStepKey && completedStepIds.includes(obj.parentStepKey));
            return (
              <div
                key={obj.stepKey}
                className="gany-upcoming-row"
                style={{ opacity: done ? 0.5 : 1 }}
                onClick={() => onSelectIndex(idx)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                  <span
                    className="tabular-nums"
                    style={{
                      fontSize: 10,
                      fontWeight: 800,
                      color: done ? '#34d399' : 'var(--kg-text-dim)',
                      width: 20,
                      textAlign: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {done ? '✓' : idx + 1}
                  </span>
                  <img src={obj.actionIconUrl} alt="" style={{ width: 15, height: 15, objectFit: 'contain', flexShrink: 0 }} />
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: '#e2e8f0',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      textDecoration: done ? 'line-through' : 'none',
                    }}
                  >
                    {splitStep(obj.title).head}
                  </span>
                </div>
                {obj.coords[0] && (
                  <CoordChip x={obj.coords[0].x} y={obj.coords[0].y} onTravel={onTravel} compact />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
