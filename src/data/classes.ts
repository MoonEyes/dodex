import { DofusClass } from '../types/dofus';

const U = (id: number) => `./unity-avatars/avatar_${id}.jpg`;
const S = (id: number) => `https://api.dofusdb.fr/img/breeds/symbol_${id}.png`;

export const DOFUS_CLASSES: DofusClass[] = [
  { id: 1, name: 'Féca', title: 'Le Bouclier de Féca', roles: ['Protection', 'Entrave', 'Tank'], color: '#E5B454', symbolUrl: S(1), unityAvatarUrl: U(1), maleHeadUrl: U(1), femaleHeadUrl: U(1) },
  { id: 2, name: 'Osamodas', title: "Le Fouet d'Osamodas", roles: ['Invocation', 'Soin', 'Boost'], color: '#5B9BD5', symbolUrl: S(2), unityAvatarUrl: U(2), maleHeadUrl: U(2), femaleHeadUrl: U(2) },
  { id: 3, name: 'Enutrof', title: "Les Doigts d'Enutrof", roles: ['Entrave', 'Soutien', 'Dégâts'], color: '#E5C158', symbolUrl: S(3), unityAvatarUrl: U(3), maleHeadUrl: U(3), femaleHeadUrl: U(3) },
  { id: 4, name: 'Sram', title: "L'Ombre de Sram", roles: ['Dégâts', 'Pièges', 'Placement'], color: '#A855F7', symbolUrl: S(4), unityAvatarUrl: U(4), maleHeadUrl: U(4), femaleHeadUrl: U(4) },
  { id: 5, name: 'Xélor', title: 'Le Sablier de Xélor', roles: ['Placement', 'Retrait PA', 'Dégâts'], color: '#4DA6FF', symbolUrl: S(5), unityAvatarUrl: U(5), maleHeadUrl: U(5), femaleHeadUrl: U(5) },
  { id: 6, name: 'Ecaflip', title: "La Pièce d'Ecaflip", roles: ['Dégâts', 'Soin', 'Polyvalent'], color: '#F29F3D', symbolUrl: S(6), unityAvatarUrl: U(6), maleHeadUrl: U(6), femaleHeadUrl: U(6) },
  { id: 7, name: 'Eniripsa', title: "Les Mains d'Eniripsa", roles: ['Soin', 'Boost', 'Protection'], color: '#F472B6', symbolUrl: S(7), unityAvatarUrl: U(7), maleHeadUrl: U(7), femaleHeadUrl: U(7) },
  { id: 8, name: 'Iop', title: "Le Cœur d'Iop", roles: ['Dégâts', 'Boost', 'Mêlée'], color: '#EF4444', symbolUrl: S(8), unityAvatarUrl: U(8), maleHeadUrl: U(8), femaleHeadUrl: U(8) },
  { id: 9, name: 'Crâ', title: "L'Étendue de Crâ", roles: ['Distance', 'Dégâts', 'Entrave'], color: '#5CC735', symbolUrl: S(9), unityAvatarUrl: U(9), maleHeadUrl: U(9), femaleHeadUrl: U(9) },
  { id: 10, name: 'Sadida', title: 'Le Soulier de Sadida', roles: ['Entrave', 'Invocation', 'Soin'], color: '#34D399', symbolUrl: S(10), unityAvatarUrl: U(10), maleHeadUrl: U(10), femaleHeadUrl: U(10) },
  { id: 11, name: 'Sacrieur', title: 'Le Sang de Sacrieur', roles: ['Tank', 'Placement', 'Dégâts'], color: '#DC2626', symbolUrl: S(11), unityAvatarUrl: U(11), maleHeadUrl: U(11), femaleHeadUrl: U(11) },
  { id: 12, name: 'Pandawa', title: 'La Chopine de Pandawa', roles: ['Placement', 'Tank', 'Vulnérabilité'], color: '#38BDF8', symbolUrl: S(12), unityAvatarUrl: U(12), maleHeadUrl: U(12), femaleHeadUrl: U(12) },
  { id: 13, name: 'Roublard', title: 'La Ruse du Roublard', roles: ['Burst', 'Bombes', 'Placement'], color: '#FB923C', symbolUrl: S(13), unityAvatarUrl: U(13), maleHeadUrl: U(13), femaleHeadUrl: U(13) },
  { id: 14, name: 'Zobal', title: 'Le Masque du Zobal', roles: ['Protection', 'Dégâts', 'Placement'], color: '#A78BFA', symbolUrl: S(14), unityAvatarUrl: U(14), maleHeadUrl: U(14), femaleHeadUrl: U(14) },
  { id: 15, name: 'Steamer', title: 'La Vapeur du Steamer', roles: ['Tourelles', 'Soin', 'Placement'], color: '#2DD4BF', symbolUrl: S(15), unityAvatarUrl: U(15), maleHeadUrl: U(15), femaleHeadUrl: U(15) },
  { id: 16, name: 'Eliotrope', title: "Le Portail d'Eliotrope", roles: ['Portails', 'Dégâts', 'Soin'], color: '#22D3EE', symbolUrl: S(16), unityAvatarUrl: U(16), maleHeadUrl: U(16), femaleHeadUrl: U(16) },
  { id: 17, name: 'Huppermage', title: "La Rune d'Huppermage", roles: ['Combos', 'Dégâts', 'Polyvalent'], color: '#FBBF24', symbolUrl: S(17), unityAvatarUrl: U(17), maleHeadUrl: U(17), femaleHeadUrl: U(17) },
  { id: 18, name: 'Ouginak', title: "La Rage d'Ouginak", roles: ['Mêlée', 'Tank', 'Érosion'], color: '#D97706', symbolUrl: S(18), unityAvatarUrl: U(18), maleHeadUrl: U(18), femaleHeadUrl: U(18) },
  { id: 20, name: 'Forgelance', title: 'La Lance de Forgelance', roles: ['Zone', 'Protection', 'Placement'], color: '#60A5FA', symbolUrl: S(20), unityAvatarUrl: U(20), maleHeadUrl: U(20), femaleHeadUrl: U(20) },
  { id: 21, name: 'Bellaphone', title: "L'Éveil des Bellaphones", roles: ['Mêlée', 'Bellaura', 'Soutien'], color: '#34D399', symbolUrl: S(21), unityAvatarUrl: U(21), maleHeadUrl: U(21), femaleHeadUrl: U(21) },
];

export const DOFUS_SERVERS = [
  'Dakal',
  'Draconiros',
  'Kourial',
  'Mikhal',
  'Brial',
  'Salar',
  'Rafal',
  'Tylezia',
  'Imagiro',
  'Orukam',
  'Hell Mina',
  'Tal Kasha',
  'Ombre',
];

export function getClassById(id: number): DofusClass {
  return DOFUS_CLASSES.find((c) => c.id === id) || DOFUS_CLASSES[7];
}
