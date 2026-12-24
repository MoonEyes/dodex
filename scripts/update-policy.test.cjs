const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { selectAsset, readPatch } = require('../electron/update-policy.cjs');

const asset = name => ({ name, size: 12, browser_download_url: 'https://github.com/' + name });
const setup = asset('DODEX-Setup-2.8.1.exe');
const zip = asset('dodex-web-abc.zip');
const assets = [setup, zip];

test('matching runtime chooses the patch even when the installer comes first', () => {
  assert.equal(selectAsset(assets, '2.8.1', 'abc').chosen, zip);
});
test('unknown runtime, changed engine, legacy patch or partial upload require setup', () => {
  for (const id of ['', 'other', undefined]) assert.equal(selectAsset(assets, '2.8.1', id).chosen, setup);
  for (const bad of [asset('dodex-web-update.zip'), { ...zip, size: 0 }, { ...zip, state: 'starter' }]) {
    assert.equal(selectAsset([bad, setup], '2.8.1', 'abc').chosen, setup);
  }
  assert.equal(selectAsset(assets, '2.8.2', 'other').chosen, undefined);
});
test('incomplete or incompatible patches are not activated', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dodex-policy-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const counts = { assets: 1, 'unity-avatars': 1, 'unity-cosmetics': 1 };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ runtime: 'abc', version: '2.8.1', counts }));
  fs.writeFileSync(path.join(dir, 'index.html'), 'test');
  for (const name of Object.keys(counts)) {
    assert.equal(readPatch(dir, 'abc'), null);
    fs.mkdirSync(path.join(dir, name));
    fs.writeFileSync(path.join(dir, name, 'test'), 'ok');
  }
  assert.equal(readPatch(dir, 'abc'), '2.8.1');
  assert.equal(readPatch(dir, 'xyz'), null);
  fs.unlinkSync(path.join(dir, 'unity-avatars', 'test'));
  assert.equal(readPatch(dir, 'abc'), null);
});
