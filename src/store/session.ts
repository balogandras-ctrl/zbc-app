// Who is signed in. Supabase Auth owns the session (tokens, refresh, storage); this store keeps the member profile
// next to it so screens can read `user` synchronously.
import { create } from 'zustand';
import { api } from '@/api/client';
import type { Member } from '@/api/types';
import { supabase } from '@/integrations/supabase/client';
import { queryClient } from '@/lib/queryClient';

interface SessionState {
  hydrated: boolean;
  user: Member | null;
  /** Reads the stored session once at start-up and follows sign-in / sign-out from then on. */
  hydrate: () => Promise<void>;
  setUser: (u: Member) => void;
  /** Re-reads the profile (role, tier, verification changed elsewhere); null when signed out. */
  refresh: () => Promise<Member | null>;
  signOut: () => Promise<void>;
}

let started = false;

export const useSession = create<SessionState>((set, get) => ({
  hydrated: false,
  user: null,
  hydrate: async () => {
    if (started) return;   // React StrictMode runs effects twice in development
    started = true;
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session) set({ user: await api.me() });
    } catch { /* offline or revoked: start signed out, the login screen explains */ }
    set({ hydrated: true });
    supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') { queryClient.clear(); set({ user: null }); }
      // no awaited Supabase call inside this callback (it would deadlock the auth lock): defer the profile read
      else if (event === 'SIGNED_IN' || event === 'USER_UPDATED') setTimeout(() => { get().refresh().catch(() => {}); }, 0);
    });
  },
  setUser: (u) => set({ user: u }),
  refresh: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return null;
    const u = await api.me();
    set({ user: u });
    return u;
  },
  signOut: async () => {
    await api.logout().catch(() => {});
    queryClient.clear();   // another account in this browser never sees cached contacts
    set({ user: null });
  },
}));
