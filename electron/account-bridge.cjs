// Compte DODEX : connexion Discord par Supabase Auth (OAuth avec PKCE, dans le navigateur du joueur).
// Les jetons restent ici, chiffrés par Windows : la page ne les voit jamais.
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { AiError } = require('./ai-error.cjs');

function createAccountBridge({ dir, encrypt, decrypt, fetch, openBrowser, config, callbackPort = 14655, now = Date.now, signInMs = 5 * 60000 }) {
  const file = path.join(dir, 'account.bin');
  const base = String(config?.supabaseUrl || '').trim().replace(/\/+$/, '');
  const key = String(config?.publishableKey || '').trim();
  const configured = Boolean(base && key);
  let refreshing = null;
  let pending = null;

  // ---------- session chiffrée ----------
  function load() {
    try {
      return JSON.parse(decrypt(fs.readFileSync(file)));
    } catch {
      return null; // pas de session, ou illisible (autre session Windows) : il faut se reconnecter
    }
  }

  function save(session) {
    fs.mkdirSync(dir, { recursive: true });
    const temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, encrypt(JSON.stringify(session)), { mode: 0o600 });
    fs.renameSync(temp, file);
  }

  const clear = () => fs.rmSync(file, { force: true });

  function status() {
    const session = configured ? load() : null;
    return { configured, connected: Boolean(session), userId: session?.userId || '', name: session?.name || '' };
  }

  // ---------- requêtes ----------
  async function post(route, body, token) {
    if (!configured) throw new AiError('failed', 'Les comptes ne sont pas encore disponibles dans cette version.');
    try {
      return await fetch(base + route, {
        method: 'POST',
        headers: { apikey: key, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30000),
      });
    } catch {
      throw new AiError('network', 'Compte DODEX injoignable : vérifie ta connexion internet.');
    }
  }

  async function failure(res) {
    const body = await res.json().catch(() => null);
    const code = String(body?.error_code || body?.code || '');
    if (code === '23514') return new AiError('too_large', 'Ta sauvegarde est trop grosse pour le compte DODEX.');
    if (res.status === 429) return new AiError('unavailable', 'Trop de demandes : DODEX réessaiera dans un instant.');
    return new AiError('unavailable', `Le compte DODEX ne répond pas correctement (HTTP ${res.status}${code && `, ${code}`}).`);
  }

  function toSession(body) {
    const user = body?.user;
    if (!body?.access_token || !body.refresh_token || !user?.id) throw new AiError('failed', 'Réponse de connexion incomplète : relance la connexion.');
    const meta = user.user_metadata || {};
    return {
      userId: user.id,
      name: String(meta.custom_claims?.global_name || meta.full_name || meta.name || 'Joueur').slice(0, 60),
      accessToken: body.access_token,
      refreshToken: body.refresh_token,
      expiresAt: now() + Number(body.expires_in || 3600) * 1000,
    };
  }

  // ---------- connexion ----------
  function listen(server, port) {
    return new Promise((resolve, reject) => {
      const onError = (error) => (port && error.code === 'EADDRINUSE' ? resolve(listen(server, 0)) : reject(error));
      server.once('error', onError);
      server.listen(port, '127.0.0.1', () => {
        server.removeListener('error', onError);
        resolve(server.address().port);
      });
    });
  }

  function cancelSignIn() {
    pending?.(new AiError('cancelled', 'Connexion annulée.'));
  }

  async function signIn() {
    if (!configured) throw new AiError('failed', 'Les comptes ne sont pas encore disponibles dans cette version.');
    cancelSignIn();
    const verifier = crypto.randomBytes(48).toString('base64url');
    let finish;
    const callback = new Promise((resolve, reject) => {
      finish = { resolve, reject };
    });
    callback.catch(() => {});
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      const page = (code, text) => {
        res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' });
        res.end(`<!doctype html><meta charset="utf-8"><title>DODEX</title><body style="font:16px system-ui;background:#0b0c12;color:#eee;padding:48px">${text}`);
      };
      if (url.pathname !== '/auth/callback') return page(404, 'Page inconnue.');
      const code = url.searchParams.get('code');
      if (!code) {
        page(200, 'Connexion non autorisée. Tu peux fermer cet onglet et revenir dans DODEX.');
        return finish.reject(new AiError('denied', 'La connexion Discord n’a pas été autorisée.'));
      }
      page(200, 'Connexion reçue. Tu peux fermer cet onglet et revenir dans DODEX.');
      finish.resolve(code);
    });

    const timer = setTimeout(() => finish.reject(new AiError('timeout', 'La connexion a expiré : relance-la.')), signInMs);
    pending = finish.reject;
    try {
      const port = await listen(server, callbackPort);
      const authorize = new URL(`${base}/auth/v1/authorize`);
      for (const [name, value] of Object.entries({
        provider: 'discord',
        redirect_to: `http://127.0.0.1:${port}/auth/callback`,
        code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'),
        code_challenge_method: 's256',
      })) authorize.searchParams.set(name, value);
      await openBrowser(authorize.toString());

      const code = await callback;
      // Un code qui ne vient pas de cette tentative est refusé ici par Supabase (PKCE).
      const res = await post('/auth/v1/token?grant_type=pkce', { auth_code: code, code_verifier: verifier });
      if (!res.ok) throw await failure(res);
      save(toSession(await res.json()));
      return status();
    } finally {
      clearTimeout(timer);
      if (pending === finish.reject) pending = null;
      server.close();
      server.closeAllConnections?.();
    }
  }

  // ---------- session ----------
  const expired = () => new AiError('signin', 'Ta connexion a expiré : reconnecte-toi avec Discord.');

  async function refresh() {
    const session = load();
    if (!session) throw expired();
    const res = await post('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refreshToken });
    const same = () => load()?.refreshToken === session.refreshToken;
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      if (same()) clear();
      throw expired();
    }
    if (!res.ok) throw await failure(res);
    const next = toSession(await res.json());
    // Déconnexion pendant l'attente : ne pas rouvrir la session.
    if (!same()) throw expired();
    save(next);
    return next;
  }

  const renew = () =>
    (refreshing ||= refresh().finally(() => {
      refreshing = null;
    }));

  async function rpc(name, args) {
    let session = load();
    if (!session) throw expired();
    if (session.expiresAt - 60000 < now()) session = await renew();
    let res = await post(`/rest/v1/rpc/${name}`, args, session.accessToken);
    if (res.status === 401) res = await post(`/rest/v1/rpc/${name}`, args, (await renew()).accessToken);
    if (!res.ok) throw await failure(res);
    return res.status === 204 ? null : res.json();
  }

  async function signOut() {
    const session = load();
    clear();
    // Sans réseau, la session de ce PC est quand même effacée.
    if (session) await post('/auth/v1/logout?scope=local', {}, session.accessToken).catch(() => {});
    return status();
  }

  async function deleteAccount() {
    await rpc('dodex_account_delete', {});
    clear();
    return status();
  }

  return {
    status,
    signIn,
    cancelSignIn,
    signOut,
    deleteAccount,
    load: (known) => rpc('dodex_account_load', { p_known: known || null }),
    store: (payload) => rpc('dodex_account_store', { p_data: payload?.data, p_expected: payload?.expected || null }),
  };
}

function registerAccountIpc({ ipcMain, bridge, isTrusted, around = (run) => run() }) {
  const handle = (name, run) =>
    ipcMain.handle(`account:${name}`, async (event, payload) => {
      if (!isTrusted(event)) return { ok: false, code: 'failed', error: 'Demande refusée.' };
      try {
        return { ok: true, data: await run(payload) };
      } catch (error) {
        const known = error instanceof AiError;
        return { ok: false, code: known ? error.code : 'failed', error: known ? error.message : 'Une erreur inattendue est survenue.' };
      }
    });
  handle('status', () => bridge.status());
  handle('sign-in', () => around(() => bridge.signIn()));
  handle('cancel-sign-in', () => bridge.cancelSignIn());
  handle('sign-out', () => bridge.signOut());
  handle('delete', () => bridge.deleteAccount());
  handle('load', (known) => bridge.load(known));
  handle('store', (payload) => bridge.store(payload));
}

module.exports = { createAccountBridge, registerAccountIpc };
