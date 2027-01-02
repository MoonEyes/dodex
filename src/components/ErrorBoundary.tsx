import React from 'react';
import { downloadBackup } from '../services/backup';

interface Props {
  children: React.ReactNode;
  /** Plein écran : la fenêtre entière est tombée, la barre de titre avec. */
  fullScreen?: boolean;
  onLeave?: () => void;
  leaveLabel?: string;
}

const noDrag = { WebkitAppRegion: 'no-drag' } as React.CSSProperties;
const button: React.CSSProperties = {
  ...noDrag, padding: '8px 14px', borderRadius: 9, border: '1px solid rgba(255,255,255,0.18)',
  background: 'rgba(255,255,255,0.06)', color: '#fff', font: 'inherit', fontWeight: 700, cursor: 'pointer',
};

/** Écran de secours : une erreur d'affichage ne doit ni vider la fenêtre ni faire perdre les données. */
export class ErrorBoundary extends React.Component<Props, { errorMessage: string | null; saved: boolean }> {
  state = { errorMessage: null as string | null, saved: false };

  static getDerivedStateFromError(error: unknown) {
    // React may catch any thrown value. Keep the sentinel distinct from that value.
    let errorMessage = 'Erreur inconnue';
    try {
      if (error !== null && (typeof error === 'object' || typeof error === 'function')) {
        const message = (error as { message?: unknown }).message;
        if (typeof message === 'string') errorMessage = message.slice(0, 300);
      }
    } catch { /* a throwing property must not crash the fallback */ }
    return { errorMessage };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    console.error('Écran de secours :', error, info.componentStack);
  }

  render() {
    const { errorMessage, saved } = this.state;
    if (errorMessage === null) return this.props.children;
    const { fullScreen, onLeave, leaveLabel } = this.props;
    return (
      <div role="alert" style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12,
        textAlign: 'center', padding: 24, color: '#eceaf4', overflow: 'auto',
        ...(fullScreen ? { position: 'fixed', inset: 0, background: '#0b0b12', WebkitAppRegion: 'drag' } : { minHeight: 320 }),
      } as React.CSSProperties}>
        <h2 style={{ fontSize: 18, fontWeight: 800 }}>
          {fullScreen ? 'DODEX a rencontré une erreur' : 'Cette page a rencontré une erreur'}
        </h2>
        <p style={{ fontSize: 12.5, maxWidth: 440, lineHeight: 1.5, opacity: 0.8 }}>
          Tes données sont toujours enregistrées. Recharge ; si l’erreur revient, fais une sauvegarde avant tout.
        </p>
        <code style={{ ...noDrag, fontSize: 11, maxWidth: 520, opacity: 0.6, userSelect: 'text', overflowWrap: 'anywhere' }}>
          {errorMessage}
        </code>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
          <button type="button" style={{ ...button, background: '#4f6bed' }} onClick={() => window.location.reload()}>
            Recharger
          </button>
          <button type="button" style={button} onClick={() => { downloadBackup(); this.setState({ saved: true }); }}>
            {saved ? 'Sauvegarde téléchargée ✓' : 'Sauvegarder mes données'}
          </button>
          {onLeave && <button type="button" style={button} onClick={onLeave}>{leaveLabel}</button>}
          {fullScreen && window.krosmoAPI && (
            <button type="button" style={button} onClick={() => window.krosmoAPI?.close()}>Fermer DODEX</button>
          )}
        </div>
      </div>
    );
  }
}
