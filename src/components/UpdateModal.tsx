import React from 'react';
import { Download, ExternalLink, RefreshCw, Rocket, X } from 'lucide-react';
import { CheckCircle2, Loader2, Sparkles } from './DofusGlyphs';
import { UpdateInfo, UpdateProgress } from '../types/dofus';

interface UpdateModalProps {
  updateInfo: UpdateInfo;
  progress: UpdateProgress;
  onStartDownload: () => void;
  onCancelDownload: () => void;
  onInstallNow: () => void;
  onOpenReleasePage: () => void;
  onDismiss: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 Ko';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  const mb = bytes / (1024 * 1024);
  return mb >= 100 ? `${mb.toFixed(0)} Mo` : `${mb.toFixed(1)} Mo`;
}

function formatSpeed(bytesPerSecond: number): string {
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return 'Connexion…';
  if (bytesPerSecond < 1) return '< 1 o/s';
  if (bytesPerSecond < 1024) return `${Math.floor(bytesPerSecond)} o/s`;
  if (bytesPerSecond < 1024 * 1024) return `${formatBytes(bytesPerSecond)}/s`;
  return `${(bytesPerSecond / (1024 * 1024)).toFixed(1)} Mo/s`;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  updateInfo,
  progress,
  onStartDownload,
  onCancelDownload,
  onInstallNow,
  onOpenReleasePage,
  onDismiss,
}) => {
  const isDownloading = progress.status === 'downloading';
  const isReady = progress.status === 'ready';
  const isInstalling = progress.status === 'installing';
  const isError = progress.status === 'error';

  const summaryLines = (updateInfo.releaseNotes || '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('- ') || l.startsWith('* '))
    .slice(0, 5)
    .map((l) => l.replace(/^[-*]\s+/, '').replace(/\*\*/g, ''));

  return (
    <div
      className="anim-fade-up"
      style={{
        position: 'fixed',
        bottom: 18,
        right: 18,
        zIndex: 95,
        width: 390,
        maxWidth: 'calc(100vw - 28px)',
        borderRadius: 15,
        padding: 16,
        background: 'rgba(11, 11, 17, 0.96)',
        backdropFilter: 'blur(20px)',
        border: '1px solid color-mix(in srgb, var(--kg-accent) 44%, rgba(255,255,255,0.1))',
        boxShadow: '0 20px 55px rgba(0,0,0,0.75)',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'color-mix(in srgb, var(--kg-accent) 18%, rgba(255,255,255,0.04))',
              border: '1px solid color-mix(in srgb, var(--kg-accent) 38%, transparent)',
              color: 'var(--kg-accent)',
              flexShrink: 0,
            }}
          >
            {isReady ? <CheckCircle2 size={17} style={{ color: '#34d399' }} /> : <Sparkles size={17} />}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="font-dofus" style={{ fontSize: 13.5, fontWeight: 800, color: '#fff' }}>
                {isReady ? 'Mise à jour prête !' : `Nouvelle version v${updateInfo.latestVersion}`}
              </span>
              <span
                className="tabular-nums"
                style={{
                  fontSize: 9.5,
                  fontWeight: 700,
                  padding: '1.5px 6px',
                  borderRadius: 99,
                  background: 'rgba(255,255,255,0.07)',
                  color: 'var(--kg-text-muted)',
                }}
              >
                v{updateInfo.currentVersion} → v{updateInfo.latestVersion}
              </span>
            </div>
            <div style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 1 }}>
              {updateInfo.updateMode === 'delta' && (
                <span style={{ color: '#34d399', fontWeight: 700, marginRight: 6 }}>⚡ MAJ Express</span>
              )}
              {updateInfo.assetSize > 0
                ? `${updateInfo.assetName} • ${formatBytes(updateInfo.assetSize)}`
                : updateInfo.releaseName}
            </div>
          </div>
        </div>

        <button
          type="button"
          className="dofus-btn-icon"
          style={{ width: 24, height: 24 }}
          onClick={onDismiss}
          title="Masquer (la pastille MAJ reste dans la barre)"
        >
          <X size={13} />
        </button>
      </div>

      {/* Release highlights */}
      {summaryLines.length > 0 && !isDownloading && !isReady && (
        <div
          style={{
            padding: '9px 11px',
            borderRadius: 10,
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.06)',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            maxHeight: 110,
            overflowY: 'auto',
          }}
        >
          {summaryLines.map((line, idx) => (
            <div key={idx} style={{ fontSize: 11, color: '#d7d5e2', lineHeight: 1.38 }}>
              • {line}
            </div>
          ))}
        </div>
      )}

      {/* Progress Bar when downloading */}
      {isDownloading && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11 }}>
            <span style={{ color: '#fff', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Loader2 size={12} style={{ animation: 'spin 1s linear infinite', color: 'var(--kg-accent)' }} />
              Téléchargement en cours…
            </span>
            <span className="tabular-nums" style={{ color: 'var(--kg-accent)', fontWeight: 800 }}>
              {progress.percent}%
            </span>
          </div>
          <div className="dofus-progress-track" style={{ height: 7 }}>
            <div
              className="dofus-progress-fill shimmer-bar"
              style={{ width: `${Math.max(2, progress.percent)}%`, transition: 'width 0.18s ease' }}
            />
          </div>
          <div
            className="tabular-nums"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 10.5, color: 'var(--kg-text-muted)' }}
          >
            <span>
              {formatBytes(progress.transferredBytes)} / {formatBytes(progress.totalBytes || updateInfo.assetSize)}
            </span>
            <span>{formatSpeed(progress.speedBps)}</span>
          </div>
        </div>
      )}

      {/* Ready state */}
      {isReady && (
        <div
          style={{
            padding: '9px 11px',
            borderRadius: 10,
            background: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            fontSize: 11.5,
            color: '#a7f3d0',
            lineHeight: 1.4,
          }}
        >
          {updateInfo.updateMode === 'delta' ? 'Le patch' : 'L’installeur'} <strong>v{updateInfo.latestVersion}</strong> est téléchargé. Clique ci-dessous pour fermer DODEX et lancer la mise à jour automatiquement.
        </div>
      )}

      {/* Error state */}
      {isError && (
        <div
          style={{
            padding: '8px 10px',
            borderRadius: 9,
            background: 'rgba(244, 63, 94, 0.12)',
            border: '1px solid rgba(244, 63, 94, 0.34)',
            fontSize: 11,
            color: '#fda4af',
          }}
        >
          Erreur : {progress.error || 'Téléchargement interrompu.'}
        </div>
      )}

      {isInstalling && (
        <p role="status" style={{ margin: '0 0 10px', fontSize: 11.5 }}>Ne ferme pas DODEX : cela peut prendre une minute, puis l’app redémarre.</p>
      )}

      {/* Actions */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <button
          type="button"
          className="dofus-btn"
          style={{ padding: '6px 10px', fontSize: 11 }}
          onClick={onOpenReleasePage}
        >
          <ExternalLink size={12} /> Notes
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          {isInstalling ? (
            <button type="button" className="dofus-btn dofus-btn-accent" style={{ padding: '7px 14px', fontSize: 11.5, fontWeight: 700 }} disabled>
              <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> Installation en cours…
            </button>
          ) : isDownloading ? (
            <button type="button" className="dofus-btn" style={{ padding: '6px 12px', fontSize: 11 }} onClick={onCancelDownload}>
              Annuler
            </button>
          ) : isReady ? (
            <button
              type="button"
              className="dofus-btn dofus-btn-accent"
              style={{ padding: '7px 14px', fontSize: 11.5, fontWeight: 700 }}
              onClick={onInstallNow}
            >
              <Rocket size={13} /> {updateInfo.updateMode === 'delta' ? 'Installer et redémarrer' : 'Lancer l’installation complète'}
            </button>
          ) : (
            <button
              type="button"
              className="dofus-btn dofus-btn-primary"
              style={{ padding: '7px 14px', fontSize: 11.5, fontWeight: 700 }}
              onClick={onStartDownload}
              disabled={!updateInfo.downloadUrl}
            >
              {isError ? <RefreshCw size={13} /> : <Download size={13} />}
              {isError ? 'Réessayer' : 'Télécharger la MAJ'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
