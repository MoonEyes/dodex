import React from 'react';

interface QuestsBeforePromptProps {
  questName: string;
  missing: { id: number; name: string }[];
  onAccept: () => void;
  onDismiss: () => void;
}

/** Après une quête cochée : propose de valider celles que le jeu impose avant. */
export const QuestsBeforePrompt: React.FC<QuestsBeforePromptProps> = ({ questName, missing, onAccept, onDismiss }) => {
  const descriptionId = React.useId();
  return (
  <div
    role="alertdialog"
    aria-label="Quêtes préalables"
    aria-describedby={descriptionId}
    className="dofus-panel-accent"
    style={{ position: 'fixed', left: '50%', bottom: 18, transform: 'translateX(-50%)', zIndex: 8500, width: 'min(420px, calc(100% - 20px))', padding: 13, display: 'flex', flexDirection: 'column', gap: 8 }}
  >
    <strong style={{ fontSize: 12.5, color: '#fff' }}>
      {missing.length === 1 ? 'Valider aussi la quête d’avant ?' : `Valider aussi les ${missing.length} quêtes d’avant ?`}
    </strong>
    <p id={descriptionId} style={{ fontSize: 11.5, color: 'var(--kg-text-muted)', maxHeight: 84, overflowY: 'auto', margin: 0 }}>
      Le jeu {missing.length === 1 ? 'l’impose' : 'les impose'} avant « {questName} » : {missing.map((q) => q.name).join(' · ')}
    </p>
    <div style={{ display: 'flex', gap: 7 }}>
      <button type="button" className="dofus-btn dofus-btn-primary" onClick={onAccept}>{missing.length === 1 ? 'Valider' : 'Tout valider'}</button>
      <button type="button" className="dofus-btn" onClick={onDismiss}>Non</button>
    </div>
  </div>
  );
};
