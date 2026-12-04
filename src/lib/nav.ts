// Where to send the member after login / verification / profile setup, with a safe "return to" target.
import type { Member } from '@/api/types';

/** Only in-app paths are accepted as a return target (no "//host", no schemes). */
export function safeReturnTo(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  if (!v.startsWith('/') || v.startsWith('//') || v.includes('\\') || /[\r\n]/.test(v)) return null;
  if (/^\/(q\/[A-Za-z0-9_-]+|community|events|messages(\/[A-Za-z0-9-]+)?|profile|gratitude|contacts(\/[A-Za-z0-9-]+)?|stats|(services|modules)(\/[a-z-]+(\/info)?)?|notifications|partner-appearances|share|profile-setup|admin)?$/.test(v)) return v;
  return null;
}

/** Verification first, then the mandatory card fields, then the return target or the home page. */
export function nextRoute(user: Member, returnTo?: string | null): string {
  const rt = safeReturnTo(returnTo);
  const q = rt ? `?returnTo=${encodeURIComponent(rt)}` : '';
  if (!user.emailVerified) return `/verify-email${q}`;
  if (!user.profileComplete) return `/profile-setup${q}`;
  return rt ?? '/';
}
