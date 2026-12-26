export type ProviderLocality = 'builtin' | 'device' | 'cloud';
// builtin : moteur intégré sans réseau ; cloud : tout service externe
// device : modèle exécuté sur la machine. Une adresse hors boucle locale ou un modèle relayé
// par Ollama vers son cloud doit être déclaré 'cloud' par l'appelant, sinon le consentement est contourné.
export type RouteCost = 'free' | 'paid' | 'unknown';

export interface ProviderRoute {
  id: string;
  providerId: string;
  model: string;
  locality: ProviderLocality;
  cost: RouteCost; // 'unknown' tant que l'appelant ne l'a pas vérifié
  configured: boolean;
  available: boolean | null; // null : non vérifié
}

export interface RoutingPolicy {
  allowCloud: boolean;
  consentedProviderIds: readonly string[];
  freeOnly: boolean;
}

// Gelé : la valeur est partagée, une mutation ouvrirait le cloud à tous les appelants
export const DEFAULT_ROUTING_POLICY: RoutingPolicy = Object.freeze({
  allowCloud: false,
  consentedProviderIds: Object.freeze([] as string[]),
  freeOnly: true,
});

export interface ProviderQuota {
  remaining: number | null;
  resetAt: number | null;
}

export interface RoutingRuntime {
  now: number;
  cooldowns: Readonly<Record<string, number>>;
  quotas: Readonly<Record<string, ProviderQuota>>;
}

export type BlockReason =
  | 'unknown-route'
  | 'cloud-disabled'
  | 'consent-required'
  | 'not-configured'
  | 'unavailable'
  | 'paid-blocked'
  | 'cost-unknown'
  | 'cooldown'
  | 'quota-exhausted';

export type RouteVerdict =
  | { allowed: true }
  | { allowed: false; reason: BlockReason; retryAt: number | null };

export type RouteDecision =
  | { kind: 'use'; route: ProviderRoute }
  | { kind: 'blocked'; reason: BlockReason; retryAt: number | null; localAlternatives: ProviderRoute[] };

function block(reason: BlockReason, retryAt: number | null = null): RouteVerdict {
  return { allowed: false, reason, retryAt };
}

// Ignore les propriétés héritées ('constructor', '__proto__')
function own<T>(record: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
}

export function evaluateRoute(
  route: ProviderRoute,
  policy: RoutingPolicy,
  runtime: RoutingRuntime,
): RouteVerdict {
  if (route.locality === 'builtin') return { allowed: true };

  // Toute localité autre que 'device' est traitée comme externe, par prudence
  if (route.locality !== 'device') {
    if (!policy.allowCloud) return block('cloud-disabled');
    if (!policy.consentedProviderIds.includes(route.providerId)) return block('consent-required');
  }
  if (!route.configured) return block('not-configured');
  if (route.available === false) return block('unavailable');
  if (policy.freeOnly && route.cost !== 'free') {
    return block(route.cost === 'paid' ? 'paid-blocked' : 'cost-unknown');
  }

  const cooldownEnd = own(runtime.cooldowns, route.providerId);
  if (cooldownEnd !== undefined && cooldownEnd > runtime.now) return block('cooldown', cooldownEnd);

  const quota = own(runtime.quotas, route.providerId);
  if (
    quota &&
    quota.remaining !== null &&
    quota.remaining <= 0 &&
    (quota.resetAt === null || quota.resetAt > runtime.now)
  ) {
    return block('quota-exhausted', quota.resetAt);
  }
  return { allowed: true };
}

export function selectRoute(
  selectedRouteId: string | null,
  routes: readonly ProviderRoute[],
  policy: RoutingPolicy,
  runtime: RoutingRuntime,
): RouteDecision {
  const allowed = (r: ProviderRoute) => evaluateRoute(r, policy, runtime).allowed;
  const localAlternatives = () => {
    const usable = routes.filter((r) => r.id !== selectedRouteId && allowed(r));
    return [
      ...usable.filter((r) => r.locality === 'device'),
      ...usable.filter((r) => r.locality === 'builtin'),
    ];
  };
  const blocked = (reason: BlockReason, retryAt: number | null = null): RouteDecision => ({
    kind: 'blocked',
    reason,
    retryAt,
    localAlternatives: localAlternatives(),
  });

  if (selectedRouteId !== null) {
    // Choix explicite : jamais de remplacement automatique
    const route = routes.find((r) => r.id === selectedRouteId);
    if (!route) return blocked('unknown-route');
    const verdict = evaluateRoute(route, policy, runtime);
    return verdict.allowed ? { kind: 'use', route } : blocked(verdict.reason, verdict.retryAt);
  }

  const route =
    routes.find((r) => r.locality === 'device' && r.available === true && allowed(r)) ??
    routes.find((r) => r.locality === 'builtin');
  return route ? { kind: 'use', route } : blocked('unknown-route');
}

export const DEFAULT_COOLDOWN_MS = 60_000;

const MAX_TIME_MS = 8.64e15;
const IMF_FIXDATE =
  /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/;

export function parseRetryAfter(header: string | null | undefined, now: number): number | null {
  if (header === null || header === undefined) return null;
  const value = header.trim();

  if (/^\d+$/.test(value)) {
    const at = now + Number(value) * 1000;
    return Number.isFinite(at) && at <= MAX_TIME_MS ? at : null;
  }

  if (!IMF_FIXDATE.test(value)) return null;
  const at = Date.parse(value);
  // L'aller-retour rejette les dates impossibles (31 février) et les jours de semaine faux
  if (!Number.isFinite(at) || new Date(at).toUTCString() !== value) return null;
  return Math.max(at, now);
}

export function cooldownUntil(
  status: number,
  retryAfter: string | null | undefined,
  now: number,
): number | null {
  if (status === 429) return parseRetryAfter(retryAfter, now) ?? now + DEFAULT_COOLDOWN_MS;
  if (status === 503) return parseRetryAfter(retryAfter, now);
  return null;
}

export interface RequestState {
  lastId: number;
  activeId: number | null;
}

export const IDLE_REQUEST_STATE: RequestState = Object.freeze({ lastId: 0, activeId: null });

export function beginRequest(s: RequestState): RequestState {
  const id = s.lastId + 1;
  return { lastId: id, activeId: id };
}

export function endRequest(s: RequestState, id: number): RequestState {
  return s.activeId === id ? { lastId: s.lastId, activeId: null } : s;
}

export function cancelRequest(s: RequestState): RequestState {
  return { lastId: s.lastId, activeId: null };
}

export function acceptsResult(s: RequestState, id: number): boolean {
  return s.activeId === id;
}
