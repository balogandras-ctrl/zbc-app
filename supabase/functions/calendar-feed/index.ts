// Private iCalendar feed of the club calendar: GET /functions/v1/calendar-feed?token=<member secret>
// Calendar apps cannot send a login, so the secret in the URL is the key (the member can rotate it in the app).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

interface FeedEvent { id: string; title: string; description: string | null; location: string | null; startsAt: string; endsAt: string | null; modifiedAt: string; attending: boolean }

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const stamp = (d: string | number) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const bytes = (s: string) => new TextEncoder().encode(s).length;
/** 75-octet line folding (RFC 5545). */
const fold = (line: string) => {
  const out: string[] = []; let s = line;
  while (bytes(s) > 73) { let i = 73; while (bytes(s.slice(0, i)) > 73) i--; out.push(s.slice(0, i)); s = ' ' + s.slice(i); }
  out.push(s);
  return out.join('\r\n');
};

Deno.serve(async (req) => {
  const token = new URL(req.url).searchParams.get('token') ?? '';
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data, error } = await supabase.rpc('calendar_feed', { p_token: token });
  if (error) return new Response('error', { status: 500 });
  if (!data) return new Response('not found', { status: 404 });   // unknown or rotated secret

  const appUrl = Deno.env.get('PUBLIC_WEB_URL') ?? '';   // optional: link back to the app in each event
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Zen Business Club//ZBC app//HU', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Zen Business Club', 'X-WR-TIMEZONE:Europe/Budapest'];
  for (const e of (data as { events: FeedEvent[] }).events) {
    const desc = [e.description, e.attending ? 'Részt veszel.' : null, appUrl ? `${appUrl}/events` : null].filter(Boolean).join('\n');
    lines.push('BEGIN:VEVENT', `UID:${e.id}@zbcapp.hu`, `DTSTAMP:${stamp(e.modifiedAt)}`, `DTSTART:${stamp(e.startsAt)}`,
      `DTEND:${stamp(e.endsAt ?? new Date(e.startsAt).getTime() + 2 * 3_600_000)}`, `SUMMARY:${esc(e.title)}`, `DESCRIPTION:${esc(desc)}`);
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return new Response(lines.map(fold).join('\r\n') + '\r\n', { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'private, max-age=300' } });
});
