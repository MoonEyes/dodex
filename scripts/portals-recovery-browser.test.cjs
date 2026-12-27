// Vrai Chromium : le focus ne fait pas défiler la page, donc un second clic au
// même endroit n'atteint ni un autre bouton ni la confirmation.
// HappyDOM et les hooks simulés ne défilent pas et ne peuvent pas le voir.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const test = require('node:test');
const { buildSync } = require('esbuild');

const root = path.join(__dirname, '..');
const browser = [
  process.env.DODEX_CHROMIUM,
  '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
].find(p => p && fs.existsSync(p) && spawnSync(p, ['--version'], { encoding: 'utf8', timeout: 5000 }).status === 0);
const wait = ms => new Promise(r => setTimeout(r, ms));

test('portails : « Repartir » ne bouge pas et deux clics au même endroit ne détruisent rien',
  { skip: !browser && 'Chromium local non disponible', timeout: 60000 }, async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'dodex-portails-'));
  const page = path.join(temp, 'probe.html');
  let proc, ws, serial = 0, exited = false, stderr = '';
  const pending = new Map();
  const app = buildSync({
    stdin: { contents: `
      import React from 'react';
      import { createRoot } from 'react-dom/client';
      import { flushSync } from 'react-dom';
      import { PortalsWidget } from './src/components/PortalsWidget';
      localStorage.setItem('dodex_portals_dakal', '[]');
      window.others = 0;
      flushSync(() => createRoot(document.getElementById('root')).render(<>
        <button style={{ display: 'block', width: '100%', height: 1200 }} onClick={() => window.others++}>Autre bouton</button>
        <PortalsWidget server="Dakal" onTravel={() => {}} onOpenExternal={() => {}} />
        <div style={{ height: 1200 }} />
      </>));
      window.ready = true;
    `, resolveDir: root, loader: 'tsx' },
    write: false, bundle: true, platform: 'browser', format: 'iife',
    define: { 'process.env.NODE_ENV': '"production"' },
    loader: { '.png': 'empty', '.webp': 'empty', '.svg': 'empty', '.jpg': 'empty' },
  }).outputFiles[0].text;
  try {
    fs.writeFileSync(path.join(temp, 'probe.js'), app);
    fs.writeFileSync(page, '<!doctype html><meta charset="utf-8"><style>body{margin:0}</style><div id="root"></div><script src="probe.js"></script>');
    const profile = path.join(temp, 'profile');
    proc = spawn(browser, ['--headless=new', '--disable-gpu', '--no-sandbox', '--disable-background-networking',
      '--disable-component-update', '--disable-extensions', '--no-first-run', '--remote-debugging-port=0',
      '--remote-debugging-address=127.0.0.1', '--user-data-dir=' + profile, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    proc.stderr.on('data', d => { stderr = (stderr + d).slice(-3000); });
    proc.on('exit', () => { exited = true; });
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100 && !fs.existsSync(portFile) && !exited; i++) await wait(100);
    assert.ok(fs.existsSync(portFile), 'Chromium doit démarrer : ' + stderr);
    const port = Number(fs.readFileSync(portFile, 'utf8').split(/\r?\n/)[0]);
    const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }); });
    ws.addEventListener('message', event => {
      const message = JSON.parse(String(event.data)), entry = pending.get(message.id);
      if (!entry) return;
      pending.delete(message.id);
      message.error ? entry.reject(Error(message.error.message)) : entry.resolve(message.result);
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      pending.set(++serial, { resolve, reject });
      ws.send(JSON.stringify({ id: serial, method, params }));
    });
    const evaluate = async expression => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    const until = async (expression, label) => {
      for (let i = 0; i < 60; i++) { if (await evaluate(expression)) return; await wait(50); }
      assert.fail(label);
    };
    const click = async (x, y, clickCount = 1) => {
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount });
    };
    const button = label => `[...document.querySelectorAll('button')].find(b => b.textContent === ${JSON.stringify(label)})`;
    const top = `${button('Repartir des valeurs initiales')}.getBoundingClientRect().top`;
    const raw = `localStorage.getItem('dodex_portals_dakal')`;
    await send('Page.enable'); await send('Network.enable');
    await send('Network.setBlockedURLs', { urls: ['http://*/*', 'https://*/*'] });
    // Fenêtres des deux défauts relevés : haute, puis basses avec un bouton en partie masqué.
    for (const [width, height, hidden] of [[1280, 900, 0], [375, 320, 8], [1180, 220, 8]]) for (const delay of [30, 150, 1000]) {
      const label = `${width}×${height}, second clic après ${delay} ms`;
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await send('Page.navigate', { url: pathToFileURL(page).href + `?${width}-${delay}` });
      await until(`location.search === '?${width}-${delay}' && window.ready === true && !!${button('Repartir des valeurs initiales')}`, 'montage ' + label);
      // Placer le bas du bouton au bas de la fenêtre : le pire cas pour un focus qui défile.
      await evaluate(`(() => { const r = ${button('Repartir des valeurs initiales')}.getBoundingClientRect(); window.scrollBy(0, r.bottom - innerHeight - ${hidden}); return true; })()`);
      await wait(50);
      const before = await evaluate(top);
      const [x, y] = await evaluate(`(() => { const r = ${button('Repartir des valeurs initiales')}.getBoundingClientRect(); return [r.left + r.width / 2, r.top + 4]; })()`);
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await click(x, y);
      await until(`!!${button('Annuler')}`, 'confirmation ouverte ' + label);
      assert.equal(await evaluate(`document.activeElement === ${button('Annuler')}`), true, 'focus sur Annuler ' + label);
      await wait(delay);
      assert.equal(await evaluate(top), before, 'le bouton ne bouge pas ' + label);
      await click(x, y, delay < 500 ? 2 : 1);
      await wait(50);
      assert.equal(await evaluate(raw), '[]', 'sauvegarde intacte ' + label);
      assert.equal(await evaluate('window.others'), 0, 'aucun autre bouton activé ' + label);
    }
    // Un vrai clic, distinct, sur la confirmation fonctionne toujours.
    await until(`!${button('Confirmer la réinitialisation')}.disabled`, 'confirmation active');
    const [x, y] = await evaluate(`(() => { const b = ${button('Confirmer la réinitialisation')}; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    await click(x, y);
    await until(`${raw} !== '[]'`, 'réinitialisation voulue');
  } finally {
    ws?.close();
    if (proc && !exited) { proc.kill(); for (let i = 0; i < 30 && !exited; i++) await wait(100); }
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
