-- E10-01 case review checks. Fake users and data only; all writes roll back.
-- Run with: bash supabase/test-local.sh
begin;
set local plpgsql.check_asserts = on;
do $$
declare
  fa uuid := gen_random_uuid(); fb uuid := gen_random_uuid();
  nurse uuid := gen_random_uuid(); doc uuid := gen_random_uuid(); rev uuid := gen_random_uuid(); doc_b uuid := gen_random_uuid(); adm uuid := gen_random_uuid();
  ca uuid := gen_random_uuid(); empty_case uuid := gen_random_uuid(); r1 uuid := gen_random_uuid(); uid uuid; got jsonb; n integer := 0;
  body jsonb;
begin
  insert into public.facilities(id,name) values (fa,'FAKE review test A '||fa), (fb,'FAKE review test B '||fb);
  foreach uid in array array[nurse, doc, rev, doc_b, adm] loop
    insert into auth.users(id,email) values (uid, 'fake-'||uid||'@example.invalid');
  end loop;
  update public.profiles set facility_id=fa where id=nurse;
  update public.profiles set facility_id=fa, clinician=true where id=doc;
  update public.profiles set facility_id=fa, role='reviewer' where id=rev;
  update public.profiles set facility_id=fb, clinician=true where id=doc_b;
  update public.profiles set facility_id=fa, role='admin' where id=adm;
  insert into public.cases(id,facility_id,created_by,age_band,client_version) values (ca,fa,nurse,'35-44',1), (empty_case,fa,nurse,'25-34',1);
  insert into public.inferences(id,case_id,model_name,model_version,thresholds_version,outputs,zone,quality_scores,latency_ms)
  values (gen_random_uuid(), ca, 'fake', 'fake', 'fake', '{}', 'low_risk', '{}', 1);
  body := jsonb_build_object('id',r1,'case_id',ca,'reviewer_zone','refer_now','app_zone','refer_now');

  -- A health worker who is not a clinician can neither review nor see counts.
  perform set_config('request.jwt.claim.sub', nurse::text, true);
  set local role authenticated;
  begin perform public.save_case_review(body); raise exception 'Nurse review unexpectedly allowed'; exception when insufficient_privilege then n:=n+1; end;
  begin perform public.review_stats(); raise exception 'Nurse stats unexpectedly allowed'; exception when insufficient_privilege then n:=n+1; end;
  begin perform count(*) from public.case_reviews; raise exception 'Direct read unexpectedly allowed'; exception when insufficient_privilege then n:=n+1; end;
  reset role;

  -- The clinician reviews. The app zone comes from the server row, not from the request.
  perform set_config('request.jwt.claim.sub', doc::text, true);
  set local role authenticated;
  got := public.save_case_review(body);
  assert got->>'app_zone' = 'low_risk', 'app zone is the server''s';
  perform public.save_case_review(body);
  got := public.review_stats();
  assert got->>'reviewed' = '1' and got->>'agreed' = '0' and got->>'missed' = '1' and got->>'own_case' = '0', 'one missed case after a replay';
  begin perform public.save_case_review(body || jsonb_build_object('id',gen_random_uuid(),'case_id',empty_case)); raise exception 'Case without a result unexpectedly reviewed'; exception when no_data_found then n:=n+1; end;
  begin perform public.save_case_review(body || jsonb_build_object('id',gen_random_uuid(),'reviewer_zone','retake')); raise exception 'Bad zone unexpectedly allowed'; exception when check_violation then n:=n+1; end;
  -- A correction is a new row and replaces the earlier one in the counts.
  perform public.save_case_review(body || jsonb_build_object('id',gen_random_uuid(),'reviewer_zone','low_risk'));
  got := public.review_stats();
  assert got->>'reviewed' = '1' and got->>'agreed' = '1' and got->>'missed' = '1', 'latest review counts, and the miss stays';
  reset role;

  assert (select count(*) from public.case_reviews where case_id=ca) = 2, 'two rows kept';
  begin update public.case_reviews set reviewer_zone='unsure' where id=r1; raise exception 'Update unexpectedly allowed'; exception when insufficient_privilege then n:=n+1; end;
  assert exists (select 1 from public.audit_log where entity='case_reviews' and entity_id=r1), 'review is audited';

  -- A reviewer-role user can review; another facility cannot see or review the case.
  perform set_config('request.jwt.claim.sub', rev::text, true);
  set local role authenticated;
  perform public.save_case_review(jsonb_build_object('id',gen_random_uuid(),'case_id',ca,'reviewer_zone','low_risk'));
  reset role;
  perform set_config('request.jwt.claim.sub', doc_b::text, true);
  set local role authenticated;
  begin perform public.save_case_review(body || jsonb_build_object('id',gen_random_uuid())); raise exception 'Other facility review unexpectedly allowed'; exception when no_data_found then n:=n+1; end;
  assert public.review_stats()->>'reviewed' = '0', 'other facility sees no counts';
  reset role;
  perform set_config('request.jwt.claim.sub', adm::text, true);
  set local role authenticated;
  assert public.review_stats()->>'reviewed' = '2', 'admin sees one count per case and reviewer';
  reset role;
  assert n = 7, 'all refusals ran, got ' || n;
end;
$$;
rollback;
