import { FilterGroup, SectionNav, ChoicePanel } from './EclipseNav';
import React, { useMemo, useState } from 'react';
import { Award, Bookmark, Copy, Crown, Dices, Palette, Pause, Play, Plus, RotateCcw, Save, Search, Trash2, X } from 'lucide-react';
import { Check, ChevronLeft, ChevronRight, Flame, Sparkles } from './DofusGlyphs';
import { DOFUS_CLASSES, getClassById } from '../data/classes';
import { CharacterColors } from '../services/characterRenderer';
import unityCosmeticsRaw from '../data/unityCosmetics.json';
import { DofusUnityCanvas, getOfficialUnityColors } from './DofusUnityCanvas';
import { DofusPicker, PickerOption } from './DofusPicker';

export type CosmeticCategory =
  | 'hat'
  | 'cape'
  | 'shield'
  | 'shoulder'
  | 'wing'
  | 'costume'
  | 'weapon'
  | 'ring'
  | 'pet'
  | 'mount'
  | 'saddlemount'
  | 'ornament'
  | 'title'
  | 'aura';

export interface UnityCosmeticItem {
  skinId: number;
  itemId?: number;
  category: string;
  label: string;
  previewUrl: string;
  colorable?: boolean;
}

export interface UnityOrnamentItem {
  id: number;
  name: string;
  assetId: number;
}

export interface UnityTitleItem {
  id: number;
  nameMale: string;
  nameFemale: string;
}

export interface AuraOption {
  id: string;
  name: string;
  color: string;
  glow: string;
}

export interface EquippedCosmetics {
  hat?: number;
  cape?: number;
  shield?: number;
  shoulder?: number;
  wing?: number;
  costume?: number;
  weapon?: number;
  ring?: number;
  pet?: number;
  mount?: number;
  saddlemount?: number;
  ornamentId?: number;
  titleId?: number;
  auraId?: string;
}

const RAW_DATA = unityCosmeticsRaw as {
  hat?: UnityCosmeticItem[];
  cape?: UnityCosmeticItem[];
  shield?: UnityCosmeticItem[];
  shoulder?: UnityCosmeticItem[];
  wing?: UnityCosmeticItem[];
  costume?: UnityCosmeticItem[];
  weapon?: UnityCosmeticItem[];
  ring?: UnityCosmeticItem[];
  pet?: UnityCosmeticItem[];
  mount?: UnityCosmeticItem[];
  saddlemount?: UnityCosmeticItem[];
  ornaments?: UnityOrnamentItem[];
  titles?: UnityTitleItem[];
};

const AURA_OPTIONS: AuraOption[] = [
  { id: 'platine', name: 'Aura Platine', color: '#e2e4ec', glow: 'rgba(226,228,236,0.45)' },
  { id: 'six-dofus', name: 'Aura des 6 Dofus', color: '#d4af6a', glow: 'rgba(212,175,106,0.5)' },
  { id: 'amethyste', name: 'Aura Améthyste', color: '#a855f7', glow: 'rgba(168,85,247,0.52)' },
  { id: 'vampirique', name: 'Aura Vampirique', color: '#e11d48', glow: 'rgba(225,29,72,0.52)' },
  { id: 'emeraude', name: 'Aura Émeraude', color: '#22c55e', glow: 'rgba(34,197,94,0.48)' },
  { id: 'phenix', name: 'Aura du Phénix', color: '#f97316', glow: 'rgba(249,115,22,0.5)' },
  { id: 'nelween', name: 'Aura de Nelween', color: '#c084fc', glow: 'rgba(192,132,252,0.5)' },
  { id: 'ebene', name: 'Aura Ébène', color: '#71717a', glow: 'rgba(113,113,122,0.5)' },
  { id: 'pourpre', name: 'Aura Pourpre', color: '#dc2626', glow: 'rgba(220,38,38,0.52)' },
  { id: 'ivoire', name: 'Aura Ivoire', color: '#f1ebe0', glow: 'rgba(241,235,224,0.45)' },
];

// Curated Pro Dofus 3 Color Palettes (NO blue!)
const STUDIO_COLOR_PALETTES: { name: string; colors: CharacterColors }[] = [
  {
    name: 'Monochrome Argent',
    colors: { skin: '#e8c4a8', hair: '#16161b', outfit1: '#101014', outfit2: '#2d2e38', details: '#e2e4ec' },
  },
  {
    name: 'Améthyste Platine',
    colors: { skin: '#f2c8a0', hair: '#231732', outfit1: '#14111c', outfit2: '#8b46d9', details: '#e2e4ec' },
  },
  {
    name: 'Ivoire & Obsidienne',
    colors: { skin: '#f5cfa8', hair: '#e8e4da', outfit1: '#efeae0', outfit2: '#222126', details: '#c9a462' },
  },
  {
    name: 'Brâkmar Sang',
    colors: { skin: '#dec0a4', hair: '#1c1215', outfit1: '#181216', outfit2: '#b82534', details: '#d4af6a' },
  },
  {
    name: 'Pandala Jade',
    colors: { skin: '#f2cba6', hair: '#1a2820', outfit1: '#111e18', outfit2: '#1fa372', details: '#e2e4ec' },
  },
  {
    name: 'Pourpre Impérial',
    colors: { skin: '#eec29c', hair: '#3b1526', outfit1: '#1f1018', outfit2: '#c9386b', details: '#e8c470' },
  },
];

const ITEM_CATEGORIES: { id: Exclude<CosmeticCategory, 'ornament' | 'title' | 'aura'>; label: string; shortLabel: string }[] = [
  { id: 'hat', label: 'Coiffes', shortLabel: 'Coiffe' },
  { id: 'cape', label: 'Capes', shortLabel: 'Cape' },
  { id: 'shield', label: 'Boucliers', shortLabel: 'Bouclier' },
  { id: 'shoulder', label: 'Épaulières', shortLabel: 'Épaulières' },
  { id: 'wing', label: 'Ailes', shortLabel: 'Ailes' },
  { id: 'costume', label: 'Costumes', shortLabel: 'Costume' },
  { id: 'weapon', label: 'Armes', shortLabel: 'Arme' },
  { id: 'ring', label: 'Anneaux', shortLabel: 'Anneau' },
  { id: 'pet', label: 'Familiers', shortLabel: 'Familier' },
  { id: 'mount', label: 'Montiliers', shortLabel: 'Montilier' },
  { id: 'saddlemount', label: 'Montures', shortLabel: 'Monture' },
];

export function getWearableUnitySkins(cosmetics: EquippedCosmetics): number[] {
  return [
    cosmetics.costume || 0,
    cosmetics.hat || 0,
    cosmetics.cape || 0,
    cosmetics.shield || 0,
    cosmetics.shoulder || 0,
    cosmetics.wing || 0,
    cosmetics.weapon || 0,
  ].filter((x) => x > 0);
}

interface WardrobePreset {
  id: string;
  name: string;
  classId: number;
  gender: 'male' | 'female';
  faceIndex: number;
  colors: CharacterColors;
  cosmetics: EquippedCosmetics;
  createdAt: number;
}

interface CosmeticShowroomProps {
  profileId?: string;
  classId: number;
  gender: 'male' | 'female';
  faceIndex: number;
  colors: CharacterColors;
  cosmetics: EquippedCosmetics;
  onChangeClass: (classId: number) => void;
  onChangeGender: (gender: 'male' | 'female') => void;
  onChangeFace: (faceIndex: number) => void;
  onChangeColors: (colors: CharacterColors) => void;
  onChangeCosmetics: (cosmetics: EquippedCosmetics) => void;
  onSaveLookToProfile: () => void;
}

export const CosmeticShowroom: React.FC<CosmeticShowroomProps> = ({
  profileId = 'default',
  classId,
  gender,
  faceIndex,
  colors,
  cosmetics,
  onChangeClass,
  onChangeGender,
  onChangeFace,
  onChangeColors,
  onChangeCosmetics,
  onSaveLookToProfile,
}) => {
  const [cosCategory, setCosCategory] = useState<CosmeticCategory>('hat');
  const [cosQuery, setCosQuery] = useState('');
  const [onlyColorable, setOnlyColorable] = useState(false);
  const [visibleCount, setVisibleCount] = useState(48);
  const [direction, setDirection] = useState<number>(1);
  const [animPaused, setAnimPaused] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [copiedPalette, setCopiedPalette] = useState(false);
  const dragStartXRef = React.useRef<number | null>(null);

  const wardrobeKey = `dodex_wardrobe_${profileId}`;
  const [wardrobePresets, setWardrobePresets] = useState<WardrobePreset[]>(() => {
    try {
      const raw = localStorage.getItem(wardrobeKey);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [presetNameInput, setPresetNameInput] = useState('');

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(wardrobeKey);
      const parsed = raw ? JSON.parse(raw) : [];
      setWardrobePresets(Array.isArray(parsed) ? parsed : []);
    } catch {
      setWardrobePresets([]);
    }
  }, [wardrobeKey]);

  const persistWardrobe = (next: WardrobePreset[]) => {
    setWardrobePresets(next);
    try {
      localStorage.setItem(wardrobeKey, JSON.stringify(next));
    } catch {}
  };

  const handleSaveWardrobePreset = () => {
    const trimmed = presetNameInput.trim() || `Tenue #${wardrobePresets.length + 1}`;
    const entry: WardrobePreset = {
      id: `look-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed.slice(0, 28),
      classId,
      gender,
      faceIndex,
      colors: { ...colors },
      cosmetics: { ...cosmetics },
      createdAt: Date.now(),
    };
    persistWardrobe([entry, ...wardrobePresets].slice(0, 18));
    setPresetNameInput('');
  };

  const handleApplyWardrobePreset = (preset: WardrobePreset) => {
    if (preset.classId !== classId) onChangeClass(preset.classId);
    if (preset.gender !== gender) onChangeGender(preset.gender);
    onChangeFace(preset.faceIndex);
    onChangeColors({ ...preset.colors });
    onChangeCosmetics({ ...preset.cosmetics });
  };

  const handleDeleteWardrobePreset = (id: string) => {
    persistWardrobe(wardrobePresets.filter((p) => p.id !== id));
  };

  const cls = getClassById(classId);
  const extraSkins = getWearableUnitySkins(cosmetics);

  const ornaments = RAW_DATA.ornaments || [];
  const titles = RAW_DATA.titles || [];

  const findItem = (cat: Exclude<CosmeticCategory, 'ornament' | 'title' | 'aura'>, sid?: number) =>
    sid ? RAW_DATA[cat]?.find((x) => x.skinId === sid) : undefined;

  const equippedPet = findItem('pet', cosmetics.pet);
  const equippedMount = findItem('mount', cosmetics.mount);
  const equippedSaddleMount = findItem('saddlemount', cosmetics.saddlemount);
  const activeCompanion = equippedSaddleMount || equippedMount || equippedPet;

  const activeOrnament = cosmetics.ornamentId ? ornaments.find((o) => o.id === cosmetics.ornamentId) : undefined;
  const activeTitle = cosmetics.titleId ? titles.find((t) => t.id === cosmetics.titleId) : undefined;
  const activeAura = cosmetics.auraId ? AURA_OPTIONS.find((a) => a.id === cosmetics.auraId) : undefined;

  const classOptions: PickerOption[] = DOFUS_CLASSES.map((c) => ({
    value: String(c.id),
    label: c.name,
    subtitle: c.roles.join(' • '),
    iconUrl: c.symbolUrl,
    accentColor: c.color,
  }));

  const allCategoryTabs: { id: CosmeticCategory; label: string; count: number }[] = useMemo(() => {
    const itemTabs = ITEM_CATEGORIES.map((m) => ({
      id: m.id as CosmeticCategory,
      label: m.label,
      count: RAW_DATA[m.id]?.length || 0,
    })).filter((c) => c.count > 0);
    return [
      ...itemTabs,
      { id: 'ornament', label: 'Ornements', count: ornaments.length },
      { id: 'title', label: 'Titres', count: titles.length },
      { id: 'aura', label: 'Auras', count: AURA_OPTIONS.length },
    ];
  }, [ornaments.length, titles.length]);

  const totalCatalogCount = allCategoryTabs.reduce((s, c) => s + c.count, 0);
  const equippedTotalCount = Object.values(cosmetics).filter((x) => Boolean(x)).length;

  const filteredItems = useMemo(() => {
    if (cosCategory === 'ornament' || cosCategory === 'title' || cosCategory === 'aura') return [];
    const list = RAW_DATA[cosCategory] || [];
    const q = cosQuery.trim().toLowerCase();
    return list.filter((it) => {
      if (onlyColorable && !it.colorable) return false;
      if (q && !String(it.skinId).includes(q) && !String(it.itemId || '').includes(q) && !it.label.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [cosCategory, cosQuery, onlyColorable]);

  const filteredOrnaments = useMemo(() => {
    const q = cosQuery.trim().toLowerCase();
    return ornaments.filter((o) => !q || o.name.toLowerCase().includes(q));
  }, [ornaments, cosQuery]);

  const filteredTitles = useMemo(() => {
    const q = cosQuery.trim().toLowerCase();
    return titles.filter(
      (t) => !q || t.nameMale.toLowerCase().includes(q) || t.nameFemale.toLowerCase().includes(q)
    );
  }, [titles, cosQuery]);

  const handleCopyPalette = () => {
    const text = `Peau:${colors.skin} | Cheveux:${colors.hair} | Tenue1:${colors.outfit1} | Tenue2:${colors.outfit2} | Détails:${colors.details}`;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedPalette(true);
    setTimeout(() => setCopiedPalette(false), 1600);
  };

  const handleSave = () => {
    onSaveLookToProfile();
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
  };

  const handleRandomizeOutfit = () => {
    const pick = (cat: keyof typeof RAW_DATA) => {
      const arr = RAW_DATA[cat] as UnityCosmeticItem[] | undefined;
      return arr && arr.length > 0 ? arr[Math.floor(Math.random() * arr.length)].skinId : undefined;
    };
    const randomPal = STUDIO_COLOR_PALETTES[Math.floor(Math.random() * STUDIO_COLOR_PALETTES.length)];
    onChangeColors(randomPal.colors);
    onChangeCosmetics({
      hat: pick('hat'),
      cape: pick('cape'),
      shield: pick('shield'),
      shoulder: Math.random() > 0.45 ? pick('shoulder') : undefined,
      pet: Math.random() > 0.4 ? pick('pet') : undefined,
      ornamentId: ornaments.length > 0 ? ornaments[Math.floor(Math.random() * ornaments.length)].id : undefined,
      titleId: titles.length > 0 ? titles[Math.floor(Math.random() * titles.length)].id : undefined,
      auraId: AURA_OPTIONS[Math.floor(Math.random() * AURA_OPTIONS.length)].id,
    });
  };

  // OFFICIAL DOFUS 3.0 INVENTORY PAPERDOLL SLOTS (6 LEFT | LIVE CHARACTER | 6 RIGHT)
  const leftSlots: { cat: CosmeticCategory; label: string }[] = [
    { cat: 'hat', label: 'Coiffe' },
    { cat: 'cape', label: 'Cape' },
    { cat: 'shoulder', label: 'Épaul.' },
    { cat: 'shield', label: 'Bouclier' },
    { cat: 'costume', label: 'Costume' },
    { cat: 'ornament', label: 'Ornem.' },
  ];

  const rightSlots: { cat: CosmeticCategory; label: string }[] = [
    { cat: 'weapon', label: 'Arme' },
    { cat: 'wing', label: 'Ailes' },
    { cat: 'ring', label: 'Anneau' },
    { cat: 'pet', label: 'Familier' },
    { cat: 'mount', label: 'Montilier' },
    { cat: 'saddlemount', label: 'Monture' },
  ];

  const renderPaperdollSlot = (cat: CosmeticCategory, label: string) => {
    const isSelected = cosCategory === cat;
    let imgUrl: string | undefined;
    let equippedLabel: string | undefined;
    let isFilled = false;
    let clearFn = () => {};

    if (cat === 'ornament') {
      isFilled = Boolean(cosmetics.ornamentId);
      equippedLabel = activeOrnament?.name;
      clearFn = () => onChangeCosmetics({ ...cosmetics, ornamentId: undefined });
    } else if (cat === 'title' || cat === 'aura') {
      isFilled = Boolean(cosmetics.titleId || cosmetics.auraId);
      clearFn = () => onChangeCosmetics({ ...cosmetics, titleId: undefined, auraId: undefined });
    } else {
      const it = findItem(cat, cosmetics[cat]);
      isFilled = Boolean(it);
      imgUrl = it?.previewUrl;
      equippedLabel = it?.label;
      clearFn = () => onChangeCosmetics({ ...cosmetics, [cat]: undefined });
    }

    return (
      <div key={cat} style={{ position: 'relative' }}>
        <button
          type="button"
          className={`jewel-slot ${isSelected ? 'selected' : ''}`}
          style={{ width: 54, height: 54 }}
          title={equippedLabel ? `${label} : ${equippedLabel}` : `${label} (cliquer pour choisir)`}
          onClick={() => {
            setCosCategory(cat);
            setVisibleCount(48);
          }}
        >
          {imgUrl ? (
            <img src={imgUrl} alt={equippedLabel || label} style={{ width: 42, height: 42, objectFit: 'contain' }} />
          ) : cat === 'ornament' ? (
            <Crown size={18} style={{ color: isFilled ? 'var(--kg-accent)' : 'var(--kg-text-dim)' }} />
          ) : (
            <Plus size={15} style={{ color: 'var(--kg-text-dim)' }} />
          )}
          <span className="jewel-slot-label">{label}</span>
        </button>

        {isFilled && (
          <button
            type="button"
            title={`Retirer ${label}`}
            onClick={(e) => {
              e.stopPropagation();
              clearFn();
            }}
            style={{
              position: 'absolute',
              top: -5,
              right: -5,
              width: 16,
              height: 16,
              borderRadius: 99,
              border: '1px solid rgba(255,255,255,0.2)',
              background: '#0b0b0e',
              color: '#fca5a5',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              zIndex: 6,
            }}
          >
            <X size={9} />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="anim-fade-up showroom-layout-grid">
      {/* LEFT HALF: OFFICIAL DOFUS 3.0 INVENTORY PAPERDOLL (6 SLOTS | LIVE UNITY MODEL | 6 SLOTS) */}
      <div className="dofus-panel-accent" style={{ padding: 13, display: 'flex', flexDirection: 'column', gap: 11 }}>
        {/* Character Identity + Quick Actions Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <DofusPicker
              compact
              value={String(classId)}
              options={classOptions}
              onChange={(v) => onChangeClass(Number(v))}
            />
          </div>
          <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
            <FilterGroup mini label="Genre du modèle"><button
              type="button"
              className={`dofus-btn ${gender === 'male' ? 'dofus-btn-primary' : ''}`}
              style={{ padding: '4px 7px', fontSize: 10.5 }}
              aria-pressed={gender === 'male'} onClick={() => onChangeGender('male')}
            >
              H
            </button>
            <button
              type="button"
              className={`dofus-btn ${gender === 'female' ? 'dofus-btn-primary' : ''}`}
              style={{ padding: '4px 7px', fontSize: 10.5 }}
              aria-pressed={gender === 'female'} onClick={() => onChangeGender('female')}
            >
              F
            </button></FilterGroup>
            <button
              type="button"
              className="dofus-btn"
              style={{ padding: '4px 7px', fontSize: 10.5 }}
              onClick={() => onChangeFace((faceIndex + 1) % 8)}
              title="Changer de visage Dofus 3 Unity (1 à 8)"
            >
              V{faceIndex + 1}
            </button>
            <button
              type="button"
              className="dofus-btn-icon"
              style={{ width: 26, height: 26 }}
              onClick={handleRandomizeOutfit}
              title="Apparence & couleurs aléatoires"
            >
              <Dices size={12} />
            </button>
            <button
              type="button"
              className="dofus-btn dofus-btn-primary"
              style={{ padding: '4px 9px', fontSize: 10.5 }}
              onClick={handleSave}
            >
              {savedToast ? <Check size={11} /> : <Save size={11} />}
              {savedToast ? 'Sauvé' : 'Sauver'}
            </button>
          </div>
        </div>

        {/* OFFICIAL DOFUS 3.0 3-COLUMN PAPERDOLL STAGE */}
        <div style={{ display: 'grid', gridTemplateColumns: '58px 1fr 58px', gap: 10, alignItems: 'center', flex: 1 }}>
          {/* Left 6 Cosmetic Slots */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 19, paddingBottom: 10 }}>
            {leftSlots.map((s) => renderPaperdollSlot(s.cat, s.label))}
          </div>

          {/* Center Live WebGL Unity Stage (Auto-Centered even with Wings!) */}
          <div
            className="char-pedestal"
            style={{
              minHeight: 410,
              height: '100%',
              cursor: 'grab',
              userSelect: 'none',
              ['--stage-color' as string]: activeAura ? activeAura.glow : cls.color,
            }}
            onPointerDown={(e) => {
              dragStartXRef.current = e.clientX;
            }}
            onPointerMove={(e) => {
              if (dragStartXRef.current === null) return;
              const dx = e.clientX - dragStartXRef.current;
              if (Math.abs(dx) >= 24) {
                setDirection((d) => (d + (dx > 0 ? 1 : 7)) % 8);
                dragStartXRef.current = e.clientX;
              }
            }}
            onPointerUp={() => { dragStartXRef.current = null; }}
            onPointerLeave={() => { dragStartXRef.current = null; }}
          >
            <div
              className="char-pedestal-ring"
              style={{
                background: `radial-gradient(ellipse at center, ${activeAura ? activeAura.glow : 'rgba(226,228,236,0.14)'} 0%, transparent 74%)`,
              }}
            />

            {activeAura && (
              <div
                className="showroom-aura-ring"
                style={{
                  background: `radial-gradient(ellipse at center, ${activeAura.glow} 0%, transparent 70%)`,
                  filter: 'blur(11px)',
                }}
              />
            )}

            {/* Pause / Reset compact obsidian-glass pill top-right */}
            <div
              style={{
                position: 'absolute',
                top: 10,
                right: 10,
                zIndex: 5,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 3,
                padding: 3,
                borderRadius: 99,
                background: 'rgba(6, 5, 11, 0.78)',
                border: '1px solid color-mix(in srgb, var(--kg-accent) 28%, rgba(255,255,255,0.1))',
                backdropFilter: 'blur(8px)',
                boxShadow: '0 6px 18px rgba(0,0,0,0.45)',
              }}
            >
              <button
                type="button"
                className="dofus-btn-icon"
                style={{ width: 24, height: 24, borderRadius: 99, border: 'none', background: 'transparent' }}
                onClick={() => setAnimPaused((p) => !p)}
                title={animPaused ? 'Reprendre animation' : 'Pause'}
              >
                {animPaused ? <Play size={10} /> : <Pause size={10} />}
              </button>
              {equippedTotalCount > 0 && (
                <button
                  type="button"
                  className="dofus-btn-icon"
                  style={{ width: 24, height: 24, borderRadius: 99, border: 'none', background: 'transparent' }}
                  onClick={() => onChangeCosmetics({})}
                  title="Retirer tous les cosmétiques"
                >
                  <RotateCcw size={10} />
                </button>
              )}
            </div>

            {/* Live In-Game Ornament & Title above character */}
            {(activeOrnament || activeTitle) && (
              <div
                style={{
                  position: 'absolute',
                  top: 14,
                  left: 10,
                  right: 38,
                  zIndex: 5,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 2,
                  pointerEvents: 'none',
                }}
              >
                {activeOrnament && (
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: '2px 9px',
                      borderRadius: 999,
                      background: 'rgba(18,18,24,0.88)',
                      border: '1px solid rgba(226,228,236,0.32)',
                      fontSize: 9.5,
                      fontWeight: 700,
                      color: '#f4f4f7',
                    }}
                  >
                    <Crown size={9} style={{ color: '#e2e4ec' }} />
                    {activeOrnament.name}
                  </div>
                )}
                {activeTitle && (
                  <div style={{ fontSize: 10, fontStyle: 'italic', fontWeight: 600, color: '#c4c6d0' }}>
                    « {gender === 'female' ? activeTitle.nameFemale : activeTitle.nameMale} »
                  </div>
                )}
              </div>
            )}

            <DofusUnityCanvas
              classId={classId}
              gender={gender}
              faceIndex={faceIndex}
              direction={direction}
              colors={colors}
              extraSkins={extraSkins}
              hasWings={Boolean(cosmetics.wing)}
              scale={2.5}
              paused={animPaused}
            />

            {/* Floating Companion preview beside character */}
            {activeCompanion && (
              <div
                style={{
                  position: 'absolute',
                  bottom: 42,
                  right: 8,
                  zIndex: 5,
                  padding: '4px 6px',
                  borderRadius: 8,
                  background: 'rgba(8,8,12,0.9)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  maxWidth: 74,
                }}
                title={activeCompanion.label}
              >
                <img src={activeCompanion.previewUrl} alt={activeCompanion.label} style={{ width: 34, height: 34, objectFit: 'contain' }} />
                <span style={{ fontSize: 8, fontWeight: 600, color: '#d4d4dc', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {activeCompanion.label}
                </span>
              </div>
            )}

            {/* Bottom 360° Rotation Strip */}
            <div
              style={{
                position: 'absolute',
                bottom: 8,
                left: 8,
                right: 8,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                zIndex: 4,
              }}
            >
              <button
                type="button"
                className="dofus-btn-icon"
                style={{ width: 22, height: 22, background: 'rgba(5,5,8,0.88)' }}
                onClick={() => setDirection((d) => (d + 7) % 8)}
              >
                <ChevronLeft size={12} />
              </button>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  color: 'var(--kg-text-muted)',
                  padding: '2px 9px',
                  borderRadius: 999,
                  background: 'rgba(5, 5, 8, 0.88)',
                  border: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <strong style={{ color: '#fff' }}>{cls.name}</strong> • 360°
              </span>
              <button
                type="button"
                className="dofus-btn-icon"
                style={{ width: 22, height: 22, background: 'rgba(5,5,8,0.88)' }}
                onClick={() => setDirection((d) => (d + 1) % 8)}
              >
                <ChevronRight size={12} />
              </button>
            </div>
          </div>

          {/* Right 6 Cosmetic Slots */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 19, paddingBottom: 10 }}>
            {rightSlots.map((s) => renderPaperdollSlot(s.cat, s.label))}
          </div>
        </div>

        {/* Bottom Paperdoll Bar: Titre + Aura Quick Slots (completes ALL 14 Dofus 3.0 Cosmetics!) */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.07)' }}>
          <button
            type="button"
            className={`cosmetic-tile ${cosCategory === 'title' ? 'selected' : ''}`}
            style={{ minHeight: 38, flexDirection: 'row', justifyContent: 'flex-start', padding: '6px 9px', gap: 7 }}
            onClick={() => { setCosCategory('title'); setVisibleCount(48); }}
          >
            <Award size={13} style={{ color: 'var(--kg-accent)', flexShrink: 0 }} />
            <span style={{ fontSize: 10.5, fontWeight: 600, color: activeTitle ? '#fff' : 'var(--kg-text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {activeTitle ? (gender === 'female' ? activeTitle.nameFemale : activeTitle.nameMale) : 'Choisir un Titre'}
            </span>
          </button>
          <button
            type="button"
            className={`cosmetic-tile ${cosCategory === 'aura' ? 'selected' : ''}`}
            style={{ minHeight: 38, flexDirection: 'row', justifyContent: 'flex-start', padding: '6px 9px', gap: 7 }}
            onClick={() => { setCosCategory('aura'); setVisibleCount(48); }}
          >
            <Flame size={13} style={{ color: activeAura ? activeAura.color : 'var(--kg-accent)', flexShrink: 0 }} />
            <span style={{ fontSize: 10.5, fontWeight: 600, color: activeAura ? '#fff' : 'var(--kg-text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {activeAura ? activeAura.name : 'Choisir une Aura'}
            </span>
          </button>
        </div>
      </div>

      {/* RIGHT HALF: STUDIO COULEURS & DA + DOFUS 3.0 INVENTORY WARDROBE GRID */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 11, minWidth: 0 }}>
        {/* TOP: STUDIO COULEURS & DA */}
        <div className="dofus-panel" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Palette size={13} style={{ color: 'var(--kg-accent)' }} /> Studio Couleurs & DA
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <button type="button" className="dofus-btn" style={{ padding: '3px 8px', fontSize: 10 }} onClick={handleCopyPalette}>
                {copiedPalette ? <Check size={10} style={{ color: '#4ade80' }} /> : <Copy size={10} />}
                {copiedPalette ? 'Copié' : 'Copier Hex'}
              </button>
              <button
                type="button"
                className="dofus-btn"
                style={{ padding: '3px 8px', fontSize: 10 }}
                onClick={() => onChangeColors(getOfficialUnityColors(classId, gender))}
              >
                <RotateCcw size={10} /> Ankama
              </button>
            </div>
          </div>

          <div className="color-cards-grid">
            {(
              [
                ['skin', 'Peau'],
                ['hair', 'Cheveux'],
                ['outfit1', 'Tenue 1'],
                ['outfit2', 'Tenue 2'],
                ['details', 'Détails'],
              ] as const
            ).map(([key, label]) => (
              <div
                key={key} className="palette-swatch"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 7px',
                  borderRadius: 8,
                  background: '#070709',
                  border: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <label
                  title={`Modifier : ${label}`}
                  style={{
                    position: 'relative',
                    width: 24,
                    height: 24,
                    borderRadius: 6,
                    background: colors[key],
                    border: '1.5px solid rgba(255,255,255,0.28)',
                    cursor: 'pointer',
                    flexShrink: 0,
                    overflow: 'hidden',
                  }}
                >
                  <input
                    type="color"
                    value={colors[key]}
                    onChange={(e) => onChangeColors({ ...colors, [key]: e.target.value })}
                    style={{ position: 'absolute', inset: -6, width: 38, height: 38, opacity: 0, cursor: 'pointer' }}
                  />
                </label>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 9, color: 'var(--kg-text-muted)', fontWeight: 600 }}>{label}</div>
                  <input
                    type="text"
                    value={colors[key].toUpperCase()}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (/^#[0-9a-fA-F]{0,6}$/.test(v)) onChangeColors({ ...colors, [key]: v });
                    }}
                    style={{
                      width: '100%',
                      background: 'transparent',
                      border: 'none',
                      color: '#fff',
                      fontSize: 10,
                      fontFamily: 'JetBrains Mono, monospace',
                      fontWeight: 700,
                      outline: 'none',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
            {STUDIO_COLOR_PALETTES.map((pal) => (
              <button
                key={pal.name}
                type="button"
                className="dofus-btn"
                style={{ padding: '3px 7px', fontSize: 10, gap: 5 }}
                onClick={() => onChangeColors(pal.colors)}
              >
                <span style={{ display: 'inline-flex', gap: 1 }}>
                  <span style={{ width: 7, height: 7, borderRadius: '99px 0 0 99px', background: pal.colors.outfit1 }} />
                  <span style={{ width: 7, height: 7, background: pal.colors.outfit2 }} />
                  <span style={{ width: 7, height: 7, borderRadius: '0 99px 99px 0', background: pal.colors.details }} />
                </span>
                {pal.name}
              </button>
            ))}
          </div>

          {/* GARDE-ROBE DE SKINS (Presets sauvegardés par personnage) */}
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.07)', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 10.5, fontWeight: 700, color: '#e5e7f2', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Bookmark size={11} style={{ color: 'var(--kg-accent)' }} />
                Garde-robe ({wardrobePresets.length})
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, flex: 1, maxWidth: 260, justifyContent: 'flex-end' }}>
                <input
                  type="text"
                  className="dofus-input"
                  style={{ padding: '3px 8px', fontSize: 10.5, height: 26 }}
                  placeholder="Nom de la tenue (ex. PvP Or)…"
                  value={presetNameInput}
                  onChange={(e) => setPresetNameInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveWardrobePreset();
                  }}
                />
                <button
                  type="button"
                  className="dofus-btn dofus-btn-primary"
                  style={{ padding: '3px 8px', fontSize: 10, height: 26, whiteSpace: 'nowrap' }}
                  onClick={handleSaveWardrobePreset}
                  title="Enregistrer les couleurs + cosmétiques actuels dans la garde-robe"
                >
                  <Plus size={10} /> Sauver tenue
                </button>
              </div>
            </div>

            {wardrobePresets.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                {wardrobePresets.map((preset) => {
                  const count = Object.values(preset.cosmetics).filter(Boolean).length;
                  return (
                    <div
                      key={preset.id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        borderRadius: 8,
                        background: 'rgba(255,255,255,0.035)',
                        border: '1px solid rgba(255,255,255,0.09)',
                        overflow: 'hidden',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => handleApplyWardrobePreset(preset)}
                        title={`Charger « ${preset.name} » (${count} cosmétique${count > 1 ? 's' : ''})`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          padding: '3px 7px',
                          background: 'transparent',
                          border: 'none',
                          color: '#e5e7f2',
                          fontSize: 10,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        <span style={{ display: 'inline-flex', gap: 1 }}>
                          <span style={{ width: 6, height: 6, borderRadius: '99px 0 0 99px', background: preset.colors.outfit1 }} />
                          <span style={{ width: 6, height: 6, background: preset.colors.outfit2 }} />
                          <span style={{ width: 6, height: 6, borderRadius: '0 99px 99px 0', background: preset.colors.details }} />
                        </span>
                        <span>{preset.name}</span>
                        {count > 0 && (
                          <span style={{ fontSize: 9, color: 'var(--kg-text-muted)' }}>· {count}</span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteWardrobePreset(preset.id)}
                        title={`Supprimer « ${preset.name} »`}
                        style={{
                          padding: '3px 5px',
                          background: 'transparent',
                          border: 'none',
                          borderLeft: '1px solid rgba(255,255,255,0.07)',
                          color: 'var(--kg-text-dim)',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                        }}
                      >
                        <Trash2 size={9} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* BOTTOM: DOFUS 3.0 INVENTORY COSMETIC GRID (ALL 14 CATEGORIES!) */}
        <div className="dofus-panel" style={{ padding: '11px 12px', display: 'flex', flexDirection: 'column', gap: 9, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 7 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={13} style={{ color: 'var(--kg-accent)' }} /> Inventaire Cosmétique ({totalCatalogCount})
            </span>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {cosCategory !== 'ornament' && cosCategory !== 'title' && cosCategory !== 'aura' && (
                <button
                  type="button"
                  className={`dofus-btn ${onlyColorable ? 'dofus-btn-primary' : ''}`}
                  style={{ padding: '4px 8px', fontSize: 10 }}
                  onClick={() => setOnlyColorable((v) => !v)}
                >
                  <Palette size={10} /> Caméléon
                </button>
              )}
              <div style={{ position: 'relative', width: 170 }}>
                <Search size={12} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--kg-text-muted)' }} />
                <input
                  type="text"
                  className="dofus-input"
                  style={{ padding: '4px 8px 4px 25px', fontSize: 11 }}
                  placeholder="Rechercher un nom…"
                  value={cosQuery}
                  onChange={(e) => setCosQuery(e.target.value)}
                />
              </div>
            </div>
          </div>

          <ChoicePanel label="Catégorie d’apparat" value={cosCategory} columns={3}
            options={allCategoryTabs.map(cat => ({id:cat.id,label:cat.label,badge:cat.count}))}
            onSelect={id => {setCosCategory(id); setVisibleCount(48);}}/>

          {cosCategory === 'ornament' ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(165px, 1fr))', gap: 6, maxHeight: 375, overflowY: 'auto', paddingRight: 3 }}>
              <button
                type="button"
                className={`cosmetic-tile ${!cosmetics.ornamentId ? 'selected' : ''}`}
                style={{ minHeight: 42, flexDirection: 'row', justifyContent: 'flex-start', padding: '7px 9px' }}
                onClick={() => onChangeCosmetics({ ...cosmetics, ornamentId: undefined })}
              >
                <X size={13} /> <span style={{ fontSize: 10.5, fontWeight: 600 }}>Aucun ornement</span>
              </button>
              {filteredOrnaments.slice(0, visibleCount).map((orn) => {
                const sel = cosmetics.ornamentId === orn.id;
                return (
                  <button
                    key={orn.id}
                    type="button"
                    className={`cosmetic-tile ${sel ? 'selected' : ''}`}
                    style={{ minHeight: 42, flexDirection: 'row', justifyContent: 'flex-start', padding: '7px 9px', gap: 7 }}
                    onClick={() => onChangeCosmetics({ ...cosmetics, ornamentId: sel ? undefined : orn.id })}
                  >
                    <Crown size={12} style={{ color: 'var(--kg-accent)', flexShrink: 0 }} />
                    <span style={{ fontSize: 10.5, fontWeight: 600, color: sel ? '#fff' : 'var(--kg-text-muted)', textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {orn.name}
                    </span>
                  </button>
                );
              })}
              {filteredOrnaments.length > visibleCount && (
                <button type="button" className="dofus-btn" style={{ gridColumn: '1 / -1', justifyContent: 'center' }} onClick={() => setVisibleCount((c) => c + 60)}>
                  Afficher plus ({filteredOrnaments.length - visibleCount} restants)
                </button>
              )}
            </div>
          ) : cosCategory === 'title' ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 6, maxHeight: 375, overflowY: 'auto', paddingRight: 3 }}>
              <button
                type="button"
                className={`cosmetic-tile ${!cosmetics.titleId ? 'selected' : ''}`}
                style={{ minHeight: 42, flexDirection: 'row', justifyContent: 'flex-start', padding: '7px 9px' }}
                onClick={() => onChangeCosmetics({ ...cosmetics, titleId: undefined })}
              >
                <X size={13} /> <span style={{ fontSize: 10.5, fontWeight: 600 }}>Aucun titre</span>
              </button>
              {filteredTitles.slice(0, visibleCount).map((ti) => {
                const sel = cosmetics.titleId === ti.id;
                const tName = gender === 'female' ? ti.nameFemale : ti.nameMale;
                return (
                  <button
                    key={ti.id}
                    type="button"
                    className={`cosmetic-tile ${sel ? 'selected' : ''}`}
                    style={{ minHeight: 42, flexDirection: 'row', justifyContent: 'flex-start', padding: '7px 9px', gap: 7 }}
                    onClick={() => onChangeCosmetics({ ...cosmetics, titleId: sel ? undefined : ti.id })}
                  >
                    <Award size={12} style={{ color: 'var(--kg-accent)', flexShrink: 0 }} />
                    <span style={{ fontSize: 10.5, fontWeight: 600, color: sel ? '#fff' : 'var(--kg-text-muted)', textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {tName}
                    </span>
                  </button>
                );
              })}
              {filteredTitles.length > visibleCount && (
                <button type="button" className="dofus-btn" style={{ gridColumn: '1 / -1', justifyContent: 'center' }} onClick={() => setVisibleCount((c) => c + 60)}>
                  Afficher plus ({filteredTitles.length - visibleCount} restants)
                </button>
              )}
            </div>
          ) : cosCategory === 'aura' ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(155px, 1fr))', gap: 7 }}>
              <button
                type="button"
                className={`cosmetic-tile ${!cosmetics.auraId ? 'selected' : ''}`}
                style={{ minHeight: 54, flexDirection: 'row', justifyContent: 'flex-start', padding: '7px 10px' }}
                onClick={() => onChangeCosmetics({ ...cosmetics, auraId: undefined })}
              >
                <X size={13} /> <span style={{ fontSize: 10.5, fontWeight: 600 }}>Aucune aura</span>
              </button>
              {AURA_OPTIONS.map((au) => {
                const sel = cosmetics.auraId === au.id;
                return (
                  <button
                    key={au.id}
                    type="button"
                    className={`cosmetic-tile ${sel ? 'selected' : ''}`}
                    style={{ minHeight: 54, flexDirection: 'row', justifyContent: 'flex-start', padding: '7px 10px', gap: 8 }}
                    onClick={() => onChangeCosmetics({ ...cosmetics, auraId: sel ? undefined : au.id })}
                  >
                    <span
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: 99,
                        background: `radial-gradient(circle, ${au.color}, transparent 75%)`,
                        border: `1.5px solid ${au.color}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <Flame size={10} style={{ color: '#fff' }} />
                    </span>
                    <span style={{ fontSize: 10.5, fontWeight: 600, color: sel ? '#fff' : 'var(--kg-text-muted)', textAlign: 'left' }}>
                      {au.name}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))',
                gap: 6,
                maxHeight: 375,
                overflowY: 'auto',
                paddingRight: 3,
              }}
            >
              <button
                type="button"
                className={`cosmetic-tile ${!cosmetics[cosCategory] ? 'selected' : ''}`}
                onClick={() => onChangeCosmetics({ ...cosmetics, [cosCategory]: undefined })}
                style={{ color: 'var(--kg-text-muted)' }}
              >
                <X size={17} />
                <span style={{ fontSize: 9.5, fontWeight: 700 }}>Aucun</span>
              </button>

              {filteredItems.slice(0, visibleCount).map((item) => {
                const isEquipped = cosmetics[cosCategory] === item.skinId;
                return (
                  <button
                    key={`${item.category}-${item.skinId}-${item.itemId || 0}`}
                    type="button"
                    aria-pressed={isEquipped} className={`cosmetic-tile ${isEquipped ? 'selected' : ''}`}
                    onClick={() =>
                      onChangeCosmetics({
                        ...cosmetics,
                        [cosCategory]: isEquipped ? undefined : item.skinId,
                      })
                    }
                    title={`${item.label}${item.colorable ? ' • Caméléon (suit tes couleurs)' : ''}`}
                  >
                    {item.colorable && (
                      <span
                        style={{
                          position: 'absolute',
                          top: 5,
                          right: 5,
                          width: 6,
                          height: 6,
                          borderRadius: 99,
                          background: 'linear-gradient(135deg, #e2e4ec, #a855f7, #d4af6a)',
                        }}
                        title="Caméléon"
                      />
                    )}
                    <img
                      src={item.previewUrl}
                      alt={item.label}
                      loading="lazy"
                      style={{
                        width: 58,
                        height: 58,
                        objectFit: 'contain',
                      }}
                    />
                    <span
                      style={{
                        fontSize: 9,
                        fontWeight: 600,
                        color: isEquipped ? '#fff' : 'var(--kg-text-muted)',
                        maxWidth: '100%',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', lineHeight: 1.25,
                        padding: '0 2px',
                      }}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}

              {filteredItems.length > visibleCount && (
                <button
                  type="button"
                  className="dofus-btn"
                  style={{ gridColumn: '1 / -1', justifyContent: 'center', marginTop: 4 }}
                  onClick={() => setVisibleCount((c) => c + 60)}
                >
                  Afficher plus ({filteredItems.length - visibleCount} restants)
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
