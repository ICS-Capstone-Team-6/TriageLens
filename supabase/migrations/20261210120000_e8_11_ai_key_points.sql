-- E8-11, ADR-30: MedGemma key points when online, for any active worker (not only clinicians).
-- Adds the 'extract' kind to the per-user AI limit: 30 an hour, 150 a day. 'ask' and 'warm'
-- stay clinician-only. Nothing about the consult is stored here, only the time of each call.
alter table private.consult_ai_calls drop constraint consult_ai_calls_kind_check;
alter table private.consult_ai_calls add constraint consult_ai_calls_kind_check check (kind in ('ask', 'warm', 'extract'));

create or replace function private.take_consult_ai_call(p_kind text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  per_hour integer := case p_kind when 'ask' then 20 when 'warm' then 30 when 'extract' then 30 end;
  per_day integer := case p_kind when 'ask' then 60 when 'warm' then 240 when 'extract' then 150 end;
  n_hour integer; n_day integer; oldest timestamptz;
begin
  if per_hour is null then raise exception 'Unknown kind' using errcode = '22023'; end if;
  if p_kind = 'extract' then
    if not exists (select 1 from public.profiles where id = me and disabled_at is null) then
      raise exception 'Only an active user can ask for key points' using errcode = '42501';
    end if;
  elsif not exists (select 1 from public.profiles where id = me and disabled_at is null and clinician) then
    raise exception 'Only a clinician can ask for suggestions' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('consult_ai:' || me::text)); -- parallel asks are counted one at a time
  delete from private.consult_ai_calls where user_id = me and at < now() - interval '2 days';
  select count(*) filter (where at > now() - interval '1 hour'), count(*) into n_hour, n_day
    from private.consult_ai_calls where user_id = me and kind = p_kind and at > now() - interval '1 day';
  if n_hour >= per_hour then
    select at into oldest from private.consult_ai_calls where user_id = me and kind = p_kind and at > now() - interval '1 hour' order by at offset (n_hour - per_hour) limit 1;
    return jsonb_build_object('ok', false, 'retry_after', greatest(1, ceil(extract(epoch from (oldest + interval '1 hour' - now())))::integer));
  end if;
  if n_day >= per_day then
    select at into oldest from private.consult_ai_calls where user_id = me and kind = p_kind and at > now() - interval '1 day' order by at offset (n_day - per_day) limit 1;
    return jsonb_build_object('ok', false, 'retry_after', greatest(1, ceil(extract(epoch from (oldest + interval '1 day' - now())))::integer));
  end if;
  insert into private.consult_ai_calls(user_id, kind) values (me, p_kind);
  return jsonb_build_object('ok', true);
end;
$$;
