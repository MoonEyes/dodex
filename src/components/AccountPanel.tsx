import React from 'react';
import { Cloud, LogOut, RefreshCw, Trash2 } from 'lucide-react';
import type { AccountSync } from '../hooks/useAccountSync';

const PRIVACY_URL = 'https://haylowof-pixel.github.io/dodex/confidentialite.html';

export const AccountPanel: React.FC<{ account: AccountSync }> = ({ account }) => {
  const { status, busy, error, lastSync } = account;
  if (!status?.configured) return null;
  const openPrivacy = () => void window.krosmoAPI?.openExternal(PRIVACY_URL);

  return (
    <div className="dofus-panel" style={{ padding: 15, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontSize: 13.5, fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: 7 }}>
        <Cloud size={15} style={{ color: 'var(--kg-accent)' }} />
        {status.connected ? `Compte DODEX : ${status.name}` : 'Compte DODEX'}
      </div>
      <div style={{ fontSize: 12, color: 'var(--kg-text-muted)', lineHeight: 1.5 }}>
        {status.connected
          ? 'Tes personnages et ta progression s’enregistrent tout seuls sur ton compte, moins d’une minute après chaque changement.'
          : 'Connecte-toi avec Discord pour retrouver tes personnages et ta progression sur n’importe quel PC avec DODEX. C’est gratuit et facultatif. DODEX reçoit ton identifiant, ton pseudo et ton e-mail Discord, jamais ton mot de passe.'}
      </div>
      {error && <div role="alert" style={{ fontSize: 12, color: '#fda4af' }}>{error}</div>}
      {status.connected && !error && lastSync > 0 && (
        <div style={{ fontSize: 11.5, color: '#6ee7b7' }}>À jour depuis le {new Date(lastSync).toLocaleString('fr-FR')}</div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {!status.connected && busy !== 'signin' && (
          <button type="button" className="dofus-btn dofus-btn-primary" onClick={account.signIn} disabled={busy !== null}>
            Se connecter avec Discord
          </button>
        )}
        {busy === 'signin' && (
          <button type="button" className="dofus-btn" onClick={account.cancelSignIn}>
            Annuler (connexion ouverte dans ton navigateur)
          </button>
        )}
        {status.connected && (
          <>
            <button type="button" className="dofus-btn dofus-btn-primary" onClick={account.syncNow} disabled={busy !== null}>
              <RefreshCw size={13} style={busy === 'sync' ? { animation: 'spin 1s linear infinite' } : undefined} /> Synchroniser
            </button>
            <button type="button" className="dofus-btn" onClick={account.signOut} disabled={busy !== null}>
              <LogOut size={13} /> Se déconnecter
            </button>
            <button
              type="button"
              className="dofus-btn"
              disabled={busy !== null}
              onClick={() => {
                if (window.confirm('Supprimer définitivement ton compte DODEX et la sauvegarde en ligne ?\n\nTa progression reste sur ce PC, mais tu ne pourras plus la récupérer ailleurs.')) void account.deleteAccount();
              }}
            >
              <Trash2 size={13} /> Supprimer mon compte
            </button>
          </>
        )}
        <button type="button" className="dofus-btn" onClick={openPrivacy}>Confidentialité</button>
      </div>
    </div>
  );
};
