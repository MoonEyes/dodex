import { FilterGroup, SectionNav } from './EclipseNav';
import './Companion.css';
import React, { useState } from 'react';
import { Bot, Cloud, CloudDownload, CloudUpload, Database, Download, Monitor, Palette, RefreshCw, Rocket, Sliders, Trash2, Upload } from 'lucide-react';
import { AlertTriangle, CheckCircle2, Loader2, Navigation, Sparkles } from './DofusGlyphs';
import { AppSettings, CharacterProfile, DofusWindowInfo, UpdateInfo, UpdateProgress } from '../types/dofus';
import { CloudConfig, forgetCloudRevision, loadCloudConfig, markSynced, pullCloudBackup, pushCloudBackup, saveCloudConfig } from '../services/cloudSync';
import { clearOfflineCache, getOfflineCacheCount } from '../services/offlineCache';
import { downloadBackup, restoreData, validProfiles, type Backup } from '../utils/backup';
import { loadRestorePoint, saveRestorePoint } from '../utils/restorePoint';
import { OracleSettings } from './OracleSettings';
import { getThemePreset, THEME_PRESETS } from '../data/themes';
import { DEFAULT_KEYBINDS, eventToAccelerator, KEYBIND_ACTIONS, loadKeybinds, pushKeybinds, saveKeybinds, type Keybinds } from '../lib/keybinds';

interface SettingsViewProps {
  settings: AppSettings;
  profiles: CharacterProfile[];
  dofusWindows: DofusWindowInfo[];
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRefreshWindows: () => void;
  appVersion?: string;
  updateInfo?: UpdateInfo | null;
  updateProgress?: UpdateProgress;
  checkingUpdate?: boolean;
  updateCheckMsg?: string | null;
  onCheckUpdates?: () => void;
  onStartUpdateDownload?: () => void;
  onInstallUpdate?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  profiles,
  dofusWindows,
  onUpdateSettings,
  onRefreshWindows,
  appVersion = '2.14.0',
  updateInfo,
  updateProgress,
  checkingUpdate,
  updateCheckMsg,
  onCheckUpdates,
  onStartUpdateDownload,
  onInstallUpdate,
}) => {
  const [previewThemeId, setPreviewThemeId] = useState<string | null>(null);
  const [binds, setBinds] = useState<Keybinds>(() => loadKeybinds());
  const [capturing, setCapturing] = useState<string | null>(null);
  const [refused, setRefused] = useState<string[]>([]);
  const [fxLite, setFxLite] = useState(() => localStorage.getItem('dodex-lite') === '1');
  const [hudFade, setHudFade] = useState(() => localStorage.getItem('dodex_hud_fade') === '1');
  const [respectOsMotion, setRespectOsMotion] = useState(() => localStorage.getItem('dodex_respect_os_motion') === '1');

  const applyBinds = (next: Keybinds) => {
    setBinds(next);
    saveKeybinds(next);
    void pushKeybinds(next).then(setRefused);
  };

  React.useEffect(() => {
    if (!capturing) return undefined;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') return setCapturing(null);
      const accel = eventToAccelerator(e);
      if (!accel) return;
      applyBinds({ ...binds, [capturing]: accel });
      setCapturing(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [capturing, binds]);
  const [section, setSection] = useState('Interface');
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [cloudCfg, setCloudCfg] = useState<CloudConfig>(() => loadCloudConfig());
  const [cloudBusy, setCloudBusy] = useState<'push' | 'pull' | null>(null);
  const [cloudMsg, setCloudMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [cacheCount, setCacheCount] = useState<number | null>(null);
  const [cacheClearing, setCacheClearing] = useState(false);
  const [discordStatus, setDiscordStatus] = useState<{ enabled: boolean; connected: boolean }>({
    enabled: Boolean(settings.discordRpcEnabled),
    connected: false,
  });

  React.useEffect(() => {
    if (section !== 'Application') return;
    let alive = true;
    void getOfflineCacheCount().then((n) => {
      if (alive) setCacheCount(n);
    });
    void window.krosmoAPI?.getDiscordRpcStatus?.().then((st) => {
      if (alive && st) setDiscordStatus(st);
    });
    return () => {
      alive = false;
    };
  }, [section, settings.discordRpcEnabled]);

  const handleClearCache = async () => {
    setCacheClearing(true);
    await clearOfflineCache();
    const next = await getOfflineCacheCount();
    setCacheCount(next);
    setCacheClearing(false);
  };

  const updateCloudField = (patch: Partial<CloudConfig>) => {
    setCloudCfg((prev) => {
      const next = { ...prev, ...patch };
      saveCloudConfig(next);
      return next;
    });
  };

  const [restorePoint, setRestorePoint] = useState<Backup | null>(null);
  React.useEffect(() => {
    loadRestorePoint().then((point) => setRestorePoint(point ?? null)).catch(() => undefined);
  }, []);

  const when = (date: string) => (date ? new Date(date).toLocaleString('fr-FR') : 'date inconnue');

  const handleCloudPush = async () => {
    setCloudBusy('push');
    setCloudMsg(null);
    let res = await pushCloudBackup(cloudCfg, profiles, settings);
    // Une nouvelle version peut arriver pendant la question : on redemande alors.
    while (!res.ok && 'conflict' in res) {
      const { updatedAt, revision } = res.conflict;
      if (!window.confirm(`Le Cloud contient une autre sauvegarde, du ${when(updatedAt)}.\n\nLa remplacer par les données de ce PC ? Elle sera perdue. Pour la récupérer, annule puis clique sur Restaurer.`)) {
        setCloudBusy(null);
        setCloudMsg({ ok: false, text: 'Envoi annulé : le Cloud n’a pas changé.' });
        return;
      }
      res = await pushCloudBackup(cloudCfg, profiles, settings, revision);
    }
    setCloudBusy(null);
    if (res.ok) {
      setCloudCfg(loadCloudConfig());
      setCloudMsg({ ok: true, text: `Sauvegarde Cloud réussie (${profiles.length} perso + Ocre + Avis + Panier HDV).` });
    } else {
      setCloudMsg({ ok: false, text: 'error' in res ? res.error : 'Échec de synchronisation.' });
    }
  };

  const handleCloudPull = async () => {
    setCloudBusy('pull');
    setCloudMsg(null);
    const res = await pullCloudBackup(cloudCfg);
    setCloudBusy(null);
    if (!res.ok || !validProfiles(res.profiles)) {
      setCloudMsg({ ok: false, text: res.ok ? 'Restauration impossible.' : res.error });
      return;
    }
    if (!window.confirm(`Remplacer les données de ce PC par la sauvegarde Cloud du ${when(res.updatedAt)} (${res.profiles.length} perso) ?\n\nUne copie de tes données actuelles est gardée pour pouvoir annuler.`)) return;
    const error = await applyRestore(res.profiles, res.settings, res.extras, () => markSynced(res.revision));
    if (error) setCloudMsg({ ok: false, text: error });
  };

  /** Copie les données, les remplace, puis recharge la page. En cas d'échec, remet tout et renvoie l'erreur. */
  const replaceData = async (write: () => void): Promise<string> => {
    try {
      await saveRestorePoint();
    } catch {
      return 'Restauration annulée : impossible de copier tes données actuelles.';
    }
    try {
      write();
    } catch {
      const before = await loadRestorePoint().catch(() => undefined);
      if (before) restoreData(before.data, true);
      return 'Restauration annulée : tes données d’avant ont été remises.';
    }
    // Rechargement immédiat : l'interface en cours réécrirait ses anciennes valeurs.
    window.location.reload();
    return '';
  };

  const applyRestore = (
    profiles: CharacterProfile[],
    settings: Partial<AppSettings> | undefined,
    data: Record<string, unknown>,
    onRestored: () => void
  ) =>
    replaceData(() => {
      restoreData({
        ...data,
        krosmoguide_profiles_v1: JSON.stringify(profiles),
        ...(settings ? { krosmoguide_settings_v1: JSON.stringify(settings) } : {}),
      });
      onRestored();
    });

  const handleUndoRestore = async () => {
    if (!restorePoint) return;
    if (!window.confirm(`Revenir aux données du ${when(restorePoint.exportedAt)}, juste avant la dernière restauration ?\n\nCe que tu as fait depuis sera remplacé, mais tu pourras revenir en arrière avec ce même bouton.`)) return;
    const error = await replaceData(() => {
      restoreData(restorePoint.data, true);
      forgetCloudRevision();
    });
    if (error) setImportStatus(`⚠️ ${error}`);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (!validProfiles(parsed.profiles)) {
          setImportStatus('⚠️ Fichier JSON invalide (aucun profil trouvé).');
        } else if (window.confirm('Remplacer tes données actuelles par celles de ce fichier ?')) {
          void applyRestore(parsed.profiles, parsed.settings, parsed.data && typeof parsed.data === 'object' ? parsed.data : {}, forgetCloudRevision)
            .then((error) => error && setImportStatus(`⚠️ ${error}`));
        }
      } catch {
        setImportStatus('⚠️ Impossible de restaurer ce fichier.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="dd-settings anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 26 }}>
      <header className="dd-preferences">
        <h2><Sliders size={19}/> Paramètres</h2>
        <SectionNav variant="plain" label="Catégories de paramètres">
          {[{name:'Interface',Icon:Palette},{name:'Déplacements',Icon:Navigation},
            {name:'Raccourcis',Icon:Sliders},{name:'Oracle IA',Icon:Bot},{name:'Sauvegardes',Icon:Cloud},{name:'Application',Icon:Monitor}].map(({name,Icon})=>
            <button type="button" key={name} aria-pressed={section===name} onClick={()=>setSection(name)}>
              <Icon size={15}/>{name}
            </button>)}
        </SectionNav>
      </header>
      {section==='Interface' && <>
      {/* Theme & UI Customization — Ultra-Compact Cohesive 5x2 Accent Picker */}
      <div className="dofus-panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 11 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Palette size={15} style={{ color: 'var(--kg-accent)' }} />
            <span style={{ fontSize: 13.5, fontWeight: 800, color: '#fff' }}>Apparence & Couleur d&apos;accent</span>
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: 99,
                background: 'color-mix(in srgb, var(--kg-accent) 16%, transparent)',
                color: '#fff',
                border: '1px solid color-mix(in srgb, var(--kg-accent) 42%, transparent)',
              }}
            >
              {settings.accentColor.toLowerCase() === getThemePreset(settings.themePreset).accent.toLowerCase() ? getThemePreset(settings.themePreset).name : 'Personnalisé'}
            </span>
          </div>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11,
              fontWeight: 600,
              cursor: 'pointer',
              color: 'var(--kg-text-muted)',
              padding: '3px 8px',
              borderRadius: 8,
              background: 'rgba(255,255,255,0.035)',
              border: '1px solid rgba(255,255,255,0.07)',
            }}
            title="Choisir une couleur d'accent libre"
          >
            <input
              type="color"
              value={settings.accentColor}
              onChange={(e) =>
                onUpdateSettings({
                  accentColor: e.target.value,
                  secondaryColor: e.target.value,
                })
              }
              style={{ width: 18, height: 18, border: 'none', background: 'transparent', cursor: 'pointer' }}
            />
            Perso
          </label>
        </div>

        {/* Clean 5x2 Tri-Tone Jewel Swatch Grid */}
        <FilterGroup label="Thème de l’interface"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(146px, 1fr))',
            gap: 7,
          }}
        >
          {THEME_PRESETS.map((preset) => {
            const active = settings.themePreset === preset.id && settings.accentColor.toLowerCase() === preset.accent.toLowerCase();
            return (
              <button
                key={preset.id}
                type="button"
                title={`${preset.name} — ${preset.subtitle}`}
                onMouseEnter={() => setPreviewThemeId(preset.id)}
                onMouseLeave={() => setPreviewThemeId(null)}
                onFocus={() => setPreviewThemeId(preset.id)}
                onBlur={() => setPreviewThemeId(null)}
                aria-pressed={active} className="theme-pill-card"
                onClick={() =>
                  onUpdateSettings({
                    themePreset: preset.id,
                    accentColor: preset.accent,
                    secondaryColor: preset.secondary,
                  })
                }
                style={{
                  padding: '7px 10px',
                  background: active
                    ? `linear-gradient(135deg, color-mix(in srgb, ${preset.accent} 18%, ${preset.bgElevated}), ${preset.bgPanel})`
                    : preset.bgPanel,
                  borderColor: active ? preset.accent : 'rgba(255,255,255,0.075)',
                  boxShadow: active ? `0 0 16px ${preset.borderGlow}` : 'none',
                }}
              >
                {/* Luminous 3-Stop Jewel Swatch Capsule */}
                <span
                  style={{
                    width: 24,
                    height: 14,
                    borderRadius: 99,
                    background:
                      preset.id === 'obsidian-rose'
                        ? 'linear-gradient(115deg, #09090b 0%, #52525b 48%, #f4f1ea 100%)'
                        : `linear-gradient(115deg, ${preset.accent} 0%, ${preset.secondary} 68%, ${preset.highlight} 100%)`,
                    border: '1px solid rgba(255,255,255,0.28)',
                    boxShadow: active ? `0 0 10px ${preset.accent}` : `0 0 6px ${preset.borderGlow}`,
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    flex: 1,
                    minWidth: 0,
                    fontSize: 11.4,
                    fontWeight: active ? 800 : 600,
                    color: active ? '#fff' : '#d6d8e6',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {preset.name}
                </span>
              </button>
            );
          })}
        </FilterGroup>

        {/* Aperçu en direct : survole un thème pour voir le HUD dans ses couleurs, sans rien changer */}
        {(() => {
          const shown = THEME_PRESETS.find((p) => p.id === previewThemeId) ?? getThemePreset(settings.themePreset);
          const cur = shown.id === settings.themePreset ? settings.accentColor : shown.accent;
          return (
            <div
              className="theme-preview"
              aria-label={`Aperçu du thème ${shown.name}`}
              style={{
                ['--p-accent' as string]: cur,
                ['--p-second' as string]: shown.secondary,
                ['--p-high' as string]: shown.highlight,
                ['--p-on' as string]: shown.onAccent,
                ['--p-base' as string]: shown.bgBase,
                ['--p-panel' as string]: shown.bgPanel,
                ['--p-elev' as string]: shown.bgElevated,
                ['--p-glow' as string]: shown.borderGlow,
              }}
            >
              <div className="tp-hero">
                <span className="tp-kicker">Route ultime</span>
                <strong>Le tour du monde</strong>
                <i className="tp-track"><b /></i>
              </div>
              <div className="tp-row">
                <span className="tp-chip">[-83,-15]</span>
                <span className="tp-chip tp-chip-dim">Zaap</span>
                <span className="tp-btn">Valider l’étape</span>
              </div>
              <span className="tp-name">{shown.name}<small>{shown.subtitle}</small></span>
            </div>
          );
        })()}

        <div className="dodex-surface-quiet" style={{ padding: '9px 12px', display: 'grid', gap: 8 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={fxLite}
              onChange={(e) => {
                setFxLite(e.target.checked);
                window.dispatchEvent(new CustomEvent('dodex:lite', { detail: e.target.checked }));
              }}
            />
            <span><strong>Mode FX lite</strong> — coupe les fonds animés, la lave et les étincelles (PC plus léger)</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={hudFade}
              onChange={(e) => {
                setHudFade(e.target.checked);
                localStorage.setItem('dodex_hud_fade', e.target.checked ? '1' : '0');
                window.dispatchEvent(new CustomEvent('dodex:hud-fade', { detail: e.target.checked }));
              }}
            />
            <span><strong>HUD estompé</strong> — le HUD devient discret quand ta souris n'est pas dessus, net au survol</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={respectOsMotion}
              onChange={(e) => {
                setRespectOsMotion(e.target.checked);
                localStorage.setItem('dodex_respect_os_motion', e.target.checked ? '1' : '0');
                void window.krosmoAPI?.setRespectReducedMotion?.(e.target.checked);
              }}
            />
            <span><strong>Respecter les animations Windows</strong> — si Windows les désactive, DODEX les coupe aussi (sinon elles restent actives)</span>
          </label>
        </div>

        {/* Compact 2-Column Sliders Bar: Zoom UI + Opacité Overlay */}
        <div
          className="dodex-surface-quiet"
          style={{
            padding: '9px 12px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 16,
            alignItems: 'center',
          }}
        >
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
              <span style={{ fontWeight: 600, color: 'var(--kg-text-muted)' }}>
                <Sliders size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                Zoom de l&apos;interface
              </span>
              <span className="tabular-nums" style={{ color: '#fff', fontWeight: 700 }}>
                {Math.round(settings.uiScale * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.8}
              max={1.3}
              step={0.05}
              value={settings.uiScale}
              onChange={(e) => onUpdateSettings({ uiScale: Number(e.target.value) })}
              style={{ width: '100%', accentColor: 'var(--kg-accent)' }}
            />
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
              <span style={{ fontWeight: 600, color: 'var(--kg-text-muted)' }}>Opacité de l&apos;overlay</span>
              <span className="tabular-nums" style={{ color: '#fff', fontWeight: 700 }}>
                {Math.round(settings.windowOpacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.3}
              max={1}
              step={0.02}
              value={settings.windowOpacity}
              onChange={(e) => onUpdateSettings({ windowOpacity: Number(e.target.value) })}
              style={{ width: '100%', accentColor: 'var(--kg-accent)' }}
            />
          </div>
        </div>
      </div>

      </>}
      {section==='Déplacements' && <>
      {/* Auto-Travel Engine Settings */}
      <div className="dofus-panel" style={{ padding: 15 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <h3 className="font-dofus" style={{ fontSize: 15, color: 'var(--kg-accent)', display: 'flex', alignItems: 'center', gap: 7 }}>
            <Navigation size={16} /> Voyage en jeu <span className="font-mono-coord" style={{ fontSize: 11.5, padding: '1px 6px', borderRadius: 6, background: 'rgba(255,255,255,0.06)', color: '#e2e8f0' }}>/travel x y</span>
          </h3>
          <button type="button" className="dofus-btn" style={{ padding: '4px 9px', fontSize: 11 }} onClick={onRefreshWindows}>
            <RefreshCw size={11} /> Fenêtres Dofus ({dofusWindows.length})
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, marginTop: 11 }}>
          <label className="dofus-panel" style={{ padding: 10, display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer', fontSize: 12 }}>
            <input
              type="checkbox"
              checked={settings.autoTravelSend}
              onChange={(e) => onUpdateSettings({ autoTravelSend: e.target.checked })}
              style={{ accentColor: 'var(--kg-accent)' }}
            />
            <div>
              <div style={{ fontWeight: 700 }}>Envoi automatique vers Dofus</div>
              <div style={{ fontSize: 10.5, color: 'var(--kg-text-muted)' }}>
                Focus fenêtre Dofus + chat + <span className="font-mono-coord" style={{ color: '#e2e8f0' }}>/travel x y</span> + Entrée
              </div>
            </div>
          </label>

          <label className="dofus-panel" style={{ padding: 10, display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer', fontSize: 12 }}>
            <input
              type="checkbox"
              checked={settings.autoTravelConfirm}
              onChange={(e) => onUpdateSettings({ autoTravelConfirm: e.target.checked })}
              style={{ accentColor: 'var(--kg-accent)' }}
            />
            <div>
              <div style={{ fontWeight: 700 }}>Auto-confirmer la popup d'autopilote</div>
              <div style={{ fontSize: 10.5, color: 'var(--kg-text-muted)' }}>Envoie un 2e Entrée pour valider le trajet Unity</div>
            </div>
          </label>

          <div className="dofus-panel" style={{ padding: 10 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Touche d'ouverture du chat Dofus</div>
            <select
              className="dofus-select"
              style={{ width: '100%' }}
              value={settings.chatOpenKey}
              onChange={(e) => onUpdateSettings({ chatOpenKey: e.target.value as ' ' | 'Enter' })}
            >
              <option value=" ">Espace (Défaut Dofus 3 Unity)</option>
              <option value="Enter">Entrée</option>
            </select>
          </div>
        </div>

        {dofusWindows.length > 0 && (
          <div style={{ marginTop: 9, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>Fenêtres détectées :</span>
            {dofusWindows.map((w) => (
              <span key={w.Id} className="dofus-badge dofus-badge-green">
                <Monitor size={11} /> {w.MainWindowTitle}
              </span>
            ))}
          </div>
        )}

        <div
          style={{
            marginTop: 10,
            padding: '8px 10px',
            borderRadius: 8,
            background: 'rgba(245, 158, 11, 0.1)',
            border: '1px solid rgba(245, 158, 11, 0.32)',
            fontSize: 11,
            color: '#fde68a',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <AlertTriangle size={14} style={{ flexShrink: 0 }} />
          <span>
            <strong>Note CGU Ankama :</strong> L'envoi automatique de touches dans la fenêtre de jeu n'est pas officiellement approuvé par Ankama. Si tu préfères zéro risque, décoche « Envoi automatique » pour basculer en copie 1-clic presse-papier.
          </span>
        </div>
      </div>

      </>}
      {section==='Oracle IA' && <>
      <OracleSettings settings={settings} onUpdateSettings={onUpdateSettings} />

      </>}
      {section==='Sauvegardes' && <>
      {/* Cloud Sync (Supabase) */}
      <div className="dofus-panel" style={{ padding: 15, display: 'flex', flexDirection: 'column', gap: 11 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: 7 }}>
              <Cloud size={15} style={{ color: 'var(--kg-accent)' }} />
              Synchronisation Cloud (Supabase)
            </div>
            <div style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 2 }}>
              Sauvegarde et synchronise tes profils, quêtes, 286 Archimonstres, Avis et Panier HDV entre plusieurs PC (schéma dans <code>docs/SUPABASE_SCHEMA.sql</code>).
            </div>
          </div>
          {cloudCfg.lastSyncedAt && (
            <span style={{ fontSize: 10, color: '#6ee7b7', fontWeight: 700 }}>
              Dernière sync : {new Date(cloudCfg.lastSyncedAt).toLocaleString('fr-FR')}
            </span>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 8 }}>
          <div>
            <label style={{ fontSize: 10.5, color: 'var(--kg-text-muted)', display: 'block', marginBottom: 3 }}>
              URL Projet Supabase
            </label>
            <input
              type="text"
              className="dofus-input"
              placeholder="https://xxxx.supabase.co"
              value={cloudCfg.supabaseUrl}
              onChange={(e) => updateCloudField({ supabaseUrl: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 10.5, color: 'var(--kg-text-muted)', display: 'block', marginBottom: 3 }}>
              Clé Publique (Anon Key)
            </label>
            <input
              type="password"
              className="dofus-input"
              placeholder="eyJhbGciOiJI..."
              value={cloudCfg.supabaseAnonKey}
              onChange={(e) => updateCloudField({ supabaseAnonKey: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 10.5, color: 'var(--kg-text-muted)', display: 'block', marginBottom: 3 }}>
              Code Sync personnel (12 caractères min.)
            </label>
            <input
              type="password"
              className="dofus-input"
              placeholder="MonPseudo-MotDePasse"
              value={cloudCfg.syncPassphrase}
              onChange={(e) => updateCloudField({ syncPassphrase: e.target.value })}
            />
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ fontSize: 11, color: cloudMsg ? (cloudMsg.ok ? '#6ee7b7' : '#fda4af') : 'var(--kg-text-dim)' }}>
            {cloudMsg ? cloudMsg.text : 'Tes données sont chiffrées sur ce PC avec ton Code Sync. Si tu le perds, elles sont irrécupérables.'}
          </div>
          <div style={{ display: 'flex', gap: 7 }}>
            <button type="button" className="dofus-btn" onClick={handleCloudPull} disabled={cloudBusy !== null}>
              {cloudBusy === 'pull' ? <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> : <CloudDownload size={13} />}
              Restaurer
            </button>
            <button type="button" className="dofus-btn dofus-btn-primary" onClick={handleCloudPush} disabled={cloudBusy !== null}>
              {cloudBusy === 'push' ? <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> : <CloudUpload size={13} />}
              Sauvegarder Cloud
            </button>
          </div>
        </div>
      </div>

      {/* Backup / Restore JSON */}
      <div className="dofus-panel" style={{ padding: 15, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700 }}>Sauvegarde complète (JSON)</div>
          <div style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>
            Profils, avancée, guides perso, builds, Ocre, avis, prix… pour changer de PC. Les clés d’API et les identifiants Cloud n’y sont pas.
          </div>
          {importStatus && <div style={{ fontSize: 11.5, color: 'var(--kg-secondary)', marginTop: 4 }}>{importStatus}</div>}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {restorePoint && (
            <button type="button" className="dofus-btn" onClick={handleUndoRestore} title={`Données du ${when(restorePoint.exportedAt)}`}>
              <RefreshCw size={13} /> Annuler la dernière restauration
            </button>
          )}
          <button type="button" className="dofus-btn" onClick={downloadBackup}>
            <Download size={13} /> Exporter JSON
          </button>
          <label className="dofus-btn dofus-btn-primary" style={{ cursor: 'pointer' }}>
            <Upload size={13} /> Importer JSON
            <input type="file" accept=".json" style={{ display: 'none' }} onChange={handleImportFile} />
          </label>
        </div>
      </div>

      </>}
      {section==='Raccourcis' && (
      <div className="dofus-panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontSize: 12, color: 'var(--kg-text-muted)', lineHeight: 1.5 }}>
          Clique sur une touche puis appuie sur la nouvelle combinaison (Échap annule). Il faut Ctrl, Alt ou Maj, sauf pour les touches F1 à F24.
        </div>
        {(['Fenêtres', 'HUD'] as const).map((group) => (
          <div key={group} style={{ display: 'grid', gap: 6 }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--kg-accent)' }}>{group}</div>
            {KEYBIND_ACTIONS.filter((a) => a.group === group).map((a) => {
              const bad = refused.includes(a.id);
              const waiting = capturing === a.id;
              return (
                <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ flex: 1, fontSize: 12.5, color: '#e5e7f2' }}>{a.label}</span>
                  <button
                    type="button"
                    className="dofus-btn"
                    aria-pressed={waiting}
                    onClick={() => setCapturing(waiting ? null : a.id)}
                    style={{ minWidth: 128, justifyContent: 'center', fontWeight: 800, borderColor: bad ? '#f87171' : undefined, color: bad ? '#fca5a5' : undefined }}
                    title={bad ? 'Touche refusée : déjà prise par un autre logiciel ou en double' : undefined}
                  >
                    {waiting ? 'Appuie sur une touche…' : binds[a.id]}
                  </button>
                  <button
                    type="button"
                    className="dofus-btn-icon"
                    title="Remettre la touche par défaut"
                    disabled={binds[a.id] === DEFAULT_KEYBINDS[a.id]}
                    onClick={() => applyBinds({ ...binds, [a.id]: DEFAULT_KEYBINDS[a.id] })}
                  >
                    <RefreshCw size={12} />
                  </button>
                </div>
              );
            })}
          </div>
        ))}
        {refused.length > 0 && (
          <div style={{ fontSize: 11.5, color: '#fca5a5' }}>
            Certaines touches sont refusées (déjà utilisées par Windows, un autre logiciel, ou deux actions identiques). Choisis-en une autre.
          </div>
        )}
        <div>
          <button type="button" className="dofus-btn" onClick={() => applyBinds({ ...DEFAULT_KEYBINDS })}>Tout remettre par défaut</button>
        </div>
      </div>
      )}
      {section==='Application' && <>
      {/* Automatic GitHub Updates Card */}
      <div
        className="dofus-panel"
        style={{
          padding: 15,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={15} style={{ color: 'var(--kg-accent)' }} />
            <span style={{ fontSize: 13.5, fontWeight: 700, color: '#fff' }}>Mises à jour automatiques</span>
            <span
              className="tabular-nums"
              style={{
                fontSize: 10,
                fontWeight: 700,
                padding: '2px 7px',
                borderRadius: 99,
                background: 'rgba(255,255,255,0.06)',
                color: 'var(--kg-text-muted)',
              }}
            >
              v{appVersion}
            </span>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--kg-text-muted)' }}>
            {updateInfo?.hasUpdate ? (
              <span style={{ color: '#c4b5fd', fontWeight: 600 }}>
                Nouvelle version <strong>v{updateInfo.latestVersion}</strong> prête à télécharger directement dans DODEX.
              </span>
            ) : updateCheckMsg ? (
              <span style={{ color: '#6ee7b7', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <CheckCircle2 size={12} /> {updateCheckMsg}
              </span>
            ) : (
              'DODEX vérifie automatiquement les nouvelles releases GitHub au lancement.'
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {updateProgress?.status === 'installing' ? (
            <button type="button" className="dofus-btn dofus-btn-accent" disabled>
              <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> Installation en cours…
            </button>
          ) : updateProgress?.status === 'ready' && onInstallUpdate ? (
            <button type="button" className="dofus-btn dofus-btn-accent" onClick={onInstallUpdate}>
              <Rocket size={13} /> Installer & Redémarrer
            </button>
          ) : updateInfo?.hasUpdate && onStartUpdateDownload ? (
            <button
              type="button"
              className="dofus-btn dofus-btn-primary"
              onClick={onStartUpdateDownload}
              disabled={updateProgress?.status === 'downloading'}
            >
              {updateProgress?.status === 'downloading' ? (
                <>
                  <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> {updateProgress.percent}%
                </>
              ) : (
                <>
                  <Download size={13} /> Télécharger v{updateInfo.latestVersion}
                </>
              )}
            </button>
          ) : null}

          {onCheckUpdates && (
            <button
              type="button"
              className="dofus-btn"
              onClick={onCheckUpdates}
              disabled={Boolean(checkingUpdate)}
            >
              <RefreshCw size={13} style={checkingUpdate ? { animation: 'spin 1s linear infinite' } : undefined} />
              {checkingUpdate ? 'Vérification…' : 'Vérifier les MAJ'}
            </button>
          )}
        </div>
      </div>

      {/* Desktop Comfort, System Tray, Discord RPC & Offline Cache */}
      <div className="dofus-panel" style={{ padding: 15, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Monitor size={15} style={{ color: 'var(--kg-accent)' }} />
          <span style={{ fontSize: 13.5, fontWeight: 700, color: '#fff' }}>Confort Bureau &amp; Intégrations</span>
        </div>

        <div style={{ display: 'grid', gap: 8 }}>
          <label
            className="dodex-surface-quiet"
            style={{ padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 12 }}
          >
            <input
              type="checkbox"
              checked={Boolean(settings.minimizeToTray)}
              onChange={(e) => onUpdateSettings({ minimizeToTray: e.target.checked })}
              style={{ accentColor: 'var(--kg-accent)' }}
            />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, color: '#fff' }}>Réduire dans la zone de notification Windows (System Tray)</div>
              <div style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 1 }}>
                Fermer la fenêtre principale masque DODEX près de l&apos;horloge (clic gauche pour rouvrir, clic droit pour le HUD ou quitter).
              </div>
            </div>
          </label>

          <label
            className="dodex-surface-quiet"
            style={{ padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 12 }}
          >
            <input
              type="checkbox"
              checked={Boolean(settings.discordRpcEnabled)}
              onChange={(e) => {
                const next = e.target.checked;
                onUpdateSettings({ discordRpcEnabled: next });
                setTimeout(() => {
                  void window.krosmoAPI?.getDiscordRpcStatus?.().then((st) => st && setDiscordStatus(st));
                }, 400);
              }}
              style={{ accentColor: 'var(--kg-accent)' }}
            />
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 700, color: '#fff' }}>Discord Rich Presence (optionnel)</span>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    padding: '1px 7px',
                    borderRadius: 99,
                    background: discordStatus.connected
                      ? 'rgba(52, 211, 153, 0.16)'
                      : settings.discordRpcEnabled
                      ? 'rgba(251, 191, 36, 0.14)'
                      : 'rgba(255,255,255,0.06)',
                    color: discordStatus.connected ? '#6ee7b7' : settings.discordRpcEnabled ? '#fcd34d' : 'var(--kg-text-muted)',
                  }}
                >
                  {discordStatus.connected ? 'Connecté' : settings.discordRpcEnabled ? 'En attente de Discord' : 'Désactivé'}
                </span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 1 }}>
                Affiche ton personnage, serveur et module DODEX actif sur ton profil Discord (sans aucun module externe).
              </div>
            </div>
          </label>

          <div
            className="dodex-surface-quiet"
            style={{
              padding: '10px 12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <Database size={14} style={{ color: 'var(--kg-accent)', flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#fff' }}>
                  Cache hors-ligne DofusDB (0 ms SWR)
                </div>
                <div style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 1 }}>
                  {cacheCount === null
                    ? 'Calcul en cours…'
                    : `${cacheCount} fiche${cacheCount > 1 ? 's' : ''} en cache local — affichage instantané avec rafraîchissement silencieux.`}
                </div>
              </div>
            </div>
            <button
              type="button"
              className="dofus-btn"
              onClick={handleClearCache}
              disabled={cacheClearing || cacheCount === 0}
              style={{ fontSize: 11.5 }}
            >
              <Trash2 size={12} /> {cacheClearing ? 'Nettoyage…' : 'Vider le cache'}
            </button>
          </div>
        </div>
      </div>

      {/* Shortcuts & Attribution */}
      <div style={{ fontSize: 11, color: 'var(--kg-text-dim)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <span>Raccourcis globaux : Alt+G (Afficher/Masquer) • Alt+H (Mode HUD Compact) • Alt+L (Verrouiller clics) • En HUD : Alt+← / Alt+→ (Étapes) • Alt+V (Valider) • Alt+T (Copier /travel) • Alt+I (Indice)</span>
        <span>Données & icônes issues de DofusDB (LPNC-IA 1.0) — Dofus est une marque d'Ankama Games.</span>
      </div>
      </>}
    </div>
  );
};
