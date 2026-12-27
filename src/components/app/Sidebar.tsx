import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, Trophy, Swords, Shield, Hammer, Compass, ScrollText, Sparkles, Palette, PanelLeftClose, PanelLeftOpen, Settings, X } from 'lucide-react';
import type { TabId } from '../../app/types';
import type { AmbientMood } from '../../app/appView';
import type { AppSettings, CharacterProfile } from '../../types/dofus';
import { getClassById } from '../../data/classes';
import { DOFUS_UI_ICONS } from '../../data/uiIcons';
import { THEME_PRESETS } from '../../data/themes';
import './WorkshopRail.css';
import { NavRailCrest } from '../NavRailCrest';
import { FilterGroup, ChoicePanel } from '../EclipseNav';
import { guides, workshop } from '../NavigationItems';
import { DodexEggLogo } from '../DodexEggLogo';
import { DofusPicker } from '../DofusPicker';
import type { GuidesSubSection } from '../GuidesHubView';
import type { StudioTab } from '../StuffsView';

const localIcons = {dofus:BookOpen, progress:Trophy, dungeons:Swords, stuffs:Shield, fm:Hammer, hunt:Compass, wanted:ScrollText, ai:Sparkles};
function RailIcon({id,src,fx}:{id:TabId;src:string;fx:string}) {
  const [unavailable, setUnavailable] = useState(false);
  const Fallback = localIcons[id as keyof typeof localIcons] ?? BookOpen;
  return unavailable ? <Fallback aria-hidden size={17} className={fx}/> :
    <img src={src} alt="" className={fx} onError={()=>setUnavailable(true)} style={{width:18,height:18,objectFit:'contain'}}/>;
}

interface SidebarProps {
  pageLink: (id: TabId) => Record<string, unknown>;
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  guidesSection: GuidesSubSection;
  setGuidesSection: (section: GuidesSubSection) => void;
  studioTab: StudioTab;
  setStudioTab: (tab: StudioTab) => void;
  mainScrollRef: React.RefObject<HTMLElement>;
  onResetGuideSelection: () => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  uiDensity: 'comfort' | 'compact';
  setUiDensity: (density: 'comfort' | 'compact') => void;
  adaptiveAmbiance: boolean;
  setAdaptiveAmbiance: React.Dispatch<React.SetStateAction<boolean>>;
  ambientMood: AmbientMood;
  profiles: CharacterProfile[];
  activeProfile: CharacterProfile;
  onSelectProfile: (id: string) => void;
}

/** Barre latérale groupée et repliable + pied de page (profil, thèmes, densité, ambiance). */
export function Sidebar({
  pageLink,
  activeTab,
  setActiveTab,
  guidesSection,
  setGuidesSection,
  studioTab,
  setStudioTab,
  mainScrollRef,
  onResetGuideSelection,
  sidebarCollapsed,
  setSidebarCollapsed,
  settings,
  updateSettings,
  uiDensity,
  setUiDensity,
  adaptiveAmbiance,
  setAdaptiveAmbiance,
  ambientMood,
  profiles,
  activeProfile,
  onSelectProfile,
}: SidebarProps) {
  const navRef = useRef<HTMLElement>(null);
  const lastRailY = useRef<number>();
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width:860px)').matches);
  useEffect(() => {
    const media = matchMedia('(max-width:860px)');
    const sync = () => setNarrow(media.matches);
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  useLayoutEffect(() => {
    const nav = navRef.current;
    const crest = nav?.querySelector<SVGElement>('.nav-rail-crest');
    if (!nav || !crest) return;
    const y = crest.getBoundingClientRect().top - nav.getBoundingClientRect().top;
    if (lastRailY.current !== undefined && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      crest.animate([{ translate: '0 ' + (lastRailY.current - y) + 'px' }, { translate: '0 0' }],
        {duration:350, easing:'cubic-bezier(.2,.8,.2,1)'});
    }
    lastRailY.current = y;
  }, [activeTab]);
  const [showAppearanceMenu, setShowAppearanceMenu] = useState(false);
  const [hoveredThemeName, setHoveredThemeName] = useState<string | null>(null);

  return (
    <aside className={`dodex-sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}>
      <nav ref={navRef} aria-label="Navigation principale" className="ec-main" style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        {/* Sidebar Collapse Control */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: sidebarCollapsed ? 'center' : 'space-between',
            padding: sidebarCollapsed ? '0 0 4px' : '0 4px 4px',
          }}
        >
          <span className="sidebar-section-title" style={{ padding: '0 4px' }}>
            Essentiel
          </span>
          <button
            type="button"
            className="dofus-btn-icon sidebar-collapse-btn"
            style={{ width: 24, height: 24, flexShrink: 0 }}
            onClick={() => setSidebarCollapsed((v) => !v)}
            title={sidebarCollapsed ? 'Déplier la barre latérale (Alt+B)' : 'Replier la barre latérale (Alt+B)'}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={13} /> : <PanelLeftClose size={13} />}
          </button>
        </div>

        {[
          { id: 'hub' as TabId, label: 'Accueil', img: '', isEgg: true, kbd: 'Alt+1', fx: 'nav-fx-egg' },
          { id: 'dofus' as TabId, label: 'Guides & Quêtes', img: DOFUS_UI_ICONS.guidesDofus, kbd: 'Alt+2', fx: 'nav-fx-egg' },
          { id: 'progress' as TabId, label: 'Progression', img: DOFUS_UI_ICONS.trophyGold, kbd: 'Alt+0', fx: 'nav-fx-egg' },
        ].map((item) => {
          const active = activeTab === item.id;
          return (
            <div className="ec-row" key={item.id}>
              <button
              aria-label={item.label}
              type="button"
              title={`${item.label} (${item.kbd})`}
              aria-current={active ? 'page' : undefined}
              className={`nav-item ${active ? 'active' : ''}`}
              {...pageLink(item.id)}
            >
              {active && <NavRailCrest />}
              <span className="nav-icon-wrap">
                {item.isEgg ? (
                  <span className={item.fx} style={{ display: 'inline-flex' }}>
                    <DodexEggLogo size={19} />
                  </span>
                ) : (
                  <RailIcon id={item.id} src={item.img} fx={item.fx}/>
                )}
              </span>
              <span className="sidebar-label">{item.label}
                {active && item.id === 'dofus' && <small className="ec-current">{guides.find(g => g.id === guidesSection)?.label}</small>}
              </span>
              <span className="sidebar-label sidebar-kbd">{item.kbd.replace('Alt+', 'Alt ')}</span>
            </button>
            {item.id === 'dofus' && (
              <ChoicePanel mode="rail" compact={sidebarCollapsed || narrow} label="Guides & Quêtes" options={guides}
                value={active ? guidesSection : undefined} onSelect={section => {
                  if (section === 'dofus') onResetGuideSelection();
                  setGuidesSection(section); setActiveTab('dofus'); mainScrollRef.current?.scrollTo(0,0);
                }} />
            )}
            </div>
          );
        })}

        <div className="sidebar-section-title" style={{ marginTop: 6 }}>
          Combat & équipement
        </div>
        {(sidebarCollapsed || narrow) && <div className="sidebar-rail-divider" />}

        {[
          { id: 'dungeons' as TabId, label: 'Donjons & Boss', img: DOFUS_UI_ICONS.dungeonKey, kbd: 'Alt+3', fx: 'nav-fx-key' },
          { id: 'stuffs' as TabId, label: 'Équipements', img: DOFUS_UI_ICONS.equipmentShield, kbd: 'Alt+4', fx: 'nav-fx-shield' },
          { id: 'fm' as TabId, label: 'Forgemagie', img: DOFUS_UI_ICONS.runeGaPa, kbd: '', fx: 'nav-fx-gear' },
        ].map((item) => {
          const active = activeTab === item.id;
          return (
            <div className="ec-row" key={item.id}>
              <button
              aria-label={item.label}
              type="button"
              title={item.kbd ? `${item.label} (${item.kbd})` : item.label}
              aria-current={active ? 'page' : undefined}
              className={`nav-item ${active ? 'active' : ''}`}
              {...pageLink(item.id)}
            >
              {active && <NavRailCrest />}
              <span className="nav-icon-wrap">
                <RailIcon id={item.id} src={item.img} fx={item.fx}/>
              </span>
              <span className="sidebar-label">{item.label}
                {active && item.id === 'stuffs' && <small className="ec-current">{workshop.find(w => w.id === studioTab)?.label}</small>}
              </span>
              {item.kbd && <span className="sidebar-label sidebar-kbd">{item.kbd.replace('Alt+', 'Alt ')}</span>}
            </button>
            {item.id === 'stuffs' && (
              <ChoicePanel mode="rail" compact={sidebarCollapsed || narrow} label="Équipements" options={workshop}
                value={active ? studioTab : undefined} onSelect={tab => {
                  setStudioTab(tab); setActiveTab('stuffs'); mainScrollRef.current?.scrollTo(0,0);
                }} />
            )}
            </div>
          );
        })}

        <div className="sidebar-section-title" style={{ marginTop: 6 }}>
          Activités
        </div>
        {(sidebarCollapsed || narrow) && <div className="sidebar-rail-divider" />}

        {[
          { id: 'hunt' as TabId, label: 'Chasse au Trésor', img: DOFUS_UI_ICONS.treasureChest, kbd: 'Alt+6', fx: 'nav-fx-chest' },
          { id: 'wanted' as TabId, label: 'Avis de recherche', img: DOFUS_UI_ICONS.doplon, kbd: '', fx: 'nav-fx-coin' },
        ].map((item) => {
          const active = activeTab === item.id;
          return (
            <div className="ec-row" key={item.id}>
              <button
              aria-label={item.label}
              type="button"
              title={item.kbd ? `${item.label} (${item.kbd})` : item.label}
              aria-current={active ? 'page' : undefined}
              className={`nav-item ${active ? 'active' : ''}`}
              {...pageLink(item.id)}
            >
              {active && <NavRailCrest />}
              <span className="nav-icon-wrap">
                <RailIcon id={item.id} src={item.img} fx={item.fx}/>
              </span>
              <span className="sidebar-label">{item.label}</span>
              {item.kbd && <span className="sidebar-label sidebar-kbd">{item.kbd.replace('Alt+', 'Alt ')}</span>}
            </button>
            </div>
          );
        })}

        <div className="sidebar-section-title" style={{ marginTop: 6 }}>
          Assistant
        </div>
        {(sidebarCollapsed || narrow) && <div className="sidebar-rail-divider" />}

        <button
          type="button"
          title="Oracle IA (Alt+8)"
          aria-current={activeTab === 'ai' ? 'page' : undefined}
          className={`nav-item ${activeTab === 'ai' ? 'active' : ''}`}
          {...pageLink('ai')}
        >
          {activeTab === 'ai' && <NavRailCrest />}
          <span className="nav-icon-wrap">
            <RailIcon id="ai" src={DOFUS_UI_ICONS.oracleMagic} fx="nav-fx-oracle"/>
          </span>
          <span className="sidebar-label">Oracle IA</span>
          <span className="sidebar-label sidebar-kbd">Alt 8</span>
        </button>

        <div className="account-divider" />
        <button
          type="button"
          title="Paramètres"
          aria-current={activeTab === 'settings' ? 'page' : undefined}
          className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`}
          {...pageLink('settings')}
        >
          {activeTab === 'settings' && <NavRailCrest />}
          <span className="nav-icon-wrap">
            <Settings size={16} className="nav-fx-gear" style={{ color: activeTab === 'settings' ? 'var(--kg-accent)' : undefined }} />
          </span>
          <span className="sidebar-label">Paramètres</span>
        </button>
        <button type="button" title="Gérer mes personnages" aria-label="Mon personnage"
          className={`nav-item account-portrait ${activeTab === 'profiles' ? 'active' : ''}`}
          aria-current={activeTab === 'profiles' ? 'page' : undefined} {...pageLink('profiles')}>
          {activeTab === 'profiles' && <NavRailCrest />}
          <span className="nav-icon-wrap">
            <img src={getClassById(activeProfile.classId)[activeProfile.gender === 'male' ? 'maleHeadUrl' : 'femaleHeadUrl']} alt="" />
          </span>
          <span className="sidebar-label">Mon personnage</span>
        </button>
      </nav>

      {/* Minimalist Sidebar Footer: Single Clean Profile Card + Frosted Appearance Popover */}
      <div className="sidebar-expanded-only" style={{ position: 'relative' }}>
        {showAppearanceMenu && (
          <div
            className="dodex-glass-sheet"
            style={{
              position: 'absolute',
              bottom: 'calc(100% + 8px)',
              left: 0,
              width: '100%',
              padding: '8px 9px',
              zIndex: 55,
              display: 'flex',
              flexDirection: 'column',
              gap: 7,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  color: '#fff',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {hoveredThemeName || (THEME_PRESETS.find((t) => t.id === settings.themePreset)?.name ?? 'Améthyste')}
              </span>
              <button
                type="button"
                className="win-ctrl-btn"
                style={{ width: 18, height: 18, flexShrink: 0 }}
                onClick={() => setShowAppearanceMenu(false)}
              >
                <X size={10} />
              </button>
            </div>

            {/* Ultra-Clean 5x2 Cohesive Accent Dots */}
            <FilterGroup mini label="Thème rapide"
              style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6, justifyItems: 'center' }}
              onMouseLeave={() => setHoveredThemeName(null)}
            >
              {THEME_PRESETS.map((th) => {
                const isCurrent = settings.themePreset === th.id && settings.accentColor.toLowerCase() === th.accent.toLowerCase();
                return (
                  <button
                    key={th.id} aria-pressed={isCurrent}
                    type="button"
                    title={`${th.name} — ${th.subtitle}`}
                    onMouseEnter={() => setHoveredThemeName(th.name)}
                    onClick={() => {
                      updateSettings({
                        themePreset: th.id,
                        accentColor: th.accent,
                        secondaryColor: th.secondary,
                      });
                      setAdaptiveAmbiance(false);
                    }}
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 99,
                      background:
                        th.id === 'obsidian-rose'
                          ? 'linear-gradient(135deg, #000000 0%, #27272a 55%, #f1f5f9 100%)'
                          : `linear-gradient(135deg, ${th.accent} 0%, ${th.secondary} 100%)`,
                      border: isCurrent ? '2px solid #ffffff' : th.id === 'obsidian-rose' ? '1.5px solid rgba(255,255,255,0.5)' : '1px solid rgba(255,255,255,0.22)',
                      cursor: 'pointer',
                      transform: isCurrent ? 'scale(1.12)' : 'scale(1)',
                      boxShadow: isCurrent ? `0 0 9px ${th.borderGlow}` : 'none',
                      transition: 'transform 0.12s ease, box-shadow 0.14s ease',
                    }}
                  />
                );
              })}
            </FilterGroup>

            <div style={{ height: 1, background: 'rgba(255,255,255,0.06)' }} />

            {/* Compact 1-Row Controls: Density + Ambiance */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
              <FilterGroup label="Densité de l’interface" mini style={{ display: 'inline-flex', gap: 2, background: 'rgba(0,0,0,0.4)', padding: 2, borderRadius: 6 }}>
                {(
                  [
                    { id: 'comfort' as const, label: 'Confort' },
                    { id: 'compact' as const, label: 'Zen' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    aria-pressed={uiDensity === d.id} onClick={() => setUiDensity(d.id)}
                    style={{
                      fontSize: 9.5,
                      fontWeight: 700,
                      padding: '2px 6px',
                      borderRadius: 4,
                      border: 'none',
                      cursor: 'pointer',
                      background: uiDensity === d.id ? 'color-mix(in srgb, var(--kg-accent) 28%, rgba(255,255,255,0.08))' : 'transparent',
                      color: uiDensity === d.id ? '#fff' : 'var(--kg-text-dim)',
                    }}
                  >
                    {d.label}
                  </button>
                ))}
              </FilterGroup>

              <button
                type="button"
                onClick={() => setAdaptiveAmbiance((v) => !v)}
                title="Teinte ambiante adaptative selon l'onglet/classe"
                style={{
                  fontSize: 9.5,
                  fontWeight: 700,
                  padding: '2.5px 7px',
                  borderRadius: 5,
                  border: 'none',
                  cursor: 'pointer',
                  background: adaptiveAmbiance
                    ? `color-mix(in srgb, ${ambientMood.primary} 26%, rgba(255,255,255,0.06))`
                    : 'rgba(255,255,255,0.05)',
                  color: adaptiveAmbiance ? '#fff' : 'var(--kg-text-muted)',
                }}
              >
                {adaptiveAmbiance ? 'Auto' : 'Fixe'}
              </button>
            </div>
          </div>
        )}

        {/* Single Clean Profile + Quick Palette Trigger */}
        <div className="dodex-surface-quiet" style={{ padding: 9, display: 'flex', flexDirection: 'column', gap: 7 }}>
          <DofusPicker
            compact
            searchable={profiles.length > 4}
            value={activeProfile.id}
            options={profiles.map((p) => {
              const c = getClassById(p.classId);
              return {
                value: p.id,
                label: p.name,
                subtitle: `${c.name} · ${p.server}`,
                iconUrl: p.gender === 'male' ? c.maleHeadUrl : c.femaleHeadUrl,
                accentColor: c.color,
              };
            })}
            onChange={onSelectProfile}
          />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 2px', fontSize: 10, color: 'var(--kg-text-muted)' }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <span>Q <strong className="tabular-nums" style={{ color: '#fff' }}>{activeProfile.completedQuestIds.length}</strong></span>
              <span>S <strong className="tabular-nums" style={{ color: 'var(--kg-accent)' }}>{(activeProfile.completedAchievements || []).length}</strong></span>
            </div>
            <button
              type="button"
              onClick={() => setShowAppearanceMenu((v) => !v)}
              title="Thèmes OLED, Densité & Ambiance Adaptative"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '2px 7px',
                borderRadius: 6,
                border: showAppearanceMenu
                  ? '1px solid color-mix(in srgb, var(--kg-accent) 45%, transparent)'
                  : '1px solid rgba(255,255,255,0.06)',
                background: showAppearanceMenu
                  ? 'color-mix(in srgb, var(--kg-accent) 18%, rgba(255,255,255,0.04))'
                  : 'rgba(255,255,255,0.03)',
                color: showAppearanceMenu ? '#fff' : 'var(--kg-text-muted)',
                fontSize: 9.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 99,
                  background: ambientMood.primary,
                  boxShadow: `0 0 6px ${ambientMood.primary}`,
                }}
              />
              <Palette size={10} />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
