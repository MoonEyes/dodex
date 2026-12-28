import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Lightbulb, Search, Sparkles as LucideSparkles } from 'lucide-react';
import { CheckCircle2, ChevronLeft, ChevronRight, Circle, Loader2, PanelRight, Swords } from './DofusGlyphs';
import { ActiveGuideFocus, CharacterProfile, RoadmapQuest } from '../types/dofus';
import {
  buildTougliFlow,
  fetchTougliCatalog,
  fetchTougliGuide,
  loadTougliPicks,
  saveTougliPick,
  tougliQuestions,
  TougliFlowNode,
  TougliGuideDetail,
  TougliGuideSummary,
  tougliWebUrl,
} from '../services/tougli';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import { QuestStepGuidePanel } from './QuestStepGuidePanel';
import './GanymedeGuide.css';

interface TougliCatalogBrowserProps {
  profile: CharacterProfile;
  activeSlug?: string;
  onOpenGuide: (guide: TougliGuideSummary, startInHud?: boolean) => void;
  onOpenExternal?: (url: string) => void;
}

export const TougliCatalogBrowser: React.FC<TougliCatalogBrowserProps> = ({
  profile,
  activeSlug,
  onOpenGuide,
  onOpenExternal,
}) => {
  const [guides, setGuides] = useState<TougliGuideSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<string>('Tous');
  const [query, setQuery] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    fetchTougliCatalog()
      .then((list) => {
        if (alive) setGuides(list);
      })
      .catch(() => {
        if (alive) {
          setGuides([]);
          setError('Impossible de joindre api.tougli.barbofus.com pour le moment.');
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [reloadTick]);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const g of guides) {
      counts.set(g.categoryFr, (counts.get(g.categoryFr) || 0) + 1);
    }
    return [['Tous', guides.length] as const, ...Array.from(counts.entries())];
  }, [guides]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return guides.filter((g) => {
      if (category !== 'Tous' && g.categoryFr !== category) return false;
      if (q && !g.title.toLowerCase().includes(q) && !g.categoryFr.toLowerCase().includes(q) && !g.url.includes(q)) {
        return false;
      }
      return true;
    });
  }, [guides, category, query]);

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
            src={DOFUS_UI_ICONS.dofusEmeraude}
            alt=""
            style={{ width: 34, height: 34, objectFit: 'contain', flexShrink: 0 }}
          />
          <div>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: 'var(--kg-accent)' }}>
              Guides Live · Tougli / Barbofus Dofus 3.8
            </div>
            <div style={{ fontSize: 15, fontWeight: 800, color: '#fff', marginTop: 1 }}>
              {guides.length || 90} Guides optimisés (dont La Source 3.8, Fusions &amp; 100 % Zones)
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--kg-text-muted)', marginTop: 2 }}>
              Synchronisés depuis <strong style={{ color: '#e2e8f0' }}>tougli.barbofus.com</strong> avec filtres de classe automatiques, gains Kamas et lecteur pas-à-pas Focus.
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {guides.find((g) => g.url === 'dofus-argente') && (
            <button
              type="button"
              className="dofus-btn dofus-btn-accent"
              onClick={() => onOpenGuide(guides.find((g) => g.url === 'dofus-argente')!)}
            >
              <LucideSparkles size={13} /> Dofus Argenté
            </button>
          )}
          {guides.find((g) => g.url === 'la-source') && (
            <button
              type="button"
              className="dofus-btn"
              onClick={() => onOpenGuide(guides.find((g) => g.url === 'la-source')!)}
            >
              La Source (3.8)
            </button>
          )}
        </div>
      </div>

      {/* Category Chips + Search */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
          {categories.map(([catName, count]) => {
            const active = category === catName;
            return (
              <button
                key={catName}
                type="button"
                className={`dofus-btn ${active ? 'dofus-btn-primary' : ''}`}
                style={{ padding: '4px 9px', fontSize: 11 }}
                onClick={() => setCategory(catName)}
              >
                {catName} <span style={{ opacity: 0.72, fontSize: 10 }}>({count})</span>
              </button>
            );
          })}
        </div>

        <div style={{ position: 'relative', minWidth: 200, flex: '0 1 280px' }}>
          <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--kg-text-muted)' }} />
          <input
            type="text"
            className="dofus-input"
            style={{ paddingLeft: 30, fontSize: 12 }}
            placeholder="Rechercher La Source, Glaces, 100%…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Grid */}
      {loading ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 36, color: 'var(--kg-text-muted)', fontSize: 12 }}>
          <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> Chargement du catalogue Tougli…
        </div>
      ) : error ? (
        <div
          className="dofus-panel"
          style={{
            padding: 24,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 10,
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: 12.5, fontWeight: 700, color: '#fca5a5' }}>{error}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="dofus-btn dofus-btn-primary"
              onClick={() => setReloadTick((n) => n + 1)}
            >
              Réessayer
            </button>
            {onOpenExternal && (
              <button
                type="button"
                className="dofus-btn"
                onClick={() => onOpenExternal('https://tougli.barbofus.com')}
              >
                <ExternalLink size={12} /> Ouvrir Tougli
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="gany-catalog-grid">
          {filtered.map((g) => {
            const totalQ = g.allQuestIds.length;
            const doneQ = g.allQuestIds.filter((id) => profile.completedQuestIds.includes(id)).length;
            const pct = totalQ > 0 ? Math.round((doneQ / totalQ) * 100) : 0;
            const totalKamas = g.kamasGainQuest + g.kamasGainAch;
            const isCurrent = activeSlug === g.url;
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
                    src={g.imageUrl || DOFUS_UI_ICONS.guidesDofus}
                    alt=""
                    loading="lazy"
                    style={{
                      width: 34,
                      height: 34,
                      objectFit: 'contain',
                      borderRadius: 9,
                      background: 'rgba(0,0,0,0.45)',
                      padding: 3,
                      border: '1px solid rgba(255,255,255,0.08)',
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 12.8, fontWeight: 800, color: '#fff', lineHeight: 1.3 }}>
                      {g.title}
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--kg-text-dim)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span>{g.categoryFr}</span>
                      <span>· Niv. {g.optimalLevel}</span>
                      {totalKamas > 0 && (
                        <span style={{ color: '#fde68a', fontWeight: 700 }}>
                          · ~{Math.round(totalKamas / 1000).toLocaleString('fr-FR')}k K
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {totalQ > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--kg-text-muted)' }}>
                      <span>{doneQ}/{totalQ} quêtes</span>
                      <span className="tabular-nums" style={{ color: pct === 100 ? '#34d399' : 'var(--kg-accent)', fontWeight: 700 }}>
                        {pct}%
                      </span>
                    </div>
                    <div className="dofus-progress-track" style={{ height: 3 }}>
                      <div className="dofus-progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 'auto', paddingTop: 2 }}>
                  <button
                    type="button"
                    className="dofus-btn dofus-btn-primary"
                    style={{ flex: 1, justifyContent: 'center', padding: '5px 10px', fontSize: 11 }}
                    onClick={() => onOpenGuide(g, false)}
                  >
                    {doneQ > 0 && doneQ < totalQ ? 'Reprendre' : 'Ouvrir le guide'}
                  </button>
                  <button
                    type="button"
                    className="dofus-btn"
                    style={{ padding: '5px 8px', fontSize: 11 }}
                    title="Suivre ce guide Tougli en HUD Compact"
                    onClick={() => onOpenGuide(g, true)}
                  >
                    <PanelRight size={12} /> HUD
                  </button>
                  {onOpenExternal && (
                    <button
                      type="button"
                      className="dofus-btn-icon"
                      style={{ width: 28, height: 28 }}
                      title="Voir sur tougli.barbofus.com"
                      onClick={() => onOpenExternal(tougliWebUrl(g.url))}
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
        <span>{filtered.length} guide{filtered.length > 1 ? 's' : ''} · Choix de classe adaptés automatiquement à ton personnage.</span>
        <span>Données &amp; routes fournies par tougli.barbofus.com</span>
      </div>
    </div>
  );
};

/** Alignement, métier, ordre : une réponse vaut pour tous les guides du personnage. */
const TougliQuestions: React.FC<{
  detail: TougliGuideDetail;
  picks: Record<string, string>;
  /** Dans le HUD, une question disparaît une fois répondue. */
  compact?: boolean;
  onPick: (id: string, value: string) => void;
}> = ({ detail, picks, compact, onPick }) => {
  const questions = useMemo(() => tougliQuestions(detail), [detail]).filter((q) => !compact || !picks[q.id]);
  if (!questions.length) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, padding: '6px 8px', borderRadius: 8, background: 'rgba(0,0,0,0.35)', border: '1px solid rgba(255,255,255,0.08)' }}>
      {questions.map((q) => (
        <div key={q.id} role="group" aria-label={q.label} style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', fontSize: 10.5 }}>
          <span style={{ fontWeight: 700, color: picks[q.id] ? 'var(--kg-text-muted)' : '#fde68a' }}>
            {q.label}{picks[q.id] ? '' : ' ?'}
          </span>
          {q.options.map((o) => (
            <button
              key={o.value}
              type="button"
              className={`dofus-btn ${picks[q.id] === o.value ? 'dofus-btn-primary' : ''}`}
              style={{ padding: '2px 7px', fontSize: 10.5 }}
              aria-pressed={picks[q.id] === o.value}
              onClick={() => onPick(q.id, o.value)}
            >
              {o.label}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
};

interface TougliLivePlayerProps {
  slug: string;
  requestedQuestId?: number;
  profile: CharacterProfile;
  mode: 'full' | 'hud' | 'micro';
  autoChainTravel?: boolean;
  onChangeGuideFocus: (focus: ActiveGuideFocus) => void;
  onToggleQuest: (questId: number) => void;
  onToggleAchievement: (achievementId: string) => void;
  onToggleStep: (stepId: string) => void;
  onSetStepsCompleted: (stepIds: string[], completed: boolean) => void;
  onTravel: (x: number, y: number, label?: string) => void;
  onOpenLiveQuest?: (questId: number) => void;
  onFollowInHud?: (focus: ActiveGuideFocus) => void;
  onOpenExternal?: (url: string) => void;
  onAskAi?: (prompt: string) => void;
  onBrowseCatalog?: () => void;
}

export const TougliLivePlayer: React.FC<TougliLivePlayerProps> = ({
  slug,
  requestedQuestId,
  profile,
  mode,
  autoChainTravel = false,
  onChangeGuideFocus,
  onToggleQuest,
  onToggleAchievement,
  onToggleStep,
  onSetStepsCompleted,
  onTravel,
  onOpenLiveQuest,
  onFollowInHud,
  onOpenExternal,
  onAskAi,
  onBrowseCatalog,
}) => {
  const [detail, setDetail] = useState<TougliGuideDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hideDone, setHideDone] = useState(false);
  const [picks, setPicks] = useState(() => loadTougliPicks(profile.id));

  // La réponse donnée dans l'autre fenêtre (principale ou HUD) est reprise ici.
  useEffect(() => {
    const refresh = () => setPicks(loadTougliPicks(profile.id));
    refresh();
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [profile.id]);
  const pick = (id: string, value: string) => setPicks(saveTougliPick(profile.id, id, value));

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    fetchTougliGuide(slug)
      .then((d) => {
        if (alive) setDetail(d);
      })
      .catch(() => {
        if (alive) {
          setDetail(null);
          setError('Impossible de charger ce guide Tougli.');
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [slug]);

  const flow = useMemo(
    () => (detail ? buildTougliFlow(detail, profile.classId, picks) : []),
    [detail, profile.classId, picks]
  );

  const orderedQuestIds = useMemo(() => {
    const ids: number[] = [];
    const seen = new Set<number>();
    for (const node of flow) {
      if (node.kind === 'quest' && !seen.has(node.questId)) {
        seen.add(node.questId);
        ids.push(node.questId);
      }
    }
    return ids;
  }, [flow]);

  const activeQuestIdx = useMemo(() => {
    if (orderedQuestIds.length === 0) return 0;
    if (requestedQuestId) {
      const i = orderedQuestIds.indexOf(requestedQuestId);
      if (i >= 0) return i;
    }
    const firstTodo = orderedQuestIds.findIndex((id) => !profile.completedQuestIds.includes(id));
    return firstTodo >= 0 ? firstTodo : 0;
  }, [orderedQuestIds, requestedQuestId, profile.completedQuestIds]);

  const currentQuestId = orderedQuestIds[activeQuestIdx];
  const currentMeta = currentQuestId && detail ? detail.questsById[currentQuestId] : undefined;

  // Build synthetic RoadmapQuest so QuestStepGuidePanel uses Tougli's exact DPLN slug immediately!
  const syntheticCuratedQuest = useMemo<RoadmapQuest | undefined>(() => {
    if (!currentQuestId || !currentMeta) return undefined;
    return {
      id: `tougli-${slug}-${currentQuestId}`,
      dofusdbId: currentQuestId,
      name: currentMeta.nameFr,
      level: currentMeta.optimalLevel,
      zone: detail?.title || 'Tougli',
      estimatedMinutes: 10,
      dplnSlug: currentMeta.dplnSlug,
      summary: '',
      steps: [],
    };
  }, [currentQuestId, currentMeta, slug, detail?.title]);

  const doneAchievements = new Set(profile.completedAchievements);
  const achievementIds = [...new Set(flow.flatMap((node) => (node.kind === 'achievement' ? [node.id] : [])))];
  const total = orderedQuestIds.length + achievementIds.length;
  const doneCount =
    orderedQuestIds.filter((id) => profile.completedQuestIds.includes(id)).length +
    achievementIds.filter((id) => doneAchievements.has(id)).length;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  const selectQuestId = (qid: number) => {
    onChangeGuideFocus({
      kind: 'tougli',
      slug,
      title: detail?.title || slug,
      questId: qid,
    });
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 32, color: 'var(--kg-text-muted)', fontSize: 12 }}>
        <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> Chargement du guide Tougli…
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div
        className="dofus-panel"
        style={{
          padding: 24,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 10,
          textAlign: 'center',
        }}
      >
        <div style={{ fontSize: 12.5, fontWeight: 700, color: '#fca5a5' }}>
          {error || 'Guide Tougli introuvable.'}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {onBrowseCatalog && (
            <button type="button" className="dofus-btn dofus-btn-primary" onClick={onBrowseCatalog}>
              Voir le catalogue Tougli
            </button>
          )}
          {onOpenExternal && (
            <button type="button" className="dofus-btn" onClick={() => onOpenExternal(tougliWebUrl(slug))}>
              <ExternalLink size={12} /> Ouvrir sur Tougli
            </button>
          )}
        </div>
      </div>
    );
  }

  const renderNode = (node: TougliFlowNode) => {
      if (node.kind === 'section') {
        return (
          <div
            key={node.key}
            style={{
              fontSize: 10,
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '0.09em',
              color: 'var(--kg-accent)',
              padding: '7px 4px 2px',
              borderBottom: '1px solid rgba(255,255,255,0.06)',
            }}
          >
            {node.title}
          </div>
        );
      }
      if (node.kind === 'note') {
        return (
          <div
            key={node.key}
            style={{
              fontSize: 10.5,
              color: '#fde68a',
              background: 'rgba(251,191,36,0.08)',
              border: '1px solid rgba(251,191,36,0.22)',
              borderRadius: 8,
              padding: '5px 8px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 5,
              lineHeight: 1.38,
            }}
          >
            <Lightbulb size={11} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{node.text}</span>
          </div>
        );
      }
      if (node.kind === 'tip') {
        return (
          <div
            key={node.key}
            style={{ fontSize: 10.5, color: '#bae6fd', background: 'rgba(56,189,248,0.08)', border: '1px solid rgba(56,189,248,0.24)', borderRadius: 8, padding: '4px 8px', display: 'flex', gap: 5, lineHeight: 1.38 }}
          >
            {node.ocre && <img src={DOFUS_UI_ICONS.dofusOcre} alt="Dofus Ocre" style={{ width: 14, height: 14, objectFit: 'contain', flexShrink: 0 }} />}
            <span>{node.text}</span>
          </div>
        );
      }
      if (node.kind === 'guide') {
        return (
          <button key={node.key} type="button" className="dofus-btn" style={{ fontSize: 10.5, padding: '4px 8px', whiteSpace: 'normal', textAlign: 'left' }} onClick={() => onChangeGuideFocus({ kind: 'tougli', slug: node.slug })}>
            {node.text}
          </button>
        );
      }
      if (node.kind === 'achievement') {
        const done = doneAchievements.has(node.id);
        if (hideDone && done) return null;
        return (
          <button
            key={node.key}
            type="button"
            className="guide-row"
            role="checkbox"
            aria-checked={done}
            onClick={() => onToggleAchievement(node.id)}
            style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, padding: '6px 8px', borderRadius: 8, cursor: 'pointer', textAlign: 'left', background: 'rgba(255,255,255,0.025)', border: '1px solid transparent', color: 'var(--kg-text)', opacity: done ? 0.52 : 1 }}
          >
            <span style={{ color: done ? '#34d399' : 'var(--kg-text-dim)', display: 'flex', flexShrink: 0 }}>
              {done ? <CheckCircle2 size={13} /> : <Circle size={13} />}
            </span>
            <span style={{ minWidth: 0, flex: 1, fontSize: 11, textDecoration: done ? 'line-through' : 'none' }}>
              {node.name}
              {node.dungeons.length > 0 && <span style={{ color: 'var(--kg-text-dim)' }}> · {node.dungeons.join(', ')}</span>}
            </span>
            <span style={{ fontSize: 9.5, color: '#fde68a', flexShrink: 0 }}>Succès</span>
          </button>
        );
      }

      const qid = node.questId;
      const meta = detail.questsById[qid];
      const done = profile.completedQuestIds.includes(qid);
      if (hideDone && done) return null;
      const isCurrent = qid === currentQuestId;

      return (
        <div
          key={node.key}
          className="guide-row"
          data-current={isCurrent}
          onClick={() => selectQuestId(qid)}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 6,
            flexShrink: 0,
            padding: '6px 8px',
            borderRadius: 8,
            cursor: 'pointer',
            background: isCurrent
              ? 'color-mix(in srgb, var(--kg-accent) 18%, rgba(0,0,0,0.45))'
              : 'rgba(255,255,255,0.025)',
            border: isCurrent
              ? '1px solid color-mix(in srgb, var(--kg-accent) 48%, transparent)'
              : '1px solid transparent',
            opacity: done && !isCurrent ? 0.52 : 1,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: 1 }}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleQuest(qid);
              }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: done ? '#34d399' : 'var(--kg-text-dim)', display: 'flex', flexShrink: 0 }}
              title={done ? 'Marquer non terminée' : 'Valider cette quête'}
            >
              {done ? <CheckCircle2 size={13} /> : <Circle size={13} />}
            </button>
            <span
              style={{
                fontSize: 11,
                fontWeight: isCurrent ? 700 : 500,
                color: isCurrent ? '#fff' : 'var(--kg-text)',
                textDecoration: done ? 'line-through' : 'none',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'normal',
              }}
            >
              {meta?.nameFr || `Quête #${qid}`}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
            {meta?.hasCombat && <Swords size={10} style={{ color: '#f87171' }} />}
            {meta && <span style={{ fontSize: 9.5, color: 'var(--kg-text-dim)' }}>N.{meta.optimalLevel}</span>}
          </div>
        </div>
      );
  };

  // HUD / MICRO MODE
  if (mode === 'hud' || mode === 'micro') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 6,
            padding: '5px 8px',
            borderRadius: 9,
            background: 'rgba(0,0,0,0.42)',
            border: '1px solid rgba(255,255,255,0.07)',
          }}
        >
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 9.5, color: 'var(--kg-accent)', fontWeight: 800 }}>
              {currentQuestId ? `Quête ${activeQuestIdx + 1}/${orderedQuestIds.length}` : `${doneCount}/${total} succès`} · {pct}%
            </div>
            <div style={{ fontSize: 11.8, fontWeight: 800, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {currentQuestId ? currentMeta?.nameFr || `Quête #${currentQuestId}` : detail.title}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
            <button
              type="button"
              className="dofus-btn-icon"
              style={{ width: 22, height: 22 }}
              disabled={activeQuestIdx <= 0}
              onClick={() => selectQuestId(orderedQuestIds[activeQuestIdx - 1])}
              title="Quête précédente"
            >
              <ChevronLeft size={12} />
            </button>
            <button
              type="button"
              className="dofus-btn-icon"
              style={{ width: 22, height: 22 }}
              disabled={activeQuestIdx >= orderedQuestIds.length - 1}
              onClick={() => selectQuestId(orderedQuestIds[activeQuestIdx + 1])}
              title="Quête suivante"
            >
              <ChevronRight size={12} />
            </button>
          </div>
        </div>

        <TougliQuestions detail={detail} picks={picks} compact onPick={pick} />

        {!currentQuestId && <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>{flow.map(renderNode)}</div>}

        {currentQuestId && (
          <QuestStepGuidePanel
            questId={currentQuestId}
            profile={profile}
            curatedQuest={syntheticCuratedQuest}
            mode={mode}
            autoChainTravel={autoChainTravel}
            onToggleStep={onToggleStep}
            onSetStepsCompleted={onSetStepsCompleted}
            onToggleQuest={onToggleQuest}
            onTravel={onTravel}
            hasNextQuestInSeries={activeQuestIdx < orderedQuestIds.length - 1}
            onNextQuestInSeries={() => selectQuestId(orderedQuestIds[activeQuestIdx + 1])}
            onOpenExternal={onOpenExternal}
            onAskAi={onAskAi}
          />
        )}
      </div>
    );
  }

  // FULL 2-COLUMN COCKPIT
  const totalKamas = detail.kamasGainQuest + detail.kamasGainAch;

  return (
    <div className="guides-cockpit-grid anim-fade-up">
      {/* LEFT: TOUGLI OPTIMIZED QUEST FLOW */}
      <div className="dofus-panel guides-chain-sticky" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <span style={{ fontSize: 11, fontWeight: 800, color: '#fff' }}>
            Parcours ({doneCount}/{total})
          </span>
          <button
            type="button"
            className="gany-toggle-pill"
            style={{ padding: '2px 8px 2px 5px', fontSize: 10, gap: 5 }}
            aria-pressed={hideDone}
            onClick={() => setHideDone((v) => !v)}
            title="Masquer les quêtes déjà validées"
          >
            <span className="gany-toggle-track" style={{ width: 20, height: 11 }}>
              <span className="gany-toggle-knob" style={{ width: 7, height: 7 }} />
            </span>
            <span>À faire</span>
          </button>
        </div>

        <div className="dofus-progress-track" style={{ height: 4 }}>
          <div className="dofus-progress-fill shimmer-bar" style={{ width: `${pct}%` }} />
        </div>

        <TougliQuestions detail={detail} picks={picks} onPick={pick} />

        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {flow.map(renderNode)}
        </div>
      </div>

      {/* RIGHT: FOCUS WALKTHROUGH FOR ACTIVE TOUGLI QUEST */}
      <div className="dofus-panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <img
              src={detail.imageUrl || DOFUS_UI_ICONS.guidesDofus}
              alt=""
              style={{ width: 30, height: 30, objectFit: 'contain', flexShrink: 0 }}
            />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--kg-accent)' }}>
                Tougli · {detail.title}{currentQuestId ? ` · Quête ${activeQuestIdx + 1}/${orderedQuestIds.length}` : ''}
                {totalKamas > 0 ? ` · ~${Math.round(totalKamas / 1000).toLocaleString('fr-FR')}k Kamas` : ''}
              </div>
              <h3 className="font-dofus" style={{ fontSize: 17, fontWeight: 800, color: '#fff', marginTop: 1 }}>
                {currentQuestId ? currentMeta?.nameFr || `Quête #${currentQuestId}` : `${doneCount}/${total} succès`}
              </h3>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
            {onBrowseCatalog && (
              <button type="button" className="dofus-btn" style={{ padding: '4px 9px', fontSize: 11 }} onClick={onBrowseCatalog}>
                Catalogue Tougli
              </button>
            )}
            <button
              type="button"
              className="dofus-btn-icon"
              style={{ width: 28, height: 28 }}
              disabled={activeQuestIdx <= 0}
              onClick={() => selectQuestId(orderedQuestIds[activeQuestIdx - 1])}
              title="Quête précédente"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              className="dofus-btn-icon"
              style={{ width: 28, height: 28 }}
              disabled={activeQuestIdx >= orderedQuestIds.length - 1}
              onClick={() => selectQuestId(orderedQuestIds[activeQuestIdx + 1])}
              title="Quête suivante"
            >
              <ChevronRight size={14} />
            </button>
            {currentQuestId && (
              <button
                type="button"
                className={`dofus-btn ${profile.completedQuestIds.includes(currentQuestId) ? 'dofus-btn-emerald' : ''}`}
                onClick={() => {
                  const wasDone = profile.completedQuestIds.includes(currentQuestId);
                  onToggleQuest(currentQuestId);
                  if (!wasDone && activeQuestIdx < orderedQuestIds.length - 1) {
                    selectQuestId(orderedQuestIds[activeQuestIdx + 1]);
                  }
                }}
              >
                {profile.completedQuestIds.includes(currentQuestId) ? <CheckCircle2 size={13} /> : <Circle size={13} />}
                {profile.completedQuestIds.includes(currentQuestId) ? 'Terminée' : 'Valider quête'}
              </button>
            )}
            {onFollowInHud && (
              <button
                type="button"
                className="dofus-btn dofus-btn-primary"
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() =>
                  onFollowInHud({
                    kind: 'tougli',
                    slug: detail.url,
                    title: detail.title,
                    questId: currentQuestId,
                  })
                }
              >
                <PanelRight size={12} /> HUD
              </button>
            )}
            {onOpenExternal && (
              <button
                type="button"
                className="dofus-btn"
                style={{ padding: '4px 8px', fontSize: 11 }}
                onClick={() => onOpenExternal(tougliWebUrl(detail.url))}
                title="Voir sur tougli.barbofus.com"
              >
                <ExternalLink size={11} /> Tougli
              </button>
            )}
          </div>
        </div>

        {currentQuestId ? (
          <QuestStepGuidePanel
            questId={currentQuestId}
            profile={profile}
            curatedQuest={syntheticCuratedQuest}
            mode="full"
            onToggleStep={onToggleStep}
            onSetStepsCompleted={onSetStepsCompleted}
            onToggleQuest={onToggleQuest}
            onTravel={onTravel}
            onSelectPrerequisiteQuest={(pid) => {
              if (orderedQuestIds.includes(pid)) selectQuestId(pid);
              else onOpenLiveQuest?.(pid);
            }}
            hasNextQuestInSeries={activeQuestIdx < orderedQuestIds.length - 1}
            onNextQuestInSeries={() => selectQuestId(orderedQuestIds[activeQuestIdx + 1])}
            onOpenExternal={onOpenExternal}
            onAskAi={onAskAi}
          />
        ) : (
          <div style={{ padding: 24, textAlign: 'center', fontSize: 12, color: 'var(--kg-text-muted)' }}>
            Ce guide se suit avec les succès : coche-les dans le parcours à gauche.
          </div>
        )}
      </div>
    </div>
  );
};
