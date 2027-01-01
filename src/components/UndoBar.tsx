import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, X } from 'lucide-react';
import { type UndoEntry, type UndoKind, dismissLost, dropUndo, subscribeUndo, takeFresh, undoView } from '../services/undo';
import './UndoBar.css';

interface UndoBarProps {
  profileId: string;
  kind: UndoKind;
  onUndo: (entry: UndoEntry) => void;
}

/** Une seule pile en bas de l'écran : les barres s'empilent au lieu de se cacher. */
function stack(): HTMLElement {
  let el = document.querySelector<HTMLElement>('.dodex-undo-stack');
  if (!el) {
    el = document.createElement('div');
    el.className = 'dodex-undo-stack';
    document.body.appendChild(el);
  }
  return el;
}

/** La même barre pour tous les gestes annulables. Elle reste tant qu'on n'a pas annulé ou fermé. */
export const UndoBar: React.FC<UndoBarProps> = ({ profileId, kind, onUndo }) => {
  const view = useSyncExternalStore(subscribeUndo, () => undoView(profileId, kind));
  const { entry, lost } = JSON.parse(view) as { entry: UndoEntry | null; lost: boolean };
  const button = useRef<HTMLButtonElement>(null);

  // Le bouton du geste disparaît souvent : le clavier retrouve « Annuler »
  useEffect(() => {
    if (!entry || !takeFresh(entry.id)) return;
    // Un geste frais ne doit pas interrompre une saisie ou reprendre le focus d'un dialogue.
    const active = document.activeElement;
    if (document.querySelector('dialog[open]')) return;
    const modalSelector = '[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]';
    if (active instanceof HTMLElement && active.closest(modalSelector)) return;
    // Un modal ARIA visible a la même priorité qu'un dialogue natif, même si
    // son gestionnaire n'a pas encore posé le focus. Ignorer les modals masqués.
    const visibleModal = Array.from(document.querySelectorAll<HTMLElement>(modalSelector)).some((modal) => {
      for (let el: HTMLElement | null = modal; el; el = el.parentElement) {
        if (el.hasAttribute('hidden') || el.hasAttribute('inert') || el.getAttribute('aria-hidden') === 'true') return false;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') return false;
      }
      return true;
    });
    if (visibleModal) return;
    if (active instanceof HTMLElement) {
      const editable = active.closest('[contenteditable]');
      const editableMode = editable?.getAttribute('contenteditable')?.toLowerCase();
      const typingInput = active instanceof HTMLInputElement
        && !['button', 'submit', 'reset', 'checkbox', 'radio', 'file', 'image', 'range', 'color', 'hidden'].includes(active.type);
      if (typingInput || active.isContentEditable || editableMode === '' || editableMode === 'true'
        || editableMode === 'plaintext-only'
        || active.closest('textarea, select, [role="textbox"], [role="searchbox"], [role="combobox"], [role="spinbutton"]')) return;
    }
    button.current?.focus();
  }, [entry?.id]);

  if (!entry && !lost) return null;
  return createPortal(
    <>
      {lost && (
        <div className="dodex-undo dofus-panel-accent" role="status">
          <span>« Annuler » n'est plus proposé pour ce geste : DODEX n'a pas pu l'enregistrer.</span>
          <button type="button" className="dofus-btn-icon" aria-label="Fermer le message" title="Fermer le message" onClick={() => dismissLost(profileId, kind)}>
            <X size={13} />
          </button>
        </div>
      )}
      {entry && (
        <div className="dodex-undo dofus-panel-accent" role="status">
          <span>{entry.label}</span>
          <button
            ref={button}
            type="button"
            className="dofus-btn dofus-btn-primary"
            onClick={() => {
              // La trace d'abord : la restauration ne doit pas la prendre pour une retouche
              dropUndo(profileId, entry.id);
              onUndo(entry);
            }}
          >
            <RotateCcw size={13} aria-hidden="true" /> Annuler
          </button>
          <button type="button" className="dofus-btn-icon" aria-label="Fermer sans annuler" title="Fermer sans annuler" onClick={() => dropUndo(profileId, entry.id)}>
            <X size={13} />
          </button>
        </div>
      )}
    </>,
    stack()
  );
};
