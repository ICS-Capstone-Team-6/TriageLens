-- E8-11 per-user limit on AI requests (ADR-29). Fake users only; all writes roll back.
-- Run with: bash supabase/test-local.sh
begin;
set local plpgsql.check_asserts = on;
do $$
declare
  fa uuid := gen_random_uuid();
  doc uuid := gen_random_uuid(); doc2 uuid := gen_random_uuid(); nurse uuid := gen_random_uuid();
  uid uuid; got jsonb; i integer; n integer := 0;
begin
  insert into public.facilities(id,name) values (fa,'FAKE limit test '||fa);
  foreach uid in array array[doc, doc2, nurse] loop
    insert into auth.users(id,email) values (uid, 'fake-'||uid||'@example.invalid');
  end loop;
  update public.profiles set facility_id=fa, clinician=true where id in (doc, doc2);
  update public.profiles set facility_id=fa where id=nurse;

  -- 20 asks an hour; the 21st waits, and says how long.
  perform set_config('request.jwt.claim.sub', doc::text, true);
  set local role authenticated;
  for i in 1..20 loop
    got := public.take_consult_ai_call('ask');
    assert got->>'ok' = 'true', format('ask %s allowed', i);
  end loop;
  got := public.take_consult_ai_call('ask');
  assert got->>'ok' = 'false', 'ask 21 refused';
  assert (got->>'retry_after')::integer between 1 and 3600, 'retry_after within the hour';
  -- Wake-ups have their own count.
  assert public.take_consult_ai_call('warm')->>'ok' = 'true', 'warm still allowed';
  -- An unknown kind is an error; the call log cannot be read or written directly.
  begin perform public.take_consult_ai_call('spend'); raise exception 'Unknown kind unexpectedly allowed'; exception when invalid_parameter_value then n:=n+1; end;
  begin perform count(*) from private.consult_ai_calls; raise exception 'Direct read unexpectedly allowed'; exception when insufficient_privilege then n:=n+1; end;
  begin insert into private.consult_ai_calls(user_id, kind) values (doc, 'ask'); raise exception 'Direct write unexpectedly allowed'; exception when insufficient_privilege then n:=n+1; end;
  reset role;

  -- 60 asks a day: older asks still count toward the day.
  insert into private.consult_ai_calls(user_id, kind, at) select doc2, 'ask', now() - make_interval(hours => 2) - make_interval(mins => g) from generate_series(1, 60) g;
  perform set_config('request.jwt.claim.sub', doc2::text, true);
  set local role authenticated;
  got := public.take_consult_ai_call('ask');
  assert got->>'ok' = 'false', 'day limit refuses';
  assert (got->>'retry_after')::integer > 3600, 'day limit waits past the hour';
  reset role;

  -- A worker who is not a clinician cannot take a slot.
  perform set_config('request.jwt.claim.sub', nurse::text, true);
  set local role authenticated;
  begin perform public.take_consult_ai_call('ask'); raise exception 'Nurse unexpectedly allowed'; exception when insufficient_privilege then n:=n+1; end;
  begin perform public.take_consult_ai_call('warm'); raise exception 'Nurse warm unexpectedly allowed'; exception when insufficient_privilege then n:=n+1; end;
  -- ADR-30: key points are for any active worker, with their own count (30 an hour).
  for i in 1..30 loop
    assert public.take_consult_ai_call('extract')->>'ok' = 'true', format('extract %s allowed', i);
  end loop;
  assert public.take_consult_ai_call('extract')->>'ok' = 'false', 'extract 31 refused';
  reset role;

  -- A disabled worker gets no key points.
  update public.profiles set disabled_at = now() where id = nurse;
  set local role authenticated;
  begin perform public.take_consult_ai_call('extract'); raise exception 'Disabled user unexpectedly allowed'; exception when insufficient_privilege then n:=n+1; end;
  reset role;

  assert n = 6, format('expected 6 refusals, got %s', n);
  raise notice 'consult_ai_limit: all checks passed';
end;
$$;
rollback;
