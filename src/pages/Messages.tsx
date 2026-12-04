// Üzenetek: conversations with mutual contacts, newest first, unread count per thread. Polled while the tab is
// open so a new message shows up without a manual refresh.
import { ChatCircle, PencilSimpleLine } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '@/api/client';
import { AppHeader } from '@/components/AppHeader';
import { Avatar } from '@/components/CardView';
import { ErrorText, Spinner, ZbcButton } from '@/components/ui';
import { when } from '@/lib/time';
import { useSession } from '@/store/session';
import { colors } from '@/theme';

export default function MessagesScreen() {
  const me = useSession((s) => s.user)!;
  const navigate = useNavigate();
  // refetchOnMount 'always' stands in for the mobile app's refetch on every screen focus
  const list = useQuery({ queryKey: ['conversations'], queryFn: () => api.conversations(), refetchInterval: 15_000, refetchOnMount: 'always' });
  const items = list.data?.items ?? [];

  return (
    <div className="flex min-h-full flex-col bg-navy">
      <AppHeader title="Üzenetek" right={
        <Link to="/contacts" aria-label="Új üzenet" className="flex h-11 w-11 items-center justify-center">
          <PencilSimpleLine size={24} color={colors.gold} />
        </Link>
      } />
      <div className="flex flex-1 flex-col px-4 pb-6">
        {items.length === 0 && (list.isLoading ? <Spinner className="mt-10 self-center" /> : list.error && !list.data ? (
          <div className="mt-[30px] flex flex-col gap-2.5">
            <ErrorText>{list.error.message || 'Nem sikerült betölteni az üzeneteket.'}</ErrorText>
            <ZbcButton title="Újra" variant="outline" onPress={() => list.refetch()} className="self-center" />
          </div>
        ) : (
          <div className="mt-10 flex flex-col items-center gap-3.5 px-5">
            <ChatCircle size={56} color={colors.iconBlue} weight="light" />
            <p className="t-subtitle text-center">Még nincs beszélgetésed.</p>
            <p className="t-body text-center !text-ink-40">Azoknak írhatsz, akikkel kölcsönösen elmentettétek egymás névjegyét: nyisd meg a névjegyet, és kattints az „Üzenet küldése” gombra.</p>
            <ZbcButton title="Névjegyeim" onPress={() => navigate('/contacts')} />
          </div>
        ))}
        {items.map((item) => {
          const mine = item.last.senderId === me.id;
          const preview = item.last.deletedAt ? 'Üzenet visszavonva' : item.last.body ?? (item.last.imageUrl ? '📷 Kép' : '');
          return (
            <Link key={item.peer.id} to={`/messages/${item.peer.id}`} aria-label={`Beszélgetés: ${item.peer.fullName ?? 'Névtelen'}`} className="flex items-center gap-3 rounded-lg border-b border-ink-60/50 px-2 py-2.5 hover:bg-line">
              <Avatar uri={item.peer.photoUrl} name={item.peer.fullName} size={48} tier={item.peer.tier} />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className={`t-body truncate ${item.unread ? 'font-bold' : 'font-semibold'}`}>{item.peer.deleted ? 'Törölt tag' : item.peer.fullName || 'Névtelen'}</span>
                <span className={`t-label truncate ${item.unread ? '!text-ink-20' : ''}`}>{mine ? 'Te: ' : ''}{preview}</span>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <span className="t-small !text-ink-50">{when(item.last.createdAt)}</span>
                {item.unread > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-gold-active px-1.5 text-[11px] font-semibold text-ink-black">{item.unread > 99 ? '99+' : item.unread}</span>}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
