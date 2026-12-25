// Fixture de référence : NON branchée à l'application (voir README.md).
// Applique providerPolicy.ts à l'état relu juste avant l'appel, dans le même tour synchrone que le transport.
import {
  IDLE_REQUEST_STATE, acceptsResult, beginRequest, cancelRequest, cooldownUntil, endRequest, evaluateRoute,
} from '../../../src/services/ai/providerPolicy';
import type { BlockReason, RouteCost } from '../../../src/services/ai/providerPolicy';

export interface Destination {
  providerId: string;
  model: string;
  endpoint: string; // URL complète réellement appelée
}

// Le consentement vaut pour ce triplet exact, pas pour le fournisseur entier
export type ConsentGrant = Destination;

export interface CostEvidence extends Destination {
  cost: RouteCost;
  remaining: number | null;
  resetAt: number | null;
  checkedAt: number;
}

// Relevé /api/show ou /api/tags d'Ollama : remote_host ou remote_model présent => relayed: true
export interface RelayEvidence extends Destination {
  relayed: boolean;
  checkedAt: number;
}

export interface LiveState {
  selected: Destination | null; // null : moteur intégré, aucun réseau
  configured: boolean;
  available: boolean | null;
  allowCloud: boolean;
  freeOnly: boolean;
  consents: readonly ConsentGrant[];
  costs: readonly CostEvidence[];
  relays: readonly RelayEvidence[];
  cooldowns: Readonly<Record<string, number>>;
}

export interface TransportInit {
  method: 'POST';
  headers: Record<string, string>;
  body: string;
  redirect: 'error';
  credentials: 'omit';
  referrerPolicy: 'no-referrer';
  cache: 'no-store';
  signal: AbortSignal;
}

export interface TransportResponse {
  ok: boolean;
  status: number;
  redirected: boolean;
  url: string;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
}

export interface GateDeps {
  readState(): LiveState; // synchrone : l'état vivant, jamais une copie de rendu
  readSecret(providerId: string): { header: string; value: string } | null;
  transport(url: string, init: TransportInit): Promise<TransportResponse>;
  now(): number;
  timeoutMs?: number;
  evidenceTtlMs?: number;
}

export type GateReason =
  | BlockReason
  | 'builtin-selected'
  | 'state-unavailable'
  | 'invalid-endpoint'
  | 'target-changed'
  | 'quota-unknown'
  | 'payload-invalid'
  | 'secret-in-payload';

export type GateOutcome =
  | { kind: 'ok'; target: Destination; data: unknown }
  | { kind: 'blocked'; reason: GateReason; retryAt: number | null }
  // Codes fermés : jamais le message d'erreur du transport, qui peut contenir une clé ou une URL
  | { kind: 'failed'; reason: 'network' | 'redirect' | 'http' | 'bad-response' | 'timeout'; status: number | null; retryAt: number | null }
  | { kind: 'cancelled' };

const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_EVIDENCE_TTL_MS = 60_000;
// Champs qui délèguent le choix du modèle au serveur, donc un repli éventuellement payant
const SERVER_FALLBACK_FIELDS = ['models', 'route', 'fallbacks', 'provider'];

export function parseEndpoint(endpoint: string): URL | null {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  // Une clé n'a sa place ni dans l'URL ni dans ses paramètres
  if (url.username || url.password || url.search || url.hash) return null;
  return url;
}

// Liste fermée : LAN, 0.0.0.0, sous-domaines trompeurs et formes IPv6 mappées restent externes
export function isLoopback(url: URL): boolean {
  return url.hostname === 'localhost' || url.hostname === '[::1]' || /^127\.\d+\.\d+\.\d+$/.test(url.hostname);
}

function same(a: Destination, b: Destination): boolean {
  return a.providerId === b.providerId && a.model === b.model && a.endpoint === b.endpoint;
}

function copy(d: Destination): Destination {
  return { providerId: d.providerId, model: d.model, endpoint: d.endpoint };
}

export function createOracleGate(deps: GateDeps) {
  const ttl = deps.evidenceTtlMs ?? DEFAULT_EVIDENCE_TTL_MS;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let requests = IDLE_REQUEST_STATE;
  let active: { controller: AbortController; target: Destination; local: boolean } | null = null;
  const cooldowns = new Map<string, number>();
  // Appels déjà émis sur un même relevé : un quota de 1 n'autorise pas deux envois
  const spent = new Map<string, { checkedAt: number; calls: number }>();

  const keyOf = (d: Destination) => JSON.stringify([d.providerId, d.model, d.endpoint]);
  const blocked = (reason: GateReason, retryAt: number | null = null): GateOutcome => ({ kind: 'blocked', reason, retryAt });
  const fresh = (checkedAt: number, now: number) => checkedAt <= now && now - checkedAt <= ttl;

  function isLocal(state: LiveState, target: Destination, url: URL, now: number): boolean {
    if (!isLoopback(url) || /[:-]cloud$/i.test(target.model)) return false;
    // Sans preuve fraîche de non-relai, un modèle en boucle locale est traité comme cloud
    const proofs = state.relays.filter((r) => same(r, target) && fresh(r.checkedAt, now));
    return proofs.length > 0 && proofs.every((r) => r.relayed === false);
  }

  function readLive(): LiveState | null {
    try {
      return deps.readState();
    } catch {
      return null;
    }
  }

  function check(state: LiveState, target: Destination, url: URL): { local: boolean; block: GateOutcome | null; evidence: CostEvidence | null } {
    const now = deps.now();
    const local = isLocal(state, target, url, now);
    const evidence = state.costs
      .filter((c) => same(c, target) && fresh(c.checkedAt, now) && (c.resetAt === null || c.resetAt > now))
      .sort((a, b) => b.checkedAt - a.checkedAt)[0] ?? null;
    const freeOnly = state.freeOnly !== false;
    const used = evidence && spent.get(keyOf(target));
    const known = evidence !== null && typeof evidence.remaining === 'number' && Number.isFinite(evidence.remaining);
    const remaining = known
      ? evidence!.remaining! - (used && used.checkedAt === evidence!.checkedAt ? used.calls : 0)
      : null;

    const verdict = evaluateRoute(
      {
        id: keyOf(target),
        providerId: target.providerId,
        model: target.model,
        locality: local ? 'device' : 'cloud',
        cost: local ? 'free' : evidence?.cost ?? 'unknown',
        configured: state.configured === true,
        available: state.available,
      },
      {
        allowCloud: state.allowCloud === true,
        consentedProviderIds: state.consents.some((c) => same(c, target)) ? [target.providerId] : [],
        freeOnly,
      },
      {
        now,
        cooldowns: {
          [target.providerId]: Math.max(
            Object.prototype.hasOwnProperty.call(state.cooldowns, target.providerId) ? state.cooldowns[target.providerId] : 0,
            cooldowns.get(target.providerId) ?? 0,
          ),
        },
        quotas: local ? {} : { [target.providerId]: { remaining, resetAt: evidence?.resetAt ?? null } },
      },
    );
    if (!verdict.allowed) return { local, block: blocked(verdict.reason, verdict.retryAt), evidence };
    // La politique pure laisse passer un quota inconnu ; en mode gratuit, l'intégration ne le peut pas
    if (!local && freeOnly && remaining === null) return { local, block: blocked('quota-unknown'), evidence };
    return { local, block: null, evidence };
  }

  function cancel(): void {
    requests = cancelRequest(requests);
    active?.controller.abort();
    active = null;
  }

  // À appeler à chaque changement de réglage : coupe l'appel en vol dont la cible ou l'accord a disparu
  function revalidate(): void {
    if (active && !stillWanted(active.target, active.local)) cancel();
  }

  // Après l'envoi, seuls le choix et l'accord comptent : le quota a légitimement baissé
  function stillWanted(target: Destination, local: boolean): boolean {
    const state = readLive();
    if (!state?.selected || !same(state.selected, target)) return false;
    if (local) return !state.relays.some((r) => same(r, target) && r.relayed !== false);
    return state.allowCloud === true && state.consents.some((c) => same(c, target));
  }

  async function ask(buildBody: (target: Destination) => Promise<Record<string, unknown>> | Record<string, unknown>): Promise<GateOutcome> {
    cancel(); // une seule requête en cours
    requests = beginRequest(requests);
    const id = requests.lastId;
    const initial = readLive();
    if (!initial) return blocked('state-unavailable');
    if (!initial.selected) return blocked('builtin-selected');
    const target = Object.freeze(copy(initial.selected));
    const url = parseEndpoint(target.endpoint);
    if (!url) return blocked('invalid-endpoint');
    // Premier contrôle : ne pas préparer de contexte pour une route déjà refusée
    const early = check(initial, target, url);
    if (early.block) return early.block;

    const controller = new AbortController();
    active = { controller, target, local: early.local };
    let timer: ReturnType<typeof setTimeout> | undefined;
    let timedOut = false;
    const aborted = new Promise<never>((_, reject) => {
      controller.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    });
    aborted.catch(() => {});
    const cancelled = (): GateOutcome =>
      timedOut ? { kind: 'failed', reason: 'timeout', status: null, retryAt: null } : { kind: 'cancelled' };

    try {
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);

      let body: string;
      try {
        const built = await Promise.race([Promise.resolve(buildBody(target)), aborted]);
        if (SERVER_FALLBACK_FIELDS.some((f) => f in built)) return blocked('payload-invalid');
        const inBody = 'model' in built;
        const inPath = url.pathname.includes(`/${encodeURIComponent(target.model)}:`);
        if (inBody ? built.model !== target.model : !inPath) return blocked('payload-invalid');
        body = JSON.stringify(built);
      } catch {
        return controller.signal.aborted ? cancelled() : blocked('payload-invalid');
      }
      if (!acceptsResult(requests, id)) return cancelled();

      // --- Contrôle final : aucun await entre cette lecture et transport() ---
      const state = readLive();
      if (!state) return blocked('state-unavailable');
      if (!state.selected || !same(state.selected, target)) return blocked('target-changed');
      const final = check(state, target, url);
      if (final.block) return final.block;

      active = { controller, target, local: final.local };

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (!final.local) {
        let secret: { header: string; value: string } | null;
        try {
          secret = deps.readSecret(target.providerId);
        } catch {
          return blocked('not-configured');
        }
        if (secret) {
          if (!secret.value) return blocked('not-configured');
          if (body.includes(secret.value) || url.href.includes(secret.value)) return blocked('secret-in-payload');
          headers[secret.header] = secret.value;
        }
      }
      if (final.evidence) {
        const key = keyOf(target);
        const prev = spent.get(key);
        const calls = prev && prev.checkedAt === final.evidence.checkedAt ? prev.calls : 0;
        spent.set(key, { checkedAt: final.evidence.checkedAt, calls: calls + 1 });
      }

      let res: TransportResponse;
      try {
        res = await Promise.race([
          deps.transport(url.href, {
            method: 'POST', headers, body, redirect: 'error', credentials: 'omit',
            referrerPolicy: 'no-referrer', cache: 'no-store', signal: controller.signal,
          }),
          aborted,
        ]);
      } catch {
        if (controller.signal.aborted) return cancelled();
        return { kind: 'failed', reason: 'network', status: null, retryAt: null };
      }

      // Le 429 est mémorisé même si la réponse n'intéresse plus personne
      const now = deps.now();
      const retryAt = cooldownUntil(res.status, res.headers.get('retry-after'), now);
      if (retryAt !== null) cooldowns.set(target.providerId, retryAt);
      if (!acceptsResult(requests, id) || !stillWanted(target, final.local)) return cancelled();
      if (res.redirected || (res.status >= 300 && res.status < 400) || (res.url !== '' && res.url !== url.href)) {
        return { kind: 'failed', reason: 'redirect', status: res.status, retryAt: null };
      }
      if (!res.ok) return { kind: 'failed', reason: 'http', status: res.status, retryAt };

      let data: unknown;
      try {
        data = await Promise.race([res.json(), aborted]);
      } catch {
        if (controller.signal.aborted) return cancelled();
        return { kind: 'failed', reason: 'bad-response', status: res.status, retryAt: null };
      }
      if (!acceptsResult(requests, id) || !stillWanted(target, final.local)) return cancelled();
      return { kind: 'ok', target, data };
    } finally {
      clearTimeout(timer);
      requests = endRequest(requests, id);
      if (active?.controller === controller) active = null;
    }
  }

  return { ask, cancel, revalidate };
}
