import { useCallback, useEffect, useRef, useState } from 'react';
import type { AccountSave, AccountStatus, AiResult } from '../types/dofus';
import { forgetAccountSync, keepThisPc, prepareAccountRestore, syncAccount, type SyncResult } from '../services/accountSync';
import { replaceData } from '../utils/restorePoint';
import { IS_HUD_WINDOW } from './useOverlayWindow';

const TICK = 30_000;
const REMOTE_CHECK = 5 * 60_000;

/** Compte Discord et synchro automatique. Seule la grande fenêtre synchronise, pas le HUD. */
export function useAccountSync(fresh: boolean) {
  const [status, setStatus] = useState<AccountStatus | null>(null);
  const [busy, setBusy] = useState<'signin' | 'sync' | 'other' | null>(null);
  const [error, setError] = useState('');
  const [lastSync, setLastSync] = useState(0);
  const [decision, setDecision] = useState<{ kind: 'newer' | 'conflict'; save: AccountSave } | null>(null);

  const freshRef = useRef(fresh);
  freshRef.current = fresh;
  const working = useRef(false);
  const waiting = useRef(false);
  waiting.current = decision !== null;
  const lastCheck = useRef(0);
  const userId = status?.connected ? status.userId : '';

  const takeAccount = useCallback(async (id: string, save: AccountSave) => {
    const message = await replaceData(await prepareAccountRestore(id, save));
    if (message) setError(message);
  }, []);

  const settle = useCallback(async (id: string, result: SyncResult, silent: boolean) => {
    if (result.kind === 'synced') {
      setError('');
      setDecision(null);
      if (result.at) setLastSync(result.at);
    } else if (result.kind === 'error') {
      setError(result.message);
      if (result.code === 'signin') {
        setDecision(null);
        setStatus((prev) => prev && { ...prev, connected: false });
      }
    } else if (result.kind === 'newer' && silent) {
      await takeAccount(id, result.save);
    } else {
      setDecision(result);
    }
  }, [takeAccount]);

  /** `silent` : au démarrage ou à la connexion, une version plus récente du compte s'applique seule. */
  const run = useCallback(async (id: string, work: () => Promise<SyncResult>, silent = false) => {
    if (working.current) return;
    working.current = true;
    setBusy('sync');
    try {
      await settle(id, await work(), silent);
    } catch {
      setError('La synchronisation a échoué. DODEX réessaiera.');
    } finally {
      working.current = false;
      setBusy(null);
    }
  }, [settle]);

  useEffect(() => {
    if (IS_HUD_WINDOW) return;
    window.krosmoAPI?.account?.status().then((r) => r.ok && setStatus(r.data));
  }, []);

  useEffect(() => {
    if (!userId) return undefined;
    lastCheck.current = Date.now();
    void run(userId, () => syncAccount(userId, { fresh: freshRef.current }), true);
    const tick = () => {
      if (waiting.current || working.current) return;
      const checkRemote = Date.now() - lastCheck.current > REMOTE_CHECK;
      if (checkRemote) lastCheck.current = Date.now();
      void run(userId, () => syncAccount(userId, { fresh: freshRef.current, checkRemote }));
    };
    const timer = setInterval(tick, TICK);
    return () => clearInterval(timer);
  }, [userId, run]);

  const account = async (kind: 'signin' | 'other', call: () => Promise<AiResult<AccountStatus>>) => {
    setBusy(kind);
    setError('');
    const res = await call();
    setBusy(null);
    if (res.ok) {
      setStatus(res.data);
      setDecision(null);
      return true;
    }
    if (res.code !== 'cancelled') setError(res.error);
    return false;
  };

  const api = window.krosmoAPI?.account;
  return {
    status,
    busy,
    error,
    lastSync,
    decision,
    signIn: () => void (api && account('signin', api.signIn)),
    cancelSignIn: () => void api?.cancelSignIn(),
    signOut: () => void (api && account('other', api.signOut)),
    deleteAccount: async () => {
      if (api && (await account('other', api.deleteAccount))) forgetAccountSync();
    },
    syncNow: () => {
      if (userId) void run(userId, () => syncAccount(userId, { fresh: freshRef.current }));
    },
    keepPc: () => {
      if (userId && decision) void run(userId, () => keepThisPc(userId, decision.save));
    },
    takeAccount: () => {
      if (userId && decision) void takeAccount(userId, decision.save);
    },
  };
}

export type AccountSync = ReturnType<typeof useAccountSync>;
