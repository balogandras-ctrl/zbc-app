// Single API surface of the app. Every data call is a Postgres function (supabase/migrations) called over RPC:
// the function checks who is asking and returns the same JSON shapes the screens use (src/api/types.ts).
// Auth is Supabase Auth; images live in Supabase Storage.
import { supabase } from '@/integrations/supabase/client';
import { buildVCard, vcardFileName } from '@/lib/vcard';
import { ApiError, type Card, type ClubEvent, type ConnectionAnswer, type ConnectionHit, type ConnectionRequests, type ContactDetail, type ContactPage, type Conversation, type GoogleEvent, type GoogleStatus, type GratitudeCard, type GratitudeCardItem, type HomeData, type Member, type MemberSummary, type Message, type MyStats, type Notifications, type ProfilePatch, type QrIssued, type QrMine, type QrPreview, type QrStatus, type ThreadPage } from './types';

export { ApiError };
export const PASSWORD_MIN = 8;
const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const PHOTO_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Client-generated id for sends: a retried request with the same id stores nothing twice. */
export const newId = () => crypto.randomUUID();

function toApiError(e: { message?: string; details?: string | null; hint?: string | null; code?: string; status?: number }): ApiError {
  // raised by the SQL functions (private.fail): message for the user, code in `details`, HTTP-like status in `hint`
  if (e.code === 'P0001') return new ApiError(e.message ?? 'Hiba történt.', e.details || 'ERROR', Number(e.hint) || 400);
  if (e.code === 'PGRST301' || e.status === 401) return new ApiError('Lejárt a munkameneted. Lépj be újra.', 'UNAUTHORIZED', 401);
  if (!e.code && /fetch|network/i.test(e.message ?? '')) return new ApiError('Nincs kapcsolat a szerverrel. Ellenőrizd az internetkapcsolatot.', 'NETWORK', 0);
  console.error(e);
  return new ApiError('Szerverhiba. Próbáld újra később.', 'INTERNAL', 500);
}

const PUBLIC_IMAGE_FIELDS = new Set(['photoUrl', 'backgroundUrl', 'cardBackgroundUrl']);
/** The functions return storage paths for profile images; this turns them into URLs (absolute URLs pass through). */
function withImageUrls<T>(v: T): T {
  if (Array.isArray(v)) v.forEach(withImageUrls);
  else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      if (PUBLIC_IMAGE_FIELDS.has(k) && typeof x === 'string' && !/^https?:/.test(x)) (v as Record<string, unknown>)[k] = supabase.storage.from('avatars').getPublicUrl(x).data.publicUrl;
      else withImageUrls(x);
    }
  }
  return v;
}

export async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw toApiError(error);
  return withImageUrls(data as T);
}

/** Message images are private: the function returns the storage path, replaced here by a 24 h signed URL. */
async function signImages<T extends { imageUrl: string | null }>(msgs: T[]): Promise<T[]> {
  const paths = msgs.map((m) => m.imageUrl).filter((p): p is string => !!p);
  if (!paths.length) return msgs;
  const { data } = await supabase.storage.from('message-images').createSignedUrls(paths, 86_400);
  const byPath = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
  for (const m of msgs) if (m.imageUrl) m.imageUrl = byPath.get(m.imageUrl) ?? null;
  return msgs;
}

async function uid(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new ApiError('Jelentkezz be.', 'UNAUTHORIZED', 401);
  return data.session.user.id;
}

/** Uploads into the caller's own folder; the bucket enforces type and size again. */
async function upload(bucket: 'avatars' | 'message-images', prefix: string, file: Blob): Promise<string> {
  const ext = PHOTO_EXT[file.type];
  if (!ext) throw new ApiError('Csak JPEG, PNG vagy WebP képet tölthetsz fel.', 'PHOTO_TYPE', 400);
  if (file.size > PHOTO_MAX_BYTES) throw new ApiError('A kép legfeljebb 5 MB lehet.', 'PHOTO_TOO_LARGE', 400);
  const path = `${await uid()}/${prefix}${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type, cacheControl: '31536000' });
  if (error) throw new ApiError('A képet nem sikerült feltölteni.', 'UPLOAD_FAILED', 400);
  return path;
}

/** Removes the caller's earlier files of one kind ("photo-" / "bg-") once the new one is saved. */
async function pruneAvatars(prefix: string, keep: string | null) {
  const me = await uid();
  const { data } = await supabase.storage.from('avatars').list(me);
  const old = (data ?? []).filter((f) => f.name.startsWith(prefix)).map((f) => `${me}/${f.name}`).filter((p) => p !== keep);
  if (old.length) await supabase.storage.from('avatars').remove(old);
}

async function setImage(fn: 'set_photo' | 'set_card_background', prefix: string, file: Blob | null): Promise<Member> {
  const key = file ? await upload('avatars', prefix, file) : null;
  const me = await rpc<Member>(fn, { p_key: key });
  pruneAvatars(prefix, key).catch(() => {});
  return me;
}

const authError = (e: { message: string; code?: string; status?: number }): ApiError => {
  if (e.code === 'invalid_credentials' || /invalid login/i.test(e.message)) return new ApiError('Hibás e-mail cím vagy jelszó.', 'UNAUTHORIZED', 401);
  if (e.code === 'email_not_confirmed' || /not confirmed/i.test(e.message)) return new ApiError('Erősítsd meg az e-mail címedet a kiküldött levélben, majd lépj be.', 'EMAIL_NOT_VERIFIED', 403);
  if (e.code === 'user_already_exists' || /already registered/i.test(e.message)) return new ApiError('Ezzel az e-mail címmel már van fiók. Lépj be, vagy kérj új jelszót.', 'EMAIL_TAKEN', 409);
  if (e.code === 'weak_password') return new ApiError(`A jelszó legalább ${PASSWORD_MIN} karakter legyen.`, 'VALIDATION', 400);
  if (e.code === 'same_password') return new ApiError('Az új jelszó nem egyezhet a régivel.', 'VALIDATION', 400);
  if (e.status === 429 || /rate limit/i.test(e.message)) return new ApiError('Túl sok próbálkozás. Várj egy percet, majd próbáld újra.', 'RATE_LIMITED', 429);
  if (!e.status) return new ApiError('Nincs kapcsolat a szerverrel. Ellenőrizd az internetkapcsolatot.', 'NETWORK', 0);
  return new ApiError('Hiba történt. Próbáld újra.', 'AUTH', e.status);
};

const origin = () => window.location.origin;

export const api = {
  // --- account (Supabase Auth) ---
  async login(email: string, password: string): Promise<Member> {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) throw authError(error);
    return api.me();
  },
  /** Returns the profile when the account is usable at once, or null when the e-mail must be confirmed first. */
  async register(email: string, password: string): Promise<Member | null> {
    if (password.length < PASSWORD_MIN) throw new ApiError(`A jelszó legalább ${PASSWORD_MIN} karakter legyen.`, 'VALIDATION', 400);
    const { data, error } = await supabase.auth.signUp({ email: email.trim().toLowerCase(), password, options: { emailRedirectTo: origin() } });
    if (error) throw authError(error);
    // with e-mail confirmation on, Supabase answers an existing address with a user that has no identities
    if (data.user && data.user.identities?.length === 0) throw authError({ message: 'already registered', code: 'user_already_exists', status: 422 });
    return data.session ? api.me() : null;
  },
  /** Whitelisted members (admin console -> Engedélyezett tagok) set their password; their name comes from the list. */
  async firstLogin(email: string, password: string): Promise<Member | null> {
    const status = await rpc<'ok' | 'used' | 'not_allowed'>('allowed_member_status', { p_email: email.trim().toLowerCase() });
    if (status === 'not_allowed') throw new ApiError('Ez az email cím nem szerepel a rendszerben. Vedd fel velünk a kapcsolatot.', 'NOT_ALLOWED', 400);
    if (status === 'used') throw new ApiError('Ez az email cím már regisztrálva van.', 'ALREADY_REGISTERED', 400);
    return api.register(email, password);
  },
  async logout(): Promise<void> { await supabase.auth.signOut(); },
  async resendVerification(email: string): Promise<void> {
    const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: origin() } });
    if (error) throw authError(error);
  },
  async forgotPassword(email: string): Promise<void> {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${origin()}/reset-password` });
    if (error && error.status === 429) throw authError(error);   // same reply for known and unknown addresses
  },
  /** Sets the new password; works in the recovery session the e-mail link opens. */
  async resetPassword(password: string): Promise<void> {
    if (password.length < PASSWORD_MIN) throw new ApiError(`A jelszó legalább ${PASSWORD_MIN} karakter legyen.`, 'VALIDATION', 400);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error.status === 401 || /session/i.test(error.message) ? new ApiError('A visszaállító link érvénytelen vagy lejárt. Kérj újat.', 'RESET_TOKEN_INVALID', 400) : authError(error);
    await supabase.auth.signOut({ scope: 'others' });   // every earlier session is logged out
  },
  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    if (newPassword.length < PASSWORD_MIN) throw new ApiError(`A jelszó legalább ${PASSWORD_MIN} karakter legyen.`, 'VALIDATION', 400);
    const { data } = await supabase.auth.getUser();
    const check = await supabase.auth.signInWithPassword({ email: data.user?.email ?? '', password: currentPassword });
    if (check.error) throw new ApiError('A jelenlegi jelszó nem megfelelő.', 'WRONG_PASSWORD', 400);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw authError(error);
    await supabase.auth.signOut({ scope: 'others' });   // every other device is logged out
  },
  async deleteAccount(password: string): Promise<void> {
    await rpc('delete_account', { p_password: password });
    await Promise.all([pruneAvatars('photo-', null), pruneAvatars('bg-', null)]).catch(() => {});   // the files go with the account
    await supabase.auth.signOut({ scope: 'local' });
  },

  // --- own profile and card ---
  me: () => rpc<Member>('me'),
  updateMe: (patch: ProfilePatch) => rpc<Member>('update_me', { p_patch: patch }),
  uploadPhoto: (file: Blob) => setImage('set_photo', 'photo-', file),
  deletePhoto: () => setImage('set_photo', 'photo-', null),
  uploadCardBackground: (file: Blob) => setImage('set_card_background', 'bg-', file),
  deleteCardBackground: () => setImage('set_card_background', 'bg-', null),
  myCard: () => rpc<Card>('my_card'),

  // --- QR exchange (two-sided) ---
  async qrIssue(): Promise<QrIssued> {
    const r = await rpc<Omit<QrIssued, 'url'>>('qr_issue');
    return { ...r, url: `${origin()}/q/${r.token}` };
  },
  async qrRevoke(): Promise<void> { await rpc('qr_revoke'); },
  qrPreview: (qrToken: string) => rpc<QrPreview>('qr_preview', { p_token: qrToken }),
  qrRequest: (qrToken: string) => rpc<{ status: QrStatus; message: string | null }>('qr_request', { p_token: qrToken }),
  qrMine: () => rpc<QrMine>('qr_mine'),
  qrApprove: () => rpc<{ status: 'ok'; contact: Card }>('qr_approve'),
  async qrDecline(): Promise<void> { await rpc('qr_decline'); },

  // --- contacts ("Névjegyeim") ---
  contacts: (q = '', cursor: string | null = null) => rpc<ContactPage>('list_contacts', { p_q: q, p_limit: 30, p_cursor: cursor }),
  contact: (id: string) => rpc<ContactDetail>('get_contact', { p_id: id }),
  async removeContact(id: string): Promise<void> { await rpc('remove_contact', { p_id: id }); },
  async contactVcard(id: string): Promise<{ text: string; fileName: string }> {
    const c = await api.contact(id);
    return { text: buildVCard(c), fileName: vcardFileName(c.fullName) };
  },

  // --- gratitude cards and statistics ---
  searchMembers: (q: string) => rpc<MemberSummary[]>('search_members', { p_q: q }),
  /** `opId`: see newId(). */
  sendCard: (recipientId: string, valuePoints: number, message: string, opId: string = newId()) =>
    rpc<GratitudeCard>('send_card', { p_recipient: recipientId, p_points: valuePoints, p_message: message, p_op_id: opId }),
  myStats: () => rpc<MyStats>('my_stats'),
  cards: (box: 'received' | 'sent', cursor: string | null = null) => rpc<{ items: GratitudeCardItem[]; nextCursor: string | null }>('my_cards', { p_box: box, p_limit: 30, p_cursor: cursor }),
  async cardsSeen(): Promise<void> { await rpc('cards_seen'); },

  // --- home catalog ---
  home: () => rpc<HomeData>('home'),
  /** Server gate of a service/module page: status 403 when locked, 404 when unknown. */
  feature: (kind: 'services' | 'modules', id: string) => rpc<{ key: string; status: 'available' }>('feature', { p_kind: kind, p_id: id }),
  async matchaPurchase(): Promise<void> { await rpc('matcha_purchase'); },

  // --- Kapcsolatkereső and the bell ---
  connectionSearch: (q: string) => rpc<ConnectionHit[]>('connection_search', { p_q: q }),
  connectionRequests: () => rpc<ConnectionRequests>('connection_requests'),
  connectionRequest: (recipientId: string) => rpc<ConnectionAnswer>('connection_request', { p_recipient: recipientId }),
  connectionAccept: (id: string) => rpc<ConnectionAnswer>('connection_answer', { p_id: id, p_accept: true }),
  connectionDecline: (id: string) => rpc<ConnectionAnswer>('connection_answer', { p_id: id, p_accept: false }),
  notifications: () => rpc<Notifications>('get_notifications'),

  // --- messages between mutual contacts ---
  async conversations(): Promise<{ items: Conversation[] }> {
    const r = await rpc<{ items: Conversation[] }>('list_conversations');
    await signImages(r.items.map((c) => c.last));
    return r;
  },
  async thread(peerId: string, before: string | null = null): Promise<ThreadPage> {
    const r = await rpc<ThreadPage>('get_thread', { p_peer: peerId, p_before: before, p_limit: 50 });
    await signImages(r.items);
    return r;
  },
  sendMessage: (peerId: string, body: string, opId: string = newId()) => rpc<Message>('send_message', { p_peer: peerId, p_body: body, p_image_key: null, p_op_id: opId }),
  async sendImageMessage(peerId: string, file: Blob, caption?: string): Promise<Message> {
    const key = await upload('message-images', '', file);
    try {
      return (await signImages([await rpc<Message>('send_message', { p_peer: peerId, p_body: caption?.trim() || null, p_image_key: key, p_op_id: null })]))[0];
    } catch (e) {
      supabase.storage.from('message-images').remove([key]).catch(() => {});
      throw e;
    }
  },
  editMessage: (peerId: string, msgId: string, body: string) => rpc<Message>('edit_message', { p_peer: peerId, p_msg: msgId, p_body: body }),
  async unsendMessage(peerId: string, msgId: string): Promise<Message> {
    const r = await rpc<Message & { removedImageKey: string | null }>('unsend_message', { p_peer: peerId, p_msg: msgId });
    if (r.removedImageKey) supabase.storage.from('message-images').remove([r.removedImageKey]).catch(() => {});
    return r;
  },

  // --- club calendar ---
  events: (from: string, to: string) => rpc<{ items: ClubEvent[] }>('list_events', { p_from: from, p_to: to }),
  /** Private iCalendar feed (served by the `calendar-feed` edge function); rotate = new secret, the old URL dies. */
  async calendarFeed(rotate = false): Promise<{ url: string }> {
    const { token } = await rpc<{ token: string }>('calendar_token', { p_rotate: rotate });
    const base = new URL(supabase.storage.from('avatars').getPublicUrl('x').data.publicUrl).origin;
    return { url: `${base}/functions/v1/calendar-feed?token=${token}` };
  },
  // shortcut: Google Calendar sync is not ported (needs an OAuth edge function + Google credentials); the calendar
  // page explains itself while `available` is false. Upgrade when the club wants it back (the old implementation is
  // apps/api/src/google.ts in the previous repository).
  googleStatus: async (): Promise<GoogleStatus> => ({ available: false, connected: false, email: null, lastSyncAt: null, lastError: null }),
  googleConnectUrl: async (): Promise<{ url: string }> => { throw new ApiError('A Google-naptár összekötés még nincs beállítva.', 'GOOGLE_UNAVAILABLE', 400); },
  googleDisconnect: async (): Promise<void> => {},
  googleEvents: async (_from: string, _to: string): Promise<{ items: GoogleEvent[] }> => ({ items: [] }),
};
export type Api = typeof api;
