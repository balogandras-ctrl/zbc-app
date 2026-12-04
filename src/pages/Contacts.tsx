// "Névjegyeim": private collection with search, newest first, keyset pagination, and the share entry point.
import { useInfiniteQuery } from '@tanstack/react-query';
import { QrCode, Scan } from '@phosphor-icons/react';
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '@/api/client';
import { AppHeader } from '@/components/AppHeader';
import { Avatar } from '@/components/CardView';
import { ErrorText, Spinner, ZbcButton, ZbcInput } from '@/components/ui';
import { colors } from '@/theme';

const ACTION = 'flex flex-1 items-center justify-center gap-1.5 rounded border px-3 py-2.5 font-semibold';

export default function ContactsScreen() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  React.useEffect(() => { const t = setTimeout(() => setDebounced(q.trim()), 250); return () => clearTimeout(t); }, [q]);

  const list = useInfiniteQuery({
    queryKey: ['contacts', debounced],
    queryFn: ({ pageParam }) => api.contacts(debounced, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    refetchOnMount: 'always',   // the list is fresh every time the page is opened (a new exchange shows at once)
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="flex min-h-full flex-col bg-navy">
      <AppHeader />
      <div className="flex flex-col gap-2.5 px-4 py-2">
        <h1 className="t-tile font-bold">Névjegyeim</h1>
        <div className="flex gap-2.5">
          <Link to="/scan" className={`${ACTION} border-line bg-panel text-gold`}>
            <Scan size={22} color={colors.gold} />
            <span className="truncate">Beolvasás</span>
          </Link>
          <Link to="/share" className={`${ACTION} border-gold-dark bg-gold text-ink-black`}>
            <QrCode size={22} color={colors.black} />
            <span className="truncate">Megosztás</span>
          </Link>
        </div>
      </div>
      <div className="px-4 pb-2">
        <ZbcInput placeholder="Keresés név vagy cég szerint" aria-label="Keresés név vagy cég szerint" value={q} onChangeText={setQ} />
      </div>
      <div className="flex flex-1 flex-col px-4 pb-6">
        {items.length === 0 ? (
          list.isLoading ? <Spinner className="mt-10 self-center" /> : list.error ? (
            <div className="mt-[30px] flex flex-col gap-2.5">
              <ErrorText>{(list.error as any)?.message ?? 'Nem sikerült betölteni a névjegyeket.'}</ErrorText>
              <ZbcButton title="Újra" variant="outline" onPress={() => list.refetch()} className="self-center" />
            </div>
          ) : (
            <div className="mt-10 flex flex-col items-center gap-3.5 px-5">
              <QrCode size={56} color={colors.iconBlue} weight="light" />
              <p className="t-subtitle text-center">{debounced ? 'Nincs találat.' : 'Még nincs névjegyed.'}</p>
              {!debounced && <p className="t-body text-center !text-ink-40">Mutasd meg a QR-kódodat egy klubtagnak, vagy olvasd be az övét: a csere után itt jelenik meg a névjegye.</p>}
              {!debounced && <ZbcButton title="Névjegy megosztása" onPress={() => navigate('/share')} />}
            </div>
          )
        ) : items.map((item) => (
          <Link key={item.id} to={`/contacts/${item.id}`} className="flex items-center gap-3 rounded-lg border-b border-ink-60/50 px-2 py-2.5 hover:bg-line/50 active:bg-line">
            <Avatar uri={item.photoUrl} name={item.fullName} size={48} tier={item.tier} />
            <div className="min-w-0 flex-1">
              <p className="t-body truncate font-semibold">{item.fullName || 'Névtelen'}</p>
              {!!item.companyName && <p className="t-label truncate">{item.companyName}</p>}
            </div>
            <span className="t-small !text-ink-50">{new Date(item.addedAt).toLocaleDateString('hu-HU')}</span>
          </Link>
        ))}
        {list.isFetchingNextPage ? <Spinner className="my-4 self-center" /> : list.hasNextPage ? (
          <ZbcButton title="Továbbiak betöltése" variant="outline" onPress={() => list.fetchNextPage()} className="mt-4 self-center" />
        ) : null}
      </div>
    </div>
  );
}
