import type { GuidesSubSection } from '../components/GuidesHubView';
import type { AppSettings, DofusClass, DofusRoadmap } from '../types/dofus';
import type { TabId } from './types';

export function getNavBreadcrumb(activeTab: TabId, guidesSection: GuidesSubSection) {
  const guidesSubLabels: Record<GuidesSubSection, string> = {
    active: 'Suivi Actif',
    dofus: 'Dofus & Parcours',
    series: 'Séries par Zone',
    'all-quests': 'Base 1 998 Quêtes',
    beginner: 'Débutant 1→200',
    custom: 'Mes Guides',
  };
  const map: Record<TabId, { group: string; label: string }> = {
    progress: { group: 'Essentiel',label:'Progression' },
    atlas: { group: 'Essentiel', label:'Monde des Douze' },
    hub: { group: 'Essentiel', label: 'Accueil' },
    dofus: { group: 'Essentiel', label: `Guides & Quêtes › ${guidesSubLabels[guidesSection]}` },
    dungeons: { group: 'Combat & PvM', label: 'Donjons & Boss' },
    stuffs: { group: 'Combat & PvM', label: 'Équipements' },
    dreams: { group: 'Combat & PvM', label: 'Songes 200' },
    hunt: { group: 'Farm & Activités', label: 'Chasse au Trésor' },
    ocre: { group: 'Farm & Activités', label: 'Dofus Ocre' },
    wanted: { group: 'Farm & Activités', label: 'Avis & Brisage' },
    ai: { group: 'Assistant & Compte', label: 'Oracle IA' },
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
  if (activeTab === 'ocre') {
    return {
      primary: '#F59E0B',
      secondary: '#EA580C',
      label: 'Dofus Ocre',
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
      label: 'Avis & Brisage',
    };
  }
  if (activeTab === 'dreams') {
    return {
      primary: '#C026D3',
      secondary: '#A855F7',
      label: 'Songes Infinis',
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
