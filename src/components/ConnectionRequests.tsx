// Connection requests waiting for my answer, with the accept / decline actions. Used by the Kapcsolatkereső page
// and by the notifications screen; both read the same server list, so answering in one place clears the other.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '@/api/client';
import type { Card } from '@/api/types';
import { Avatar } from './CardView';
import { ZbcButton } from './ui';

export interface IncomingRequest { id: string; from: Card; createdAt: string }

/** Invalidates everything a request answer changes: the bell, the finder, the collection. */
export function useRequestAnswer(onNotice: (msg: string | null) => void) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const done = (msg: string | null) => { onNotice(msg); for (const k of ['connections', 'notifications', 'contacts', 'contact-count']) qc.invalidateQueries({ queryKey: [k] }); };
  const onError = (e: unknown) => {
    if (e instanceof ApiError && e.code === 'PROFILE_INCOMPLETE') { navigate('/profile-setup?returnTo=%2Fnotifications', { replace: true }); return; }
    onNotice(e instanceof Error ? e.message : 'Hiba történt.');
  };
  const accept = useMutation({ mutationFn: (id: string) => api.connectionAccept(id), onSuccess: (r) => done(r.status === 'accepted' ? `${r.contact.fullName} névjegye a gyűjteményedben van.` : null), onError });
  const decline = useMutation({ mutationFn: (id: string) => api.connectionDecline(id), onSuccess: () => done(null), onError });
  return { accept, decline, busy: accept.isPending || decline.isPending };
}

export function IncomingRequests({ items, title = 'Kapcsolódási kérések' }: { items: IncomingRequest[]; title?: string | null }) {
  const [notice, setNotice] = useState<string | null>(null);
  const { accept, decline, busy } = useRequestAnswer(setNotice);
  if (!items.length && !notice) return null;
  return (
    <div className="flex flex-col gap-2">
      {!!title && !!items.length && <h2 className="text-base font-bold text-white">{title} ({items.length})</h2>}
      {items.map((r) => (
        <div key={r.id} className="flex items-center gap-2.5 rounded-xl border border-line bg-panel p-2.5">
          <Avatar uri={r.from.photoUrl} name={r.from.fullName} size={44} tier={r.from.tier} />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-ink-20">{r.from.fullName}</p>
            <p className="text-xs text-ink-50">{[r.from.jobTitle, r.from.companyName].filter(Boolean).join(' · ') || 'szeretne kapcsolódni veled'}</p>
          </div>
          <ZbcButton title="Elfogadom" onPress={() => accept.mutate(r.id)} loading={busy} className="!px-2.5" />
          <ZbcButton title="Nem" variant="outline" onPress={() => decline.mutate(r.id)} loading={busy} className="!px-2.5" />
        </div>
      ))}
      {!!notice && <p className="t-body !text-gold">{notice}</p>}
    </div>
  );
}
