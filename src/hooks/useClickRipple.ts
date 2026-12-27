import { useEffect } from 'react';

const TARGETS = '.dofus-btn, .hud-cta-btn, .xs-confirm';

/** Onde lumineuse au clic sur les boutons (délégué, sans re-render). Coupée en mode allégé. */
export function useClickRipple() {
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || reduced.matches || document.documentElement.classList.contains('ec-lite')) return;
      const btn = (e.target as HTMLElement | null)?.closest?.(TARGETS) as HTMLElement | null;
      if (!btn || (btn as HTMLButtonElement).disabled) return;
      const rect = btn.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height) * 2;
      const dot = document.createElement('span');
      dot.className = 'fx-ripple';
      dot.style.width = dot.style.height = `${size}px`;
      dot.style.left = `${e.clientX - rect.left - size / 2}px`;
      dot.style.top = `${e.clientY - rect.top - size / 2}px`;
      dot.addEventListener('animationend', () => dot.remove(), { once: true });
      btn.appendChild(dot);
    };
    document.addEventListener('pointerdown', onDown, { passive: true });
    return () => document.removeEventListener('pointerdown', onDown);
  }, []);
}
