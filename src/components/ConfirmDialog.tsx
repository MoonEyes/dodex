import React, { useEffect, useId, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';

interface ConfirmDialogProps {
  title: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  children: React.ReactNode;
}

/** `<dialog>` natif : Échap annule, le focus reste dans la fenêtre et « Annuler » est sélectionné par défaut. */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({ title, confirmLabel, onConfirm, onCancel, children }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    const opener = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    cancelRef.current?.focus();
    return () => {
      dialog?.close();
      opener?.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      role="alertdialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      className="dofus-confirm"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
    >
      <h3 id={`${id}-title`}>
        <AlertTriangle size={16} aria-hidden="true" /> {title}
      </h3>
      <div id={`${id}-text`}>{children}</div>
      <footer>
        <button type="button" ref={cancelRef} className="dofus-btn" onClick={onCancel}>
          Annuler
        </button>
        <button type="button" className="dofus-btn dofus-btn-primary" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </footer>
    </dialog>
  );
};
