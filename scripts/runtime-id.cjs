const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// Exclude the app version and web bundle. Include the shell, dependencies and
// large static files left out of the web patch, even across skipped releases.
module.exports = function runtimeId(root) {
  const hash = crypto.createHash('sha256');
  const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json')));
  delete lock.version;
  delete lock.packages[''].version;
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json')));
  hash.update(JSON.stringify([pkg.main, pkg.build, lock]));
  function visit(relative) {
    const full = path.join(root, relative);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      for (const file of fs.readdirSync(full).sort()) visit(relative + '/' + file);
    } else {
      const bytes = relative.startsWith("electron/") ? Buffer.from(fs.readFileSync(full, "utf8").replace(/\r\n/g, "\n")) : fs.readFileSync(full);
      hash.update(JSON.stringify([relative, bytes.length]));
      hash.update(bytes);
    }
  }
  for (const name of ['electron', 'assets', 'dist/d3-assets']) visit(name);
  return hash.digest('hex').slice(0, 24);
};
