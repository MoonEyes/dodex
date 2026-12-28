import type { GuidesSubSection } from '../components/GuidesHubView';
import type { AppSettings, DofusClass, DofusRoadmap } from '../types/dofus';
import type { TabId } from './types';

export function getNavBreadcrumb(activeTab: TabId, guidesSection: GuidesSubSection) {
  const guidesSubLabels: Record<GuidesSubSection, string> = {
    active: 'Suivi Actif',
    ganymede: 'Ganymède · Catalogue GP',
    tougli: 'Tougli · Catalogue',
    dofus: 'Fiches Dofus',
    series: 'Séries par Zone',
    'all-quests': 'Base 1 998 Quêtes',
    beginner: 'Débutant 1→200',
    ocre: 'Dofus Ocre',
    custom: 'Mes Guides',
  };
  const map: Record<TabId, { group: string; label: string }> = {
    progress: { group: 'Essentiel',label:'Progression' },
    hub: { group: 'Essentiel', label: 'Accueil' },
    dofus: { group: 'Essentiel', label: `Guides & Quêtes › ${guidesSubLabels[guidesSection]}` },
    dungeons: { group: 'Combat & équipement', label: 'Donjons & Boss' },
    stuffs: { group: 'Combat & équipement', label: 'Équipements' },
    fm: { group: 'Combat & équipement', label: 'Forgemagie' },
    hunt: { group: 'Activités', label: 'Chasse au Trésor' },
    wanted: { group: 'Activités', label: 'Avis de recherche' },
    ai: { group: 'Assistant', label: 'Oracle IA' },
    profiles: { group: 'Assistant & Compte', label: 'Personnages' },
    settings: { group: 'Assistant & Compte', label: 'Paramètres' },
  };
  return map[activeTab];
}

export interface AmbientMood {
  primary: string;
  secondary: string;
  label: string;
}

export function getAmbientMood(
  adaptiveAmbiance: boolean,
  activeTab: TabId,
  activeRoadmap: DofusRoadmap,
  activeClass: DofusClass,
  settings: Pick<AppSettings, 'accentColor' | 'secondaryColor'>
): AmbientMood {
  if (!adaptiveAmbiance) {
    return {
      primary: settings.accentColor,
      secondary: settings.secondaryColor,
      label: 'Thème fixe',
    };
  }
  if (activeTab === 'dofus') {
    return {
      primary: activeRoadmap.bannerAccent || settings.accentColor,
      secondary: settings.secondaryColor,
      label: activeRoadmap.name,
    };
  }
  if (activeTab === 'hunt') {
    return {
      primary: '#D97706',
      secondary: settings.accentColor,
      label: 'Chasse',
    };
  }
  if (activeTab === 'dungeons') {
    return {
      primary: '#E11D48',
      secondary: settings.accentColor,
      label: 'Donjons',
    };
  }
  if (activeTab === 'wanted') {
    return {
      primary: '#F59E0B',
      secondary: '#10B981',
      label: 'Avis de recherche',
    };
  }
  if (activeTab === 'fm') {
    return {
      primary: '#C026D3',
      secondary: '#A855F7',
      label: 'Forgemagie',
    };
  }
  if (activeTab === 'hub' || activeTab === 'stuffs' || activeTab === 'profiles') {
    return {
      primary: activeClass.color,
      secondary: settings.accentColor,
      label: activeClass.name,
    };
  }
  return {
    primary: settings.accentColor,
    secondary: settings.secondaryColor,
    label: 'Nébuleuse',
  };
}
