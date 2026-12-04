// Statistics: KÉTI hero, four personal numbers, club totals, and ranked TOP-3 lists with bars.
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';
import { AppHeader } from '@/components/AppHeader';
import { fmt, RankList, StatTile } from '@/components/Stats';
import { ErrorText, Spinner, ZbcButton } from '@/components/ui';
import { useSession } from '@/store/session';

export default function StatsScreen() {
  const user = useSession((s) => s.user);
  // refetchOnMount 'always' stands in for the mobile app's refetch on every screen focus
  const stats = useQuery({ queryKey: ['stats', 'me'], queryFn: () => api.myStats(), enabled: !!user, refetchOnMount: 'always' });
  const s = stats.data;

  return (
    <div className="flex min-h-full flex-col bg-navy">
      <AppHeader title="Statisztikák" />
      {!s && stats.isLoading ? (
        <Spinner className="mt-10 self-center" />
      ) : !s ? (
        <div className="flex flex-col gap-2.5 p-4">
          <ErrorText>{(stats.error as Error | null)?.message ?? 'Nem sikerült betölteni.'}</ErrorText>
          <ZbcButton title="Újra" variant="outline" onPress={() => stats.refetch()} />
        </div>
      ) : (
        <div className="flex flex-col gap-3 p-4 pb-10">
          <div className="flex flex-col gap-1.5 rounded-card border border-gold-dark bg-panel p-5">
            <span className="text-xs tracking-[1px] text-gold">KÉTI · KÖSZÖNET- ÉS ÉRTÉKINDEX</span>
            <span className="text-5xl font-bold leading-[56px] text-ink-20">{fmt(s.me.ketiScore)}</span>
            <span className="t-body !text-ink-40">{s.rank}. hely a {s.memberCount} tag között</span>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/[0.08]">
              <div className="h-2 rounded-full bg-gold" style={{ width: `${Math.max(6, Math.round(((s.memberCount - s.rank + 1) / Math.max(1, s.memberCount)) * 100))}%` }} />
            </div>
          </div>

          <div className="flex gap-3">
            <StatTile label="Adott kártya" value={s.givenCards} hint={`${fmt(s.givenValue)} pont`} />
            <StatTile label="Kapott kártya" value={s.receivedCards} hint={`${fmt(s.receivedValue)} pont`} />
          </div>
          <div className="flex gap-3">
            <StatTile label="Klub kártyák" value={s.totalCards} hint="összes hálakártya" />
            <StatTile label="Klub pontok" value={fmt(s.totalCardValue)} hint="összes érték" />
          </div>

          <h2 className="mt-2 text-[15px] font-semibold text-ink-40">Toplisták</h2>
          <RankList title="TOP adott hálakártya" rows={s.topGiven} value={(m) => m.ketiGivenCards} meId={user?.id} />
          <RankList title="TOP kapott hálakártya" rows={s.topReceived} value={(m) => m.ketiReceivedCards} meId={user?.id} />
          <RankList title="TOP kapott érték" rows={s.topReceivedValue} value={(m) => m.ketiReceivedValue} meId={user?.id} />
          <RankList title="TOP KÉTI" rows={s.topKeti} value={(m) => m.ketiScore} meId={user?.id} />
          <p className="t-small text-center !text-ink-60">A KÉTI a kapott kártyák számából (40%), értékéből (40%) és az adott kártyák számából (20%) áll össze.</p>
        </div>
      )}
    </div>
  );
}
