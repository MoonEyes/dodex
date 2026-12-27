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
  const hasContent = content != null && content !== false;
  const tooltipId = useId();
  const timerRef = useRef<number | null>(null);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const visibleRef = useRef(false);
  const hovered = useRef(false);
  const focused = useRef(false);
  const dismissed = useRef(false);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };
  const hide = () => {
    clearTimer();
    visibleRef.current = false;
    setVisible(false);
    setCoords(null);
  };
  const show = () => {
    if (!hasContent || visibleRef.current || timerRef.current !== null || dismissed.current) return;
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if ((!hovered.current && !focused.current) || dismissed.current || !anchorRef.current) return;
      visibleRef.current = true;
      setVisible(true);
    }, delayMs);
  };

  useEffect(() => () => clearTimer(), []);
  useLayoutEffect(() => {
    if (visible && !hasContent) { hide(); return; }
    if (!visible || !anchorRef.current || !bubbleRef.current) return;
    let active = true;
    const anchorEl = anchorRef.current, bubble = bubbleRef.current;
    const reposition = () => {
      if (!active) return;
      const viewport = {
        width: document.documentElement.clientWidth || window.innerWidth,
        height: document.documentElement.clientHeight || window.innerHeight,
      };
      const anchor = anchorEl.getBoundingClientRect();
      // Un élément qui sort de la zone visible ne laisse pas une bulle flottante au bord.
      if (anchor.right <= 0 || anchor.left >= viewport.width || anchor.bottom <= 0 || anchor.top >= viewport.height) {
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
        onMouseLeave={() => { hovered.current = false; if (!focused.current) hide(); }}
        onMouseDown={() => { dismissed.current = true; hide(); }}
        onFocus={(event) => {
          if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
          focused.current = true;
          if (!hovered.current) dismissed.current = false;
          show();
        }}
        onBlur={(event) => {
          if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
          focused.current = false;
          if (!hovered.current) hide();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && (visibleRef.current || timerRef.current !== null)) {
            dismissed.current = true;
            // Une bulle encore invisible ne prend pas l'Échap réservé au panneau parent.
            if (visibleRef.current) { event.preventDefault(); event.stopPropagation(); }
            hide();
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

