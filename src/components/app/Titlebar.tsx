import React, { useEffect, useState } from 'react';
import { Columns2, Copy, Download, Expand, Lock, Minus, Monitor, Pin, PinOff, Search, Square, Unlock, Volume2, VolumeX, X } from 'lucide-react';
import { PanelRight } from '../DofusGlyphs';
import { isSfxEnabled, toggleSfx } from '../../services/uiSound';
import type { TabId, ToastState } from '../../app/types';
import type { AppSettings, CharacterProfile, DofusWindowInfo, UpdateInfo, UpdateProgress, OverlayMode } from '../../types/dofus';
import { DOFUS_UI_ICONS } from '../../data/uiIcons';
import { DodexEggLogo } from '../DodexEggLogo';
import { DofusTooltip } from '../DofusTooltip';
import type { SplitToolTab } from '../SplitSideDrawer';

interface TitlebarProps {
  pageLink: (id: TabId) => Record<string, unknown>;
  onOpenSearch: () => void;
  onToggleMaximize: () => void;
  onModeChange: (mode: OverlayMode) => void;
  updateInfo: UpdateInfo | null;
  updateProgress: UpdateProgress;
  onShowUpdateModal: () => void;
  dofusWindows: DofusWindowInfo[];
  refreshDofusWindows: () => void;
  showWindowsMenu: boolean;
  setShowWindowsMenu: React.Dispatch<React.SetStateAction<boolean>>;
  activeProfile: CharacterProfile;
  updateProfile: (id: string, patch: Partial<CharacterProfile>) => void;
  showToast: (title: string, subtitle?: string, tone?: ToastState['tone']) => void;
  lite: boolean;
  setLite: React.Dispatch<React.SetStateAction<boolean>>;
  focusMode: boolean;
  setFocusMode: React.Dispatch<React.SetStateAction<boolean>>;
  splitOpen: boolean;
  setSplitOpen: React.Dispatch<React.SetStateAction<boolean>>;
  splitTool: SplitToolTab;
  setSplitTool: React.Dispatch<React.SetStateAction<SplitToolTab>>;
  cartPendingCount: number;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  isLocked: boolean;
  isMaximized: boolean;
}

/** Barre de titre : logo, recherche globale, MAJ, fenêtres Dofus, FX, split-view, HUD, contrôles fenêtre. */
export function Titlebar({
  pageLink,
  onOpenSearch,
  onToggleMaximize: handleToggleMaximize,
  onModeChange: handleModeChange,
  updateInfo,
  updateProgress,
  onShowUpdateModal,
  dofusWindows,
  refreshDofusWindows,
  showWindowsMenu,
  setShowWindowsMenu,
  activeProfile,
  updateProfile,
  showToast,
  lite,
  setLite,
  focusMode,
  setFocusMode,
  splitOpen,
  setSplitOpen,
  splitTool,
  setSplitTool,
  cartPendingCount,
  settings,
  updateSettings,
  isLocked,
  isMaximized,
}: TitlebarProps) {
  const [sfxOn, setSfxOn] = useState<boolean>(() => isSfxEnabled());
  useEffect(() => {
    const onSfx = (e: Event) => setSfxOn(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener('dodex:sfx-changed', onSfx);
    return () => window.removeEventListener('dodex:sfx-changed', onSfx);
  }, []);

  return (
    <header className="dofus-titlebar" onDoubleClick={handleToggleMaximize}>
      <button
        type="button"
        className="no-drag"
        {...pageLink('hub')}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 9,
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          textAlign: 'left',
          flexShrink: 0,
        }}
      >
        <DodexEggLogo size={31} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span
              className="font-brand"
              style={{
                fontSize: 15.5,
                lineHeight: 1,
                color: '#f8f7fc',
                letterSpacing: '0.16em',
              }}
            >
              DODE
              <span
                style={{
                  background: 'linear-gradient(135deg, var(--kg-accent) 0%, var(--kg-secondary) 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                }}
              >
                X
              </span>
            </span>
            <span
              style={{
                fontSize: 8,
                fontWeight: 800,
                letterSpacing: '0.08em',
                padding: '1.5px 5px',
                borderRadius: 4,
                background: 'color-mix(in srgb, var(--kg-accent) 16%, rgba(255,255,255,0.04))',
                border: '1px solid color-mix(in srgb, var(--kg-accent) 34%, transparent)',
                color: 'color-mix(in srgb, var(--kg-accent) 85%, white 20%)',
              }}
            >
              UNITY
            </span>
          </div>
        </div>
      </button>

      {/* Centered Sleek Command Search Pill (Linear / Raycast style) */}
      <div className="no-drag" style={{ flex: '1 1 160px', minWidth: 0, maxWidth: 360, display: 'flex', justifyContent: 'center' }}>
        <button
          type="button"
          className="dodex-cmd-pill"
          onClick={onOpenSearch}
          title="Recherche globale rapide (Ctrl+K)"
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minWidth: 0, overflow: 'hidden' }}>
            <Search size={12} style={{ color: 'var(--kg-accent)', flexShrink: 0 }} />
            <span className="dodex-cmd-pill-text" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              Rechercher quête, boss, stuff, [x,y]…
            </span>
          </span>
          <span style={{ fontSize: 9.5, fontWeight: 700, padding: '1px 5px', borderRadius: 5, background: 'rgba(255,255,255,0.06)', color: 'var(--kg-text-dim)', whiteSpace: 'nowrap', flexShrink: 0 }}>
            Ctrl K
          </span>
        </button>
      </div>

      {/* Right Controls — Sleek & Unified */}
      <div className="no-drag" style={{ display: 'flex', alignItems: 'center', gap: 4, position: 'relative', flexShrink: 0 }}>
        {updateInfo?.hasUpdate && (
          <button
            type="button"
            onClick={onShowUpdateModal}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '4px 8px',
              borderRadius: 7,
              cursor: 'pointer',
              fontSize: 10.5,
              fontWeight: 800,
              border: '1px solid color-mix(in srgb, var(--kg-accent) 55%, transparent)',
              background: 'color-mix(in srgb, var(--kg-accent) 22%, rgba(16,16,24,0.85))',
              color: '#fff',
              marginRight: 2,
              whiteSpace: 'nowrap',
            }}
            title={`Mise à jour DODEX v${updateInfo.latestVersion} disponible`}
          >
            <Download size={11} />
            {updateProgress.status === 'downloading'
              ? `${updateProgress.percent}%`
              : updateProgress.status === 'installing'
              ? 'Installation…'
              : updateProgress.status === 'ready'
              ? 'Installer'
              : `MAJ v${updateInfo.latestVersion}`}
          </button>
        )}
        <button
          type="button"
          className={`dofus-badge ${dofusWindows.length > 0 ? 'dofus-badge-green' : ''}`}
          style={{ cursor: 'pointer', padding: '4px 8px', marginRight: 2, whiteSpace: 'nowrap', borderRadius: 7 }}
          onClick={() => {
            refreshDofusWindows();
            if (dofusWindows.length > 0) setShowWindowsMenu((v) => !v);
          }}
          title="Fenêtres Dofus détectées — cliquer pour lier une fenêtre multicompte"
        >
          <Monitor size={11} />
          {dofusWindows.length > 0
            ? `${dofusWindows[0].MainWindowTitle.split(' - ')[0]}${dofusWindows.length > 1 ? ` +${dofusWindows.length - 1}` : ''}`
            : 'Hors-ligne'}
        </button>

        {showWindowsMenu && dofusWindows.length > 0 && (
          <div
            className="dofus-panel-accent anim-fade-up"
            style={{
              position: 'absolute',
              top: 34,
              right: 145,
              zIndex: 60,
              padding: 8,
              width: 245,
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--kg-accent)', padding: '0 4px 3px' }}>
              Lier fenêtre Dofus à {activeProfile.name}
            </div>
            {dofusWindows.map((w) => {
              const bound = activeProfile.dofusWindowTitle === w.MainWindowTitle;
              return (
                <button
                  key={w.Id}
                  type="button"
                  className={`dofus-picker-option ${bound ? 'selected' : ''}`}
                  style={{ padding: '5px 7px', fontSize: 11, color: '#fff' }}
                  onClick={() => {
                    updateProfile(activeProfile.id, { dofusWindowTitle: w.MainWindowTitle });
                    setShowWindowsMenu(false);
                    showToast('Fenêtre liée', `${activeProfile.name} → ${w.MainWindowTitle.split(' - ')[0]}`, 'success');
                  }}
                >
                  <Monitor size={12} style={{ color: 'var(--kg-secondary)', flexShrink: 0 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, textAlign: 'left' }}>
                    {w.MainWindowTitle}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <button type="button" className="dofus-btn ec-fx" aria-pressed={!lite}
          title={lite ? 'Réactiver les effets' : 'Mode performances · réduire les animations'}
          onClick={() => setLite(v => !v)}>{lite ? 'FX off' : 'FX'}</button>
        <button
          type="button"
          className="dofus-btn ec-fx"
          aria-pressed={sfxOn}
          title={sfxOn ? 'Couper les micro-sons cristallins UI' : 'Activer les micro-sons cristallins UI'}
          onClick={() => setSfxOn(toggleSfx())}
          style={{ padding: '4px 6px' }}
        >
          {sfxOn ? <Volume2 size={12} /> : <VolumeX size={12} />}
        </button>
        <div className="titlebar-pill">
          <DofusTooltip position="bottom" content={focusMode ? 'Quitter Mode Focus (Alt+F)' : 'Mode Focus plein cadre (Alt+F)'}>
            <button
              type="button"
              className={`dofus-btn-icon ${focusMode ? 'active' : ''}`}
              onClick={() => setFocusMode((v) => !v)}
            >
              <Expand size={12} />
            </button>
          </DofusTooltip>
          <DofusTooltip position="bottom" content="Panier Ressources HDV (Split-View)">
            <button
              type="button"
              className={`dofus-btn-icon ${splitOpen && splitTool === 'cart' ? 'active' : ''}`}
              style={{ position: 'relative' }}
              onClick={() => {
                if (splitOpen && splitTool === 'cart') {
                  setSplitOpen(false);
                } else {
                  setSplitTool('cart');
                  setSplitOpen(true);
                }
              }}
            >
              <img src={DOFUS_UI_ICONS.hdvBourse} alt="" style={{ width: 15, height: 15, objectFit: 'contain' }} />
              {cartPendingCount > 0 && (
                <span
                  className="tabular-nums"
                  style={{
                    position: 'absolute',
                    top: -3,
                    right: -3,
                    minWidth: 13,
                    height: 13,
                    padding: '0 3px',
                    borderRadius: 99,
                    background: 'var(--kg-accent)',
                    color: 'var(--kg-on-accent, #08080c)',
                    fontSize: 8.5,
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    lineHeight: 1,
                  }}
                >
                  {cartPendingCount}
                </span>
              )}
            </button>
          </DofusTooltip>
          <DofusTooltip position="bottom" content="Panneau latéral rapide à droite (Alt+S)">
            <button
              type="button"
              className={`dofus-btn-icon ${splitOpen ? 'active' : ''}`}
              onClick={() => setSplitOpen((v) => !v)}
            >
              <Columns2 size={13} />
            </button>
          </DofusTooltip>
        </div>

        {/* Single Clear HUD Mode Pill */}
        <DofusTooltip position="bottom" content="Basculer en HUD Compact par-dessus Dofus (Alt+H)">
          <button
            type="button"
            className="dofus-btn dofus-btn-primary"
            style={{ padding: '4px 9px', fontSize: 10.5, borderRadius: 7, height: 26 }}
            onClick={() => handleModeChange('hud')}
          >
            <PanelRight size={12} /> HUD
          </button>
        </DofusTooltip>

        {/* Overlay Behavior Capsule */}
        <div className="titlebar-pill">
          <DofusTooltip position="bottom" content={settings.alwaysOnTop ? "Épinglée au premier plan (cliquer pour libérer)" : "Épingler la fenêtre au premier plan"}>
            <button
              type="button"
              className={`dofus-btn-icon ${settings.alwaysOnTop ? 'active' : ''}`}
              onClick={() => updateSettings({ alwaysOnTop: !settings.alwaysOnTop })}
            >
              {settings.alwaysOnTop ? <Pin size={12} /> : <PinOff size={12} />}
            </button>
          </DofusTooltip>
          <DofusTooltip position="bottom" content="Verrouiller clics traversants (Alt+L)">
            <button
              type="button"
              className={`dofus-btn-icon ${isLocked ? 'active' : ''}`}
              onClick={() => window.krosmoAPI?.setClickThrough(!isLocked)}
            >
              {isLocked ? <Lock size={12} /> : <Unlock size={12} />}
            </button>
          </DofusTooltip>
        </div>

        <div style={{ width: 1, height: 14, background: 'rgba(255,255,255,0.07)', margin: '0 2px' }} />

        {/* Native-Feel Window Controls */}
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
          <button type="button" className="win-ctrl-btn" onClick={() => window.krosmoAPI?.minimize()} title="Réduire">
            <Minus size={13} />
          </button>
          <button
            type="button"
            className="win-ctrl-btn"
            onClick={handleToggleMaximize}
            title={isMaximized ? 'Restaurer la taille' : 'Agrandir en plein écran'}
          >
            {isMaximized ? <Copy size={11} /> : <Square size={11} />}
          </button>
          <button type="button" className="win-ctrl-btn close" onClick={() => window.krosmoAPI?.close()} title="Fermer">
            <X size={13} />
          </button>
        </div>
      </div>
    </header>
  );
}
