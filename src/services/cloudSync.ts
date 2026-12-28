import { AppSettings, CharacterProfile } from '../types/dofus';
import { collectData } from '../utils/backup';
import { deriveCloudKeys, legacySyncKey, MIN_SYNC_CODE, openData, sealData, type SealedData } from '../utils/cloudCrypto';

export interface CloudConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  syncPassphrase: string;
  lastSyncedAt?: number;
  /** Version du Cloud dont ce PC est parti. Une autre version en ligne = un autre PC a sauvegardé. */
  revision?: string;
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
      revision: parsed.revision ? String(parsed.revision) : undefined,
    };
  } catch {
    return { supabaseUrl: '', supabaseAnonKey: '', syncPassphrase: '' };
  }
}

export function saveCloudConfig(cfg: CloudConfig) {
  localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(cfg));
}

/** Ce PC est aligné sur cette version du Cloud (après un envoi ou une restauration réussis). */
export function markSynced(revision: string) {
  saveCloudConfig({ ...loadCloudConfig(), revision, lastSyncedAt: Date.now() });
}

/** Les données locales ne viennent plus du Cloud : le prochain envoi demandera confirmation. */
export function forgetCloudRevision() {
  saveCloudConfig({ ...loadCloudConfig(), revision: undefined });
}

interface RemoteSave {
  data: any;
  updated_at: string;
  revision: string;
}

function connection(cfg: CloudConfig) {
  let origin = '';
  try {
    const url = new URL(cfg.supabaseUrl.trim());
    if (url.protocol === 'https:') origin = url.origin;
  } catch {
    // adresse vide ou mal écrite : refusée juste après
  }
  const anonKey = cfg.supabaseAnonKey.trim();
  const code = cfg.syncPassphrase.trim();
  if (!origin || !anonKey || !code) {
    throw new Error("Renseigne l'URL Supabase (https://…), la clé Anon et ton Code Sync.");
  }
  return { origin, anonKey, code };
}

async function callCloud<T>(origin: string, anonKey: string, name: string, args: object): Promise<T> {
  const res = await fetch(`${origin}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (res.status === 404) {
    throw new Error('Supabase à mettre à jour : relance docs/SUPABASE_SCHEMA.sql dans SQL Editor.');
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Supabase HTTP ${res.status}${text ? ` : ${text.slice(0, 90)}` : ''}`);
  }
  return res.json();
}

const message = (err: unknown) => (err instanceof Error && err.message) || 'Erreur réseau Supabase';

export type PushResult =
  | { ok: true }
  | { ok: false; error: string }
  /** Le Cloud contient une version que ce PC ne connaît pas : rien n'a été écrit. */
  | { ok: false; conflict: { updatedAt: string; revision: string } };

/** `replaceRevision` : version du Cloud que le joueur accepte de remplacer après un conflit. */
export async function pushCloudBackup(
  cfg: CloudConfig,
  profiles: CharacterProfile[],
  settings: AppSettings,
  replaceRevision?: string
): Promise<PushResult> {
  try {
    const { origin, anonKey, code } = connection(cfg);
    if (code.length < MIN_SYNC_CODE) {
      return { ok: false, error: `Choisis un Code Sync d'au moins ${MIN_SYNC_CODE} caractères : il protège ta sauvegarde.` };
    }
    const keys = await deriveCloudKeys(code, origin);
    const res = await callCloud<{ ok: boolean; revision: string; updated_at?: string }>(origin, anonKey, 'dodex_store_save', {
      p_key: keys.syncKey,
      p_data: await sealData({ version: 3, profiles, settings: { ...settings, aiApiKey: '' }, extras: collectData() }, keys),
      p_expected: replaceRevision ?? cfg.revision ?? null,
      p_legacy_key: await legacySyncKey(code),
    });
    if (!res.ok) return { ok: false, conflict: { updatedAt: res.updated_at || '', revision: res.revision } };
    markSynced(res.revision);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: message(err) };
  }
}

export type PullResult =
  | { ok: false; error: string }
  | {
      ok: true;
      profiles: unknown;
      settings?: Partial<AppSettings>;
      extras: Record<string, unknown>;
      updatedAt: string;
      revision: string;
    };

/** Lit la sauvegarde sans rien changer sur ce PC. */
export async function pullCloudBackup(cfg: CloudConfig): Promise<PullResult> {
  try {
    const { origin, anonKey, code } = connection(cfg);
    const load = (key: string) => callCloud<RemoteSave | null>(origin, anonKey, 'dodex_load_save', { p_key: key });

    const keys = await deriveCloudKeys(code, origin);
    let save = await load(keys.syncKey);
    let content: any;
    if (save) {
      try {
        content = await openData(save.data as SealedData, keys);
      } catch {
        return { ok: false, error: 'Sauvegarde Cloud abîmée : impossible de la déchiffrer.' };
      }
    } else {
      save = await load(await legacySyncKey(code));
      content = save?.data;
    }
    if (!save || !content?.profiles) return { ok: false, error: 'Aucune sauvegarde trouvée pour ce Code Sync.' };

    const { profiles, settings, extras } = content;
    return {
      ok: true,
      profiles,
      settings,
      extras: extras && typeof extras === 'object' ? extras : {},
      updatedAt: save.updated_at,
      revision: save.revision,
    };
  } catch (err) {
    return { ok: false, error: message(err) };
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

