import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Eye, Maximize2, Minimize2, Move, X } from 'lucide-react';
import { ChevronLeft, ChevronRight } from './DofusGlyphs';
import { Coord, DplnHintImage } from '../types/dofus';
import { CoordChip } from './CoordChip';

interface HintBubbleOverlayProps {
  images: DplnHintImage[];
  initialIndex?: number;
  title: string;
  coords?: Coord[];
  onTravel?: (x: number, y: number, label?: string) => void;
  onClose: () => void;
}

/**
 * Immersive Floating Draggable Glass Bubble for Quest Visual Hints.
 * Renders cleanly above the entire app without squishing the step timeline.
 */
export const HintBubbleOverlay: React.FC<HintBubbleOverlayProps> = ({
  images,
  initialIndex = 0,
  title,
  coords = [],
  onTravel,
  onClose,
}) => {
  const [index, setIndex] = useState(initialIndex);
  const [zoomed, setZoomed] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  useEffect(() => {
    setIndex(initialIndex);
    setZoomed(false);
  }, [images, initialIndex, title]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && images.length > 1) {
        setIndex((i) => (i - 1 + images.length) % images.length);
        setZoomed(false);
      } else if (e.key === 'ArrowRight' && images.length > 1) {
        setIndex((i) => (i + 1) % images.length);
        setZoomed(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [images.length, onClose]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current) return;
      setOffset({
        x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
        y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
      });
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  if (!images.length) return null;
  const safeIdx = ((index % images.length) + images.length) % images.length;
  const current = images[safeIdx];

  return createPortal(
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9990,
        pointerEvents: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      {/* Soft ambient click-away dim backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.42)',
          backdropFilter: 'blur(3px)',
          WebkitBackdropFilter: 'blur(3px)',
          pointerEvents: 'auto',
          zIndex: 0,
        }}
      />

      {/* Draggable Floating Obsidian Glass Bubble */}
      <div
        className="hint-bubble-pop"
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'relative',
          zIndex: 1,
          pointerEvents: 'auto',
          width: zoomed ? 'min(820px, 92vw)' : 'min(590px, 88vw)',
          maxHeight: '84vh',
          transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
          borderRadius: 20,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          background:
            'linear-gradient(180deg, color-mix(in srgb, var(--kg-accent) 9%, var(--kg-bg-elevated)) 0%, var(--kg-bg-panel) 28%, var(--kg-bg-base) 100%)',
          border: '1px solid color-mix(in srgb, var(--kg-accent) 42%, rgba(255,255,255,0.12))',
          boxShadow:
            '0 28px 72px rgba(0, 0, 0, 0.88), 0 0 32px color-mix(in srgb, var(--kg-accent) 20%, transparent), inset 0 1px 0 rgba(255,255,255,0.18)',
          transition: dragRef.current ? 'none' : 'width 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Draggable Bubble Header */}
        <div
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            dragRef.current = {
              startX: e.clientX,
              startY: e.clientY,
              origX: offset.x,
              origY: offset.y,
            };
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '10px 14px',
            borderBottom: '1px solid rgba(255,255,255,0.07)',
            cursor: 'grab',
            background: 'rgba(255,255,255,0.02)',
          }}
        >
          <div style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 9.5,
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.07em',
                  padding: '2px 7px',
                  borderRadius: 99,
                  background: 'color-mix(in srgb, var(--kg-accent) 18%, rgba(255,255,255,0.04))',
                  border: '1px solid color-mix(in srgb, var(--kg-accent) 45%, transparent)',
                  color: 'var(--kg-accent)',
                }}
              >
                <Eye size={10} />
                {images.length > 1 ? `Indice ${safeIdx + 1} / ${images.length}` : 'Indice visuel'}
              </span>
              {coords.slice(0, 3).map((c, ci) =>
                onTravel ? (
                  <CoordChip key={ci} x={c.x} y={c.y} label={c.label} onTravel={onTravel} compact />
                ) : (
                  <span key={ci} className="dofus-badge font-mono-coord" style={{ fontSize: 10 }}>
                    [{c.x},{c.y}]
                  </span>
                )
              )}
            </div>
            <div
              style={{
                fontSize: 12.2,
                fontWeight: 700,
                color: '#fff',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {title}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
            <span
              title="Glisser l'en-tête pour déplacer la bulle"
              style={{ color: 'var(--kg-text-dim)', display: 'inline-flex', marginRight: 2 }}
            >
              <Move size={13} />
            </span>
            <button
              type="button"
              className="dofus-btn-icon"
              style={{ width: 28, height: 28 }}
              onClick={() => setZoomed((z) => !z)}
              title={zoomed ? 'Réduire' : 'Agrandir la bulle'}
            >
              {zoomed ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
            <button
              type="button"
              className="dofus-btn-icon dofus-btn-close"
              style={{ width: 28, height: 28 }}
              onClick={onClose}
              title="Fermer (Échap)"
            >
              <X size={13} />
            </button>
          </div>
        </div>

        {/* High-Res Screenshot Stage */}
        <div
          style={{
            position: 'relative',
            flex: 1,
            minHeight: 220,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 12,
            overflow: 'auto',
            background: '#020204',
          }}
        >
          {images.length > 1 && (
            <button
              type="button"
              onClick={() => setIndex((i) => (i - 1 + images.length) % images.length)}
              title="Image précédente (←)"
              style={{
                position: 'absolute',
                left: 16,
                top: '50%',
                transform: 'translateY(-50%)',
                width: 34,
                height: 34,
                borderRadius: 99,
                border: '1px solid rgba(255,255,255,0.18)',
                background: 'rgba(6, 7, 12, 0.84)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                zIndex: 5,
              }}
            >
              <ChevronLeft size={18} />
            </button>
          )}

          <img
            key={current.url}
            src={current.url}
            alt={current.alt || title}
            referrerPolicy="no-referrer"
            onClick={() => setZoomed((z) => !z)}
            style={{
              maxWidth: '100%',
              maxHeight: zoomed ? '66vh' : '50vh',
              objectFit: 'contain',
              borderRadius: 12,
              border: '1px solid rgba(255,255,255,0.09)',
              boxShadow: '0 12px 34px rgba(0,0,0,0.7)',
              cursor: zoomed ? 'zoom-out' : 'zoom-in',
              display: 'block',
            }}
          />

          {images.length > 1 && (
            <button
              type="button"
              onClick={() => setIndex((i) => (i + 1) % images.length)}
              title="Image suivante (→)"
              style={{
                position: 'absolute',
                right: 16,
                top: '50%',
                transform: 'translateY(-50%)',
                width: 34,
                height: 34,
                borderRadius: 99,
                border: '1px solid rgba(255,255,255,0.18)',
                background: 'rgba(6, 7, 12, 0.84)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                zIndex: 5,
              }}
            >
              <ChevronRight size={18} />
            </button>
          )}
        </div>

        {/* Thumbnail Strip + Subtle Tip */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '8px 14px',
            borderTop: '1px solid rgba(255,255,255,0.065)',
            background: 'rgba(255,255,255,0.015)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, overflowX: 'auto', flex: 1 }}>
            {images.length > 1 &&
              images.map((im, i) => {
                const active = i === safeIdx;
                return (
                  <button
                    key={im.url}
                    type="button"
                    onClick={() => setIndex(i)}
                    style={{
                      width: 44,
                      height: 30,
                      padding: 0,
                      borderRadius: 7,
                      overflow: 'hidden',
                      border: active ? '1.5px solid var(--kg-accent)' : '1px solid rgba(255,255,255,0.14)',
                      opacity: active ? 1 : 0.52,
                      boxShadow: active ? '0 0 10px color-mix(in srgb, var(--kg-accent) 45%, transparent)' : 'none',
                      cursor: 'pointer',
                      flexShrink: 0,
                      background: '#000',
                    }}
                  >
                    <img
                      src={im.url}
                      alt=""
                      referrerPolicy="no-referrer"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  </button>
                );
              })}
          </div>
          <span style={{ fontSize: 10, color: 'var(--kg-text-dim)', whiteSpace: 'nowrap' }}>
            Glisser pour déplacer · Échap pour fermer
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
};
