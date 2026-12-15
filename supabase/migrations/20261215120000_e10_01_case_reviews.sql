-- E10-01 (FR-10): a clinician's review of a screening result, and the agreement counts.
--
-- A reviewer is a profile with the clinician flag or the 'reviewer' role. A review records the
-- zone the reviewer would give beside the zone the app recorded for that case. The app's zone is
-- read from the server's own inference row, never from the caller. A review changes nothing about
-- the case or its result. Reviews are append-only: a correction is a new row, and counts use the
-- latest review of each case by each reviewer, except that a miss stays counted. Review notes stay on
-- the phone: nothing here would read them, and a row cannot be erased.

create table public.case_reviews (
  id uuid primary key,
  case_id uuid not null references public.cases(id),
  inference_id uuid not null references public.inferences(id),
  facility_id uuid not null references public.facilities(id),
  reviewer uuid not null references auth.users(id),
  created_at timestamptz not null default clock_timestamp(),
  app_zone text not null check (app_zone in ('refer_now','unsure','low_risk')),
  reviewer_zone text not null check (reviewer_zone in ('refer_now','unsure','low_risk'))
);
create index case_reviews_facility_idx on public.case_reviews(facility_id, case_id, reviewer, created_at desc);
alter table public.case_reviews enable row level security;
-- No direct table access: reads and writes go through the functions below.
revoke all on public.case_reviews from public, anon, authenticated;
grant all on public.case_reviews to service_role;

create trigger immutable_case_reviews before update or delete on public.case_reviews
  for each row execute function private.reject_mutation();
create trigger case_review_write_audit after insert on public.case_reviews
  for each row execute function private.audit_write();

create function private.save_case_review(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me public.profiles; inf public.inferences; saved public.case_reviews; v_id uuid; v_case uuid;
begin
  select * into me from public.profiles
   where id = auth.uid() and disabled_at is null and facility_id is not null and (clinician or role = 'reviewer');
  if not found then raise exception 'Only a clinician or reviewer at a facility can review' using errcode = '42501'; end if;
  v_id := (p->>'id')::uuid;
  v_case := (p->>'case_id')::uuid;
  if not exists (select 1 from public.cases where id = v_case and facility_id = me.facility_id) then
    raise exception 'Case not found at your facility' using errcode = 'P0002';
  end if;
  select * into inf from public.inferences where case_id = v_case and zone <> 'retake' order by created_at desc, id limit 1;
  if not found then raise exception 'This case has no result on the server' using errcode = 'P0002'; end if;
  insert into public.case_reviews(id, case_id, inference_id, facility_id, reviewer, app_zone, reviewer_zone)
  values (v_id, v_case, inf.id, me.facility_id, me.id, inf.zone, p->>'reviewer_zone')
  on conflict (id) do nothing; -- a retry after a dropped connection is a safe replay
  select * into saved from public.case_reviews where id = v_id and reviewer = me.id and case_id = v_case;
  if not found then raise exception 'Review id belongs to another review' using errcode = '42501'; end if;
  return jsonb_build_object('id', saved.id, 'app_zone', saved.app_zone, 'reviewer_zone', saved.reviewer_zone);
end;
$$;

-- Counts only, for one facility: no case ids, codes or people.
create function private.review_stats() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles;
begin
  select * into me from public.profiles
   where id = auth.uid() and disabled_at is null and facility_id is not null and (clinician or role in ('reviewer','admin'));
  if not found then raise exception 'Only clinicians, reviewers and admins can see review counts' using errcode = '42501'; end if;
  return (
    with latest as (
      select distinct on (r.case_id, r.reviewer) r.app_zone, r.reviewer_zone, r.reviewer = c.created_by as own
        from public.case_reviews r join public.cases c on c.id = r.case_id
       where r.facility_id = me.facility_id
       order by r.case_id, r.reviewer, r.created_at desc, r.id
    )
    select jsonb_build_object(
      'reviewed', count(*),
      'agreed', count(*) filter (where app_zone = reviewer_zone),
      -- Any review that ever said Refer now, so a later correction cannot clear a possible harm.
      'missed', (select count(distinct r.case_id) from public.case_reviews r
                  where r.facility_id = me.facility_id and r.app_zone = 'low_risk' and r.reviewer_zone = 'refer_now'),
      'own_case', count(*) filter (where own)
    ) from latest
  );
end;
$$;

create function public.save_case_review(p jsonb) returns jsonb language sql security invoker set search_path = '' as $$ select private.save_case_review(p); $$;
create function public.review_stats() returns jsonb language sql security invoker set search_path = '' as $$ select private.review_stats(); $$;
revoke all on function public.save_case_review(jsonb), public.review_stats() from public, anon;
grant execute on function public.save_case_review(jsonb), public.review_stats() to authenticated;
revoke all on function private.save_case_review(jsonb), private.review_stats() from public, anon;
grant execute on function private.save_case_review(jsonb), private.review_stats() to authenticated;
