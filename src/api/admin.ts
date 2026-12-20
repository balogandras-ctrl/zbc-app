// Admin page calls. Every function checks the ADMIN role on the server (private.admin_me in the migration).
import { MODULES, SERVICES } from '@/lib/catalog';
import { rpc } from './client';
import type { ClubEvent, EventAudience, MemberSummary, Role, Tier } from './types';

export interface AdminUser {
  id: string; email: string; role: Role; membershipTier: Tier; tags: string[]; appBaseUntil: string | null; entitlements: string[];
  emailVerified: boolean; fullName: string | null; companyName: string | null; photoUrl: string | null; deleted: boolean; createdAt: string;
}
export type AdminUserPatch = Partial<Pick<AdminUser, 'role' | 'membershipTier' | 'tags' | 'appBaseUntil' | 'entitlements'>>;
export interface AdminStats {
  members: number; verified: number; active30: number; active7: number; cards: number; cardValue: number; cards30: number;
  connections: number; messages: number; messages30: number; upcomingEvents: number;
  topKeti: MemberSummary[]; topGiven: MemberSummary[]; topReceived: MemberSummary[];
}
export type AdminEvent = Omit<ClubEvent, 'attending'>;
export interface EventInput { title: string; description: string | null; location: string | null; startsAt: string; endsAt: string | null; audience: EventAudience }
export interface AllowedMember { id: string; email: string; fullName: string | null; used: boolean; createdAt: string }

/** What an admin can grant one by one: the services outside the app base subscription and every module. */
export const ENTITLEMENTS = [...SERVICES.slice(5), ...MODULES].map((t) => ({ key: t.key as string, title: t.title }));

export const adminApi = {
  users: (q = '') => rpc<{ items: AdminUser[]; total: number }>('admin_users', { p_q: q, p_limit: 200, p_offset: 0 }),
  updateUser: (id: string, patch: AdminUserPatch) => rpc<AdminUser>('admin_update_user', { p_id: id, p_patch: patch }),
  stats: () => rpc<AdminStats>('admin_stats'),
  events: () => rpc<{ items: AdminEvent[] }>('admin_events'),
  saveEvent: (id: string | null, event: EventInput) => rpc<AdminEvent>('admin_save_event', { p_id: id, p_event: event }),
  deleteEvent: (id: string) => rpc<{ ok: true }>('admin_delete_event', { p_id: id }),
  allowed: () => rpc<AllowedMember[]>('admin_allowed_members'),
  addAllowed: (email: string, fullName: string) => rpc<{ ok: true }>('admin_add_allowed_member', { p_email: email, p_full_name: fullName }),
  removeAllowed: (id: string) => rpc<{ ok: true }>('admin_remove_allowed_member', { p_id: id }),
};
