const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { createAiBridge } = require('../electron/ai-bridge.cjs');

const PLAN = 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct';
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** Faux OpenAI / Gemini / Ollama, avec de vraies signatures RS256. */
async function fakeServer() {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const fake = { calls: [], scope: PLAN, chat: 'ok', refreshError: '', badNonce: false, expiresIn: 3600, access: 0, refresh: 0, revoked: [] };
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const url = new URL(req.url, fake.base);
    fake.calls.push({ path: url.pathname, headers: req.headers, body });
    const json = (status, value) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(value));
    };
    const stream = (lines, type = 'text/event-stream') => {
      res.writeHead(200, { 'Content-Type': type });
      for (const line of lines) res.write(line);
      res.end();
    };
    const sse = (events) => stream(events.map((e) => `data: ${JSON.stringify(e)}\n\n`));
    if (url.pathname === '/config') {
      return json(200, { issuer: fake.base, authorization_endpoint: `${fake.base}/authorize`, token_endpoint: `${fake.base}/token`, revocation_endpoint: `${fake.base}/revoke`, jwks_uri: `${fake.base}/jwks` });
    }
    if (url.pathname === '/jwks') return json(200, { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1' }] });
    if (url.pathname === '/revoke') {
      fake.revoked.push(new URLSearchParams(body).get('token'));
      return json(200, {});
    }
    if (url.pathname === '/token') {
      const form = new URLSearchParams(body);
      const issue = (extra) => json(200, { access_token: `access-${++fake.access}`, refresh_token: `refresh-${++fake.refresh}`, expires_in: fake.expiresIn, scope: fake.scope, ...extra });
      if (form.get('grant_type') === 'refresh_token') {
        if (fake.refreshError) return json(400, { error: fake.refreshError });
        if (form.get('refresh_token') !== `refresh-${fake.refresh}`) return json(400, { error: 'refresh_token_reused' });
        return issue();
      }
      const challenge = crypto.createHash('sha256').update(form.get('code_verifier')).digest('base64url');
      assert.equal(challenge, fake.authorize.get('code_challenge'));
      assert.equal(form.get('redirect_uri'), fake.authorize.get('redirect_uri'));
      assert.equal(form.get('client_id'), 'oaiapp_test');
      const head = b64({ alg: 'RS256', kid: 'k1' });
      const claims = b64({ iss: fake.base, aud: 'oaiapp_test', sub: 'user-1', email: 'joueur@example.com', exp: Math.floor(Date.now() / 1000) + 600, nonce: fake.badNonce ? 'autre' : fake.authorize.get('nonce') });
      const signature = crypto.sign('RSA-SHA256', Buffer.from(`${head}.${claims}`), privateKey).toString('base64url');
      return issue({ id_token: `${head}.${claims}.${signature}` });
    }
    const bearer = req.headers.authorization || '';
    if (url.pathname === '/v1/models') {
      if (bearer.startsWith('Bearer sk-')) return json(200, { data: [{ id: 'gpt-b' }, { id: 'gpt-audio' }, { id: 'gpt-a' }, { id: 'dall-e' }] });
      return json(200, { models: [{ slug: 'gpt-x', display_name: 'GPT X', visibility: 'list' }, { slug: 'secret', visibility: 'hide' }] });
    }
    if (url.pathname === '/v1/responses') {
      if (bearer !== `Bearer access-${fake.access}`) return json(401, { detail: 'jeton périmé' });
      if (fake.chat === 'limit') return sse([{ type: 'response.output_text.delta', delta: 'Deb' }, { type: 'response.failed', response: { error: { code: 'subscription_sharing_usage_limit_exceeded' } } }]);
      if (fake.chat === 'cut') return sse([{ type: 'response.output_text.delta', delta: 'Deb' }]);
      if (fake.chat === 'hang') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        return res.write(`data: ${JSON.stringify({ type: 'response.output_text.delta', delta: 'Deb' })}\n\n`);
      }
      return sse([{ type: 'response.output_text.delta', delta: 'Bon' }, { type: 'response.output_text.delta', delta: 'jour é' }, { type: 'response.completed' }]);
    }
    if (url.pathname === '/v1/chat/completions') return stream(['data: {"choices":[{"delta":{"content":"Salut"}}]}\n\n', 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n', 'data: [DONE]\n\n']);
    if (url.pathname.endsWith(':streamGenerateContent')) return stream(['data: {"candidates":[{"content":{"parts":[{"text":"Gem"}]}}]}\r\n\r\n', 'data: {"candidates":[{"content":{"parts":[{"text":"ini"}]},"finishReason":"STOP"}]}\r\n\r\n']);
    if (url.pathname === '/g/models') return json(200, { models: [{ name: 'models/gemini-flash', displayName: 'Flash', supportedGenerationMethods: ['generateContent'] }, { name: 'models/embedding-1', supportedGenerationMethods: ['embedContent'] }] });
    if (url.pathname === '/api/chat') return stream(['{"message":{"content":"Lla"}}\n{"message":{"content":"ma"},', '"done":true}\n'], 'application/x-ndjson');
    if (url.pathname === '/api/tags') return json(200, { models: [{ name: 'llama' }] });
    return json(404, {});
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  fake.base = `http://127.0.0.1:${server.address().port}`;
  fake.close = () => {
    server.closeAllConnections();
    server.close();
  };
  return fake;
}

async function setup(t, options = {}) {
  const fake = await fakeServer();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dodex-ai-'));
  const key = crypto.randomBytes(32);
  const encrypt = (text) => {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), data]);
  };
  const decrypt = (buffer) => {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, buffer.subarray(0, 12));
    decipher.setAuthTag(buffer.subarray(12, 28));
    return Buffer.concat([decipher.update(buffer.subarray(28)), decipher.final()]).toString('utf8');
  };
  const browser = { mode: 'accept', opened: [] };
  const openBrowser = async (address) => {
    const params = new URL(address).searchParams;
    browser.opened.push(params);
    fake.authorize = params;
    const back = new URL(params.get('redirect_uri'));
    back.searchParams.set('state', params.get('state'));
    if (browser.mode === 'deny') back.searchParams.set('error', 'access_denied');
    else {
      back.searchParams.set('code', 'le-code');
      back.searchParams.set('client_id', 'oaiapp_test');
    }
    if (browser.mode === 'silent') return;
    if (browser.mode === 'stray') {
      const stray = new URL(back);
      stray.searchParams.set('state', 'faux');
      assert.equal((await fetch(stray)).status, 400);
    }
    const res = await fetch(back);
    await res.text();
  };
  const bridge = createAiBridge({
    dir, encrypt, decrypt, fetch, openBrowser, callbackPort: 0,
    endpoints: { discovery: `${fake.base}/config`, api: `${fake.base}/v1`, gemini: `${fake.base}/g` },
    ...options,
  });
  t.after(() => {
    fake.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return { fake, bridge, browser, dir };
}

const ask = { provider: 'chatgpt', model: 'gpt-x', instructions: 'Tu es l’Oracle.', messages: [{ role: 'user', content: 'Salut' }] };

test('connexion ChatGPT, jetons chiffrés, question en flux', async (t) => {
  const { fake, bridge, browser, dir } = await setup(t);
  browser.mode = 'stray';
  const status = await bridge.signIn();
  const first = browser.opened[0];
  assert.equal(first.get('client_id'), 'dynamic_agent_client');
  assert.equal(first.get('agent_name_hint'), 'DODEX');
  assert.match(first.get('ext_agent_host_id'), /^urn:uuid:/);
  assert.match(first.get('redirect_uri'), /^http:\/\/127\.0\.0\.1:\d+\/auth\/callback$/);
  assert.equal(first.get('scope'), PLAN);
  assert.equal(status.chatgpt.email, 'joueur@example.com');
  assert.equal(status.chatgpt.planEnabled, true);
  assert.equal(status.chatgpt.welcomePending, true);
  assert.equal(bridge.ackWelcome().chatgpt.welcomePending, false);
  const stored = fs.readFileSync(path.join(dir, 'ai-accounts.bin')).toString('latin1');
  assert.ok(!stored.includes('refresh-1') && !stored.includes('joueur@'));
  assert.ok(!JSON.stringify(status).includes('access-'));

  assert.deepEqual(await bridge.listModels({ provider: 'chatgpt' }), [{ id: 'gpt-x', label: 'GPT X' }]);
  const pieces = [];
  const answer = await bridge.chat(ask, { onDelta: (piece) => pieces.push(piece) });
  assert.equal(answer.text, 'Bonjour é');
  assert.deepEqual(pieces, ['Bon', 'jour é']);
  const sent = JSON.parse(fake.calls.findLast((c) => c.path === '/v1/responses').body);
  assert.equal(sent.store, false);
  assert.equal(sent.stream, true);
  assert.equal(sent.instructions, 'Tu es l’Oracle.');
  assert.ok(sent.input.every((item) => item.role !== 'system'));
});

test('jeton périmé : un seul renouvellement, même avec deux demandes', async (t) => {
  const { fake, bridge } = await setup(t);
  fake.expiresIn = 1;
  await bridge.signIn();
  fake.expiresIn = 3600;
  const [a, b] = await Promise.all([bridge.chat(ask), bridge.chat(ask)]);
  assert.equal(a.text, b.text);
  assert.equal(fake.refresh, 2);
  // Jeton refusé avant son expiration : on renouvelle et on rejoue une fois.
  fake.access += 1;
  assert.equal((await bridge.chat(ask)).text, 'Bonjour é');
  assert.equal(fake.refresh, 3);
});

test('échecs annoncés clairement', async (t) => {
  const { fake, bridge } = await setup(t, { idleMs: 300 });
  await assert.rejects(bridge.chat(ask), { code: 'signin' });
  await bridge.signIn();
  fake.chat = 'limit';
  await assert.rejects(bridge.chat(ask), { code: 'usage_limit', partial: 'Deb' });
  fake.chat = 'cut';
  await assert.rejects(bridge.chat(ask), { code: 'incomplete', partial: 'Deb' });
  fake.chat = 'hang';
  await assert.rejects(bridge.chat(ask), { code: 'timeout', partial: 'Deb' });
  const stop = new AbortController();
  await assert.rejects(bridge.chat(ask, { signal: stop.signal, onDelta: () => stop.abort() }), { code: 'cancelled' });
  await assert.rejects(bridge.chat({ ...ask, model: '' }), { code: 'model' });
});

test('refus, mauvais jeton d’identité et abonnement non autorisé', async (t) => {
  const { fake, bridge, browser } = await setup(t);
  browser.mode = 'deny';
  await assert.rejects(bridge.signIn(), { code: 'denied' });
  browser.mode = 'accept';
  fake.badNonce = true;
  await assert.rejects(bridge.signIn(), { code: 'failed' });
  assert.equal(bridge.status().chatgpt.connected, false);
  fake.badNonce = false;
  fake.scope = 'openid profile email';
  const status = await bridge.signIn();
  assert.equal(status.chatgpt.connected, true);
  assert.equal(status.chatgpt.planEnabled, false);
  await assert.rejects(bridge.chat(ask), { code: 'plan_disabled' });
  browser.mode = 'silent';
  const waiting = assert.rejects(bridge.signIn({ consent: true }), { code: 'cancelled' });
  setTimeout(() => bridge.cancelSignIn(), 200);
  await waiting;
  assert.equal(browser.opened.at(-1).get('prompt'), 'consent');
});

test('déconnexion, reconnexion au même compte, session expirée', async (t) => {
  const { fake, bridge, browser } = await setup(t);
  await bridge.signIn();
  const out = await bridge.signOut();
  assert.equal(out.revoked, true);
  assert.deepEqual(fake.revoked, ['refresh-1']);
  assert.equal(out.status.chatgpt.connected, false);
  await bridge.signIn();
  const again = browser.opened.at(-1);
  assert.equal(again.get('client_id'), 'oaiapp_test');
  assert.equal(again.get('agent_name_hint'), null);
  assert.equal(again.get('ext_agent_host_id'), browser.opened[0].get('ext_agent_host_id'));
  fake.access += 1;
  fake.refreshError = 'invalid_grant';
  await assert.rejects(bridge.chat(ask), { code: 'signin' });
  assert.equal(bridge.status().chatgpt.connected, false);
});

test('clés API, Gemini et Ollama', async (t) => {
  const { fake, bridge, dir } = await setup(t);
  await assert.rejects(bridge.chat({ ...ask, provider: 'openai' }), { code: 'nokey' });
  bridge.setKey('openai', ' sk-test-123 ');
  const status = bridge.setKey('gemini', 'gm-test');
  assert.deepEqual(status.keys, { openai: true, gemini: true });
  assert.ok(!JSON.stringify(status).includes('sk-test'));
  assert.ok(!fs.readFileSync(path.join(dir, 'ai-accounts.bin')).toString('latin1').includes('sk-test'));
  assert.equal((await bridge.chat({ ...ask, provider: 'openai' })).text, 'Salut');
  assert.equal(fake.calls.at(-1).headers.authorization, 'Bearer sk-test-123');
  assert.equal((await bridge.chat({ ...ask, provider: 'gemini' })).text, 'Gemini');
  assert.equal(fake.calls.at(-1).headers['x-goog-api-key'], 'gm-test');
  assert.equal((await bridge.chat({ ...ask, provider: 'ollama', ollamaUrl: fake.base })).text, 'Llama');
  assert.deepEqual((await bridge.listModels({ provider: 'openai' })).map((m) => m.id), ['gpt-a', 'gpt-b']);
  assert.deepEqual(await bridge.listModels({ provider: 'gemini' }), [{ id: 'gemini-flash', label: 'Flash' }]);
  assert.deepEqual(await bridge.listModels({ provider: 'ollama', ollamaUrl: fake.base }), [{ id: 'llama', label: 'llama' }]);
  await assert.rejects(bridge.listModels({ provider: 'ollama', ollamaUrl: 'file:///c:/' }), { code: 'failed' });
  bridge.setKey('openai', '');
  assert.equal(bridge.status().keys.openai, false);
});
