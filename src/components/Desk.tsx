import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { guides, workshop } from './NavigationItems';
import { fetchQuestById, fetchItemDetail } from '../services/dofusdb';
import { DUNGEON_BOSSES } from '../data/dungeons';
import { META_STUFFS } from '../data/metaStuffs';
import { DOFUS_ROADMAPS } from '../data/roadmaps';
import { PROGRESSION_GUIDES } from '../data/progressionGuides';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import './Desk.css';

export const names = {
  hub: 'Accueil',
  progress: 'Progression',
  dofus: 'Guides & Quêtes',
  dungeons: 'Donjons & Boss',
  stuffs: 'Équipements',
  hunt: 'Chasse au trésor',
  wanted: 'Avis de recherche',
  fm: 'Forgemagie',
  ai: 'Oracle IA',
  profiles: 'Personnages',
  settings: 'Paramètres',
};

type Page = keyof typeof names;
export type Entry = {
  id: string;
  title: string;
  subtitle: string;
  group: string;
  iconUrl?: string;
  badge?: string;
  lines?: string[];
  time?: number;
};
export type Mode = 'Recherche' | 'Favoris' | 'Historique';

const PAGE_META: Record<Page, { subtitle: string; iconUrl: string; badge?: string; lines: string[] }> = {
  hub: {
    subtitle: 'Tableau de bord, portail Éclipse Dorée & journal du jour',
    iconUrl: DOFUS_UI_ICONS.dodexLogo,
    badge: 'Alt+1',
    lines: ['Reprise rapide du guide actif', 'Almanax du jour & équipements conseillés', 'Accès direct aux 10 modules DODEX'],
  },
  dofus: {
    subtitle: 'Routes Ganymède GP0→GP89, 90 guides Tougli & 1 998 quêtes',
    iconUrl: DOFUS_UI_ICONS.guidesDofus,
    badge: 'Alt+2',
    lines: ['Suivi pas-à-pas synchronisé avec le HUD Compact', 'Auto-travel /travel en 1 clic sur chaque coordonnée', 'Dofus Ocre (286 Archimonstres) & Base DofusDB'],
  },
  progress: {
    subtitle: 'Collection des 14 Dofus, succès & carte de progression PNG',
    iconUrl: DOFUS_UI_ICONS.trophyGold,
    badge: 'Alt+0',
    lines: ['Suivi visuel par Dofus avec auras élémentaires', 'Succès de donjons & badges de personnage', 'Export Showcase PNG haute résolution'],
  },
  dungeons: {
    subtitle: '142 fiches boss, résistances, clés craftables & stratégies',
    iconUrl: DOFUS_UI_ICONS.dungeonKey,
    badge: 'Alt+3',
    lines: ['Mécaniques & délocks lus en direct sur Dofus pour les Noobs', 'Stats, faiblesses, butin & recette de la clé', 'Checklist des 790 succès de donjons'],
  },
  stuffs: {
    subtitle: 'Atelier 3D Unity, 23 builds méta, Showroom & Poutch DPS',
    iconUrl: DOFUS_UI_ICONS.equipmentShield,
    badge: 'Alt+4',
    lines: ['Simulateur d’équipement complet niveaux 30 → 200', 'Showroom 1 899 cosmétiques hors-ligne', 'Comparateur de builds & testeur Poutch DPS'],
  },
  fm: {
    subtitle: 'Calculateur de puits en direct, poids de runes & Over/Exo',
    iconUrl: DOFUS_UI_ICONS.runeGaPa,
    lines: ['Déduction instantanée du puits à la rune près', 'Inspecteur de poids d’item DofusDB intégré', 'Méthodes Pro Exo PA / PM / PO / Over Vita'],
  },
  hunt: {
    subtitle: 'Indices DofusDB en direct sur 10 maps & mode Phorreur',
    iconUrl: DOFUS_UI_ICONS.treasureChest,
    badge: 'Alt+6',
    lines: ['Détection rapide au clavier (↑ ↓ ← →)', 'Auto-travel immédiat en cliquant l’indice', 'Disponible aussi dans le HUD Compact'],
  },
  wanted: {
    subtitle: 'Suivi des 82 avis de recherche, zones & récompenses Avitons',
    iconUrl: DOFUS_UI_ICONS.doplon,
    lines: ['Accès direct aux milices (Astrub, Amakna, Bonta, Brâkmar, Frigost)', 'Filtre par région et avis manquants', 'Suivi séparé par personnage'],
  },
  ai: {
    subtitle: 'IA gratuite Gemma 4 sur ton PC ou connexion ChatGPT',
    iconUrl: DOFUS_UI_ICONS.oracleMagic,
    badge: 'Alt+8',
    lines: ['Stratégies boss, étapes de quêtes & optimisation de stuff', 'Mode 100 % local gratuit sans compte ni clé API', 'Coordonnées cliquables /travel dans les réponses'],
  },
  profiles: {
    subtitle: 'Multi-personnages, looks Unity & journal d’objectifs',
    iconUrl: DOFUS_UI_ICONS.adventurerHat,
    lines: ['Progression 100 % isolée par personnage', 'Étagère des 14 Dofus par perso', 'To-do list personnelle de session'],
  },
  settings: {
    subtitle: 'Thèmes OLED, raccourcis globaux, Cloud chiffré & Discord RPC',
    iconUrl: DOFUS_UI_ICONS.dodexLogo,
    lines: ['11 thèmes OLED dont Éclipse Dorée', 'Mode FX lite, HUD estompé & zoom interface', 'Sauvegardes chiffrées & Discord Rich Presence'],
  },
};

const page = (id: string, title: string, subtitle: string, iconUrl?: string, badge?: string, lines?: string[]): Entry => ({
  id: 'page-' + id,
  title,
  subtitle,
  group: 'Navigation',
  iconUrl,
  badge,
  lines,
});

export const pages = [
  ...Object.entries(names).map(([id, title]) => {
    const meta = PAGE_META[id as Page];
    return page(id, title, meta?.subtitle || 'Rubrique', meta?.iconUrl, meta?.badge, meta?.lines);
  }),
  ...guides.map((g) => page('dofus/' + g.id, g.label, names.dofus, DOFUS_UI_ICONS.guidesDofus)),
  ...workshop.map((g) => page('stuffs/' + g.id, g.label, names.stuffs, DOFUS_UI_ICONS.equipmentShield)),
];

function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, data: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    /* Session only when storage is full. */
  }
}

function loadBook(key: string) {
  const saved = read(key, { favorites: [] as Entry[], history: [] as Entry[] });
  const clean = (entries: Entry[]) =>
    entries.flatMap((entry) => {
      if (['page-atlas', 'page-dreams', 'tool-dreams'].includes(entry.id) || /^(atlas|dream)-/.test(entry.id)) {
        return [];
      }
      const id =
        entry.id === 'page-ocre'
          ? 'page-dofus/ocre'
          : entry.id === 'page-stuffs/fm'
            ? 'page-fm'
            : entry.id;
      const found = pages.find((p) => p.id === id);
      if (found) return [{ ...entry, ...found }];
      if (id === 'tool-wanted-jobs') return [{ ...entry, title: names.wanted, subtitle: 'Zones et Avitons' }];
      return [entry];
    });
  return { favorites: clean(saved.favorites), history: clean(saved.history) };
}

export function initialPage(profile: string): Page {
  const saved = read<Page>('dodex.desk.1.' + profile + '.current', 'hub');
  return Object.prototype.hasOwnProperty.call(names, saved) ? saved : 'hub';
}

export function useDesk(profile: string, current: Page, go: (p: Page) => void, sub: string) {
  const key = 'dodex.desk.1.' + profile;
  const [book, setBook] = useState(() => loadBook(key));
  const [mode, show] = useState<Mode>('Recherche');
  const [navState, setNavState] = useState<{ path: Page[]; index: number }>({ path: [current], index: 0 });
  const route = pages.find((p) => p.id === 'page-' + current + (sub ? '/' + sub : '')) || pages[0];

  useLayoutEffect(() => {
    setBook(loadBook(key));
    setNavState({ path: [current], index: 0 });
  }, [key]);

  function visit(entry: Entry) {
    setBook((b) => ({
      ...b,
      history: [{ ...entry, time: Date.now() }, ...b.history.filter((x) => x.id !== entry.id)].slice(0, 100),
    }));
  }

  useLayoutEffect(() => {
    setNavState((prev) => {
      if (prev.path[prev.index] === current) return prev;
      const nextPath = [...prev.path.slice(0, prev.index + 1), current].slice(-100);
      return { path: nextPath, index: nextPath.length - 1 };
    });
  }, [current, key]);

  useLayoutEffect(() => {
    visit(route);
  }, [route.id, key]);

  const owner = useRef(key);
  useEffect(() => {
    if (owner.current === key) {
      write(key, book);
      write(key + '.current', current);
    }
    owner.current = key;
  }, [book, key, current]);

  const star = (e: Entry) =>
    setBook((b) => ({
      ...b,
      favorites: b.favorites.some((f) => f.id === e.id)
        ? b.favorites.filter((f) => f.id !== e.id)
        : [e, ...b.favorites],
    }));

  const marked = (e: Entry) => book.favorites.some((f) => f.id === e.id);

  const step = (d: number) => {
    const nextIdx = navState.index + d;
    const p = navState.path[nextIdx];
    if (p) {
      setNavState((prev) => ({ ...prev, index: nextIdx }));
      go(p);
    }
  };

  return {
    route,
    current,
    go,
    step,
    back: navState.index > 0,
    forward: navState.index < navState.path.length - 1,
    mode,
    show,
    marked,
    star,
    visit,
    ...book,
    key,
    clear: () => setBook((b) => ({ ...b, history: [] })),
  };
}

export type Desk = ReturnType<typeof useDesk>;

export function Details({ e }: { e: Entry }) {
  const [remote, set] = useState<string[]>([]);
  useEffect(() => {
    let stale = false;
    const load = e.id.startsWith('liveq-')
      ? fetchQuestById(+e.id.slice(6)).then((q) =>
          q.steps.flatMap((s) => [s.name, ...s.objectives.map((o) => o.text)])
        )
      : e.id.startsWith('item-') && !e.lines?.length
        ? fetchItemDetail(+e.id.slice(5)).then((it) => [...it.stats, it.description])
        : null;
    if (load) {
      set(['Chargement…']);
      load
        .then((lines) => {
          if (!stale) set(lines);
        })
        .catch(() => {
          if (!stale) set(['Données indisponibles hors ligne.']);
        });
    }
    return () => {
      stale = true;
    };
  }, [e.id]);

  const boss = DUNGEON_BOSSES.find((b) => 'boss-' + b.id === e.id);
  const build = META_STUFFS.find((b) => 'stuff-' + b.id === e.id);
  const guide = [...DOFUS_ROADMAPS, ...PROGRESSION_GUIDES].find((g) => 'guide-' + g.id === e.id);
  const lines = boss
    ? [boss.dungeonName + ' · ' + boss.zone, ...boss.achievements.map((a) => a.name + ' · ' + a.tip)]
    : build
      ? build.items.map((it) => it.slot + ' · ' + it.name)
      : guide
        ? guide.phases.flatMap((p) => p.quests.map((q) => q.name))
        : remote.length
          ? remote
          : e.lines;

  return (
    <article className="ds-detail">
      {e.iconUrl && <img src={e.iconUrl} alt="" />}
      <small>
        {e.group} {e.badge}
      </small>
      <h3>{e.title}</h3>
      <p>{e.subtitle}</p>
      {lines?.filter(Boolean).map((text, i) => (
        <div key={i}>{text}</div>
      ))}
    </article>
  );
}
