import { SectionNav } from './EclipseNav';
import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Globe,
  Heart,
  Lock,
  Plus,
  Scale,
  Search,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { DOFUS_CLASSES, getClassById } from '../data/classes';
import {
  DofusSlotItem,
  EquipmentSlot,
  getExoSpec,
  META_STUFFS,
  StuffItem,
} from '../data/metaStuffs';
import { DofusPicker, PickerOption } from './DofusPicker';

export interface CommunityBuild {
  id: string;
  name: string;
  author: string;
  isMine?: boolean;
  visibility: 'public' | 'private';
  classId: number;
  gender: 'male' | 'female';
  level: number;
  element: string;
  description: string;
  likes: number;
  likedByMe?: boolean;
  createdAt: string;
  items: Partial<Record<EquipmentSlot, StuffItem>>;
  dofus: (DofusSlotItem | undefined)[];
  parcho: boolean;
  investElement: 'vit' | 'str' | 'int' | 'cha' | 'agi';
}

export const SEED_COMMUNITY_BUILDS: CommunityBuild[] = [
  {
    id: 'comm-bellaphone-38-feu',
    name: 'Bellaphone 3.8 Solo Songes — Feu/Crit 12/6',
    author: 'Lyra_Draconiros',
    visibility: 'public',
    classId: 21,
    gender: 'female',
    level: 200,
    element: 'Feu / Soin',
    description:
      'Mon build de cœur pour solo les salles Songes 200–300 et les quêtes Vulbis/Ivoire en Bellaphone 3.8 : grosse portée (+6 PO), soins confortables et 36% all rés.',
    likes: 142,
    createdAt: 'Il y a 2h',
    items: Object.fromEntries(META_STUFFS[2].items.map((i) => [i.slot, i])) as Partial<Record<EquipmentSlot, StuffItem>>,
    dofus: META_STUFFS[2].dofusSlots,
    parcho: true,
    investElement: 'int',
  },
  {
    id: 'comm-cra-docrit-200',
    name: 'Crâ Multi Do Crit Farm Donjons 200 (100% Crit)',
    author: 'KrosmoSniper',
    visibility: 'public',
    classId: 9,
    gender: 'male',
    level: 200,
    element: 'Multi Do Crit',
    description:
      'Variante optimisée Arc du Chalœil avec exo % Do Dist sur le Quatre-Feuilles et % Do Sort sur Jahash. Os presque tout en 2 tours en team B4.',
    likes: 218,
    createdAt: 'Il y a 5h',
    items: Object.fromEntries(META_STUFFS[0].items.map((i) => [i.slot, i])) as Partial<Record<EquipmentSlot, StuffItem>>,
    dofus: META_STUFFS[0].dofusSlots,
    parcho: true,
    investElement: 'int',
  },
  {
    id: 'comm-iop-melee-volkorne',
    name: 'Iop Mêlée Égarés / Volkorne — Rush Boss 200',
    author: 'Zerk_Imagiro',
    visibility: 'public',
    classId: 8,
    gender: 'male',
    level: 200,
    element: 'Multi Do Crit',
    description:
      'Setup mêlée ultra violent au Marteau des Égarés + Forteresse de Guerre exo % Do Mêlée. Idéal avec un Panda Tank pour clean le Comte Harebourg et Servitude.',
    likes: 96,
    createdAt: 'Hier',
    items: Object.fromEntries(META_STUFFS[1].items.map((i) => [i.slot, i])) as Partial<Record<EquipmentSlot, StuffItem>>,
    dofus: META_STUFFS[1].dofusSlots,
    parcho: true,
    investElement: 'str',
  },
  {
    id: 'comm-forgelance-feu-zone',
    name: 'Forgelance Feu Zone — Clean Rapide Succès & Farm',
    author: 'Valyria_HellMina',
    visibility: 'public',
    classId: 20,
    gender: 'male',
    level: 200,
    element: 'Feu / Soin',
    description:
      'Pano Séculaire + Torkélonia : 1460 Intel pure pour one-shot les packs de mobs en farm ressources et succès donjons 150–200 sans effort.',
    likes: 84,
    createdAt: 'Il y a 2j',
    items: Object.fromEntries(META_STUFFS[5].items.map((i) => [i.slot, i])) as Partial<Record<EquipmentSlot, StuffItem>>,
    dofus: META_STUFFS[5].dofusSlots,
    parcho: true,
    investElement: 'int',
  },
  {
    id: 'comm-enu-eau-retpm',
    name: 'Enutrof Eau / Retrait PM — Team B4 Contrôle Total',
    author: 'PapyKamas',
    visibility: 'public',
    classId: 3,
    gender: 'male',
    level: 200,
    element: 'Eau / Retrait',
    description:
      'Danathor + Cycloïde + Arc de Koutoulou : bloque tous les monstres à 0 PM tout en gardant un vrai DPS Eau et une belle Prospection.',
    likes: 71,
    createdAt: 'Il y a 3j',
    items: Object.fromEntries(META_STUFFS[3].items.map((i) => [i.slot, i])) as Partial<Record<EquipmentSlot, StuffItem>>,
    dofus: META_STUFFS[3].dofusSlots,
    parcho: true,
    investElement: 'cha',
  },
];

interface CommunityCatalogProps {
  builds: CommunityBuild[];
  onToggleLike: (id: string) => void;
  onToggleVisibility: (id: string) => void;
  onDeleteBuild: (id: string) => void;
  onOpenInCreator: (build: CommunityBuild) => void;
  onCompareBuild: (build: CommunityBuild) => void;
  onStartCreateNew: () => void;
}

export const CommunityCatalog: React.FC<CommunityCatalogProps> = ({
  builds,
  onToggleLike,
  onToggleVisibility,
  onDeleteBuild,
  onOpenInCreator,
  onCompareBuild,
  onStartCreateNew,
}) => {
  const [query, setQuery] = useState('');
  const [classFilter, setClassFilter] = useState<string>('0');
  const [scope, setScope] = useState<'all' | 'mine'>('all');

  const classOptions: PickerOption[] = [
    { value: '0', label: 'Toutes les classes', subtitle: '20 classes Dofus 3 Unity' },
    ...DOFUS_CLASSES.map((c) => ({
      value: String(c.id),
      label: c.name,
      iconUrl: c.symbolUrl,
      accentColor: c.color,
    })),
  ];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return builds.filter((b) => {
      if (scope === 'mine' && !b.isMine) return false;
      if (scope === 'all' && b.visibility === 'private' && !b.isMine) return false;
      if (classFilter !== '0' && String(b.classId) !== classFilter) return false;
      if (q) {
        const hay = `${b.name} ${b.author} ${b.description} ${b.element}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [builds, query, classFilter, scope]);

  return (
    <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
      {/* Open Editorial Filter & Publish Header */}
      <div className="dodex-page-header" style={{ padding: '2px 2px 14px', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h3 className="font-dofus" style={{ fontSize: 17, fontWeight: 800, color: '#faf9fd', letterSpacing: '-0.02em' }}>
              Catalogue Communautaire DODEX
            </h3>
            <p style={{ fontSize: 11.5, color: 'var(--kg-text-muted)', marginTop: 2 }}>
              Parcours les stuffs partagés, publie les tiens avec description et bascule Public ou Privé en 1 clic.
            </p>
          </div>
          <button type="button" className="dofus-btn dofus-btn-primary" onClick={onStartCreateNew}>
            <Plus size={13} /> Publier un Build
          </button>
        </div>

        <div className="catalog-filter-bar" style={{ marginTop: 0 }}>
          <div style={{ position: 'relative' }}>
            <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--kg-text-muted)' }} />
            <input
              type="text"
              className="dofus-input"
              style={{ paddingLeft: 30 }}
              placeholder="Rechercher un build, un joueur, une panoplie, un mode…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <DofusPicker value={classFilter} options={classOptions} onChange={setClassFilter} />

          <SectionNav label="Publications">
            <button
              type="button"
              className={`studio-seg-tab ${scope === 'all' ? 'active' : ''}`}
              style={{ padding: '4px 10px', fontSize: 10.5 }}
              onClick={() => setScope('all')}
            >
              <Globe size={11} /> Publics
            </button>
            <button
              type="button"
              className={`studio-seg-tab ${scope === 'mine' ? 'active' : ''}`}
              style={{ padding: '4px 10px', fontSize: 10.5 }}
              onClick={() => setScope('mine')}
            >
              <User size={11} /> Mes Builds
            </button>
          </SectionNav>
        </div>
      </div>

      {/* Community Cards Grid (Staggered Motion) */}
      <div className="stagger-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 12 }}>
        {filtered.map((b) => {
          const cls = getClassById(b.classId);
          const equipped = Object.values(b.items).filter((x): x is StuffItem => Boolean(x));

          return (
            <div
              key={b.id}
              className="dofus-panel card-lift shared-build"
              style={{
                padding: 13,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 10,
                borderColor: b.isMine ? 'rgba(168,85,247,0.38)' : undefined,
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {/* Card Header */}
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                    <img
                      src={cls.symbolUrl}
                      alt={cls.name}
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 9,
                        objectFit: 'cover',
                        border: `1px solid ${cls.color}66`,
                        flexShrink: 0,
                      }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#fff', lineHeight: 1.35, overflowWrap: 'anywhere' }}>
                        {b.name}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, color: 'var(--kg-text-muted)', marginTop: 2 }}>
                        <span style={{ color: 'var(--kg-accent)', fontWeight: 600 }}>@{b.author}</span>
                        <span>•</span>
                        <span>{cls.name} Niv. {b.level}</span>
                        <span>•</span>
                        <span>{b.createdAt}</span>
                      </div>
                    </div>
                  </div>

                  {/* Public / Private Badge */}
                  {b.isMine ? (
                    <button
                      type="button"
                      className={`dofus-badge ${b.visibility === 'public' ? 'dofus-badge-green' : 'dofus-badge-gold'}`}
                      style={{ cursor: 'pointer', flexShrink: 0 }}
                      title="Cliquer pour basculer Public / Privé"
                      onClick={() => onToggleVisibility(b.id)}
                    >
                      {b.visibility === 'public' ? <Globe size={10} /> : <Lock size={10} />}
                      {b.visibility === 'public' ? 'Public' : 'Privé'}
                    </button>
                  ) : (
                    <span className="dofus-badge" style={{ flexShrink: 0 }}>
                      {b.element}
                    </span>
                  )}
                </div>

                {/* Author Description */}
                {b.description && (
                  <p style={{ fontSize: 11.5, color: 'var(--kg-text-muted)', lineHeight: 1.45 }}>
                    {b.description}
                  </p>
                )}

                {/* Visual Gear Strip with Colored Exo Bubbles */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {equipped.map((it) => {
                    const exo = getExoSpec(it.exo);
                    return (
                      <div
                        key={it.slot} className="work-mini"
                        title={`${it.slot}: ${it.name}${exo ? ` (${exo.label})` : ''}`}
                        style={{
                          position: 'relative',
                          width: 34,
                          height: 34,
                          borderRadius: 8,
                          background: 'rgba(0,0,0,0.58)',
                          border: '1px solid rgba(255,255,255,0.08)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <img src={it.iconUrl} alt={it.name} style={{ width: 26, height: 26, objectFit: 'contain' }} />
                        {exo && (
                          <span
                            className="exo-tag"
                            style={{ background: exo.color, color: exo.textColor, fontSize: 6.8, padding: '0 3px' }}
                          >
                            {exo.shortLabel}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Footer Actions */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    className="dofus-btn"
                    style={{
                      padding: '4px 8px',
                      fontSize: 10.5,
                      color: b.likedByMe ? '#f472b6' : undefined,
                      borderColor: b.likedByMe ? 'rgba(244,114,182,0.45)' : undefined,
                    }}
                    onClick={() => onToggleLike(b.id)}
                  >
                    <Heart size={11} fill={b.likedByMe ? '#f472b6' : 'none'} />
                    <span className="tabular-nums">{b.likes}</span>
                  </button>
                  {b.isMine && (
                    <button
                      type="button"
                      className="dofus-btn-icon"
                      style={{ width: 26, height: 26, color: '#f87171' }}
                      title="Supprimer ce build"
                      onClick={() => onDeleteBuild(b.id)}
                    >
                      <Trash2 size={11} />
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 5 }}>
                  <button
                    type="button"
                    className="dofus-btn"
                    style={{ padding: '4px 8px', fontSize: 10.5 }}
                    onClick={() => onCompareBuild(b)}
                  >
                    <Scale size={11} /> Comparer
                  </button>
                  <button
                    type="button"
                    className="dofus-btn dofus-btn-primary"
                    style={{ padding: '4px 9px', fontSize: 10.5 }}
                    onClick={() => onOpenInCreator(b)}
                  >
                    <ArrowUpRight size={11} /> Charger
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="dofus-panel" style={{ padding: 24, gridColumn: '1 / -1', textAlign: 'center', color: 'var(--kg-text-muted)', fontSize: 12 }}>
            Aucun build trouvé pour ces critères. Crée le tien dans l'onglet <strong>Créateur</strong> et publie-le ici !
          </div>
        )}
      </div>

      {/* Cloud Ready Info Bar */}
      <div
        className="dofus-panel"
        style={{
          padding: '10px 13px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          background: 'rgba(168,85,247,0.06)',
          borderColor: 'rgba(168,85,247,0.22)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: 'var(--kg-text-muted)' }}>
          <Sparkles size={14} style={{ color: '#c084fc', flexShrink: 0 }} />
          <span>
            <strong style={{ color: '#fff' }}>Mode Local + Prêt pour le Cloud :</strong> tes builds Publics/Privés sont sauvegardés localement et partageables par code <code style={{ color: 'var(--kg-accent)' }}>DODEX1:</code>. L'architecture est prête pour brancher la base Supabase (comptes joueurs & catalogue live temps réel).
          </span>
        </div>
      </div>
    </div>
  );
};
