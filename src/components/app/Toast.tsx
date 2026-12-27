import { Compass } from '../DofusGlyphs';
import type { ToastState } from '../../app/types';

function toneColor(tone: ToastState['tone']) {
  return tone === 'success' ? 'var(--kg-secondary)' : tone === 'warn' ? '#f59e0b' : 'var(--kg-accent)';
}

/** Toast flottant du mode étendu. */
export function Toast({ toast }: { toast: ToastState }) {
  return (
    <div
      className="dofus-toast"
      style={{
        position: 'fixed',
        bottom: 16,
        right: 16,
        zIndex: 90,
        maxWidth: 340,
        borderColor:
          toneColor(toast.tone),
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 700, color: '#fff' }}>
        <Compass size={15} style={{ color: 'var(--kg-accent)', flexShrink: 0 }} />
        <span>{toast.title}</span>
      </div>
      {toast.subtitle && (
        <div style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 3, paddingLeft: 23 }}>
          {toast.subtitle}
        </div>
      )}
    </div>
  );
}

/** Toast réduit du mode HUD compact. */
export function HudToast({ toast }: { toast: ToastState }) {
  return (
      <div
        className="dofus-toast"
        style={{
          position: 'fixed',
          bottom: 38,
          left: 10,
          right: 10,
          zIndex: 90,
          padding: '6px 10px',
          borderColor:
            toneColor(toast.tone),
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: '#fff' }}>
          <Compass size={12} style={{ color: 'var(--kg-accent)', flexShrink: 0 }} />
          <span>{toast.title}</span>
          {toast.subtitle && <span style={{ color: 'var(--kg-text-muted)', fontWeight: 500 }}>— {toast.subtitle}</span>}
        </div>
      </div>
  );
}
