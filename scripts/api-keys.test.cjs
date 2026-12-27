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

const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { readApiKeys } = require('../src/services/apiKeys.ts');
const { askDofusAI } = require('../src/services/aiAssistant.ts');
const { useAppState } = require('../src/hooks/useAppState.ts');

const GEMINI = 'AIza-FAUSSE-GEMINI';
const OPENAI = 'sk-FAUSSE-OPENAI';
const none = { gemini: '', openai: '' };

test('legacy key is routed by prefix, then by the selected cloud provider', () => {
  const cases = [
    ['sk-fausse', 'gemini', { gemini: '', openai: 'sk-fausse' }],
    ['AIza-fausse', 'openai', { gemini: 'AIza-fausse', openai: '' }],
    ['sk-fausse', 'local', { gemini: '', openai: 'sk-fausse' }],
    ['AIza-fausse', undefined, { gemini: 'AIza-fausse', openai: '' }],
    ['autre', 'gemini', { gemini: 'autre', openai: '' }],
    ['autre', 'openai', { gemini: '', openai: 'autre' }],
    ['autre', 'local', none],
    ['autre', 'ollama', none],
    ['autre', undefined, none],
    ['', 'gemini', none],
    ['   ', 'openai', none],
  ];
  for (const [aiApiKey, aiProvider, expected] of cases) {
    assert.deepEqual(readApiKeys({ aiApiKey, aiProvider }), expected, `${aiApiKey}/${aiProvider}`);
  }
});
test('a present aiApiKeys field blocks the migration, even when malformed', () => {
  for (const aiApiKeys of [undefined, null, {}, [], 'x', 42, none]) {
    assert.deepEqual(readApiKeys({ aiApiKeys, aiApiKey: OPENAI, aiProvider: 'openai' }), none);
  }
});
test('malformed values become empty strings', () => {
  for (const bad of [null, undefined, [], 'texte', 42, true]) assert.deepEqual(readApiKeys(bad), none);
  assert.deepEqual(readApiKeys({ aiApiKeys: { gemini: 42, openai: ['x'] } }), none);
  assert.deepEqual(readApiKeys({ aiApiKeys: { gemini: GEMINI, openai: null, autre: 'x' } }), { gemini: GEMINI, openai: '' });
  assert.deepEqual(readApiKeys({ aiApiKeys: Object.create({ gemini: GEMINI, openai: OPENAI }) }), none);
  assert.deepEqual(readApiKeys(Object.create({ aiApiKey: OPENAI })), none);
  assert.deepEqual(readApiKeys({ aiApiKey: 42, aiProvider: 'gemini' }), none);
});
test('app state loads migrated keys and drops the legacy field', t => {
  const previous = global.localStorage;
  const stored = JSON.stringify({ aiProvider: 'gemini', aiApiKey: OPENAI });
  global.localStorage = { getItem: k => (k === 'krosmoguide_settings_v1' ? stored : null), setItem: () => {} };
  t.after(() => { global.localStorage = previous; });
  let settings;
  renderToStaticMarkup(React.createElement(() => { ({ settings } = useAppState()); return null; }));
  assert.equal('aiApiKey' in settings, false);
  assert.deepEqual(settings.aiApiKeys, { gemini: '', openai: OPENAI });
});

async function ask(t, aiProvider, aiApiKeys) {
  const calls = [];
  const previous = global.fetch;
  global.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return { ok: true, status: 200, json: async () => ({}) };
  };
  t.after(() => { global.fetch = previous; });
  const profile = { id: 'p1', name: 'Test', classId: 1, level: 1, server: 'Test', completedQuestIds: [] };
  const res = await askDofusAI('Salut', [], { aiProvider, aiApiKeys, aiModel: '' }, { profile });
  return { calls, res };
}

for (const [provider, host, header, value, other] of [
  ['gemini', 'generativelanguage.googleapis.com', 'x-goog-api-key', GEMINI, OPENAI],
  ['openai', 'api.openai.com', 'Authorization', `Bearer ${OPENAI}`, GEMINI],
]) {
  test(`${provider} request carries only its own key`, async t => {
    const { calls } = await ask(t, provider, { gemini: GEMINI, openai: OPENAI });
    assert.equal(calls.length, 1);
    assert.equal(new URL(calls[0].url).host, host);
    assert.equal(calls[0].init.headers[header], value);
    const sent = JSON.stringify(calls[0]);
    assert.equal(sent.includes(other), false);
  });
  test(`${provider} without its key makes no network call`, async t => {
    const keys = { ...none, [provider === 'gemini' ? 'openai' : 'gemini']: other };
    const { calls, res } = await ask(t, provider, keys);
    assert.equal(calls.length, 0);
    assert.equal(res.provider, 'Fallback Local');
  });
}
