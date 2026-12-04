// The home screen catalog: 9 services + 9 modules with the approved texts, the module ordering rule and the
// local search. Dependency-free on purpose (the node test runner imports it directly: npm test).
export type ServiceId = 'kapcsolatkereso' | 'kedvezmenyek' | 'podcast-studio' | 'targyalo' | 'mszl' | 'matcha' | 'mentorprogram' | 'tudastar' | 'sos-help';
export type ModuleId = 'alapcsomag' | 'grow' | 'focus' | 'balance' | 'base' | 'flow' | 'men' | 'women' | 'adventures';
export type ResourceKey = `service:${ServiceId}` | `module:${ModuleId}`;

export type AccessDecision = { status: 'available' } | { status: 'locked'; reason?: 'missing_subscription' | 'missing_membership' | 'expired' };

export interface CatalogTile {
  key: ResourceKey;
  id: ServiceId | ModuleId;
  kind: 'service' | 'module';
  title: string;
  description: string;
  baseOrder: number;
  /** Decorative tile background; null = no official photo yet, a gradient stands in (see FeatureTile). */
  imageAsset: string | null;
  iconKey: string;
  /** Two gradient stops standing in for the missing tile photo. */
  tint: [string, string];
  destination: string;
  informationDestination: string;
  /** Approved access sentence for the info page; null = sales copy not approved yet. */
  accessNote: string | null;
}

const APP_BASE_NOTE = 'Az app-alapelőfizetés része.';
const svc = (id: ServiceId, order: number, title: string, description: string, iconKey: string, tint: [string, string], appBase: boolean): CatalogTile => ({
  key: `service:${id}`, id, kind: 'service', title, description, baseOrder: order, imageAsset: null, iconKey, tint,
  destination: `/services/${id}`, informationDestination: `/services/${id}/info`, accessNote: appBase ? APP_BASE_NOTE : null,
});
const mod = (id: ModuleId, order: number, title: string, description: string, iconKey: string, tint: [string, string]): CatalogTile => ({
  key: `module:${id}`, id, kind: 'module', title, description, baseOrder: order, imageAsset: null, iconKey, tint,
  destination: `/modules/${id}`, informationDestination: `/modules/${id}/info`, accessNote: null,
});

/** Fixed order for every user; never re-sorted by access. */
export const SERVICES: readonly CatalogTile[] = [
  svc('kapcsolatkereso', 1, 'Kapcsolatkereső', 'Itt tudod felvenni a kapcsolatot a többiekkel.', 'handshake', ['#1E5A8A', '#0B2E4F'], true),
  svc('kedvezmenyek', 2, 'Kedvezmények', 'Exkluzív ZBC partnerajánlatok.', 'gift', ['#7A3E8F', '#2E1540'], true),
  svc('podcast-studio', 3, 'Podcast stúdió', 'Foglalj kedvezményesen podcast stúdiót.', 'microphone', ['#8A2E3E', '#3A1018'], true),
  svc('targyalo', 4, 'Tárgyaló', 'Nincs hol tárgyalnod? Foglalj kedvezményesen.', 'meeting', ['#1F6B5A', '#0B2E27'], true),
  svc('mszl', 5, 'MSZL', 'Ismerd meg a Megbízható Szakemberek Listáját.', 'pen', ['#8A6A1E', '#3A2A08'], true),
  svc('matcha', 6, 'Matcha', 'Bővítsd üzleti kapcsolataid számát.', 'coffee', ['#4E7A2E', '#1E3310'], false),
  svc('mentorprogram', 7, 'Mentorprogram', 'Mentorálnál, vagy mentort keresel? Itt a helyed.', 'mentor', ['#2E5A8A', '#10253A'], false),
  svc('tudastar', 8, 'Tudástár', 'Fontos tananyagok vállalkozóknak.', 'books', ['#6B3E2E', '#2E1810'], false),
  svc('sos-help', 9, 'SOS HELP', 'Gyors támogatás váratlan üzleti helyzetekben.', 'lighthouse', ['#8A4A1E', '#3A1E08'], false),
];

/** Base order; the displayed order comes from sortModules(). */
export const MODULES: readonly CatalogTile[] = [
  mod('alapcsomag', 0, 'Alapcsomag', 'A ZBC alaptagság minden előnye és funkciója.', 'package', ['#1E4A7A', '#0B1F36']),
  mod('grow', 1, 'GROW', 'Növekedés, skálázás, új piacok.', 'grow', ['#2E7A4E', '#0F3320']),
  mod('focus', 2, 'FOCUS', 'Fókusz, prioritások, hatékonyság.', 'focus', ['#7A5A1E', '#33250A']),
  mod('balance', 3, 'BALANCE', 'Teljesítmény és jóllét egyensúlyban.', 'balance', ['#2E6A7A', '#0F2C33']),
  mod('base', 4, 'BASE', 'Erős alapok, tudatos üzlet.', 'base', ['#5A4A7A', '#241C33']),
  mod('flow', 5, 'FLOW', 'Töltsd a szabadidőd ZBC-tagokkal.', 'flow', ['#1E7A7A', '#0A3333']),
  mod('men', 6, 'MEN', 'Férfi vezetők közössége.', 'men', ['#3E4E7A', '#181F33']),
  mod('women', 7, 'WOMEN', 'Női vezetők közössége.', 'women', ['#7A2E5A', '#331224']),
  mod('adventures', 8, 'ADVENTURES', 'Ötletgazda–befektető–kivitelező közvetítés.', 'adventures', ['#7A3E1E', '#33190A']),
];

export const CATALOG: readonly CatalogTile[] = [...SERVICES, ...MODULES];
export const tileByKey = (key: string) => CATALOG.find((t) => t.key === key) ?? null;
export const serviceById = (id: string) => SERVICES.find((t) => t.id === id) ?? null;
export const moduleById = (id: string) => MODULES.find((t) => t.id === id) ?? null;

/** Missing or malformed decisions never unlock anything. */
export function decisionFor(decisions: Record<string, AccessDecision> | null | undefined, key: ResourceKey): AccessDecision {
  const d = decisions?.[key];
  if (d && d.status === 'available') return d;
  return d && d.status === 'locked' ? d : { status: 'locked' };
}

/** Alapcsomag always first, then available modules, then locked ones; base order inside each group. */
export function sortModules(decisions: Record<string, AccessDecision> | null | undefined): CatalogTile[] {
  const rank = (t: CatalogTile) => (t.id === 'alapcsomag' ? -1 : decisionFor(decisions, t.key).status === 'available' ? 0 : 1);
  return [...MODULES].sort((a, b) => rank(a) - rank(b) || a.baseOrder - b.baseOrder);
}

/** Case- and accent-insensitive fold ("Tárgyaló" -> "targyalo"). */
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Name + short description search over the 18 tiles; catalog order is preserved. */
export function searchCatalog(q: string): CatalogTile[] {
  const n = fold(q.trim());
  if (!n) return [];
  return CATALOG.filter((t) => fold(t.title).includes(n) || fold(t.description).includes(n));
}

/** Where a tap on a tile (or a search hit) goes: the working page when available, the info page otherwise. */
export const tileHref = (t: CatalogTile, d: AccessDecision) => (d.status === 'available' ? t.destination : t.informationDestination);
