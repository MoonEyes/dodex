import { Layers, Wand2, Users, Shirt, Scale, Crosshair, Wrench } from 'lucide-react';
import { Flame } from './DofusGlyphs';
import { DOFUS_UI_ICONS as icons } from '../data/uiIcons';
import type { GuidesSubSection } from './GuidesHubView';
import type { StudioTab } from './StuffsView';
import type { Choice } from './EclipseNav';

export const workshop: Choice<StudioTab>[] = [
  { id:'browse', label:'Catalogue', icon:<Layers size={15}/> },
  { id:'meta', label:'Studio 3D', icon:<Flame size={15}/> },
  { id:'creator', label:'Créateur', icon:<Wand2 size={15}/> },
  { id:'catalog', label:'Communauté', icon:<Users size={15}/> },
  { id:'showroom', label:'Showroom', detail:'Apparences', icon:<Shirt size={18}/> },
  { id:'compare', label:'Comparateur', detail:'Comparer deux builds', icon:<Scale size={18}/> },
  { id:'poutch', label:'Poutch DPS', detail:'Tester les dégâts', icon:<Crosshair size={18}/> },
  { id:'fm', label:'Forgemagie', detail:'Calculer le puits', icon:<Wrench size={18}/> },
];
export const guides: Choice<GuidesSubSection>[] = [
  {id:'active',label:'Suivi actif',icon:<img src={icons.guidesDofus} alt=""/>},
  {id:'dofus',label:'Dofus & Parcours',icon:<img src={icons.dofusOcre} alt=""/>},
  {id:'series',label:'Séries par zone',icon:<img src={icons.dofusGlaces} alt=""/>},
  {id:'all-quests',label:'Base de quêtes',icon:<img src={icons.questsScroll} alt=""/>},
  {id:'beginner',label:'Débutant 1 → 200',icon:<img src={icons.beginnerManual} alt=""/>},
  {id:'custom',label:'Mes guides',icon:<img src={icons.trophyGold} alt=""/>},
];
