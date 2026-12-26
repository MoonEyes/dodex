import { useEffect } from 'react';

/**
 * Met en pause toutes les animations CSS quand la fenêtre est cachée ou réduite
 * (classe `fx-idle` sur <html>). Perdre le focus ne suffit pas : l'overlay reste
 * lu par-dessus le jeu, donc ses animations continuent.
 */
export function useIdlePause() {
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => root.classList.toggle('fx-idle', document.hidden);
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      root.classList.remove('fx-idle');
    };
  }, []);
}
