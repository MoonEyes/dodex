import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Copy, Hammer, Package, X } from 'lucide-react';
import { Check, CheckCircle2, Circle, Coins, Loader2, ShoppingBag } from './DofusGlyphs';
import { addItemsToShoppingList, loadHdvUnitPrices, notifyShoppingListChanged } from '../services/shoppingList';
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

// Un prix connu, même nul, est distinct d'une absence ou d'une valeur invalide.
// Aucun coût partiel ou hors des nombres finis ne peut justifier une rentabilité.
function prixUnitaireConnu(unitPrices: Record<string, number>, id: number): number | undefined {
  if (!Object.prototype.hasOwnProperty.call(unitPrices, id)) return undefined;
  const prix = unitPrices[id];
  return Number.isFinite(prix) && prix >= 0 ? prix : undefined;
}

function quantiteValide(quantite: number): boolean {
  return Number.isFinite(quantite) && quantite >= 0;
}

function quantitesTransferables(ingredients: RecipeIngredient[]): boolean {
  return ingredients.every(ing => quantiteValide(ing.quantity));
}

function coutIngredient(quantite: number, prixUnitaire: number | undefined): number | null {
  if (!quantiteValide(quantite) || prixUnitaire === undefined || !Number.isFinite(prixUnitaire) || prixUnitaire < 0) return null;
  const cout = quantite * prixUnitaire;
  return Number.isFinite(cout) ? cout : null;
}

function coutTotalCraft(ingredients: RecipeIngredient[], unitPrices: Record<string, number>): number | null {
  return ingredients.reduce<number | null>((sum, ing) => {
    const cout = coutIngredient(ing.quantity, prixUnitaireConnu(unitPrices, ing.id));
    if (sum === null || cout === null) return null;
    const total = sum + cout;
    return Number.isFinite(total) ? total : null;
  }, 0);
}

// Un champ vide signifie « inconnu », un zéro saisi est un prix connu.
// Une saisie invalide ne doit pas effacer le dernier prix valable.
function prixSaisi(input: HTMLInputElement): number | null | undefined {
  if (input.validity?.badInput) return null;
  if (input.value === '') return undefined;
  const prix = Number(input.value);
  return !Number.isFinite(prix) || prix < 0 ? null : prix;
}

function economieCraft(prixHdv: number, cout: number | null): number | null {
  if (!Number.isFinite(prixHdv) || prixHdv <= 0 || cout === null || !Number.isFinite(cout) || cout <= 0) return null;
  const economie = prixHdv - cout;
  return Number.isFinite(economie) ? economie : null;
}

// Chaque identité de recette possède une session de chargement et d'actions propre.
// A → B → A remonte A : aucun ancien reçu ni callback de B n'est réutilisé.
export const CraftOverlayModal: React.FC<CraftOverlayModalProps> = (props) => {
  const sessionProps = props.mode === 'single'
    ? { ...props, buildItemIds: undefined }
    : { ...props, itemId: undefined };
  const key = props.mode === 'single'
    ? `single:${props.itemId ?? ''}`
    : `full-build:${(props.buildItemIds ?? []).join(',')}`;
  return <CraftOverlayModalSession key={key} {...sessionProps} />;
};

const CraftOverlayModalSession: React.FC<CraftOverlayModalProps> = ({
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
  const [cartFeedback, setCartFeedback] = useState<'idle' | 'added' | 'empty'>('idle');
  const active = useRef(false);
  const cartTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cleanup synchrone lors du remplacement de la session : même un callback
  // déjà capturé ne doit pas exporter les anciennes ressources après démontage.
  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      if (cartTimer.current !== null) clearTimeout(cartTimer.current);
      if (copyTimer.current !== null) clearTimeout(copyTimer.current);
    };
  }, []);
  const [unitPrices, setUnitPrices] = useState<Record<string, number>>(() => loadHdvUnitPrices());
  const [hdvBuyPrice, setHdvBuyPrice] = useState<number>(0);

  useEffect(() => {
    const refreshPrices = () => {
      if (active.current) setUnitPrices(loadHdvUnitPrices());
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'dodex_hdv_prices_v1' || e.key === null) refreshPrices();
    };
    window.addEventListener('dodex:shopping-list-updated', refreshPrices);
    window.addEventListener('storage', onStorage);
    // Fermer l'intervalle entre l'initialisation et l'abonnement.
    refreshPrices();
    return () => {
      window.removeEventListener('dodex:shopping-list-updated', refreshPrices);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const updateUnitPrice = (id: number, price: number | undefined) => {
    // Une ancienne session démontée ne doit ni lire ni sauvegarder les prix.
    if (!active.current) return;
    // Un autre éditeur a pu écrire depuis le dernier rendu, même sans notification.
    // Ne jamais réécrire l'instantané React : fusionner le seul prix édité.
    let latest: Record<string, unknown>;
    try {
      const raw = localStorage.getItem('dodex_hdv_prices_v1');
      const parsed: unknown = raw === null ? {} : JSON.parse(raw);
      // Un stockage illisible n'autorise pas son écrasement par une saisie.
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
      latest = parsed as Record<string, unknown>;
    } catch {
      return;
    }
    const present = Object.prototype.hasOwnProperty.call(latest, id);
    if (price === undefined ? !present : present && latest[id] === price) {
      setUnitPrices(loadHdvUnitPrices());
      return;
    }
    // Garder aussi les anciennes entrées non affichées : seule celle éditée
    // est modifiée, le lecteur commun filtre les prix pour les deux surfaces.
    const next = { ...latest };
    if (price === undefined) delete next[id];
    else next[id] = price;
    try {
      // Conserver les fractions et la suppression, distincte du prix nul.
      localStorage.setItem('dodex_hdv_prices_v1', JSON.stringify(next));
    } catch {
      // Un refus de stockage ne constitue pas un prix enregistré.
      setUnitPrices(loadHdvUnitPrices());
      return;
    }
    setUnitPrices(loadHdvUnitPrices());
    notifyShoppingListChanged();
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
        .catch(() => {
          if (mounted) setSingleRecipe(null);
        })
        .finally(() => {
          if (mounted) setLoading(false);
        });
    } else if (mode === 'full-build' && buildItemIds.length > 0) {
      fetchRecipesBatch(buildItemIds)
        .then((list) => {
          if (mounted) setBuildRecipes(list);
        })
        .catch(() => {
          if (mounted) setBuildRecipes([]);
        })
        .finally(() => {
          if (mounted) setLoading(false);
        });
    } else {
      setLoading(false);
    }

    return () => { mounted = false; };
  }, [mode, itemId, buildItemIds.join(',')]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => { window.removeEventListener('keydown', onEsc); };
  }, [onClose]);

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
          // Une quantité invalide ne doit pas devenir valide en s'ajoutant à une autre.
          existing.quantity = quantiteValide(existing.quantity) && quantiteValide(ing.quantity)
            ? existing.quantity + ing.quantity : NaN;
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

  // Les deux actions exportent des lignes entières, indépendamment de leurs prix.
  const remaining = ingredients.filter((i) => !checkedIds.includes(i.id));
  const cartQuantitiesValid = quantitesTransferables(remaining);
  const copyQuantitiesValid = quantitesTransferables(ingredients);

  const recipeReady = !loading && ingredients.length > 0;

  const sendToGlobalCart = () => {
    if (!active.current || !recipeReady || !remaining.length || !cartQuantitiesValid) return;
    const profileId = localStorage.getItem('krosmoguide_active_profile_v1') || 'profile-main-1';
    const source =
      mode === 'single'
        ? singleRecipe?.resultName || itemName || 'Craft'
        : buildName || 'Build complet';
    const added = addItemsToShoppingList(
      profileId,
      remaining.map((i) => ({ itemId: i.id, name: i.name, qty: i.quantity, iconUrl: i.iconUrl })),
      source
    );
    setCartFeedback(added > 0 ? 'added' : 'empty');
    if (cartTimer.current !== null) clearTimeout(cartTimer.current);
    cartTimer.current = setTimeout(() => {
      cartTimer.current = null;
      if (active.current) setCartFeedback('idle');
    }, 2200);
  };

  const copyShoppingList = () => {
    if (!active.current || !recipeReady || !copyQuantitiesValid) return;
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
    if (copyTimer.current !== null) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => {
      copyTimer.current = null;
      if (active.current) setCopied(false);
    }, 2000);
  };

  const pct = ingredients.length ? Math.round((checkedIds.length / ingredients.length) * 100) : 0;
  const totalCraftCost = coutTotalCraft(ingredients, unitPrices);
  const craftSavings = economieCraft(hdvBuyPrice, totalCraftCost);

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
                    {totalCraftCost === null ? 'Estimation indisponible' : totalCraftCost.toLocaleString('fr-FR')} {totalCraftCost !== null && <span style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>kamas</span>}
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
                      onChange={(e) => {
                        const prix = prixSaisi(e.target);
                        if (prix !== null) setHdvBuyPrice(prix ?? 0);
                      }}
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
                  const up = prixUnitaireConnu(unitPrices, ing.id);
                  const cout = coutIngredient(ing.quantity, up);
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
                            ×{quantiteValide(ing.quantity) ? ing.quantity : '—'}{cout === null ? ' · Coût indisponible' : ` = ${cout.toLocaleString('fr-FR')} k`}
                          </div>
                        </div>
                      </button>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingTop: 4, borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                        <span style={{ fontSize: 9.5, color: 'var(--kg-text-dim)' }}>Prix / unité (k)</span>
                        <input
                          type="number"
                          min={0}
                          placeholder="Non saisi"
                          value={up ?? ''}
                          aria-label={`Prix / unité (k) : ${ing.name}`}
                          onChange={(e) => {
                            const prix = prixSaisi(e.target);
                            if (prix !== null) updateUnitPrice(ing.id, prix);
                          }}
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
        {recipeReady && (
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
              {!copyQuantitiesValid
                ? cartQuantitiesValid
                  ? 'Quantités invalides : copie impossible. Le panier exclut les ressources déjà cochées.'
                  : 'Quantités invalides : vérifie les ressources avant copie ou envoi au panier.'
                : 'Coche tes ressources ou envoie-les au Panier HDV global (`Alt+S`).'}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <button
                type="button"
                className={`dofus-btn ${cartFeedback === 'added' ? 'dofus-btn-emerald' : ''}`}
                onClick={sendToGlobalCart}
                disabled={!cartQuantitiesValid}
              >
                {cartFeedback === 'added' ? <Check size={13} /> : <ShoppingBag size={13} />}
                <span aria-live="polite">{cartFeedback === 'added' ? 'Ajouté au Panier !' : cartFeedback === 'empty' ? 'Aucun article ajouté' : '+ Panier HDV'}</span>
              </button>
              <button type="button" className="dofus-btn dofus-btn-primary" onClick={copyShoppingList} disabled={!copyQuantitiesValid}>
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
