import React, { useMemo, useState } from 'react';
import { CheckCircle2, Circle, Columns2, Search, ShoppingBag, X } from 'lucide-react';
import { CharacterProfile, DofusRoadmap } from '../types/dofus';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import { DOFUS_ZAAPS } from '../data/zaaps';
import { useShoppingList } from '../services/shoppingList';
import { CoordChip } from './CoordChip';
import { TreasureHuntView } from './TreasureHuntView';
import { ShoppingListPanel } from './ShoppingListPanel';

export type SplitToolTab = 'hunt' | 'quest' | 'cart' | 'zaaps';

interface SplitSideDrawerProps {
  activeTool: SplitToolTab;
  onChangeTool: (tab: SplitToolTab) => void;
  onClose: () => void;
  profile: CharacterProfile;
  activeRoadmap: DofusRoadmap;
  onToggleStep: (stepId: string) => void;
  onTravel: (x: number, y: number, label?: string) => void;
}

export const SplitSideDrawer: React.FC<SplitSideDrawerProps> = ({
  activeTool,
  onChangeTool,
  onClose,
  profile,
  activeRoadmap,
  onToggleStep,
  onTravel,
}) => {
  const [zaapQuery, setZaapQuery] = useState('');
  const { pendingCount: cartCount } = useShoppingList(profile.id);

  const allQuests = useMemo(() => activeRoadmap.phases.flatMap((p) => p.quests), [activeRoadmap]);
  const activeQuest = useMemo(
    () => allQuests.find((q) => !profile.completedQuestIds.includes(q.dofusdbId)) || allQuests[0],
    [allQuests, profile.completedQuestIds]
  );

  const filteredZaaps = useMemo(() => {
    const q = zaapQuery.trim().toLowerCase();
    if (!q) return DOFUS_ZAAPS;
    return DOFUS_ZAAPS.filter(
      (z) =>
        z.name.toLowerCase().includes(q) ||
        z.region.toLowerCase().includes(q) ||
        `${z.x},${z.y}`.includes(q)
    );
  }, [zaapQuery]);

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
            Split-View Rapide
          </span>
        </div>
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

      {/* 4 Quick Tool Tabs */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: 3,
          padding: '6px 8px',
          borderBottom: '1px solid rgba(255,255,255,0.055)',
          background: 'rgba(0,0,0,0.28)',
        }}
      >
        {(
          [
            { id: 'hunt' as SplitToolTab, label: 'Chasse', img: DOFUS_UI_ICONS.treasureChest },
            { id: 'quest' as SplitToolTab, label: 'Quête', img: DOFUS_UI_ICONS.guidesDofus },
            { id: 'cart' as SplitToolTab, label: 'HDV', img: DOFUS_UI_ICONS.hdvBourse, badge: cartCount },
            { id: 'zaaps' as SplitToolTab, label: 'Zaaps', img: DOFUS_UI_ICONS.zaapPortal },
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
                    color: '#fff',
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

        {activeTool === 'quest' && activeQuest && (
          <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            <div className="dofus-panel-accent" style={{ padding: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <img src={activeRoadmap.iconUrl} alt="" style={{ width: 26, height: 26, objectFit: 'contain' }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 10, color: 'var(--kg-accent)', fontWeight: 700 }}>{activeRoadmap.name}</div>
                  <div style={{ fontSize: 12.5, fontWeight: 800, color: '#fff', lineHeight: 1.25 }}>
                    {activeQuest.name}
                  </div>
                </div>
              </div>
              <p style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 6, lineHeight: 1.4 }}>
                {activeQuest.summary}
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {activeQuest.steps.map((st, idx) => {
                const done = profile.completedStepIds.includes(st.id);
                return (
                  <div
                    key={st.id}
                    className="dofus-panel"
                    style={{
                      padding: '8px 9px',
                      borderColor: done ? 'rgba(16,185,129,0.35)' : undefined,
                      opacity: done ? 0.72 : 1,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleStep(st.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 7,
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        textAlign: 'left',
                        width: '100%',
                        color: '#fff',
                      }}
                    >
                      {done ? (
                        <CheckCircle2 size={14} style={{ color: '#10b981', flexShrink: 0, marginTop: 1 }} />
                      ) : (
                        <Circle size={14} style={{ color: 'var(--kg-text-dim)', flexShrink: 0, marginTop: 1 }} />
                      )}
                      <div>
                        <div style={{ fontSize: 11.5, fontWeight: 700, textDecoration: done ? 'line-through' : 'none' }}>
                          {idx + 1}. {st.title}
                        </div>
                        <div style={{ fontSize: 10.5, color: 'var(--kg-text-muted)', marginTop: 2, lineHeight: 1.35 }}>
                          {st.description}
                        </div>
                      </div>
                    </button>
                    {st.coords && st.coords.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6, paddingLeft: 21 }}>
                        {st.coords.map((c, cIdx) => (
                          <CoordChip
                            key={cIdx}
                            x={c.x}
                            y={c.y}
                            label={c.label}
                            compact
                            onTravel={onTravel}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTool === 'zaaps' && (
          <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ position: 'relative' }}>
              <Search
                size={12}
                style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--kg-text-dim)' }}
              />
              <input
                type="text"
                className="dofus-input"
                style={{ paddingLeft: 28, paddingTop: 6, paddingBottom: 6, fontSize: 11.5 }}
                placeholder="Filtrer un Zaap..."
                value={zaapQuery}
                onChange={(e) => setZaapQuery(e.target.value)}
              />
            </div>

            {filteredZaaps.map((z) => (
              <button
                key={`${z.x},${z.y}`}
                type="button"
                onClick={() => onTravel(z.x, z.y, `Zaap ${z.name}`)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                  padding: '6px 9px',
                  borderRadius: 8,
                  border: '1px solid rgba(255,255,255,0.065)',
                  background: 'rgba(255,255,255,0.03)',
                  color: '#fff',
                  fontSize: 11,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  <strong>{z.name}</strong>{' '}
                  <span style={{ color: 'var(--kg-text-muted)', fontSize: 10 }}>({z.region})</span>
                </span>
                <span className="font-mono-coord" style={{ color: 'var(--kg-accent)', fontWeight: 700, fontSize: 10.5, flexShrink: 0 }}>
                  [{z.x},{z.y}]
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
