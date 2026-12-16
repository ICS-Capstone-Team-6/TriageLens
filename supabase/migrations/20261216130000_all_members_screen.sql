-- Temporary, for the demo period: every active member with a facility may screen and refer,
-- not only health workers. An account with no facility, or a disabled one, is still refused.
-- Note this also lets reviewers, admins and maintainers read their own facility's cases.
-- To undo: restore the role = 'health_worker' condition from 20261021183250.
create or replace function private.worker_facility() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare f uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  select facility_id into f from public.profiles where id = auth.uid() and disabled_at is null;
  if f is null then raise exception 'An active facility assignment is required' using errcode = '42501'; end if;
  return f;
end;
$$;

-- The same for sharing the image with a referral. Reading images is unchanged.
create or replace function private.can_upload_referral_image(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.referrals r
    join public.profiles p on p.id = auth.uid() and p.disabled_at is null
    where r.id = private.referral_of_path(p_name)
      and r.from_facility = p.facility_id and r.image_consent and r.status <> 'closed');
$$;
