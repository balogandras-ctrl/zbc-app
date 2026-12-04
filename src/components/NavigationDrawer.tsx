// Hamburger menu: the menu items of the app as a side sheet (Escape or a click outside closes it).
import { AddressBook, Bell, CalendarBlank, ChartLineUp, ChatCircle, Gear, HandsPraying, HouseLine, Storefront, User, UsersThree, X, type Icon } from '@phosphor-icons/react';
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '@/store/session';
import { colors } from '@/theme';

export const MENU: { title: string; href: string; Icon: Icon }[] = [
  { title: 'Kezdőlap', href: '/', Icon: HouseLine },
  { title: 'Események és naptár', href: '/events', Icon: CalendarBlank },
  { title: 'Profilom', href: '/profile', Icon: User },
  { title: 'Statisztikám', href: '/stats', Icon: ChartLineUp },
  { title: 'Hálakártya', href: '/gratitude', Icon: HandsPraying },
  { title: 'Partnermegjelenések', href: '/partner-appearances', Icon: Storefront },
  { title: 'Közösség (Kapcsolatkereső)', href: '/community', Icon: UsersThree },
  { title: 'Üzenetek', href: '/messages', Icon: ChatCircle },
  { title: 'Értesítések', href: '/notifications', Icon: Bell },
  { title: 'Névjegyeim', href: '/contacts', Icon: AddressBook },
];
const ADMIN = { title: 'Admin', href: '/admin', Icon: Gear };

export function NavigationDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const isAdmin = useSession((s) => !!s.user?.isAdmin);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex bg-black/55" role="dialog" aria-modal="true" aria-label="Menü">
      <nav className="flex w-[290px] max-w-[85%] flex-col overflow-y-auto border-r border-white/25 bg-deep py-2">
        <div className="flex items-center justify-between px-4 py-2">
          <span className="text-lg font-bold text-ink-20">Menü</span>
          <button type="button" onClick={onClose} aria-label="Menü bezárása" className="flex h-11 w-11 items-center justify-end"><X size={24} color={colors.gray20} /></button>
        </div>
        {[...MENU, ...(isAdmin ? [ADMIN] : [])].map(({ title, href, Icon }) => (
          <button key={href} type="button" onClick={() => { onClose(); navigate(href); }} className="flex min-h-12 items-center gap-3.5 px-4 text-left hover:bg-panel">
            <Icon size={22} color={colors.goldActive} />
            <span className="text-base font-semibold text-ink-20">{title}</span>
          </button>
        ))}
      </nav>
      <button type="button" className="flex-1 cursor-default" onClick={onClose} aria-label="Menü bezárása" />
    </div>
  );
}
