/**
 * Builds a lightweight (~400 KB) delta web update bundle (release/dodex-web-update.zip)
 * excluding the 1.9 GB local Dofus 3 Unity asset bundles so existing players update in ~2 seconds!
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const distDir = path.join(root, 'dist');
const releaseDir = path.join(root, 'release');
const stageDir = path.join(releaseDir, '_delta_stage');
const outZip = path.join(releaseDir, 'dodex-web-update.zip');

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('dist/index.html missing — run npm run build first.');
  process.exit(1);
}

fs.rmSync(stageDir, { recursive: true, force: true });
fs.mkdirSync(stageDir, { recursive: true });
fs.mkdirSync(releaseDir, { recursive: true });

// Copy lightweight web assets only (assets/, index.html, dodex-icon.png)
fs.copyFileSync(path.join(distDir, 'index.html'), path.join(stageDir, 'index.html'));
if (fs.existsSync(path.join(distDir, 'dodex-icon.png'))) {
  fs.copyFileSync(path.join(distDir, 'dodex-icon.png'), path.join(stageDir, 'dodex-icon.png'));
}
fs.cpSync(path.join(distDir, 'assets'), path.join(stageDir, 'assets'), { recursive: true });

fs.writeFileSync(
  path.join(stageDir, 'manifest.json'),
  JSON.stringify({ version: pkg.version, builtAt: new Date().toISOString() }, null, 2),
  'utf8'
);

if (fs.existsSync(outZip)) fs.unlinkSync(outZip);

execFileSync(
  'powershell.exe',
  [
    '-NoProfile',
    '-ExecutionPolicy',
    'Bypass',
    '-Command',
    `Compress-Archive -Path "${stageDir}\\*" -DestinationPath "${outZip}" -Force`,
  ],
  { stdio: 'inherit' }
);

fs.rmSync(stageDir, { recursive: true, force: true });
const sizeKb = (fs.statSync(outZip).size / 1024).toFixed(1);
console.log(`Built delta update bundle: ${outZip} (${sizeKb} KB) for v${pkg.version}`);
