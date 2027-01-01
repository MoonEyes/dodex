import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Columns2, Search, X } from 'lucide-react';
import { ChevronLeft, ChevronRight, PanelRight, ShoppingBag } from './DofusGlyphs';
import { ActiveGuideFocus, CharacterProfile, CustomGuide, DofusRoadmap, LiveQuestSummary } from '../types/dofus';
import { DOFUS_UI_ICONS, getOfficialQuestCategoryIcon } from '../data/uiIcons';
import { DOFUS_ZAAPS } from '../data/zaaps';
import { fetchQuestsByCategory } from '../services/dofusdb';
import { buildSeriesQuestsFromRoadmap, sortCategoryQuests } from '../services/questGuideEngine';
import { useShoppingList } from '../services/shoppingList';
import { TreasureHuntView } from './TreasureHuntView';
import { ShoppingListPanel } from './ShoppingListPanel';
import { QuestStepGuidePanel } from './QuestStepGuidePanel';

export type SplitToolTab = 'hunt' | 'quest' | 'cart' | 'zaaps';

interface SplitSideDrawerProps {
  activeTool: SplitToolTab;
  onChangeTool: (tab: SplitToolTab) => void;
  onClose: () => void;
  profile: CharacterProfile;
  activeRoadmap: DofusRoadmap;
  guideFocus: ActiveGuideFocus;
  customGuides?: CustomGuide[];
  onChangeGuideFocus: (focus: ActiveGuideFocus) => void;
  onToggleQuest: (questId: number) => void;
  onToggleStep: (stepId: string) => void;
  onSetStepsCompleted: (stepIds: string[], completed: boolean) => void;
  onFollowInHud: (focus: ActiveGuideFocus) => void;
  onTravel: (x: number, y: number, label?: string) => void;
}

type CategorySeries = {
  categoryId: number;
  attempt: number;
  request: object;
  status: 'loading' | 'ready' | 'error';
  quests: LiveQuestSummary[];
};

export const SplitSideDrawer: React.FC<SplitSideDrawerProps> = ({
  activeTool,
  onChangeTool,
  onClose,
  profile,
  activeRoadmap,
  guideFocus,
  onChangeGuideFocus,
  onToggleQuest,
  onToggleStep,
  onSetStepsCompleted,
  onFollowInHud,
  onTravel,
}) => {
  const [zaapQuery, setZaapQuery] = useState('');
  const [categorySeries, setCategorySeries] = useState<CategorySeries | null>(null);
  const [categoryAttempt, setCategoryAttempt] = useState(0);
  const currentRequest = useRef<object | null>(null);
  const refreshRequest = useRef<{ categoryId: number; attempt: number } | null>(null);
  const toolBodyRef = useRef<HTMLDivElement>(null);
  const toolTabsRef = useRef<Partial<Record<SplitToolTab, HTMLButtonElement | null>>>({});
  const lastBodyFocus = useRef<Element | null>(null);
  const previousTool = useRef(activeTool);
  useLayoutEffect(() => {
    if (typeof document === 'undefined') return;
    const rememberFocus = (target: EventTarget | null) => {
      if (!(target instanceof Element) || target === document.body || target === document.documentElement) return;
      lastBodyFocus.current = toolBodyRef.current?.contains(target) ? target : null;
    };
    const onFocusIn = (event: FocusEvent) => rememberFocus(event.target);
    rememberFocus(document.activeElement);
    document.addEventListener('focusin', onFocusIn, true);
    return () => document.removeEventListener('focusin', onFocusIn, true);
  }, []);

  useLayoutEffect(() => {
    const changed = previousTool.current !== activeTool;
    previousTool.current = activeTool;
    if (!changed || typeof document === 'undefined') return;
    const former = lastBodyFocus.current;
    const active = document.activeElement;
    const focusLost = !active || active === document.body || active === document.documentElement || !active.isConnected;
    // Un changement piloté de panneau peut démonter le contrôle focalisé.
    // Ne jamais déplacer un focus encore valide, notamment sur un onglet ou hors du tiroir.
    if (former && !toolBodyRef.current?.contains(former) && focusLost) {
      toolTabsRef.current[activeTool]?.focus();
    }
    const current = document.activeElement;
    lastBodyFocus.current = current && toolBodyRef.current?.contains(current) ? current : null;
  }, [activeTool]);

  const categoryId = guideFocus.kind === 'category' ? guideFocus.categoryId : null;
  const { pendingCount: cartCount } = useShoppingList(profile.id);

  useLayoutEffect(() => {
    if (refreshRequest.current && (refreshRequest.current.categoryId !== categoryId ||
      refreshRequest.current.attempt !== categoryAttempt)) refreshRequest.current = null;
    if (categoryId === null) {
      currentRequest.current = null;
      setCategorySeries(null);
      return;
    }
    const request = {};
    currentRequest.current = request;
    const pending: CategorySeries = {
      categoryId, attempt: categoryAttempt, request, status: 'loading', quests: [],
    };
    setCategorySeries(pending);
    // Le jeton est invalidé au commit, avant qu'un ancien panneau puisse
    // agir sur la nouvelle catégorie. Une promesse non annulable peut
    // finir plus tard : seul son propriétaire courant peut publier.
    void Promise.resolve().then(async () => {
      if (currentRequest.current !== request) return;
      try {
        const refresh = refreshRequest.current?.categoryId === categoryId &&
          refreshRequest.current.attempt === categoryAttempt;
        if (refresh) refreshRequest.current = null;
        const list = await fetchQuestsByCategory(categoryId, refresh ? { refresh: true } : undefined);
        if (!Array.isArray(list) || list.some(q =>
          !q || q.categoryId !== categoryId || !Number.isSafeInteger(q.id) || q.id <= 0 || typeof q.name !== 'string')) {
          throw new Error('Catégorie de quêtes incohérente');
        }
        const quests = sortCategoryQuests(list);
        if (currentRequest.current === request) {
          setCategorySeries({ ...pending, status: 'ready', quests });
        }
      } catch {
        if (currentRequest.current === request) {
          setCategorySeries({ ...pending, status: 'error' });
        }
      }
    });
    return () => {
      if (currentRequest.current === request) currentRequest.current = null;
    };
  }, [categoryId, categoryAttempt]);

  // Le rendu lui-même refuse une réponse d'une autre catégorie ou d'une
  // tentative précédente : même avant l'effet, aucun ancien bouton.
  const currentSeries = categorySeries?.categoryId === categoryId && categorySeries.attempt === categoryAttempt
    ? categorySeries : null;
  const categoryStatus = currentSeries?.status ?? 'loading';

  const seriesMeta = useMemo(() => {
    if (guideFocus.kind === 'category') {
      return {
        name: guideFocus.categoryName,
        iconUrl: getOfficialQuestCategoryIcon(guideFocus.categoryName),
        quests: (currentSeries?.status === 'ready' ? currentSeries.quests : []).map((q) => ({
          questId: q.id,
          name: q.name,
          curatedQuest: undefined,
        })),
      };
    }
    const qs = buildSeriesQuestsFromRoadmap(activeRoadmap);
    return {
      name: activeRoadmap.name,
      iconUrl: activeRoadmap.iconUrl,
      quests: qs.map((q) => ({
        questId: q.questId,
        name: q.name,
        curatedQuest: q.curatedQuest,
      })),
    };
  }, [guideFocus, activeRoadmap, currentSeries]);

  const activeIdx = useMemo(() => {
    if (seriesMeta.quests.length === 0) return 0;
    const reqId = guideFocus.kind === 'roadmap' || guideFocus.kind === 'category' ? guideFocus.questId : undefined;
    if (reqId) {
      const idx = seriesMeta.quests.findIndex((q) => q.questId === reqId);
      if (idx >= 0) return idx;
    }
    const firstPending = seriesMeta.quests.findIndex((q) => !profile.completedQuestIds.includes(q.questId));
    return firstPending >= 0 ? firstPending : 0;
  }, [seriesMeta.quests, guideFocus, profile.completedQuestIds]);

  const activeQuest = seriesMeta.quests[activeIdx];
  // Protéger également les rappels qu'un enfant asynchrone aurait gardés
  // avant un changement de catégorie, de quête, d'outil ou de personnage.
  const focusIdentity = guideFocus.kind === 'roadmap' ? guideFocus.roadmapId
    : guideFocus.kind === 'custom' ? guideFocus.customGuideId : categoryId;
  const viewToken = useMemo(() => ({}), [
    guideFocus.kind, focusIdentity, categoryId, currentSeries?.request, categoryStatus,
    activeRoadmap.id, activeQuest?.questId, profile.id, activeTool,
  ]);
  const committedView = useRef<object | null>(null);
  useLayoutEffect(() => {
    committedView.current = viewToken;
    return () => {
      if (committedView.current === viewToken) committedView.current = null;
    };
  }, [viewToken]);
  const isCurrentView = () => committedView.current === viewToken;
  const retryCategory = () => {
    if (isCurrentView() && categoryId !== null && categoryStatus !== 'loading') {
      const attempt = categoryAttempt + 1;
      refreshRequest.current = { categoryId, attempt };
      setCategoryAttempt(attempt);
    }
  };

  const selectQuestAt = (idx: number) => {
    if (!isCurrentView()) return;
    const q = seriesMeta.quests[idx];
    if (!q) return;
    if (guideFocus.kind === 'category') {
      onChangeGuideFocus({
        kind: 'category',
        categoryId: guideFocus.categoryId,
        categoryName: guideFocus.categoryName,
        questId: q.questId,
      });
    } else {
      onChangeGuideFocus({
        kind: 'roadmap',
        roadmapId: activeRoadmap.id,
        questId: q.questId,
      });
    }
  };

  const filteredZaaps = useMemo(() => {
    const q = zaapQuery.trim().toLowerCase();
    if (!q) return DOFUS_ZAAPS;
    return DOFUS_ZAAPS.filter(
      (z) =>
        z.name.toLowerCase().includes(q) ||
        z.region.toLowerCase().includes(q) ||
        `${z.x},${z.y}`.includes(q)
    );
  }, [zaapQuery]);

  return (
    <aside className="dodex-split-dock">
      {/* Split Dock Header */}
      <div
        style={{
          padding: '9px 11px',
          borderBottom: '1px solid rgba(255,255,255,0.065)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Columns2 size={13} style={{ color: 'var(--kg-accent)' }} />
          <span style={{ fontSize: 11.5, fontWeight: 800, color: '#fff', letterSpacing: '0.02em' }}>
            Compagnon Latéral
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            className="dofus-btn-icon"
            style={{ width: 22, height: 22 }}
            onClick={() => { if (isCurrentView()) onFollowInHud(guideFocus); }}
            title="Détacher en HUD Compact (Alt+H)"
          >
            <PanelRight size={11} />
          </button>
          <button
            type="button"
            className="dofus-btn-icon"
            style={{ width: 22, height: 22 }}
            onClick={onClose}
            title="Fermer Split-View (Alt+S)"
          >
            <X size={12} />
          </button>
        </div>
      </div>

      {/* 4 Quick Tool Tabs */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: 3,
          padding: '6px 8px',
          borderBottom: '1px solid rgba(255,255,255,0.055)',
          background: 'rgba(0,0,0,0.28)',
        }}
      >
        {(
          [
            { id: 'quest' as SplitToolTab, label: 'Guide', img: DOFUS_UI_ICONS.guidesDofus },
            { id: 'hunt' as SplitToolTab, label: 'Chasse', img: DOFUS_UI_ICONS.treasureChest },
            { id: 'cart' as SplitToolTab, label: 'HDV', img: DOFUS_UI_ICONS.hdvBourse, badge: cartCount },
            { id: 'zaaps' as SplitToolTab, label: 'Zaaps', img: DOFUS_UI_ICONS.zaapPortal },
          ] as { id: SplitToolTab; label: string; img: string; badge?: number }[]
        ).map((t) => {
          const active = activeTool === t.id;
          return (
            <button
              key={t.id}
              ref={(el) => { toolTabsRef.current[t.id] = el; }}
              type="button"
              onClick={() => onChangeTool(t.id)}
              style={{
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                padding: '5px 4px',
                borderRadius: 7,
                fontSize: 10,
                fontWeight: 700,
                cursor: 'pointer',
                border: active
                  ? '1px solid color-mix(in srgb, var(--kg-accent) 48%, transparent)'
                  : '1px solid transparent',
                background: active ? 'color-mix(in srgb, var(--kg-accent) 18%, rgba(0,0,0,0.45))' : 'transparent',
                color: active ? '#fff' : 'var(--kg-text-muted)',
                transition: 'all 0.14s ease',
              }}
            >
              {t.img ? (
                <img src={t.img} alt="" style={{ width: 13, height: 13, objectFit: 'contain' }} />
              ) : (
                <ShoppingBag size={12} style={{ color: active ? 'var(--kg-accent)' : undefined }} />
              )}
              {t.label}
              {t.badge && t.badge > 0 ? (
                <span
                  className="tabular-nums"
                  style={{
                    fontSize: 8.5,
                    fontWeight: 800,
                    padding: '0.5px 4px',
                    borderRadius: 99,
                    background: 'var(--kg-accent)',
                    color: 'var(--kg-on-accent, #08080c)',
                    lineHeight: 1.2,
                  }}
                >
                  {t.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Scrollable Tool Body */}
      <div ref={toolBodyRef} style={{ flex: 1, overflowY: 'auto', padding: 10 }}>
        {activeTool === 'hunt' && <TreasureHuntView compact onTravel={onTravel} />}
        {activeTool === 'cart' && <ShoppingListPanel profileId={profile.id} compact onTravel={onTravel} />}

        {activeTool === 'quest' && guideFocus.kind === 'category' && !activeQuest && (
          <section className="dofus-panel-accent" style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: 7 }}>
            <strong>{guideFocus.categoryName}</strong>
            {categoryStatus === 'loading' && <p role="status">Chargement des quêtes…</p>}
            {categoryStatus === 'error' && (
              <>
                <p role="alert">Impossible de charger les quêtes de cette catégorie.</p>
                <button type="button" className="dofus-btn" onClick={retryCategory}>Réessayer</button>
              </>
            )}
            {categoryStatus === 'ready' && (
              <>
                {/* Le service peut rendre [] aussi après une panne ; ne
                    pas affirmer que la catégorie ne contient rien. */}
                <p role="status">Aucune quête reçue dans cette catégorie.</p>
                <button type="button" className="dofus-btn" onClick={retryCategory}>Réessayer</button>
              </>
            )}
          </section>
        )}

        {activeTool === 'quest' && activeQuest && (
          <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div
              className="dofus-panel-accent"
              style={{ padding: '8px 10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, flex: 1 }}>
                <img src={seriesMeta.iconUrl} alt="" style={{ width: 22, height: 22, objectFit: 'contain', flexShrink: 0 }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 9.5, color: 'var(--kg-accent)', fontWeight: 800 }}>
                    {seriesMeta.name} · {activeIdx + 1}/{seriesMeta.quests.length}
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {activeQuest.name}
                  </div>
                </div>
              </div>
              {seriesMeta.quests.length > 1 && (
                <div style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="dofus-btn-icon"
                    style={{ width: 20, height: 20 }}
                    disabled={activeIdx <= 0}
                    onClick={() => selectQuestAt(activeIdx - 1)}
                  >
                    <ChevronLeft size={11} />
                  </button>
                  <button
                    type="button"
                    className="dofus-btn-icon"
                    style={{ width: 20, height: 20 }}
                    disabled={activeIdx >= seriesMeta.quests.length - 1}
                    onClick={() => selectQuestAt(activeIdx + 1)}
                  >
                    <ChevronRight size={11} />
                  </button>
                </div>
              )}
            </div>

            <QuestStepGuidePanel
              questId={activeQuest.questId}
              profile={profile}
              curatedQuest={activeQuest.curatedQuest}
              mode="hud"
              onToggleStep={(stepId) => { if (isCurrentView()) onToggleStep(stepId); }}
              onSetStepsCompleted={(stepIds, completed) => {
                if (isCurrentView()) onSetStepsCompleted(stepIds, completed);
              }}
              onToggleQuest={(questId) => { if (isCurrentView()) onToggleQuest(questId); }}
              onTravel={(x, y, label) => { if (isCurrentView()) onTravel(x, y, label); }}
              hasNextQuestInSeries={activeIdx < seriesMeta.quests.length - 1}
              onNextQuestInSeries={() => selectQuestAt(activeIdx + 1)}
            />
          </div>
        )}

        {activeTool === 'zaaps' && (
          <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ position: 'relative' }}>
              <Search
                size={12}
                style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--kg-text-dim)' }}
              />
              <input
                type="text"
                className="dofus-input"
                style={{ paddingLeft: 28, paddingTop: 6, paddingBottom: 6, fontSize: 11.5 }}
                placeholder="Filtrer un Zaap..."
                value={zaapQuery}
                onChange={(e) => setZaapQuery(e.target.value)}
              />
            </div>

            {filteredZaaps.map((z) => (
              <button
                key={`${z.x},${z.y}`}
                type="button"
                onClick={() => onTravel(z.x, z.y, `Zaap ${z.name}`)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                  padding: '6px 9px',
                  borderRadius: 8,
                  border: '1px solid rgba(255,255,255,0.065)',
                  background: 'rgba(255,255,255,0.03)',
                  color: '#fff',
                  fontSize: 11,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  <strong>{z.name}</strong>{' '}
                  <span style={{ color: 'var(--kg-text-muted)', fontSize: 10 }}>({z.region})</span>
                </span>
                <span className="font-mono-coord" style={{ color: 'var(--kg-accent)', fontWeight: 700, fontSize: 10.5, flexShrink: 0 }}>
                  [{z.x},{z.y}]
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
