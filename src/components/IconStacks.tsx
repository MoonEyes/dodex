import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { type CaptureCatalog, normalize } from '../services/captureImport';
import { type IconStack, doubleDoubts, otherPile, samePile, lookalikes } from '../services/iconMemory';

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
  const { names, twins } = useMemo(() => ({ names: new Map(catalog.items.map((i) => [i[0], i[1]])), twins: lookalikes(catalog) }), [catalog]);
  const open = stacks.find((s) => s.key === openKey);
  const doubts = useMemo(() => doubleDoubts(all), [all]);
  const double = open && doubts.get(open.key);
  // Objets proposés pour une icône à confirmer, avec ceux qui ont la même image
  const guessed = useMemo(() => {
    if (!open || open.itemId !== null) return [];
    const ids = (open.guesses ?? []).flatMap((id) => twins.get(id) ?? [id]);
    return [...new Set(ids)].slice(0, 8).map((id) => ({ id, name: names.get(id)! }));
  }, [open, twins, names]);

  // Au clavier : ouvrir une case mène à son nom, répondre ramène à la case
  const root = useRef<HTMLDivElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const back = useRef<number | null>(null);
  useEffect(() => { if (openKey !== null) nameInput.current?.focus(); }, [openKey]);
  useEffect(() => {
    if (back.current === null) return;
    root.current?.querySelector<HTMLButtonElement>(`[data-key="${back.current}"]`)?.focus();
    back.current = null;
  });

  const suggestions = useMemo(() => {
    const q = normalize(query);
    if (!q) {
      if (guessed.length) return guessed;
      const used = new Set(stacks.map((s) => s.itemId));
      return readItems.filter((i) => !used.has(i.id)).slice(0, 6);
    }
    const found = catalog.items.map(([id, name]) => ({ id, name, at: normalize(name).indexOf(q) })).filter((i) => i.at >= 0);
    return found.sort((a, b) => Math.min(a.at, 1) - Math.min(b.at, 1) || a.name.length - b.name.length).slice(0, 6);
  }, [query, catalog, readItems, stacks, guessed]);

  const change = (key: number, patch: Partial<IconStack>) => onChange(all.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  const toConfirm = (s: IconStack) => (s.itemId === null && !!s.guesses?.length) || doubts.has(s.key);
  const orange = (s: IconStack) => s.itemId === null || s.qty === null || !!s.atLeast || doubts.has(s.key);
  const questions = stacks.filter(toConfirm).length;
  const toCheck = stacks.filter((s) => orange(s) && !toConfirm(s)).length;

  return (
    <div ref={root} style={{ padding: 11, borderRadius: 8, background: 'rgba(0,0,0,0.32)', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <strong style={{ fontSize: 12.5, color: '#fff' }}>
        {stacks.length} cases relevées{questions > 0 && `, ${questions} à confirmer`}{toCheck > 0 && `, ${toCheck} à compléter`}
      </strong>
      <span style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>
        Clique une icône pour la nommer ou corriger sa quantité. DODEX retient tes réponses et demande quand il a un doute. Sans nom, elle est ignorée.
      </span>
      {questions > 0 && (
        <span style={{ fontSize: 11, color: DOUBT }}>
          Clique les icônes marquées « ? » pour répondre. Après un défilement, une case peut apparaître deux fois. Sans réponse, un objet proposé n'est pas enregistré, et d'une pile peut-être comptée deux fois seul le minimum sûr l'est.
        </span>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, maxHeight: 190, overflowY: 'auto' }}>
        {stacks.map((s) => {
          const name = s.itemId !== null ? names.get(s.itemId) ?? ''
            : s.guesses?.length ? `Icône à confirmer : ${names.get(s.guesses[0]) ?? ''} ?` : 'Icône à nommer';
          return (
            <button
              key={s.key}
              data-key={s.key}
              type="button"
              aria-pressed={s.key === openKey}
              aria-label={`${name}, quantité ${s.qty === null ? 'à vérifier' : s.atLeast ? `au moins ${s.qty}, à vérifier` : s.qty}${doubts.has(s.key) ? ', pile peut-être déjà comptée' : ''}`}
              title={name}
              onClick={() => { setOpenKey(s.key === openKey ? null : s.key); setQuery(''); }}
              style={{
                position: 'relative', width: 46, height: 46, padding: 0, borderRadius: 7, cursor: 'pointer', background: 'none', overflow: 'hidden',
                border: `2px ${s.key === openKey ? 'dashed' : 'solid'} ${orange(s) ? DOUBT : s.key === openKey ? 'var(--kg-accent)' : 'transparent'}`,
              }}
            >
              <img src={s.icon} alt="" style={{ width: '100%', height: '100%' }} />
              {toConfirm(s) && <span aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0, padding: '0 4px', fontSize: 11, fontWeight: 800, background: DOUBT, color: '#000' }}>?</span>}
              <span className="tabular-nums" style={{ position: 'absolute', right: 0, bottom: 0, padding: '0 3px', fontSize: 10, fontWeight: 700, background: 'rgba(0,0,0,0.8)', color: s.qty === null || s.atLeast ? DOUBT : '#fff' }}>
                {s.qty === null ? '?' : `${s.qty}${s.atLeast ? '+?' : ''}`}
              </span>
            </button>
          );
        })}
      </div>
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {double && (
            <div role="group" aria-label="Pile peut-être déjà comptée" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: 11.5, color: DOUBT }}>
              <img src={double.icon} alt="" width={30} height={30} />
              <span style={{ flex: '1 1 200px' }}>
                Tu as une autre pile de « {names.get(open.itemId!)} » ({double.qty ?? '?'}), jamais vue en même temps. Est-ce la même ?
              </span>
              <button type="button" className="dofus-btn" style={{ fontSize: 11, padding: '3px 7px' }} onClick={() => { onChange(samePile(all, open.key, double.key)); setOpenKey(null); back.current = double.key; }}>
                C'est la même pile
              </button>
              <button type="button" className="dofus-btn" style={{ fontSize: 11, padding: '3px 7px' }} onClick={() => { onChange(otherPile(all, open.key, double.key)); back.current = open.key; }}>
                C'est une pile en plus
              </button>
            </div>
          )}
          {guessed.length > 0 && <span style={{ fontSize: 11.5, color: DOUBT }}>Est-ce l'un de ces objets ? Clique le bon, ou écris son nom.</span>}
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              ref={nameInput}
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
              <button key={i.id} type="button" className="dofus-btn" style={{ fontSize: 11, padding: '3px 7px' }} onClick={() => { change(open.key, { itemId: i.id }); setQuery(''); back.current = open.key; }}>
                {i.name}
              </button>
            ))}
          </div>
          {open.atLeast && <span style={{ fontSize: 11, color: DOUBT }}>Deux lectures n'ont pas donné le même nombre : tu en as au moins {open.qty}. Saisis la quantité pour corriger.</span>}
          {open.itemId !== null && twins.has(open.itemId) && (
            <span style={{ fontSize: 11, color: DOUBT }}>D'autres objets ont la même icône : vérifie que c'est bien « {names.get(open.itemId)} ».</span>
          )}
        </div>
      )}
    </div>
  );
};
