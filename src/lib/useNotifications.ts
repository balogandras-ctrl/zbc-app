// The bell: what waits for the member's action (connection requests, a scanner waiting on my QR code, unseen
// gratitude cards, unread messages). Polled every minute and refetched when the tab gets focus.
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';
import { useSession } from '@/store/session';

export function useNotifications() {
  const user = useSession((s) => s.user);
  return useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.notifications(),
    enabled: !!user?.emailVerified,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
  });
}
