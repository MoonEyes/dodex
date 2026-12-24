import { AppSettings, CharacterProfile } from '../types/dofus';
import { withoutApiKey } from './settingsBackup';

export interface CloudConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  syncPassphrase: string;
  lastSyncedAt?: number;
}

const CLOUD_CONFIG_KEY = 'dodex_cloud_config_v1';

export function loadCloudConfig(): CloudConfig {
  try {
    const parsed = JSON.parse(localStorage.getItem(CLOUD_CONFIG_KEY) || '{}');
    return {
      supabaseUrl: String(parsed.supabaseUrl || ''),
      supabaseAnonKey: String(parsed.supabaseAnonKey || ''),
      syncPassphrase: String(parsed.syncPassphrase || ''),
      lastSyncedAt: parsed.lastSyncedAt ? Number(parsed.lastSyncedAt) : undefined,
    };
  } catch {
    return { supabaseUrl: '', supabaseAnonKey: '', syncPassphrase: '' };
  }
}

export function saveCloudConfig(cfg: CloudConfig) {
  localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(cfg));
}

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function collectProfileExtraData(profiles: CharacterProfile[]): Record<string, string> {
  const extras: Record<string, string> = {};
  for (const p of profiles) {
    const keys = [
      `dodex_ocre_counts_${p.id}`,
      `dodex_wanted_captured_${p.id}`,
      `dodex_shopping_list_${p.id}`,
      `dodex_player_look_${p.id}`,
      `dodex_dreams_run_${p.id}`,
      `dodex_almanax_bought_${p.id}`,
    ];
    for (const k of keys) {
      const val = localStorage.getItem(k);
      if (val) extras[k] = val;
    }
  }
  const hdv = localStorage.getItem('dodex_hdv_prices_v1');
  if (hdv) extras['dodex_hdv_prices_v1'] = hdv;
  return extras;
}

export async function pushCloudBackup(
  cfg: CloudConfig,
  profiles: CharacterProfile[],
  settings: AppSettings
): Promise<{ ok: boolean; error?: string }> {
  const baseUrl = cfg.supabaseUrl.trim().replace(/\/+$/, '');
  const anonKey = cfg.supabaseAnonKey.trim();
  const pass = cfg.syncPassphrase.trim();
  if (!baseUrl || !anonKey || pass.length < 4) {
    return { ok: false, error: 'Renseigne URL Supabase, Clé Anon et un Code Sync (4 caractères min.).' };
  }

  try {
    const syncKey = await sha256Hex(`dodex-v2:${pass}`);
    const payload = {
      sync_key: syncKey,
      updated_at: new Date().toISOString(),
      data: {
        version: 2,
        profiles,
        settings: withoutApiKey(settings),
        extras: collectProfileExtraData(profiles),
      },
    };

    const res = await fetch(`${baseUrl}/rest/v1/dodex_cloud_saves?on_conflict=sync_key`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { ok: false, error: `Supabase HTTP ${res.status}${txt ? ` : ${txt.slice(0, 90)}` : ''}` };
    }

    saveCloudConfig({ ...cfg, lastSyncedAt: Date.now() });
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Erreur réseau Supabase' };
  }
}

export async function pullCloudBackup(cfg: CloudConfig): Promise<{
  ok: boolean;
  profiles?: CharacterProfile[];
  settings?: Partial<AppSettings>;
  error?: string;
}> {
  const baseUrl = cfg.supabaseUrl.trim().replace(/\/+$/, '');
  const anonKey = cfg.supabaseAnonKey.trim();
  const pass = cfg.syncPassphrase.trim();
  if (!baseUrl || !anonKey || pass.length < 4) {
    return { ok: false, error: 'Renseigne URL Supabase, Clé Anon et ton Code Sync.' };
  }

  try {
    const syncKey = await sha256Hex(`dodex-v2:${pass}`);
    const res = await fetch(
      `${baseUrl}/rest/v1/dodex_cloud_saves?sync_key=eq.${encodeURIComponent(syncKey)}&select=data,updated_at&limit=1`,
      {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
        },
      }
    );

    if (!res.ok) {
      return { ok: false, error: `Supabase HTTP ${res.status}` };
    }

    const rows = (await res.json()) as { data?: any }[];
    if (!Array.isArray(rows) || rows.length === 0 || !rows[0]?.data?.profiles) {
      return { ok: false, error: 'Aucune sauvegarde trouvée pour ce Code Sync.' };
    }

    const { profiles, settings, extras } = rows[0].data;
    if (extras && typeof extras === 'object') {
      for (const [k, v] of Object.entries(extras)) {
        if (typeof v === 'string' && k.startsWith('dodex_')) {
          localStorage.setItem(k, v);
        }
      }
    }

    saveCloudConfig({ ...cfg, lastSyncedAt: Date.now() });
    return { ok: true, profiles, settings: withoutApiKey(settings) };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Erreur réseau Supabase' };
  }
}

export interface CloudCommunityBuildRow {
  id: string;
  author: string;
  class_id: number;
  level: number;
  title: string;
  description: string;
  visibility: 'public' | 'private';
  likes: number;
  payload: any;
  created_at: string;
}

export async function fetchCloudCommunityBuilds(): Promise<CloudCommunityBuildRow[]> {
  const cfg = loadCloudConfig();
  const baseUrl = cfg.supabaseUrl.trim().replace(/\/+$/, '');
  const anonKey = cfg.supabaseAnonKey.trim();
  if (!baseUrl || !anonKey) return [];
  try {
    const res = await fetch(
      `${baseUrl}/rest/v1/dodex_community_builds?visibility=eq.public&order=created_at.desc&limit=50`,
      { headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` } }
    );
    if (!res.ok) return [];
    const rows = await res.json();
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

export async function publishCloudCommunityBuild(row: {
  id: string;
  author: string;
  class_id: number;
  level: number;
  title: string;
  description: string;
  visibility: 'public' | 'private';
  payload: any;
}): Promise<boolean> {
  const cfg = loadCloudConfig();
  const baseUrl = cfg.supabaseUrl.trim().replace(/\/+$/, '');
  const anonKey = cfg.supabaseAnonKey.trim();
  if (!baseUrl || !anonKey || row.visibility !== 'public') return false;
  try {
    const res = await fetch(`${baseUrl}/rest/v1/dodex_community_builds`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(row),
    });
    return res.ok;
  } catch {
    return false;
  }
}

