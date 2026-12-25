import React, { useMemo, useState } from 'react';
import { Check, GripVertical, Lock, Maximize2, PanelRight, Search, Unlock, X } from 'lucide-react';
import { Navigation } from './DofusGlyphs';
import { CharacterProfile, DofusRoadmap, DofusWindowInfo } from '../types/dofus';
import { getClassById } from '../data/classes';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import { DodexEggLogo } from './DodexEggLogo';

interface MiniDockViewProps {
  profile: CharacterProfile;
  activeRoadmap: DofusRoadmap;
  dofusWindows: DofusWindowInfo[];
  isLocked: boolean;
  inlineFeedback?: { title: string; tone: 'success' | 'warn' | 'info' } | null;
  onToggleStep: (stepId: string) => void;
  onToggleQuest: (questId: number) => void;
  onTravel: (x: number, y: number, label?: string) => void;
  onOpenSearch: () => void;
  onOpenHuntHud: () => void;
  onOpenHud: () => void;
  onExpand: () => void;
  onToggleLock: () => void;
  onClose: () => void;
}

export const MiniDockView: React.FC<MiniDockViewProps> = ({
  profile,
  activeRoadmap,
  dofusWindows,
  isLocked,
  inlineFeedback,
  onToggleStep,
  onToggleQuest,
  onTravel,
  onOpenSearch,
  onOpenHuntHud,
  onOpenHud,
  onExpand,
  onToggleLock,
  onClose,
}) => {
  const [stepFlash, setStepFlash] = useState(false);

  const { pct, nextQ, nextStep, nextCoord, allStepsDone } = useMemo(() => {
    const allQ = activeRoadmap.phases.flatMap((p) => p.quests);
    const doneQCount = allQ.filter((q) => profile.completedQuestIds.includes(q.dofusdbId)).length;
    const progressPct = allQ.length > 0 ? Math.round((doneQCount / allQ.length) * 100) : 0;
    const currentQ = allQ.find((q) => !profile.completedQuestIds.includes(q.dofusdbId)) || null;
    const pendingStep = currentQ?.steps.find((st) => !profile.completedStepIds.includes(st.id)) || null;
    const displayStep = pendingStep || currentQ?.steps[currentQ.steps.length - 1] || null;
    const coord =
      displayStep?.coords?.[0] ||
      currentQ?.steps.find((st) => st.coords && st.coords.length > 0)?.coords?.[0] ||
      null;

    return {
      pct: progressPct,
      nextQ: currentQ,
      nextStep: pendingStep,
      nextCoord: coord,
      allStepsDone: Boolean(currentQ && !pendingStep),
    };
  }, [activeRoadmap, profile.completedQuestIds, profile.completedStepIds]);

  const cls = getClassById(profile.classId);
  const connected = dofusWindows.length > 0;

  const handleQuickComplete = () => {
    if (!nextQ) return;

    if (nextStep) {
      const remainingAfter = nextQ.steps.filter(
        (st) => st.id !== nextStep.id && !profile.completedStepIds.includes(st.id)
      );
      onToggleStep(nextStep.id);
      if (remainingAfter.length === 0 && !profile.completedQuestIds.includes(nextQ.dofusdbId)) {
        onToggleQuest(nextQ.dofusdbId);
      }
    } else if (allStepsDone && !profile.completedQuestIds.includes(nextQ.dofusdbId)) {
      onToggleQuest(nextQ.dofusdbId);
    }

    setStepFlash(true);
    setTimeout(() => setStepFlash(false), 1100);
  };

  return (
    <div className="mini-dock-shell" onDoubleClick={onExpand}>
      {/* Main Horizontal Floating Bar */}
      <div
        className="dofus-titlebar"
        style={{
          flex: 1,
          minHeight: 0,
          borderBottom: 'none',
          background: 'transparent',
          padding: '0 9px 0 6px',
          gap: 8,
        }}
      >
        {/* Left: Drag Handle + Animated Crest + Class Head + Live Quest/Feedback */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, flex: 1 }}>
          <GripVertical
            size={13}
            style={{ color: 'rgba(255,255,255,0.22)', flexShrink: 0, marginRight: -3 }}
          />
          <DodexEggLogo size={24} />

          <div style={{ position: 'relative', flexShrink: 0 }}>
            <img
              src={profile.gender === 'male' ? cls.maleHeadUrl : cls.femaleHeadUrl}
              alt={cls.name}
              style={{
                width: 26,
                height: 26,
                borderRadius: 8,
                objectFit: 'contain',
                background: 'rgba(0,0,0,0.55)',
                border: `1px solid ${cls.color}80`,
                padding: 1,
                display: 'block',
              }}
            />
            <span
              title={connected ? `Connecté à ${dofusWindows[0].MainWindowTitle}` : 'Client Dofus hors-ligne'}
              style={{
                position: 'absolute',
                right: -2,
                bottom: -2,
                width: 7,
                height: 7,
                borderRadius: 999,
                background: connected ? '#22c55e' : '#52525b',
                border: '1.5px solid #050507',
                boxShadow: connected ? '0 0 6px #22c55e' : 'none',
              }}
            />
          </div>

          <div style={{ minWidth: 0, flex: 1, lineHeight: 1.2 }}>
            {inlineFeedback ? (
              <div
                className="anim-fade-up"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 11.5,
                  fontWeight: 700,
                  color:
                    inlineFeedback.tone === 'success'
                      ? '#6ee7b7'
                      : inlineFeedback.tone === 'warn'
                        ? '#fcd34d'
                        : '#fff',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 99,
                    background:
                      inlineFeedback.tone === 'success'
                        ? '#10b981'
                        : inlineFeedback.tone === 'warn'
                          ? '#f59e0b'
                          : 'var(--kg-accent)',
                    flexShrink: 0,
                  }}
                />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {inlineFeedback.title}
                </span>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 700,
                      color: '#fff',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {nextQ ? nextQ.name : `${activeRoadmap.name} — Terminé !`}
                  </span>
                  <span
                    className="dofus-badge dofus-badge-gold tabular-nums"
                    style={{ fontSize: 9, padding: '0 4.5px', flexShrink: 0 }}
                  >
                    {pct}%
                  </span>
                </div>
                <div
                  style={{
                    fontSize: 10,
                    color: stepFlash ? '#6ee7b7' : 'var(--kg-text-muted)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    transition: 'color 0.2s ease',
                  }}
                >
                  {stepFlash
                    ? '✓ Étape validée !'
                    : nextStep
                      ? nextStep.title
                      : nextQ
                        ? 'Toutes les étapes sont cochées — clique ✓ pour valider la quête'
                        : activeRoadmap.subtitle}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right: Self-contained controls (zero clipped tooltips!) */}
        <div
          className="no-drag"
          style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          {nextCoord && (
            <button
              type="button"
              className="coord-chip"
              style={{ padding: '3px 8px', fontSize: 10.5 }}
              title={`Auto-Travel vers [${nextCoord.x}, ${nextCoord.y}]${nextCoord.label ? ` — ${nextCoord.label}` : ''}`}
              onClick={() => onTravel(nextCoord.x, nextCoord.y, nextCoord.label || nextQ?.name)}
            >
              <Navigation size={10} />
              <span>
                [{nextCoord.x},{nextCoord.y}]
              </span>
            </button>
          )}

          {nextQ && (
            <button
              type="button"
              className="dofus-btn-icon"
              style={{
                width: 25,
                height: 25,
                color: '#4ade80',
                borderColor: 'rgba(74, 222, 128, 0.34)',
                background: stepFlash ? 'rgba(74, 222, 128, 0.26)' : 'rgba(74, 222, 128, 0.1)',
              }}
              title={nextStep ? `Valider l'étape : ${nextStep.title}` : `Valider la quête : ${nextQ.name}`}
              onClick={handleQuickComplete}
            >
              <Check size={12} />
            </button>
          )}

          <button
            type="button"
            className="dofus-btn-icon"
            style={{ width: 25, height: 25 }}
            title="Ouvrir Chasse au Trésor en HUD"
            onClick={onOpenHuntHud}
          >
            <img src={DOFUS_UI_ICONS.treasureChest} alt="" style={{ width: 13, height: 13, objectFit: 'contain' }} />
          </button>

          <button
            type="button"
            className="dofus-btn-icon"
            style={{ width: 25, height: 25 }}
            title="Recherche rapide (Ctrl+K)"
            onClick={onOpenSearch}
          >
            <Search size={11} />
          </button>

          <button
            type="button"
            className={`dofus-btn-icon ${isLocked ? 'active' : ''}`}
            style={{ width: 25, height: 25 }}
            title={isLocked ? 'Déverrouiller clics (Alt+L)' : 'Verrouiller clics traversants (Alt+L)'}
            onClick={onToggleLock}
          >
            {isLocked ? <Lock size={11} /> : <Unlock size={11} />}
          </button>

          <button
            type="button"
            className="dofus-btn-icon"
            style={{ width: 25, height: 25 }}
            title="Mode HUD Compact (Alt+H)"
            onClick={onOpenHud}
          >
            <PanelRight size={12} />
          </button>

          <button
            type="button"
            className="dofus-btn-icon"
            style={{ width: 25, height: 25 }}
            title="Agrandir DODEX (Alt+M ou double-clic)"
            onClick={onExpand}
          >
            <Maximize2 size={11} />
          </button>

          <button
            type="button"
            className="dofus-btn-icon dofus-btn-close"
            style={{ width: 25, height: 25 }}
            title="Fermer DODEX"
            onClick={onClose}
          >
            <X size={11} />
          </button>
        </div>
      </div>

      {/* Sleek Living Progress Strip at Bottom of Mini-Dock */}
      <div style={{ height: 3, width: '100%', background: 'rgba(255,255,255,0.05)', flexShrink: 0 }}>
        <div
          className="shimmer-bar"
          style={{
            height: '100%',
            width: `${Math.max(4, pct)}%`,
            transition: 'width 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      </div>
    </div>
  );
};
