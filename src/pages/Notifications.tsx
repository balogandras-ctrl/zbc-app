// Értesítések: everything that waits for my action, plus the gratitude cards I received and have not looked at yet.
// Connection requests are answered right here; a scanner waiting on my QR code opens the share screen; opening this
// screen and leaving it marks the cards seen (they stay in Hálakártya → Kártyáim).
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/api/client';
import { Avatar } from '@/components/CardView';
import { IncomingRequests } from '@/components/ConnectionRequests';
import { GratitudeCardView } from '@/components/GratitudeCardView';
import { Screen } from '@/components/Screen';
import { Spinner } from '@/components/ui';
import { useNotifications } from '@/lib/useNotifications';
import { useSession } from '@/store/session';

const ROW = 'flex items-center gap-2.5 rounded-xl border border-line bg-panel p-2.5';
const NAME = 'text-[15px] font-semibold text-ink-20';
const MUTED = 'text-xs text-ink-50';

export default function NotificationsScreen() {
  const n = useNotifications();
  const user = useSession((s) => s.user);
  const qc = useQueryClient();
  const requests = n.data?.items.filter((i) => i.type === 'connection_request') ?? [];
  const cards = n.data?.items.filter((i) => i.type === 'gratitude_card') ?? [];
  const dms = n.data?.items.filter((i) => i.type === 'message') ?? [];
  // the cards stay on this screen while it is open; leaving it marks them seen (bell cleared), after that they only live in Hálakártya → Kártyáim
  const hadCards = useRef(false); hadCards.current = hadCards.current || cards.length > 0;
  useEffect(() => () => { if (hadCards.current) api.cardsSeen().then(() => { qc.invalidateQueries({ queryKey: ['notifications'] }); qc.invalidateQueries({ queryKey: ['cards'] }); }).catch(() => {}); }, [qc]);
  const qr = n.data?.items.find((i) => i.type === 'qr_request');
  return (
    <Screen title="Értesítések">
      {n.isLoading ? <Spinner className="self-center" />
        : n.isError ? <p className="t-body !text-ink-50">Az értesítéseket most nem sikerült betölteni.</p>
        : (
          <div className="flex flex-col gap-3.5">
            {qr && (
              <Link to="/share" className={ROW}>
                <Avatar uri={qr.from.photoUrl} name={qr.from.fullName} size={44} tier={qr.from.tier} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className={NAME}>{qr.from.fullName}</span>
                  <span className={MUTED}>beolvasta a QR-kódodat, és a névjegycserére vár · kattints</span>
                </div>
              </Link>
            )}
            {dms.map((d) => d.type === 'message' && (
              <Link key={'m' + d.id} to={`/messages/${d.id}`} className={ROW} aria-label={`Új üzenet: ${d.from.fullName}`}>
                <Avatar uri={d.from.photoUrl} name={d.from.fullName} size={44} tier={d.from.tier} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className={NAME}>{d.from.fullName}</span>
                  <span className={MUTED}>{d.count === 1 ? 'új üzenetet küldött' : `${d.count} új üzenetet küldött`} · kattints a megnyitáshoz</span>
                </div>
              </Link>
            ))}
            <IncomingRequests items={requests} title={null} />
            {cards.map((c) => c.type === 'gratitude_card' && (
              <Link key={c.id} to="/gratitude?tab=cards" aria-label={`Hálakártyát kaptál: ${c.from.fullName}`} className="flex flex-col gap-1.5">
                <span className={NAME}>Hálakártyát kaptál 🙏</span>
                <GratitudeCardView recipient={{ fullName: user?.fullName ?? null, companyName: user?.companyName, photoUrl: user?.photoUrl }} value={c.valuePoints} message={c.message} sender={{ fullName: c.from.fullName, companyName: c.from.companyName, photoUrl: c.from.photoUrl }} date={new Date(c.createdAt)} />
              </Link>
            ))}
            {!n.data?.items.length && <p className="t-body !text-ink-50">Még nincs értesítésed.</p>}
          </div>
        )}
    </Screen>
  );
}
