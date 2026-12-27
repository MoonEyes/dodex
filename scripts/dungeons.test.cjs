const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const esbuild = require('esbuild');
const { parseDplnDungeonHtml } = require('../electron/dplnScraper.cjs');

const src = path.join(__dirname, '..', 'src');
const { outputFiles } = esbuild.buildSync({
  stdin: { contents: "export * from './data/dungeons'; export { dungeonGrades } from './services/dofusdb'; export { achievementAdvice } from './services/dungeonGuide'; export { currentWantedIds } from './data/wantedAndJobs';", resolveDir: src, loader: 'ts' },
  bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent',
});
const bundle = new Module('dungeons');
bundle.paths = Module._nodeModulePaths(path.join(__dirname, '..'));
bundle._compile(outputFiles[0].text, path.join(__dirname, 'dungeons.bundle.cjs'));
const app = bundle.exports;

const page = `<div id="wsite-content"><div class="paragraph">Position du donjon : L'entrée se trouve en [1,2].<br>Quêtes liées : rien</div>
<h3>I- Présentation du Boss</h3><h4>Sorts du Boss</h4><div class="paragraph">Morsure : inflige des dégâts à la cible en mêlée.</div>
<div class="paragraph">Stratégie globale du donjon :<br>Reste loin du boss et tue ses alliés d'abord.</div>
<h4>Tactique pour le succès Duo</h4><div class="paragraph">Joue à distance avec deux personnages mobiles.</div>
<h4>Tactique pour le succès score 200</h4><div class="paragraph">Ancien système d'idoles qui n'existe plus dans le jeu.</div>
<h3>VI- Expédition de guilde</h3><h4>Conseils</h4><div class="paragraph">Conseils d'un autre combat à ne pas mélanger.</div></div>`;

test('la page de guide donne sorts, stratégie et succès, sans les expéditions', () => {
  const guide = parseDplnDungeonHtml(page, 'https://exemple.test/donjon.html');
  assert.equal(guide.access, "L'entrée se trouve en [1,2].");
  assert.deepEqual(guide.sections.map((s) => s.kind), ['spells', 'strategy', 'success']);
  assert.deepEqual(app.achievementAdvice(guide, 'Boss (Duo)'), ['Joue à distance avec deux personnages mobiles.']);
  assert.deepEqual(app.achievementAdvice(guide, 'Boss (Hardi)'), []);
  assert.equal(parseDplnDungeonHtml('<p>rien</p>', 'x'), null);
});

test('un texte retrouve le bon donjon, en mots entiers', () => {
  assert.equal(app.dungeonIn('Vaincre le Bouftou Royal')?.id, 'bouftou-royal');
  assert.equal(app.dungeonIn('comment tuer le comte harebourg ?')?.id, 'comte-harebourg');
  assert.equal(app.dungeonIn('Parler au tisserand'), undefined);
});

test('la recherche met en tête le boss qui porte ce nom', () => {
  assert.equal(app.searchDungeons('wa wabbit')[0].id, 'wa-wabbit');
  assert.equal(app.searchDungeons('Guerre')[0].id, 'guerre');
  assert.equal(app.searchDungeons('misere')[0].id, 'misere');
});

test('les succès cochés avant suivent le vrai succès', () => {
  const duo = app.findDungeon('comte-harebourg').achievements.find((a) => a.name.endsWith('(Duo)'));
  assert.equal(app.currentAchievementId('har-duo'), duo.id);
  assert.equal(app.currentAchievementId('kout-liberte'), 'kout-liberte');
  assert.equal(app.currentAchievementId('live-ach-22'), 'live-ach-22');
  assert.deepEqual(app.currentWantedIds(['w-ogivol', 'w-35', 'w-zatman']), ['w-35']);
});

test('les caractéristiques viennent du palier du donjon', () => {
  const grades = (list) => list.map(([level, lifePoints]) => ({ level, lifePoints }));
  const life = (list, level) => app.dungeonGrades(grades(list), level).map((g) => g.lifePoints);
  assert.deepEqual(life([[60, 2600], [60, 2800], [60, 2900], [60, 3100], [60, 3300], [75, 1100], [200, 5500]], 60), [2600, 2800, 2900, 3100, 3300]);
  assert.deepEqual(life([[20, 720], [25, 1200], [30, 1800], [35, 2600], [40, 3600], [1600, 100000]], 200), []);
  assert.deepEqual(life([[640, 3700], [800, 4100], [960, 4500], [1120, 4900], [1280, 5300]], 180), [3700, 4100, 4500, 4900, 5300]);
});

test('chaque donjon est complet', () => {
  assert.ok(app.DUNGEON_BOSSES.length >= 140);
  for (const b of app.DUNGEON_BOSSES) {
    assert.ok(b.name && b.zone && b.level > 0 && b.page && b.bossIds.length, b.dungeonName);
    for (const a of b.achievements) assert.doesNotMatch(a.tip, /[{}]|\[challenge|^$/, a.name);
  }
});
