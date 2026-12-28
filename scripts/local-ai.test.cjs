const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { spawn } = require('child_process');
const esbuild = require('esbuild');
const { createLocalAi } = require('../electron/local-ai.cjs');
const { createAiBridge } = require('../electron/ai-bridge.cjs');

const hash = (b) => crypto.createHash('sha256').update(b).digest('hex');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Faux llama-server : mêmes adresses et même clé que le vrai. */
const ENGINE = `
const http = require('http');
const arg = (n) => process.argv[process.argv.indexOf(n) + 1];
if (process.env.FAKE_NO_GPU && !process.argv.includes('--device')) process.exit(1);
let loaded = false; setTimeout(() => { loaded = true; }, 150);
http.createServer(async (req, res) => {
  if (req.url === '/health') return res.writeHead(loaded ? 200 : 503).end();
  if (req.headers.authorization !== 'Bearer ' + process.env.LLAMA_API_KEY) return res.writeHead(401).end('{}');
  let body = ''; for await (const c of req) body += c;
  const question = JSON.parse(body).messages.at(-1).content;
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  for (const t of ['Réponse à ', question]) res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: t }, finish_reason: null }] }) + '\\n\\n');
  if (question === 'longue') return;
  res.end('data: ' + JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] }) + '\\n\\ndata: [DONE]\\n\\n');
}).listen(Number(arg('--port')), arg('--host'));
`;

async function setup(t, options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dodex-ia-'));
  const engine = Buffer.from('zip'.repeat(100));
  const model = crypto.randomBytes(300000);
  const web = { cutAt: 0, ranges: [], corrupt: false };
  const server = http.createServer((req, res) => {
    const file = req.url === '/engine' ? engine : model;
    const from = Number(/bytes=(\d+)-/.exec(req.headers.range || '')?.[1] || 0);
    if (req.url === '/model') web.ranges.push(from);
    res.writeHead(from ? 206 : 200, { 'Content-Length': file.length - from });
    if (req.url === '/model' && web.corrupt) return res.end(Buffer.alloc(file.length - from));
    if (req.url === '/model' && web.cutAt) { res.write(file.subarray(from, web.cutAt)); web.cutAt = 0; return setTimeout(() => res.destroy(), 80); }
    return res.end(file.subarray(from));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const children = [];
  const ai = createLocalAi({
    dir,
    fetch,
    catalog: {
      engine: { version: 'v1', url: `${base}/engine`, size: engine.length, sha256: hash(engine) },
      model: { name: 'Faux modèle', file: 'faux.gguf', url: `${base}/model`, size: model.length, sha256: hash(model) },
    },
    extract: async (_zip, target) => fs.writeFileSync(path.join(target, 'llama-server.exe'), ENGINE),
    spawn: (exe, args, opts) => {
      const child = spawn(process.execPath, ['-e', fs.readFileSync(exe, 'utf8'), '--', ...args], { ...opts, env: { ...opts.env, ...options.env } });
      children.push({ child, args });
      return child;
    },
    ...options.ai,
  });
  t.after(async () => { await ai.stop(); server.close(); server.closeAllConnections(); fs.rmSync(dir, { recursive: true, force: true }); });
  const install = async () => { ai.start(); while (ai.status().progress) await wait(10); return ai.status(); };
  const bridge = createAiBridge({ dir, localAi: ai, fetch, encrypt: Buffer.from, decrypt: String, openBrowser() {} });
  return { dir, ai, web, install, children, bridge };
}

const ask = (bridge, content, options) => bridge.chat({ provider: 'local', instructions: 'i', messages: [{ role: 'user', content }] }, options);

test('installation coupée puis reprise au même endroit, et suppression', { skip: process.platform !== 'win32' }, async (t) => {
  const { dir, ai, web, install } = await setup(t);
  web.cutAt = 100000;
  const cut = await install();
  assert.equal(cut.installed, false);
  assert.match(cut.error, /reprendra/);
  assert.equal(cut.paused, true);
  // Selon la charge du PC, tout n'est pas arrivé avant la coupure.
  const received = fs.statSync(path.join(dir, 'faux.gguf.part')).size;
  assert.ok(received > 0 && received <= 100000);
  const done = await install();
  assert.equal(done.error, '');
  assert.equal(done.installed, true);
  assert.deepEqual(web.ranges, [0, received]);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['faux.gguf', 'moteur-v1']);
  assert.equal((await ai.remove()).installed, false);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('un fichier abîmé ou un disque plein ne s’installe jamais', { skip: process.platform !== 'win32' }, async (t) => {
  const bad = await setup(t);
  bad.web.corrupt = true;
  assert.match((await bad.install()).error, /abîmé/);
  assert.equal(bad.ai.status().installed, false);
  bad.web.corrupt = false;
  assert.equal((await bad.install()).installed, true);
  const full = await setup(t, { ai: { freeSpace: async () => 1000 } });
  assert.match((await full.install()).error, /Go libres/);
});

test('une question lance le moteur, qui s’éteint quand on ne lui parle plus', { skip: process.platform !== 'win32' }, async (t) => {
  const { ai, bridge, install, children } = await setup(t, { ai: { idleMs: 300 } });
  await assert.rejects(ask(bridge, 'salut'), { code: 'not_installed' });
  await install();
  let streamed = '';
  const [one, two] = await Promise.all([ask(bridge, 'un', { onDelta: (x) => { streamed += x; } }), ask(bridge, 'deux')]);
  assert.equal(one.text, 'Réponse à un');
  assert.equal(streamed, one.text);
  assert.equal(two.text, 'Réponse à deux');
  assert.equal(children.length, 1);
  assert.ok(children[0].args.includes('127.0.0.1'));
  assert.ok(!children[0].args.some((a) => /api-key/.test(a)));
  await wait(900);
  assert.equal(ai.status().running, false);
  assert.notEqual(children[0].child.exitCode ?? children[0].child.signalCode, null);
});

test('arrêt d’une réponse, sans carte graphique et moteur tué', { skip: process.platform !== 'win32' }, async (t) => {
  const { bridge, install, children } = await setup(t, { env: { FAKE_NO_GPU: '1' } });
  await install();
  const stop = new AbortController();
  await assert.rejects(ask(bridge, 'longue', { signal: stop.signal, onDelta: () => stop.abort() }), (e) => e.code === 'cancelled' && e.partial.startsWith('Réponse'));
  assert.deepEqual(children.map((c) => c.args.includes('none')), [false, true]);
  const dead = new Promise((r) => children[1].child.once('exit', r));
  children[1].child.kill();
  await dead;
  assert.equal((await ask(bridge, 'encore')).text, 'Réponse à encore');
});

test('une position absente des données n’est plus cliquable', () => {
  const { outputFiles } = esbuild.buildSync({ entryPoints: [path.join(__dirname, '../src/services/oracleKnowledge.ts')], bundle: true, write: false, format: 'cjs', platform: 'node', define: { 'import.meta.env': '{}' } });
  const module = { exports: {} };
  new Function('module', 'exports', 'require', outputFiles[0].text)(module, module.exports, require);
  const { markUnknownCoords } = module.exports;
  assert.equal(markUnknownCoords('Va en [-59,-89] puis [1, 2].', 'Entrée [-59, -89]'), 'Va en [-59,-89] puis 1 / 2 (position non vérifiée).');
});
