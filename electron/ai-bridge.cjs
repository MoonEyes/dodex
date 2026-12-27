// Pont IA de DODEX : tout ce qui touche aux clés et aux jetons reste ici, hors de la page.
// Connexion « Continue with ChatGPT » : https://developers.openai.com/siwc/token-sharing-open-source
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { AiError } = require('./ai-error.cjs');

const DEFAULT_ENDPOINTS = {
  discovery: 'https://auth.openai.com/.well-known/openid-configuration',
  api: 'https://api.openai.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
};
const PLAN_SCOPE = 'chatgpt.tokens.use.direct';
const SCOPES = `openid profile email offline_access resource.invoke ${PLAN_SCOPE}`;
const DEAD_REFRESH = ['invalid_grant', 'invalid_refresh_token', 'token_expired', 'refresh_token_expired', 'refresh_token_invalidated', 'refresh_token_reused'];
const PROVIDER_NAMES = { chatgpt: 'ChatGPT', openai: 'OpenAI', gemini: 'Gemini', ollama: 'Ollama', local: 'L’IA locale' };

const b64url = (buffer) => Buffer.from(buffer).toString('base64url');
const randomToken = () => b64url(crypto.randomBytes(32));
const emptyState = () => ({ version: 1, hostId: `urn:uuid:${crypto.randomUUID()}`, activeId: '', welcomeSeen: false, accounts: [], keys: {} });

function createAiBridge({ dir, encrypt, decrypt, fetch, openBrowser, localAi, endpoints = {}, callbackPort = 1455, now = Date.now, idleMs = 60000, signInMs = 5 * 60000 }) {
  const urls = { ...DEFAULT_ENDPOINTS, ...endpoints };
  const file = path.join(dir, 'ai-accounts.bin');
  let discovery = null;
  let refreshing = null;
  let pending = null;

  // ---------- stockage chiffré ----------
  function load() {
    let raw;
    try {
      raw = fs.readFileSync(file);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      const state = emptyState();
      save(state);
      return state;
    }
    try {
      return { ...emptyState(), ...JSON.parse(decrypt(raw)) };
    } catch {
      // Fichier illisible (autre session Windows, copie abîmée) : on le garde de côté.
      fs.renameSync(file, `${file}.illisible`);
      const state = emptyState();
      save(state);
      return state;
    }
  }

  function save(state) {
    fs.mkdirSync(dir, { recursive: true });
    const temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, encrypt(JSON.stringify(state)), { mode: 0o600 });
    fs.renameSync(temp, file);
  }

  const activeAccount = (state) => state.accounts.find((a) => a.clientId === state.activeId);

  function status() {
    const state = load();
    const active = activeAccount(state);
    const connected = Boolean(active?.refreshToken || active?.accessToken);
    return {
      chatgpt: {
        connected,
        planEnabled: connected && active.scopes.includes(PLAN_SCOPE),
        email: connected ? active.email : '',
        accounts: state.accounts.map((a) => ({ clientId: a.clientId, email: a.email, active: a.clientId === state.activeId, signedIn: Boolean(a.refreshToken || a.accessToken) })),
        welcomePending: connected && active.scopes.includes(PLAN_SCOPE) && !state.welcomeSeen,
      },
      keys: { openai: Boolean(state.keys.openai), gemini: Boolean(state.keys.gemini) },
    };
  }

  // ---------- requêtes ----------
  async function request(url, init = {}, provider = 'chatgpt', ms = 20000) {
    try {
      return await fetch(url, { ...init, signal: init.signal || AbortSignal.timeout(ms) });
    } catch (error) {
      if (init.signal?.aborted) throw error;
      if (provider === 'ollama') throw new AiError('network', 'Ollama ne répond pas : vérifie qu’il est lancé et que son adresse est bonne.');
      if (provider === 'local') throw new AiError('failed', 'L’IA locale s’est arrêtée. Repose ta question : elle redémarrera.');
      throw new AiError('network', `Impossible de joindre ${PROVIDER_NAMES[provider]} : vérifie ta connexion internet.`);
    }
  }

  async function httpError(res, provider) {
    const body = await res.json().catch(() => null);
    const error = body?.error;
    const code = (typeof error === 'string' ? error : error?.code || error?.status) || '';
    const detail = String(error?.message || body?.error_description || body?.detail || '').slice(0, 220);
    const id = res.headers.get('x-request-id');
    return streamError(provider, code, res.status, detail, id);
  }

  function streamError(provider, code, status, detail = '', requestId = '') {
    const name = PROVIDER_NAMES[provider];
    const suffix = [detail, code && `code ${code}`, status && `HTTP ${status}`, requestId && `requête ${requestId}`].filter(Boolean).join(' · ');
    const fail = (kind, message) => new AiError(kind, suffix ? `${message}\n(${suffix})` : message);
    if (code === 'subscription_sharing_usage_limit_exceeded') return fail('usage_limit', 'Limite d’utilisation atteinte pour ton abonnement ChatGPT ou pour DODEX.');
    if (code === 'subscription_sharing_user_not_eligible') return fail('not_eligible', 'Ce compte ChatGPT ne permet pas d’utiliser son abonnement dans une autre application.');
    if (code === 'subscription_sharing_usage_unavailable' || code === 'subscription_sharing_user_unavailable') return fail('unavailable', 'ChatGPT ne peut pas vérifier ton abonnement pour le moment. Réessaie dans un instant.');
    if (code === 'subscription_sharing_unsupported_capability') return fail('model', 'Ce modèle n’est pas utilisable ici : choisis-en un autre.');
    if (provider === 'gemini' && /API key|API_KEY/i.test(detail)) return fail('auth', 'Clé API Gemini refusée.');
    if (status === 401) return fail('auth', provider === 'chatgpt' ? 'La connexion ChatGPT n’est plus valide : reconnecte-toi.' : `Clé API ${name} refusée.`);
    if (status === 403) return fail('forbidden', `${name} refuse cette demande (compte, pays ou droits).`);
    if (status === 404) return fail('model', 'Modèle introuvable : choisis-en un autre dans les réglages de l’Oracle.');
    if (status === 429) return fail('quota', `Quota ou limite de débit atteint chez ${name}.`);
    if (status >= 500) return fail('unavailable', `${name} est momentanément indisponible. Réessaie dans un instant.`);
    return fail('failed', `${name} n’a pas pu répondre.`);
  }

  async function getDiscovery() {
    if (discovery) return discovery;
    const res = await request(urls.discovery);
    if (!res.ok) throw await httpError(res, 'chatgpt');
    discovery = await res.json();
    return discovery;
  }

  const postForm = (url, fields) => request(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields).toString() });

  async function verifyIdToken(idToken, clientId, nonce) {
    const config = await getDiscovery();
    const invalid = () => new AiError('failed', 'La réponse de connexion n’a pas pu être vérifiée.');
    const [head, payload, signature] = String(idToken || '').split('.');
    if (!signature) throw invalid();
    const header = JSON.parse(Buffer.from(head, 'base64url'));
    const claims = JSON.parse(Buffer.from(payload, 'base64url'));
    const res = await request(config.jwks_uri);
    if (!res.ok) throw await httpError(res, 'chatgpt');
    const jwk = (await res.json()).keys?.find((key) => key.kid === header.kid && key.kty === 'RSA');
    if (header.alg !== 'RS256' || !jwk) throw invalid();
    const ok = crypto.verify('RSA-SHA256', Buffer.from(`${head}.${payload}`), crypto.createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(signature, 'base64url'));
    const audiences = [].concat(claims.aud);
    if (!ok || claims.iss !== config.issuer || !audiences.includes(clientId) || !(claims.exp * 1000 > now() - 60000) || claims.nonce !== nonce || !claims.sub) throw invalid();
    return claims;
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

  async function signIn({ another = false, clientId = '', consent = false } = {}) {
    cancelSignIn();
    const config = await getDiscovery();
    const state = load();
    const account = another ? undefined : state.accounts.find((a) => a.clientId === clientId) || activeAccount(state) || state.accounts[0];
    const attempt = { state: randomToken(), nonce: randomToken(), verifier: randomToken() };

    let finish;
    const callback = new Promise((resolve, reject) => {
      finish = { resolve, reject };
    });
    callback.catch(() => {});
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      const page = (status, text) => {
        res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' });
        res.end(`<!doctype html><meta charset="utf-8"><title>DODEX</title><body style="font:16px system-ui;background:#0b0c12;color:#eee;padding:48px">${text}`);
      };
      if (url.pathname !== '/auth/callback') return page(404, 'Page inconnue.');
      if (url.searchParams.get('state') !== attempt.state) return page(400, 'Cette tentative de connexion n’est plus valide.');
      const issuer = url.searchParams.get('iss');
      const code = url.searchParams.get('code');
      if (issuer && issuer !== config.issuer) return page(400, 'Réponse inattendue.');
      if (url.searchParams.get('error') || !code) {
        page(200, 'Connexion non autorisée. Tu peux fermer cet onglet et revenir dans DODEX.');
        return finish.reject(new AiError('denied', 'Tu n’as pas autorisé la connexion.'));
      }
      page(200, 'Connexion reçue. Tu peux fermer cet onglet et revenir dans DODEX.');
      finish.resolve({ code, clientId: url.searchParams.get('client_id') || '' });
    });

    const timer = setTimeout(() => finish.reject(new AiError('timeout', 'La connexion a expiré : relance-la.')), signInMs);
    pending = finish.reject;
    try {
      const port = await listen(server, callbackPort);
      const redirect = `http://127.0.0.1:${port}/auth/callback`;
      const authorize = new URL(config.authorization_endpoint);
      const params = {
        client_id: account?.clientId || 'dynamic_agent_client',
        ext_agent_host_id: state.hostId,
        response_type: 'code',
        redirect_uri: redirect,
        scope: SCOPES,
        resource: urls.api,
        state: attempt.state,
        nonce: attempt.nonce,
        code_challenge_method: 'S256',
        code_challenge: b64url(crypto.createHash('sha256').update(attempt.verifier).digest()),
      };
      if (!account) params.agent_name_hint = 'DODEX';
      if (account?.idToken) params.id_token_hint = account.idToken;
      if (account?.email) params.login_hint = account.email;
      if (consent) params.prompt = 'consent';
      for (const [key, value] of Object.entries(params)) authorize.searchParams.set(key, value);
      await openBrowser(authorize.toString());

      const result = await callback;
      const issued = result.clientId || account?.clientId || '';
      if (!issued || issued === 'dynamic_agent_client' || (account && result.clientId && result.clientId !== account.clientId)) {
        throw new AiError('failed', 'La connexion est incomplète : relance-la.');
      }
      const res = await postForm(config.token_endpoint, {
        grant_type: 'authorization_code',
        client_id: issued,
        code: result.code,
        code_verifier: attempt.verifier,
        redirect_uri: redirect,
        resource: urls.api,
      });
      if (!res.ok) throw await httpError(res, 'chatgpt');
      const tokens = await res.json();
      const claims = await verifyIdToken(tokens.id_token, issued, attempt.nonce);
      if (account?.sub && account.sub !== claims.sub) {
        throw new AiError('failed', 'Ce n’est pas le même compte ChatGPT : choisis « Utiliser un autre compte ».');
      }
      const latest = load();
      const record = {
        clientId: issued,
        sub: claims.sub,
        email: claims.email || account?.email || '',
        idToken: tokens.id_token,
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token || '',
        expiresAt: now() + Number(tokens.expires_in || 3600) * 1000,
        scopes: String(tokens.scope || '').split(' ').filter(Boolean),
      };
      latest.accounts = [...latest.accounts.filter((a) => a.clientId !== issued), record];
      latest.activeId = issued;
      save(latest);
      return status();
    } finally {
      clearTimeout(timer);
      pending = pending === finish.reject ? null : pending;
      server.close();
      server.closeAllConnections?.();
    }
  }

  const clearTokens = (account) => Object.assign(account, { idToken: '', accessToken: '', refreshToken: '', expiresAt: 0, scopes: [] });

  async function signOut() {
    const state = load();
    const account = activeAccount(state);
    let revoked = !account?.refreshToken;
    if (account?.refreshToken) {
      for (let attempt = 0; attempt < 2 && !revoked; attempt += 1) {
        try {
          const config = await getDiscovery();
          const res = await postForm(config.revocation_endpoint, { token: account.refreshToken, token_type_hint: 'refresh_token', client_id: account.clientId });
          revoked = res.ok;
        } catch {
          // réseau coupé : on efface quand même les jetons de ce PC
        }
      }
    }
    if (account) {
      const latest = load();
      const target = latest.accounts.find((a) => a.clientId === account.clientId);
      if (target) clearTokens(target);
      save(latest);
    }
    return { revoked, status: status() };
  }

  function useAccount(clientId) {
    const state = load();
    if (state.accounts.some((a) => a.clientId === clientId)) {
      state.activeId = clientId;
      save(state);
    }
    return status();
  }

  async function refresh(used) {
    const state = load();
    const account = activeAccount(state);
    // Une autre fenêtre DODEX a pu renouveler le jeton entre-temps.
    if (account?.accessToken && account.accessToken !== used && account.expiresAt - 60000 > now()) return account.accessToken;
    if (!account?.refreshToken) throw new AiError('signin', 'Connecte ton compte ChatGPT dans les réglages de l’Oracle.');
    const config = await getDiscovery();
    const res = await postForm(config.token_endpoint, { grant_type: 'refresh_token', client_id: account.clientId, refresh_token: account.refreshToken, resource: urls.api });
    if (!res.ok) {
      const body = await res.clone().json().catch(() => null);
      const code = typeof body?.error === 'string' ? body.error : body?.error?.code;
      if (!DEAD_REFRESH.includes(code)) throw await httpError(res, 'chatgpt');
      const latest = load();
      const current = latest.accounts.find((a) => a.clientId === account.clientId);
      if (current?.refreshToken && current.refreshToken !== account.refreshToken) return current.accessToken;
      if (current) clearTokens(current);
      save(latest);
      throw new AiError('signin', 'La connexion ChatGPT a expiré : reconnecte-toi.');
    }
    const tokens = await res.json();
    const latest = load();
    const target = latest.accounts.find((a) => a.clientId === account.clientId);
    if (!target?.refreshToken) throw new AiError('signin', 'La connexion ChatGPT a été fermée.');
    Object.assign(target, {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token || target.refreshToken,
      idToken: tokens.id_token || target.idToken,
      expiresAt: now() + Number(tokens.expires_in || 3600) * 1000,
      scopes: tokens.scope ? tokens.scope.split(' ') : target.scopes,
    });
    save(latest);
    return target.accessToken;
  }

  async function accessToken(stale = '') {
    const account = activeAccount(load());
    if (!account || !(account.accessToken || account.refreshToken)) throw new AiError('signin', 'Connecte ton compte ChatGPT dans les réglages de l’Oracle.');
    if (!account.scopes.includes(PLAN_SCOPE)) throw new AiError('plan_disabled', 'Ton compte est connecté, mais l’utilisation de l’abonnement n’est pas autorisée. Autorise-la dans les réglages de l’Oracle.');
    if (account.accessToken && account.accessToken !== stale && account.expiresAt - 60000 > now()) return account.accessToken;
    refreshing ||= refresh(stale || account.accessToken).finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  function setKey(provider, key) {
    if (provider !== 'openai' && provider !== 'gemini') return status();
    const state = load();
    const value = String(key || '').trim();
    if (value) state.keys[provider] = value;
    else delete state.keys[provider];
    save(state);
    return status();
  }

  function apiKey(provider) {
    const key = load().keys[provider];
    if (!key) throw new AiError('nokey', `Aucune clé API ${PROVIDER_NAMES[provider]} enregistrée : ajoute-la dans les réglages de l’Oracle.`);
    return key;
  }

  function ollamaBase(value) {
    const url = new URL(value || 'http://localhost:11434');
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new AiError('failed', 'Adresse Ollama invalide.');
    return url.toString().replace(/\/$/, '');
  }

  /** Lance une requête authentifiée ; avec ChatGPT, un 401 déclenche un seul renouvellement. */
  async function authorized(provider, url, init, ms) {
    if (provider === 'chatgpt') {
      const token = await accessToken();
      const send = (value) => request(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${value}` } }, provider, ms);
      const res = await send(token);
      return res.status === 401 ? send(await accessToken(token)) : res;
    }
    const auth = provider === 'openai' ? { Authorization: `Bearer ${apiKey(provider)}` } : provider === 'gemini' ? { 'x-goog-api-key': apiKey(provider) } : {};
    return request(url, { ...init, headers: { ...init.headers, ...auth } }, provider, ms);
  }

  // ---------- modèles ----------
  async function listModels({ provider, ollamaUrl } = {}) {
    if (!PROVIDER_NAMES[provider]) throw new AiError('failed', 'Fournisseur inconnu.');
    const url = provider === 'gemini' ? `${urls.gemini}/models?pageSize=200` : provider === 'ollama' ? `${ollamaBase(ollamaUrl)}/api/tags` : `${urls.api}/models`;
    const res = await authorized(provider, url, { headers: {} });
    if (!res.ok) throw await httpError(res, provider);
    const body = await res.json();
    if (provider === 'chatgpt') return (body.models || []).filter((m) => m.visibility === 'list').map((m) => ({ id: m.slug, label: m.display_name || m.slug }));
    if (provider === 'ollama') return (body.models || []).map((m) => ({ id: m.name, label: m.name }));
    if (provider === 'gemini') {
      return (body.models || [])
        .filter((m) => m.supportedGenerationMethods?.includes('generateContent') && !/embedding|tts|image|aqa/i.test(m.name))
        .map((m) => ({ id: m.name.replace(/^models\//, ''), label: m.displayName || m.name }));
    }
    return (body.data || [])
      .map((m) => m.id)
      .filter((id) => /^(gpt-|o\d|chatgpt-)/.test(id) && !/audio|realtime|image|tts|transcribe|search|embedding|moderation|instruct|codex/.test(id))
      .sort()
      .map((id) => ({ id, label: id }));
  }

  // ---------- conversation ----------
  function chatRequest({ provider, model, instructions, messages, ollamaUrl, server }) {
    const json = (url, body) => ({ url, init: { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } });
    const chatMessages = [{ role: 'system', content: instructions }, ...messages];
    if (provider === 'local') {
      const { url, init } = json(`${server.base}/v1/chat/completions`, { messages: chatMessages, stream: true, max_tokens: 900, temperature: 0.2, chat_template_kwargs: { enable_thinking: false } });
      return { url, init: { ...init, headers: { ...init.headers, Authorization: `Bearer ${server.key}` } } };
    }
    if (provider === 'chatgpt') return json(`${urls.api}/responses`, { model, instructions, input: messages, store: false, stream: true });
    if (provider === 'openai') return json(`${urls.api}/chat/completions`, { model, messages: chatMessages, stream: true });
    if (provider === 'ollama') return json(`${ollamaBase(ollamaUrl)}/api/chat`, { model, messages: chatMessages, stream: true });
    return json(`${urls.gemini}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
      systemInstruction: { parts: [{ text: instructions }] },
      contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
    });
  }

  /** Lit un événement du flux. Retourne { text } et/ou { done }. */
  function readEvent(provider, line) {
    if (provider !== 'ollama' && !line.startsWith('data:')) return {};
    const data = provider === 'ollama' ? line : line.slice(5).trim();
    if (data === '[DONE]') return { done: true };
    let event;
    try {
      event = JSON.parse(data);
    } catch {
      return {};
    }
    if (provider === 'chatgpt') {
      if (event.type === 'response.output_text.delta') return { text: event.delta };
      if (event.type === 'response.completed') return { done: true };
      if (event.type === 'response.failed') throw streamError(provider, event.response?.error?.code, 0, event.response?.error?.message);
      if (event.type === 'response.incomplete') throw new AiError('incomplete', 'La réponse a été coupée avant la fin.');
      if (event.type === 'error') throw streamError(provider, event.code || event.error?.code, 0, event.message || event.error?.message);
      return {};
    }
    if (event.error) throw streamError(provider, event.error.code, 0, event.error.message || String(event.error));
    if (provider === 'openai' || provider === 'local') return { text: event.choices?.[0]?.delta?.content || '', done: Boolean(event.choices?.[0]?.finish_reason) };
    if (provider === 'ollama') return { text: event.message?.content || '', done: Boolean(event.done) };
    const candidate = event.candidates?.[0];
    return { text: candidate?.content?.parts?.map((p) => p.text || '').join('') || '', done: Boolean(candidate?.finishReason) };
  }

  async function chat(input, options = {}) {
    if (input?.provider !== 'local') return converse(input, options);
    if (!localAi) throw new AiError('unavailable', 'L’IA locale n’est pas disponible.');
    return localAi.use((server) => converse({ ...input, model: localAi.status().model, server }, options), options.signal);
  }

  async function converse(input, { signal, onDelta } = {}) {
    const { provider, model } = input || {};
    if (!PROVIDER_NAMES[provider]) throw new AiError('failed', 'Fournisseur inconnu.');
    if (!model) throw new AiError('model', 'Choisis un modèle dans les réglages de l’Oracle.');
    const messages = (input.messages || []).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content) }));
    const controller = new AbortController();
    const wait = provider === 'ollama' || provider === 'local' ? idleMs * 3 : idleMs;
    let timedOut = false;
    let timer;
    const alive = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, wait);
    };
    const stop = () => controller.abort();
    signal?.addEventListener('abort', stop);
    if (signal?.aborted) stop();
    alive();
    let text = '';
    try {
      const { url, init } = chatRequest({ ...input, messages });
      const res = await authorized(provider, url, { ...init, signal: controller.signal });
      if (!res.ok) throw await httpError(res, provider);
      const reader = res.body.getReader();
      controller.signal.addEventListener('abort', () => reader.cancel().catch(() => {}));
      const decoder = new TextDecoder();
      let buffer = '';
      let done = false;
      while (!done) {
        const chunk = await reader.read();
        if (controller.signal.aborted) throw new Error('aborted');
        alive();
        buffer += chunk.done ? `${decoder.decode()}\n` : decoder.decode(chunk.value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();
        for (const line of lines) {
          const event = readEvent(provider, line.trim());
          if (event.text) {
            text += event.text;
            onDelta?.(event.text);
          }
          if (event.done) done = true;
        }
        if (chunk.done) break;
      }
      reader.cancel().catch(() => {});
      if (!done) throw new AiError('incomplete', 'La réponse a été coupée avant la fin.');
      return { text, model };
    } catch (error) {
      let failure = error;
      if (timedOut) failure = new AiError('timeout', `${PROVIDER_NAMES[provider]} ne répond plus. Réessaie.`);
      else if (signal?.aborted) failure = new AiError('cancelled', 'Réponse arrêtée.');
      else if (!(error instanceof AiError)) failure = new AiError('network', 'La connexion a été interrompue pendant la réponse.');
      failure.partial = text;
      throw failure;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
    }
  }

  function ackWelcome() {
    const state = load();
    state.welcomeSeen = true;
    save(state);
    return status();
  }

  return { status, signIn, cancelSignIn, signOut, useAccount, setKey, listModels, chat, ackWelcome };
}

function registerAiIpc({ ipcMain, bridge, localAi, isTrusted, around = (run) => run() }) {
  const chats = new Map();
  const handle = (name, run) =>
    ipcMain.handle(`ai:${name}`, async (event, payload) => {
      if (!isTrusted(event)) return { ok: false, code: 'failed', error: 'Demande refusée.' };
      try {
        return { ok: true, data: await run(payload, event) };
      } catch (error) {
        const known = error instanceof AiError;
        return { ok: false, code: known ? error.code : 'failed', error: known ? error.message : 'Une erreur inattendue est survenue.', partial: error.partial || '' };
      }
    });
  handle('status', () => bridge.status());
  handle('sign-in', (payload) => around(() => bridge.signIn(payload || {})));
  handle('cancel-sign-in', () => bridge.cancelSignIn());
  handle('sign-out', () => bridge.signOut());
  handle('use-account', (clientId) => bridge.useAccount(clientId));
  handle('ack-welcome', () => bridge.ackWelcome());
  handle('set-key', (payload) => bridge.setKey(payload?.provider, payload?.key));
  handle('models', (payload) => bridge.listModels(payload));
  handle('local-status', () => localAi.status());
  handle('local-install', () => localAi.start());
  handle('local-cancel', () => localAi.cancel());
  handle('local-remove', () => localAi.remove());
  handle('chat', async (payload, event) => {
    const id = String(payload?.requestId || '');
    const controller = new AbortController();
    chats.set(id, controller);
    try {
      return await bridge.chat(payload, {
        signal: controller.signal,
        onDelta: (text) => !event.sender.isDestroyed() && event.sender.send('ai:delta', { requestId: id, text }),
      });
    } finally {
      chats.delete(id);
    }
  });
  handle('cancel', (requestId) => chats.get(String(requestId))?.abort());
}

module.exports = { createAiBridge, registerAiIpc, AiError };
