// Hálakártya: send one (search a member, 1..5 value, the reason, live card preview, thank-you popup), browse the
// received / sent cards (opening "Kapott" marks them seen, so they leave the bell) and the own numbers.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, newId } from '@/api/client';
import type { MemberSummary } from '@/api/types';
import { AppHeader } from '@/components/AppHeader';
import { GratitudeCardView } from '@/components/GratitudeCardView';
import { fmt, StatTile } from '@/components/Stats';
import { ErrorText, Spinner, ZbcButton, ZbcInput, ZbcTextarea } from '@/components/ui';
import { useSession } from '@/store/session';

const SEG_TEXT = 'text-sm font-semibold';

export default function GratitudeScreen() {
  const me = useSession((s) => s.user);
  const paramTab = useSearchParams()[0].get('tab');
  const [tab, setTab] = useState<'send' | 'cards' | 'stats'>(paramTab === 'cards' ? 'cards' : 'send');
  useEffect(() => { if (paramTab === 'cards') setTab('cards'); }, [paramTab]);
  const [query, setQuery] = useState('');
  const [recipient, setRecipient] = useState<MemberSummary | null>(null);
  const [value, setValue] = useState(0);
  const [message, setMessage] = useState('');
  const [thanks, setThanks] = useState(false);
  const [sent, setSent] = useState<{ recipient: MemberSummary; value: number; message: string } | null>(null);   // the card shown in the thank-you popup

  const members = useQuery({ queryKey: ['members', query], queryFn: () => api.searchMembers(query), enabled: query.trim().length > 0 && !recipient });
  const send = useMutation({
    mutationFn: () => api.sendCard(recipient!.id, value, message, newId()),
    onSuccess: () => { setSent({ recipient: recipient!, value, message }); setRecipient(null); setQuery(''); setValue(0); setMessage(''); setThanks(true); setTimeout(() => setThanks(false), 6000); },
  });
  const valid = !!recipient && value >= 1 && message.trim().length > 0;
  const sender = me ? { fullName: me.fullName, companyName: me.companyName, photoUrl: me.photoUrl } : null;

  return (
    <div className="flex min-h-full flex-col bg-navy">
      <AppHeader title="Hálakártya" />
      <div className="mx-4 mt-1 flex rounded-[10px] border border-line bg-panel p-[3px]">
        {([['send', 'Küldés'], ['cards', 'Kártyáim'], ['stats', 'Statisztikám']] as const).map(([k, label]) => (
          <button key={k} type="button" onClick={() => setTab(k)} aria-pressed={tab === k} className={`flex-1 rounded-lg py-[7px] ${SEG_TEXT} ${tab === k ? 'bg-gold text-ink-black' : 'text-gold'}`}>{label}</button>
        ))}
      </div>
      {tab === 'cards' ? <CardsList /> : tab === 'stats' ? <MyNumbers /> : (
        <form className="flex flex-col gap-4 p-5" onSubmit={(e) => { e.preventDefault(); if (valid && !send.isPending) send.mutate(); }}>
          <p className="t-body text-center">Hálakártya küldés</p>
          <GratitudeCardView recipient={recipient} value={value} message={message} sender={sender} />

          <ZbcInput
            placeholder="Kezdd el beírni a nevet..."
            aria-label="Címzett keresése"
            value={recipient ? recipient.fullName ?? '' : query}
            onChangeText={(t) => { setRecipient(null); setQuery(t); }}
          />
          {!recipient && query.trim().length > 0 && (
            <div className="-mt-2 flex flex-col rounded border border-line bg-panel">
              {!members.data?.length && <p className="t-body p-2.5 !text-ink-50">{members.isLoading ? 'Keresés…' : 'Nincs találat'}</p>}
              {members.data?.map((m) => (
                <button key={m.id} type="button" onClick={() => setRecipient(m)} className="flex flex-col border-b border-line/50 px-3 py-2.5 text-left last:border-b-0 hover:bg-line">
                  <span className="t-body">{m.fullName}</span>
                  {!!m.companyName && <span className="t-label">{m.companyName}</span>}
                </button>
              ))}
            </div>
          )}

          <p className="t-label">Mennyit ért a segítség? (1–5)</p>
          <div className="flex items-center gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" onClick={() => setValue(n)} aria-label={`${n} pont`} aria-pressed={value === n}
                className={`flex h-10 w-10 items-center justify-center rounded-full border border-gold-deep font-semibold ${value >= n ? 'bg-gold-deep text-ink-black' : 'bg-panel text-ink-20'}`}>{n}</button>
            ))}
            <span className="t-body ml-2 min-w-5">{value || ''}</span>
          </div>

          <ZbcTextarea placeholder="Miért vagy hálás?" aria-label="Miért vagy hálás?" value={message} onChangeText={setMessage} className="!min-h-24" />
          <ErrorText>{send.error ? (send.error.message || 'Nem sikerült elküldeni. Próbáld újra.') : null}</ErrorText>
          <ZbcButton type="submit" title="Beküldés" loading={send.isPending} className={`min-w-40 self-center ${valid ? '!border-gold-deep !bg-gold-deep' : '!border-ink-60 !bg-ink-60'}`} />
        </form>
      )}

      {thanks && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[rgba(82,82,82,0.6)] p-6" role="dialog" aria-modal="true" aria-label="Köszönjük!">
          <div className="flex w-full max-w-[440px] flex-col gap-3 rounded-lg bg-white p-5">
            <h2 className="text-center text-xl font-semibold text-ink-black">Köszönjük!</h2>
            {sent && <GratitudeCardView recipient={sent.recipient} value={sent.value} message={sent.message} sender={sender} />}
            <p className="text-center text-base font-bold leading-[22px] text-ink-black">A hálakártyád megérkezett.</p>
            <p className="text-center text-base leading-[22px] text-ink-black">Egy vállalkozói közösség értékét az adja, hogy a tagjai észreveszik és megköszönik egymás segítségét.</p>
            <p className="text-center text-base font-bold leading-[22px] text-ink-black">Hálásak vagyunk, hogy Te is hozzájárulsz ehhez.</p>
            <ZbcButton title="Bezárom" variant="outline" onPress={() => setThanks(false)} className="mt-2.5" />
          </div>
        </div>
      )}
    </div>
  );
}

/** Kapott / Küldött cards as cards; opening Kapott marks them seen. */
function CardsList() {
  const [box, setBox] = useState<'received' | 'sent'>('received');
  const qc = useQueryClient();
  const list = useInfiniteQuery({ queryKey: ['cards', box], queryFn: ({ pageParam }) => api.cards(box, pageParam), initialPageParam: null as string | null, getNextPageParam: (l) => l.nextCursor });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const unseen = box === 'received' && items.some((c) => !c.seenAt);
  useEffect(() => { if (unseen) api.cardsSeen().then(() => qc.invalidateQueries({ queryKey: ['notifications'] })).catch(() => {}); }, [unseen, qc]);
  return (
    <div className="flex flex-col gap-3.5 p-4 pb-10">
      <div className="mb-1 flex gap-2">
        {(['received', 'sent'] as const).map((b) => (
          <button key={b} type="button" onClick={() => setBox(b)} aria-pressed={box === b} className={`rounded-full border border-gold-dark px-3.5 py-1.5 ${SEG_TEXT} ${box === b ? 'bg-gold text-ink-black' : 'text-gold'}`}>{b === 'received' ? 'Kapott' : 'Küldött'}</button>
        ))}
      </div>
      {items.length === 0 && (list.isLoading ? <Spinner className="mt-[30px] self-center" /> : list.isError ? <ErrorText>{list.error.message || 'Nem sikerült betölteni.'}</ErrorText> : <p className="t-body mt-5 text-center !text-ink-50">{box === 'received' ? 'Még nem kaptál hálakártyát.' : 'Még nem küldtél hálakártyát.'}</p>)}
      {items.map((item) => (
        <div key={item.id} className="flex flex-col gap-1">
          {box === 'received' && !item.seenAt && <span className="t-small !text-gold-active">Új</span>}
          <GratitudeCardView recipient={item.recipient} value={item.valuePoints} message={item.message} sender={item.sender} date={new Date(item.createdAt)} />
        </div>
      ))}
      {list.hasNextPage && <ZbcButton title="Továbbiak betöltése" variant="outline" loading={list.isFetchingNextPage} onPress={() => list.fetchNextPage()} />}
    </div>
  );
}

/** The own numbers from my_stats, with the full statistics one click away. */
function MyNumbers() {
  const navigate = useNavigate();
  const stats = useQuery({ queryKey: ['stats', 'me'], queryFn: () => api.myStats() });
  const s = stats.data;
  if (!s) return stats.isLoading ? <Spinner className="mt-[30px] self-center" /> : <div className="flex flex-col gap-2.5 p-4"><ErrorText>{stats.error?.message || 'Nem sikerült betölteni.'}</ErrorText><ZbcButton title="Újra" variant="outline" onPress={() => stats.refetch()} /></div>;
  return (
    <div className="flex flex-col gap-3 p-4 pb-10">
      <div className="flex flex-col items-center gap-1 rounded-2xl border border-gold-dark bg-panel p-4">
        <span className="text-xs font-semibold tracking-[1.5px] text-ink-40">KÉTI · A TE INDEXED</span>
        <span className="text-[40px] font-bold leading-tight text-gold-active">{fmt(s.me.ketiScore)}</span>
        <span className="text-sm text-ink-30">{s.rank}. hely a {s.memberCount} tag között</span>
      </div>
      <div className="flex gap-2.5">
        <StatTile label="Adott kártya" value={s.givenCards} hint={`${fmt(s.givenValue)} pont`} />
        <StatTile label="Kapott kártya" value={s.receivedCards} hint={`${fmt(s.receivedValue)} pont`} />
      </div>
      <div className="flex gap-2.5">
        <StatTile label="Átlagos kapott érték" value={s.receivedCards ? fmt(s.receivedValue / s.receivedCards) : '–'} hint="pont / kártya" />
        <StatTile label="Klubon belül" value={`${s.totalCards ? Math.round((s.receivedCards / s.totalCards) * 100) : 0}%`} hint="a klub kártyáiból kaptad" />
      </div>
      <ZbcButton title="Teljes statisztika és toplisták" variant="outline" onPress={() => navigate('/stats')} />
    </div>
  );
}
