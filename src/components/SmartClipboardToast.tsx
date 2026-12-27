import React from 'react';
import { BookOpen, Clipboard, Compass, Shield, Swords, X } from 'lucide-react';
import type { SmartClipboardMatch } from '../hooks/useSmartClipboard';

interface SmartClipboardToastProps {
  match: SmartClipboardMatch;
  compact?: boolean;
  onDismiss: () => void;
  onTravel: (x: number, y: number, label?: string) => void;
  onOpenQuest: (questId: number) => void;
  onOpenBoss: (bossId: string) => void;
  onOpenBuild: (code: string) => void;
}

/**
 * Pilule flottante obsidienne déclenchée par le détecteur intelligent de presse-papier :
 * 1 clic pour voyager vers une coordonnée copiée, ouvrir un guide de quête, un boss ou un code stuff.
 */
export const SmartClipboardToast: React.FC<SmartClipboardToastProps> = ({
  match,
  compact = false,
  onDismiss,
  onTravel,
  onOpenQuest,
  onOpenBoss,
  onOpenBuild,
}) => {
  const meta =
    match.kind === 'coord'
      ? {
          icon: <Compass size={14} style={{ color: 'var(--kg-accent)' }} />,
          kicker: 'Presse-papier · Position',
          title: `[${match.x}, ${match.y}]`,
          cta: 'Voyager /travel',
          action: () => {
            onTravel(match.x, match.y, `Position [${match.x},${match.y}]`);
            onDismiss();
          },
        }
      : match.kind === 'quest'
        ? {
            icon: <BookOpen size={14} style={{ color: 'var(--kg-accent)' }} />,
            kicker: 'Presse-papier · Quête',
            title: match.name,
            cta: 'Ouvrir le guide',
            action: () => {
              onOpenQuest(match.questId);
              onDismiss();
            },
          }
        : match.kind === 'boss'
          ? {
              icon: <Swords size={14} style={{ color: 'var(--kg-accent)' }} />,
              kicker: `Presse-papier · Boss Niv. ${match.level}`,
              title: match.name,
              cta: 'Voir la fiche',
              action: () => {
                onOpenBoss(match.bossId);
                onDismiss();
              },
            }
          : {
              icon: <Shield size={14} style={{ color: 'var(--kg-accent)' }} />,
              kicker: 'Presse-papier · Build DODEX',
              title: 'Code stuff détecté',
              cta: 'Importer',
              action: () => {
                onOpenBuild(match.code);
                onDismiss();
              },
            };

  return (
    <div
      className="dofus-toast anim-fade-up"
      role="status"
      style={{
        position: 'fixed',
        bottom: compact ? 42 : 20,
        right: compact ? 8 : 20,
        left: compact ? 8 : 'auto',
        maxWidth: compact ? 'none' : 380,
        zIndex: 96,
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: compact ? '7px 9px' : '9px 12px',
        borderRadius: 12,
        background: 'linear-gradient(145deg, color-mix(in srgb, var(--kg-bg-elevated) 96%, #000), color-mix(in srgb, var(--kg-bg-base) 98%, #000))',
        border: '1px solid color-mix(in srgb, var(--kg-accent) 58%, transparent)',
        boxShadow: '0 14px 36px rgba(0,0,0,0.82), 0 0 22px color-mix(in srgb, var(--kg-accent) 22%, transparent)',
      }}
    >
      <div
        style={{
          width: 30,
          height: 30,
          borderRadius: 9,
          background: 'color-mix(in srgb, var(--kg-accent) 16%, #050508)',
          border: '1px solid color-mix(in srgb, var(--kg-accent) 42%, transparent)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {meta.icon}
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 9, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--kg-accent)' }}>
          <Clipboard size={9} /> {meta.kicker}
        </div>
        <div style={{ fontSize: 12, fontWeight: 800, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 1 }}>
          {meta.title}
        </div>
      </div>

      <button
        type="button"
        className="dofus-btn dofus-btn-primary"
        style={{ padding: '4px 10px', fontSize: 10.5, flexShrink: 0 }}
        onClick={meta.action}
      >
        {meta.cta}
      </button>

      <button
        type="button"
        className="win-ctrl-btn"
        style={{ width: 22, height: 22, flexShrink: 0 }}
        onClick={onDismiss}
        title="Ignorer"
      >
        <X size={11} />
      </button>
    </div>
  );
};
