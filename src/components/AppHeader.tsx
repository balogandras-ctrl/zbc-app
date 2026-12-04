// Header of the tab pages: hamburger menu, centred ZBC logo (or the page title), notification bell.
import { Bell, List } from '@phosphor-icons/react';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import logo from '@/assets/images/zbclogo.png';
import { useNotifications } from '@/lib/useNotifications';
import { colors } from '@/theme';
import { NavigationDrawer } from './NavigationDrawer';

export function AppHeader({ title, right }: { title?: string; right?: React.ReactNode }) {
  const [menu, setMenu] = useState(false);
  const unread = useNotifications().data?.unread ?? 0;
  return (
    <header className="flex items-center px-2 pb-2 pt-1">
      <button type="button" onClick={() => setMenu(true)} aria-label="Menü megnyitása" className="flex h-11 w-11 items-center justify-center">
        <List size={26} color={colors.gray20} />
      </button>
      <div className="flex min-w-0 flex-1 items-center justify-center">
        {title ? <h1 className="truncate text-[17px] font-semibold text-ink-20">{title}</h1> : (
          <Link to="/" aria-label="Kezdőlap"><img src={logo} alt="Zen Business Club" className="h-8 w-[110px] object-contain" /></Link>
        )}
      </div>
      {right}
      <Link to="/notifications" aria-label="Értesítések" className="relative flex h-11 w-11 items-center justify-center">
        <Bell size={24} color={colors.gray20} />
        {unread > 0 && <span className="absolute right-[11px] top-[9px] h-[9px] w-[9px] rounded-full border-[1.5px] border-navy bg-gold-active" />}
      </Link>
      <NavigationDrawer open={menu} onClose={() => setMenu(false)} />
    </header>
  );
}
