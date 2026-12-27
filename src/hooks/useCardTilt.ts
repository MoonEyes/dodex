import { useEffect } from 'react';

const TILT_SELECTOR = '.dofus-gallery-card, .hub-feature, .hub-stat, .profile-card, .pg-egg, .pg-badge';

/**
 * Inclinaison 3D tactile (0 re-render React, piloté par rAF) sur les cartes phares.
 * S'arrête automatiquement en Mode FX lite, hors survol ou si l'utilisateur réduit les animations.
 */
export function useCardTilt() {
  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let rafId = 0;
    let activeEl: HTMLElement | null = null;
    let pointerX = 0;
    let pointerY = 0;

    const resetEl = (el: HTMLElement | null) => {
      if (!el) return;
      el.style.removeProperty('--tilt-rx');
      el.style.removeProperty('--tilt-ry');
      el.classList.remove('is-tilting');
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || reduced?.matches || document.documentElement.classList.contains('ec-lite')) {
        if (activeEl) {
          resetEl(activeEl);
          activeEl = null;
        }
        return;
      }

      const next = (e.target as HTMLElement | null)?.closest?.(TILT_SELECTOR) as HTMLElement | null;
      if (next !== activeEl) {
        resetEl(activeEl);
        activeEl = next;
      }
      if (!activeEl) return;

      pointerX = e.clientX;
      pointerY = e.clientY;
      if (rafId) return;

      rafId = requestAnimationFrame(() => {
        rafId = 0;
        if (!activeEl) return;
        const rect = activeEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const nx = (pointerX - rect.left) / rect.width - 0.5;
        const ny = (pointerY - rect.top) / rect.height - 0.5;
        const maxDeg = activeEl.classList.contains('hub-stat') ? 4.2 : 3.0;
        const rx = (-ny * maxDeg * 2).toFixed(2);
        const ry = (nx * maxDeg * 2).toFixed(2);
        activeEl.style.setProperty('--tilt-rx', `${rx}deg`);
        activeEl.style.setProperty('--tilt-ry', `${ry}deg`);
        activeEl.classList.add('is-tilting');
      });
    };

    const onPointerLeave = () => {
      resetEl(activeEl);
      activeEl = null;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });
    window.addEventListener('blur', onPointerLeave);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('blur', onPointerLeave);
      if (rafId) cancelAnimationFrame(rafId);
      resetEl(activeEl);
    };
  }, []);
}
