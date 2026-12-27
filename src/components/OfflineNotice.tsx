import React, { useEffect, useState } from 'react';
import { FRESH_EVENT, STALE_EVENT } from '../services/offlineCache';

/** Prévient quand les données affichées viennent de la copie enregistrée sur le PC. */
export const OfflineNotice: React.FC = () => {
  const [since, setSince] = useState<number | null>(null);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    const stale = (event: Event) => {
      const at = (event as CustomEvent<number>).detail;
      setSince((current) => (current === null ? at : Math.min(current, at)));
    };
    const fresh = () => {
      setSince(null);
      setClosed(false);
    };
    window.addEventListener(STALE_EVENT, stale);
    window.addEventListener(FRESH_EVENT, fresh);
    return () => {
      window.removeEventListener(STALE_EVENT, stale);
      window.removeEventListener(FRESH_EVENT, fresh);
    };
  }, []);

  if (since === null || closed) return null;
  return (
    <div role="status" style={{
      position: 'fixed', left: 12, bottom: 12, zIndex: 9000, display: 'flex', alignItems: 'center', gap: 8,
      maxWidth: 'calc(100vw - 24px)', padding: '6px 8px 6px 12px', borderRadius: 999, fontSize: 11.5,
      background: 'rgba(20,16,8,0.96)', border: '1px solid rgba(251,191,36,0.45)', color: '#fde9b0',
    }}>
      DofusDB injoignable : données enregistrées du {new Date(since).toLocaleDateString('fr-FR')}
      <button type="button" aria-label="Masquer" onClick={() => setClosed(true)}
        style={{ background: 'none', border: 0, color: 'inherit', cursor: 'pointer', padding: '0 4px', fontSize: 13 }}>
        ✕
      </button>
    </div>
  );
};
