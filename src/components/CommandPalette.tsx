import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight,
  Compass,
  Loader2,
  Navigation,
  Search,
  X,
} from 'lucide-react';
import { DOFUS_ROADMAPS } from '../data/roadmaps';
import { PROGRESSION_GUIDES } from '../data/progressionGuides';
import { DUNGEON_BOSSES } from '../data/dungeons';
import { META_STUFFS } from '../data/metaStuffs';
import { DOFUS_ZAAPS } from '../data/zaaps';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import { WANTED_MONSTERS } from '../data/wantedAndJobs';
import { DREAM_MODIFIERS } from '../data/dreamsData';
import { LiveQuestSummary } from '../types/dofus';
import { searchQuests } from '../services/dofusdb';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onTravel: (x: number, y: number, label?: string) => void;
  onSelectGuide: (guideId: string) => void;
  onSelectBoss: (bossId: string) => void;
  onSelectStuff: (stuffId: string) => void;
  onOpenHunt?: () => void;
  onOpenOcre?: () => void;
  onOpenWanted?: () => void;
  onOpenDreams?: () => void;
  onOpenBeginner?: () => void;
  onOpenCart?: () => void;
  onOpenLiveQuest: (questId: number) => void;
}

interface PaletteItem {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  badge?: string;
  iconUrl?: string;
  isCoord?: boolean;
  onSelect: () => void;
}

const ALL_GUIDES = [...DOFUS_ROADMAPS, ...PROGRESSION_GUIDES];

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  onTravel,
  onSelectGuide,
  onSelectBoss,
  onSelectStuff,
  onOpenHunt,
  onOpenOcre,
  onOpenWanted,
  onOpenDreams,
  onOpenBeginner,
  onOpenCart,
  onOpenLiveQuest,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [liveQuests, setLiveQuests] = useState<LiveQuestSummary[]>([]);
  const [searchingLive, setSearchingLive] = useState(false);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(0);
      setLiveQuests([]);
      return;
    }
  }, [open]);

  // Live debounced DofusDB quest search when typing >= 2 chars
  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setLiveQuests([]);
      return;
    }
    const timer = setTimeout(() => {
      setSearchingLive(true);
      searchQuests({ query: query.trim(), limit: 6 })
        .then((res) => setLiveQuests(res.quests))
        .catch(() => setLiveQuests([]))
        .finally(() => setSearchingLive(false));
    }, 220);
    return () => clearTimeout(timer);
  }, [query, open]);

  const results = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteItem[] = [];

    // 1. Direct coordinate auto-travel detection!
    const coordMatch = query.trim().match(/^\[?\s*(-?\d+)\s*[,; ]\s*(-?\d+)\s*\]?$/);
    if (coordMatch) {
      const x = Number(coordMatch[1]);
      const y = Number(coordMatch[2]);
      list.push({
        id: `coord-${x}-${y}`,
        group: 'Auto-Travel Instantané',
        title: `Aller en [${x}, ${y}]`,
        subtitle: `Envoyer /travel ${x} ${y} vers Dofus`,
        badge: 'Entrée',
        isCoord: true,
        onSelect: () => {
          onTravel(x, y, 'Commande rapide');
          onClose();
        },
      });
    }

    // 1b. Quick Treasure Hunt Assistant Shortcut
    if (
      onOpenHunt &&
      (!q || ['chasse', 'tresor', 'trésor', 'phorreur', 'indice', 'malle'].some((kw) => kw.includes(q) || q.includes(kw)))
    ) {
      list.push({
        id: 'tool-treasure-hunt',
        group: 'Outils Rapides',
        title: 'Assistant Chasse au Trésor & Phorreurs',
        subtitle: 'Indices DofusDB live + flèches ↑↓←→ + Auto-Travel instantané',
        badge: 'Live',
        iconUrl: DOFUS_UI_ICONS.treasureChest,
        onSelect: () => {
          onOpenHunt();
          onClose();
        },
      });
    }

    if (
      onOpenOcre &&
      (!q || ['ocre', 'archi', 'archimonstre', 'moisson', 'otomai', 'capture'].some((kw) => kw.includes(q) || q.includes(kw)))
    ) {
      list.push({
        id: 'tool-ocre-tracker',
        group: 'Outils Rapides',
        title: 'Éternelle Moisson — 286 Archimonstres (Dofus Ocre)',
        subtitle: 'Suivi par perso, doublons échangeables, étapes Otomaï et auto-travel de zone',
        badge: 'Ocre',
        iconUrl: DOFUS_UI_ICONS.dofusOcre,
        onSelect: () => {
          onOpenOcre();
          onClose();
        },
      });
    }

    if (
      onOpenWanted &&
      (!q || ['avis', 'recherche', 'brisage', 'rune', 'kamas', 'doplon', 'aviton'].some((kw) => kw.includes(q) || q.includes(kw)))
    ) {
      list.push({
        id: 'tool-wanted-jobs',
        group: 'Outils Rapides',
        title: 'Avis de Recherche & Brisage Runes',
        subtitle: '32 avis officiels (Doplons & zones de spawn) et calculateur de rentabilité brisage',
        badge: 'Doplons',
        iconUrl: DOFUS_UI_ICONS.doplon,
        onSelect: () => {
          onOpenWanted();
          onClose();
        },
      });
    }

    if (
      onOpenDreams &&
      (!q || ['songe', 'songes', 'infini', 'cauchemar', 'paradoxe', 'reve', 'rêve', 'reflet'].some((kw) => kw.includes(q) || q.includes(kw)))
    ) {
      list.push({
        id: 'tool-dreams',
        group: 'Outils Rapides',
        title: 'Assistant Songes Infinis (PvM 200)',
        subtitle: 'Modificateurs Rêves/Paradoxes/Cauchemars, tier-list Boss et priorités de bonus',
        badge: 'Songes',
        iconUrl: DOFUS_UI_ICONS.songesInfinis,
        onSelect: () => {
          onOpenDreams();
          onClose();
        },
      });
    }

    if (
      onOpenBeginner &&
      (!q || ['debutant', 'débutant', 'apprendre', 'academie', 'académie', 'tuto', 'commencer', 'incarnam', 'base'].some((kw) => kw.includes(q) || q.includes(kw)))
    ) {
      list.push({
        id: 'tool-beginner',
        group: 'Outils Rapides',
        title: 'Académie Débutant — Apprendre & Faire le jeu (1 → 200)',
        subtitle: '6 fiches illustrées (PA/PM, éléments, classes, stuff, kamas) + parcours complet pas à pas',
        badge: 'Débutant',
        iconUrl: DOFUS_UI_ICONS.beginnerManual,
        onSelect: () => {
          onOpenBeginner();
          onClose();
        },
      });
    }

    if (
      onOpenCart &&
      (!q || ['panier', 'hdv', 'course', 'shopping', 'ressource', 'craft'].some((kw) => kw.includes(q) || q.includes(kw)))
    ) {
      list.push({
        id: 'tool-shopping-cart',
        group: 'Outils Rapides',
        title: 'Panier Ressources HDV Global',
        subtitle: 'Toutes tes ressources de crafts, clés & Almanax fusionnées avec Auto-Travel HDV',
        badge: 'HDV',
        iconUrl: DOFUS_UI_ICONS.hdvBourse,
        onSelect: () => {
          onOpenCart();
          onClose();
        },
      });
    }

    // 2. Guides (Dofus & Parcours)
    const matchedGuides = (q
      ? ALL_GUIDES.filter((g) => g.name.toLowerCase().includes(q) || g.subtitle.toLowerCase().includes(q))
      : ALL_GUIDES.slice(0, 4)
    ).slice(0, 5);

    for (const g of matchedGuides) {
      list.push({
        id: `guide-${g.id}`,
        group: 'Guides & Dofus',
        title: g.name,
        subtitle: g.subtitle,
        badge: `Niv. ${g.level}`,
        iconUrl: g.iconUrl,
        onSelect: () => {
          onSelectGuide(g.id);
          onClose();
        },
      });
    }

    // 3. Boss & Donjons
    const matchedBosses = (q
      ? DUNGEON_BOSSES.filter(
          (b) =>
            b.name.toLowerCase().includes(q) ||
            b.zone.toLowerCase().includes(q) ||
            b.dungeonName.toLowerCase().includes(q)
        )
      : DUNGEON_BOSSES.slice(0, 3)
    ).slice(0, 5);

    for (const b of matchedBosses) {
      list.push({
        id: `boss-${b.id}`,
        group: 'Donjons & Boss',
        title: b.name,
        subtitle: `${b.dungeonName} • [${b.entrance.x},${b.entrance.y}]`,
        badge: `Niv. ${b.level}`,
        iconUrl: b.imgUrl,
        onSelect: () => {
          onSelectBoss(b.id);
          onClose();
        },
      });
    }

    // 4. Meta Stuffs
    if (q) {
      const matchedStuffs = META_STUFFS.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.element.toLowerCase().includes(q) ||
          String(s.levelBracket).includes(q)
      ).slice(0, 4);
      for (const s of matchedStuffs) {
        list.push({
          id: `stuff-${s.id}`,
          group: 'Équipements & Builds',
          title: s.name,
          subtitle: `${s.element} • ${s.budget}`,
          badge: `Niv. ${s.levelBracket}`,
          iconUrl: s.items[0]?.iconUrl,
          onSelect: () => {
            onSelectStuff(s.id);
            onClose();
          },
        });
      }

      // 4b. Avis de Recherche (Auto-Travel direct vers zone de spawn!)
      const matchedWanted = WANTED_MONSTERS.filter(
        (w) =>
          w.name.toLowerCase().includes(q) ||
          w.region.toLowerCase().includes(q) ||
          w.subarea.toLowerCase().includes(q)
      ).slice(0, 4);
      for (const w of matchedWanted) {
        list.push({
          id: `wanted-${w.id}`,
          group: 'Avis de Recherche (Auto-Travel)',
          title: w.name,
          subtitle: `${w.region} · ${w.subarea} [${w.spawnCoord.x},${w.spawnCoord.y}] • ${w.doplons} doplons`,
          badge: `Niv. ${w.level}`,
          isCoord: true,
          onSelect: () => {
            onTravel(w.spawnCoord.x, w.spawnCoord.y, w.name);
            onClose();
          },
        });
      }

      // 4c. Modificateurs Songes Infinis
      const matchedDreams = DREAM_MODIFIERS.filter(
        (m) => m.name.toLowerCase().includes(q) || m.effect.toLowerCase().includes(q)
      ).slice(0, 3);
      for (const m of matchedDreams) {
        list.push({
          id: `dream-${m.id}`,
          group: 'Songes Infinis',
          title: m.name,
          subtitle: `${m.effect} — Contre : ${m.counter}`,
          badge: `${m.tier} · ${m.danger}`,
          iconUrl: DOFUS_UI_ICONS.songesInfinis,
          onSelect: () => {
            onOpenDreams?.();
            onClose();
          },
        });
      }
    }

    // 5. Zaaps 1-clic
    const matchedZaaps = (q
      ? DOFUS_ZAAPS.filter(
          (z) => z.name.toLowerCase().includes(q) || z.region.toLowerCase().includes(q)
        )
      : DOFUS_ZAAPS.slice(0, 3)
    ).slice(0, 5);

    for (const z of matchedZaaps) {
      list.push({
        id: `zaap-${z.x}-${z.y}`,
        group: 'Zaaps (Auto-Travel 1-Clic)',
        title: z.name,
        subtitle: `${z.region} — /travel ${z.x} ${z.y}`,
        badge: `[${z.x},${z.y}]`,
        iconUrl: DOFUS_UI_ICONS.zaapPortal,
        onSelect: () => {
          onTravel(z.x, z.y, z.name);
          onClose();
        },
      });
    }

    // 6. Live 1,998 DofusDB Quests
    for (const lq of liveQuests) {
      list.push({
        id: `liveq-${lq.id}`,
        group: 'Quêtes DofusDB (Base Live)',
        title: lq.name,
        subtitle: `Quête officielle #${lq.id} — Ouvrir les étapes & maps`,
        badge: `Niv. ${lq.levelMin}`,
        iconUrl: DOFUS_UI_ICONS.questsScroll,
        onSelect: () => {
          onOpenLiveQuest(lq.id);
          onClose();
        },
      });
    }

    return list;
  }, [query, liveQuests, onTravel, onSelectGuide, onSelectBoss, onSelectStuff, onOpenLiveQuest, onClose]);

  useEffect(() => {
    setActiveIndex(0);
  }, [results.length, query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (results.length ? (i + 1) % results.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => (results.length ? (i - 1 + results.length) % results.length : 0));
      } else if (e.key === 'Enter' && results[activeIndex]) {
        e.preventDefault();
        results[activeIndex].onSelect();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, results, activeIndex, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="dodex-glass-backdrop"
      style={{
        zIndex: 9980,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        paddingTop: '10vh',
      }}
      onClick={onClose}
    >
      <div
        className="dodex-glass-sheet"
        style={{
          width: 'min(580px, 94vw)',
          maxHeight: '72vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '12px 14px',
            borderBottom: '1px solid rgba(255,255,255,0.08)',
            background: 'rgba(10,12,18,0.65)',
          }}
        >
          <Search size={16} style={{ color: 'var(--kg-accent)', flexShrink: 0 }} />
          <input
            type="text"
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: '#fff',
              fontSize: 13.5,
              fontWeight: 500,
            }}
            placeholder="Rechercher une quête, un boss, un stuff, un Zaap ou taper -83,-15…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          {searchingLive && (
            <Loader2 size={14} style={{ color: 'var(--kg-accent)', animation: 'spin 1s linear infinite' }} />
          )}
          <span className="dofus-badge">ESC</span>
          <button type="button" className="dofus-btn-icon" style={{ width: 24, height: 24 }} onClick={onClose}>
            <X size={13} />
          </button>
        </div>

        {/* Results */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 8, display: 'flex', flexDirection: 'column', gap: 3 }}>
          {results.length === 0 ? (
            <div style={{ padding: 28, textAlign: 'center', fontSize: 12, color: 'var(--kg-text-muted)' }}>
              Aucun résultat trouvé pour « {query} »
            </div>
          ) : (
            results.map((item, idx) => {
              const showGroupHeader = idx === 0 || results[idx - 1].group !== item.group;
              const selected = idx === activeIndex;
              return (
                <React.Fragment key={item.id}>
                  {showGroupHeader && (
                    <div
                      style={{
                        fontSize: 9.5,
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        letterSpacing: '0.07em',
                        color: 'var(--kg-accent)',
                        padding: '6px 8px 2px',
                      }}
                    >
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    className={`dofus-picker-option ${selected ? 'selected' : ''}`}
                    style={{ padding: '7px 9px' }}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={item.onSelect}
                  >
                    {item.isCoord ? (
                      <div
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 7,
                          background: 'color-mix(in srgb, var(--kg-accent) 25%, rgba(0,0,0,0.5))',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'var(--kg-accent)',
                          flexShrink: 0,
                        }}
                      >
                        <Navigation size={13} />
                      </div>
                    ) : item.iconUrl ? (
                      <img
                        src={item.iconUrl}
                        alt=""
                        style={{ width: 24, height: 24, objectFit: 'contain', borderRadius: 5, flexShrink: 0 }}
                      />
                    ) : (
                      <Compass size={16} style={{ color: 'var(--kg-accent)' }} />
                    )}
                    <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.title}
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--kg-text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.subtitle}
                      </div>
                    </div>
                    {item.badge && <span className="dofus-badge dofus-badge-gold">{item.badge}</span>}
                    <ArrowUpRight size={13} style={{ color: 'var(--kg-text-dim)', flexShrink: 0 }} />
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div
          style={{
            padding: '7px 12px',
            borderTop: '1px solid rgba(255,255,255,0.07)',
            background: 'rgba(8,10,16,0.72)',
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 10.5,
            color: 'var(--kg-text-dim)',
          }}
        >
          <span>↑↓ Naviguer • Entrée Ouvrir / Voyager</span>
          <span>Raccourci : Ctrl+K partout dans DODEX</span>
        </div>
      </div>
    </div>,
    document.body
  );
};
