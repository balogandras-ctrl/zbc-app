// Admin page (ADMIN role only): members and what they can access, club events, the sign-up whitelist, club numbers.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { adminApi, ENTITLEMENTS, type AdminEvent, type AdminUser, type AdminUserPatch, type EventInput } from '@/api/admin';
import { ApiError } from '@/api/client';
import type { MemberSummary } from '@/api/types';
import { Avatar } from '@/components/CardView';
import { Screen, Section } from '@/components/Screen';
import { ErrorText, Label, Spinner, ZbcButton, ZbcInput, ZbcTextarea } from '@/components/ui';
import { confirm } from '@/lib/confirm';
import { useSession } from '@/store/session';

const TABS = ['Tagok', 'Események', 'Engedélyezett tagok', 'Statisztika'] as const;
const PANEL = 'flex flex-col gap-2.5 rounded-2xl border border-line bg-panel p-3.5';
const SELECT = 'min-h-11 rounded border border-line bg-panel px-2 text-base text-ink-20';
const message = (e: unknown) => (e instanceof ApiError ? e.message : e ? 'Hiba történt.' : null);
/** <input type="datetime-local"> works in local time without a zone; the API takes ISO timestamps. */
const toLocal = (iso: string | null) => { if (!iso) return ''; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };
const toIso = (local: string) => (local ? new Date(local).toISOString() : null);
const dateTime = (iso: string) => new Date(iso).toLocaleString('hu-HU', { dateStyle: 'medium', timeStyle: 'short' });

function MemberEditor({ user, onDone }: { user: AdminUser; onDone: () => void }) {
  const qc = useQueryClient();
  const myId = useSession((s) => s.user?.id);
  const [draft, setDraft] = useState<Required<AdminUserPatch>>({ role: user.role, membershipTier: user.membershipTier, tags: user.tags, appBaseUntil: user.appBaseUntil, entitlements: user.entitlements });
  const [tags, setTags] = useState(user.tags.join(', '));
  const save = useMutation({
    mutationFn: () => adminApi.updateUser(user.id, { ...draft, tags: tags.split(',').map((t) => t.trim()).filter(Boolean) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin'] }); onDone(); },
  });
  const toggle = (key: string) => setDraft((d) => ({ ...d, entitlements: d.entitlements.includes(key) ? d.entitlements.filter((k) => k !== key) : [...d.entitlements, key] }));
  return (
    <form className="flex flex-col gap-3 border-t border-line pt-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <div className="flex gap-3">
        <div className="flex-1">
          <Label htmlFor="role">Szerepkör</Label>
          <select id="role" className={`${SELECT} w-full`} value={draft.role} disabled={user.id === myId} onChange={(e) => setDraft({ ...draft, role: e.target.value as AdminUser['role'] })}>
            <option value="USER">Tag</option><option value="ADMIN">Admin</option>
          </select>
        </div>
        <div className="flex-1">
          <Label htmlFor="tier">Tagsági szint</Label>
          <select id="tier" className={`${SELECT} w-full`} value={draft.membershipTier} onChange={(e) => setDraft({ ...draft, membershipTier: e.target.value as AdminUser['membershipTier'] })}>
            <option value="FREE">Ingyenes</option><option value="PAID">Előfizető</option><option value="ZBC">ZBC klubtag</option>
          </select>
        </div>
      </div>
      <div>
        <Label htmlFor="tags">Címkék (vesszővel; az „alapító” címke adja az alapító jelvényt)</Label>
        <ZbcInput id="tags" value={tags} onChangeText={setTags} />
      </div>
      <div>
        <Label htmlFor="base">App-alapelőfizetés vége (üres = nincs)</Label>
        <ZbcInput id="base" type="datetime-local" value={toLocal(draft.appBaseUntil)} onChangeText={(v) => setDraft({ ...draft, appBaseUntil: toIso(v) })} />
      </div>
      <fieldset>
        <legend className="t-body mb-1">Külön jogosultságok</legend>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
          {ENTITLEMENTS.map((e) => (
            <label key={e.key} className="t-label flex items-center gap-2 !text-ink-20">
              <input type="checkbox" className="h-4 w-4 accent-[#C5A15B]" checked={draft.entitlements.includes(e.key)} onChange={() => toggle(e.key)} />{e.title}
            </label>
          ))}
        </div>
      </fieldset>
      <ErrorText>{message(save.error)}</ErrorText>
      <div className="flex gap-3">
        <ZbcButton title="Mégsem" variant="outline" onPress={onDone} className="flex-1" />
        <ZbcButton title="Mentés" type="submit" loading={save.isPending} className="flex-1" />
      </div>
    </form>
  );
}

function Members() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const list = useQuery({ queryKey: ['admin', 'users', q], queryFn: () => adminApi.users(q) });
  return (
    <>
      <ZbcInput placeholder="Keresés név, cég, e-mail vagy címke szerint" aria-label="Tag keresése" value={q} onChangeText={setQ} />
      {list.isLoading ? <Spinner className="self-center" /> : <ErrorText>{message(list.error)}</ErrorText>}
      {list.data && <p className="t-small">{list.data.total} fiók</p>}
      {list.data?.items.map((u) => (
        <div key={u.id} className={PANEL}>
          <button type="button" className="flex items-center gap-3 text-left" onClick={() => setOpen(open === u.id ? null : u.id)} aria-expanded={open === u.id}>
            <Avatar uri={u.photoUrl} name={u.fullName} size={44} tier={u.membershipTier} />
            <div className="min-w-0 flex-1">
              <p className="t-body truncate font-semibold">{u.fullName || 'Névtelen'}{u.deleted ? ' (törölt)' : ''}</p>
              <p className="t-small truncate">{u.email}{u.companyName ? ` · ${u.companyName}` : ''}</p>
              <p className="t-small !text-gold">{[u.role === 'ADMIN' ? 'Admin' : null, u.membershipTier, u.emailVerified ? null : 'nincs megerősítve', ...u.tags].filter(Boolean).join(' · ')}</p>
            </div>
          </button>
          {open === u.id && !u.deleted && <MemberEditor user={u} onDone={() => setOpen(null)} />}
        </div>
      ))}
    </>
  );
}

function EventEditor({ event, onDone }: { event: AdminEvent | null; onDone: () => void }) {
  const qc = useQueryClient();
  const members = useQuery({ queryKey: ['admin', 'users', ''], queryFn: () => adminApi.users('') });
  const [draft, setDraft] = useState<EventInput>({
    title: event?.title ?? '', description: event?.description ?? null, location: event?.location ?? null,
    startsAt: event?.startsAt ?? '', endsAt: event?.endsAt ?? null, attendeeIds: event?.attendees.map((a) => a.id) ?? [],
  });
  const done = () => { qc.invalidateQueries({ queryKey: ['admin', 'events'] }); qc.invalidateQueries({ queryKey: ['events'] }); onDone(); };
  const save = useMutation({ mutationFn: () => adminApi.saveEvent(event?.id ?? null, draft), onSuccess: done });
  const remove = useMutation({ mutationFn: () => adminApi.deleteEvent(event!.id), onSuccess: done });
  const toggle = (id: string) => setDraft((d) => ({ ...d, attendeeIds: d.attendeeIds.includes(id) ? d.attendeeIds.filter((x) => x !== id) : [...d.attendeeIds, id] }));
  return (
    <form className={PANEL} onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <div><Label htmlFor="ev-title">Cím</Label><ZbcInput id="ev-title" value={draft.title} onChangeText={(v) => setDraft({ ...draft, title: v })} maxLength={200} /></div>
      <div className="flex gap-3">
        <div className="flex-1"><Label htmlFor="ev-start">Kezdés</Label><ZbcInput id="ev-start" type="datetime-local" value={toLocal(draft.startsAt || null)} onChangeText={(v) => setDraft({ ...draft, startsAt: toIso(v) ?? '' })} /></div>
        <div className="flex-1"><Label htmlFor="ev-end">Befejezés</Label><ZbcInput id="ev-end" type="datetime-local" value={toLocal(draft.endsAt)} onChangeText={(v) => setDraft({ ...draft, endsAt: toIso(v) })} /></div>
      </div>
      <div><Label htmlFor="ev-loc">Helyszín</Label><ZbcInput id="ev-loc" value={draft.location ?? ''} onChangeText={(v) => setDraft({ ...draft, location: v })} maxLength={300} /></div>
      <div><Label htmlFor="ev-desc">Leírás</Label><ZbcTextarea id="ev-desc" value={draft.description ?? ''} onChangeText={(v) => setDraft({ ...draft, description: v })} maxLength={4000} /></div>
      <fieldset>
        <legend className="t-body mb-1">Résztvevők ({draft.attendeeIds.length})</legend>
        <div className="flex max-h-52 flex-col gap-1.5 overflow-y-auto rounded border border-line p-2">
          {members.data?.items.filter((m) => !m.deleted).map((m) => (
            <label key={m.id} className="t-label flex items-center gap-2 !text-ink-20">
              <input type="checkbox" className="h-4 w-4 accent-[#C5A15B]" checked={draft.attendeeIds.includes(m.id)} onChange={() => toggle(m.id)} />{m.fullName || m.email}
            </label>
          ))}
        </div>
      </fieldset>
      <ErrorText>{message(save.error ?? remove.error)}</ErrorText>
      <div className="flex gap-3">
        <ZbcButton title="Mégsem" variant="outline" onPress={onDone} className="flex-1" />
        <ZbcButton title="Mentés" type="submit" loading={save.isPending} className="flex-1" />
      </div>
      {event && <ZbcButton title="Esemény törlése" variant="outline" loading={remove.isPending} className="!border-danger !text-danger"
        onPress={async () => { if (await confirm('Esemény törlése', `Biztosan törlöd: ${event.title}?`, 'Törlés')) remove.mutate(); }} />}
    </form>
  );
}

function Events() {
  const [editing, setEditing] = useState<AdminEvent | 'new' | null>(null);
  const list = useQuery({ queryKey: ['admin', 'events'], queryFn: () => adminApi.events() });
  if (editing) return <EventEditor event={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />;
  return (
    <>
      <ZbcButton title="Új esemény" onPress={() => setEditing('new')} />
      {list.isLoading ? <Spinner className="self-center" /> : <ErrorText>{message(list.error)}</ErrorText>}
      {list.data?.items.length === 0 && <p className="t-body !text-ink-50">Még nincs esemény.</p>}
      {list.data?.items.map((e) => (
        <button key={e.id} type="button" className={`${PANEL} text-left`} onClick={() => setEditing(e)}>
          <span className="t-body font-semibold">{e.title}</span>
          <span className="t-small">{dateTime(e.startsAt)}{e.location ? ` · ${e.location}` : ''} · {e.attendees.length} résztvevő</span>
        </button>
      ))}
    </>
  );
}

function Allowed() {
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const list = useQuery({ queryKey: ['admin', 'allowed'], queryFn: () => adminApi.allowed() });
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'allowed'] });
  const add = useMutation({ mutationFn: () => adminApi.addAllowed(email, name), onSuccess: () => { setEmail(''); setName(''); refresh(); } });
  const remove = useMutation({ mutationFn: (id: string) => adminApi.removeAllowed(id), onSuccess: refresh });
  return (
    <>
      <p className="t-small">Az itt felvett e-mail címek az „Első belépés” oldalon állíthatnak be jelszót; a név a profiljukba kerül.</p>
      <form className={PANEL} onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
        <ZbcInput type="email" placeholder="E-mail cím" aria-label="E-mail cím" value={email} onChangeText={setEmail} />
        <ZbcInput placeholder="Teljes név" aria-label="Teljes név" value={name} onChangeText={setName} autoCapitalize="words" />
        <ErrorText>{message(add.error ?? remove.error)}</ErrorText>
        <ZbcButton title="Felvétel" type="submit" loading={add.isPending} />
      </form>
      {list.isLoading && <Spinner className="self-center" />}
      {list.data?.map((a) => (
        <div key={a.id} className={`${PANEL} !flex-row items-center`}>
          <div className="min-w-0 flex-1">
            <p className="t-body truncate">{a.fullName || a.email}</p>
            <p className="t-small truncate">{a.email} · {a.used ? 'regisztrált' : 'még nem lépett be'}</p>
          </div>
          {!a.used && <ZbcButton title="Törlés" variant="outline" className="!px-3" onPress={() => remove.mutate(a.id)} />}
        </div>
      ))}
    </>
  );
}

function TopList({ title, items, value }: { title: string; items: MemberSummary[]; value: (m: MemberSummary) => number }) {
  return (
    <Section title={title}>
      {items.map((m, i) => (
        <div key={m.id} className="flex items-center gap-2.5">
          <span className="t-label w-5">{i + 1}.</span>
          <Avatar uri={m.photoUrl} name={m.fullName} size={32} tier={m.tier} />
          <span className="t-body min-w-0 flex-1 truncate">{m.fullName || 'Névtelen'}</span>
          <span className="t-body !text-gold">{Math.round(value(m) * 10) / 10}</span>
        </div>
      ))}
    </Section>
  );
}

function ClubStats() {
  const stats = useQuery({ queryKey: ['admin', 'stats'], queryFn: () => adminApi.stats() });
  const s = stats.data;
  if (!s) return stats.isLoading ? <Spinner className="self-center" /> : <ErrorText>{message(stats.error)}</ErrorText>;
  const tiles: [string, number][] = [
    ['Tagok', s.members], ['Megerősített', s.verified], ['Aktív (7 nap)', s.active7], ['Aktív (30 nap)', s.active30],
    ['Hálakártyák', s.cards], ['Kártyák (30 nap)', s.cards30], ['Kártyák értéke', s.cardValue], ['Kapcsolatok', s.connections],
    ['Üzenetek', s.messages], ['Üzenetek (30 nap)', s.messages30], ['Közelgő események', s.upcomingEvents],
  ];
  return (
    <>
      <div className="grid grid-cols-2 gap-2.5">
        {tiles.map(([label, n]) => <div key={label} className={PANEL}><span className="t-title font-bold !text-gold">{n}</span><span className="t-small">{label}</span></div>)}
      </div>
      <TopList title="KETI élmezőny" items={s.topKeti} value={(m) => m.ketiScore} />
      <TopList title="Legtöbb küldött kártya" items={s.topGiven} value={(m) => m.ketiGivenCards} />
      <TopList title="Legtöbb kapott kártya" items={s.topReceived} value={(m) => m.ketiReceivedCards} />
    </>
  );
}

export default function Admin() {
  const isAdmin = useSession((s) => !!s.user?.isAdmin);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Tagok');
  if (!isAdmin) return <Navigate to="/" replace />;
  return (
    <Screen title="Admin">
      <div className="flex flex-wrap gap-2" role="tablist">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${tab === t ? 'border-gold bg-gold text-ink-black' : 'border-line text-ink-30'}`}>{t}</button>
        ))}
      </div>
      {tab === 'Tagok' ? <Members /> : tab === 'Események' ? <Events /> : tab === 'Engedélyezett tagok' ? <Allowed /> : <ClubStats />}
    </Screen>
  );
}
