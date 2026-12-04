// The access rules of the home catalog, as tested by npm test. The app itself asks the server: the same rules live
// in SQL (private.resolve_access in supabase/migrations); keep the two in sync.
import { MODULES, SERVICES, type AccessDecision, type ResourceKey } from './catalog.ts'; // extension: node --test imports this file directly

export interface EntitlementFacts { id: string; appBaseUntil: string | null; entitlements: string[] }

export const FREE_SERVICES = ['kapcsolatkereso'];   // open to every member
export const APP_BASE_SERVICES = SERVICES.slice(0, 5).map((s) => s.id);

export const hasActiveAppBase = (f: EntitlementFacts, now = new Date()) => !!f.appBaseUntil && new Date(f.appBaseUntil).getTime() > now.getTime();

export function resolveAccess(f: EntitlementFacts, now = new Date()) {
  const appBase = hasActiveAppBase(f, now);
  const has = (key: string) => f.entitlements.includes(key);
  const decisions = {} as Record<ResourceKey, AccessDecision>;
  for (const s of SERVICES) {
    if (FREE_SERVICES.includes(s.id)) decisions[s.key] = { status: 'available' };
    else if (APP_BASE_SERVICES.includes(s.id)) decisions[s.key] = appBase ? { status: 'available' } : { status: 'locked', reason: f.appBaseUntil ? 'expired' : 'missing_subscription' };
    else decisions[s.key] = has(s.key) ? { status: 'available' } : { status: 'locked', reason: 'missing_subscription' };
  }
  for (const m of MODULES) decisions[m.key] = has(m.key) ? { status: 'available' } : { status: 'locked', reason: 'missing_membership' };
  return {
    userId: f.id,
    evaluatedAt: now.toISOString(),
    decisions,
    canPurchaseMatcha: appBase,
    canRegisterForMatchaEvent: has('service:matcha') || has('module:grow'),
  };
}
