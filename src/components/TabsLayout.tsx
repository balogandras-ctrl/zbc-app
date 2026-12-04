// Bottom navigation: Kezdőlap, Közösség, Események, Üzenetek, Profil; gold active item.
// The card pages (gratitude, contacts, stats) share this layout but are reached from the menu.
import { CalendarBlank, ChatCircle, HouseLine, User, UsersThree, type Icon } from '@phosphor-icons/react';
import { useEffect } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { queryClient } from '@/lib/queryClient';
import { useNotifications } from '@/lib/useNotifications';
import { useSession } from '@/store/session';

const TABS: { to: string; title: string; Icon: Icon }[] = [
  { to: '/', title: 'Kezdőlap', Icon: HouseLine },
  { to: '/community', title: 'Közösség', Icon: UsersThree },
  { to: '/events', title: 'Események', Icon: CalendarBlank },
  { to: '/messages', title: 'Üzenetek', Icon: ChatCircle },
  { to: '/profile', title: 'Profil', Icon: User },
];

export function TabsLayout() {
  const refresh = useSession((s) => s.refresh);
  const unreadMessages = useNotifications().data?.unreadMessages ?? 0;
  // role / tier / entitlement changes made in the admin page show up whenever the tab comes back to the foreground
  useEffect(() => {
    const onFocus = () => { if (document.visibilityState === 'visible') { refresh().catch(() => {}); queryClient.invalidateQueries({ queryKey: ['home'] }); } };
    document.addEventListener('visibilitychange', onFocus);
    return () => document.removeEventListener('visibilitychange', onFocus);
  }, [refresh]);
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-deep">
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto"><Outlet /></div>
      <nav className="flex h-[68px] shrink-0 border-t border-white/25 bg-deep pt-1.5" aria-label="Fő navigáció">
        {TABS.map(({ to, title, Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `relative flex flex-1 flex-col items-center gap-0.5 text-[11px] ${isActive ? 'text-gold-active' : 'text-[#E1E6EB]'}`}>
            {({ isActive }) => (
              <>
                <Icon size={26} weight={isActive ? 'fill' : 'light'} />
                {title}
                {to === '/messages' && unreadMessages > 0 && (
                  <span className="absolute left-1/2 top-0 ml-1.5 min-w-[18px] rounded-full bg-gold-active px-1 text-center text-[11px] font-semibold leading-[18px] text-ink-black">{unreadMessages > 99 ? '99+' : unreadMessages}</span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
