import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { type CaptureCatalog, normalize } from '../services/captureImport';
import type { IconStack } from '../services/iconMemory';

interface IconStacksProps {
  stacks: IconStack[];
  catalog: CaptureCatalog;
  /** Objets dont le nom vient d'être lu en survolant : proposés en premier. */
  readItems: { id: number; name: string }[];
  onChange: (stacks: IconStack[]) => void;
}

const DOUBT = '#fbbf24';

/** Cases lues dans la banque ou l'inventaire. Orange : à nommer ou à vérifier. */
export const IconStacks: React.FC<IconStacksProps> = ({ stacks: all, catalog, readItems, onChange }) => {
  const stacks = useMemo(() => all.filter((s) => !s.removed), [all]);
  const [openKey, setOpenKey] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const { names, twins } = useMemo(() => {
    const byIcon = new Map<number, number>();
    for (const [, , iconId] of catalog.items) byIcon.set(iconId, (byIcon.get(iconId) ?? 0) + 1);
    return {
      names: new Map(catalog.items.map((i) => [i[0], i[1]])),
      twins: new Set(catalog.items.filter((i) => byIcon.get(i[2])! > 1).map((i) => i[0])),
    };
  }, [catalog]);
  const open = stacks.find((s) => s.key === openKey);

  const suggestions = useMemo(() => {
    const q = normalize(query);
    if (!q) {
      const used = new Set(stacks.map((s) => s.itemId));
      return readItems.filter((i) => !used.has(i.id)).slice(0, 6);
    }
    const found = catalog.items.map(([id, name]) => ({ id, name, at: normalize(name).indexOf(q) })).filter((i) => i.at >= 0);
    return found.sort((a, b) => Math.min(a.at, 1) - Math.min(b.at, 1) || a.name.length - b.name.length).slice(0, 6);
  }, [query, catalog, readItems, stacks]);

  const change = (key: number, patch: Partial<IconStack>) => onChange(all.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  const toCheck = stacks.filter((s) => s.itemId === null || s.qty === null || s.atLeast).length;

  return (
    <div style={{ padding: 11, borderRadius: 8, background: 'rgba(0,0,0,0.32)', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <strong style={{ fontSize: 12.5, color: '#fff' }}>
        {stacks.length} icônes lues{toCheck > 0 && `, ${toCheck} à compléter`}
      </strong>
      <span style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>
        Clique une icône pour la nommer ou corriger sa quantité. DODEX la reconnaîtra seul les prochaines fois. Sans nom, elle est ignorée.
      </span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, maxHeight: 190, overflowY: 'auto' }}>
        {stacks.map((s) => {
          const name = s.itemId === null ? 'Icône à nommer' : names.get(s.itemId) ?? '';
          return (
            <button
              key={s.key}
              type="button"
              aria-pressed={s.key === openKey}
              aria-label={`${name}, quantité ${s.qty === null ? 'à vérifier' : s.atLeast ? `au moins ${s.qty}, à vérifier` : s.qty}`}
              title={name}
              onClick={() => { setOpenKey(s.key === openKey ? null : s.key); setQuery(''); }}
              style={{
                position: 'relative', width: 46, height: 46, padding: 0, borderRadius: 7, cursor: 'pointer', background: 'none', overflow: 'hidden',
                border: `2px solid ${s.itemId === null || s.qty === null || s.atLeast ? DOUBT : s.key === openKey ? 'var(--kg-accent)' : 'transparent'}`,
              }}
            >
              <img src={s.icon} alt="" style={{ width: '100%', height: '100%' }} />
              <span className="tabular-nums" style={{ position: 'absolute', right: 0, bottom: 0, padding: '0 3px', fontSize: 10, fontWeight: 700, background: 'rgba(0,0,0,0.8)', color: s.qty === null || s.atLeast ? DOUBT : '#fff' }}>
                {s.qty === null ? '?' : `${s.qty}${s.atLeast ? '+?' : ''}`}
              </span>
            </button>
          );
        })}
      </div>
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              className="dofus-input"
              aria-label="Nom de l'objet"
              placeholder={open.itemId === null ? "Nom de l'objet" : names.get(open.itemId)}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{ flex: 1, minWidth: 0 }}
            />
            <input
              className="dofus-input"
              aria-label="Quantité"
              inputMode="numeric"
              placeholder="?"
              value={open.qty ?? ''}
              onChange={(e) => {
                const typed = e.target.value.replace(/\D/g, '');
                change(open.key, { edited: true, atLeast: false, qty: typed ? Math.min(1_000_000, Number(typed)) : null });
              }}
              style={{ width: 80, textAlign: 'right' }}
            />
            <button type="button" className="dofus-btn-icon" aria-label="Retirer cette icône" onClick={() => change(open.key, { removed: true })}>
              <X size={13} />
            </button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {suggestions.map((i) => (
              <button key={i.id} type="button" className="dofus-btn" style={{ fontSize: 11, padding: '3px 7px' }} onClick={() => { change(open.key, { itemId: i.id }); setQuery(''); }}>
                {i.name}
              </button>
            ))}
          </div>
          {open.atLeast && <span style={{ fontSize: 11, color: DOUBT }}>Une pile n'a pas pu être lue : tu en as au moins {open.qty}. Saisis le total pour corriger.</span>}
          {open.itemId !== null && twins.has(open.itemId) && (
            <span style={{ fontSize: 11, color: DOUBT }}>D'autres objets ont la même icône : vérifie que c'est bien « {names.get(open.itemId)} ».</span>
          )}
        </div>
      )}
    </div>
  );
};
