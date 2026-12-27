import { Columns2 } from 'lucide-react';
import { PanelRight } from '../DofusGlyphs';

interface ContextBarProps {
  currentNavBreadcrumb: { group: string; label: string };
  activeMissionBanner: { label: string; icon: string };
  onOpenActiveGuide: () => void;
  onOpenSideGuide: () => void;
  onFollowInHud: () => void;
}

/** Fil d'Ariane + pastille de mission active + raccourcis guide latéral / HUD. */
export function ContextBar({
  currentNavBreadcrumb,
  activeMissionBanner,
  onOpenActiveGuide,
  onOpenSideGuide,
  onFollowInHud,
}: ContextBarProps) {
  return (
    <div className="dodex-context-bar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, fontSize: 11 }}>
        <span style={{ color: 'var(--kg-text-dim)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', fontSize: 9.5 }}>
          {currentNavBreadcrumb.group}
        </span>
        <span style={{ color: 'rgba(255,255,255,0.2)' }}>/</span>
        <span style={{ color: '#fff', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {currentNavBreadcrumb.label}
        </span>
      </div>

      {/* Always-Accessible Active Mission Pill (Zero Getting Lost!) */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
        <button
          type="button"
          className="dodex-mission-pill"
          onClick={onOpenActiveGuide}
          title="Ouvrir le Suivi Actif de ta série de quêtes"
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: 99,
              background: 'var(--kg-accent)',
              boxShadow: '0 0 8px var(--kg-accent)',
              flexShrink: 0,
            }}
          />
          <img src={activeMissionBanner.icon} alt="" style={{ width: 14, height: 14, objectFit: 'contain', flexShrink: 0 }} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {activeMissionBanner.label}
          </span>
        </button>
        <button
          type="button"
          className="dofus-btn"
          style={{ padding: '3px 8px', fontSize: 10, borderRadius: 7 }}
          onClick={onOpenSideGuide}
          title="Afficher le guide actif en panneau latéral (Alt+S)"
        >
          <Columns2 size={11} /> Guide latéral
        </button>
        <button
          type="button"
          className="dofus-btn dofus-btn-primary"
          style={{ padding: '3px 8px', fontSize: 10, borderRadius: 7 }}
          onClick={onFollowInHud}
          title="Basculer sur le HUD Compact par-dessus Dofus (Alt+H)"
        >
          <PanelRight size={11} /> HUD
        </button>
      </div>
    </div>
  );
}
