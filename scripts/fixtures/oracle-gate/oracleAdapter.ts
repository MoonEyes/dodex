// Fixture d'adaptateur, NON branchée : relie des réglages factices au garde-fou, formats repris d'aiAssistant.ts.
import { createOracleGate } from './oracleGate';
import type { Destination, GateDeps, GateOutcome, GateSecret, LiveState } from './oracleGate';

export interface OracleSettings {
  provider: 'local' | 'ollama' | 'openai' | 'gemini';
  model: string;
  ollamaUrl: string;
}

export interface OracleMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface OracleRequest {
  question: string;
  history: readonly OracleMessage[]; // peut déjà se terminer par la question, comme dans AiAssistantView
  systemPrompt: () => string; // appelé seulement si la route est autorisée
}

export interface AdapterDeps extends Omit<GateDeps, 'readState' | 'readSecret' | 'knownSecrets'> {
  readSettings(): OracleSettings; // synchrone et vivant, comme readPolicy
  readPolicy(): Omit<LiveState, 'selected' | 'configured'>;
  readKey(provider: 'openai' | 'gemini'): string;
  localEngine(question: string): string;
}

type Refusal = Extract<GateOutcome, { kind: 'blocked' }>['reason'];
type Failure = Extract<GateOutcome, { kind: 'failed' }>['reason'] | 'empty-response' | 'local-engine-error';

// origin dit qui a écrit content : l'interface ne peut pas présenter le moteur local comme le fournisseur.
// content vaut null si le moteur local a lui-même échoué.
export type OracleResult =
  | { status: 'answered'; origin: 'provider'; target: Destination; content: string }
  | { status: 'answered'; origin: 'local-engine'; content: string }
  | { status: 'refused'; reason: Refusal; retryAt: number | null; origin: 'local-engine'; content: string | null }
  | { status: 'failed'; reason: Failure; httpStatus: number | null; retryAt: number | null; origin: 'local-engine'; content: string | null }
  | { status: 'cancelled' };

const HISTORY_LIMIT = 6;

export function destinationOf(s: OracleSettings): Destination | null {
  const model = s.model.trim();
  switch (s.provider) {
    case 'local':
      return null;
    case 'ollama':
      return {
        providerId: 'ollama',
        model: model || 'llama3.1',
        endpoint: `${(s.ollamaUrl || 'http://localhost:11434').replace(/\/$/, '')}/api/chat`,
      };
    case 'openai':
      return { providerId: 'openai', model: model || 'gpt-4o-mini', endpoint: 'https://api.openai.com/v1/chat/completions' };
    case 'gemini': {
      const name = model || 'gemini-2.5-flash';
      return {
        providerId: 'gemini',
        model: name,
        endpoint: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(name)}:generateContent`,
      };
    }
    default:
      // Réglage inconnu : refus par le garde-fou, pas un passage silencieux au moteur local
      throw new Error('fournisseur inconnu');
  }
}

function conversation(req: OracleRequest): OracleMessage[] {
  const last = req.history[req.history.length - 1];
  const repeated = last?.role === 'user' && last.content === req.question;
  const past = repeated ? req.history.slice(0, -1) : req.history;
  return [
    ...past.slice(-HISTORY_LIMIT).map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: req.question },
  ];
}

function buildBody(target: Destination, req: OracleRequest): Record<string, unknown> {
  const system = req.systemPrompt();
  const turns = conversation(req);
  if (target.providerId === 'gemini') {
    return {
      systemInstruction: { parts: [{ text: system }] },
      contents: turns.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
    };
  }
  return {
    model: target.model,
    ...(target.providerId === 'ollama' ? { stream: false } : {}),
    messages: [{ role: 'system', content: system }, ...turns],
  };
}

function extractText(providerId: string, data: any): string | null {
  const text = providerId === 'gemini' ? data?.candidates?.[0]?.content?.parts?.[0]?.text
    : providerId === 'openai' ? data?.choices?.[0]?.message?.content
    : data?.message?.content;
  return typeof text === 'string' && text.trim() ? text : null;
}

export function createOracleAdapter(deps: AdapterDeps) {
  const gate = createOracleGate({
    ...deps,
    // Une clé absente est vue par le garde-fou au moment de l'envoi, sans la lire plus tôt
    readState: () => ({ ...deps.readPolicy(), selected: destinationOf(deps.readSettings()), configured: true }),
    readSecret: (providerId): GateSecret | null => {
      if (providerId === 'gemini') return { header: 'x-goog-api-key', value: deps.readKey('gemini').trim() };
      if (providerId === 'openai') return { header: 'Authorization', scheme: 'Bearer', value: deps.readKey('openai').trim() };
      return null;
    },
    knownSecrets: () => [deps.readKey('gemini'), deps.readKey('openai')],
  });
  // La garde ignore une annulation arrivée après un refus : ce compteur évite de répondre quand même
  let turn = 0;

  function localAnswer(question: string): string | null {
    try {
      return deps.localEngine(question);
    } catch {
      return null;
    }
  }

  async function ask(req: OracleRequest): Promise<OracleResult> {
    const mine = ++turn;
    const out = await gate.ask((target) => buildBody(target, req));
    if (out.kind === 'cancelled' || mine !== turn) return { status: 'cancelled' };
    const text = out.kind === 'ok' ? extractText(out.target.providerId, out.data) : null;
    if (out.kind === 'ok' && text !== null) return { status: 'answered', origin: 'provider', target: out.target, content: text };

    const local = { origin: 'local-engine' as const, content: localAnswer(req.question) };
    if (out.kind === 'ok') return { status: 'failed', reason: 'empty-response', httpStatus: null, retryAt: null, ...local };
    if (out.kind === 'failed') return { status: 'failed', reason: out.reason, httpStatus: out.status, retryAt: out.retryAt, ...local };
    if (out.reason === 'builtin-selected') {
      return local.content === null
        ? { status: 'failed', reason: 'local-engine-error', httpStatus: null, retryAt: null, ...local }
        : { status: 'answered', origin: local.origin, content: local.content };
    }
    return { status: 'refused', reason: out.reason, retryAt: out.retryAt, ...local };
  }

  function cancel(): void {
    turn += 1;
    gate.cancel();
  }

  return { ask, cancel, revalidate: gate.revalidate };
}
