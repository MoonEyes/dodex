// Fixture de référence : NON branchée à l'application (voir README.md).
// Applique providerPolicy.ts à l'état relu juste avant l'appel, dans le même tour synchrone que le transport.
import {
  IDLE_REQUEST_STATE, acceptsResult, beginRequest, cancelRequest, cooldownUntil, endRequest, evaluateRoute,
} from '../../../src/services/ai/providerPolicy';
import type { BlockReason, RouteCost } from '../../../src/services/ai/providerPolicy';
import { matchesFormat } from './payloadSchema';
import { isTime, readBook, writeBook } from './quotaLedger';
import type { Book, Debit, LedgerStore } from './quotaLedger';

export interface Destination {
  providerId: string;
  model: string;
  endpoint: string; // URL complète réellement appelée
}

// Le consentement vaut pour ce triplet exact, pas pour le fournisseur entier
export type ConsentGrant = Destination;

export interface CostEvidence extends Destination {
  // Compte ou groupe dont le quota est décompté, attesté par la source du relevé. Identifiant opaque, jamais
  // une clé. Plusieurs modèles ou adresses peuvent le partager ; à ne pas déduire du triplet.
  budgetId: string | null;
  cost: RouteCost;
  remaining: number | null;
  resetAt: number | null;
  checkedAt: number;
}

export interface LocalEvidence extends Destination {
  relayed: boolean; // /api/show ou /api/tags d'Ollama : remote_host ou remote_model présent => true
  proxied: boolean; // session.resolveProxy(endpoint) côté Electron : tout sauf 'DIRECT' => true
  checkedAt: number;
}

export interface LiveState {
  selected: Destination | null; // null : moteur intégré, aucun réseau
  configured: boolean;
  available: boolean | null;
  allowCloud: boolean;
  consents: readonly ConsentGrant[];
  costs: readonly CostEvidence[];
  locals: readonly LocalEvidence[];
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

export interface GateSecret {
  header: string;
  scheme?: 'Bearer';
  value: string;
}

export interface GateDeps {
  readState(): LiveState; // synchrone : l'état vivant, jamais une copie de rendu
  // value : la clé brute, sans préfixe, pour pouvoir la chercher dans le corps. null : fournisseur sans clé
  readSecret(providerId: string): GateSecret | null;
  // Toutes les clés enregistrées, tous fournisseurs confondus : aucune ne doit partir dans un corps ou une URL
  knownSecrets(): readonly string[];
  ledger: LedgerStore;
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
  | 'insecure-endpoint'
  | 'local-unverified'
  | 'evidence-conflict'
  | 'ledger-unavailable'
  | 'target-changed'
  | 'quota-unknown'
  | 'budget-unknown'
  | 'payload-invalid'
  | 'secret-in-payload'
  | 'secrets-unavailable';

export type GateOutcome =
  | { kind: 'ok'; target: Destination; data: unknown }
  | { kind: 'blocked'; reason: GateReason; retryAt: number | null }
  // Codes fermés : jamais le message d'erreur du transport, qui peut contenir une clé ou une URL
  | { kind: 'failed'; reason: 'network' | 'redirect' | 'http' | 'bad-response' | 'timeout'; status: number | null; retryAt: number | null }
  | { kind: 'cancelled' };

const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_EVIDENCE_TTL_MS = 60_000;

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

// Liste fermée des seules formes acceptées comme locales
export function isLoopback(url: URL): boolean {
  return url.hostname === 'localhost' || url.hostname === '[::1]' || /^127\.\d+\.\d+\.\d+$/.test(url.hostname);
}

// Autres écritures qui aboutissent à cette machine : jamais prouvables, donc jamais un hôte externe consenti
function isLoopbackAlias(url: URL): boolean {
  const host = url.hostname;
  return /(^|\.)localhost\.*$/.test(host) || host === '0.0.0.0' || host === '[::]'
    || host === '[::ffff:0:0]' || /^\[::(ffff:)?7f[0-9a-f]{2}:[0-9a-f]{1,4}\]$/.test(host);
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
  // Double du registre : un 429 reste respecté même si son écriture a échoué
  const cooldowns = new Map<string, number>();

  const keyOf = (d: Destination) => JSON.stringify([d.providerId, d.model, d.endpoint]);
  const budgetKey = (budgetId: string) => JSON.stringify(['budget', budgetId]);
  const blocked = (reason: GateReason, retryAt: number | null = null): GateOutcome => ({ kind: 'blocked', reason, retryAt });
  const fresh = (checkedAt: number, now: number) => isTime(checkedAt) && checkedAt <= now && now - checkedAt <= ttl;

  // Le relevé le plus récent du triplet, s'il est frais et unique. Un relevé mal daté ou futur
  // disqualifie l'ensemble : l'ignorer laisserait gagner un relevé plus favorable.
  function latest<T extends Destination & { checkedAt: number }>(all: readonly T[], target: Destination, now: number): T | 'conflict' | null {
    const own = all.filter((e) => same(e, target));
    const checkedAt = Math.max(...own.map((e) => e.checkedAt));
    if (!fresh(checkedAt, now)) return null; // couvre aussi l'absence (-Infinity) et NaN
    const newest = own.filter((e) => e.checkedAt === checkedAt);
    return newest.length === 1 ? newest[0] : 'conflict';
  }

  function hasLocalProof(state: LiveState, target: Destination, now: number): boolean {
    if (/[:-]cloud\s*$/i.test(target.model)) return false;
    const proof = latest(state.locals, target, now);
    if (proof === null || proof === 'conflict') return false;
    return state.locals
      .filter((p) => same(p, target) && fresh(p.checkedAt, now))
      .every((p) => p.relayed === false && p.proxied === false);
  }

  // Envois déjà comptés sur ce relevé ; null s'il a été pris avant le dernier envoi sans le compter
  function usedOf(debit: Debit | undefined, checkedAt: number, remaining: number): number | null {
    if (!debit) return 0;
    if (debit.checkedAt === checkedAt && debit.remaining === remaining) return debit.calls;
    return checkedAt > debit.sentAt ? 0 : null;
  }

  function readCost(state: LiveState, target: Destination, book: Book, now: number) {
    const own = latest(state.costs, target, now);
    if (own === null || own === 'conflict') return own;
    const { cost, budgetId } = own;
    if (typeof budgetId !== 'string' || !budgetId || budgetId.trim() !== budgetId || budgetId.length > 200) {
      return { cost, resetAt: null, remaining: null, debits: null, missing: 'budget-unknown' as const };
    }
    if (state.costs.some((c) => same(c, target) && fresh(c.checkedAt, now) && c.budgetId !== budgetId)) return 'conflict';

    // Le quota est celui du compte : son relevé le plus récent prime, quel que soit le modèle mesuré
    const siblings = state.costs.filter((c) => c.budgetId === budgetId);
    const checkedAt = Math.max(...siblings.map((c) => c.checkedAt));
    if (!fresh(checkedAt, now)) return null;
    const [first, ...others] = siblings.filter((c) => c.checkedAt === checkedAt);
    const { remaining, resetAt } = first;
    if (others.some((c) => c.remaining !== remaining || c.resetAt !== resetAt)) return 'conflict';
    if (resetAt !== null && !(isTime(resetAt) && resetAt > now)) return null;
    if (remaining === null || !Number.isSafeInteger(remaining) || remaining < 0) {
      return { cost, resetAt, remaining: null, debits: null, missing: 'quota-unknown' as const };
    }

    // Débit suivi par compte et par destination : renommer le compte ne rend pas un envoi déjà fait
    let used = 0;
    const debits: [string, Debit][] = [];
    for (const key of [budgetKey(budgetId), keyOf(target)]) {
      const debit = book.debits.get(key);
      const calls = usedOf(debit, checkedAt, remaining);
      if (calls === null) return null;
      used = Math.max(used, calls);
      debits.push([key, { checkedAt, remaining, sentAt: Math.max(checkedAt, debit?.sentAt ?? 0), calls: calls + 1 }]);
    }
    return { cost, resetAt, remaining: remaining - used, debits, budgetId };
  }

  // Horloge en panne : NaN périme toutes les preuves
  function clock(): number {
    try {
      const now = deps.now();
      return isTime(now) ? now : NaN;
    } catch {
      return NaN;
    }
  }

  function readLive(): LiveState | null {
    try {
      return deps.readState();
    } catch {
      return null;
    }
  }

  type Check =
    | { block: GateOutcome }
    | { block: null; local: true }
    | { block: null; local: false; book: Book; debits: [string, Debit][]; budgetId: string };

  function check(state: LiveState, target: Destination, url: URL): Check {
    try {
      return evaluate(state, target, url);
    } catch {
      return { block: blocked('state-unavailable') }; // état malformé
    }
  }

  function evaluate(state: LiveState, target: Destination, url: URL): Check {
    const now = clock();
    const local = isLoopback(url);
    // L'adresse ne révèle pas la vraie destination : aucun accord cloud ne peut la couvrir
    if (local ? !hasLocalProof(state, target, now) : isLoopbackAlias(url)) return { block: blocked('local-unverified') };
    if (!local && url.protocol !== 'https:') return { block: blocked('insecure-endpoint') };

    const book = readBook(deps.ledger);
    if (!local && !book) return { block: blocked('ledger-unavailable') };
    const evidence = local ? null : readCost(state, target, book!, now);
    if (evidence === 'conflict') return { block: blocked('evidence-conflict') };
    const declared = Object.prototype.hasOwnProperty.call(state.cooldowns, target.providerId) ? state.cooldowns[target.providerId] : 0;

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
        freeOnly: true,
      },
      {
        now,
        cooldowns: {
          [target.providerId]: Math.max(
            Number.isNaN(Number(declared)) ? 0 : declared, // NaN annulerait les deux autres pauses
            cooldowns.get(target.providerId) ?? 0,
            book?.cooldowns.get(target.providerId) ?? 0,
          ),
        },
        quotas: evidence ? { [target.providerId]: evidence } : {},
      },
    );
    if (!verdict.allowed) return { block: blocked(verdict.reason, verdict.retryAt) };
    if (local) return { block: null, local };
    // La politique pure laisse passer un quota inconnu ; l'intégration ne le peut pas
    if (!evidence?.debits) return { block: blocked(evidence?.missing ?? 'quota-unknown') };
    return { block: null, local, book: book!, debits: evidence.debits, budgetId: evidence.budgetId };
  }

  // Toute écriture emporte aussi les pauses dont une écriture précédente a échoué
  function save(book: Book, now: number): boolean {
    for (const [providerId, until] of cooldowns) {
      book.cooldowns.set(providerId, Math.max(until, book.cooldowns.get(providerId) ?? 0));
    }
    return writeBook(deps.ledger, book, now);
  }

  function rememberCooldown(providerId: string, res: TransportResponse): number | null {
    const now = clock();
    let header: string | null = null;
    try {
      header = res.headers.get('retry-after');
    } catch {
      // En-tête illisible : cooldownUntil applique la pause par défaut à un 429
    }
    const asked = cooldownUntil(res.status, header, now);
    if (!isTime(asked)) return null;
    const retryAt = Math.max(asked, cooldowns.get(providerId) ?? 0); // jamais raccourcie
    cooldowns.set(providerId, retryAt);
    // Un registre illisible n'est pas réécrit : le remettre à zéro rouvrirait les quotas
    const book = readBook(deps.ledger);
    if (book) save(book, now);
    return retryAt;
  }

  function cancel(): void {
    requests = cancelRequest(requests);
    const stopped = active;
    active = null;
    stopped?.controller.abort();
  }

  // À appeler à chaque changement de réglage : coupe l'appel en vol dont la cible ou l'accord a disparu
  function revalidate(): void {
    if (active && !stillWanted(active.target, active.local)) cancel();
  }

  // Après l'envoi, le quota a légitimement baissé ; le choix, l'accord et la preuve locale doivent tenir
  function stillWanted(target: Destination, local: boolean): boolean {
    const now = clock();
    const state = readLive(); // en dernier : rien ne s'exécute entre cette lecture et le verdict
    try {
      if (!state?.selected || !same(state.selected, target)) return false;
      if (local) return hasLocalProof(state, target, now);
      return state.allowCloud === true && state.consents.some((c) => same(c, target));
    } catch {
      return false; // état malformé
    }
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
    if (!acceptsResult(requests, id)) return { kind: 'cancelled' };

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

      const live = () => acceptsResult(requests, id) && !controller.signal.aborted;

      let body = '';
      let valid = false;
      try {
        const built = await Promise.race([(async () => buildBody(target))(), aborted]);
        // toJSON ou un accesseur peut changer le contenu à la sérialisation : seule la chaîne finale est contrôlée
        body = JSON.stringify(built);
        valid = matchesFormat(JSON.parse(body), target, url);
      } catch {
        // valid reste faux ; l'annulation est distinguée juste après
      }
      if (!live()) return cancelled();
      if (!valid) return blocked('payload-invalid');

      // --- Contrôle final : aucun await entre cette lecture et transport() ---
      const state = readLive();
      if (!state) return blocked('state-unavailable');
      if (!state.selected || !same(state.selected, target)) return blocked('target-changed');
      const final = check(state, target, url);
      if (final.block) return final.block;

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (!final.local) {
        let secret: GateSecret | null;
        try {
          secret = deps.readSecret(target.providerId);
        } catch {
          return blocked('not-configured');
        }
        if (secret && !secret.value) return blocked('not-configured');
        try {
          const secrets = [...deps.knownSecrets(), secret?.value ?? ''].map((s) => s.trim()).filter(Boolean);
          // Formes brute, échappée en JSON et encodée dans l'URL
          const forms = secrets.flatMap((s) => [s, JSON.stringify(s).slice(1, -1), encodeURIComponent(s)]);
          if (forms.some((f) => [body, url.href, final.budgetId].some((t) => t.includes(f)))) return blocked('secret-in-payload');
        } catch {
          return blocked('secrets-unavailable');
        }
        if (secret) headers[secret.header] = secret.scheme ? `${secret.scheme} ${secret.value}` : secret.value;
        // Débit écrit avant l'envoi : un arrêt brutal pendant l'appel ne rend pas le quota
        const now = clock();
        for (const [key, debit] of final.debits) {
          final.book.debits.set(key, { ...debit, sentAt: Math.max(debit.sentAt, now) });
        }
        if (!save(final.book, now)) return blocked('ledger-unavailable');
      }

      // Registre et lecture des clés sont des rappels : ils ont pu annuler, révoquer ou changer le choix.
      // Plus aucun rappel entre ce contrôle et transport().
      if (!live() || !stillWanted(target, final.local) || !live()) return cancelled();

      let res: TransportResponse;
      let retryAt: number | null = null;
      try {
        res = await Promise.race([
          deps.transport(url.href, {
            method: 'POST', headers, body, redirect: 'error', credentials: 'omit',
            referrerPolicy: 'no-referrer', cache: 'no-store', signal: controller.signal,
          }).then((r) => {
            // Ici et non après la course : un 429 tardif compte même si l'appel a été annulé
            retryAt = rememberCooldown(target.providerId, r);
            return r;
          }),
          aborted,
        ]);
      } catch {
        if (controller.signal.aborted) return cancelled();
        return { kind: 'failed', reason: 'network', status: null, retryAt: null };
      }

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
      controller.abort(); // libère la connexion d'une réponse jetée ; sans effet sur une réponse déjà lue
      requests = endRequest(requests, id);
      if (active?.controller === controller) active = null;
    }
  }

  return { ask, cancel, revalidate };
}
