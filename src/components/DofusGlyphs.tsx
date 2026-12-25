import { useState } from 'react';
import {
  AlertTriangle as LucideAlertTriangle,
  Check as LucideCheck,
  CheckCircle2 as LucideCheckCircle2,
  ChevronDown as LucideChevronDown,
  ChevronLeft as LucideChevronLeft,
  ChevronRight as LucideChevronRight,
  Circle as LucideCircle,
  Loader2 as LucideLoader2,
  PanelRight as LucidePanelRight,
  Trash2 as LucideTrash2,
  Compass as LucideCompass,
  Coins as LucideCoins,
  Flame as LucideFlame,
  Navigation as LucideNavigation,
  ShoppingBag as LucideShoppingBag,
  Sparkles as LucideSparkles,
  Swords as LucideSwords,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react';
import { DOFUS_STAT_ICONS, DOFUS_UI_ICONS } from '../data/uiIcons';

/**
 * Glyphes décoratifs aux couleurs de Dofus.
 * Même signature que lucide-react (size, style, className) : un import suffit pour remplacer l'icône.
 * Si l'icône officielle ne charge pas (hors ligne, DofusDB indisponible), on retombe sur l'icône lucide.
 */
const broken = new Set<string>();

function glyph(src: string, Fallback: LucideIcon, label: string, mirror = false) {
  function DofusGlyph({ size = 16, style, className }: LucideProps) {
    const [failed, setFailed] = useState(() => broken.has(src));
    if (failed) return <Fallback size={size} style={style} className={className} />;
    return (
      <img
        src={src}
        alt=""
        aria-hidden="true"
        draggable={false}
        width={size}
        height={size}
        className={className}
        style={{ objectFit: 'contain', flexShrink: 0, ...(mirror ? { transform: 'scaleX(-1)' } : null), ...style, color: undefined }}
        onError={() => {
          broken.add(src);
          setFailed(true);
        }}
      />
    );
  }
  DofusGlyph.displayName = label;
  return DofusGlyph;
}

export const Sparkles = glyph(DOFUS_UI_ICONS.oracleMagic, LucideSparkles, 'Sparkles');
export const Swords = glyph(DOFUS_STAT_ICONS.damage, LucideSwords, 'Swords');
export const Flame = glyph(DOFUS_STAT_ICONS.resFire, LucideFlame, 'Flame');
export const Coins = glyph(DOFUS_UI_ICONS.doplon, LucideCoins, 'Coins');
export const ShoppingBag = glyph(DOFUS_UI_ICONS.hdvBourse, LucideShoppingBag, 'ShoppingBag');
export const Compass = glyph(DOFUS_UI_ICONS.treasureCompass, LucideCompass, 'Compass');
export const Navigation = glyph(DOFUS_UI_ICONS.zaapPortal, LucideNavigation, 'Navigation');

/**
 * Icônes de statut et de navigation peintes dans le style Dofus (public/glyphs, générées avec Higgsfield).
 * Fichiers locaux : elles s'affichent aussi hors ligne.
 */
const G = (name: string) => `./glyphs/${name}.png`;

export const CheckCircle2 = glyph(G('done'), LucideCheckCircle2, 'CheckCircle2');
export const Check = glyph(G('done'), LucideCheck, 'Check');
export const Circle = glyph(G('todo'), LucideCircle, 'Circle');
export const Loader2 = glyph(G('loading'), LucideLoader2, 'Loader2');
export const PanelRight = glyph(G('hud'), LucidePanelRight, 'PanelRight');
export const ChevronRight = glyph(G('next'), LucideChevronRight, 'ChevronRight');
export const ChevronLeft = glyph(G('next'), LucideChevronLeft, 'ChevronLeft', true);
export const ChevronDown = glyph(G('down'), LucideChevronDown, 'ChevronDown');
export const AlertTriangle = glyph(G('warn'), LucideAlertTriangle, 'AlertTriangle');
export const Trash2 = glyph(G('trash'), LucideTrash2, 'Trash2');
