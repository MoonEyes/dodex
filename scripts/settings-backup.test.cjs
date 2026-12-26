const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  module._compile(outputText, filename);
};

const { withoutApiKey } = require('../src/services/settingsBackup.ts');
const { pushCloudBackup, pullCloudBackup } = require('../src/services/cloudSync.ts');
const { askDofusAI } = require('../src/services/aiAssistant.ts');

const FAKE_KEY = 'FAUSSE-CLE-DE-TEST';
const keys = { gemini: FAKE_KEY, openai: 'AUTRE-FAUSSE-CLE' };
const settings = { aiProvider: 'gemini', aiApiKey: FAKE_KEY, aiApiKeys: keys, aiModel: 'gemini-2.5-flash', uiScale: 1.2 };
const expected = { aiProvider: 'gemini', aiModel: 'gemini-2.5-flash', uiScale: 1.2 };
const cfg = { supabaseUrl: 'https://exemple.invalid', supabaseAnonKey: 'fausse-anon', syncPassphrase: 'fausse-phrase' };
const profile = { id: 'p1', name: 'Test', classId: 1, level: 1, server: 'Test', completedQuestIds: [] };

function mockEnv(t, body) {
  const calls = [];
  const store = new Map();
  const previous = { fetch: global.fetch, localStorage: global.localStorage };
  global.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  global.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    return { ok: true, status: 200, json: async () => body, text: async () => '' };
  };
  t.after(() => Object.assign(global, previous));
  return calls;
}

test('withoutApiKey removes both key fields and leaves the input untouched', () => {
  const copy = withoutApiKey(settings);
  assert.deepEqual(copy, expected);
  assert.equal('aiApiKey' in copy, false);
  assert.equal('aiApiKeys' in copy, false);
  assert.equal(settings.aiApiKeys, keys);
  assert.equal(settings.aiApiKey, FAKE_KEY);
  const local = { gemini: 'LOCALE-G', openai: 'LOCALE-O' };
  assert.equal({ aiApiKeys: local, ...copy }.aiApiKeys, local);
});
test('malformed settings become an empty patch', () => {
  for (const bad of [null, undefined, [], [settings], 'texte', 42, true]) {
    assert.deepEqual(withoutApiKey(bad), {});
  }
});
test('cloud push body does not contain the API key', async t => {
  const calls = mockEnv(t);
  assert.equal((await pushCloudBackup(cfg, [profile], settings)).ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.body.includes(FAKE_KEY), false);
  assert.equal(calls[0].init.body.includes(keys.openai), false);
  const { data } = JSON.parse(calls[0].init.body);
  assert.deepEqual(data.settings, expected);
  assert.deepEqual(data.profiles, [profile]);
});
test('cloud pull drops the key of an old backup, including an empty one', async t => {
  for (const aiApiKey of [FAKE_KEY, '']) {
    await t.test(JSON.stringify(aiApiKey), async s => {
      mockEnv(s, [{ data: { profiles: [profile], settings: { ...settings, aiApiKey, aiApiKeys: { gemini: aiApiKey, openai: aiApiKey } } } }]);
      const res = await pullCloudBackup(cfg);
      assert.equal(res.ok, true);
      assert.deepEqual(res.backup.settings, expected);
    });
  }
});
test('cloud pull tolerates malformed settings', async t => {
  for (const bad of [null, [], 'texte']) {
    await t.test(JSON.stringify(bad), async s => {
      mockEnv(s, [{ data: { profiles: [profile], settings: bad } }]);
      const res = await pullCloudBackup(cfg);
      assert.equal(res.ok, true);
      assert.deepEqual(res.backup.settings, {});
    });
  }
});
test('Gemini key is sent in the header, not in the URL', async t => {
  const calls = mockEnv(t, { candidates: [{ content: { parts: [{ text: 'ok' }] } }] });
  const res = await askDofusAI('Salut', [], { ...settings, aiApiKeys: { gemini: ` ${FAKE_KEY} `, openai: '' } }, { profile });
  assert.equal(res.content, 'ok');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent');
  assert.equal(calls[0].init.headers['x-goog-api-key'], FAKE_KEY);
  assert.equal(calls[0].init.body.includes(FAKE_KEY), false);
});
