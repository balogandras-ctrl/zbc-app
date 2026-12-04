// Home access snapshot: decided by the server (SQL function `home`), fetched per user and refetched on focus.
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';
import { useSession } from '@/store/session';

export function useHome() {
  const user = useSession((s) => s.user);
  return useQuery({ queryKey: ['home', user?.id], queryFn: () => api.home(), enabled: !!user, staleTime: 30_000, refetchOnWindowFocus: true, refetchOnMount: 'always' });
}
