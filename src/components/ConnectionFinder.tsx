// Kapcsolatkereső page body: requests waiting for my answer, directory search, one action per member by relation.
// An accepted request puts both cards into the collections.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MagnifyingGlass } from '@phosphor-icons/react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '@/api/client';
import type { ConnectionHit, Relation } from '@/api/types';
import { colors } from '@/theme';
import { Avatar } from './CardView';
import { IncomingRequests } from './ConnectionRequests';
import { ErrorText, Spinner } from './ui';

const ACTION: Record<Relation, string> = { none: 'Kapcsolódás', pending_out: 'Kérés elküldve', pending_in: 'Elfogadom', contact: 'Névjegy' };

export function ConnectionFinder() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const requests = useQuery({ queryKey: ['connections', 'requests'], queryFn: () => api.connectionRequests() });
  const hits = useQuery({ queryKey: ['connections', 'search', q.trim()], queryFn: () => api.connectionSearch(q.trim()), staleTime: 15_000 });
  const done = (msg: string | null) => { setNotice(msg); setError(null); for (const k of ['connections', 'notifications', 'contacts', 'contact-count']) qc.invalidateQueries({ queryKey: [k] }); };
  const onError = (e: unknown) => {
    if (e instanceof ApiError && e.code === 'PROFILE_INCOMPLETE') { navigate('/profile-setup?returnTo=%2Fservices%2Fkapcsolatkereso', { replace: true }); return; }
    setError(e instanceof Error ? e.message : 'Hiba történt.');
  };
  const ask = useMutation({ mutationFn: (id: string) => api.connectionRequest(id), onSuccess: (r) => done(r.status === 'accepted' ? `${r.contact.fullName} már kérte a kapcsolatot: a névjegyek kicserélődtek.` : 'Kérés elküldve. Amint a másik fél elfogadja, mindketten megkapjátok egymás névjegyét.'), onError });
  const accept = useMutation({ mutationFn: (id: string) => api.connectionAccept(id), onSuccess: (r) => done(r.status === 'accepted' ? `${r.contact.fullName} névjegye a gyűjteményedben van.` : null), onError });
  const busy = ask.isPending || accept.isPending;

  const act = (h: ConnectionHit) => {
    if (h.relation === 'contact') navigate(`/contacts/${h.id}`);
    else if (h.relation === 'pending_in' && h.requestId) accept.mutate(h.requestId);
    else if (h.relation === 'none') ask.mutate(h.id);
  };

  return (
    <div className="flex flex-col gap-3.5">
      <IncomingRequests items={requests.data?.incoming ?? []} />
      <label className="flex min-h-12 items-center gap-2 rounded-xl border border-line bg-panel px-3 focus-within:border-gold">
        <MagnifyingGlass size={20} color={colors.gray50} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Keresés név vagy cég szerint" aria-label="Tagok keresése" autoCorrect="off"
          className="min-w-0 flex-1 bg-transparent py-2.5 text-[15px] text-white placeholder:text-ink-60 focus:outline-none" />
      </label>
      {!!notice && <p className="t-body !text-gold">{notice}</p>}
      <ErrorText>{error}</ErrorText>
      {hits.isLoading ? <Spinner className="self-center" /> : hits.isError ? <ErrorText>A tagok listáját nem sikerült betölteni.</ErrorText> : (
        <div className="flex flex-col gap-2">
          {hits.data?.length === 0 && <p className="text-xs text-ink-50">Nincs találat.</p>}
          {hits.data?.map((h) => (
            <div key={h.id} className="flex items-center gap-2.5 rounded-xl border border-line bg-panel p-2.5">
              <Avatar uri={h.photoUrl} name={h.fullName} size={44} tier={h.tier} />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-ink-20">{h.fullName}</p>
                {!!(h.jobTitle || h.companyName) && <p className="text-xs text-ink-50">{[h.jobTitle, h.companyName].filter(Boolean).join(' · ')}</p>}
              </div>
              <button type="button" onClick={() => act(h)} disabled={busy || h.relation === 'pending_out'}
                className={`min-w-24 rounded-full border border-gold-dark px-3 py-2 text-center text-[13px] font-semibold active:opacity-80 ${h.relation === 'none' ? 'bg-gold text-ink-black' : 'text-gold'} ${h.relation === 'pending_out' ? 'opacity-60' : ''}`}>
                {ACTION[h.relation]}
              </button>
            </div>
          ))}
        </div>
      )}
      {!!requests.data?.outgoing.length && <p className="text-xs text-ink-50">Válaszra vár: {requests.data.outgoing.map((r) => r.to.fullName).join(', ')}</p>}
    </div>
  );
}
