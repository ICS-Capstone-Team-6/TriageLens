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
