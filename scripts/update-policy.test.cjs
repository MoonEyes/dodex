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
  fs.writeFileSync(path.join(dir, 'index.html'), '<script type="module" src="./assets/test.js"></script>');
  for (const name of Object.keys(counts)) {
    assert.equal(readPatch(dir, 'abc'), null);
    fs.mkdirSync(path.join(dir, name));
    fs.writeFileSync(path.join(dir, name, name === 'assets' ? 'test.js' : 'test'), 'ok');
  }
  assert.equal(readPatch(dir, 'abc'), '2.8.1');
  assert.equal(readPatch(dir, 'xyz'), null);
  fs.unlinkSync(path.join(dir, 'unity-avatars', 'test'));
  assert.equal(readPatch(dir, 'abc'), null);
});


// Fixtures du contrat Vite existant, sans extraction, installation ni réseau.
const compiledHtml = `<!doctype html><html><head>
<link rel="icon" href="./dodex-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter&display=swap" rel="stylesheet">
<script type="module" crossorigin src="./assets/index-A.js"></script>
<link rel="modulepreload" crossorigin href="./assets/vendor-B.js">
<link rel="stylesheet" crossorigin href="./assets/index-C.css">
</head><body><div id="root"></div></body></html>`;
const runtime = 'fixture-runtime';
const version = '2.10.1';
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dodex-readpatch-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const put = (name, value) => fs.writeFileSync(path.join(dir, name), value);
  const read = name => fs.readFileSync(path.join(dir, name), 'utf8');
  const manifest = { runtime, version, counts: { assets: 3, 'unity-avatars': 1, 'unity-cosmetics': 1 } };
  for (const name of Object.keys(manifest.counts)) fs.mkdirSync(path.join(dir, name));
  put('manifest.json', JSON.stringify(manifest));
  put('index.html', compiledHtml);
  for (const [name,text] of [['assets/index-A.js','document.body.textContent="fixture";'],['assets/vendor-B.js','export const fixture=1;'],['assets/index-C.css','body{color:inherit}'],['unity-avatars/a.png','fixture'],['unity-cosmetics/b.png','fixture']]) put(name,text);
  const rewrite = html => put('index.html', html);
  const rename = (oldName,newName) => fs.renameSync(path.join(dir,oldName),path.join(dir,newName));
  const remove = name => fs.rmSync(path.join(dir,name),{recursive:true,force:true});
  const link = (target,name,type='file') => {
    try { fs.symlinkSync(path.join(dir,target),path.join(dir,name),type); return true; }
    catch (error) { if (['EPERM','EACCES','ENOSYS'].includes(error.code)) { t.skip('création de lien interdite sur ce poste'); return false; } throw error; }
  };
  return {dir,put,read,manifest,rewrite,rename,remove,link};
}
const invalid = (name, alter) => test(name, t => {
  const f=fixture(t); if (alter(f)===false) return; assert.equal(readPatch(f.dir,runtime),null);
});
test('index Vite compatible : script, modulepreload, CSS, polices HTTPS ; icône facultative absente', t=>{
  const f=fixture(t); assert.equal(readPatch(f.dir,runtime),version);
});
test('références sans ./, attributs ordonnés librement, quotes et query/hash de cache', t=>{
  const f=fixture(t); f.rewrite(`<HTML><head><link href='assets/index-C.css?v=1#style' REL='stylesheet'><SCRIPT src=assets/index-A.js?cache=1 type=module></SCRIPT><link href="assets/vendor-B.js#preload" rel=modulepreload></head></HTML>`);assert.equal(readPatch(f.dir,runtime),version);
});
test('ressource imbriquée réelle et nom encodé valide', t=>{
  const f=fixture(t);fs.mkdirSync(path.join(f.dir,'assets/sub'));f.rename('assets/index-A.js','assets/sub/mon fichier.js');f.rewrite(compiledHtml.replace('./assets/index-A.js','./assets/sub/mon%20fichier.js'));assert.equal(readPatch(f.dir,runtime),version);
});
test('fichier CSS preload explicite et script classique local', t=>{
  const f=fixture(t);f.rewrite(`<script src="./assets/index-A.js"></script><link rel="preload" as="style" href="./assets/index-C.css"><link rel="modulepreload" href="./assets/vendor-B.js">`);assert.equal(readPatch(f.dir,runtime),version);
});
invalid('entrée JS absente remplacée par un fichier orphelin : même count', f=>f.rename('assets/index-A.js','assets/orphan.js'));
invalid('entrée JS de zéro octet : même count', f=>f.put('assets/index-A.js',''));
invalid('entrée JS devenue dossier : même count', f=>{f.remove('assets/index-A.js');fs.mkdirSync(path.join(f.dir,'assets/index-A.js'));f.put('assets/index-A.js/other','ok');});
invalid('modulepreload absent mais count égal', f=>f.rename('assets/vendor-B.js','assets/orphan.js'));
invalid('CSS absent mais count égal', f=>f.rename('assets/index-C.css','assets/orphan.css'));
invalid('CSS vide', f=>f.put('assets/index-C.css',''));
test('un fichier régulier non référencé peut être vide (compatibilité historique)', t=>{const f=fixture(t);f.put('unity-avatars/a.png','');assert.equal(readPatch(f.dir,runtime),version);});
test('dossier imbriqué vide non référencé reste compatible', t=>{const f=fixture(t);f.remove('unity-cosmetics/b.png');fs.mkdirSync(path.join(f.dir,'unity-cosmetics/empty'));assert.equal(readPatch(f.dir,runtime),version);});
invalid('manifest version JSON tableau au lieu de chaîne',f=>{f.manifest.version=[version];f.put('manifest.json',JSON.stringify(f.manifest));});
invalid('manifest count chaîne au lieu entier',f=>{f.manifest.counts.assets='3';f.put('manifest.json',JSON.stringify(f.manifest));});
invalid('index vide',f=>f.put('index.html',''));
invalid('index sans script local',f=>f.rewrite('<html><body>aucune entrée</body></html>'));
invalid('index script seulement en commentaire',f=>f.rewrite('<!-- <script src="./assets/index-A.js"></script> -->'));
invalid('index script en faux tag dans script inline',f=>f.rewrite('<script>const text="<script src=./assets/index-A.js>";</script>'));
invalid('script n’est pas un fichier JavaScript',f=>f.rewrite(compiledHtml.replace('./assets/index-A.js','./assets/index-C.css')));
invalid('stylesheet n’est pas un fichier CSS',f=>f.rewrite(compiledHtml.replace('./assets/index-C.css','./assets/vendor-B.js')));
invalid('stylesheet sans href',f=>f.rewrite(compiledHtml.replace('crossorigin href="./assets/index-C.css"','crossorigin')));
for(const ref of ['../outside.js','./assets/../assets/index-A.js','./assets/%2e%2e/assets/index-A.js','/assets/index-A.js','C:/assets/index-A.js','assets\\index-A.js','file:///assets/index-A.js','//host.invalid/index.js','https://host.invalid/index.js','./assets%2findex-A.js','./assets/index-A.js:stream','./assets/index-A.js.','./assets/index-A.js%20','./assets/&#105;ndex-A.js']) {
  invalid(`référence hors contrat ou ambiguë ${ref}`,f=>f.rewrite(compiledHtml.replace('./assets/index-A.js',ref)));
}
invalid('base href peut changer la résolution',f=>f.rewrite(compiledHtml.replace('<head>','<head><base href="../">')));
invalid('attribut src répété',f=>f.rewrite(compiledHtml.replace('src="./assets/index-A.js"','src="./assets/index-A.js" SRC="../other.js"')));
invalid('asset local est un lien vers un autre fichier',f=>{f.remove('assets/index-A.js');return f.link('assets/vendor-B.js','assets/index-A.js');});
invalid('index est un lien même vers un fichier local',f=>{f.rename('index.html','other.html');return f.link('other.html','index.html');});
invalid('manifest est un lien même vers un fichier local',f=>{f.rename('manifest.json','other.json');return f.link('other.json','manifest.json');});
invalid('dossier assets est un lien',f=>{f.rename('assets','other-assets');return f.link('other-assets','assets','junction');});
invalid('lien dans arborescence imbriquée',f=>{fs.mkdirSync(path.join(f.dir,'assets/sub'));f.remove('assets/index-A.js');if(!f.link('assets/vendor-B.js','assets/sub/index-A.js'))return false;f.rewrite(compiledHtml.replace('./assets/index-A.js','./assets/sub/index-A.js'));});

// Les attributs structurants du HTML peuvent contenir des entités reconnues
// par le navigateur. Ne pas prendre une classification ambiguë pour une preuve.
invalid('rel encodé peut désigner une CSS manquante malgré un count identique',f=>{
  f.rename('assets/index-C.css','assets/orphan.css');
  f.rewrite(compiledHtml.replace('rel="stylesheet" crossorigin','rel="stylesh&#101;et" crossorigin'));
});
invalid('type module encodé masque une entrée JS manquante malgré autre entrée valide',f=>{
  f.rename('assets/index-A.js','assets/orphan.js');
  f.rewrite(compiledHtml.replace('type="module" crossorigin','type="mod&#117;le" crossorigin').replace('</head>','<script type="module" src="./assets/vendor-B.js"></script></head>'));
});
invalid('as encodé masque un preload de style manquant',f=>{
  f.rename('assets/index-C.css','assets/orphan.css');
  f.rewrite(compiledHtml.replace('rel="stylesheet" crossorigin','rel="preload" as="st&#121;le" crossorigin'));
});
test('les entités dans la query HTTPS externe ne sont pas des attributs structurants',t=>{
  const f=fixture(t);f.rewrite(compiledHtml.replace('family=Inter&display=swap','family=Inter&amp;display=swap'));assert.equal(readPatch(f.dir,runtime),version);
});
