// The one path of the M2 slice (ADR-19): sign in, choose age band, photograph or upload
// a chest X-ray, quality check, cxr-pre-2, TB model on the phone, zone, save the record.
import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { InferenceClient, ModelError, type Ready } from './inference/client';
import type { Screened, Timings } from './inference/messages';
import { createCase, finishCase, openCaseDb, type CaseResult, type LocalCase } from './lib/caseStore';
import { loadMultiThresholds, type MultiThresholdsState } from './lib/config';
import { PREPROCESS_VERSION } from './lib/preprocess';
import type { RetakeReason } from './lib/quality';
import { MODEL_RUN, saveScreening, type AgeBand, type InferenceRow } from './lib/records';
import { backendConfigured, supabase } from './lib/supabase';
import { ageAfter, backendRequired, canScreen, hasPneumoniaOutput, modelMatches, type EndAction } from './lib/session';
import { sigmoid, zonesForCase, type Condition, type ConditionThresholds, type Zone } from './lib/triage';
import { Monitor } from './screens/Monitor';
import { Home, useOnline } from './screens/Home';
import { Start } from './screens/Start';
import { Consult } from './screens/Consult';
import { realConsult, type ConsultDeps } from './lib/dictation/consult';
import { clearDraft } from './lib/dictation/draft';
import { SignIn } from './screens/SignIn';
import { Blocked, Checking, ErrorScreen, Retake, Result } from './screens/Flow';
import { Referral, type ReferralDeps } from './screens/Referral';
import { MapScreen } from './screens/Map';
import { Cases } from './screens/Cases';
import { Inbox } from './screens/Inbox';
import { realInbox, type InboxDeps } from './lib/referral/inbox';
import { ambulanceEnabled, realAmbulance, type AmbulanceDeps } from './lib/referral/ambulance';
import { AmbulanceAlert } from './screens/Ambulance';
import { realFacility, type FacilityDeps } from './lib/referral/stats';
import { Facility } from './screens/Facility';
import { canReceiveImages, loadDirectory, loadOwnFacilityId, sendReferral, shareImage, type CamForShare } from './lib/referral/api';
import { computeCam, loadCamHead, normalizeCam, type CamHead } from './lib/heatmap';
import { forgetKeys } from './lib/referral/keys';
import type { Screened as ScreenedMsg } from './inference/messages';
import { t } from './strings';
import { Dock, type Tab } from './ui/kit';

type View =
  | { name: 'home' }
  | { name: 'checking'; step: 0 | 1 | 2 }
  | { name: 'retake'; reason: RetakeReason }
  | { name: 'result'; zone: 'refer_now' | 'unsure' | 'low_risk'; zones: Record<Condition, Exclude<Zone, 'retake'>>; saved: boolean | null; probability: number | null; pneumoniaProbability: number | null; caseId: string; caseCode: string | null; image: Blob; cam: CamForShare | null; timings: Timings; totalMs: number; threads: number }
  | { name: 'refer'; zone: 'refer_now' | 'unsure'; caseId: string | null; result: Extract<View, { name: 'result' }> }
  | { name: 'error' };

/** Development-only demo wiring, injected by main.tsx; production never passes it. */
export interface DemoHooks {
  client: { init(): Promise<Ready>; screen(file: Blob, onProgress: (step: 1 | 2) => void): Promise<Screened> };
  thresholds: ConditionThresholds;
  sha: string;
  record: (s: Screened, zone: Zone, probability: number | null, pneumoniaProbability: number | null, totalMs: number) => void;
  rows: InferenceRow[];
  banner: React.ReactNode;
  referral: ReferralDeps;
  inbox: InboxDeps;
  ambulance: AmbulanceDeps;
  facility: FacilityDeps;
  /** Demo only: a made-up heatmap so the receiving screen can be clicked through. */
  cam: (r: Screened) => CamForShare | null;
  /** Demo only: made-up AI suggestions for the dictation screen (E8-11). */
  consult: ConsultDeps;
}

type Route = 'monitor' | 'referrals' | 'facility' | 'map' | 'cases' | 'consult' | 'scan' | 'start';
const ROUTES: Record<string, Route> = { '#/monitor': 'monitor', '#/referrals': 'referrals', '#/facility': 'facility', '#/map': 'map', '#/cases': 'cases', '#/consult': 'consult', '#/scan': 'scan' };
function routeOf(hash: string): Route {
  return ROUTES[hash] ?? 'start';
}

/** Moves between Start and a mode with a view transition where the browser has one (sky.css). */
function withTransition(update: () => void) {
  const d = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (typeof d.startViewTransition === 'function') d.startViewTransition(() => flushSync(update));
  else update();
}

const realReferral: ReferralDeps = { loadDirectory, ownFacilityId: loadOwnFacilityId, send: sendReferral, shareImage, canReceiveImages };

/** Heatmap for the receiving clinician (ADR-9): only with a CAM head file for this exact model. */
function camFor(r: ScreenedMsg, head: CamHead | null): CamForShare | null {
  if (!head || !r.features) return null;
  const raw = computeCam(r.features.data, r.features.dims, head);
  const norm = raw && normalizeCam(raw);
  return norm ? { data: norm, h: r.features.dims[1], w: r.features.dims[2] } : null;
}

const MODEL_URL = (import.meta.env.VITE_MODEL_URL as string | undefined) ?? '';
const MODEL_SHA256 = (import.meta.env.VITE_MODEL_SHA256 as string | undefined) ?? '';

export function App({ demo }: { demo?: DemoHooks }) {
  const [route, setRoute] = useState(routeOf(location.hash));
  const routeNow = useRef(route);
  const [signedIn, setSignedIn] = useState<boolean | null>(backendConfigured && !demo ? null : false);
  const [signInError, setSignInError] = useState<string | null>(null);
  const [thresholds, setThresholds] = useState<MultiThresholdsState | null>(null);
  const [model, setModel] = useState<Ready | 'loading' | 'failed'>('loading');
  const [modelError, setModelError] = useState<{ code: ModelError['code'] | 'model_url_missing'; detail?: string } | null>(null);
  const realClient = useRef<InferenceClient | null>(null);
  // Starts (or restarts) the model on the phone. A failed start used to stay failed until the app
  // was closed; now the worker can try again, by button or when the connection returns.
  const startModel = useCallback(() => {
    realClient.current?.dispose();
    realClient.current = null;
    if (!MODEL_URL) { setModelError({ code: 'model_url_missing' }); setModel('failed'); return; }
    const real = new InferenceClient();
    realClient.current = real;
    client.current = real;
    setModel('loading');
    setModelError(null);
    real.init(MODEL_URL, MODEL_SHA256).then(setModel, (e: unknown) => {
      setModelError({ code: e instanceof ModelError ? e.code : 'model_load', detail: e instanceof ModelError ? e.detail : undefined });
      setModel('failed');
    });
  }, []);
  const [age, setAge] = useState<AgeBand | 'under15' | null>(null);
  const [view, setView] = useState<View>({ name: 'home' });
  // Local case log (E8-06). Demo cases go to their own database, never mixed with real ones.
  const [db, setDb] = useState<IDBDatabase | null | 'unavailable'>(null);
  useEffect(() => {
    let open: IDBDatabase | null = null;
    openCaseDb(indexedDB, demo ? 'triagelens-demo' : undefined).then((d) => { open = d; setDb(d); }, () => setDb('unavailable'));
    return () => open?.close();
  }, [demo]);
  const client = useRef<Pick<DemoHooks['client'], 'screen'> | null>(null);
  const camHead = useRef<CamHead | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    if (!signedIn && !demo) return setIsAdmin(false);
    void (demo ? demo.facility : realFacility).role().then((r) => setIsAdmin(r === 'admin' || r === 'maintainer'));
  }, [signedIn, demo]);
  useEffect(() => {
    if (demo || typeof model !== 'object') return;
    void loadCamHead(MODEL_RUN, model.modelSha256).then((h) => { camHead.current = h; });
  }, [model, demo]);

  useEffect(() => {
    const onHash = () => {
      const next = routeOf(location.hash);
      const now = routeNow.current;
      if (now === next) return;
      routeNow.current = next;
      if (now === 'start' || next === 'start') withTransition(() => setRoute(next));
      else setRoute(next);
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (demo) {
      client.current = demo.client;
      setThresholds({ ok: true, thresholds: demo.thresholds, runId: MODEL_RUN, modelSha256: demo.sha });
      demo.client.init().then(setModel, () => setModel('failed'));
      return;
    }
    void loadMultiThresholds(MODEL_RUN).then(setThresholds);
    startModel();
    if (supabase) {
      void supabase.auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)));
      // However the session ends (sign-out, expiry, another tab), kept consult notes go with it,
      // so the next worker never sees them (H29).
      const { data } = supabase.auth.onAuthStateChange((_e, session) => { if (!session) clearDraft(); setSignedIn(Boolean(session)); });
      return () => data.subscription.unsubscribe();
    }
  }, []);

  // A download that failed for lack of network tries again as soon as the phone is back online.
  useEffect(() => {
    if (demo || model !== 'failed' || modelError?.code !== 'model_unreachable') return;
    addEventListener('online', startModel);
    return () => removeEventListener('online', startModel);
  }, [demo, model, modelError, startModel]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return setSignInError(t('signin_failed'));
    const { data: profile } = await supabase.from('profiles').select('facility_id').single();
    if (!profile?.facility_id) {
      await supabase.auth.signOut();
      return setSignInError(t('no_clinic'));
    }
    setSignInError(null);
  }, []);

  const go = (hash: string) => { location.hash = hash; };
  const online = useOnline();
  const consultDeps = demo ? demo.consult : realConsult;
  const [clinician, setClinician] = useState(false);
  useEffect(() => {
    if (!signedIn && !demo) return setClinician(false);
    void consultDeps.isClinician().then(setClinician, () => setClinician(false));
  }, [signedIn, demo, consultDeps]);

  async function screen(file: File) {
    if (!client.current || typeof model !== 'object' || !thresholds?.ok || !canScreen(true, true, age) || age === null || age === 'under15') return;
    const started = performance.now();
    setView({ name: 'checking', step: 0 });
    // Write the case before the model runs, so a crash cannot lose it (FR-07, H9).
    const store = db && db !== 'unavailable' ? db : null;
    const local: LocalCase | null = store ? await createCase(store, age).catch(() => null) : null;
    const finish = (status: 'result' | 'retake' | 'error', result: CaseResult | null) =>
      store && local ? finishCase(store, local.id, status, result).then(() => true, () => false) : Promise.resolve(false);
    let r: Screened;
    try {
      r = await client.current.screen(file, (step) => setView({ name: 'checking', step }));
    } catch {
      void finish('error', null);
      return setView({ name: 'error' });
    }
    // A failed quality check gives no zone, only a retake reason (TRD 7.2), and the worker
    // reports null logits in that case. Check quality first so a retake is never mistaken
    // for a model without a pneumonia head.
    // The v2 thresholds describe two conditions. If a quality-passed model has no pneumonia
    // head, stop with no zone rather than inventing a pneumonia result (H10).
    if (r.quality.passed && !hasPneumoniaOutput(r)) {
      void finish('error', null);
      return setView({ name: 'error' });
    }
    const probability = r.logit == null ? null : sigmoid(r.logit);
    const pneumoniaProbability = r.pneumoniaLogit == null ? null : sigmoid(r.pneumoniaLogit);
    // Two conditions share the image (E2-03); the case zone is the worse one (TRD 7.2).
    const zones = zonesForCase(
      { tb: probability ?? Number.NaN, pneumonia: pneumoniaProbability ?? Number.NaN },
      thresholds.thresholds,
      r.quality.passed,
    );
    const zone = zones.case;
    const resultZones = zones.conditions as Record<Condition, Exclude<Zone, 'retake'>>;
    const totalMs = performance.now() - started;
    // One id for the case on the phone and on the server, so a referral points at both.
    const caseId = local?.id ?? crypto.randomUUID();
    const kept = await finish(zone === 'retake' ? 'retake' : 'result', {
      zone, modelVersion: demo ? 'demo-stand-in' : MODEL_RUN, modelSha256: model.modelSha256,
      thresholdsVersion: thresholds.thresholds.tb.version, preprocessVersion: r.preprocess, quality: r.quality,
      conditionZones: zones.conditions,
    });
    const caseCode = kept && local ? local.code : null;
    const cam = demo ? demo.cam(r) : camFor(r, camHead.current);
    const record = { ageBand: age, screened: r, zone, probability, pneumoniaProbability, conditionZones: zones.conditions, thresholdsVersion: thresholds.thresholds.tb.version, modelSha256: model.modelSha256, totalMs };
    if (demo) {
      demo.record(r, zone, probability, pneumoniaProbability, totalMs);
      return setView(zone === 'retake' ? { name: 'retake', reason: r.quality.reason ?? 'blank' } : { name: 'result', zone, zones: resultZones, saved: null, probability, pneumoniaProbability, caseId, caseCode, image: file, cam, timings: r.timings, totalMs, threads: r.threads });
    }
    if (zone === 'retake') {
      setView({ name: 'retake', reason: r.quality.reason ?? 'blank' });
      void saveScreening(record, caseId);
      return;
    }
    setView({ name: 'result', zone, zones: resultZones, saved: null, probability, pneumoniaProbability, caseId, caseCode, image: file, cam, timings: r.timings, totalMs, threads: r.threads });
    const saved = await saveScreening(record, caseId);
    setView((v) => (v.name === 'result' ? { ...v, saved } : v));
  }

  // Dock tabs: everyone screens; referrals and the map need the backend (or the demo);
  // the facility page is for admins and maintainers.
  const tabs: { id: Tab; href: string }[] = [
    { id: 'screen', href: '#/' },
    { id: 'cases', href: '#/cases' },
    ...(demo || backendConfigured ? [{ id: 'referrals' as Tab, href: '#/referrals' }, { id: 'map' as Tab, href: '#/map' }] : []),
    ...(isAdmin ? [{ id: 'facility' as Tab, href: '#/facility' }] : []),
  ];
  const amb: AmbulanceDeps | null = ambulanceEnabled(Boolean(demo)) ? (demo ? demo.ambulance : realAmbulance) : null;
  const screenEl = renderScreen();
  const alert = amb && (demo || signedIn) ? <AmbulanceAlert deps={amb} /> : null;
  if (demo) return <>{demo.banner}{alert}{screenEl}</>;
  return <>{alert}{screenEl}</>;

  function renderScreen() {
  if (backendRequired(import.meta.env.PROD, backendConfigured)) return <Blocked title={t('not_ready_title')} body={t('backend_required')} />;
  if (!demo && backendConfigured && signedIn === null) return null;
  if (!demo && backendConfigured && !signedIn) return <SignIn onSignIn={signIn} error={signInError} />;
  if (route === 'monitor') return <Monitor onBack={() => go('#/')} rows={demo ? [...demo.rows] : undefined} />;
  if (route === 'facility' && (demo || backendConfigured)) return <Facility deps={demo ? demo.facility : realFacility} onBack={() => go('#/')} dock={<Dock current="facility" tabs={tabs} />} />;
  if (route === 'cases') return <Cases db={db} onScreen={() => go('#/scan')} dock={<Dock current="cases" tabs={tabs} />} />;
  if (route === 'start') return <Start tabs={tabs} online={online} clinician={clinician} onPick={go} />;
  if (route === 'consult') {
    const dir = demo ? demo.referral : realReferral;
    return <Consult deps={consultDeps} directory={{ load: dir.loadDirectory, ownFacilityId: dir.ownFacilityId }} onLeave={() => go('#/')} onScan={() => go('#/scan')} />;
  }
  if (route === 'map' && (demo || backendConfigured)) return <MapScreen deps={demo ? demo.referral : realReferral} dock={<Dock current="map" tabs={tabs} />} />;
  if (route === 'referrals' && (demo || backendConfigured)) return <Inbox deps={demo ? demo.inbox : realInbox} ambulance={amb} onBack={() => go('#/')} dock={<Dock current="referrals" tabs={tabs} />} />;

  if (thresholds && !thresholds.ok) {
    const body = thresholds.reason === 'pending' ? t('not_ready_pending') : t('not_ready_invalid');
    return <Blocked title={t('not_ready_title')} body={body} />;
  }
  if (model === 'failed') {
    const code = modelError?.code;
    const body = t(code === 'model_unreachable' ? 'model_err_unreachable' : code === 'model_checksum' ? 'model_err_checksum' : code === 'model_url_missing' ? 'model_err_missing' : 'model_err_load');
    return <Blocked title={t('not_ready_title')} body={body} detail={modelError?.detail ? t('model_detail', { d: modelError.detail }) : undefined}
      action={code === 'model_url_missing' || code === 'model_checksum' ? undefined : t('try_again')} onAction={startModel} />;
  }
  if (thresholds?.ok && typeof model === 'object' && !modelMatches(model.modelSha256, thresholds.modelSha256)) {
    return <Blocked title={t('not_ready_title')} body={t('not_ready_invalid')} />;
  }

  function versionsNow() {
    return { model: demo ? 'demo-stand-in' : MODEL_RUN, thresholds: thresholds?.ok ? thresholds.thresholds.tb.version : '–', preprocess: PREPROCESS_VERSION };
  }
  const end = (action: EndAction) => {
    setAge((a) => ageAfter(action, a));
    setView({ name: 'home' });
  };
  switch (view.name) {
    case 'checking':
      return <Checking step={view.step} />;
    case 'retake':
      return <Retake reason={view.reason} onRetake={() => end('retake')} onCancel={() => end('cancel')} />;
    case 'error':
      return <ErrorScreen onBack={() => end('error')} />;
    case 'refer':
      return (
        <Referral
          zone={view.zone}
          caseId={view.caseId}
          image={view.result.image}
          cam={view.result.cam}
          deps={demo ? demo.referral : realReferral}
          ambulance={amb}
          versions={t('versions', versionsNow())}
          onBack={() => setView(view.result)}
          onDone={() => end('done')}
        />
      );
    case 'result': {
      // A referral needs the case saved first (no outbox until E9-02). In demo mode nothing is saved.
      // The Refer button shows at once (no button that moves under the finger) and waits for the save.
      const canRefer = view.zone !== 'low_risk' && (demo ? true : backendConfigured);
      const result = view;
      return (
        <Result
          zone={view.zone}
          zones={view.zones}
          ageBand={age && age !== 'under15' ? age : undefined}
          caseCode={view.caseCode}
          saved={backendConfigured ? view.saved : null}
          versions={versionsNow()}
          timings={view.timings}
          totalMs={view.totalMs}
          threads={view.threads}
          devScore={import.meta.env.DEV && thresholds?.ok && view.probability != null ? {
            tb: { probability: view.probability, screenOut: thresholds.thresholds.tb.screenOut, refer: thresholds.thresholds.tb.refer },
            ...(view.pneumoniaProbability != null ? { pneumonia: { probability: view.pneumoniaProbability, screenOut: thresholds.thresholds.pneumonia.screenOut, refer: thresholds.thresholds.pneumonia.refer } } : {}),
          } : undefined}
          onDone={() => end('done')}
          onRetake={() => end('retake')}
          referBusy={!demo && view.saved === null}
          onRefer={canRefer && result.zone !== 'low_risk'
            ? () => setView({ name: 'refer', zone: result.zone as 'refer_now' | 'unsure', caseId: demo || result.saved ? result.caseId : null, result })
            : undefined}
        />
      );
    }
    default:
      return (
        <Home
          age={age}
          onAge={setAge}
          onFile={(f) => void screen(f)}
          ready={canScreen(typeof model === 'object', Boolean(thresholds?.ok), age)}
          modelReady={typeof model === 'object'}
          onMonitor={() => go('#/monitor')}
          tabs={tabs}
          onSignOut={supabase && !demo ? () => { clearDraft(); void forgetKeys(); void supabase!.auth.signOut(); } : null}
          backendNote={!backendConfigured && !demo}
          demo={Boolean(demo)}
        />
      );
  }
}
}
