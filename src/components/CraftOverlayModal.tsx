import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Copy, Hammer, Package, X } from 'lucide-react';
import { Check, CheckCircle2, Circle, Coins, Loader2, ShoppingBag } from './DofusGlyphs';
import { addItemsToShoppingList } from '../services/shoppingList';
import {
  fetchItemRecipe,
  fetchRecipesBatch,
  LiveRecipe,
  RecipeIngredient,
} from '../services/dofusdb';

interface CraftOverlayModalProps {
  mode: 'single' | 'full-build';
  itemId?: number;
  itemName?: string;
  buildName?: string;
  buildItemIds?: number[];
  onClose: () => void;
}

export const CraftOverlayModal: React.FC<CraftOverlayModalProps> = ({
  mode,
  itemId,
  itemName,
  buildName,
  buildItemIds = [],
  onClose,
}) => {
  const [loading, setLoading] = useState(true);
  const [singleRecipe, setSingleRecipe] = useState<LiveRecipe | null>(null);
  const [buildRecipes, setBuildRecipes] = useState<LiveRecipe[]>([]);
  const [checkedIds, setCheckedIds] = useState<number[]>([]);
  const [copied, setCopied] = useState(false);
  const [addedToCart, setAddedToCart] = useState(false);
  const [unitPrices, setUnitPrices] = useState<Record<number, number>>(() => {
    try {
      return JSON.parse(localStorage.getItem('dodex_hdv_prices_v1') || '{}');
    } catch {
      return {};
    }
  });
  const [hdvBuyPrice, setHdvBuyPrice] = useState<number>(0);

  const updateUnitPrice = (id: number, price: number) => {
    setUnitPrices((prev) => {
      const next = { ...prev, [id]: Math.max(0, price) };
      localStorage.setItem('dodex_hdv_prices_v1', JSON.stringify(next));
      return next;
    });
  };

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setCheckedIds([]);

    if (mode === 'single' && itemId) {
      fetchItemRecipe(itemId)
        .then((r) => {
          if (mounted) setSingleRecipe(r);
        })
        .finally(() => {
          if (mounted) setLoading(false);
        });
    } else if (mode === 'full-build' && buildItemIds.length > 0) {
      fetchRecipesBatch(buildItemIds)
        .then((list) => {
          if (mounted) setBuildRecipes(list);
        })
        .finally(() => {
          if (mounted) setLoading(false);
        });
    } else {
      setLoading(false);
    }

    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => {
      mounted = false;
      window.removeEventListener('keydown', onEsc);
    };
  }, [mode, itemId, buildItemIds.join(',')]);

  // Aggregate ingredients across full build or single item
  const ingredients: RecipeIngredient[] = useMemo(() => {
    if (mode === 'single') {
      return singleRecipe?.ingredients || [];
    }
    const agg = new Map<number, RecipeIngredient>();
    for (const rec of buildRecipes) {
      for (const ing of rec.ingredients) {
        const existing = agg.get(ing.id);
        if (existing) {
          existing.quantity += ing.quantity;
        } else {
          agg.set(ing.id, { ...ing });
        }
      }
    }
    return [...agg.values()].sort((a, b) => b.quantity - a.quantity);
  }, [mode, singleRecipe, buildRecipes]);

  const toggleChecked = (id: number) => {
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const sendToGlobalCart = () => {
    const profileId = localStorage.getItem('krosmoguide_active_profile_v1') || 'profile-main-1';
    const remaining = ingredients.filter((i) => !checkedIds.includes(i.id));
    if (!remaining.length) return;
    const source =
      mode === 'single'
        ? singleRecipe?.resultName || itemName || 'Craft'
        : buildName || 'Build complet';
    addItemsToShoppingList(
      profileId,
      remaining.map((i) => ({ itemId: i.id, name: i.name, qty: i.quantity, iconUrl: i.iconUrl })),
      source
    );
    setAddedToCart(true);
    setTimeout(() => setAddedToCart(false), 2200);
  };

  const copyShoppingList = () => {
    const title =
      mode === 'single'
        ? `Recette ${singleRecipe?.resultName || itemName} (${singleRecipe?.jobName || 'Craft'} Niv. ${singleRecipe?.resultLevel || '?'})`
        : `Liste de courses HDV — ${buildName} (${buildRecipes.length} objets craftables)`;
    const lines = ingredients.map((i) => `- ${i.quantity}x ${i.name}`);
    const text = `${title}\n${lines.join('\n')}`;
    if (window.krosmoAPI) {
      window.krosmoAPI.copyText(text);
    } else {
      navigator.clipboard?.writeText(text);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const pct = ingredients.length ? Math.round((checkedIds.length / ingredients.length) * 100) : 0;
  const totalCraftCost = ingredients.reduce((sum, ing) => sum + (unitPrices[ing.id] || 0) * ing.quantity, 0);
  const craftSavings = hdvBuyPrice > 0 && totalCraftCost > 0 ? hdvBuyPrice - totalCraftCost : null;

  return createPortal(
    <div
      className="dodex-glass-backdrop"
      style={{
        zIndex: 9950,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
      onClick={onClose}
    >
      <div
        className="dodex-glass-sheet"
        style={{
          width: 'min(540px, 95vw)',
          maxHeight: '84vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '13px 15px',
            borderBottom: '1px solid rgba(255,255,255,0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            background: 'linear-gradient(180deg, rgba(255,255,255,0.045), transparent)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            {mode === 'single' && singleRecipe?.resultIconUrl ? (
              <div className="paperdoll-icon-box" style={{ width: 42, height: 42 }}>
                <img src={singleRecipe.resultIconUrl} alt="" style={{ width: 34, height: 34, objectFit: 'contain' }} />
              </div>
            ) : (
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 9,
                  background: 'color-mix(in srgb, var(--kg-accent) 20%, rgba(0,0,0,0.5))',
                  border: '1px solid color-mix(in srgb, var(--kg-accent) 55%, transparent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--kg-accent)',
                  flexShrink: 0,
                }}
              >
                <Hammer size={18} />
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span className="dofus-badge dofus-badge-gold">
                  {mode === 'single'
                    ? `${singleRecipe?.jobName || 'Atelier Craft'} • Niv. ${singleRecipe?.resultLevel || '—'}`
                    : `Liste HDV Complète • ${buildRecipes.length} objets`}
                </span>
              </div>
              <h3
                className="font-dofus"
                style={{ fontSize: 15.5, color: '#fff', marginTop: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
              >
                {mode === 'single' ? singleRecipe?.resultName || itemName : buildName || 'Recettes du Stuff'}
              </h3>
            </div>
          </div>

          <button type="button" className="dofus-btn-icon" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 15, display: 'flex', flexDirection: 'column', gap: 11 }}>
          {loading ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 36, color: 'var(--kg-text-muted)', fontSize: 12.5 }}>
              <Loader2 size={18} style={{ animation: 'spin 1s linear infinite', color: 'var(--kg-accent)' }} />
              Chargement des recettes officielles DofusDB…
            </div>
          ) : ingredients.length === 0 ? (
            <div style={{ padding: 28, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, color: 'var(--kg-text-muted)' }}>
              <Package size={28} style={{ opacity: 0.5 }} />
              <div style={{ fontSize: 13, fontWeight: 600, color: '#fff' }}>
                Aucune recette d'artisanat trouvée
              </div>
              <div style={{ fontSize: 11.5 }}>
                Cet objet s'obtient par quête, drop, succès ou échange (non craftable en atelier).
              </div>
            </div>
          ) : (
            <>
              {/* Checklist Progress */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4 }}>
                  <span style={{ color: 'var(--kg-text-muted)' }}>
                    Ressources réunies ({checkedIds.length} / {ingredients.length})
                  </span>
                  <span className="tabular-nums" style={{ color: 'var(--kg-secondary)', fontWeight: 700 }}>
                    {pct}%
                  </span>
                </div>
                <div className="dofus-progress-track" style={{ height: 6 }}>
                  <div className="dofus-progress-fill shimmer-bar" style={{ width: `${pct}%` }} />
                </div>
              </div>

              {/* Kamas Craft Cost & Profitability Estimator */}
              <div
                style={{
                  padding: '9px 11px',
                  borderRadius: 9,
                  background: 'rgba(0,0,0,0.48)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <div>
                  <div style={{ fontSize: 10, color: 'var(--kg-text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Coins size={11} style={{ color: 'var(--kg-accent)' }} /> Coût Total Craft estimé
                  </div>
                  <div className="tabular-nums" style={{ fontSize: 15.5, fontWeight: 800, color: '#fff' }}>
                    {totalCraftCost.toLocaleString('fr-FR')} <span style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>kamas</span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                  <label style={{ fontSize: 10, color: 'var(--kg-text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    Prix HDV :
                    <input
                      type="number"
                      min={0}
                      placeholder="ex: 2500000"
                      className="dofus-input"
                      style={{ width: 96, padding: '3px 7px', fontSize: 11 }}
                      value={hdvBuyPrice || ''}
                      onChange={(e) => setHdvBuyPrice(Math.max(0, Number(e.target.value) || 0))}
                    />
                  </label>
                  {craftSavings !== null && (
                    <span
                      className="dofus-badge tabular-nums"
                      style={{
                        background: craftSavings >= 0 ? 'rgba(34,197,94,0.16)' : 'rgba(244,63,94,0.16)',
                        borderColor: craftSavings >= 0 ? 'rgba(34,197,94,0.45)' : 'rgba(244,63,94,0.45)',
                        color: craftSavings >= 0 ? '#4ade80' : '#fda4af',
                      }}
                    >
                      {craftSavings >= 0
                        ? `Craft rentable : -${craftSavings.toLocaleString('fr-FR')} k`
                        : `HDV moins cher : +${Math.abs(craftSavings).toLocaleString('fr-FR')} k`}
                    </span>
                  )}
                </div>
              </div>

              {/* Ingredients Grid with Persisted Unit Kamas Estimator */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 7 }}>
                {ingredients.map((ing) => {
                  const done = checkedIds.includes(ing.id);
                  const up = unitPrices[ing.id] || 0;
                  return (
                    <div
                      key={ing.id}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                        padding: '7px 9px',
                        borderRadius: 9,
                        background: done
                          ? 'color-mix(in srgb, var(--kg-secondary) 14%, rgba(0,0,0,0.45))'
                          : 'rgba(8, 10, 16, 0.6)',
                        border: done
                          ? '1px solid color-mix(in srgb, var(--kg-secondary) 52%, transparent)'
                          : '1px solid rgba(255,255,255,0.08)',
                        opacity: done ? 0.65 : 1,
                        transition: 'all 0.14s ease',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => toggleChecked(ing.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 9,
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          textAlign: 'left',
                          width: '100%',
                          padding: 0,
                        }}
                      >
                        <div style={{ color: done ? 'var(--kg-secondary)' : 'var(--kg-text-dim)', flexShrink: 0 }}>
                          {done ? <CheckCircle2 size={15} /> : <Circle size={15} />}
                        </div>
                        <div
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: 7,
                            background: 'rgba(255,255,255,0.04)',
                            border: '1px solid rgba(255,255,255,0.08)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {ing.iconUrl && (
                            <img src={ing.iconUrl} alt="" style={{ width: 26, height: 26, objectFit: 'contain' }} />
                          )}
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              fontSize: 11.5,
                              fontWeight: 600,
                              color: '#fff',
                              lineHeight: 1.3,
                              textDecoration: done ? 'line-through' : 'none',
                            }}
                          >
                            {ing.name}
                          </div>
                          <div className="tabular-nums" style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--kg-accent)' }}>
                            ×{ing.quantity}{up > 0 ? ` = ${(up * ing.quantity).toLocaleString('fr-FR')} k` : ''}
                          </div>
                        </div>
                      </button>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingTop: 4, borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                        <span style={{ fontSize: 9.5, color: 'var(--kg-text-dim)' }}>Prix / unité (k)</span>
                        <input
                          type="number"
                          min={0}
                          placeholder="0"
                          value={up || ''}
                          onChange={(e) => updateUnitPrice(ing.id, Number(e.target.value) || 0)}
                          style={{
                            width: 82,
                            padding: '2px 6px',
                            borderRadius: 5,
                            background: 'rgba(0,0,0,0.55)',
                            border: '1px solid rgba(255,255,255,0.08)',
                            color: '#fff',
                            fontSize: 10.5,
                            textAlign: 'right',
                            outline: 'none',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        {ingredients.length > 0 && (
          <div
            style={{
              padding: '10px 15px',
              borderTop: '1px solid rgba(255,255,255,0.08)',
              background: 'rgba(8,10,16,0.65)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <span style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>
              Coche tes ressources ou envoie-les au Panier HDV global (`Alt+S`).
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <button
                type="button"
                className={`dofus-btn ${addedToCart ? 'dofus-btn-emerald' : ''}`}
                onClick={sendToGlobalCart}
              >
                {addedToCart ? <Check size={13} /> : <ShoppingBag size={13} />}
                {addedToCart ? 'Ajouté au Panier !' : '+ Panier HDV'}
              </button>
              <button type="button" className="dofus-btn dofus-btn-primary" onClick={copyShoppingList}>
                {copied ? <Check size={13} /> : <Copy size={13} />}
                {copied ? 'Copié !' : 'Copier'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
