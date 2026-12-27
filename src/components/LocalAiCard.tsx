import React, { useEffect, useState } from 'react';
import { Cpu, Loader2, Trash2, X } from 'lucide-react';
import { LocalAiStatus } from '../types/dofus';

const note: React.CSSProperties = { margin: 0, fontSize: 11.5, color: 'var(--kg-text-muted)', lineHeight: 1.5 };
const row: React.CSSProperties = { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' };
const giga = (bytes: number) => `${(bytes / 1e9).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} Go`;
const STEPS = { engine: 'Téléchargement du moteur', model: 'Téléchargement de l’IA', verify: 'Vérification du fichier', prepare: 'Préparation, encore une minute' };

export function useLocalAi(): LocalAiStatus | null {
  const local = window.krosmoAPI?.ai?.local;
  const [status, setStatus] = useState<LocalAiStatus | null>(null);
  useEffect(() => {
    if (!local) return;
    void local.status().then((r) => r.ok && setStatus(r.data));
    return local.onChange(setStatus);
  }, [local]);
  return status;
}

/** Installation en un clic de l'IA gratuite ; `manage` montre aussi son état et le bouton pour la retirer. */
export const LocalAiCard: React.FC<{ manage?: boolean }> = ({ manage = false }) => {
  const local = window.krosmoAPI?.ai?.local;
  const status = useLocalAi();
  const [confirming, setConfirming] = useState(false);
  if (!local) return manage ? <p style={note}>L’IA locale fonctionne dans l’application de bureau DODEX.</p> : null;
  if (!status || (status.installed && !status.progress && !manage)) return null;
  const { progress } = status;
  const percent = progress ? Math.min(100, Math.floor((progress.received / status.totalBytes) * 100)) : 0;

  return (
    <div className="dofus-panel local-ai-card" style={{ padding: 13, display: 'flex', flexDirection: 'column', gap: 9 }}>
      <strong style={{ fontSize: 13, color: '#fff', display: 'flex', alignItems: 'center', gap: 7 }}>
        <Cpu size={15} style={{ color: 'var(--kg-accent)' }} />
        {status.installed && !progress ? `IA locale prête (${status.model})` : 'Une IA gratuite, sur ton PC'}
      </strong>
      {!status.supported ? (
        <p style={note}>L’IA locale demande Windows 64 bits. L’Oracle répond quand même avec les données de DODEX.</p>
      ) : progress ? (
        <>
          <div role="progressbar" aria-label="Installation de l’IA locale" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} style={{ height: 7, borderRadius: 7, background: 'rgba(255,255,255,0.09)', overflow: 'hidden' }}>
            <div style={{ width: `${percent}%`, height: '100%', background: 'var(--kg-accent)', transition: 'width .25s linear' }} />
          </div>
          <div style={{ ...row, justifyContent: 'space-between' }}>
            <span style={{ ...note, display: 'flex', gap: 6, alignItems: 'center' }}>
              <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
              {STEPS[progress.step]}{progress.step === 'prepare' ? '…' : ` : ${giga(progress.received)} sur ${giga(status.totalBytes)} (${percent} %)`}
            </span>
            {progress.step !== 'prepare' && <button type="button" className="dofus-btn" onClick={() => void local.cancel()}><X size={12} /> Mettre en pause</button>}
          </div>
          <p style={note}>Tu peux continuer à utiliser DODEX pendant ce temps.</p>
        </>
      ) : status.installed ? (
        <>
          <p style={note}>
            Tes questions restent sur ce PC. L’IA se lance quand tu lui parles et rend la mémoire après 5 minutes sans question.
          </p>
          <div style={row}>
            {confirming ? (
              <>
                <span style={note}>Supprimer l’IA et libérer {giga(status.totalBytes)} ?</span>
                <button type="button" className="dofus-btn" onClick={() => { setConfirming(false); void local.remove(); }}>Supprimer</button>
                <button type="button" className="dofus-btn" onClick={() => setConfirming(false)}>Garder</button>
              </>
            ) : (
              <button type="button" className="dofus-btn" onClick={() => setConfirming(true)}><Trash2 size={12} /> Supprimer l’IA locale</button>
            )}
          </div>
        </>
      ) : (
        <>
          <p style={note}>
            Un clic et l’Oracle répond à tes questions avec tes guides, les donjons et les quêtes. Ni compte, ni clé, ni abonnement ; internet sert à
            l’installer et à lire les guides. Téléchargement de {giga(status.totalBytes)}, une seule fois.
          </p>
          <div style={row}>
            <button type="button" className="dofus-btn dofus-btn-primary" onClick={() => void local.install()}>{status.paused ? 'Reprendre le téléchargement' : 'Activer l’IA gratuite'}</button>
          </div>
        </>
      )}
      {status.error && <p style={{ ...note, color: '#fca5a5' }} role="alert">{status.error}</p>}
    </div>
  );
};
