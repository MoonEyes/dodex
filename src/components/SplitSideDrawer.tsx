import React, { useEffect, useMemo, useState } from 'react';
import { Columns2, X } from 'lucide-react';
import { ChevronLeft, ChevronRight, PanelRight, ShoppingBag } from './DofusGlyphs';
import { ActiveGuideFocus, CharacterProfile, CustomGuide, DofusRoadmap, LiveQuestSummary } from '../types/dofus';
import { DOFUS_UI_ICONS, getOfficialQuestCategoryIcon } from '../data/uiIcons';
import { fetchQuestsByCategory } from '../services/dofusdb';
import { buildSeriesQuestsFromRoadmap, sortCategoryQuests } from '../services/questGuideEngine';
import { useShoppingList } from '../services/shoppingList';
import { TreasureHuntView } from './TreasureHuntView';
import { ShoppingListPanel } from './ShoppingListPanel';
import { QuestStepGuidePanel } from './QuestStepGuidePanel';
import { GanymedeLivePlayer } from './GanymedeLiveGuideView';
import { TougliLivePlayer } from './TougliGuideView';

export type SplitToolTab = 'hunt' | 'quest' | 'cart';

interface SplitSideDrawerProps {
  activeTool: SplitToolTab;
  onChangeTool: (tab: SplitToolTab) => void;
  onClose: () => void;
  profile: CharacterProfile;
  activeRoadmap: DofusRoadmap;
  guideFocus: ActiveGuideFocus;
  customGuides?: CustomGuide[];
  onChangeGuideFocus: (focus: ActiveGuideFocus) => void;
  onToggleQuest: (questId: number) => void;
  onSetQuestsCompleted: (questIds: number[], completed: boolean) => void;
  onOpenLiveQuest: (questId: number) => void;
  onToggleAchievement: (achievementId: string) => void;
  onToggleStep: (stepId: string) => void;
  onSetStepsCompleted: (stepIds: string[], completed: boolean) => void;
  onFollowInHud: (focus: ActiveGuideFocus) => void;
  onTravel: (x: number, y: number, label?: string) => void;
}

export const SplitSideDrawer: React.FC<SplitSideDrawerProps> = ({
  activeTool,
  onChangeTool,
  onClose,
  profile,
  activeRoadmap,
  guideFocus,
  onChangeGuideFocus,
  onToggleQuest,
  onSetQuestsCompleted,
  onOpenLiveQuest,
  onToggleAchievement,
  onToggleStep,
  onSetStepsCompleted,
  onFollowInHud,
  onTravel,
}) => {
  const [catQuests, setCatQuests] = useState<LiveQuestSummary[]>([]);
  const { pendingCount: cartCount } = useShoppingList(profile.id);

  useEffect(() => {
    if (guideFocus.kind !== 'category') {
      setCatQuests([]);
      return;
    }
    let mounted = true;
    fetchQuestsByCategory(guideFocus.categoryId)
      .then((list) => {
        if (mounted) setCatQuests(sortCategoryQuests(list));
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [guideFocus.kind === 'category' ? guideFocus.categoryId : 0]);

  const seriesMeta = useMemo(() => {
    if (guideFocus.kind === 'category') {
      return {
        name: guideFocus.categoryName,
        iconUrl: getOfficialQuestCategoryIcon(guideFocus.categoryName),
        quests: catQuests.map((q) => ({
          questId: q.id,
          name: q.name,
          curatedQuest: undefined,
        })),
      };
    }
    const qs = buildSeriesQuestsFromRoadmap(activeRoadmap);
    return {
      name: activeRoadmap.name,
      iconUrl: activeRoadmap.iconUrl,
      quests: qs.map((q) => ({
        questId: q.questId,
        name: q.name,
        curatedQuest: q.curatedQuest,
      })),
    };
  }, [guideFocus, activeRoadmap, catQuests]);

  const activeIdx = useMemo(() => {
    if (seriesMeta.quests.length === 0) return 0;
    const reqId = guideFocus.kind === 'roadmap' || guideFocus.kind === 'category' ? guideFocus.questId : undefined;
    if (reqId) {
      const idx = seriesMeta.quests.findIndex((q) => q.questId === reqId);
      if (idx >= 0) return idx;
    }
    const firstPending = seriesMeta.quests.findIndex((q) => !profile.completedQuestIds.includes(q.questId));
    return firstPending >= 0 ? firstPending : 0;
  }, [seriesMeta.quests, guideFocus, profile.completedQuestIds]);

  const activeQuest = seriesMeta.quests[activeIdx];

  const selectQuestAt = (idx: number) => {
    const q = seriesMeta.quests[idx];
    if (!q) return;
    if (guideFocus.kind === 'category') {
      onChangeGuideFocus({
        kind: 'category',
        categoryId: guideFocus.categoryId,
        categoryName: guideFocus.categoryName,
        questId: q.questId,
      });
    } else {
      onChangeGuideFocus({
        kind: 'roadmap',
        roadmapId: activeRoadmap.id,
        questId: q.questId,
      });
    }
  };

  return (
    <aside className="dodex-split-dock">
      {/* Split Dock Header */}
      <div
        style={{
          padding: '9px 11px',
          borderBottom: '1px solid rgba(255,255,255,0.065)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Columns2 size={13} style={{ color: 'var(--kg-accent)' }} />
          <span style={{ fontSize: 11.5, fontWeight: 800, color: '#fff', letterSpacing: '0.02em' }}>
            Compagnon Latéral
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            className="dofus-btn-icon"
            style={{ width: 22, height: 22 }}
            onClick={() => onFollowInHud(guideFocus)}
            title="Détacher en HUD Compact (Alt+H)"
          >
            <PanelRight size={11} />
          </button>
          <button
            type="button"
            className="dofus-btn-icon"
            style={{ width: 22, height: 22 }}
            onClick={onClose}
            title="Fermer Split-View (Alt+S)"
          >
            <X size={12} />
          </button>
        </div>
      </div>

      {/* 4 Quick Tool Tabs */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 3,
          padding: '6px 8px',
          borderBottom: '1px solid rgba(255,255,255,0.055)',
          background: 'rgba(0,0,0,0.28)',
        }}
      >
        {(
          [
            { id: 'quest' as SplitToolTab, label: 'Guide', img: DOFUS_UI_ICONS.guidesDofus },
            { id: 'hunt' as SplitToolTab, label: 'Chasse', img: DOFUS_UI_ICONS.treasureChest },
            { id: 'cart' as SplitToolTab, label: 'HDV', img: DOFUS_UI_ICONS.hdvBourse, badge: cartCount },
          ] as { id: SplitToolTab; label: string; img: string; badge?: number }[]
        ).map((t) => {
          const active = activeTool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeTool(t.id)}
              style={{
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                padding: '5px 4px',
                borderRadius: 7,
                fontSize: 10,
                fontWeight: 700,
                cursor: 'pointer',
                border: active
                  ? '1px solid color-mix(in srgb, var(--kg-accent) 48%, transparent)'
                  : '1px solid transparent',
                background: active ? 'color-mix(in srgb, var(--kg-accent) 18%, rgba(0,0,0,0.45))' : 'transparent',
                color: active ? '#fff' : 'var(--kg-text-muted)',
                transition: 'all 0.14s ease',
              }}
            >
              {t.img ? (
                <img src={t.img} alt="" style={{ width: 13, height: 13, objectFit: 'contain' }} />
              ) : (
                <ShoppingBag size={12} style={{ color: active ? 'var(--kg-accent)' : undefined }} />
              )}
              {t.label}
              {t.badge && t.badge > 0 ? (
                <span
                  className="tabular-nums"
                  style={{
                    fontSize: 8.5,
                    fontWeight: 800,
                    padding: '0.5px 4px',
                    borderRadius: 99,
                    background: 'var(--kg-accent)',
                    color: 'var(--kg-on-accent, #08080c)',
                    lineHeight: 1.2,
                  }}
                >
                  {t.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Scrollable Tool Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 10 }}>
        {activeTool === 'hunt' && <TreasureHuntView compact onTravel={onTravel} />}
        {activeTool === 'cart' && <ShoppingListPanel profileId={profile.id} compact onTravel={onTravel} />}

        {activeTool === 'quest' && guideFocus.kind === 'ganymede' && (
          <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="dofus-panel-accent" style={{ padding: '8px 10px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <img src={DOFUS_UI_ICONS.guidesDofus} alt="" style={{ width: 20, height: 20, objectFit: 'contain', flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 9, color: 'var(--kg-accent)', fontWeight: 800, textTransform: 'uppercase' }}>
                  Ganymède Officiel
                </div>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {guideFocus.guideName || `Guide #${guideFocus.guideId}`}
                </div>
              </div>
            </div>
            <GanymedeLivePlayer
              guideId={guideFocus.guideId}
              onSetQuestsCompleted={onSetQuestsCompleted}
              onOpenLiveQuest={onOpenLiveQuest}
              profile={profile}
              mode="hud"
              onChangeGuideFocus={onChangeGuideFocus}
              onTravel={onTravel}
            />
          </div>
        )}

        {activeTool === 'quest' && guideFocus.kind === 'tougli' && (
          <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="dofus-panel-accent" style={{ padding: '8px 10px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <img src={DOFUS_UI_ICONS.dofusEmeraude} alt="" style={{ width: 20, height: 20, objectFit: 'contain', flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 9, color: 'var(--kg-accent)', fontWeight: 800, textTransform: 'uppercase' }}>
                  Tougli · Barbofus
                </div>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {guideFocus.title || guideFocus.slug}
                </div>
              </div>
            </div>
            <TougliLivePlayer
              slug={guideFocus.slug}
              requestedQuestId={guideFocus.questId}
              profile={profile}
              mode="hud"
              onChangeGuideFocus={onChangeGuideFocus}
              onToggleQuest={onToggleQuest}
              onToggleAchievement={onToggleAchievement}
              onToggleStep={onToggleStep}
              onSetStepsCompleted={onSetStepsCompleted}
              onTravel={onTravel}
            />
          </div>
        )}

        {activeTool === 'quest' && guideFocus.kind !== 'ganymede' && guideFocus.kind !== 'tougli' && activeQuest && (
          <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div
              className="dofus-panel-accent"
              style={{ padding: '8px 10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, flex: 1 }}>
                <img src={seriesMeta.iconUrl} alt="" style={{ width: 22, height: 22, objectFit: 'contain', flexShrink: 0 }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 9.5, color: 'var(--kg-accent)', fontWeight: 800 }}>
                    {seriesMeta.name} · {activeIdx + 1}/{seriesMeta.quests.length}
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {activeQuest.name}
                  </div>
                </div>
              </div>
              {seriesMeta.quests.length > 1 && (
                <div style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="dofus-btn-icon"
                    style={{ width: 20, height: 20 }}
                    disabled={activeIdx <= 0}
                    onClick={() => selectQuestAt(activeIdx - 1)}
                  >
                    <ChevronLeft size={11} />
                  </button>
                  <button
                    type="button"
                    className="dofus-btn-icon"
                    style={{ width: 20, height: 20 }}
                    disabled={activeIdx >= seriesMeta.quests.length - 1}
                    onClick={() => selectQuestAt(activeIdx + 1)}
                  >
                    <ChevronRight size={11} />
                  </button>
                </div>
              )}
            </div>

            <QuestStepGuidePanel
              questId={activeQuest.questId}
              profile={profile}
              curatedQuest={activeQuest.curatedQuest}
              mode="hud"
              onToggleStep={onToggleStep}
              onSetStepsCompleted={onSetStepsCompleted}
              onToggleQuest={onToggleQuest}
              onTravel={onTravel}
              hasNextQuestInSeries={activeIdx < seriesMeta.quests.length - 1}
              onNextQuestInSeries={() => selectQuestAt(activeIdx + 1)}
            />
          </div>
        )}
      </div>
    </aside>
  );
};
