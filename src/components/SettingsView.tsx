import { FilterGroup, SectionNav } from './EclipseNav';
import './Companion.css';
import React, { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Download,
  Loader2,
  Monitor,
  Navigation,
  Palette,
  RefreshCw,
  Rocket,
  Sliders,
  Sparkles,
  Upload,
} from 'lucide-react';
import { AppSettings, CharacterProfile, CustomGuide, DofusWindowInfo, UpdateInfo, UpdateProgress } from '../types/dofus';
import { CloudConfig, loadCloudConfig, pullCloudBackup, pushCloudBackup, saveCloudConfig } from '../services/cloudSync';
import { Backup, createBackup, parseBackup } from '../services/backup';
import { ConfirmDialog } from './ConfirmDialog';
import { getThemePreset, THEME_PRESETS } from '../data/themes';

interface SettingsViewProps {
  settings: AppSettings;
  profiles: CharacterProfile[];
  customGuides: CustomGuide[];
  dofusWindows: DofusWindowInfo[];
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRefreshWindows: () => void;
  /** Lève une erreur si le stockage local refuse l'écriture. */
  onRestoreBackup: (backup: Backup) => void;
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
  customGuides,
  dofusWindows,
  onUpdateSettings,
  onRefreshWindows,
  onRestoreBackup,
  appVersion = '2.10.0',
  updateInfo,
  updateProgress,
  checkingUpdate,
  updateCheckMsg,
  onCheckUpdates,
  onStartUpdateDownload,
  onInstallUpdate,
}) => {
  const [section, setSection] = useState('Interface');
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{ backup: Backup; from: 'cloud' | 'file' } | null>(null);
  const [cloudCfg, setCloudCfg] = useState<CloudConfig>(() => loadCloudConfig());
  const [cloudBusy, setCloudBusy] = useState<'push' | 'pull' | null>(null);
  const [cloudMsg, setCloudMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const updateCloudField = (patch: Partial<CloudConfig>) => {
    setCloudCfg((prev) => {
      const next = { ...prev, ...patch };
      saveCloudConfig(next);
      return next;
    });
  };

  const handleCloudPush = async () => {
    setCloudBusy('push');
    setCloudMsg(null);
    const res = await pushCloudBackup(cloudCfg, profiles, settings, customGuides);
    setCloudBusy(null);
    if (res.ok) {
      setCloudCfg(loadCloudConfig());
      setCloudMsg({ ok: true, text: `Sauvegarde Cloud réussie (${profiles.length} personnage(s), guides et journal compris).` });
    } else {
      setCloudMsg({ ok: false, text: res.error || 'Échec de synchronisation.' });
    }
  };

  const handleCloudPull = async () => {
    setCloudBusy('pull');
    setCloudMsg(null);
    const res = await pullCloudBackup(cloudCfg);
    setCloudBusy(null);
    if (res.ok && res.backup) {
      setPendingRestore({ backup: res.backup, from: 'cloud' });
    } else {
      setCloudMsg({ ok: false, text: res.error || 'Restauration impossible.' });
    }
  };

  const confirmRestore = () => {
    if (!pendingRestore) return;
    const { backup, from } = pendingRestore;
    setPendingRestore(null);
    const report = (ok: boolean, text: string) => {
      if (from === 'cloud') setCloudMsg({ ok, text });
      else setImportStatus(`${ok ? '✅' : '⚠️'} ${text}`);
    };
    try {
      onRestoreBackup(backup);
    } catch {
      report(false, 'Restauration annulée : le stockage local est plein ou indisponible.');
      return;
    }
    report(true, `${backup.profiles.length} personnage(s) restauré(s).`);
    // Changer de personnage remonte cet écran : App notifie aussi le succès, et la date s'enregistre directement.
    if (from === 'cloud') {
      const next = { ...cloudCfg, lastSyncedAt: Date.now() };
      setCloudCfg(next);
      try {
        saveCloudConfig(next);
      } catch {
        // La restauration a réussi ; seule la date de synchronisation manque.
      }
    }
  };

  const exportBackup = () => {
    const blob = new Blob([JSON.stringify(createBackup(profiles, settings, customGuides), null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dodex-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // Permet de choisir à nouveau le même fichier après une annulation.
    if (!file) return;
    setImportStatus(null);
    const reader = new FileReader();
    reader.onerror = () => setImportStatus('⚠️ Impossible de lire ce fichier JSON.');
    reader.onload = () => {
      try {
        const backup = parseBackup(JSON.parse(String(reader.result || '{}')));
        if (backup) setPendingRestore({ backup, from: 'file' });
        else setImportStatus('⚠️ Fichier JSON invalide (aucun profil trouvé).');
      } catch {
        setImportStatus('⚠️ Impossible de lire ce fichier JSON.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="dd-settings anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 26 }}>
      {pendingRestore && (
        <ConfirmDialog
          title="Restaurer cette sauvegarde ?"
          confirmLabel="Remplacer et restaurer"
          onConfirm={confirmRestore}
          onCancel={() => setPendingRestore(null)}
        >
          <p>
            Personnages actuels remplacés : <strong>{profiles.map((p) => p.name).join(', ')}</strong>
          </p>
          <p>
            Personnages restaurés : <strong>{pendingRestore.backup.profiles.map((p) => p.name).join(', ')}</strong>
          </p>
          {(pendingRestore.backup.lostProfile || Object.keys(pendingRestore.backup.damagedFields).length > 0) && (
            <p>Cette sauvegarde est incomplète ou abîmée : ce qui y est illisible restera comme sur ce PC.</p>
          )}
          <p>Leur journal, leur suivi (Ocre, avis, panier…) et tes réglages seront aussi remplacés. Tes autres guides perso et builds sont conservés, comme le choix de l'Oracle et ses clés sur ce PC.</p>
        </ConfirmDialog>
      )}
      <header className="dd-preferences">
        <h2><Sliders size={19}/> Paramètres</h2>
        <SectionNav variant="plain" label="Catégories de paramètres">
          {[{name:'Interface',Icon:Palette},{name:'Déplacements',Icon:Navigation},
            {name:'Oracle IA',Icon:Bot},{name:'Sauvegardes',Icon:Cloud},{name:'Application',Icon:Monitor}].map(({name,Icon})=>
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
      {/* AI Engine Settings */}
      <div className="dofus-panel" style={{ padding: 15 }}>
        <h3 className="font-dofus" style={{ fontSize: 15, color: 'var(--kg-accent)', display: 'flex', alignItems: 'center', gap: 7 }}>
          <Bot size={16} /> Fournisseur et modèle
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10, marginTop: 11 }}>
          <div>
            <label style={{ fontSize: 11, color: 'var(--kg-text-muted)', display: 'block', marginBottom: 4 }}>
              Fournisseur IA
            </label>
            <select
              className="dofus-select"
              style={{ width: '100%' }}
              value={settings.aiProvider}
              onChange={(e) => {
                const prov = e.target.value as AppSettings['aiProvider'];
                const defaultModel =
                  prov === 'gemini' ? 'gemini-2.5-flash' : prov === 'openai' ? 'gpt-4o-mini' : 'llama3.1';
                onUpdateSettings({ aiProvider: prov, aiModel: defaultModel });
              }}
            >
              <option value="local">Moteur Krosmoz Local (Gratuit, sans clé)</option>
              <option value="gemini">Google Gemini API</option>
              <option value="openai">OpenAI API</option>
              <option value="ollama">Ollama Local (Hors-ligne)</option>
            </select>
          </div>

          {settings.aiProvider !== 'local' && (
            <div>
              <label style={{ fontSize: 11, color: 'var(--kg-text-muted)', display: 'block', marginBottom: 4 }}>
                Modèle
              </label>
              <input
                type="text"
                className="dofus-input"
                value={settings.aiModel}
                onChange={(e) => onUpdateSettings({ aiModel: e.target.value })}
              />
            </div>
          )}

          {(settings.aiProvider === 'gemini' || settings.aiProvider === 'openai') && (
            <div>
              <label style={{ fontSize: 11, color: 'var(--kg-text-muted)', display: 'block', marginBottom: 4 }}>
                Clé API ({settings.aiProvider.toUpperCase()})
              </label>
              <input
                type="password"
                className="dofus-input"
                placeholder="Colle ta clé API ici (stockée localement)"
                value={settings.aiApiKeys[settings.aiProvider]}
                onChange={(e) =>
                  onUpdateSettings({ aiApiKeys: { ...settings.aiApiKeys, [settings.aiProvider]: e.target.value } })
                }
              />
            </div>
          )}

          {settings.aiProvider === 'ollama' && (
            <div>
              <label style={{ fontSize: 11, color: 'var(--kg-text-muted)', display: 'block', marginBottom: 4 }}>
                URL Ollama
              </label>
              <input
                type="text"
                className="dofus-input"
                value={settings.ollamaUrl}
                onChange={(e) => onUpdateSettings({ ollamaUrl: e.target.value })}
              />
            </div>
          )}
        </div>
      </div>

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
              Sauvegarde et synchronise tes personnages, quêtes, archimonstres, avis, panier HDV, guides perso, builds, journal et repères de carte entre plusieurs PC (schéma dans <code>docs/SUPABASE_SCHEMA.sql</code>). Les clés API IA ne sont pas incluses.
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
              Code Sync personnel (haché SHA-256)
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
            {cloudMsg ? cloudMsg.text : '100 % privé : ta phrase secrète est hachée localement avant tout envoi.'}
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
          <div style={{ fontSize: 13, fontWeight: 700 }}>Sauvegarde & Import (JSON)</div>
          <div style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>
            Transfère sur un autre PC l&apos;avancée de tes personnages, tes guides perso, tes builds, ton journal et tes repères de carte. Les clés API IA ne sont pas incluses.
          </div>
          {importStatus && <div style={{ fontSize: 11.5, color: 'var(--kg-secondary)', marginTop: 4 }}>{importStatus}</div>}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="dofus-btn" onClick={exportBackup}>
            <Download size={13} /> Exporter JSON
          </button>
          <label className="dofus-btn dofus-btn-primary" style={{ cursor: 'pointer' }}>
            <Upload size={13} /> Importer JSON
            <input type="file" accept=".json" style={{ display: 'none' }} onChange={handleImportFile} />
          </label>
        </div>
      </div>

      </>}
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

      {/* Shortcuts & Attribution */}
      <div style={{ fontSize: 11, color: 'var(--kg-text-dim)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <span>Raccourcis globaux : Alt+G (Afficher/Masquer) • Alt+H (Mode HUD Compact) • Alt+L (Verrouiller clics) • En HUD : Alt+← / Alt+→ (Étapes) • Alt+V (Valider) • Alt+T (Copier /travel) • Alt+I (Indice)</span>
        <span>Données & icônes issues de DofusDB (LPNC-IA 1.0) — Dofus est une marque d'Ankama Games.</span>
      </div>
      </>}
    </div>
  );
};
