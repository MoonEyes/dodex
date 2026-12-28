const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAccountBridge } = require('../electron/account-bridge.cjs');

const URL_BASE = 'https://test.supabase.co';
const encrypt = (text) => Buffer.from(text).map((b) => b ^ 90);
const decrypt = (buffer) => Buffer.from(buffer).map((b) => b ^ 90).toString();

/** Imite Supabase Auth : code lié au défi PKCE, jeton de rafraîchissement à usage unique. */
function setup(t, options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dodex-compte-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const s = { calls: [], challenge: '', opened: '', n: 0, refresh: '', access: '', clock: 1_000_000, rpc: () => Response.json(null) };
  const tokens = () => {
    s.n += 1;
    s.access = `acces-${s.n}`;
    s.refresh = `rafraichir-${s.n}`;
    return Response.json({ access_token: s.access, refresh_token: s.refresh, expires_in: 3600, user: { id: 'u1', user_metadata: { full_name: 'moon', custom_claims: { global_name: 'Moon' } } } });
  };
  const bridge = createAccountBridge({
    dir, encrypt, decrypt, callbackPort: 0, now: () => s.clock,
    config: { supabaseUrl: `${URL_BASE}/`, publishableKey: 'cle-publique' },
    fetch: async (url, init) => {
      const route = url.slice(URL_BASE.length);
      const body = JSON.parse(init.body);
      s.calls.push({ route, body, headers: init.headers });
      if (route.endsWith('grant_type=pkce')) {
        const ok = crypto.createHash('sha256').update(body.code_verifier).digest('base64url') === s.challenge && body.auth_code === 'bon-code';
        return ok ? tokens() : Response.json({ error_code: 'bad_code_verifier' }, { status: 400 });
      }
      if (route.endsWith('grant_type=refresh_token')) {
        await new Promise((r) => setTimeout(r, 10));
        return body.refresh_token === s.refresh ? tokens() : Response.json({ error_code: 'refresh_token_already_used' }, { status: 400 });
      }
      if (route.startsWith('/auth/v1/logout')) return new Response(null, { status: 204 });
      if (init.headers.Authorization !== `Bearer ${s.access}`) return Response.json({ code: 'PGRST301' }, { status: 401 });
      return s.rpc(route, body);
    },
    openBrowser: async (url) => {
      s.opened = new URL(url);
      s.challenge = s.opened.searchParams.get('code_challenge');
      const back = s.opened.searchParams.get('redirect_to');
      setTimeout(() => fetch(back + (options.answer ?? '?code=bon-code')).catch(() => {}), 5);
    },
    ...options.bridge,
  });
  return { s, bridge, dir };
}

test('compte : connexion Discord, puis session chiffrée sur le disque', async (t) => {
  const { s, bridge, dir } = setup(t);
  assert.deepEqual(await bridge.signIn(), { configured: true, connected: true, userId: 'u1', name: 'Moon' });
  assert.equal(s.opened.pathname, '/auth/v1/authorize');
  assert.equal(s.opened.searchParams.get('provider'), 'discord');
  assert.match(s.opened.searchParams.get('redirect_to'), /^http:\/\/127\.0\.0\.1:\d+\/auth\/callback$/);
  assert.ok(!s.opened.href.includes(s.calls[0].body.code_verifier), 'le secret PKCE ne passe pas par le navigateur');
  assert.ok(!JSON.stringify(bridge.status()).includes('acces-'), 'la page ne voit pas les jetons');
  assert.ok(!fs.readFileSync(path.join(dir, 'account.bin')).toString().includes('rafraichir-1'));
});

test('compte : un refus ou un mauvais code ne connecte pas', async (t) => {
  const refused = setup(t, { answer: '?error=access_denied' });
  await assert.rejects(refused.bridge.signIn(), { code: 'denied' });
  const forged = setup(t, { answer: '?code=code-d-un-autre' });
  await assert.rejects(forged.bridge.signIn(), { code: 'unavailable' });
  assert.equal(forged.bridge.status().connected, false);
});

test('compte : annuler ou attendre trop longtemps termine la connexion', async (t) => {
  const open = { openBrowser: async () => {} };
  const a = setup(t, { bridge: open });
  const attempt = a.bridge.signIn();
  setTimeout(a.bridge.cancelSignIn, 20);
  await assert.rejects(attempt, { code: 'cancelled' });
  await assert.rejects(setup(t, { bridge: { ...open, signInMs: 20 } }).bridge.signIn(), { code: 'timeout' });
});

test('compte : un seul renouvellement pour plusieurs demandes', async (t) => {
  const { s, bridge } = setup(t);
  await bridge.signIn();
  s.clock += 3600_000;
  await Promise.all([bridge.load(null), bridge.load('r1'), bridge.store({ data: {}, expected: null })]);
  assert.equal(s.calls.filter((c) => c.route.includes('refresh_token')).length, 1);
  assert.equal(bridge.status().connected, true);
});

test('compte : jeton refusé renouvelé une fois, session morte effacée', async (t) => {
  const { s, bridge } = setup(t);
  await bridge.signIn();
  s.access = 'revoque';
  await bridge.load(null);
  assert.equal(s.n, 2);
  s.access = 'revoque';
  s.refresh = 'plus-valable';
  await assert.rejects(bridge.load(null), { code: 'signin' });
  assert.equal(bridge.status().connected, false);
});

test('compte : se déconnecter pendant un renouvellement ne rouvre pas la session', async (t) => {
  const { s, bridge } = setup(t);
  await bridge.signIn();
  s.clock += 3600_000;
  const loading = bridge.load(null);
  await bridge.signOut();
  await assert.rejects(loading, { code: 'signin' });
  assert.equal(bridge.status().connected, false);
});

test('compte : panne réseau garde la session, suppression l’efface', async (t) => {
  const { s, bridge } = setup(t);
  await bridge.signIn();
  s.rpc = () => { throw new Error('coupé'); };
  await assert.rejects(bridge.load(null), { code: 'network' });
  assert.equal(bridge.status().connected, true);
  await assert.rejects(bridge.deleteAccount(), { code: 'network' });
  assert.equal(bridge.status().connected, true, 'le compte existe encore');
  s.rpc = () => new Response(null, { status: 204 });
  assert.equal((await bridge.deleteAccount()).connected, false);
  assert.ok(s.calls.at(-1).route.endsWith('/dodex_account_delete'));
});

test('compte : caché tant que le projet n’est pas renseigné', async (t) => {
  const { bridge } = setup(t, { bridge: { config: { supabaseUrl: '', publishableKey: '' } } });
  assert.equal(bridge.status().configured, false);
  await assert.rejects(bridge.signIn(), { code: 'failed' });
});

test('compte : la configuration publiée ne contient pas de clé secrète', () => {
  const { publishableKey: key } = require('../electron/account-config.json');
  assert.ok(!key.startsWith('sb_secret_'));
  const claims = key.split('.')[1];
  if (claims) assert.equal(JSON.parse(Buffer.from(claims, 'base64url')).role, 'anon');
});
