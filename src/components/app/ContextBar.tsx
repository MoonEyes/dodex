import { ChevronLeft, ChevronRight, History, Star } from 'lucide-react';

interface ContextBarProps {
  currentNavBreadcrumb: { group: string; label: string };
  activeMissionBanner: { label: string; icon: string };
  canGoBack: boolean;
  canGoForward: boolean;
  onGoBack: () => void;
  onGoForward: () => void;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onOpenFavorites: () => void;
  onOpenActiveGuide: () => void;
}

/** Barre de contexte fine : historique ←/→, fil d'Ariane, favori et pastille de mission active. */
export function ContextBar({
  currentNavBreadcrumb,
  activeMissionBanner,
  canGoBack,
  canGoForward,
  onGoBack,
  onGoForward,
  isFavorite,
  onToggleFavorite,
  onOpenFavorites,
  onOpenActiveGuide,
}: ContextBarProps) {
  return (
    <div className="dodex-context-bar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, fontSize: 11 }}>
        <div className="dodex-history-nav" role="group" aria-label="Historique de navigation">
          <button
            type="button"
            className="dodex-nav-btn"
            disabled={!canGoBack}
            onClick={onGoBack}
            title="Page précédente (Alt+←)"
          >
            <ChevronLeft size={13} />
          </button>
          <button
            type="button"
            className="dodex-nav-btn"
            disabled={!canGoForward}
            onClick={onGoForward}
            title="Page suivante (Alt+→)"
          >
            <ChevronRight size={13} />
          </button>
        </div>

        <span style={{ color: 'rgba(255,255,255,0.12)', margin: '0 2px' }}>|</span>

        <span
          style={{
            color: 'var(--kg-text-dim)',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            fontSize: 9.5,
            flexShrink: 0,
          }}
        >
          {currentNavBreadcrumb.group}
        </span>
        <span style={{ color: 'rgba(255,255,255,0.2)', flexShrink: 0 }}>/</span>
        <span
          style={{
            color: '#fff',
            fontWeight: 700,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {currentNavBreadcrumb.label}
        </span>

        <button
          type="button"
          className={`dodex-nav-btn ${isFavorite ? 'active' : ''}`}
          aria-pressed={isFavorite}
          onClick={onToggleFavorite}
          title={isFavorite ? 'Retirer cette page des favoris' : 'Ajouter cette page aux favoris'}
          style={{ marginLeft: 2 }}
        >
          <Star size={12} fill={isFavorite ? 'currentColor' : 'none'} />
        </button>
        <button
          type="button"
          className="dodex-nav-btn"
          onClick={onOpenFavorites}
          title="Ouvrir les favoris et l'historique (Ctrl+K)"
        >
          <History size={12} />
        </button>
      </div>

      {/* Single Clean Active Mission Pill (Zero Duplicate Buttons!) */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, minWidth: 0 }}>
        <button
          type="button"
          className="dodex-mission-pill"
          onClick={onOpenActiveGuide}
          title="Ouvrir le Suivi Actif de ton guide en cours"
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
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 260 }}>
            {activeMissionBanner.label}
          </span>
        </button>
      </div>
    </div>
  );
}
