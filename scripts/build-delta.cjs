/**
 * Builds a lightweight delta web update bundle (release/dodex-web-<runtime>.zip)
 * excluding the 1.9 GB local Dofus 3 Unity asset bundles.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const distDir = path.join(root, 'dist');
const releaseDir = path.join(root, 'release');
const stageDir = path.join(releaseDir, '_delta_stage');
const runtime = require('./runtime-id.cjs')(root);
fs.writeFileSync(path.join(distDir, 'runtime.txt'), runtime);
const counts = {};
const outZip = path.join(releaseDir, 'dodex-web-' + runtime + '.zip');

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('dist/index.html missing — run npm run build first.');
  process.exit(1);
}

fs.rmSync(stageDir, { recursive: true, force: true });
fs.mkdirSync(stageDir, { recursive: true });
fs.mkdirSync(releaseDir, { recursive: true });

// Copy the web interface and its local images.
fs.copyFileSync(path.join(distDir, 'index.html'), path.join(stageDir, 'index.html'));
if (fs.existsSync(path.join(distDir, 'dodex-icon.png'))) {
  fs.copyFileSync(path.join(distDir, 'dodex-icon.png'), path.join(stageDir, 'dodex-icon.png'));
}
// DODEX 2.7 can create empty folders when copying from app.asar.
// Ship thumbnails directly so older clients skip that copy step.
for (const dir of ['assets', 'unity-avatars', 'unity-cosmetics', 'media']) {
  const source = path.join(distDir, dir);
  counts[dir] = fs.readdirSync(source).length;
  if (!counts[dir]) throw new Error('Empty patch directory: ' + dir);
  fs.cpSync(source, path.join(stageDir, dir), { recursive: true });
}

fs.writeFileSync(
  path.join(stageDir, 'manifest.json'),
  JSON.stringify({ version: pkg.version, runtime, counts, builtAt: new Date().toISOString() }, null, 2),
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
