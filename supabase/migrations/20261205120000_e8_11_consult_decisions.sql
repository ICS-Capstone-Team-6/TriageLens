-- E8-11 (ADR-29): clinician designation and the record of each AI-suggestion decision.
--
-- Clinician: a flag on the profile, not a new value of profiles.role. A clinician also
-- screens and refers, and every existing rule checks role = 'health_worker'; a separate
-- role would lock clinicians out of those. Only trusted admins set it (service role or
-- provision_member.sql), like role and facility.
--
-- consult_decisions keeps what was suggested (names, doses and agreement counts) and what the
-- clinician approved, changed or rejected, with the model, prompt and rules versions
-- (TRD rule 5). Never the transcript or audio: those stay on the phone.

alter table public.profiles add column clinician boolean not null default false;

create table public.consult_decisions (
  id uuid primary key,
  facility_id uuid not null references public.facilities(id),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  case_id uuid references public.cases(id),
  model_version text not null check (length(model_version) between 1 and 128),
  prompt_version text not null check (length(prompt_version) between 1 and 64),
  rules_version text not null check (length(rules_version) between 1 and 64),
  asr_engine text not null check (asr_engine in ('moonshine-tiny-int8', 'web-speech', 'typed')),
  runs smallint not null check (runs between 0 and 10),
  asked smallint not null check (asked between 1 and 10 and runs <= asked),
  next_step text not null check (next_step in ('refer_urgently', 'refer', 'manage_here', 'none')),
  suggested jsonb not null check (jsonb_typeof(suggested) = 'object' and octet_length(suggested::text) <= 16384),
  decision jsonb not null check (jsonb_typeof(decision) = 'object' and octet_length(decision::text) <= 8192)
);
create index consult_decisions_facility_idx on public.consult_decisions(facility_id, created_at desc);
alter table public.consult_decisions enable row level security;
-- No direct table access: reads and writes go through the functions below.
revoke all on public.consult_decisions from anon, authenticated;
grant all on public.consult_decisions to service_role;

-- A decision is a record: it is never edited or deleted after it is saved.
create function private.consult_decisions_frozen() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Consult decisions cannot be changed' using errcode = '42501';
end;
$$;
create trigger consult_decisions_frozen before update or delete on public.consult_decisions
  for each row execute function private.consult_decisions_frozen();

create function private.save_consult_decision(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me public.profiles; v_case uuid; v_id uuid;
begin
  select * into me from public.profiles where id = auth.uid() and disabled_at is null and clinician and facility_id is not null;
  if not found then raise exception 'Only a clinician with a facility can save a decision' using errcode = '42501'; end if;
  v_id := (p->>'id')::uuid;
  v_case := nullif(p->>'case_id', '')::uuid;
  if v_case is not null and not exists (select 1 from public.cases where id = v_case and facility_id = me.facility_id) then
    raise exception 'Case not found at your facility' using errcode = '42501';
  end if;
  insert into public.consult_decisions(id, facility_id, created_by, case_id, model_version, prompt_version, rules_version, asr_engine, runs, asked, next_step, suggested, decision)
  values (v_id, me.facility_id, me.id, v_case, p->>'model_version', p->>'prompt_version', p->>'rules_version', p->>'asr_engine',
          (p->>'runs')::smallint, (p->>'asked')::smallint, p->>'next_step', coalesce(p->'suggested', '{}'), coalesce(p->'decision', '{}'))
  on conflict (id) do nothing; -- a retry after a dropped connection is a safe replay
  if not exists (select 1 from public.consult_decisions where id = v_id and created_by = me.id) then
    raise exception 'Decision id belongs to someone else' using errcode = '42501';
  end if;
  return jsonb_build_object('id', v_id);
end;
$$;

-- Clinicians and admins of a facility see its decisions, newest first. Counts and names only.
create function private.list_consult_decisions(p_limit integer) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles;
begin
  select * into me from public.profiles where id = auth.uid() and disabled_at is null and facility_id is not null and (clinician or role = 'admin');
  if not found then raise exception 'Only clinicians and admins can see decisions' using errcode = '42501'; end if;
  if p_limit is null or p_limit not between 1 and 200 then raise exception 'Limit must be 1..200' using errcode = '22023'; end if;
  return coalesce((select jsonb_agg(to_jsonb(d) - 'facility_id' order by d.created_at desc)
                     from (select * from public.consult_decisions where facility_id = me.facility_id order by created_at desc limit p_limit) d), '[]');
end;
$$;

-- my_role() now also says whether the caller is a clinician (the app shows the AI panel only then).
create or replace function private.my_role() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_build_object('role', role, 'facility_id', facility_id, 'clinician', clinician)
                     from public.profiles where id = auth.uid() and disabled_at is null), '{}');
$$;

create function public.save_consult_decision(p jsonb) returns jsonb language sql security invoker set search_path = '' as $$ select private.save_consult_decision(p); $$;
create function public.list_consult_decisions(p_limit integer default 50) returns jsonb language sql security invoker set search_path = '' as $$ select private.list_consult_decisions(p_limit); $$;
revoke all on function public.save_consult_decision(jsonb), public.list_consult_decisions(integer) from public, anon;
grant execute on function public.save_consult_decision(jsonb), public.list_consult_decisions(integer) to authenticated;
revoke all on function private.save_consult_decision(jsonb), private.list_consult_decisions(integer) from public, anon;
grant execute on function private.save_consult_decision(jsonb), private.list_consult_decisions(integer) to authenticated;

-- Per-user limit on AI requests (ADR-29, safety review). Each ask runs the GPU five times and a
-- wake-up keeps it on for five minutes, so a stuck retry loop or a shared token could spend the
-- monthly credit. The Edge Function takes a slot before calling the model; over the limit it
-- answers 429 with the seconds to wait. Only the user id, the kind and the time are kept, for two days.
create table private.consult_ai_calls (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('ask', 'warm')),
  at timestamptz not null default now()
);
create index consult_ai_calls_user_idx on private.consult_ai_calls(user_id, kind, at desc);
alter table private.consult_ai_calls enable row level security;
revoke all on private.consult_ai_calls from public, anon, authenticated;

-- Limits: 20 asks an hour and 60 a day; 30 wake-ups an hour.
create function private.take_consult_ai_call(p_kind text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  per_hour integer := case p_kind when 'ask' then 20 when 'warm' then 30 end;
  per_day integer := case p_kind when 'ask' then 60 when 'warm' then 240 end;
  n_hour integer; n_day integer; oldest timestamptz;
begin
  if per_hour is null then raise exception 'Unknown kind' using errcode = '22023'; end if;
  if not exists (select 1 from public.profiles where id = me and disabled_at is null and clinician) then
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
create function public.take_consult_ai_call(p_kind text) returns jsonb language sql security invoker set search_path = '' as $$ select private.take_consult_ai_call(p_kind); $$;
revoke all on function public.take_consult_ai_call(text), private.take_consult_ai_call(text) from public, anon;
grant execute on function public.take_consult_ai_call(text), private.take_consult_ai_call(text) to authenticated;
