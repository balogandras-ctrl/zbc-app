-- Event audience is an explicit event attribute, distinct from attendance.
-- Existing events default to OPEN. No event_attendees rows are removed.
alter table public.events
  add column if not exists audience text not null default 'OPEN'
  constraint chk_events_audience check (audience in ('OPEN', 'ZBC_ONLY'));

create or replace function private.event_json(e public.events, p_me uuid) returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('id', e.id, 'title', e.title, 'description', e.description,
    'location', e.location, 'startsAt', e.starts_at, 'endsAt', e.ends_at, 'audience', e.audience,
    'attendees', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'fullName', u.full_name,
    'companyName', u.company_name, 'photoUrl', private.photo(u)) order by u.full_name)
    from event_attendees a join profiles u on u.id = a.user_id
    where a.event_id = e.id and u.deleted_at is null), '[]'::jsonb))
  || case when p_me is null then '{}'::jsonb
    else jsonb_build_object('attending', exists (
      select 1 from event_attendees a where a.event_id = e.id and a.user_id = p_me)) end $$;

-- Existing attendees can be edited by a future participation workflow; the editor
-- no longer sends attendeeIds and therefore does not alter them.
create or replace function public.admin_save_event(p_id uuid, p_event jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.profiles := private.admin_me();
  e public.events;
begin
  if p_id is not null then
    select * into e from events where id = p_id for update;
    if e.id is null then perform private.fail('NOT_FOUND', 'Ez az esemény nem található.', 404); end if;
  end if;
  if p_event ? 'title' then e.title := btrim(coalesce(p_event ->> 'title', '')); end if;
  if coalesce(e.title, '') = '' then perform private.fail('VALIDATION', 'A cím kötelező.'); end if;
  if char_length(e.title) > 200 then perform private.fail('VALIDATION', 'Túl hosszú szöveg.'); end if;
  e.description := private.patch_text(p_event, 'description', e.description, 4000);
  e.location := private.patch_text(p_event, 'location', e.location, 300);
  if p_event ? 'audience' then
    if p_event ->> 'audience' not in ('OPEN', 'ZBC_ONLY') then
      perform private.fail('VALIDATION', 'Érvénytelen rendezvénytípus.');
    end if;
    e.audience := p_event ->> 'audience';
  end if;
  begin
    if p_event ? 'startsAt' then e.starts_at := (p_event ->> 'startsAt')::timestamptz; end if;
    if p_event ? 'endsAt' then e.ends_at := (p_event ->> 'endsAt')::timestamptz; end if;
  exception when others then perform private.fail('VALIDATION', 'Hibás dátum.');
  end;
  if e.starts_at is null then perform private.fail('VALIDATION', 'A kezdés időpontja kötelező.'); end if;
  if e.ends_at is not null and e.ends_at < e.starts_at then
    perform private.fail('VALIDATION', 'A befejezés nem lehet korábban, mint a kezdés.');
  end if;
  if p_id is null then
    insert into events (title, description, location, starts_at, ends_at, audience, created_by)
      values (e.title, e.description, e.location, e.starts_at, e.ends_at,
        coalesce(e.audience, 'OPEN'), me.id) returning * into e;
  else
    update events set title = e.title, description = e.description, location = e.location,
      starts_at = e.starts_at, ends_at = e.ends_at, audience = e.audience
      where id = p_id returning * into e;
  end if;
  -- Compatibility for existing callers that may still explicitly send attendeeIds.
  if p_event ? 'attendeeIds' then
    delete from event_attendees where event_id = e.id;
    insert into event_attendees (event_id, user_id)
      select distinct e.id, u.id from profiles u
      where u.deleted_at is null and u.id::text in (
        select jsonb_array_elements_text(p_event -> 'attendeeIds'));
  end if;
  return private.event_json(e, null);
end $$;
