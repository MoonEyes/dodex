import React, { useEffect, useMemo, useState } from 'react';
import { ShoppingBag, X } from 'lucide-react';
import type { CharacterProfile, OwnedItem } from '../types/dofus';
import type { CaptureCatalog } from '../services/captureImport';
import { type RecipeRow, findCrafts } from '../services/crafts';
import { addItemsToShoppingList } from '../services/shoppingList';
import { PasteList } from './PasteList';

interface StockPanelProps {
  profile: CharacterProfile;
  update: (patch: Partial<CharacterProfile>) => void;
}

type Data = { items: CaptureCatalog['items']; byId: Map<number, CaptureCatalog['items'][number]>; recipes: RecipeRow[] };
const iconOf = (iconId: number) => `https://api.dofusdb.fr/img/items/${iconId}.png`;
const PAGE = 24;

export const StockPanel: React.FC<StockPanelProps> = ({ profile, update }) => {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [maxMissing, setMaxMissing] = useState(3);
  const [shown, setShown] = useState(PAGE);
  const [added, setAdded] = useState<number | null>(null);
  const items = profile.ownedItems ?? [];

  useEffect(() => {
    let active = true;
    Promise.all([import('../data/captureCatalog.json'), import('../data/recipes.json')])
      .then(([catalog, recipes]) => {
        if (!active) return;
        const list = (catalog.default as unknown as CaptureCatalog).items;
        setData({ items: list, byId: new Map(list.map((i) => [i[0], i])), recipes: recipes.default as unknown as RecipeRow[] });
      })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);

  const crafts = useMemo(
    () => (data ? findCrafts(data.recipes, new Map((profile.ownedItems ?? []).map((i) => [i.id, i.qty ?? 1])), maxMissing) : []),
    [data, profile.ownedItems, maxMissing]
  );
  const nameOf = (id: number) => data?.byId.get(id)?.[1] ?? `Objet ${id}`;

  const save = (next: Map<number, OwnedItem>) => update({ ownedItems: [...next.values()] });
  const setQty = (item: OwnedItem, qty: number) => save(new Map(items.map((i) => [i.id, i.id === item.id ? { ...i, qty } : i])));

  if (failed) return <p className="pg-empty">La liste des objets n'a pas pu être chargée. Relance DODEX.</p>;
  if (!data) return <p className="pg-empty">Chargement des objets…</p>;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 14, alignItems: 'start' }}>
      <section className="dofus-panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h3>Mes objets ({items.length})</h3>
        <PasteList
          label="Liste d'objets à coller"
          placeholder={'Un objet par ligne :\nBois de Frêne, 120'}
          catalog={data.items}
          onApply={(found, replace) => {
            const next = new Map(items.map((i) => [i.id, i]));
            for (const f of found) {
              const old = next.get(f.id);
              const qty = replace || !old ? f.qty : (old.qty ?? 1) + f.qty;
              next.set(f.id, { id: f.id, name: f.name, iconUrl: iconOf(data.byId.get(f.id)![2]), qty });
            }
            save(next);
          }}
        />
        <div style={{ maxHeight: 360, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {items.map((item) => (
            <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
              {item.iconUrl && <img src={item.iconUrl} alt="" loading="lazy" style={{ width: 24, height: 24, objectFit: 'contain' }} />}
              <span style={{ flex: 1, minWidth: 0 }}>{item.name}</span>
              <input
                className="dofus-input"
                inputMode="numeric"
                aria-label={`Quantité de ${item.name}`}
                placeholder="1 ?"
                value={item.qty ?? ''}
                onChange={(e) => setQty(item, Math.min(1_000_000, Number(e.target.value.replace(/\D/g, '')) || 0))}
                style={{ width: 74, textAlign: 'right', padding: '4px 7px' }}
              />
              <button type="button" className="dofus-btn-icon" aria-label={`Retirer ${item.name}`} onClick={() => save(new Map(items.filter((i) => i.id !== item.id).map((i) => [i.id, i])))}>
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="pg-tools" style={{ margin: 0 }}>
          <h3>Que crafter avec ça ? ({crafts.length})</h3>
          <select aria-label="Ingrédients manquants acceptés" value={maxMissing} onChange={(e) => { setMaxMissing(Number(e.target.value)); setShown(PAGE); }}>
            <option value={0}>Réalisables maintenant</option>
            <option value={1}>Au plus 1 ingrédient manquant</option>
            <option value={3}>Au plus 3 ingrédients manquants</option>
          </select>
        </div>
        {!crafts.length && <p className="pg-empty">{items.length ? 'Aucune recette avec ces objets.' : 'Colle ta liste ou remplis tes objets depuis Dofus pour voir les recettes.'}</p>}
        {crafts.slice(0, shown).map((c) => (
          <div key={c.resultId} className="dofus-panel" style={{ padding: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src={iconOf(data.byId.get(c.resultId)?.[2] ?? 0)} alt="" loading="lazy" style={{ width: 34, height: 34, objectFit: 'contain' }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <strong style={{ fontSize: 12.5 }}>{nameOf(c.resultId)}</strong>
              <p style={{ margin: 0 }}>
                Niv. {c.level} · {c.missing.length ? `manque ${c.missing.map((m) => `${m.qty} ${nameOf(m.id)}`).join(', ')}` : `réalisable ${c.times} fois`}
              </p>
            </div>
            {c.missing.length > 0 && (
              <button
                type="button"
                className="dofus-btn"
                title="Ajouter ce qui manque au panier HDV"
                onClick={() => {
                  addItemsToShoppingList(
                    profile.id,
                    c.missing.map((m) => ({ itemId: m.id, name: nameOf(m.id), qty: m.qty, iconUrl: iconOf(data.byId.get(m.id)?.[2] ?? 0) })),
                    nameOf(c.resultId)
                  );
                  setAdded(c.resultId);
                }}
              >
                <ShoppingBag size={13} /> {added === c.resultId ? 'Ajouté' : 'Panier'}
              </button>
            )}
          </div>
        ))}
        {crafts.length > shown && <button type="button" className="dofus-btn" onClick={() => setShown((n) => n + PAGE)}>Voir plus</button>}
      </section>
    </div>
  );
};
