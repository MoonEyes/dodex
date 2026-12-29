import React, { useState } from 'react';
import { Check, ClipboardPaste } from 'lucide-react';
import { type PastedMatch, matchPasted, parsePastedList } from '../services/pasteList';

interface PasteListProps {
  label: string;
  placeholder: string;
  catalog: readonly (readonly [number, string, ...unknown[]])[];
  /** `replace` : les quantités collées remplacent celles des mêmes lignes, sinon elles s'ajoutent. */
  onApply: (found: PastedMatch['found'], replace: boolean) => boolean | void;
}

/** Colle une liste, relis ce qui est reconnu, puis valide. */
export const PasteList: React.FC<PasteListProps> = ({ label, placeholder, catalog, onApply }) => {
  const [text, setText] = useState('');
  const [result, setResult] = useState<PastedMatch | null>(null);

  const apply = (replace: boolean) => {
    if (!result || onApply(result.found, replace) === false) return;
    setResult(null);
    setText('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <textarea
        className="dofus-input"
        aria-label={label}
        rows={3}
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setResult(null);
        }}
        style={{ resize: 'vertical', fontSize: 12 }}
      />
      {!result ? (
        <button
          type="button"
          className="dofus-btn"
          style={{ alignSelf: 'flex-start' }}
          disabled={!text.trim() || !catalog.length}
          onClick={() => setResult(matchPasted(parsePastedList(text), catalog))}
        >
          <ClipboardPaste size={13} /> Lire la liste
        </button>
      ) : (
        <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 11.5 }}>
          <strong style={{ color: '#fff' }}>
            {result.found.length} reconnu{result.found.length > 1 ? 's' : ''}, {result.unknown.length} non reconnu{result.unknown.length > 1 ? 's' : ''}
          </strong>
          {result.found.length > 0 && (
            <div style={{ maxHeight: 110, overflowY: 'auto', color: 'var(--kg-text-muted)' }}>
              {result.found.map((f) => `${f.name} ×${f.qty}`).join(' · ')}
            </div>
          )}
          {result.unknown.length > 0 && (
            <div style={{ maxHeight: 70, overflowY: 'auto', color: '#fca5a5' }}>Ignorés : {result.unknown.join(' · ')}</div>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button type="button" className="dofus-btn dofus-btn-primary" disabled={!result.found.length} onClick={() => apply(false)}>
              <Check size={13} /> Ajouter à mes quantités
            </button>
            <button type="button" className="dofus-btn" disabled={!result.found.length} onClick={() => apply(true)}>
              Remplacer ces quantités
            </button>
            <button type="button" className="dofus-btn" onClick={() => setResult(null)}>Annuler</button>
          </div>
        </div>
      )}
    </div>
  );
};
