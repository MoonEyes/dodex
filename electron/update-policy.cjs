const fs = require('node:fs');
const path = require('node:path');

function selectAsset(assets, version, runtime) {
  const available = assets.filter(a => a && a.browser_download_url && a.size > 0 && (!a.state || a.state === 'uploaded'));
  const patch = runtime && available.find(a => a.name === 'dodex-web-' + runtime + '.zip');
  const installer = available.find(a => a.name === 'DODEX-Setup-' + version + '.exe');
  return { chosen: patch || installer, updateMode: patch ? 'delta' : 'installer' };
}

function readPatch(dir, runtime) {
  if (!runtime) return null;
  try {
    const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    if (m.runtime !== runtime || !/^\d+\.\d+\.\d+$/.test(m.version)) return null;
    if (!fs.statSync(path.join(dir, 'index.html')).isFile()) return null;
    for (const name of ['assets', 'unity-avatars', 'unity-cosmetics']) {
      if (!m.counts?.[name] || fs.readdirSync(path.join(dir, name)).length !== m.counts[name]) return null;
    }
    return m.version;
  } catch { return null; }
}

module.exports = { selectAsset, readPatch };
