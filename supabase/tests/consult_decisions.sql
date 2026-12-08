-- E8-11 consult decision checks (ADR-29): 9 refusals plus the asserts below. Fake users and data only; all writes roll back.
-- Run with: bash supabase/test-local.sh
begin;
set local plpgsql.check_asserts = on;
do $$
declare
  fa uuid := gen_random_uuid(); fb uuid := gen_random_uuid();
  doc uuid := gen_random_uuid(); nurse uuid := gen_random_uuid(); doc_b uuid := gen_random_uuid(); adm uuid := gen_random_uuid();
  ca uuid := gen_random_uuid(); cb uuid := gen_random_uuid(); d1 uuid := gen_random_uuid(); uid uuid; got jsonb; n integer := 0;
  body jsonb;
begin
  insert into public.facilities(id,name) values (fa,'FAKE consult test A '||fa), (fb,'FAKE consult test B '||fb);
  foreach uid in array array[doc, nurse, doc_b, adm] loop
    insert into auth.users(id,email) values (uid, 'fake-'||uid||'@example.invalid');
  end loop;
  update public.profiles set facility_id=fa, clinician=true where id=doc;
  update public.profiles set facility_id=fa where id=nurse;
  update public.profiles set facility_id=fb, clinician=true where id=doc_b;
  update public.profiles set facility_id=fa, role='admin' where id=adm;
  insert into public.cases(id,facility_id,created_by,age_band,client_version) values (ca,fa,nurse,'35-44',1), (cb,fb,doc_b,'25-34',1);
  body := jsonb_build_object('id',d1,'case_id',ca,'model_version','medgemma-2-e4b-it','prompt_version','consult-prompt-v1','rules_version','dictation-rules-v0',
    'asr_engine','moonshine-tiny-int8','runs',5,'asked',5,'next_step','refer',
    'suggested',jsonb_build_object('conditions',jsonb_build_array(jsonb_build_object('name','Tuberculosis','agree',5))),
    'decision',jsonb_build_object('approved',jsonb_build_array(),'rejected',jsonb_build_array(),'note','refer for a TB test'));

  -- A nurse (not a clinician) cannot save or list.
  perform set_config('request.jwt.claim.sub', nurse::text, true);
  set local role authenticated;
  begin perform public.save_consult_decision(body); raise exception 'Nurse save unexpectedly allowed'; exception when insufficient_privilege then n:=n+1; end;
  begin perform public.list_consult_decisions(); raise exception 'Nurse list unexpectedly allowed'; exception when insufficient_privilege then n:=n+1; end;
  -- No direct table access for anyone signed in.
  begin perform count(*) from public.consult_decisions; raise exception 'Direct read unexpectedly allowed'; exception when insufficient_privilege then n:=n+1; end;
  reset role;

  -- The clinician saves; a replay with the same id is harmless.
  perform set_config('request.jwt.claim.sub', doc::text, true);
  set local role authenticated;
  got := public.save_consult_decision(body);
  assert got->>'id' = d1::text, 'save returns the id';
  perform public.save_consult_decision(body);
  got := public.list_consult_decisions();
  assert jsonb_array_length(got) = 1, 'one decision after a replay';
  assert got->0->>'prompt_version' = 'consult-prompt-v1' and got->0->>'model_version' = 'medgemma-2-e4b-it', 'versions are kept';
  assert (got->0) ? 'facility_id' = false, 'facility id is not returned';
  assert public.my_role()->>'clinician' = 'true', 'my_role reports the clinician flag';
  -- A case from another facility is refused.
  begin perform public.save_consult_decision(body || jsonb_build_object('id',gen_random_uuid(),'case_id',cb)); raise exception 'Other facility case unexpectedly allowed'; exception when insufficient_privilege then n:=n+1; end;
  -- A bad engine or next step is refused by the table checks.
  begin perform public.save_consult_decision(body || jsonb_build_object('id',gen_random_uuid(),'asr_engine','magic')); raise exception 'Bad engine unexpectedly allowed'; exception when check_violation then n:=n+1; end;
  begin perform public.save_consult_decision(body || jsonb_build_object('id',gen_random_uuid(),'runs',6)); raise exception 'Runs over asked unexpectedly allowed'; exception when check_violation then n:=n+1; end;
  reset role;

  -- The admin of the same facility can read; a clinician at another facility sees nothing, and cannot take over the id.
  perform set_config('request.jwt.claim.sub', adm::text, true);
  set local role authenticated;
  assert jsonb_array_length(public.list_consult_decisions()) = 1, 'admin sees own facility';
  reset role;
  perform set_config('request.jwt.claim.sub', doc_b::text, true);
  set local role authenticated;
  assert jsonb_array_length(public.list_consult_decisions()) = 0, 'other facility sees none';
  begin perform public.save_consult_decision(body || jsonb_build_object('case_id',cb)); raise exception 'Id takeover unexpectedly allowed'; exception when insufficient_privilege then n:=n+1; end;
  reset role;

  -- Saved decisions never change.
  begin update public.consult_decisions set next_step='none' where id=d1; raise exception 'Update unexpectedly allowed'; exception when insufficient_privilege then n:=n+1; end;
  begin delete from public.consult_decisions where id=d1; raise exception 'Delete unexpectedly allowed'; exception when insufficient_privilege then n:=n+1; end;

  assert n = 9, format('expected 9 refusals, got %s', n);
  raise notice 'consult_decisions: all checks passed';
end;
$$;
rollback;
