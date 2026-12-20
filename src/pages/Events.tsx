// Események: the club calendar in month / week / day views (month grid and hour timeline written here), the
// admin-managed events (gold) and, once the member linked Google, their own Google events (blue) in the week / day
// view. "Naptár szinkron": Google Calendar link and a private iCalendar feed for any other app.
import { ArrowsClockwise, CalendarBlank, CaretLeft, CaretRight, MapPin } from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '@/api/client';
import type { ClubEvent, GoogleEvent } from '@/api/types';
import { AppHeader } from '@/components/AppHeader';
import { Avatar } from '@/components/CardView';
import { Hint } from '@/components/Screen';
import { ErrorText, Spinner, ZbcButton } from '@/components/ui';
import { confirm } from '@/lib/confirm';
import { colors } from '@/theme';

const MONTH_NAMES = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];
const DAY_NAMES_SHORT = ['V', 'H', 'K', 'Sze', 'Cs', 'P', 'Szo'];   // indexed by Date.getDay()
const WEEK = [1, 2, 3, 4, 5, 6, 0];                                  // Monday first

type ViewMode = 'month' | 'week' | 'day';
const pad = (n: number) => String(n).padStart(2, '0');
// days are keyed as YYYY-MM-DD in local time
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = (k: string) => new Date(k + 'T12:00:00');
const addDays = (k: string, n: number) => { const d = fromKey(k); d.setDate(d.getDate() + n); return dayKey(d); };
const mondayOf = (k: string) => { const d = fromKey(k); return addDays(k, -((d.getDay() + 6) % 7)); };
const t = (d: Date) => d.toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });
const fmtRange = (e: ClubEvent) => {
  const s = new Date(e.startsAt); const end = e.endsAt ? new Date(e.endsAt) : null;
  const date = s.toLocaleDateString('hu-HU', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });
  return `${date}, ${t(s)}${end ? (dayKey(end) === dayKey(s) ? ` – ${t(end)}` : ` – ${end.toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' })} ${t(end)}`) : ''}`;
};
const gcalDate = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
/** "Add to Google Calendar" template link: works on the web and opens the Google Calendar app on a phone. */
const googleTemplate = (e: ClubEvent) => `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(e.title)}&dates=${gcalDate(e.startsAt)}/${gcalDate(e.endsAt ?? new Date(new Date(e.startsAt).getTime() + 2 * 3_600_000).toISOString())}&details=${encodeURIComponent(e.description ?? '')}&location=${encodeURIComponent(e.location ?? '')}`;

const CARD = 'flex flex-col gap-1.5 rounded-xl border border-line bg-panel p-3 text-left';
const SHEET = 'mx-auto flex max-h-[85%] w-full max-w-[560px] flex-col gap-2.5 overflow-y-auto rounded-t-[20px] border border-line bg-navy p-4';
const SEG_TEXT = 'text-sm font-semibold text-gold';
const ICON_BTN = 'flex h-11 w-11 items-center justify-center';

function EventCard({ e, onPress }: { e: ClubEvent; onPress?: () => void }) {
  const content = (
    <>
      <div className="flex items-start gap-2">
        <span className="t-body flex-1 font-semibold">{e.title}</span>
        {e.attending && <span className="rounded-full bg-gold-active px-2.5 py-[3px] text-xs font-semibold text-ink-black">Részt veszel</span>}
      </div>
      <span className="t-label !text-gold">{fmtRange(e)}</span>
      <span className="t-small">{e.audience === 'ZBC_ONLY' ? 'Csak ZBC-tagoknak' : 'Nyílt rendezvény'}</span>
      {!!e.location && <span className="flex items-center gap-1.5"><MapPin size={16} color={colors.gray50} /><span className="t-label">{e.location}</span></span>}
      {!!e.description && <span className="t-body whitespace-pre-line">{e.description}</span>}
      {e.attendees.length > 0 && (
        <span className="flex flex-wrap items-center gap-1.5">
          {e.attendees.slice(0, 6).map((a) => <Avatar key={a.id} uri={a.photoUrl} name={a.fullName} size={28} />)}
          <span className="t-small">{e.attendees.length === 1 ? (e.attendees[0].fullName ?? '1 tag') : `${e.attendees.length} résztvevő`}</span>
        </span>
      )}
    </>
  );
  return onPress
    ? <button type="button" onClick={onPress} className={CARD} aria-label={`Esemény: ${e.title}`}>{content}</button>
    : <div className={CARD} aria-label={`Esemény: ${e.title}`}>{content}</div>;
}

/** Bottom sheet over a dimmed page; a click on the backdrop closes it. */
function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/55" role="dialog" aria-modal="true" aria-label={label} onClick={onClose}>
      <div className={SHEET} onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

/** Google link + iCalendar feed. */
function SyncPanel({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const status = useQuery({ queryKey: ['google-status'], queryFn: () => api.googleStatus() });
  const feed = useQuery({ queryKey: ['calendar-feed'], queryFn: () => api.calendarFeed() });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const connect = useMutation({ mutationFn: () => api.googleConnectUrl(), onSuccess: ({ url }) => { window.location.href = url; }, onError: (e: any) => setErr(e?.message) });
  const disconnect = useMutation({ mutationFn: () => api.googleDisconnect(), onSuccess: () => { qc.invalidateQueries({ queryKey: ['google-status'] }); qc.invalidateQueries({ queryKey: ['events', 'google'] }); setMsg('A Google-naptár szétkapcsolva; a már átmásolt események megmaradnak a naptáradban.'); }, onError: (e: any) => setErr(e?.message) });
  const rotate = useMutation({ mutationFn: () => api.calendarFeed(true), onSuccess: (d) => { qc.setQueryData(['calendar-feed'], d); setMsg('Új feed-cím készült, a régi már nem működik.'); }, onError: (e: any) => setErr(e?.message) });
  const copy = async () => {
    const url = feed.data?.url; if (!url) return;
    try { await navigator.clipboard.writeText(url); setMsg('Cím a vágólapon.'); }
    catch { setErr('Nem sikerült másolni, jelöld ki és másold ki kézzel.'); }
  };
  const s = status.data;
  return (
    <>
      <h2 className="t-subtitle font-semibold">Naptár szinkron</h2>
      <h3 className="t-label font-semibold !text-ink-40">GOOGLE-NAPTÁR</h3>
      {status.isLoading ? <Spinner className="self-center" /> : !s?.available ? (
        <Hint>A Google-naptár összekötés ezen a szerveren még nincs beállítva.</Hint>
      ) : s.connected ? (
        <div className="flex flex-col gap-2">
          <p className="t-body">Összekötve{s.email ? `: ${s.email}` : ''}. Azok a klubesemények, amelyekre hozzá vagy rendelve, automatikusan bekerülnek a Google-naptáradba, és a saját Google-eseményeid megjelennek a heti és napi nézetben.</p>
          {!!s.lastSyncAt && <Hint>Utolsó szinkron: {new Date(s.lastSyncAt).toLocaleString('hu-HU')}</Hint>}
          {!!s.lastError && <ErrorText>{`Utolsó hiba: ${s.lastError}`}</ErrorText>}
          <ZbcButton title="Szétkapcsolás" variant="outline" loading={disconnect.isPending} onPress={async () => { if (await confirm('Google-naptár szétkapcsolása', 'A már átmásolt események megmaradnak a Google-naptáradban, de a továbbiak nem kerülnek át.', 'Szétkapcsolás')) disconnect.mutate(); }} />
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="t-body">Kösd össze a Google-fiókodat: a klubesemények, amelyekre hozzá vagy rendelve, bekerülnek a naptáradba, a saját eseményeid pedig látszanak itt a heti és napi nézetben.</p>
          <ZbcButton title="Google-naptár összekötése" loading={connect.isPending} onPress={() => connect.mutate()} />
        </div>
      )}
      <h3 className="t-label mt-1.5 font-semibold !text-ink-40">MÁS NAPTÁR (APPLE, OUTLOOK, GOOGLE WEBEN)</h3>
      <p className="t-body">Fizess elő a klub naptárára ezzel a privát címmel („naptár hozzáadása URL-ről”). Minden klubesemény látszik, a tieid jelölve.</p>
      {feed.data ? <p className="select-all break-all rounded-lg bg-panel p-2.5 text-xs text-ink-20" aria-label="Naptár feed címe">{feed.data.url}</p> : feed.error ? <ErrorText>{(feed.error as any)?.message}</ErrorText> : <Spinner className="self-center" />}
      <div className="flex gap-2.5">
        <ZbcButton title="Másolás" variant="outline" onPress={copy} className="flex-1" />
        <ZbcButton title="Új cím" variant="outline" loading={rotate.isPending} onPress={async () => { if (await confirm('Új feed-cím', 'A régi cím mindenhol megszűnik, ahová beillesztetted.', 'Új cím')) rotate.mutate(); }} className="flex-1" />
      </div>
      {!!msg && <p className="t-body !text-gold">{msg}</p>}
      <ErrorText>{err}</ErrorText>
      <ZbcButton title="Bezárás" onPress={onClose} />
    </>
  );
}

/** Month grid: Monday-first weeks, a dot under days with events, the selected day in gold. */
function MonthGrid({ selected, dots, onSelect }: { selected: string; dots: Record<string, string>; onSelect: (k: string) => void }) {
  const month = selected.slice(0, 7);
  const today = dayKey(new Date());
  const first = mondayOf(month + '-01');
  // five weeks, or six when the month reaches into a sixth
  const cells = Array.from({ length: addDays(first, 35).slice(0, 7) === month ? 42 : 35 }, (_, i) => addDays(first, i));
  return (
    <div className="rounded-2xl border border-line bg-panel px-2 pb-1.5 pt-3">
      <p className="mb-2 text-center text-base font-semibold text-ink-20">{MONTH_NAMES[Number(month.slice(5)) - 1]} {month.slice(0, 4)}</p>
      <div className="grid grid-cols-7 justify-items-center gap-y-1">
        {WEEK.map((d) => <span key={d} className="pb-1 text-[13px] text-ink-50">{DAY_NAMES_SHORT[d]}</span>)}
        {cells.map((k) => {
          const on = k === selected;
          return (
            <button key={k} type="button" onClick={() => onSelect(k)} aria-label={k} aria-pressed={on}
              className={`flex h-9 w-9 flex-col items-center justify-center rounded-full text-base ${on ? 'bg-gold text-ink-black' : k === today ? 'text-gold-active' : k.slice(0, 7) === month ? 'text-ink-20' : 'text-ink-60'}`}>
              {Number(k.slice(8))}
              <span className="h-1 w-1 rounded-full" style={{ backgroundColor: dots[k] ? (on ? colors.black : dots[k]) : 'transparent' }} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface TimelineItem { id: string; title: string; summary?: string; start: Date; end: Date; color: string }
const HOUR = 48;          // px per hour
const MIN_BLOCK = 30;     // minutes: shorter events still get a readable block
const minutes = (d: Date) => d.getHours() * 60 + d.getMinutes();

/** Events of one day side by side when they overlap: each goes to the first lane that is free at its start. */
function lanesOf(day: string, events: TimelineItem[]) {
  const ends: number[] = [];
  const placed = events.filter((e) => dayKey(e.start) === day).sort((a, b) => +a.start - +b.start).map((e) => {
    const from = minutes(e.start);
    const to = Math.max(dayKey(e.end) === day ? minutes(e.end) : 1440, from + MIN_BLOCK);
    let lane = ends.findIndex((x) => x <= from);
    if (lane < 0) lane = ends.length;
    ends[lane] = to;
    return { e, from, to, lane };
  });
  return { placed, count: Math.max(ends.length, 1) };
}

/** Hour grid for one day or a week, 24 h, with a line at the current time. */
function Timeline({ days, events, onEventPress }: { days: string[]; events: TimelineItem[]; onEventPress: (e: TimelineItem) => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const now = new Date();
  const today = dayKey(now);
  const span = days.join(',');
  // opens at the current time when today is shown, otherwise at 8:00
  useEffect(() => { if (scroller.current) scroller.current.scrollTop = span.includes(dayKey(new Date())) ? Math.max(0, (minutes(new Date()) / 60 - 2) * HOUR) : 8 * HOUR; }, [span]);
  return (
    <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
      <div className="relative flex" style={{ height: 24 * HOUR }}>
        <div className="relative w-14 shrink-0">
          {Array.from({ length: 23 }, (_, i) => <span key={i} className="absolute right-2 text-[11px] leading-none text-ink-50" style={{ top: (i + 1) * HOUR - 5 }}>{pad(i + 1)}:00</span>)}
        </div>
        {days.map((d) => {
          const { placed, count } = lanesOf(d, events);
          return (
            <div key={d} className="relative min-w-0 flex-1 border-l border-line" style={{ backgroundImage: `linear-gradient(to bottom, ${colors.border} 1px, transparent 1px)`, backgroundSize: `100% ${HOUR}px` }}>
              {placed.map(({ e, from, to, lane }) => (
                <button key={e.id} type="button" onClick={() => onEventPress(e)} aria-label={`Esemény: ${e.title}`}
                  className="absolute flex flex-col overflow-hidden rounded-md px-1 py-0.5 text-left text-ink-black"
                  style={{ top: (from / 60) * HOUR, height: ((to - from) / 60) * HOUR - 1, left: `${(lane / count) * 100}%`, width: `${100 / count}%`, backgroundColor: e.color }}>
                  <span className="text-xs font-semibold leading-tight">{e.title}</span>
                  {!!e.summary && <span className="text-[11px] leading-tight">{e.summary}</span>}
                  {days.length === 1 && <span className="text-[10px] leading-tight">{t(e.start)} – {t(e.end)}</span>}
                </button>
              ))}
              {d === today && <div className="pointer-events-none absolute inset-x-0 h-0.5 bg-gold-active" style={{ top: (minutes(now) / 60) * HOUR }} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function EventsScreen() {
  const qc = useQueryClient();
  const googleParam = useSearchParams()[0].get('google');
  const [mode, setMode] = useState<ViewMode>('month');
  const [selected, setSelected] = useState(dayKey(new Date()));
  const [sync, setSync] = useState(false);
  const [open, setOpen] = useState<ClubEvent | GoogleEvent | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!googleParam) return;
    setNotice(googleParam === 'connected' ? 'Google-naptár összekötve. A klubeseményeid átkerültek a naptáradba.' : googleParam === 'denied' ? 'A Google-hozzáférést nem engedélyezted.' : 'A Google-naptár összekötése nem sikerült. Próbáld újra.');
    qc.invalidateQueries({ queryKey: ['google-status'] });
  }, [googleParam, qc]);

  // one window: half a year back, a year ahead (events beyond that are rare for a club calendar)
  const range = useMemo(() => ({ from: new Date(Date.now() - 180 * 86_400_000).toISOString(), to: new Date(Date.now() + 400 * 86_400_000).toISOString() }), []);
  const events = useQuery({ queryKey: ['events', range.from.slice(0, 10)], queryFn: () => api.events(range.from, range.to), staleTime: 60_000, refetchOnWindowFocus: true });
  const items = events.data?.items ?? [];
  const status = useQuery({ queryKey: ['google-status'], queryFn: () => api.googleStatus(), staleTime: 300_000 });
  const days = mode === 'week' ? Array.from({ length: 7 }, (_, i) => addDays(mondayOf(selected), i)) : [selected];
  const gRange = { from: fromKey(days[0]).toISOString().slice(0, 10) + 'T00:00:00.000Z', to: addDays(days[days.length - 1], 2) + 'T00:00:00.000Z' };
  const google = useQuery({ queryKey: ['events', 'google', days[0], days.length], queryFn: () => api.googleEvents(gRange.from, gRange.to), enabled: mode !== 'month' && !!status.data?.connected, staleTime: 120_000 });

  // dot colour per day: the first event of the day decides (gold when the member attends)
  const dots = useMemo(() => {
    const m: Record<string, string> = {};
    for (const e of items) { const k = dayKey(new Date(e.startsAt)); m[k] ??= e.attending ? colors.goldActive : colors.iconBlue; }
    return m;
  }, [items]);
  const onDay = items.filter((e) => dayKey(new Date(e.startsAt)) === selected);
  const upcoming = items.filter((e) => new Date(e.endsAt ?? e.startsAt).getTime() >= Date.now() - 3 * 3_600_000).slice(0, 10);
  const timeline: TimelineItem[] = [
    ...items.filter((e) => days.includes(dayKey(new Date(e.startsAt)))).map((e) => ({ id: e.id, title: e.title, summary: e.location ?? undefined, start: new Date(e.startsAt), end: new Date(e.endsAt ?? new Date(e.startsAt).getTime() + 2 * 3_600_000), color: colors.gold })),
    ...(google.data?.items ?? []).filter((g) => days.includes(dayKey(new Date(g.startsAt)))).map((g) => ({
      id: 'g:' + g.id, title: g.title, summary: g.allDay ? 'egész nap' : g.location ?? undefined, color: colors.iconBlue,
      start: g.allDay ? new Date(`${dayKey(new Date(g.startsAt))}T08:00:00`) : new Date(g.startsAt), end: g.allDay ? new Date(`${dayKey(new Date(g.startsAt))}T09:00:00`) : new Date(g.endsAt ?? new Date(g.startsAt).getTime() + 3_600_000),
    })),
  ];
  const step = (n: number) => setSelected(mode === 'month' ? addDays(selected.slice(0, 8) + '01', n < 0 ? -1 : 32).slice(0, 8) + '01' : addDays(selected, mode === 'day' ? n : 7 * n));
  const label = mode === 'month' ? fromKey(selected).toLocaleDateString('hu-HU', { year: 'numeric', month: 'long' })
    : mode === 'week' ? `${fromKey(days[0]).toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' })} – ${fromKey(days[6]).toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' })}`
    : fromKey(selected).toLocaleDateString('hu-HU', { month: 'long', day: 'numeric', weekday: 'long' });
  const openTimeline = (ev: TimelineItem) => setOpen(items.find((e) => e.id === ev.id) ?? google.data?.items.find((g) => 'g:' + g.id === ev.id) ?? null);
  const isClub = (e: ClubEvent | GoogleEvent): e is ClubEvent => 'attendees' in e;

  const body = events.isLoading && !events.data ? <Spinner className="mt-5 self-center" /> : events.isError && !events.data ? (
    <div className="flex flex-col gap-2.5 p-4"><ErrorText>{(events.error as any)?.message ?? 'Nem sikerült betölteni az eseményeket.'}</ErrorText><ZbcButton title="Újra" variant="outline" onPress={() => events.refetch()} /></div>
  ) : mode === 'month' ? (
    <div className="flex flex-col gap-3.5 p-4 pb-10">
      <MonthGrid selected={selected} dots={dots} onSelect={setSelected} />
      <h2 className="t-subtitle font-semibold">{fromKey(selected).toLocaleDateString('hu-HU', { month: 'long', day: 'numeric', weekday: 'long' })}</h2>
      {onDay.length ? onDay.map((e) => <EventCard key={e.id} e={e} onPress={() => setOpen(e)} />) : <p className="t-label">Ezen a napon nincs esemény.</p>}
      <h2 className="t-subtitle mt-2 font-semibold">Közelgő események</h2>
      {upcoming.length ? upcoming.map((e) => <EventCard key={e.id} e={e} onPress={() => setOpen(e)} />) : (
        <div className="flex flex-col items-center gap-2 py-5">
          <CalendarBlank size={48} color={colors.iconBlue} weight="light" />
          <p className="t-body text-center !text-ink-40">Még nincs meghirdetett esemény. Amint a klub kiír egyet, itt jelenik meg.</p>
        </div>
      )}
    </div>
  ) : (
    <div className="flex min-h-0 flex-1 flex-col">
      {mode === 'week' && (
        <div className="flex border-b border-line py-1.5">
          <div className="w-14 shrink-0" />
          {days.map((d) => (
            <button key={d} type="button" onClick={() => { setSelected(d); setMode('day'); }} className="flex flex-1 flex-col items-center" aria-label={`Nap: ${d}`}>
              <span className="t-small">{DAY_NAMES_SHORT[fromKey(d).getDay()]}</span>
              <span className={`t-body font-semibold ${d === dayKey(new Date()) ? '!text-gold-active' : ''}`}>{fromKey(d).getDate()}</span>
            </button>
          ))}
        </div>
      )}
      {google.isFetching && <Hint>Google-események betöltése…</Hint>}
      <Timeline days={days} events={timeline} onEventPress={openTimeline} />
    </div>
  );

  return (
    // week / day: the page fills the tab area and only the hour grid scrolls
    <div className={`flex flex-col bg-navy ${mode === 'month' ? 'min-h-full' : 'min-h-0 flex-1'}`}>
      <AppHeader title="Események" right={
        <button type="button" onClick={() => setSync(true)} aria-label="Naptár szinkron" className={ICON_BTN}><ArrowsClockwise size={24} color={status.data?.connected ? colors.goldActive : colors.gold} /></button>
      } />
      <div className="mx-4 flex rounded-[10px] border border-line bg-panel p-[3px]">
        {(['month', 'week', 'day'] as ViewMode[]).map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m} className={`flex-1 rounded-lg py-[7px] ${SEG_TEXT} ${mode === m ? 'bg-gold !text-ink-black' : ''}`}>
            {m === 'month' ? 'Hónap' : m === 'week' ? 'Hét' : 'Nap'}
          </button>
        ))}
      </div>
      <div className="flex items-center px-2 py-1">
        <button type="button" onClick={() => step(-1)} aria-label="Előző" className={ICON_BTN}><CaretLeft size={22} color={colors.gold} /></button>
        <span className="t-body flex-1 text-center font-semibold">{label}</span>
        <button type="button" onClick={() => setSelected(dayKey(new Date()))} className={`mr-1 rounded-full border border-gold-dark px-3 py-[5px] ${SEG_TEXT}`}>Ma</button>
        <button type="button" onClick={() => step(1)} aria-label="Következő" className={ICON_BTN}><CaretRight size={22} color={colors.gold} /></button>
      </div>
      {!!notice && <button type="button" onClick={() => setNotice(null)} className="t-label px-4 pb-1.5 text-left !text-gold">{notice}</button>}
      {body}

      {sync && <Sheet label="Naptár szinkron" onClose={() => setSync(false)}><SyncPanel onClose={() => setSync(false)} /></Sheet>}
      {open && (
        <Sheet label={open.title} onClose={() => setOpen(null)}>
          {isClub(open) ? (
            <>
              <EventCard e={open} />
              <ZbcButton title="Google-naptárba" variant="outline" onPress={() => window.open(googleTemplate(open), '_blank', 'noopener')} />
            </>
          ) : (
            <div className={CARD}>
              <span className="t-body font-semibold">{open.title}</span>
              <span className="t-label !text-[#89A8D8]">Google-naptár · {open.allDay ? 'egész nap' : `${t(new Date(open.startsAt))}${open.endsAt ? ` – ${t(new Date(open.endsAt))}` : ''}`}</span>
              {!!open.location && <span className="t-label">{open.location}</span>}
            </div>
          )}
          <ZbcButton title="Bezárás" onPress={() => setOpen(null)} />
        </Sheet>
      )}
    </div>
  );
}
