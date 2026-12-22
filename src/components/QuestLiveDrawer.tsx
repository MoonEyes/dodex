import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Circle,
  ExternalLink,
  Map as MapIcon,
  ShoppingBag,
  Sparkles,
  X,
  Coins,
  AlertTriangle,
} from 'lucide-react';
import { LiveQuestDetail } from '../types/dofus';
import { buildVerifiedGuideLinks, fetchQuestById } from '../services/dofusdb';
import { addItemsToShoppingList } from '../services/shoppingList';
import { CoordChip } from './CoordChip';

interface QuestLiveDrawerProps {
  questId: number;
  dplnSlug?: string;
  isCompleted: boolean;
  completedStepIds: string[];
  onToggleQuest: (questId: number) => void;
  onToggleStep: (stepId: string) => void;
  onTravel: (x: number, y: number, label?: string) => void;
  onAskAi: (prompt: string) => void;
  onOpenExternal: (url: string) => void;
  onClose: () => void;
  onQuestLoaded?: (detail: LiveQuestDetail) => void;
}

export const QuestLiveDrawer: React.FC<QuestLiveDrawerProps> = ({
  questId,
  dplnSlug,
  isCompleted,
  completedStepIds,
  onToggleQuest,
  onToggleStep,
  onTravel,
  onAskAi,
  onOpenExternal,
  onClose,
  onQuestLoaded,
}) => {
  const [detail, setDetail] = useState<LiveQuestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [previewMap, setPreviewMap] = useState<{ url: string; title: string } | null>(null);
  const [sentCart, setSentCart] = useState(false);

  const allQuestItems = useMemo(() => {
    if (!detail) return [];
    const agg = new Map<number, { itemId: number; name: string; qty: number; iconUrl?: string }>();
    for (const st of detail.steps) {
      for (const obj of st.objectives) {
        for (const it of obj.items || []) {
          const prev = agg.get(it.id);
          if (prev) prev.qty += it.qty;
          else agg.set(it.id, { itemId: it.id, name: it.name, qty: it.qty, iconUrl: it.iconUrl });
        }
      }
    }
    return [...agg.values()];
  }, [detail]);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError(null);
    fetchQuestById(questId)
      .then((res) => {
        if (!mounted) return;
        setDetail(res);
        onQuestLoaded?.(res);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err?.message || 'Impossible de charger les données DofusDB');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [questId]);

  const links = detail ? buildVerifiedGuideLinks(detail.name, detail.id, dplnSlug) : [];

  return (
    <div
      className="dodex-glass-backdrop"
      style={{
        zIndex: 60,
        display: 'flex',
        justifyContent: 'flex-end',
      }}
      onClick={onClose}
    >
      <div
        className="dodex-glass-sheet"
        style={{
          width: 'min(620px, 94vw)',
          height: '100%',
          borderRadius: '18px 0 0 18px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          borderRight: 'none',
          borderTop: 'none',
          borderBottom: 'none',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '14px 16px',
            borderBottom: '1px solid var(--kg-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            background: 'linear-gradient(180deg, rgba(255,255,255,0.04), transparent)',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="dofus-badge dofus-badge-gold">DofusDB #{questId}</span>
              {detail && <span className="dofus-badge">Niv. {detail.levelMin}</span>}
              {detail?.isDungeonQuest && <span className="dofus-badge">Donjon</span>}
              {detail?.isPartyQuest && <span className="dofus-badge">Groupe</span>}
            </div>
            <h3 className="font-dofus" style={{ fontSize: 16, marginTop: 6, color: '#fff' }}>
              {detail ? detail.name : 'Chargement de la quête...'}
            </h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className={`dofus-btn ${isCompleted ? 'dofus-btn-emerald' : ''}`}
              onClick={() => onToggleQuest(questId)}
            >
              {isCompleted ? <CheckCircle2 size={14} /> : <Circle size={14} />}
              {isCompleted ? 'Terminée' : 'Valider'}
            </button>
            <button type="button" className="dofus-btn-icon" onClick={onClose} title="Fermer">
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {loading && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 11, padding: '6px 0' }}>
              <div className="dodex-skeleton" style={{ height: 34, width: '65%', borderRadius: 9 }} />
              <div className="dodex-skeleton" style={{ height: 96, width: '100%', borderRadius: 11 }} />
              <div className="dodex-skeleton" style={{ height: 96, width: '100%', borderRadius: 11 }} />
              <div className="dodex-skeleton" style={{ height: 74, width: '88%', borderRadius: 11 }} />
            </div>
          )}

          {error && (
            <div className="dofus-panel" style={{ padding: 14, borderColor: 'rgba(239,68,68,0.45)', color: '#fca5a5', display: 'flex', alignItems: 'center', gap: 10 }}>
              <AlertTriangle size={18} />
              <span>{error}</span>
            </div>
          )}

          {detail && (
            <>
              {/* Verified External Guides + Ask AI */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button
                  type="button"
                  className="dofus-btn dofus-btn-primary"
                  onClick={() => {
                    onAskAi(`Donne-moi un guide ultra-optimisé et les astuces de combat pour la quête "${detail.name}" (ID ${detail.id}).`);
                    onClose();
                  }}
                >
                  <Sparkles size={13} />
                  Demander à l'Esprit IA
                </button>
                {allQuestItems.length > 0 && (
                  <button
                    type="button"
                    className={`dofus-btn ${sentCart ? 'dofus-btn-emerald' : ''}`}
                    onClick={() => {
                      const pid = localStorage.getItem('krosmoguide_active_profile_v1') || 'profile-main-1';
                      addItemsToShoppingList(pid, allQuestItems, `Quête : ${detail.name}`);
                      setSentCart(true);
                      setTimeout(() => setSentCart(false), 2200);
                    }}
                  >
                    {sentCart ? <Check size={13} /> : <ShoppingBag size={13} />}
                    {sentCart ? 'Envoyé au Panier HDV' : `+ Panier HDV (${allQuestItems.length} objets)`}
                  </button>
                )}
                {links.map((lk) => (
                  <button
                    key={lk.name}
                    type="button"
                    className="dofus-btn"
                    onClick={() => onOpenExternal(lk.url)}
                  >
                    <ExternalLink size={12} />
                    {lk.name}
                  </button>
                ))}
              </div>

              {detail.prerequisiteQuestIds.length > 0 && (
                <div className="dofus-panel-accent" style={{ padding: '10px 12px', fontSize: 12 }}>
                  <strong style={{ color: 'var(--kg-accent)' }}>Prérequis détectés (IDs quêtes) :</strong>{' '}
                  {detail.prerequisiteQuestIds.map((pid) => `#${pid}`).join(', ')}
                </div>
              )}

              {/* Steps */}
              {detail.steps.map((step, idx) => {
                const stepKey = `live-${detail.id}-${step.id}`;
                const stepDone = completedStepIds.includes(stepKey);
                return (
                  <div
                    key={step.id}
                    className="dofus-panel"
                    style={{
                      padding: 13,
                      borderColor: stepDone ? 'color-mix(in srgb, var(--kg-secondary) 45%, transparent)' : undefined,
                      opacity: stepDone ? 0.72 : 1,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <button
                          type="button"
                          className="dofus-btn-icon"
                          onClick={() => onToggleStep(stepKey)}
                          title="Cocher cette étape"
                          style={{
                            color: stepDone ? 'var(--kg-secondary)' : 'var(--kg-text-muted)',
                            width: 24,
                            height: 24,
                          }}
                        >
                          {stepDone ? <CheckCircle2 size={16} /> : <Circle size={16} />}
                        </button>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>
                            Étape {idx + 1} : {step.name}
                          </div>
                          {step.description && (
                            <p style={{ fontSize: 11.5, color: 'var(--kg-text-muted)', marginTop: 3, lineHeight: 1.45 }}>
                              {step.description}
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="dofus-badge">Niv. {step.optimalLevel}</span>
                    </div>

                    {/* Objectives */}
                    <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 7, paddingLeft: 30 }}>
                      {step.objectives.map((obj) => (
                        <div
                          key={obj.id}
                          style={{
                            padding: '7px 10px',
                            borderRadius: 7,
                            background: 'rgba(0,0,0,0.28)',
                            border: '1px solid rgba(255,255,255,0.06)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 6,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 12, color: 'var(--kg-text)', lineHeight: 1.4 }}>{obj.text}</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              {typeof obj.posX === 'number' && typeof obj.posY === 'number' && (
                                <CoordChip x={obj.posX} y={obj.posY} onTravel={onTravel} compact />
                              )}
                              {obj.mapImgUrl && (
                                <button
                                  type="button"
                                  className="dofus-btn-icon"
                                  style={{ width: 24, height: 24 }}
                                  title="Voir l'image officielle de la map"
                                  onClick={() =>
                                    setPreviewMap({
                                      url: obj.mapImgUrl!,
                                      title: `${obj.text} ${typeof obj.posX === 'number' ? `[${obj.posX},${obj.posY}]` : ''}`,
                                    })
                                  }
                                >
                                  <MapIcon size={12} />
                                </button>
                              )}
                            </div>
                          </div>

                          {obj.items && obj.items.length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                              {obj.items.map((it) => (
                                <span key={it.id} className="dofus-badge" style={{ gap: 5 }}>
                                  {it.iconUrl && (
                                    <img src={it.iconUrl} alt="" style={{ width: 16, height: 16, objectFit: 'contain' }} />
                                  )}
                                  {it.qty}x {it.name}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}

                      {/* Rewards */}
                      {(step.rewards.kamas || step.rewards.items.length > 0) && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
                          {step.rewards.kamas && (
                            <span className="dofus-badge dofus-badge-gold">
                              <Coins size={11} /> ~{step.rewards.kamas.toLocaleString('fr-FR')} Kamas
                            </span>
                          )}
                          {step.rewards.items.map((rit) => (
                            <span key={rit.id} className="dofus-badge dofus-badge-green" style={{ gap: 5 }}>
                              {rit.iconUrl && (
                                <img src={rit.iconUrl} alt="" style={{ width: 16, height: 16, objectFit: 'contain' }} />
                              )}
                              {rit.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>

      {/* Map Screenshot Modal */}
      {previewMap && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 80,
            background: 'rgba(0,0,0,0.82)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
          }}
          onClick={(e) => {
            e.stopPropagation();
            setPreviewMap(null);
          }}
        >
          <div
            className="dofus-panel-accent"
            style={{ maxWidth: 680, width: '100%', padding: 12 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <span style={{ fontSize: 12.5, fontWeight: 700 }}>{previewMap.title}</span>
              <button type="button" className="dofus-btn-icon" onClick={() => setPreviewMap(null)}>
                <X size={15} />
              </button>
            </div>
            <img
              src={previewMap.url}
              alt={previewMap.title}
              style={{ width: '100%', borderRadius: 8, border: '1px solid rgba(255,255,255,0.12)' }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
