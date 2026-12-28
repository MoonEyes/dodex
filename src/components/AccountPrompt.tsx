import React from 'react';
import type { AccountSync } from '../hooks/useAccountSync';

/** Le compte contient une autre version : le joueur choisit laquelle garder. */
export const AccountPrompt: React.FC<{ account: AccountSync }> = ({ account }) => {
  const { decision, busy, error } = account;
  if (!decision) return null;
  const date = new Date(decision.save.updated_at).toLocaleString('fr-FR');
  const conflict = decision.kind === 'conflict';

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 120, display: 'grid', placeItems: 'center', background: 'rgba(0,0,0,0.7)', padding: 20 }}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="account-prompt-title" className="dofus-panel" style={{ maxWidth: 480, padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div id="account-prompt-title" style={{ fontSize: 16, fontWeight: 800, color: '#fff' }}>
          {conflict ? 'Deux progressions différentes' : 'Progression plus récente sur ton compte'}
        </div>
        <div style={{ fontSize: 13, color: 'var(--kg-text-muted)', lineHeight: 1.55 }}>
          {conflict
            ? `Ce PC et ton compte (sauvegarde du ${date}) ont changé chacun de leur côté. Laquelle veux-tu garder ? L’autre sera remplacée.`
            : `Un autre PC a enregistré ta progression le ${date}. DODEX va se recharger pour l’afficher.`}
          {' '}Si tu prends celle du compte, une copie des données de ce PC est gardée dans Paramètres &gt; Sauvegardes.
        </div>
        {error && <div role="alert" style={{ fontSize: 12.5, color: '#fda4af' }}>{error}</div>}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' }}>
          {conflict && (
            <button type="button" className="dofus-btn" onClick={account.keepPc} disabled={busy !== null}>Garder ce PC</button>
          )}
          <button type="button" className="dofus-btn dofus-btn-primary" onClick={account.takeAccount} disabled={busy !== null}>Prendre celle du compte</button>
        </div>
      </div>
    </div>
  );
};
