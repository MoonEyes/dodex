import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface DofusTooltipProps {
  content: React.ReactNode;
  children: React.ReactElement;
  position?: 'top' | 'bottom' | 'left' | 'right';
  delayMs?: number;
  maxWidth?: number;
  fullWidth?: boolean;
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
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const timerRef = useRef<number | null>(null);
  const anchorRef = useRef<HTMLSpanElement>(null);

  const show = () => {
    timerRef.current = window.setTimeout(() => {
      const el = anchorRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      let top = rect.top - 8;
      let left = rect.left + rect.width / 2;

      if (position === 'bottom') {
        top = rect.bottom + 8;
      } else if (position === 'left') {
        top = rect.top + rect.height / 2;
        left = rect.left - 8;
      } else if (position === 'right') {
        top = rect.top + rect.height / 2;
        left = rect.right + 8;
      }

      // Clamp horizontally to viewport
      left = Math.max(16, Math.min(window.innerWidth - 16, left));
      top = Math.max(16, Math.min(window.innerHeight - 16, top));

      setCoords({ top, left });
      setVisible(true);
    }, delayMs);
  };

  const hide = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setVisible(false);
  };

  const transformByPos: Record<string, string> = {
    top: 'translate(-50%, -100%)',
    bottom: 'translate(-50%, 0)',
    left: 'translate(-100%, -50%)',
    right: 'translate(0, -50%)',
  };

  return (
    <>
      <span
        ref={anchorRef}
        onMouseEnter={show}
        onMouseLeave={hide}
        onMouseDown={hide}
        style={{
          display: fullWidth ? 'flex' : 'inline-flex',
          width: fullWidth ? '100%' : undefined,
          minWidth: 0,
          alignItems: 'center',
        }}
      >
        {children}
      </span>

      {visible &&
        content &&
        createPortal(
          <div
            className="dofus-tooltip-bubble"
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              transform: transformByPos[position],
              maxWidth,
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
