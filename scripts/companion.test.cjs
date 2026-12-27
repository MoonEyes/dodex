const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

require.extensions['.ts'] = (module, file) => module._compile(
  ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: 'CommonJS', target: 'ES2022' } }).outputText, file
);
const src = (...parts) => require(path.join(__dirname, '..', 'src', ...parts));
const companion = src('services', 'companion.ts');
const { meets, suggest, currentActivity, itemsFor, isCompanionMemory } = companion;
const { DOFUS_ROADMAPS } = src('data', 'roadmaps.ts');
const data = require('../src/data/questActivities.json');
const byId = new Map(data.quests.map((q) => [q[0], q]));
const guide = (id) => DOFUS_ROADMAPS.find((r) => r.id === id).phases.flatMap((p) => p.quests.map((q) => q.dofusdbId));

const NOW = Date.UTC(2026, 11, 26, 18);
const HOUR = 3_600_000;
const ask = (patch = {}) => suggest({
  data, goalQuestIds: guide('dofus-emeraude'), answers: [], now: NOW, situation: { minutes: 30, mood: 'dofus' }, ...patch,
  player: { level: 60, classId: 8, completedQuestIds: [], ...patch.player },
});
const said = (id, answer, patch = {}) => ({ id, at: NOW - 24 * HOUR, answer, level: 60, minutes: 30, mood: 'dofus', near: false, unsure: false, ...patch });

test('les conditions du jeu sont lues, et ce que DODEX ignore reste inconnu', () => {
  const player = { level: 90, classId: 8, done: new Set([1, 2]) };
  const cases = {
    '': true, 'PL>89': true, 'PL>90': false, 'Qf=1&Qf=2': true, 'Qf=1&Qf=3': false, '(Qf=3|Qf=2)&PL>10': true, 'Qf!3': true, 'Qf!1': false,
    'PG=8': true, 'PG=9': false, 'Ps=1': null, 'Ps=1&PL>89': null, 'Ps=1&PL>120': false, 'Ps=1|Qf=1': true, 'PO>17963,0': null, '((Ps=1|Qf=3)&PL>10)': null,
  };
  for (const [criterion, expected] of Object.entries(cases)) assert.equal(meets(criterion, player), expected, criterion);
});

test('toutes les conditions du catalogue se lisent, et chaque quête est complète', () => {
  const player = { level: 200, classId: 1, done: new Set(byId.keys()) };
  for (const q of data.quests) {
    assert.ok([true, false, null].includes(meets(q[4], player)), q[1]);
    assert.ok(q.length === 19 && q[11] > 0 && q[5] >= 5 && q[3] >= 1 && data.zones[q[2]], q[1]);
    for (const [id, qty] of q[17]) assert.ok(data.items[id] && qty > 0, q[1]);
  }
});

test('trois propositions faisables, dans le temps donné et dans trois zones', () => {
  for (const minutes of [15, 30, 60, 0]) for (const mood of companion.MOODS) {
    const picks = ask({ situation: { minutes, mood } });
    assert.equal(picks.length, 3);
    assert.equal(new Set(picks.map((p) => p.quest[2])).size, 3);
    for (const { quest } of picks) {
      if (minutes) assert.ok(quest[5] <= minutes);
      assert.notEqual(meets(quest[4], { level: 60, classId: 8, done: new Set() }), false);
    }
  }
});

test('avancer son guide propose d’abord une quête qui y mène, avec la raison', () => {
  const [first] = ask();
  assert.equal(first.near, true);
  assert.equal(first.why[0].name, 'near');
});

test('chaque guide a une quête de départ, quelle que soit la classe', () => {
  for (const r of DOFUS_ROADMAPS) for (const classId of [1, 8, 18, 20]) {
    const start = [...companion.pathTo(guide(r.id), data, classId)].filter((id) => byId.has(id) && meets(byId.get(id)[4], { level: 200, classId, done: new Set() }) !== false);
    assert.ok(start.length, `${r.id}, classe ${classId}`);
  }
  assert.ok(guide('dofus-vulbis').every((id) => byId.has(id)));
});

test('le même jour, les propositions ne changent pas toutes seules', () => {
  assert.deepEqual(ask().map((p) => p.quest[0]), ask({ now: NOW + HOUR }).map((p) => p.quest[0]));
});

test('une quête faite, repoussée ou trop dure ne revient pas aussitôt', () => {
  const [{ quest }] = ask();
  const id = quest[0];
  const first = (patch) => ask({ ...patch, data: { ...data, quests: [quest] } }).length === 1;
  assert.equal(first(), true);
  assert.equal(first({ player: { completedQuestIds: [id] } }), false);
  assert.equal(first({ answers: [said(id, 'later', { at: NOW - HOUR })] }), false);
  assert.equal(first({ answers: [said(id, 'later', { near: true })] }), true);
  assert.equal(first({ answers: [said(id, 'hard', { near: true })] }), false);
});

test('deux joueurs identiques reçoivent des conseils différents après des réponses opposées', () => {
  const sample = data.quests.filter((q) => q[3] >= 40 && q[3] <= 80);
  const fights = sample.filter((q) => q[9] >= 3).slice(0, 15);
  const stories = sample.filter((q) => !q[9] && q[7] / q[11] > 0.6).slice(0, 15);
  const taught = (liked, refused) => liked.flatMap((q, i) => [said(q[0], 'go', { mood: 'xp' }), ...(refused[i] ? [said(refused[i][0], 'later', { mood: 'xp' })] : [])]);
  const combats = (answers) => {
    const picks = ask({ answers, situation: { minutes: 0, mood: 'xp' }, count: 10 });
    return picks.reduce((sum, p) => sum + p.quest[9], 0) / picks.length;
  };
  assert.ok(combats(taught(fights, stories)) > combats(taught(stories, fights)) + 1);
});

test('« trop dur » fait monter le risque des quêtes semblables, « faite » le fait baisser', () => {
  const dungeons = data.quests.filter((q) => q[12] && q[3] >= 50 && q[3] <= 70);
  const target = dungeons.pop();
  const risk = (answers) => suggest({ data: { ...data, quests: [...dungeons, target].map((q) => (q === target ? [...q.slice(0, 4), '', ...q.slice(5)] : [...q.slice(0, 4), 'PL>200', ...q.slice(5)])) },
    goalQuestIds: [], answers, now: NOW, situation: { minutes: 0, mood: 'xp' }, player: { level: 60, classId: 8, completedQuestIds: [] } })[0].risk;
  const start = risk([]);
  assert.ok(risk(dungeons.map((q) => said(q[0], 'hard'))) > start + 0.1);
  assert.ok(risk(dungeons.flatMap((q) => [said(q[0], 'go'), said(q[0], 'done')])) < start);
  assert.equal(risk(dungeons.map((q) => said(q[0], 'done'))), start, 'cochée sans avoir été choisie ici : rien à en apprendre');
});

test('l’activité choisie reste en cours jusqu’à la réponse suivante', () => {
  assert.equal(currentActivity([], []), null);
  assert.equal(currentActivity([said(1, 'later'), said(5, 'go')], []).id, 5);
  assert.equal(currentActivity([said(5, 'go')], [5]), null);
  for (const answer of ['later', 'hard', 'done']) assert.equal(currentActivity([said(5, 'go'), said(5, answer)], []), null);
});

test('un objet jamais lu dans l’inventaire est inconnu, pas absent', () => {
  const quest = data.quests.find((q) => q[17].length >= 2);
  const [[first, qty]] = quest[17];
  const [a, b] = itemsFor(quest, data, [{ id: first, qty }]);
  assert.deepEqual([a.owned, b.owned], [qty, null]);
});

test('mémoire : une réponse abîmée est refusée', () => {
  const memory = { minutes: 30, mood: 'dofus', answers: [said(5, 'go')] };
  assert.ok(isCompanionMemory(memory));
  for (const bad of [null, {}, { ...memory, minutes: 7 }, { ...memory, mood: 'x' }, ...[{ level: 0 }, { answer: 'x' }, { near: 1 }, { id: '5' }, { at: null }].map((p) => ({ ...memory, answers: [said(5, 'go', p)] })),
    { ...memory, answers: Array(401).fill(said(5, 'go')) }]) assert.equal(isCompanionMemory(bad), false, JSON.stringify(bad)?.slice(0, 80));
});
