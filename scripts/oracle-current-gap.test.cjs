// Écart de l'Oracle actuel (src/services/aiAssistant.ts), avec fetch factice.
// Marqués todo : ils échouent tant que la politique n'est pas branchée, sans casser la suite.
// À l'intégration, retirer { todo } ; ils deviennent des tests de non-régression.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const loadTs = require('./fixtures/oracle-gate/load-ts.cjs');

const { askDofusAI } = loadTs(path.join(__dirname, '..', 'src', 'services', 'aiAssistant.ts'), {
  '../data/classes': { getClassById: () => ({ name: 'Classe', description: '', role: '' }) },
  '../data/roadmaps': { DOFUS_ROADMAPS: [] },
  '../data/zaaps': { findNearestZaap: () => null },
});

const KEY = 'CANARI-cle-factice-456';
async function run(over) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return { ok: false, status: 503 }; };
  try {
    const settings = { aiProvider: 'local', aiApiKey: KEY, aiApiKeys: { gemini: KEY, openai: KEY }, aiModel: 'modele', ollamaUrl: '', ...over };
    // Profil synthétique : uniquement les champs lus par le code, aucune donnée réelle
    const profile = { classId: 'x', completedQuestIds: [], level: 1, name: 'Test', characterName: 'Test', server: 'Test' };
    const out = await askDofusAI('zzz', [], settings, { profile });
    return { calls, out };
  } finally {
    globalThis.fetch = original;
  }
}
const todo = 'politique non branchée à askDofusAI';

test('contrôle : moteur local, 0 appel', async () => assert.equal((await run({})).calls.length, 0));

test('Ollama sur le LAN sans accord : 0 appel', { todo }, async () => {
  assert.equal((await run({ aiProvider: 'ollama', ollamaUrl: 'http://192.168.1.20:11434' })).calls.length, 0);
});
test('Ollama local, modèle relayé vers le cloud, sans accord : 0 appel', { todo }, async () => {
  assert.equal((await run({ aiProvider: 'ollama', aiModel: 'gemma4:cloud' })).calls.length, 0);
});
test('OpenAI et Gemini sans accord, coût inconnu : 0 appel', { todo }, async () => {
  for (const aiProvider of ['openai', 'gemini']) assert.equal((await run({ aiProvider })).calls.length, 0, aiProvider);
});
test('Ollama local : redirections interdites et annulation possible', { todo }, async () => {
  const { calls } = await run({ aiProvider: 'ollama' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.redirect, 'error');
  assert.ok(calls[0].init.signal);
});
