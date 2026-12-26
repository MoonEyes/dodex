import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { CheckCircle2, Circle, PanelRight } from './DofusGlyphs';
import { ActiveGuideFocus, CharacterProfile, LiveQuestDetail } from '../types/dofus';
import { fetchQuestById } from '../services/dofusdb';
import { DOFUS_UI_ICONS, getOfficialQuestCategoryIcon } from '../data/uiIcons';
import { findCuratedQuestById } from '../services/questGuideEngine';
import { QuestStepGuidePanel } from './QuestStepGuidePanel';

interface QuestLiveDrawerProps {
  questId: number;
  dplnSlug?: string;
  profile: CharacterProfile;
  isCompleted: boolean;
  completedStepIds: string[];
  onToggleQuest: (questId: number) => void;
  onToggleStep: (stepId: string) => void;
  onSetStepsCompleted?: (stepIds: string[], completed: boolean) => void;
  onTravel: (x: number, y: number, label?: string) => void;
  onAskAi: (prompt: string) => void;
  onOpenExternal: (url: string) => void;
  onFollowInHud?: (focus: ActiveGuideFocus) => void;
  onSelectQuest?: (questId: number) => void;
  onClose: () => void;
  onQuestLoaded?: (detail: LiveQuestDetail) => void;
}

export const QuestLiveDrawer: React.FC<QuestLiveDrawerProps> = ({
  questId,
  profile,
  isCompleted,
  onToggleQuest,
  onToggleStep,
  onSetStepsCompleted,
  onTravel,
  onAskAi,
  onOpenExternal,
  onFollowInHud,
  onSelectQuest,
  onClose,
  onQuestLoaded,
}) => {
  const [detail, setDetail] = useState<LiveQuestDetail | null>(null);
  const curatedMatch = findCuratedQuestById(questId);

  useEffect(() => {
    let mounted = true;
    fetchQuestById(questId)
      .then((res) => {
        if (!mounted) return;
        setDetail(res);
        onQuestLoaded?.(res);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [questId]);

  const iconUrl =
    detail?.isDungeonQuest
      ? DOFUS_UI_ICONS.dungeonKey
      : curatedMatch?.roadmap.iconUrl || getOfficialQuestCategoryIcon(detail?.categoryName);

  const handleLaunchHud = () => {
    if (!onFollowInHud) return;
    if (curatedMatch) {
      onFollowInHud({
        kind: 'roadmap',
        roadmapId: curatedMatch.roadmap.id,
        questId,
      });
    } else if (detail) {
      onFollowInHud({
        kind: 'category',
        categoryId: detail.categoryId,
        categoryName: detail.categoryName || `Série #${detail.categoryId}`,
        questId: detail.id,
      });
    } else {
      onFollowInHud({
        kind: 'category',
        categoryId: 4,
        categoryName: 'Quête active',
        questId,
      });
    }
    onClose();
  };

  return (
    <div
      className="dodex-glass-backdrop"
      style={{
        zIndex: 60,
        display: 'flex',
        justifyContent: 'flex-end',
      }}
      onClick={onClose}
    >
      <div
        className="dodex-glass-sheet"
        style={{
          width: 'min(640px, 94vw)',
          height: '100%',
          borderRadius: '18px 0 0 18px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          borderRight: 'none',
          borderTop: 'none',
          borderBottom: 'none',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '13px 16px',
            borderBottom: '1px solid var(--kg-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            background: 'linear-gradient(180deg, rgba(255,255,255,0.04), transparent)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0, flex: 1 }}>
            <img
              src={iconUrl}
              alt=""
              style={{
                width: 38,
                height: 38,
                objectFit: 'contain',
                borderRadius: 10,
                background: 'rgba(0,0,0,0.4)',
                border: '1px solid rgba(255,255,255,0.08)',
                padding: 4,
                flexShrink: 0,
              }}
            />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span className="dofus-badge dofus-badge-gold">#{questId}</span>
                {detail?.categoryName && <span className="dofus-badge">{detail.categoryName}</span>}
                {detail && <span className="dofus-badge">Niv. {detail.levelMin}</span>}
                {detail?.isDungeonQuest && <span className="dofus-badge">Donjon</span>}
                {detail?.isPartyQuest && <span className="dofus-badge">Groupe</span>}
              </div>
              <h3 className="font-dofus" style={{ fontSize: 15.5, marginTop: 4, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {detail ? detail.name : curatedMatch?.quest.name || 'Chargement de la quête...'}
              </h3>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            {onFollowInHud && (
              <button
                type="button"
                className="dofus-btn dofus-btn-primary"
                style={{ padding: '5px 10px', fontSize: 11 }}
                onClick={handleLaunchHud}
                title="Suivre cette quête et sa série en fenêtre HUD Compacte"
              >
                <PanelRight size={13} /> HUD Compact
              </button>
            )}
            <button
              type="button"
              className={`dofus-btn ${isCompleted ? 'dofus-btn-emerald' : ''}`}
              style={{ padding: '5px 9px', fontSize: 11 }}
              onClick={() => onToggleQuest(questId)}
            >
              {isCompleted ? <CheckCircle2 size={13} /> : <Circle size={13} />}
              {isCompleted ? 'Terminée' : 'Valider'}
            </button>
            <button type="button" className="dofus-btn-icon" onClick={onClose} title="Fermer">
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Full Actionable Walkthrough Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 15 }}>
          <QuestStepGuidePanel
            questId={questId}
            profile={profile}
            curatedQuest={curatedMatch?.quest}
            mode="full"
            onToggleStep={onToggleStep}
            onSetStepsCompleted={onSetStepsCompleted}
            onToggleQuest={onToggleQuest}
            onTravel={onTravel}
            onSelectPrerequisiteQuest={(pid) => onSelectQuest?.(pid)}
            onOpenExternal={onOpenExternal}
            onAskAi={(prompt) => {
              onAskAi(prompt);
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
};
