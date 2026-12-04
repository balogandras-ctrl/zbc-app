// One conversation: bubbles oldest -> newest, older pages on demand, text with an emoji row, one image per message.
// A failed send stays in the box; the thread is polled every 5 s while the page is open and visible, which is what
// marks the other side's messages read.
import { ArrowLeft, Image as ImageIcon, PaperPlaneRight, Smiley } from '@phosphor-icons/react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, newId } from '@/api/client';
import type { Message } from '@/api/types';
import { Avatar, CardView } from '@/components/CardView';
import { Hint, useGoBack } from '@/components/Screen';
import { ErrorText, pickImage, Spinner, ZbcButton } from '@/components/ui';
import { emojify } from '@/lib/emoticons';
import { when } from '@/lib/time';
import { useSession } from '@/store/session';
import { colors } from '@/theme';

const EMOJIS = ['😊', '👍', '🙏', '❤️', '🎉', '👏', '😂', '🔥', '💪', '🤝', '☕', '✅', '🙌', '😍', '🤔', '👋'];
const META = 'text-[11px] text-ink-40';

export default function ThreadScreen() {
  const { id = '' } = useParams();
  const me = useSession((s) => s.user)!;
  const qc = useQueryClient();
  const navigate = useNavigate();
  const goBack = useGoBack('/messages');
  const [text, setText] = useState('');
  const [emoji, setEmoji] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState<Message | null>(null);       // clicked own message
  const [editing, setEditing] = useState<Message | null>(null); // the message whose text is in the box
  const listRef = useRef<HTMLDivElement>(null);

  const thread = useInfiniteQuery({
    queryKey: ['thread', id],
    queryFn: ({ pageParam }) => api.thread(id, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextBefore,
    refetchInterval: 5_000,   // react-query pauses the interval while the browser tab is hidden
    refetchOnWindowFocus: true,
  });
  const first = thread.data?.pages[0];
  // the partner's business card (what they share with me) sits at the top of the chat; absent when the card is no longer in my collection
  const contact = useQuery({ queryKey: ['contact', id], queryFn: () => api.contact(id), enabled: !!first?.canWrite, retry: false, staleTime: 300_000 });
  const [cardOpen, setCardOpen] = useState(true);
  // pages are newest-first; the screen shows oldest -> newest
  const items = (thread.data?.pages.flatMap((p) => p.items) ?? []).slice().reverse();
  const done = () => { for (const k of ['thread', 'conversations', 'notifications']) qc.invalidateQueries({ queryKey: [k] }); };
  const send = useMutation({
    // ":)" and friends go out as emoji; with a message under edit the text replaces that message instead
    mutationFn: (body: string) => (editing ? api.editMessage(id, editing.id, emojify(body)) : api.sendMessage(id, emojify(body), newId())),
    onSuccess: () => { setText(''); setEditing(null); setError(null); done(); },
    onError: (e: Error) => setError(e.message || 'Nem sikerült elküldeni.'),
  });
  const unsend = useMutation({ mutationFn: (m: Message) => api.unsendMessage(id, m.id), onSuccess: () => { setMenu(null); done(); }, onError: (e: Error) => { setMenu(null); setError(e.message || 'Nem sikerült visszavonni.'); } });
  // picked from the files, or pasted from the clipboard: a screenshot pasted with Ctrl+V goes out as an image message
  const sendImage = useMutation({
    mutationFn: async (pasted?: File) => {
      const file = pasted ?? await pickImage();
      return file ? api.sendImageMessage(id, file, text.trim() || undefined) : null;
    },
    onSuccess: (m) => { if (m) { setText(''); setError(null); done(); } },
    onError: (e: Error) => setError(e.message || 'Nem sikerült elküldeni a képet.'),
  });
  const canWrite = !!first?.canWrite;
  const pasteImage = sendImage.mutate;
  useEffect(() => {
    if (!canWrite) return;
    const onPaste = (e: ClipboardEvent) => {
      const file = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith('image/'));
      if (!file) return;
      e.preventDefault();
      pasteImage(file);
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [canWrite, pasteImage]);
  // stick to the newest message: on open and whenever a newer one arrives (not when older pages are loaded on top)
  const newestId = items[items.length - 1]?.id;
  useEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [newestId]);

  const busy = send.isPending || sendImage.isPending;
  const title = first ? (first.peer.deleted ? 'Törölt tag' : first.peer.fullName || 'Névtelen') : 'Üzenetek';
  const openContact = () => { if (first && !first.peer.deleted) navigate(`/contacts/${id}`); };
  const submit = () => { if (text.trim() && !busy) send.mutate(text.trim()); };

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-navy">
      {/* who I am talking to: name + company on the left, the big profile picture on the right; both open the contact card */}
      <header className="flex items-center gap-2.5 border-b border-line px-3 py-2">
        <button type="button" onClick={goBack} aria-label="Vissza" className="flex h-10 w-10 shrink-0 items-center justify-center"><ArrowLeft size={26} color={colors.gold} /></button>
        <button type="button" onClick={openContact} aria-label={`Névjegy: ${title}`} className="flex min-w-0 flex-1 flex-col text-left">
          <span className="max-w-full truncate text-lg font-semibold text-ink-20">{title}</span>
          {!!first?.peer.companyName && <span className="max-w-full truncate text-[13px] text-ink-50">{first.peer.companyName}</span>}
        </button>
        <button type="button" onClick={openContact} aria-label="Profilkép megnyitása" className="shrink-0">
          {first ? <Avatar uri={first.peer.photoUrl} name={first.peer.fullName} size={56} tier={first.peer.tier} /> : <div className="h-14 w-14" />}
        </button>
      </header>
      {contact.data && (
        <button type="button" onClick={() => setCardOpen((v) => !v)} aria-label={cardOpen ? 'Névjegykártya elrejtése' : 'Névjegykártya mutatása'} className="block border-b border-line px-3 py-2 text-left">
          {cardOpen ? <CardView card={contact.data} mini /> : <span className="text-[13px] text-ink-50">Névjegykártya mutatása ▾</span>}
        </button>
      )}
      {!first && thread.isLoading ? <Spinner className="mt-10 self-center" /> : !first ? (
        <div className="flex flex-col gap-3 p-4">
          <ErrorText>{thread.error?.message || 'Nem található.'}</ErrorText>
          <Link to="/messages" replace className="flex min-h-11 items-center justify-center rounded border border-gold-dark px-5 text-base font-semibold tracking-wide text-gold-dark">Üzenetek</Link>
        </div>
      ) : (
        <>
          <div ref={listRef} className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
            <div className="mt-auto flex flex-col gap-1.5">
              {thread.hasNextPage && <ZbcButton title="Korábbi üzenetek" variant="outline" loading={thread.isFetchingNextPage} onPress={() => thread.fetchNextPage()} className="mb-3 self-center" />}
              {items.length === 0 && <p className="t-label mb-5 text-center">Még nincs üzenet. Írd meg az elsőt!</p>}
              {items.map((item) => {
                const mine = item.senderId === me.id;
                const actions = mine && !item.deletedAt;
                return (
                  <div key={item.id} className={`flex items-end gap-1.5 ${mine ? 'justify-end' : ''}`}>
                    {!mine && <Avatar uri={first.peer.photoUrl} name={first.peer.fullName} size={28} tier={first.peer.tier} />}
                    <div onClick={actions ? () => setMenu(item) : undefined} title={actions ? 'Kattintásra szerkesztés vagy visszavonás' : undefined}
                      aria-label={`${mine ? 'Te' : first.peer.fullName ?? 'Ő'}: ${item.deletedAt ? 'visszavont üzenet' : item.body ?? 'kép'}`} role="group"
                      className={`flex max-w-[78%] flex-col gap-1 rounded-2xl px-3 py-2 ${item.deletedAt ? 'border border-dashed border-line' : mine ? 'bg-[#1E5A8A]' : 'border border-line bg-panel'} ${mine ? 'rounded-br' : 'rounded-bl'} ${actions ? 'cursor-pointer' : ''}`}>
                      {item.deletedAt ? <span className="text-sm italic leading-[22px] text-ink-50">Üzenet visszavonva</span> : (
                        <>
                          {!!item.imageUrl && <img src={item.imageUrl} alt="Küldött kép" className="h-[220px] w-[220px] max-w-full rounded-xl bg-navy object-cover" />}
                          {!!item.body && <span className="whitespace-pre-wrap break-words text-base leading-[22px] text-ink-20">{item.body}</span>}
                        </>
                      )}
                      <div className="flex items-center justify-end gap-2">
                        <span className={META}>{item.editedAt && !item.deletedAt ? 'szerkesztve · ' : ''}{when(item.createdAt)}{actions ? (item.readAt ? '  ✓✓' : '  ✓') : ''}</span>
                        {/* the bubble's own click opens the same menu; this button is the keyboard / screen reader way in */}
                        {actions && <button type="button" aria-label="Üzenet műveletek" className={`${META} px-1 text-base leading-4`}>⋯</button>}
                      </div>
                    </div>
                    {mine && <Avatar uri={me.photoUrl} name={me.fullName} size={28} tier={me.membershipTier} />}
                  </div>
                );
              })}
            </div>
          </div>
          <ErrorText>{error}</ErrorText>
          {!first.canWrite ? (
            <div className="p-4"><Hint>{first.peer.deleted ? 'Ez a tag törölte a fiókját.' : 'Írni csak kölcsönösen elmentett névjegynek lehet. Vegyétek fel újra a kapcsolatot a Közösség fülön.'}</Hint></div>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex flex-col gap-1.5 border-t border-line bg-navy p-2">
              {editing && (
                <div className="flex items-center gap-2.5 px-2 pb-1">
                  <span className="t-small min-w-0 flex-1 truncate !text-gold">Szerkesztés: {editing.body}</span>
                  <button type="button" onClick={() => { setEditing(null); setText(''); }} aria-label="Szerkesztés megszakítása" className="t-small !text-ink-40">Mégse ✕</button>
                </div>
              )}
              {emoji && (
                <div className="flex flex-wrap justify-center">
                  {EMOJIS.map((e) => <button key={e} type="button" onClick={() => setText((t) => t + e)} aria-label={`Emoji ${e}`} className="flex h-10 w-11 items-center justify-center text-2xl">{e}</button>)}
                </div>
              )}
              <div className="flex items-end gap-1">
                <button type="button" onClick={() => setEmoji((v) => !v)} aria-label="Emojik" aria-pressed={emoji} className="flex h-11 w-10 shrink-0 items-center justify-center"><Smiley size={26} color={emoji ? colors.gold : colors.gray40} /></button>
                <button type="button" onClick={() => sendImage.mutate(undefined)} disabled={busy} aria-label="Kép küldése" className="flex h-11 w-10 shrink-0 items-center justify-center"><ImageIcon size={26} color={colors.gray40} /></button>
                <textarea value={text} onChange={(e) => setText(emojify(e.target.value, true))} placeholder="Írj üzenetet… (képet Ctrl+V-vel is beilleszthetsz)" maxLength={2000} aria-label="Üzenet"
                  rows={Math.min(4, text.split('\n').length)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }}
                  className="max-h-[120px] min-h-11 min-w-0 flex-1 resize-none rounded-[22px] border border-line bg-panel px-3.5 py-2.5 text-base text-white placeholder:text-ink-60 focus:border-gold focus:outline-none" />
                <button type="submit" disabled={busy || !text.trim()} aria-label={editing ? 'Mentés' : 'Küldés'} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gold disabled:opacity-50">
                  {busy ? <Spinner color={colors.black} size={20} /> : <PaperPlaneRight size={22} color={colors.black} weight="fill" />}
                </button>
              </div>
            </form>
          )}
        </>
      )}
      {menu && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end" role="dialog" aria-modal="true" aria-label="Üzenet műveletek">
          <button type="button" onClick={() => setMenu(null)} aria-label="Menü bezárása" className="absolute inset-0 cursor-default bg-black/55" />
          <div className="relative mx-auto flex w-full max-w-[560px] flex-col gap-2.5 rounded-t-[20px] border border-line bg-navy p-4">
            <p className="t-label line-clamp-2 break-words !text-ink-40">{menu.body ?? 'Kép'}</p>
            {!!menu.body && <ZbcButton title="Szerkesztés" variant="outline" onPress={() => { setEditing(menu); setText(menu.body ?? ''); setMenu(null); }} />}
            <ZbcButton title="Visszavonás" onPress={() => unsend.mutate(menu)} loading={unsend.isPending} />
            <ZbcButton title="Mégse" variant="outline" onPress={() => setMenu(null)} />
          </div>
        </div>
      )}
    </div>
  );
}
