import { useEffect } from 'react';

export function useCursorSpotlight() {
  // 60fps Zero-Rerender Cursor Spotlight FX Tracker (delegated via rAF)
  useEffect(() => {
    let rafId = 0;
    let lastX = 0;
    let lastY = 0;
    let lastTarget: HTMLElement | null = null;

    const onPointerMove = (e: PointerEvent) => {
      lastX = e.clientX;
      lastY = e.clientY;
      const el = (e.target as HTMLElement | null)?.closest?.(
        '.card-lift, .dofus-btn, .dodex-surface-quiet, .theme-pill-card'
      ) as HTMLElement | null;
      lastTarget = el;
      if (!el || rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        if (!lastTarget) return;
        const rect = lastTarget.getBoundingClientRect();
        lastTarget.style.setProperty('--mx', `${Math.round(lastX - rect.left)}px`);
        lastTarget.style.setProperty('--my', `${Math.round(lastY - rect.top)}px`);
      });
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);
}
