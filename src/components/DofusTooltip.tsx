import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

type Position = 'top' | 'bottom' | 'left' | 'right';
interface DofusTooltipProps {
  content: React.ReactNode;
  children: React.ReactElement;
  position?: Position;
  delayMs?: number;
  maxWidth?: number;
  fullWidth?: boolean;
}

type Point = { top: number; left: number };
type Size = { width: number; height: number };
type Anchor = Pick<DOMRect, 'top' | 'right' | 'bottom' | 'left'>;
const GAP = 8;
const MARGIN = 16;
const SCROLL_EXIT_DELAY = 180;
const opposite: Record<Position, Position> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
const clamp = (value: number, lower: number, upper: number) => Math.max(lower, Math.min(Math.max(lower, upper), value));

/** Positionne le rectangle réellement mesuré, pas seulement son point d'ancrage. */
export function positionTooltip(anchor: Anchor, box: Size, viewport: Size, preferred: Position): Point {
  // Si la fenêtre est très étroite, prendre une marge plus petite plutôt que déplacer la bulle hors écran.
  const mx = Math.max(0, Math.min(MARGIN, (viewport.width - box.width) / 2));
  const my = Math.max(0, Math.min(MARGIN, (viewport.height - box.height) / 2));
  const room: Record<Position, number> = {
    top: anchor.top - GAP - my,
    bottom: viewport.height - my - anchor.bottom - GAP,
    left: anchor.left - GAP - mx,
    right: viewport.width - mx - anchor.right - GAP,
  };
  const extent = (side: Position) => side === 'top' || side === 'bottom' ? box.height : box.width;
  // Garder le côté demandé s'il rentre ; sinon retourner la bulle. Si aucun de ces côtés
  // ne suffit, essayer les deux autres avant de la ramener à l'intérieur de la fenêtre.
  const order: Position[] = [preferred, opposite[preferred],
    ...(preferred === 'top' || preferred === 'bottom' ? ['left', 'right'] as const : ['top', 'bottom'] as const)];
  const side = order.find(p => room[p] >= extent(p))
    ?? order.reduce((best, p) => room[p] - extent(p) > room[best] - extent(best) ? p : best);
  let left = (anchor.left + anchor.right - box.width) / 2;
  let top = (anchor.top + anchor.bottom - box.height) / 2;
  if (side === 'top') top = anchor.top - GAP - box.height;
  else if (side === 'bottom') top = anchor.bottom + GAP;
  else if (side === 'left') left = anchor.left - GAP - box.width;
  else left = anchor.right + GAP;

  return {
    left: clamp(left, mx, viewport.width - mx - box.width),
    top: clamp(top, my, viewport.height - my - box.height),
  };
}

export const DofusTooltip: React.FC<DofusTooltipProps> = ({
  content,
  children,
  position = 'top',
  delayMs = 140,
  maxWidth = 260,
  fullWidth = false,
}) => {
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<Point | null>(null);
  const hasContent = content != null && content !== false && content !== '';
  const tooltipId = useId();
  const timerRef = useRef<number | null>(null);
  const closeTimer = useRef<number | null>(null);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const visibleRef = useRef(false);
  const shownRef = useRef(false);
  const scrollable = useRef(false);
  const bubbleHovered = useRef(false);
  const hovered = useRef(false);
  const focused = useRef(false);
  const dismissed = useRef(false);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };
  const clearCloseTimer = () => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };
  const hide = () => {
    clearTimer();
    clearCloseTimer();
    visibleRef.current = false;
    shownRef.current = false;
    scrollable.current = false;
    bubbleHovered.current = false;
    setVisible(false);
    setCoords(null);
  };
  const maybeHide = () => {
    if (hovered.current || focused.current || bubbleHovered.current) return;
    if (!shownRef.current || !scrollable.current) { hide(); return; }
    // Une bulle à défiler peut être séparée de l'ancre par un petit espace.
    // Laisser le pointeur franchir cet espace sans fermer prématurément.
    if (closeTimer.current === null) closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;
      if (!hovered.current && !focused.current && !bubbleHovered.current) hide();
    }, SCROLL_EXIT_DELAY);
  };
  const show = () => {
    clearCloseTimer();
    if (!hasContent || visibleRef.current || timerRef.current !== null || dismissed.current) return;
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if ((!hovered.current && !focused.current) || dismissed.current || !anchorRef.current) return;
      visibleRef.current = true;
      setVisible(true);
    }, delayMs);
  };

  useEffect(() => () => { clearTimer(); clearCloseTimer(); }, []);
  useLayoutEffect(() => {
    if (visible && !hasContent) { hide(); return; }
    if (!visible || !anchorRef.current || !bubbleRef.current) return;
    let active = true;
    const anchorEl = anchorRef.current, bubble = bubbleRef.current;
    let tracking = false;
    // Le portail reste traversant pour les clics. Intercepter la molette
    // uniquement sur le rectangle visible de la bulle supérieure, si elle
    // peut réellement défiler ; aucune capture de clic ni de pointerdown.
    const topBubbleAt = (x: number, y: number) => {
      const bubbles = Array.from(document.querySelectorAll<HTMLDivElement>('.dofus-tooltip-bubble'));
      return bubbles.reverse().find(el => {
        if (el.style.visibility !== 'visible') return false;
        const bounds = el.getBoundingClientRect();
        return x >= bounds.left && x < bounds.right && y >= bounds.top && y < bounds.bottom;
      });
    };
    const trackPointer = (event: MouseEvent) => {
      if (!active || !shownRef.current || !scrollable.current) return;
      bubbleHovered.current = topBubbleAt(event.clientX, event.clientY) === bubble;
      if (bubbleHovered.current) clearCloseTimer(); else maybeHide();
    };
    // Hors de la fenêtre, plus aucun mousemove n'arrive : lâcher la bulle ici.
    const releasePointer = () => {
      if (!active) return;
      bubbleHovered.current = false;
      maybeHide();
    };
    const leaveWindow = (event: MouseEvent) => { if (event.relatedTarget === null) releasePointer(); };
    const wheel = (event: WheelEvent) => {
      if (!active || !shownRef.current || !scrollable.current
          || event.cancelable === false || topBubbleAt(event.clientX, event.clientY) !== bubble) return;
      bubbleHovered.current = true;
      clearCloseTimer();
      const scaleX = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? bubble.clientWidth : 1;
      const scaleY = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? bubble.clientHeight : 1;
      let dx = event.deltaX * scaleX, dy = event.deltaY * scaleY;
      if (bubble.scrollHeight <= bubble.clientHeight && bubble.scrollWidth > bubble.clientWidth && dx === 0) {
        dx = dy; dy = 0;
      }
      const top = bubble.scrollTop, left = bubble.scrollLeft;
      bubble.scrollTop = clamp(top + dy, 0, Math.max(0, bubble.scrollHeight - bubble.clientHeight));
      bubble.scrollLeft = clamp(left + dx, 0, Math.max(0, bubble.scrollWidth - bubble.clientWidth));
      // Aux limites de défilement, rendre la molette à la page.
      if (bubble.scrollTop !== top || bubble.scrollLeft !== left) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    const syncTracking = (enabled: boolean) => {
      scrollable.current = enabled;
      if (enabled === tracking) return;
      tracking = enabled;
      if (enabled) {
        window.addEventListener('mousemove', trackPointer, true);
        window.addEventListener('mouseout', leaveWindow, true);
        // Sans capture : seulement la fenêtre, pas le blur de chaque élément.
        window.addEventListener('blur', releasePointer);
        window.addEventListener('wheel', wheel, { capture: true, passive: false });
      } else {
        window.removeEventListener('mousemove', trackPointer, true);
        window.removeEventListener('mouseout', leaveWindow, true);
        window.removeEventListener('blur', releasePointer);
        window.removeEventListener('wheel', wheel, true);
        bubbleHovered.current = false;
        if (active && !hovered.current && !focused.current) maybeHide();
      }
    };
    const reposition = () => {
      if (!active) return;
      const viewport = {
        width: document.documentElement.clientWidth || window.innerWidth,
        height: document.documentElement.clientHeight || window.innerHeight,
      };
      const anchor = anchorEl.getBoundingClientRect();
      // Un élément qui sort de la zone visible ne laisse pas une bulle flottante au bord.
      if (anchor.right <= 0 || anchor.left >= viewport.width || anchor.bottom <= 0 || anchor.top >= viewport.height) {
        shownRef.current = false;
        syncTracking(false);
        setCoords(null);
        return;
      }
      const mx = Math.min(MARGIN, Math.max(0, (viewport.width - 1) / 4));
      const my = Math.min(MARGIN, Math.max(0, (viewport.height - 1) / 4));
      const width = Math.max(1, Math.min(maxWidth, viewport.width - 2 * mx));
      const height = Math.max(1, viewport.height - 2 * my);
      bubble.style.maxWidth = width + 'px';
      bubble.style.maxHeight = height + 'px';
      const box = bubble.getBoundingClientRect();
      const next = positionTooltip(anchor, box, viewport, position);
      shownRef.current = true;
      syncTracking(bubble.scrollHeight > bubble.clientHeight || bubble.scrollWidth > bubble.clientWidth);
      setCoords(previous => previous?.left === next.left && previous.top === next.top ? previous : next);
    };
    reposition();
    window.addEventListener('resize', reposition);
    // Le scroll d'un panneau intérieur ne remonte pas : l'écouter en phase de capture.
    window.addEventListener('scroll', reposition, true);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(reposition) : null;
    observer?.observe(anchorEl);
    observer?.observe(bubble);
    return () => {
      active = false;
      syncTracking(false);
      observer?.disconnect();
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [visible, position, maxWidth, content]);

  const description = String(children.props['aria-describedby'] ?? '').split(/\s+/).filter(Boolean);
  if (visible && hasContent) description.push(tooltipId);
  const child = visible && hasContent ? React.cloneElement(children, { 'aria-describedby': [...new Set(description)].join(' ') }) : children;

  return (
    <>
      <span
        ref={anchorRef}
        onMouseEnter={() => { hovered.current = true; dismissed.current = false; show(); }}
        onMouseLeave={() => { hovered.current = false; maybeHide(); }}
        onMouseDown={() => { focused.current = false; dismissed.current = true; hide(); }}
        onFocus={(event) => {
          // Un clic peut laisser le bouton focalisé (y compris au retour
          // sur la fenêtre). Seul un focus réellement clavier ouvre la bulle.
          const target = event.target as Element;
          const keyboard = typeof target?.matches === 'function' && target.matches(':focus-visible');
          if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)
              && focused.current === keyboard) return;
          focused.current = keyboard;
          if (!keyboard) { if (!hovered.current) maybeHide(); return; }
          if (!hovered.current) dismissed.current = false;
          show();
        }}
        onBlur={(event) => {
          if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
          focused.current = false;
          // Une souris posée sur la bulle ne la retient pas après une sortie au clavier.
          if (!hovered.current) hide();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && (visibleRef.current || timerRef.current !== null)) {
            dismissed.current = true;
            // Une bulle en attente ou hors écran ne prend pas l'Échap du panneau parent.
            if (shownRef.current) { event.preventDefault(); event.stopPropagation(); }
            hide();
            return;
          }
          if (!focused.current || !shownRef.current || !scrollable.current || !bubbleRef.current) return;
          const target = event.target as HTMLElement;
          if (target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName || '')) return;
          const bubble = bubbleRef.current;
          const top = bubble.scrollTop, left = bubble.scrollLeft;
          const maxTop = Math.max(0, bubble.scrollHeight - bubble.clientHeight);
          const maxLeft = Math.max(0, bubble.scrollWidth - bubble.clientWidth);
          let nextTop = top, nextLeft = left;
          if (event.key === 'PageDown') nextTop += Math.max(1, bubble.clientHeight - 16);
          else if (event.key === 'PageUp') nextTop -= Math.max(1, bubble.clientHeight - 16);
          else if (event.key === 'ArrowDown') nextTop += 32;
          else if (event.key === 'ArrowUp') nextTop -= 32;
          else if (event.key === 'ArrowRight') nextLeft += 32;
          else if (event.key === 'ArrowLeft') nextLeft -= 32;
          else if (event.key === 'Home') nextTop = 0;
          else if (event.key === 'End') nextTop = maxTop;
          else return; // notamment Espace/Entrée : conserver l'activation du bouton
          bubble.scrollTop = clamp(nextTop, 0, maxTop);
          bubble.scrollLeft = clamp(nextLeft, 0, maxLeft);
          if (bubble.scrollTop !== top || bubble.scrollLeft !== left) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        style={{
          display: fullWidth ? 'flex' : 'inline-flex',
          width: fullWidth ? '100%' : undefined,
          minWidth: 0,
          alignItems: 'center',
        }}
      >
        {child}
      </span>

      {visible && hasContent &&
        createPortal(
          <div
            ref={bubbleRef}
            id={tooltipId}
            role="tooltip"
            className="dofus-tooltip-bubble"
            style={{
              position: 'fixed',
              top: coords?.top ?? 0,
              left: coords?.left ?? 0,
              visibility: coords ? 'visible' : 'hidden',
              maxWidth,
              width: 'max-content',
              boxSizing: 'border-box',
              overflowWrap: 'anywhere',
              overflow: 'auto',
              zIndex: 9999,
              pointerEvents: 'none',
            }}
          >
            {content}
          </div>,
          document.body
        )}
    </>
  );
};
