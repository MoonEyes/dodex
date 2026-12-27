import { useEffect } from 'react';
import { attachLavaGauge, type LavaGauge } from '../lib/lavaGauge';

const MAX_GAUGES = 10; // limite de contextes WebGL du navigateur

/**
 * Remplace le rendu des jauges (.dofus-progress-track) par la lave WebGL.
 * Désactivé en mode allégé (ec-lite) et si l'utilisateur réduit les animations :
 * on garde alors la jauge CSS d'origine.
 */
export function useLavaGauges() {
  useEffect(() => {
    const root = document.documentElement;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const live = new Map<HTMLElement, LavaGauge>();
    let scheduled = 0;

    const enabled = () => !root.classList.contains('ec-lite') && !reduced.matches;

    const clear = () => {
      live.forEach((g, el) => {
        g.destroy();
        el.removeAttribute('data-lava');
      });
      live.clear();
    };

    const scan = () => {
      scheduled = 0;
      if (!enabled()) {
        clear();
        return;
      }
      live.forEach((g, el) => {
        if (!el.isConnected) {
          g.destroy();
          live.delete(el);
        }
      });
      document.querySelectorAll<HTMLElement>('.dofus-progress-track:not([data-lava])').forEach((el) => {
        if (live.size >= MAX_GAUGES || !el.querySelector('.dofus-progress-fill')) return;
        const g = attachLavaGauge(el);
        el.setAttribute('data-lava', '1');
        if (g) live.set(el, g);
      });
    };

    const schedule = () => {
      if (!scheduled) scheduled = requestAnimationFrame(scan);
    };

    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true });
    const mc = new MutationObserver(schedule);
    mc.observe(root, { attributes: true, attributeFilter: ['class'] });
    reduced.addEventListener('change', schedule);
    schedule();

    return () => {
      mo.disconnect();
      mc.disconnect();
      reduced.removeEventListener('change', schedule);
      if (scheduled) cancelAnimationFrame(scheduled);
      clear();
    };
  }, []);
}
