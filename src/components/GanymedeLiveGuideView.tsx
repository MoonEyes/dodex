import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ExternalLink, Search, Users, Zap } from 'lucide-react';
import { Check, CheckCircle2, ChevronLeft, ChevronRight, Circle, Compass, Loader2, Navigation, PanelRight, ShoppingBag, Sparkles } from './DofusGlyphs';
import { ActiveGuideFocus, CharacterProfile } from '../types/dofus';
import {
  fetchGanymedeCatalog,
  fetchGanymedeGuide,
  GanymedeCatalogFilter,
  GanymedeGuideDetail,
  GanymedeGuideProgressEntry,
  GanymedeGuideSummary,
  ganymedeProgressKey,
  ganymedeWebUrl,
  getGanymedeGuideProgress,
  loadGanymedeProgress,
  saveGanymedeGuideProgress,
  summarizeGanymedeStep,
} from '../services/ganymede';
import { findNearestZaap } from '../data/zaaps';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import { addItemsToShoppingList } from '../services/shoppingList';
import { ganymedePosition, ganymedeQuestIds, questsEndedBy } from '../utils/ganymedeGuide';
import { markClipboardSelfWrite } from '../hooks/useSmartClipboard';
import { CoordChip } from './CoordChip';
import { GanymedeRichContent } from './GanymedeRichContent';
import { HintBubbleOverlay } from './HintBubbleOverlay';
import './GanymedeGuide.css';

interface GanymedeCatalogBrowserProps {
  profile: CharacterProfile;
  activeGuideId?: number;
  onOpenGuide: (guide: GanymedeGuideSummary, startInHud?: boolean) => void;
  onOpenExternal?: (url: string) => void;
}

function cleanGanymedeDescription(raw: string): string {
  return (raw || '')
    .replace(/<br\s*\/?>/gi, ' · ')
    .replace(/<\/?[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export const GanymedeCatalogBrowser: React.FC<GanymedeCatalogBrowserProps> = ({
  profile,
  activeGuideId,
  onOpenGuide,
  onOpenExternal,
}) => {
  const [filter, setFilter] = useState<GanymedeCatalogFilter>('gp');
  const [guides, setGuides] = useState<GanymedeGuideSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [progressMap, setProgressMap] = useState(() => loadGanymedeProgress(profile.id));

  useEffect(() => {
    setProgressMap(loadGanymedeProgress(profile.id));
    const onProgress = () => setProgressMap(loadGanymedeProgress(profile.id));
    window.addEventListener('dodex:gany-progress', onProgress);
    return () => window.removeEventListener('dodex:gany-progress', onProgress);
  }, [profile.id]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    fetchGanymedeCatalog(filter)
      .then((list) => {
        if (alive) setGuides(list);
      })
      .catch(() => {
        if (alive) {
          setGuides([]);
          setError('Impossible de joindre ganymede-app.com pour le moment.');
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [filter]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return guides;
    return guides.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        (g.description || '').toLowerCase().includes(q) ||
        (g.user?.name || '').toLowerCase().includes(q)
    );
  }, [guides, query]);

  return (
    <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Hero Banner */}
      <div
        className="dofus-panel-accent"
        style={{
          padding: '13px 15px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 240, flex: 1 }}>
          <img
            src={DOFUS_UI_ICONS.guidesDofus}
            alt=""
            style={{ width: 34, height: 34, objectFit: 'contain', flexShrink: 0 }}
          />
          <div>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: 'var(--kg-accent)' }}>
              Guides Officiels Live · Ganymède Dofus 3
            </div>
            <div style={{ fontSize: 15, fontWeight: 800, color: '#fff', marginTop: 1 }}>
              GP0 → GP89 : Routes 100 % optimisées sans aller-retour
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--kg-text-muted)', marginTop: 2 }}>
              Synchronisés en direct depuis <strong style={{ color: '#e2e8f0' }}>ganymede-app.com</strong> (cache 0 ms), avec cases à cocher, sauts inter-guides, Zaaps &amp; HUD Compact.
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="dofus-btn dofus-btn-accent"
            onClick={() =>
              onOpenGuide({
                id: 2747,
                name: '[GP0] Guide complet Ganymède (NEW)',
                description: 'Route principale 1 → 200',
                status: 'gp',
                lang: 'fr',
                order: 1,
                game_type: 'dofus',
              })
            }
          >
            <Sparkles size={13} /> Lancer [GP0] Guide complet
          </button>
          <button
            type="button"
            className="dofus-btn"
            onClick={() =>
              onOpenGuide({
                id: 2,
                name: '[GP1] Incarnam Astrub',
                description: 'Incarnam & Astrub 100 %',
                status: 'gp',
                lang: 'fr',
                order: 2,
                game_type: 'dofus',
              })
            }
          >
            [GP1] Incarnam &amp; Astrub
          </button>
        </div>
      </div>

      {/* Filters & Search */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div className="gany-view-switch" role="tablist" aria-label="Catégories de guides Ganymède">
          <button type="button" aria-pressed={filter === 'gp'} onClick={() => setFilter('gp')}>
            <Compass size={12} /> Officiels GP
          </button>
          <button type="button" aria-pressed={filter === 'certified'} onClick={() => setFilter('certified')}>
            <Sparkles size={12} /> Certifiés
          </button>
          <button type="button" aria-pressed={filter === 'public'} onClick={() => setFilter('public')}>
            <Users size={12} /> Communauté
          </button>
        </div>

        <div style={{ position: 'relative', flex: 1, minWidth: 200, maxWidth: 340 }}>
          <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--kg-text-muted)' }} />
          <input
            type="text"
            className="dofus-input"
            style={{ paddingLeft: 30, fontSize: 12 }}
            placeholder="Rechercher GP1, Frigost, Ocre, Huz…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Catalog Grid */}
      {loading ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 36, color: 'var(--kg-text-muted)', fontSize: 12 }}>
          <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> Chargement des guides Ganymède…
        </div>
      ) : error ? (
        <div className="dofus-panel" style={{ padding: 20, textAlign: 'center', color: '#fca5a5', fontSize: 12 }}>
          {error}
        </div>
      ) : (
        <div className="gany-catalog-grid">
          {filtered.slice(0, 120).map((g) => {
            const prog = progressMap[String(g.id)];
            const isCurrent = activeGuideId === g.id;
            const iconSrc = g.node_image || DOFUS_UI_ICONS.guidesDofus;
            return (
              <div
                key={g.id}
                className="gany-catalog-card"
                style={{
                  borderColor: isCurrent ? 'color-mix(in srgb, var(--kg-accent) 58%, transparent)' : undefined,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 9 }}>
                  <img
                    src={iconSrc}
                    alt=""
                    loading="lazy"
                    style={{
                      width: 30,
                      height: 30,
                      objectFit: 'contain',
                      borderRadius: 8,
                      background: 'rgba(0,0,0,0.45)',
                      padding: 3,
                      border: '1px solid rgba(255,255,255,0.08)',
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 800, color: '#fff', lineHeight: 1.3 }}>
                      {g.name}
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--kg-text-dim)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span>Par {g.user?.name || 'Ganymède'}</span>
                      {prog && (prog.currentStepIndex > 0 || prog.doneStepIds.length > 0) && (
                        <span style={{ color: '#6ee7b7', fontWeight: 700 }}>
                          · Étape {prog.currentStepIndex + 1} ({prog.doneStepIds.length} ✓)
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {g.description && (
                  <p
                    style={{
                      margin: 0,
                      fontSize: 11,
                      color: 'var(--kg-text-muted)',
                      lineHeight: 1.4,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {cleanGanymedeDescription(g.description)}
                  </p>
                )}

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 'auto', paddingTop: 2 }}>
                  <button
                    type="button"
                    className="dofus-btn dofus-btn-primary"
                    style={{ flex: 1, justifyContent: 'center', padding: '5px 10px', fontSize: 11 }}
                    onClick={() => onOpenGuide(g, false)}
                  >
                    {prog && prog.currentStepIndex > 0 ? `Reprendre (Ét. ${prog.currentStepIndex + 1})` : 'Ouvrir le guide'}
                  </button>
                  <button
                    type="button"
                    className="dofus-btn"
                    style={{ padding: '5px 8px', fontSize: 11 }}
                    title="Suivre ce guide Ganymède directement dans le HUD Compact"
                    onClick={() => onOpenGuide(g, true)}
                  >
                    <PanelRight size={12} /> HUD
                  </button>
                  {onOpenExternal && (
                    <button
                      type="button"
                      className="dofus-btn-icon"
                      style={{ width: 28, height: 28 }}
                      title="Voir sur ganymede-app.com"
                      onClick={() => onOpenExternal(ganymedeWebUrl(g.id))}
                    >
                      <ExternalLink size={12} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div style={{ fontSize: 10.5, color: 'var(--kg-text-dim)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
        <span>{filtered.length} guide{filtered.length > 1 ? 's' : ''} affiché{filtered.length > 1 ? 's' : ''} · Progression sauvegardée par personnage.</span>
        <span>Contenu communautaire &amp; officiel fourni par ganymede-app.com</span>
      </div>
    </div>
  );
};

interface GanymedeLivePlayerProps {
  guideId: number;
  profile: CharacterProfile;
  mode: 'full' | 'hud' | 'micro';
  autoChainTravel?: boolean;
  onChangeGuideFocus: (focus: ActiveGuideFocus) => void;
  onTravel: (x: number, y: number, label?: string) => void;
  onOpenLiveQuest?: (questId: number) => void;
  onSetQuestsCompleted?: (questIds: number[], completed: boolean) => void;
  onFollowInHud?: (focus: ActiveGuideFocus) => void;
  onOpenExternal?: (url: string) => void;
  onBrowseCatalog?: () => void;
}

export const GanymedeLivePlayer: React.FC<GanymedeLivePlayerProps> = ({
  guideId,
  profile,
  mode,
  autoChainTravel = false,
  onChangeGuideFocus,
  onTravel,
  onOpenLiveQuest,
  onSetQuestsCompleted,
  onFollowInHud,
  onOpenExternal,
  onBrowseCatalog,
}) => {
  const [guide, setGuide] = useState<GanymedeGuideDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [stepSearch, setStepSearch] = useState('');
  const [stepInput, setStepInput] = useState('');
  const [historyStack, setHistoryStack] = useState<Array<{ guideId: number; guideName: string; stepIndex: number }>>([]);
  const [fullAutoChain, setFullAutoChain] = useState(() => localStorage.getItem('dodex_hud_autochain') === '1');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [lightboxImg, setLightboxImg] = useState<{ url: string; alt?: string } | null>(null);

  const [progress, setProgress] = useState<GanymedeGuideProgressEntry>(() =>
    getGanymedeGuideProgress(profile.id, guideId)
  );

  const effectiveAutoChain = mode === 'full' ? fullAutoChain : autoChainTravel;

  // Sync progress across windows (Main <-> HUD)
  useEffect(() => {
    setProgress(getGanymedeGuideProgress(profile.id, guideId));
    const sync = () => setProgress(getGanymedeGuideProgress(profile.id, guideId));
    const onStorage = (e: StorageEvent) => {
      if (e.key === ganymedeProgressKey(profile.id)) sync();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('dodex:gany-progress', sync);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('dodex:gany-progress', sync);
    };
  }, [profile.id, guideId]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    fetchGanymedeGuide(guideId)
      .then((detail) => {
        if (!alive) return;
        setGuide(detail);
      })
      .catch(() => {
        if (alive) {
          setGuide(null);
          setError('Impossible de charger ce guide Ganymède.');
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [guideId, attempt]);

  const totalSteps = guide?.steps.length || 0;
  const safeIdx = totalSteps > 0 ? Math.min(Math.max(0, progress.currentStepIndex), totalSteps - 1) : 0;
  const activeStep = guide?.steps[safeIdx] || null;
  const doneSet = useMemo(() => new Set(progress.doneStepIds), [progress.doneStepIds]);
  const isStepDone = activeStep ? doneSet.has(activeStep.id) : false;
  // Une étape retirée du guide depuis ne compte plus : sinon la barre peut dépasser 100 %.
  const doneCount = useMemo(() => guide?.steps.filter((s) => doneSet.has(s.id)).length || 0, [guide, doneSet]);
  const pct = totalSteps > 0 ? Math.round((doneCount / totalSteps) * 100) : 0;
  const questIds = useMemo(() => ganymedeQuestIds(guide?.steps || []), [guide]);

  useEffect(() => {
    setStepInput(String(safeIdx + 1));
  }, [safeIdx]);

  const flashNote = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 2000);
  }, []);

  const goToStep = useCallback(
    (nextIdx: number, triggerAutoTravel = false) => {
      if (!guide || guide.steps.length === 0) return;
      const clamped = Math.min(Math.max(0, nextIdx), guide.steps.length - 1);
      const updated = saveGanymedeGuideProgress(profile.id, guideId, (prev) => ({
        ...prev,
        currentStepIndex: clamped,
      }));
      setProgress(updated);
      if (triggerAutoTravel) {
        const target = ganymedePosition(guide.steps[clamped]);
        if (target) onTravel(target.x, target.y, target.world);
      }
    },
    [guide, guideId, profile.id, onTravel]
  );

  const toggleStepAndAdvance = useCallback(
    (advance: boolean) => {
      if (!guide || !activeStep) return;
      const alreadyDone = doneSet.has(activeStep.id);
      const nextIdx = advance && !alreadyDone && safeIdx < guide.steps.length - 1 ? safeIdx + 1 : safeIdx;
      const updated = saveGanymedeGuideProgress(profile.id, guideId, (prev) => {
        const exists = prev.doneStepIds.includes(activeStep.id);
        return {
          ...prev,
          currentStepIndex: nextIdx,
          doneStepIds: exists
            ? prev.doneStepIds.filter((id) => id !== activeStep.id)
            : [...prev.doneStepIds, activeStep.id],
        };
      });
      setProgress(updated);
      // La quête terminée par l'étape suit la case ; décocher l'étape la rouvre,
      // sauf si une autre étape validée la termine aussi.
      let ended = questsEndedBy(activeStep, questIds);
      if (alreadyDone && ended.length > 0) {
        const still = new Set(
          guide.steps
            .filter((s) => s.id !== activeStep.id && doneSet.has(s.id))
            .flatMap((s) => questsEndedBy(s, questIds))
        );
        ended = ended.filter((id) => !still.has(id));
      }
      if (ended.length > 0) onSetQuestsCompleted?.(ended, !alreadyDone);
      if (advance && !alreadyDone && nextIdx !== safeIdx && effectiveAutoChain) {
        const next = ganymedePosition(guide.steps[nextIdx]);
        if (next) onTravel(next.x, next.y, next.world);
      }
    },
    [guide, activeStep, doneSet, questIds, safeIdx, profile.id, guideId, effectiveAutoChain, onTravel, onSetQuestsCompleted]
  );

  const handleToggleTask = useCallback(
    (taskKey: string) => {
      const updated = saveGanymedeGuideProgress(profile.id, guideId, (prev) => {
        const exists = prev.checkedTasks.includes(taskKey);
        return {
          ...prev,
          checkedTasks: exists
            ? prev.checkedTasks.filter((k) => k !== taskKey)
            : [...prev.checkedTasks, taskKey],
        };
      });
      setProgress(updated);
    },
    [profile.id, guideId]
  );

  const handleJumpGuideStep = useCallback(
    (targetGuideId: number, stepNumber: number, targetGuideName?: string, label?: string) => {
      const targetIdx = Math.max(0, stepNumber - 1);
      if (!targetGuideId || targetGuideId === guideId) {
        goToStep(targetIdx, false);
        return;
      }
      if (guide) {
        setHistoryStack((prev) => [
          ...prev.slice(-8),
          { guideId: guide.id, guideName: guide.name, stepIndex: safeIdx },
        ]);
      }
      // L'étape visée s'écrit dans la progression, une seule fois : rangée avec le guide affiché,
      // elle ramenait à ce saut à chaque redémarrage. Un lien vers « le guide », sans étape citée,
      // reprend là où on s'était arrêté.
      if (targetIdx > 0 || /[ée]tape/i.test(label || '')) {
        saveGanymedeGuideProgress(profile.id, targetGuideId, (prev) => ({ ...prev, currentStepIndex: targetIdx }));
      }
      onChangeGuideFocus({
        kind: 'ganymede',
        guideId: targetGuideId,
        guideName: targetGuideName || `Guide #${targetGuideId}`,
      });
    },
    [profile.id, guide, guideId, safeIdx, goToStep, onChangeGuideFocus]
  );

  const handlePopHistory = () => {
    const last = historyStack[historyStack.length - 1];
    if (!last) return;
    setHistoryStack((prev) => prev.slice(0, -1));
    saveGanymedeGuideProgress(profile.id, last.guideId, (prev) => ({ ...prev, currentStepIndex: last.stepIndex }));
    onChangeGuideFocus({ kind: 'ganymede', guideId: last.guideId, guideName: last.guideName });
  };

  const handleClickItemTag = useCallback(
    (name: string, dofusdbId?: number, iconUrl?: string) => {
      addItemsToShoppingList(
        profile.id,
        [{ itemId: dofusdbId, name, qty: 1, iconUrl }],
        guide ? `Ganymède : ${guide.name}` : 'Guide Ganymède'
      );
      markClipboardSelfWrite(name);
      window.krosmoAPI?.copyText(name);
      flashNote(`+ Panier HDV & copié : ${name}`);
    },
    [profile.id, guide, flashNote]
  );

  const handleCopy = useCallback(
    (text: string) => {
      markClipboardSelfWrite(text);
      window.krosmoAPI?.copyText(text);
      flashNote(`Copié : ${text}`);
    },
    [flashNote]
  );

  // Global HUD shortcuts (Alt+← / Alt+→ / Alt+V / Alt+T)
  const shortcutRef = useRef<(action: 'prev' | 'next' | 'validate' | 'copy' | 'hint') => void>();
  shortcutRef.current = (action) => {
    if (loading || !guide || !activeStep) return;
    if (action === 'prev') goToStep(safeIdx - 1, false);
    else if (action === 'next') goToStep(safeIdx + 1, false);
    else if (action === 'validate') toggleStepAndAdvance(true);
    else if (action === 'copy') {
      const here = ganymedePosition(activeStep);
      if (here) handleCopy(`/travel ${here.x} ${here.y}`);
      else flashNote('Pas de position pour cette étape');
    }
  };
  useEffect(() => {
    if (mode === 'full') return;
    return window.krosmoAPI?.onHudShortcut?.((a) => shortcutRef.current?.(a));
  }, [mode]);

  // Keyboard navigation in Full mode
  useEffect(() => {
    if (mode !== 'full') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowLeft' && safeIdx > 0) {
        e.preventDefault();
        goToStep(safeIdx - 1, false);
      } else if (e.key === 'ArrowRight' && safeIdx < totalSteps - 1) {
        e.preventDefault();
        goToStep(safeIdx + 1, false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, safeIdx, totalSteps, goToStep]);

  const position = useMemo(() => ganymedePosition(activeStep), [activeStep]);
  const nearestZaapInfo = useMemo(
    () => (position?.mainWorld ? findNearestZaap(position.x, position.y) : null),
    [position]
  );

  const filteredSteps = useMemo(() => {
    if (!guide) return [];
    const q = stepSearch.trim().toLowerCase();
    return guide.steps
      .map((st, idx) => ({ st, idx, summary: summarizeGanymedeStep(st, idx) }))
      .filter(({ st, idx, summary }) => {
        if (!q) return true;
        return (
          String(idx + 1) === q ||
          summary.toLowerCase().includes(q) ||
          `[${st.pos_x},${st.pos_y}]`.includes(q)
        );
      });
  }, [guide, stepSearch]);

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 32, color: 'var(--kg-text-muted)', fontSize: 12 }}>
        <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> Chargement du guide Ganymède…
      </div>
    );
  }

  if (error || !guide || !activeStep) {
    return (
      <div className="dofus-panel" style={{ padding: 18, textAlign: 'center', fontSize: 12, color: '#fca5a5' }}>
        {error || 'Guide introuvable.'}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
          <button type="button" className="dofus-btn" onClick={() => setAttempt((n) => n + 1)}>
            Réessayer
          </button>
          {historyStack.length > 0 && (
            <button type="button" className="dofus-btn" onClick={handlePopHistory}>
              <ArrowLeft size={12} /> Retour : {historyStack[historyStack.length - 1].guideName}
            </button>
          )}
          {onBrowseCatalog && (
            <button type="button" className="dofus-btn" onClick={onBrowseCatalog}>
              Tous les guides
            </button>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // HUD / MICRO MODE (Ultra-clean native Ganymède Overlay!)
  // =========================================================================
  if (mode === 'hud' || mode === 'micro') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 7, position: 'relative' }}>
        {historyStack.length > 0 && (
          <button type="button" className="dofus-btn" style={{ padding: '3px 8px', fontSize: 10, alignSelf: 'flex-start' }} onClick={handlePopHistory}>
            <ArrowLeft size={11} /> Retour : {historyStack[historyStack.length - 1].guideName}
          </button>
        )}

        {/* Compact GPS + Step Counter */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 6,
            flexWrap: 'wrap',
            padding: '5px 8px',
            borderRadius: 9,
            background: 'rgba(0,0,0,0.42)',
            border: '1px solid rgba(255,255,255,0.07)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
            <span className="tabular-nums" style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--kg-accent)' }}>
              Ét. {safeIdx + 1}/{totalSteps}
            </span>
            {position && (
              <span style={{ fontSize: 9.5, color: 'var(--kg-text-muted)' }}>· {position.world}</span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {position && (
              <CoordChip x={position.x} y={position.y} onTravel={onTravel} showZaap={position.mainWorld} compact />
            )}
            {nearestZaapInfo && nearestZaapInfo.distance > 0 && (
              <button
                type="button"
                className="dofus-btn"
                style={{ padding: '2px 6px', fontSize: 9.5, gap: 3 }}
                title={`Zaap ${nearestZaapInfo.zaap.name} [${nearestZaapInfo.zaap.x},${nearestZaapInfo.zaap.y}] (${nearestZaapInfo.distance} maps)`}
                onClick={() => onTravel(nearestZaapInfo.zaap.x, nearestZaapInfo.zaap.y, `Zaap ${nearestZaapInfo.zaap.name}`)}
              >
                <img src={DOFUS_UI_ICONS.zaapPortal} alt="" style={{ width: 11, height: 11 }} />
                {nearestZaapInfo.zaap.name}
              </button>
            )}
          </div>
        </div>

        {/* Step progress bar */}
        <div className="dofus-progress-track" style={{ height: 3 }}>
          <div className="dofus-progress-fill" style={{ width: `${Math.round(((safeIdx + 1) / totalSteps) * 100)}%` }} />
        </div>

        {/* Rich Ganymède Body */}
        <div
          style={{
            padding: '10px 11px',
            borderRadius: 11,
            background:
              'radial-gradient(ellipse 80% 50% at 15% 0%, color-mix(in srgb, var(--kg-accent) 9%, transparent), transparent 65%), rgba(255,255,255,0.024)',
            border: '1px solid color-mix(in srgb, var(--kg-accent) 22%, rgba(255,255,255,0.075))',
            maxHeight: mode === 'micro' ? 130 : 320,
            overflowY: 'auto',
          }}
        >
          <GanymedeRichContent
            html={activeStep.web_text}
            stepId={activeStep.id}
            checkedTasks={progress.checkedTasks}
            compact
            onToggleTask={handleToggleTask}
            onTravel={onTravel}
            onJumpGuideStep={handleJumpGuideStep}
            questIds={questIds}
            onCopy={handleCopy}
            onOpenQuest={onOpenLiveQuest}
            onClickItemTag={handleClickItemTag}
            onOpenImage={(url, alt) => setLightboxImg({ url, alt })}
          />
        </div>

        {/* Clickable Next-Step Preview ("À suivre") inside HUD */}
        {mode !== 'micro' && safeIdx < totalSteps - 1 && guide.steps[safeIdx + 1] && (
          <button
            type="button"
            className="gany-upcoming-row"
            style={{ width: '100%', textAlign: 'left', padding: '5px 8px' }}
            onClick={() => goToStep(safeIdx + 1, false)}
            title="Aller à l'étape suivante"
          >
            <span style={{ fontSize: 10, color: 'var(--kg-text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <strong style={{ color: 'var(--kg-accent)', marginRight: 5, textTransform: 'uppercase', letterSpacing: '0.06em', fontSize: 9 }}>
                À suivre
              </strong>
              {summarizeGanymedeStep(guide.steps[safeIdx + 1], safeIdx + 1)}
            </span>
            {ganymedePosition(guide.steps[safeIdx + 1]) && (
              <span className="font-mono-coord" style={{ fontSize: 9.5, color: 'var(--kg-accent)', flexShrink: 0 }}>
                [{guide.steps[safeIdx + 1].pos_x},{guide.steps[safeIdx + 1].pos_y}]
              </span>
            )}
          </button>
        )}

        {toastMsg && (
          <div style={{ fontSize: 10, color: '#6ee7b7', fontWeight: 700, textAlign: 'center' }}>{toastMsg}</div>
        )}

        {/* Sticky HUD Nav Footer */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <button
            type="button"
            className="dofus-btn"
            style={{ padding: '6px 9px' }}
            disabled={safeIdx <= 0}
            onClick={() => goToStep(safeIdx - 1, false)}
            title="Étape précédente (Alt+←)"
          >
            <ChevronLeft size={14} />
          </button>
          <button
            type="button"
            className={`dofus-btn ${isStepDone ? 'dofus-btn-emerald' : 'dofus-btn-accent'}`}
            style={{ flex: 1, justifyContent: 'center', padding: '6.5px 10px', fontSize: 11.5, fontWeight: 800 }}
            onClick={() => toggleStepAndAdvance(true)}
            title="Valider & passer à l'étape suivante (Alt+V)"
          >
            <Check size={13} />
            {isStepDone ? 'Validée (décocher)' : safeIdx < totalSteps - 1 ? 'Valider & Suivant' : 'Terminer le guide'}
          </button>
          <button
            type="button"
            className="dofus-btn"
            style={{ padding: '6px 9px' }}
            disabled={safeIdx >= totalSteps - 1}
            onClick={() => goToStep(safeIdx + 1, false)}
            title="Étape suivante (Alt+→)"
          >
            <ChevronRight size={14} />
          </button>
        </div>

        {lightboxImg && (
          <HintBubbleOverlay
            images={[lightboxImg]}
            initialIndex={0}
            title={guide.name}
            coords={position ? [{ x: position.x, y: position.y }] : []}
            onTravel={onTravel}
            onClose={() => setLightboxImg(null)}
          />
        )}
      </div>
    );
  }

  // =========================================================================
  // FULL MODE (2-Column Ganymède Cockpit inside Guides & Quêtes)
  // =========================================================================
  return (
    <div className="guides-cockpit-grid anim-fade-up">
      {/* LEFT: STEP INDEX & SEARCH */}
      <div className="dofus-panel guides-chain-sticky" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <span style={{ fontSize: 11, fontWeight: 800, color: '#fff' }}>
            Étapes ({doneCount}/{totalSteps})
          </span>
          <span className="tabular-nums" style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--kg-accent)' }}>
            {pct}%
          </span>
        </div>

        <div className="dofus-progress-track" style={{ height: 4 }}>
          <div className="dofus-progress-fill shimmer-bar" style={{ width: `${pct}%` }} />
        </div>

        <div style={{ position: 'relative' }}>
          <Search size={12} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--kg-text-muted)' }} />
          <input
            type="text"
            className="dofus-input"
            style={{ padding: '4px 8px 4px 26px', fontSize: 11 }}
            placeholder="Chercher étape, PNJ, [x,y]…"
            value={stepSearch}
            onChange={(e) => setStepSearch(e.target.value)}
          />
        </div>

        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 3 }}>
          {filteredSteps.map(({ st, idx, summary }) => {
            const done = doneSet.has(st.id);
            const current = idx === safeIdx;
            return (
              <div
                key={st.id}
                className="guide-row"
                data-current={current}
                onClick={() => goToStep(idx, false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                  flexShrink: 0,
                  padding: '6px 8px',
                  borderRadius: 8,
                  cursor: 'pointer',
                  background: current
                    ? 'color-mix(in srgb, var(--kg-accent) 18%, rgba(0,0,0,0.45))'
                    : 'rgba(255,255,255,0.025)',
                  border: current
                    ? '1px solid color-mix(in srgb, var(--kg-accent) 48%, transparent)'
                    : '1px solid transparent',
                  opacity: done && !current ? 0.52 : 1,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: 1 }}>
                  <span style={{ color: done ? '#34d399' : 'var(--kg-text-dim)', display: 'flex', flexShrink: 0 }}>
                    {done ? <CheckCircle2 size={13} /> : <Circle size={13} />}
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: current ? 700 : 500,
                      color: current ? '#fff' : 'var(--kg-text)',
                      textDecoration: done ? 'line-through' : 'none',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <strong style={{ color: 'var(--kg-text-dim)', marginRight: 4 }}>{idx + 1}.</strong>
                    {summary}
                  </span>
                </div>
                {ganymedePosition(st) && (
                  <span className="font-mono-coord" style={{ fontSize: 9.5, color: 'var(--kg-accent)', flexShrink: 0 }}>
                    [{st.pos_x},{st.pos_y}]
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* RIGHT: NATIVE GANYMÈDE FOCUS STEP READER */}
      <div className="dofus-panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 11 }}>
        {/* Guide Title & Top Actions */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <img
              src={guide.node_image || DOFUS_UI_ICONS.guidesDofus}
              alt=""
              style={{ width: 30, height: 30, objectFit: 'contain', flexShrink: 0 }}
            />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--kg-accent)' }}>
                Ganymède Officiel · Par {guide.user?.name || 'Ganymède'}
              </div>
              <h3 className="font-dofus" style={{ fontSize: 17, fontWeight: 800, color: '#fff', marginTop: 1 }}>
                {guide.name}
              </h3>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {historyStack.length > 0 && (
              <button type="button" className="dofus-btn" style={{ padding: '4px 9px', fontSize: 11 }} onClick={handlePopHistory}>
                <ArrowLeft size={12} /> Retour : {historyStack[historyStack.length - 1].guideName}
              </button>
            )}
            {onBrowseCatalog && (
              <button type="button" className="dofus-btn" style={{ padding: '4px 9px', fontSize: 11 }} onClick={onBrowseCatalog}>
                Tous les GP
              </button>
            )}
            {onFollowInHud && (
              <button
                type="button"
                className="dofus-btn dofus-btn-primary"
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() =>
                  onFollowInHud({
                    kind: 'ganymede',
                    guideId: guide.id,
                    guideName: guide.name,
                  })
                }
              >
                <PanelRight size={12} /> HUD Compact
              </button>
            )}
            {onOpenExternal && (
              <button
                type="button"
                className="dofus-btn"
                style={{ padding: '4px 8px', fontSize: 11 }}
                onClick={() => onOpenExternal(ganymedeWebUrl(guide.id))}
                title="Ouvrir sur ganymede-app.com"
              >
                <ExternalLink size={11} /> Ganymède
              </button>
            )}
          </div>
        </div>

        {/* HERO STEP CARD */}
        <article key={activeStep.id} className="gany-card step-enter">
          {/* Step Header + Jump input + Auto-travel */}
          <div className="gany-card-head">
            <div className="gany-step-badge">
              <button
                type="button"
                className={`gany-step-num ${isStepDone ? 'done' : ''}`}
                style={{ border: 'none', cursor: 'pointer' }}
                onClick={() => toggleStepAndAdvance(false)}
                title={isStepDone ? 'Décocher cette étape' : 'Valider cette étape'}
              >
                {isStepDone ? <Check size={14} /> : safeIdx + 1}
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const num = parseInt(stepInput, 10);
                  if (!Number.isNaN(num)) goToStep(num - 1, false);
                }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--kg-text-muted)', fontWeight: 700 }}
              >
                <span>Étape</span>
                <input
                  type="text"
                  value={stepInput}
                  onChange={(e) => setStepInput(e.target.value.replace(/[^0-9]/g, ''))}
                  onBlur={() => {
                    const num = parseInt(stepInput, 10);
                    if (!Number.isNaN(num)) goToStep(num - 1, false);
                    else setStepInput(String(safeIdx + 1));
                  }}
                  className="dofus-input tabular-nums"
                  style={{ width: 48, padding: '2px 6px', textAlign: 'center', fontSize: 11.5, fontWeight: 800, height: 24 }}
                />
                <span>/ {totalSteps}</span>
              </form>

              {position && (
                <span className="dofus-badge" style={{ fontSize: 10.5 }}>
                  <Navigation size={10} /> {position.world}
                </span>
              )}
            </div>

            <button
              type="button"
              className="gany-toggle-pill"
              aria-pressed={fullAutoChain}
              onClick={() => {
                setFullAutoChain((v) => {
                  const next = !v;
                  localStorage.setItem('dodex_hud_autochain', next ? '1' : '0');
                  return next;
                });
              }}
              title="Envoyer automatiquement le /travel de l'étape suivante après validation"
            >
              <span className="gany-toggle-track">
                <span className="gany-toggle-knob" />
              </span>
              <Zap size={11} />
              <span>Auto-travel suivant</span>
            </button>
          </div>

          {/* GPS & Nearest Zaap Bar */}
          {position && (
            <div className="gany-gps-strip">
              <CoordChip x={position.x} y={position.y} label={position.world} onTravel={onTravel} showZaap={position.mainWorld} />
              {nearestZaapInfo && (
                nearestZaapInfo.distance === 0 ? (
                  <span className="gany-walk-pill">
                    <img src={DOFUS_UI_ICONS.zaapPortal} alt="" style={{ width: 13, height: 13 }} />
                    Sur le Zaap {nearestZaapInfo.zaap.name}
                  </span>
                ) : (
                  <button
                    type="button"
                    className="gany-zaap-btn"
                    onClick={() =>
                      onTravel(nearestZaapInfo.zaap.x, nearestZaapInfo.zaap.y, `Zaap ${nearestZaapInfo.zaap.name}`)
                    }
                  >
                    <img src={DOFUS_UI_ICONS.zaapPortal} alt="" style={{ width: 14, height: 14 }} />
                    Zaap {nearestZaapInfo.zaap.name}
                    <span className="font-mono-coord" style={{ opacity: 0.85 }}>
                      [{nearestZaapInfo.zaap.x},{nearestZaapInfo.zaap.y}]
                    </span>
                    <span style={{ fontSize: 10, opacity: 0.78 }}>
                      · {nearestZaapInfo.distance} map{nearestZaapInfo.distance > 1 ? 's' : ''}
                    </span>
                  </button>
                )
              )}
            </div>
          )}

          {/* NATIVE RICH GANYMÈDE CONTENT */}
          <GanymedeRichContent
            html={activeStep.web_text}
            stepId={activeStep.id}
            checkedTasks={progress.checkedTasks}
            onToggleTask={handleToggleTask}
            onTravel={onTravel}
            onJumpGuideStep={handleJumpGuideStep}
            questIds={questIds}
            onCopy={handleCopy}
            onOpenQuest={onOpenLiveQuest}
            onClickItemTag={handleClickItemTag}
            onOpenImage={(url, alt) => setLightboxImg({ url, alt })}
          />

          {toastMsg && (
            <div style={{ fontSize: 11, color: '#6ee7b7', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <ShoppingBag size={12} /> {toastMsg}
            </div>
          )}

          {/* STICKY FOOTER CONTROLS */}
          <div className="gany-footer">
            <button
              type="button"
              className="dofus-btn"
              style={{ minHeight: 42, padding: '0 14px', fontWeight: 700 }}
              disabled={safeIdx <= 0}
              onClick={() => goToStep(safeIdx - 1, false)}
              title="Étape précédente (←)"
            >
              <ChevronLeft size={16} /> Précédent
            </button>

            <button
              type="button"
              className={`dofus-btn gany-main-cta ${isStepDone ? 'dofus-btn-emerald' : 'dofus-btn-accent'}`}
              onClick={() => toggleStepAndAdvance(true)}
            >
              {isStepDone ? <CheckCircle2 size={16} /> : <Check size={16} />}
              {isStepDone
                ? 'Étape validée (décocher)'
                : safeIdx < totalSteps - 1
                  ? 'Valider & Étape suivante'
                  : 'Terminer le guide'}
              {!isStepDone && safeIdx < totalSteps - 1 && <ChevronRight size={16} />}
            </button>

            <button
              type="button"
              className="dofus-btn"
              style={{ minHeight: 42, padding: '0 14px', fontWeight: 700 }}
              disabled={safeIdx >= totalSteps - 1}
              onClick={() => goToStep(safeIdx + 1, false)}
              title="Étape suivante sans valider (→)"
            >
              Suivant <ChevronRight size={16} />
            </button>
          </div>
        </article>

        {/* UPCOMING STEPS PREVIEW ("À SUIVRE") — fills viewport cleanly & speeds up planning */}
        {safeIdx < totalSteps - 1 && (
          <div className="gany-upcoming">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 2px 2px' }}>
              <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--kg-accent)' }}>
                À suivre · Prochaines étapes
              </span>
              <span className="tabular-nums" style={{ fontSize: 10, color: 'var(--kg-text-dim)' }}>
                {totalSteps - 1 - safeIdx} restante{totalSteps - 1 - safeIdx > 1 ? 's' : ''}
              </span>
            </div>
            {guide.steps.slice(safeIdx + 1, safeIdx + 4).map((nextSt, offset) => {
              const targetIdx = safeIdx + 1 + offset;
              const nextDone = doneSet.has(nextSt.id);
              return (
                <button
                  key={nextSt.id}
                  type="button"
                  className="gany-upcoming-row"
                  style={{ width: '100%', textAlign: 'left', opacity: nextDone ? 0.55 : 1 }}
                  onClick={() => goToStep(targetIdx, false)}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minWidth: 0, flex: 1 }}>
                    <span
                      className="tabular-nums"
                      style={{
                        fontSize: 10,
                        fontWeight: 800,
                        color: nextDone ? '#34d399' : 'var(--kg-accent)',
                        background: 'rgba(255,255,255,0.05)',
                        padding: '1px 6px',
                        borderRadius: 6,
                        flexShrink: 0,
                      }}
                    >
                      #{targetIdx + 1}
                    </span>
                    <span
                      style={{
                        fontSize: 11.5,
                        color: 'var(--kg-text)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {summarizeGanymedeStep(nextSt, targetIdx)}
                    </span>
                  </span>
                  {ganymedePosition(nextSt) && (
                    <span className="font-mono-coord" style={{ fontSize: 10, color: 'var(--kg-accent)', flexShrink: 0 }}>
                      [{nextSt.pos_x},{nextSt.pos_y}]
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* COMPACT KEYBOARD SHORTCUT HINT BAR */}
        <div className="gany-kbd-bar">
          <span>
            <kbd>←</kbd> <kbd>→</kbd> Changer d&apos;étape · Cliquer une coordonnée copie et envoie <code>/travel</code>
          </span>
          <span className="tabular-nums" style={{ color: 'var(--kg-text-muted)', fontWeight: 700 }}>
            Progression : {doneCount}/{totalSteps} ({pct}%)
          </span>
        </div>
      </div>

      {lightboxImg && (
        <HintBubbleOverlay
          images={[lightboxImg]}
          initialIndex={0}
          title={`${guide.name} — Étape ${safeIdx + 1}`}
          coords={position ? [{ x: position.x, y: position.y }] : []}
          onTravel={onTravel}
          onClose={() => setLightboxImg(null)}
        />
      )}
    </div>
  );
};
