import React, { useEffect, useState } from 'react';
import { Edit3, ExternalLink } from 'lucide-react';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import { CoordChip } from './CoordChip';

interface PortalEntry {
  id: 'enutrosor' | 'srambad' | 'xelorium' | 'ecaflipus';
  name: string;
  accent: string;
  x: number;
  y: number;
  uses: number;
  modifier: string;
}

const PORTAL_ICONS: Record<PortalEntry['id'], string> = {
  enutrosor: DOFUS_UI_ICONS.dimEnutrosor,
  srambad: DOFUS_UI_ICONS.dimSrambad,
  xelorium: DOFUS_UI_ICONS.dimXelorium,
  ecaflipus: DOFUS_UI_ICONS.dimEcaflipus,
};

const DEFAULT_PORTALS: PortalEntry[] = [
  { id: 'enutrosor', name: 'Enutrosor', accent: '#f59e0b', x: -5, y: -8, uses: 64, modifier: 'Coffre Dimensionnel' },
  { id: 'srambad', name: 'Srambad', accent: '#a855f7', x: -16, y: 24, uses: 42, modifier: 'Ombre & Pièges' },
  { id: 'xelorium', name: 'Xélorium', accent: '#38bdf8', x: -21, y: -33, uses: 51, modifier: 'Écho Temporel' },
  { id: 'ecaflipus', name: 'Ecaflipus', accent: '#ec4899', x: 10, y: 15, uses: 38, modifier: 'Coup de Chance' },
];

interface PortalsWidgetProps {
  server: string;
  onTravel: (x: number, y: number, label?: string) => void;
  onOpenExternal?: (url: string) => void;
}

export const PortalsWidget: React.FC<PortalsWidgetProps> = ({ server, onTravel, onOpenExternal }) => {
  const storageKey = `dodex_portals_${(server || 'dakal').toLowerCase()}`;
  const [portals, setPortals] = useState<PortalEntry[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
      if (Array.isArray(saved) && saved.length === 4) return saved;
    } catch {}
    return DEFAULT_PORTALS;
  });
  const [editingId, setEditingId] = useState<PortalEntry['id'] | null>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
      setPortals(Array.isArray(saved) && saved.length === 4 ? saved : DEFAULT_PORTALS);
    } catch {
      setPortals(DEFAULT_PORTALS);
    }
  }, [storageKey]);

  const updatePortal = (id: PortalEntry['id'], patch: Partial<PortalEntry>) => {
    setPortals((prev) => {
      const next = prev.map((p) => (p.id === id ? { ...p, ...patch } : p));
      localStorage.setItem(storageKey, JSON.stringify(next));
      return next;
    });
  };

  return (
    <div className="dodex-surface-quiet" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <span style={{ fontSize: 11.5, fontWeight: 800, color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <img src={DOFUS_UI_ICONS.orichor} alt="" style={{ width: 16, height: 16, objectFit: 'contain' }} />
          Portails Dimensionnels · {server}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 10, color: 'var(--kg-text-dim)' }}>Clique le crayon pour mettre à jour la pos</span>
          {onOpenExternal && (
            <button
              type="button"
              className="dofus-btn"
              style={{ padding: '2.5px 8px', fontSize: 10 }}
              onClick={() => onOpenExternal('https://dofus-portals.fr/')}
            >
              <ExternalLink size={10} /> Dofus-Portals
            </button>
          )}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
        {portals.map((p) => {
          const isEditing = editingId === p.id;
          return (
            <div
              key={p.id}
              style={{
                padding: '9px 10px',
                borderRadius: 10,
                background: 'rgba(255,255,255,0.025)',
                border: `1px solid ${p.accent}40`,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                minWidth: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: p.accent, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <img src={PORTAL_ICONS[p.id]} alt="" style={{ width: 16, height: 16, objectFit: 'contain' }} />
                  {p.name}
                </span>
                <button
                  type="button"
                  onClick={() => setEditingId(isEditing ? null : p.id)}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: isEditing ? '#fff' : 'var(--kg-text-dim)',
                    padding: 2,
                    display: 'flex',
                  }}
                  title="Modifier position & utilisations"
                >
                  <Edit3 size={11} />
                </button>
              </div>

              {isEditing ? (
                <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                  <input
                    type="number"
                    className="dofus-input tabular-nums"
                    style={{ width: 46, padding: '2px 4px', fontSize: 10.5, textAlign: 'center' }}
                    value={p.x}
                    onChange={(e) => updatePortal(p.id, { x: Number(e.target.value) || 0 })}
                    title="X"
                  />
                  <input
                    type="number"
                    className="dofus-input tabular-nums"
                    style={{ width: 46, padding: '2px 4px', fontSize: 10.5, textAlign: 'center' }}
                    value={p.y}
                    onChange={(e) => updatePortal(p.id, { y: Number(e.target.value) || 0 })}
                    title="Y"
                  />
                  <input
                    type="number"
                    className="dofus-input tabular-nums"
                    style={{ width: 42, padding: '2px 4px', fontSize: 10.5, textAlign: 'center' }}
                    value={p.uses}
                    onChange={(e) => updatePortal(p.id, { uses: Math.max(0, Number(e.target.value) || 0) })}
                    title="Utilisations restantes"
                  />
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, flexWrap: 'wrap' }}>
                  <CoordChip x={p.x} y={p.y} label={`Portail ${p.name}`} onTravel={onTravel} compact />
                  <span className="tabular-nums" style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--kg-text-muted)' }}>
                    {p.uses} ut.
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
