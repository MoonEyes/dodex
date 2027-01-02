import React, { useState } from 'react';
import { Copy, Package, Plus } from 'lucide-react';
import { Check, CheckCircle2, Circle, Coins, ShoppingBag, Trash2 } from './DofusGlyphs';
import { addItemsToShoppingList, useShoppingList } from '../services/shoppingList';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import { CoordChip } from './CoordChip';

interface ShoppingListPanelProps {
  profileId: string;
  compact?: boolean;
  onTravel: (x: number, y: number, label?: string) => void;
}

export const ShoppingListPanel: React.FC<ShoppingListPanelProps> = ({
  profileId,
  compact = false,
  onTravel,
}) => {
  const {
    items,
    pendingCount,
    totalRemainingKamas,
    toggleItem,
    removeItem,
    clearChecked,
    clearAll,
    getPrice,
    setPrice,
  } = useShoppingList(profileId);

  const [manualName, setManualName] = useState('');
  const [manualQty, setManualQty] = useState(1);
  const [copied, setCopied] = useState(false);

  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim() || !Number.isFinite(manualQty)) return;
    addItemsToShoppingList(profileId, [{ name: manualName.trim(), qty: Math.max(1, manualQty) }], 'Ajout manuel');
    setManualName('');
    setManualQty(1);
  };

  const handleCopy = () => {
    const remaining = items.filter((i) => !i.checked);
    const lines = remaining.map((i) => `- ${i.qty}x ${i.name}`);
    const text = `Panier HDV DODEX (${remaining.length} ressources):\n${lines.join('\n')}`;
    if (window.krosmoAPI) window.krosmoAPI.copyText(text);
    else navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const checkedCount = items.length - pendingCount;
  const totalUnavailable = !Number.isFinite(totalRemainingKamas);

  return (
    <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
      {/* Header Summary + HDV Quick Coords */}
      <div className="dodex-surface-quiet" style={{ padding: compact ? '9px 10px' : '11px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <img src={DOFUS_UI_ICONS.hdvBourse} alt="" style={{ width: 17, height: 17, objectFit: 'contain' }} />
            <span style={{ fontSize: 12, fontWeight: 800, color: '#fff' }}>
              Panier HDV ({pendingCount})
            </span>
          </div>
          {(totalUnavailable || totalRemainingKamas > 0) && (
            <span
              role={totalUnavailable ? 'status' : undefined}
              className="tabular-nums"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 11,
                fontWeight: 800,
                color: '#fbbf24',
              }}
            >
              <Coins size={11} />
              {totalUnavailable ? 'Total HDV indisponible' : `${totalRemainingKamas.toLocaleString('fr-FR')} k`}
            </span>
          )}
        </div>

        {/* 1-click Auto-Travel to Major Resource HDVs */}
        <div className={compact?'dd-places':undefined} style={compact?undefined:{display:'flex',flexWrap:'wrap',gap:4}}>
          {[{x:-32,y:-55,name:'Bonta'},{x:-25,y:36,name:'Brâkmar'},{x:4,y:-17,name:'Astrub'}].map(p=>
            <div key={p.name}>{compact&&<strong>{p.name}</strong>}<CoordChip {...p} label={'HDV '+p.name} onTravel={onTravel} compact/></div>)}
        </div>
      </div>

      {/* Quick Manual Add */}
      <form onSubmit={handleAddManual} style={{ display: 'flex', gap: 5 }}>
        <input
          type="text"
          className="dofus-input"
          style={{ flex: 1, padding: '5px 8px', fontSize: 11 }}
          placeholder="Ajouter une ressource…"
          value={manualName}
          onChange={(e) => setManualName(e.target.value)}
        />
        <input
          type="number"
          min={1}
          max={9999}
          className="dofus-input tabular-nums"
          style={{ width: 52, padding: '5px 6px', fontSize: 11, textAlign: 'center' }}
          aria-label="Quantité" value={manualQty}
          onChange={(e) => {
            const input = e.currentTarget;
            const qty = Number(input.value);
            if (!input.validity.badInput && Number.isFinite(qty)) setManualQty(Math.max(1, qty || 1));
          }}
        />
        <button type="submit" className="dofus-btn dofus-btn-primary" style={{ padding: '5px 8px', fontSize: 11 }} title="Ajouter">
          <Plus size={12} />
        </button>
      </form>

      {/* Toolbar */}
      {items.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className="dofus-btn" style={{ padding: '3.5px 8px', fontSize: 10 }} onClick={handleCopy}>
            {copied ? <Check size={11} style={{ color: '#34d399' }} /> : <Copy size={11} />}
            {copied ? 'Copié' : 'Copier'}
          </button>
          <div style={{ display: 'flex', gap: 5 }}>
            {checkedCount > 0 && (
              <button type="button" className="dofus-btn" style={{ padding: '3.5px 8px', fontSize: 10 }} onClick={clearChecked}>
                Retirer cochés ({checkedCount})
              </button>
            )}
            <button
              type="button"
              className="dofus-btn"
              style={{ padding: '3.5px 8px', fontSize: 10, color: '#fda4af' }}
              onClick={clearAll}
            >
              Vider
            </button>
          </div>
        </div>
      )}

      {/* Items List */}
      {items.length === 0 ? (
        <div
          className="dodex-surface-quiet"
          style={{
            padding: '18px 12px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <Package size={20} style={{ color: 'var(--kg-text-dim)' }} />
          <div style={{ fontSize: 11.5, fontWeight: 700, color: '#d7d5e2' }}>Panier HDV vide</div>
          <p style={{ fontSize: 10.5, color: 'var(--kg-text-muted)', lineHeight: 1.45 }}>
            Clique sur <strong>+ Panier HDV</strong> depuis une recette de craft, une clé de donjon ou l'Almanax 7j pour tout regrouper ici.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {items.map((it) => {
            const unitPrice = getPrice(it);
            return (
              <div
                key={it.key}
                className="dodex-surface-quiet"
                style={{
                  padding: '7px 8px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  opacity: it.checked ? 0.55 : 1,
                  borderColor: it.checked ? 'rgba(16,185,129,0.34)' : undefined,
                }}
              >
                <button
                  type="button"
                  onClick={() => toggleItem(it.key)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', flexShrink: 0 }}
                  title={it.checked ? 'Marquer à acheter' : 'Marquer en banque / acheté'}
                >
                  {it.checked ? (
                    <CheckCircle2 size={15} style={{ color: '#10b981' }} />
                  ) : (
                    <Circle size={15} style={{ color: 'var(--kg-text-dim)' }} />
                  )}
                </button>

                {it.iconUrl && (
                  <img
                    src={it.iconUrl}
                    alt=""
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    style={{ width: 22, height: 22, objectFit: 'contain', flexShrink: 0 }}
                  />
                )}

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: '#fff',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      textDecoration: it.checked ? 'line-through' : 'none',
                    }}
                    title={it.name}
                  >
                    <span className="tabular-nums" style={{ color: 'var(--kg-accent)', marginRight: 4 }}>
                      {it.qty}×
                    </span>
                    {it.name}
                  </div>
                  {it.sources.length > 0 && (
                    <div
                      style={{
                        fontSize: 9.5,
                        color: 'var(--kg-text-dim)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {it.sources.join(' · ')}
                    </div>
                  )}
                </div>

                {/* Inline Unit Kamas Price */}
                <input
                  type="number"
                  min={0}
                  placeholder="k/u"
                  title="Prix unitaire HDV (Kamas)"
                  className="dofus-input tabular-nums"
                  style={{ width: 70, padding: '3px 6px', fontSize: 10, textAlign: 'right' }}
                  value={unitPrice || ''}
                  onChange={(e) => {
                    const input = e.currentTarget;
                    const price = Number(input.value);
                    // Une saisie incomplète ou hors domaine ne vaut pas zéro.
                    // Vider volontairement le prix conserve le comportement actuel.
                    if (!input.validity.badInput && Number.isFinite(price) && price >= 0) setPrice(it, price);
                  }}
                />

                <button
                  type="button"
                  onClick={() => removeItem(it.key)}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'var(--kg-text-dim)',
                    padding: 2,
                    display: 'flex',
                    flexShrink: 0,
                  }}
                  title="Supprimer du panier"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
