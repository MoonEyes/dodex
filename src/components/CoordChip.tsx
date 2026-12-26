import React from 'react';
import { Map as MapIcon, ArrowUpRight } from 'lucide-react';
import { Compass, Navigation } from './DofusGlyphs';
import { findNearestZaap } from '../data/zaaps';
import { DofusTooltip } from './DofusTooltip';

interface CoordChipProps {
  x: number;
  y: number;
  label?: string;
  onTravel: (x: number, y: number, label?: string) => void;
  compact?: boolean;
}

export const CoordChip: React.FC<CoordChipProps> = ({ x, y, label, onTravel, compact }) => {
  const { zaap, distance } = findNearestZaap(x, y);

  return (
    <span className="atlas-link"><DofusTooltip
      position="top"
      content={
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 700, color: 'var(--kg-accent)' }}>
            <Navigation size={11} />
            <span>Auto-Travel : /travel {x} {y}</span>
          </div>
          {label && <div style={{ color: '#fff', fontSize: 10.5, fontWeight: 600 }}>{label}</div>}
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--kg-text-muted)', fontSize: 10 }}>
            <Compass size={10} style={{ color: 'var(--kg-secondary)' }} />
            <span>
              Zaap : <strong style={{ color: '#d1fae5' }}>{zaap.name}</strong> [{zaap.x},{zaap.y}] (~{distance} maps)
            </span>
          </div>
        </div>
      }
    >
      <button
        type="button"
        className="coord-chip no-drag"
        style={{
          padding: compact ? '2px 7px' : '2.5px 9px',
          fontSize: compact ? '10px' : '11px',
        }}
        onClick={(e) => {
          e.stopPropagation();
          onTravel(x, y, label);
        }}
      >
        <span className="coord-dot" />
        <span>
          [{x},{y}]
        </span>
        {label && !compact && (
          <span
            style={{
              opacity: 0.85,
              fontFamily: 'Inter, sans-serif',
              fontWeight: 600,
              fontSize: '10px',
              maxWidth: 115,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {label}
          </span>
        )}
        <ArrowUpRight size={compact ? 10 : 11} style={{ opacity: 0.9, flexShrink: 0 }} />
      </button>
    </DofusTooltip>
    <button type="button" className="atlas-open no-drag" title={'Voir sur la carte ['+x+', '+y+']'} onClick={e=>{
      e.stopPropagation();window.dispatchEvent(new CustomEvent('dodex-atlas',{detail:{x,y,label}}))
    }}><MapIcon size={12}/></button></span>
  );
};
