import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Monitor, Palette, RotateCcw, UserPlus, X } from 'lucide-react';
import { Check, ChevronLeft, ChevronRight, Compass, Sparkles } from './DofusGlyphs';
import { AppSettings, DofusWindowInfo, ThemePresetId } from '../types/dofus';
import { DOFUS_CLASSES, DOFUS_SERVERS, getClassById } from '../data/classes';
import { DOFUS_ROADMAPS } from '../data/roadmaps';
import { PROGRESSION_GUIDES } from '../data/progressionGuides';
import { THEME_PRESETS } from '../data/themes';
import { CharacterColors } from '../services/characterRenderer';
import { DofusUnityCanvas, getOfficialUnityColors, UNITY_BREEDS } from './DofusUnityCanvas';
import { DofusPicker } from './DofusPicker';
import { DodexEggLogo } from './DodexEggLogo';
import type { AccountSync } from '../hooks/useAccountSync';
import { GuideProgressPicker } from './GuideProgressPicker';
import { questsDoneUpTo } from '../utils/guideProgress';

export interface OnboardingResult {
  name: string;
  classId: number;
  gender: 'male' | 'female';
  server: string;
  level: number;
  dofusWindowTitle: string;
  activeRoadmapId: string;
  faceIndex: number;
  colors: CharacterColors;
  completedQuestIds: number[];
}

interface OnboardingWizardProps {
  account: AccountSync;
  mode: 'welcome' | 'create';
  initialName?: string;
  initialClassId?: number;
  initialGender?: 'male' | 'female';
  initialServer?: string;
  initialLevel?: number;
  dofusWindows: DofusWindowInfo[];
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRefreshWindows: () => Promise<DofusWindowInfo[]>;
  onComplete: (result: OnboardingResult) => void;
  onSkipOrClose: () => void;
}

const QUICK_LEVELS = [1, 60, 110, 150, 199, 200];

const FEATURED_OBJECTIVE_IDS = [
  'guide-route-1-200',
  'dofus-argente',
  'dofus-cawotte',
  'dofus-emeraude',
  'dofus-pourpre',
  'dofus-turquoise',
  'dofus-ocre',
  'dofus-vulbis',
  'dofus-ivoire',
  'dofus-ebene',
];

function suggestRoadmapForLevel(lvl: number): string {
  if (lvl < 50) return 'guide-route-1-200';
  if (lvl < 95) return 'dofus-cawotte';
  if (lvl < 120) return 'dofus-emeraude';
  if (lvl < 155) return 'dofus-pourpre';
  if (lvl < 185) return 'dofus-turquoise';
  return 'dofus-vulbis';
}

const ALL_GUIDES = [...PROGRESSION_GUIDES, ...DOFUS_ROADMAPS];

const COLOR_CHANNELS: { key: keyof CharacterColors; label: string }[] = [
  { key: 'skin', label: 'Peau' },
  { key: 'hair', label: 'Cheveux' },
  { key: 'outfit1', label: 'Tenue 1' },
  { key: 'outfit2', label: 'Tenue 2' },
  { key: 'details', label: 'Détails' },
];

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  account,
  mode,
  initialName = '',
  initialClassId = 8,
  initialGender = 'male',
  initialServer = DOFUS_SERVERS[0],
  initialLevel = 200,
  dofusWindows,
  settings,
  onUpdateSettings,
  onRefreshWindows,
  onComplete,
  onSkipOrClose,
}) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState(initialName === 'Aventurier' ? '' : initialName);
  const [classId, setClassId] = useState<number>(initialClassId);
  const [gender, setGender] = useState<'male' | 'female'>(initialGender);
  const [server, setServer] = useState<string>(initialServer || DOFUS_SERVERS[0]);
  const [level, setLevel] = useState<number>(initialLevel);
  const [dofusWindowTitle, setDofusWindowTitle] = useState<string>('');
  const [faceIndex, setFaceIndex] = useState<number>(0);
  const [direction, setDirection] = useState<number>(1);
  const [colors, setColors] = useState<CharacterColors>(() =>
    getOfficialUnityColors(initialClassId, initialGender)
  );
  const [customColorsTouched, setCustomColorsTouched] = useState(false);
  const [activeRoadmapId, setActiveRoadmapId] = useState<string>(() =>
    suggestRoadmapForLevel(initialLevel)
  );
  const [objectiveTouched, setObjectiveTouched] = useState(false);
  const [nameError, setNameError] = useState(false);
  const [choosingWindow, setChoosingWindow] = useState(false);
  const [lastDone, setLastDone] = useState<Record<string, number>>({});
  const completedQuestIds = useMemo(() => questsDoneUpTo(ALL_GUIDES, lastDone), [lastDone]);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const dragStartXRef = useRef<number | null>(null);

  useEffect(() => {
    onRefreshWindows();
    const t = setTimeout(() => nameInputRef.current?.focus(), 120);
    return () => clearTimeout(t);
  }, [onRefreshWindows]);

  // Update official Ankama class colors when switching class/gender unless user already customized colors
  const handleSelectClass = (nextClassId: number) => {
    setClassId(nextClassId);
    setFaceIndex(0);
    if (!customColorsTouched) {
      setColors(getOfficialUnityColors(nextClassId, gender));
    }
  };

  const handleSelectGender = (nextGender: 'male' | 'female') => {
    setGender(nextGender);
    setFaceIndex(0);
    if (!customColorsTouched) {
      setColors(getOfficialUnityColors(classId, nextGender));
    }
  };

  const handleLevelChange = (nextLevel: number) => {
    const clamped = Math.max(1, Math.min(200, Number.isFinite(nextLevel) ? nextLevel : 1));
    setLevel(clamped);
    if (!objectiveTouched) {
      setActiveRoadmapId(suggestRoadmapForLevel(clamped));
    }
  };

  const pickWindow = (win: DofusWindowInfo) => {
    const extracted = win.MainWindowTitle.split(' - ')[0]?.trim() || '';
    if (extracted) {
      setName(extracted);
      setNameError(false);
    }
    setDofusWindowTitle(win.MainWindowTitle);
    setChoosingWindow(false);
  };

  const handleDetectDofusWindow = async () => {
    const open = await onRefreshWindows();
    if (open.length === 1) pickWindow(open[0]);
    else setChoosingWindow(open.length > 1);
  };

  const selectedClass = getClassById(classId);
  const breedEntry = UNITY_BREEDS[String(classId)] || UNITY_BREEDS['8'];
  const faceCount = Math.max(
    1,
    (gender === 'female' ? breedEntry.femaleHeads : breedEntry.maleHeads)?.length || 8
  );

  const objectives = useMemo(() => {
    return FEATURED_OBJECTIVE_IDS.map((id) => ALL_GUIDES.find((g) => g.id === id)).filter(
      (g): g is NonNullable<typeof g> => Boolean(g)
    );
  }, []);

  const handleNextStep = () => {
    if (!name.trim()) {
      setNameError(true);
      nameInputRef.current?.focus();
      return;
    }
    setNameError(false);
    setStep(2);
  };

  const handleFinish = () => {
    const cleanName = name.trim() || selectedClass.name;
    onComplete({
      name: cleanName,
      classId,
      gender,
      server,
      level: Math.max(1, Math.min(200, level || 1)),
      dofusWindowTitle,
      activeRoadmapId,
      faceIndex,
      colors,
      completedQuestIds,
    });
  };

  const handleThemeSelect = (presetId: ThemePresetId) => {
    const preset = THEME_PRESETS.find((t) => t.id === presetId);
    if (!preset) return;
    onUpdateSettings({
      themePreset: preset.id,
      accentColor: preset.accent,
      secondaryColor: preset.secondary,
    });
  };

  return (
    <div
      className="anim-fade-up"
      style={{
        position: 'absolute',
        inset: 0,
        top: 44, // keep custom Electron titlebar draggable & accessible
        zIndex: 75,
        background: 'var(--kg-bg-base)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {/* Subtle Adaptive Class Atmosphere */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          background: `radial-gradient(ellipse 55% 60% at 22% 38%, ${selectedClass.color}20 0%, transparent 68%), radial-gradient(ellipse 45% 50% at 84% 78%, color-mix(in srgb, var(--kg-accent) 16%, transparent) 0%, transparent 70%)`,
          transition: 'background 0.55s ease',
        }}
      />

      {/* Top Bar of Wizard */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '14px 24px 12px',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
          <DodexEggLogo size={26} />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                className="font-dofus"
                style={{ fontSize: 16, fontWeight: 800, color: '#faf9fd', letterSpacing: '-0.02em' }}
              >
                {mode === 'welcome' ? 'Bienvenue sur DODEX' : 'Créer un personnage Unity'}
              </span>
              <span
                style={{
                  fontSize: 9.5,
                  fontWeight: 700,
                  padding: '2px 7px',
                  borderRadius: 99,
                  background: 'color-mix(in srgb, var(--kg-accent) 16%, rgba(255,255,255,0.04))',
                  color: 'color-mix(in srgb, var(--kg-accent) 85%, white 20%)',
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                }}
              >
                Dofus 3 Unity
              </span>
            </div>
            <p style={{ fontSize: 11.5, color: 'var(--kg-text-muted)', marginTop: 1 }}>
              {mode === 'welcome'
                ? 'Configure ton personnage pour personnaliser tes guides, ton showroom et ton auto-travel.'
                : 'Ajoute un nouveau profil indépendant avec son propre suivi de quêtes et son apparence.'}
            </p>
          </div>
        </div>

        {/* Step Indicator + Skip/Close */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {mode === 'welcome' && account.status?.configured && (
            <>
              {account.error && <span role="alert" style={{ fontSize: 11.5, color: '#fda4af', maxWidth: 260 }}>{account.error}</span>}
              {account.status.connected ? (
                <span style={{ fontSize: 11.5, color: '#6ee7b7' }}>Connecté : {account.status.name}</span>
              ) : (
                <button
                  type="button"
                  className="dofus-btn"
                  onClick={account.busy === 'signin' ? account.cancelSignIn : account.signIn}
                  title="Récupère ta progression enregistrée avec ton compte Discord. DODEX reçoit ton identifiant, ton pseudo et ton e-mail Discord."
                >
                  {account.busy === 'signin' ? 'Annuler la connexion' : 'Se connecter avec Discord'}
                </button>
              )}
            </>
          )}
          <div className="titlebar-pill" style={{ padding: 3, gap: 3 }}>
            <button
              type="button"
              onClick={() => setStep(1)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 10px',
                borderRadius: 6,
                border: 'none',
                cursor: 'pointer',
                fontSize: 11,
                fontWeight: 700,
                background: step === 1 ? 'rgba(255,255,255,0.1)' : 'transparent',
                color: step === 1 ? '#fff' : 'var(--kg-text-muted)',
                transition: 'all 0.16s ease',
              }}
            >
              <span
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: 99,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 9.5,
                  background: step === 1 ? 'var(--kg-accent)' : 'rgba(255,255,255,0.1)',
                  color: step === 1 ? 'var(--kg-on-accent, #08080c)' : '#fff',
                }}
              >
                {step > 1 ? <Check size={10} /> : '1'}
              </span>
              Personnage
            </button>
            <button
              type="button"
              onClick={handleNextStep}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 10px',
                borderRadius: 6,
                border: 'none',
                cursor: 'pointer',
                fontSize: 11,
                fontWeight: 700,
                background: step === 2 ? 'rgba(255,255,255,0.1)' : 'transparent',
                color: step === 2 ? '#fff' : 'var(--kg-text-muted)',
                transition: 'all 0.16s ease',
              }}
            >
              <span
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: 99,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 9.5,
                  background: step === 2 ? 'var(--kg-accent)' : 'rgba(255,255,255,0.1)',
                  color: step === 2 ? 'var(--kg-on-accent, #08080c)' : '#fff',
                }}
              >
                2
              </span>
              Objectif & Thème
            </button>
          </div>

          <button
            type="button"
            onClick={onSkipOrClose}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '5px 10px',
              borderRadius: 8,
              border: '1px solid rgba(255,255,255,0.08)',
              background: 'rgba(255,255,255,0.03)',
              color: 'var(--kg-text-muted)',
              fontSize: 11,
              fontWeight: 600,
              cursor: 'pointer',
            }}
            title={mode === 'welcome' ? 'Passer et utiliser le profil par défaut' : 'Fermer'}
          >
            {mode === 'welcome' ? 'Passer' : <X size={13} />}
          </button>
        </div>
      </div>

      {/* Main Split Content */}
      <div
        className="dodex-onboarding-grid"
        style={{
          position: 'relative',
          zIndex: 2,
          flex: 1,
          minHeight: 0,
          padding: '18px 24px 20px',
          overflowY: 'auto',
        }}
      >
        {/* LEFT STAGE — LIVE UNITY CHARACTER PREVIEW */}
        <div
          className="dodex-surface-quiet"
          style={{
            borderRadius: 16,
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 12,
            border: '1px solid rgba(255,255,255,0.065)',
            background:
              'linear-gradient(180deg, rgba(255,255,255,0.025) 0%, rgba(10,10,16,0.72) 100%)',
            minHeight: 420,
          }}
        >
          {/* Gender + Face Controls */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div className="titlebar-pill" style={{ padding: 2 }}>
              <button
                type="button"
                onClick={() => handleSelectGender('male')}
                style={{
                  padding: '4px 10px',
                  borderRadius: 6,
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 11,
                  fontWeight: 700,
                  background: gender === 'male' ? 'rgba(255,255,255,0.12)' : 'transparent',
                  color: gender === 'male' ? '#fff' : 'var(--kg-text-muted)',
                }}
              >
                ♂ Homme
              </button>
              <button
                type="button"
                onClick={() => handleSelectGender('female')}
                style={{
                  padding: '4px 10px',
                  borderRadius: 6,
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 11,
                  fontWeight: 700,
                  background: gender === 'female' ? 'rgba(255,255,255,0.12)' : 'transparent',
                  color: gender === 'female' ? '#fff' : 'var(--kg-text-muted)',
                }}
              >
                ♀ Femme
              </button>
            </div>

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <button
                type="button"
                className="dofus-btn-icon"
                style={{ width: 24, height: 24 }}
                onClick={() => setFaceIndex((f) => (f - 1 + faceCount) % faceCount)}
                title="Visage précédent"
              >
                <ChevronLeft size={13} />
              </button>
              <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--kg-text-muted)', minWidth: 50, textAlign: 'center' }}>
                Visage {faceIndex + 1}/{faceCount}
              </span>
              <button
                type="button"
                className="dofus-btn-icon"
                style={{ width: 24, height: 24 }}
                onClick={() => setFaceIndex((f) => (f + 1) % faceCount)}
                title="Visage suivant"
              >
                <ChevronRight size={13} />
              </button>
            </div>
          </div>

          {/* Interactive 360° WebGL Character Stage */}
          <div
            onPointerDown={(e) => {
              dragStartXRef.current = e.clientX;
            }}
            onPointerMove={(e) => {
              if (dragStartXRef.current === null) return;
              const dx = e.clientX - dragStartXRef.current;
              if (Math.abs(dx) >= 28) {
                setDirection((d) => (d + (dx > 0 ? 1 : 7)) % 8);
                dragStartXRef.current = e.clientX;
              }
            }}
            onPointerUp={() => {
              dragStartXRef.current = null;
            }}
            onPointerLeave={() => {
              dragStartXRef.current = null;
            }}
            style={{
              position: 'relative',
              flex: 1,
              minHeight: 215,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'grab',
              userSelect: 'none',
            }}
            title="Glisse horizontalement pour faire pivoter ton personnage"
          >
            {/* Floor pedestal glow */}
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                bottom: 14,
                width: 150,
                height: 28,
                borderRadius: '50%',
                background: `radial-gradient(ellipse at center, ${selectedClass.color}38 0%, transparent 72%)`,
                filter: 'blur(6px)',
              }}
            />

            <button
              type="button"
              className="dofus-btn-icon"
              style={{ position: 'absolute', left: 2, top: '50%', transform: 'translateY(-50%)', width: 26, height: 26, zIndex: 3 }}
              onClick={() => setDirection((d) => (d + 7) % 8)}
              title="Pivoter à gauche"
            >
              <ChevronLeft size={14} />
            </button>

            <div style={{ width: 210, height: 210, position: 'relative', zIndex: 2 }}>
              <DofusUnityCanvas
                classId={classId}
                gender={gender}
                faceIndex={faceIndex}
                direction={direction}
                colors={colors}
                scale={2.45}
              />
            </div>

            <button
              type="button"
              className="dofus-btn-icon"
              style={{ position: 'absolute', right: 2, top: '50%', transform: 'translateY(-50%)', width: 26, height: 26, zIndex: 3 }}
              onClick={() => setDirection((d) => (d + 1) % 8)}
              title="Pivoter à droite"
            >
              <ChevronRight size={14} />
            </button>
          </div>

          {/* 5 Live Color Swatches */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--kg-text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Palette size={11} style={{ color: selectedClass.color }} />
                Couleurs du personnage
              </span>
              <button
                type="button"
                onClick={() => {
                  setColors(getOfficialUnityColors(classId, gender));
                  setCustomColorsTouched(false);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  background: 'none',
                  border: 'none',
                  color: 'var(--kg-text-dim)',
                  fontSize: 10,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
                title="Réinitialiser aux couleurs officielles Ankama"
              >
                <RotateCcw size={10} /> Officielles
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
              {COLOR_CHANNELS.map((ch) => (
                <label
                  key={ch.key}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 4,
                    cursor: 'pointer',
                  }}
                >
                  <div
                    style={{
                      position: 'relative',
                      width: '100%',
                      height: 24,
                      borderRadius: 7,
                      background: colors[ch.key],
                      border: '1px solid rgba(255,255,255,0.18)',
                      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.22)',
                      overflow: 'hidden',
                    }}
                  >
                    <input
                      type="color"
                      value={colors[ch.key]}
                      onChange={(e) => {
                        setCustomColorsTouched(true);
                        setColors((prev) => ({ ...prev, [ch.key]: e.target.value }));
                      }}
                      style={{
                        position: 'absolute',
                        inset: 0,
                        opacity: 0,
                        width: '100%',
                        height: '100%',
                        cursor: 'pointer',
                      }}
                    />
                  </div>
                  <span style={{ fontSize: 9.5, color: 'var(--kg-text-dim)', fontWeight: 600 }}>{ch.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Live Character Identity Card */}
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 11,
              background: 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(255,255,255,0.06)',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <img
              src={selectedClass.symbolUrl}
              alt=""
              style={{
                width: 30,
                height: 30,
                borderRadius: 8,
                background: '#0d0d13',
                border: `1px solid ${selectedClass.color}66`,
                padding: 2,
                flexShrink: 0,
              }}
            />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  fontSize: 13.5,
                  fontWeight: 800,
                  color: '#fff',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {name.trim() || 'Ton Aventurier'}
              </div>
              <div style={{ fontSize: 11, color: 'var(--kg-text-muted)', display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                <span style={{ color: selectedClass.color, fontWeight: 700 }}>{selectedClass.name}</span>
                <span>•</span>
                <span>{server}</span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT PANEL — STEP 1 OR STEP 2 */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 16,
            minWidth: 0,
          }}
        >
          {step === 1 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Identity Fields (Pseudo + Serveur uniquement — zéro saisie de niveau inutile!) */}
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(190px, 1.4fr) minmax(150px, 1fr)', gap: 10 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }}>
                    <label style={{ fontSize: 11, fontWeight: 700, color: '#e6e4ee' }}>
                      Pseudo en jeu <span style={{ color: 'var(--kg-accent)' }}>*</span>
                    </label>
                    {dofusWindows.length > 0 && (
                      <button
                        type="button"
                        onClick={handleDetectDofusWindow}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          background: 'rgba(16,185,129,0.14)',
                          border: '1px solid rgba(16,185,129,0.34)',
                          color: '#34d399',
                          borderRadius: 6,
                          padding: '1.5px 6px',
                          fontSize: 9.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                        title="Importer le pseudo depuis la fenêtre Dofus ouverte"
                      >
                        <Monitor size={10} /> Détecter
                      </button>
                    )}
                  </div>
                  <input
                    ref={nameInputRef}
                    type="text"
                    className="dofus-input"
                    placeholder="Ex: Zerk-Iop, Lyra..."
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (nameError && e.target.value.trim()) setNameError(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleNextStep();
                      }
                    }}
                    style={{
                      borderColor: nameError ? '#f43f5e' : undefined,
                      boxShadow: nameError ? '0 0 0 2px rgba(244,63,94,0.22)' : undefined,
                    }}
                  />
                  {choosingWindow && dofusWindows.length > 0 && (
                    <div role="group" aria-label="Fenêtres Dofus ouvertes" style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
                      {dofusWindows.map((win) => (
                        <button
                          key={win.Id}
                          type="button"
                          className="dofus-btn"
                          style={{ fontSize: 10.5, padding: '4px 8px' }}
                          onClick={() => pickWindow(win)}
                        >
                          <Monitor size={11} /> {win.MainWindowTitle}
                        </button>
                      ))}
                    </div>
                  )}
                  {nameError && (
                    <div style={{ fontSize: 10.5, color: '#fb7185', marginTop: 4 }}>
                      Entre le pseudo de ton personnage pour continuer.
                    </div>
                  )}
                </div>

                <div>
                  <label style={{ fontSize: 11, fontWeight: 700, color: '#e6e4ee', display: 'block', marginBottom: 5 }}>
                    Serveur
                  </label>
                  <DofusPicker
                    value={server}
                    options={DOFUS_SERVERS.map((s) => ({ value: s, label: s }))}
                    onChange={setServer}
                  />
                </div>
              </div>

              {/* 20 Official Dofus 3 Unity Classes Grid */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: '#e6e4ee' }}>
                    Choisis ta classe <span style={{ color: 'var(--kg-text-muted)', fontWeight: 500 }}>(20 classes Dofus 3 Unity)</span>
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: selectedClass.color }}>
                    {selectedClass.name} — {selectedClass.roles.join(' · ')}
                  </span>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(90px, 1fr))',
                    gap: 7,
                  }}
                >
                  {DOFUS_CLASSES.map((c) => {
                    const selected = c.id === classId;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => handleSelectClass(c.id)}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 5,
                          padding: '8px 5px',
                          borderRadius: 11,
                          cursor: 'pointer',
                          border: selected
                            ? `1.5px solid ${c.color}`
                            : '1px solid rgba(255,255,255,0.065)',
                          background: selected
                            ? `linear-gradient(180deg, ${c.color}24 0%, rgba(14,14,20,0.86) 100%)`
                            : 'rgba(255,255,255,0.025)',
                          color: selected ? '#fff' : 'var(--kg-text-muted)',
                          transition: 'transform 0.14s ease, border-color 0.14s ease, background 0.14s ease',
                          transform: selected ? 'translateY(-1px)' : 'none',
                        }}
                      >
                        <div style={{ position: 'relative', width: 40, height: 40 }}>
                          <img
                            src={c.unityAvatarUrl}
                            alt={c.name}
                            style={{
                              width: 40,
                              height: 40,
                              borderRadius: 9,
                              objectFit: 'cover',
                              background: '#0d0d13',
                              border: selected ? `1px solid ${c.color}88` : '1px solid rgba(255,255,255,0.08)',
                            }}
                          />
                          <img
                            src={c.symbolUrl}
                            alt=""
                            style={{
                              position: 'absolute',
                              right: -4,
                              bottom: -4,
                              width: 18,
                              height: 18,
                              borderRadius: 99,
                              background: '#0d0d13',
                              border: `1px solid ${selected ? c.color : 'rgba(255,255,255,0.16)'}`,
                            }}
                          />
                        </div>
                        <span style={{ fontSize: 10.5, fontWeight: selected ? 700 : 600 }}>{c.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {/* First Objective Selection */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Compass size={14} style={{ color: 'var(--kg-accent)' }} />
                      Ton premier objectif sur DODEX
                    </div>
                    <p style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 2 }}>
                      Pré-sélectionné pour ton niveau {level} — modifiable à tout moment depuis Guides.
                    </p>
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))',
                    gap: 8,
                  }}
                >
                  {objectives.map((g) => {
                    const selected = activeRoadmapId === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          setActiveRoadmapId(g.id);
                          setObjectiveTouched(true);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 9,
                          padding: '9px 10px',
                          borderRadius: 11,
                          textAlign: 'left',
                          cursor: 'pointer',
                          border: selected
                            ? `1.5px solid var(--kg-accent)`
                            : '1px solid rgba(255,255,255,0.07)',
                          background: selected
                            ? `linear-gradient(135deg, color-mix(in srgb,var(--kg-accent) 13%,transparent) 0%, rgba(14,14,20,0.85) 100%)`
                            : 'rgba(255,255,255,0.025)',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        <img
                          src={g.iconUrl}
                          alt=""
                          style={{ width: 28, height: 28, objectFit: 'contain', flexShrink: 0 }}
                        />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              fontSize: 11.5,
                              fontWeight: 700,
                              color: selected ? '#fff' : '#d7d5e2',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {g.name}
                          </div>
                          <div style={{ fontSize: 10, color: 'var(--kg-text-muted)' }}>
                            Niv. {g.level} • {g.category}
                          </div>
                        </div>
                        {selected && <Check size={14} style={{ color: 'var(--kg-bright)', flexShrink: 0 }} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <GuideProgressPicker guides={ALL_GUIDES} lastDone={lastDone} doneCount={completedQuestIds.length} onChange={setLastDone} />

              {/* OLED Theme Choice */}
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                  <Sparkles size={14} style={{ color: 'var(--kg-accent)' }} />
                  Ambiance OLED de l'interface
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 8 }}>
                  {THEME_PRESETS.map((t) => {
                    const active = settings.themePreset === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleThemeSelect(t.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 9,
                          padding: '9px 10px',
                          borderRadius: 11,
                          textAlign: 'left',
                          cursor: 'pointer',
                          border: active ? `1.5px solid ${t.accent}` : '1px solid rgba(255,255,255,0.07)',
                          background: active ? `${t.accent}18` : 'rgba(255,255,255,0.025)',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        <div
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: 7,
                            background: `linear-gradient(135deg, ${t.accent} 0%, ${t.secondary} 100%)`,
                            border: '1px solid rgba(255,255,255,0.2)',
                            flexShrink: 0,
                          }}
                        />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: 11, fontWeight: 700, color: active ? '#fff' : '#d7d5e2' }}>
                            {t.name.replace('OLED ', '')}
                          </div>
                          <div
                            style={{
                              fontSize: 9.5,
                              color: 'var(--kg-text-muted)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {t.subtitle}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Ready Summary Strip */}
              <div
                style={{
                  padding: '11px 14px',
                  borderRadius: 12,
                  background: 'rgba(255,255,255,0.028)',
                  border: '1px solid rgba(255,255,255,0.065)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 10,
                  fontSize: 11,
                  color: 'var(--kg-text-muted)',
                }}
              >
                <span>
                  Tout est prêt pour <strong style={{ color: '#fff' }}>{name.trim() || selectedClass.name}</strong> ({selectedClass.name} Niv. {level} · {server})
                </span>
                <span style={{ color: '#34d399', fontWeight: 700, fontSize: 10.5 }}>
                  Auto-Travel 1-clic · Guides · Stuffs · Chasse · Ocre
                </span>
              </div>
            </div>
          )}

          {/* Footer Action Buttons */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              paddingTop: 12,
              borderTop: '1px solid rgba(255,255,255,0.06)',
            }}
          >
            {step === 2 ? (
              <button
                type="button"
                className="dofus-btn"
                onClick={() => setStep(1)}
              >
                <ArrowLeft size={14} /> Modifier le personnage
              </button>
            ) : (
              <div style={{ fontSize: 11, color: 'var(--kg-text-dim)' }}>
                Tu pourras créer d'autres personnages à tout moment dans l'onglet <strong style={{ color: '#d7d5e2' }}>Personnages</strong>.
              </div>
            )}

            {step === 1 ? (
              <button
                type="button"
                className="dofus-btn dofus-btn-primary"
                style={{ padding: '9px 18px', fontSize: 12.5 }}
                onClick={handleNextStep}
              >
                Continuer <ArrowRight size={14} />
              </button>
            ) : (
              <button
                type="button"
                className="dofus-btn dofus-btn-primary"
                style={{ padding: '9px 20px', fontSize: 12.5 }}
                onClick={handleFinish}
              >
                <UserPlus size={14} />
                {mode === 'welcome' ? "Lancer l'aventure sur DODEX" : 'Créer ce personnage'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
