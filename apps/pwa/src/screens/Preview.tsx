// Development only (import.meta.env.DEV): renders one screen with sample props so the UI
// checkers (taste-skill inspector, impeccable detect) can see every state. Not in builds.
import { lazy, Suspense } from 'react';
import { Blocked, Checking, Retake, Result, Symptoms } from './Flow';
import { Home } from './Home';
import { SignIn } from './SignIn';
import { Start } from './Start';
import { Consult } from './Consult';
import { demoConsult } from '../demo/consultDemo';
import { Review } from './Review';
import { About } from './About';
import { Monitor } from './Monitor';
import type { InferenceRow } from '../lib/records';
import { demoReferral } from '../demo/referralDemo';
import type { Engine, EngineEvents, EngineId } from '../lib/dictation/speech';
import { t } from '../strings';

const versions = { model: 'efficientnet_lite0_seed1_20261021T114608Z', thresholds: 'v1-calibrated', preprocess: 'cxr-pre-2' };
const noop = () => {};

// A scripted speaker for the dictation preview: one phrase every 1.4 s, with a draft first.
// ?preview=consult&s=tb|refer|eye|calm|error&role=worker picks the scenario (fake people only).
const SCRIPTS: Record<string, string[]> = {
  tb: ['Thirty four year old man, came with a cough for three weeks.', 'He has night sweats and has lost weight.', 'No chest pain. Known sugar patient on metformin.',
    'Blood pressure 132 over 84, pulse 104, temperature 38.4.', 'Oxygen 93 percent on room air.'],
  refer: ['Fifty two year old woman, very short of breath since this morning.', 'She has chest pain when she breathes in.', 'Breathing rate 32, oxygen 86 percent.',
    'Pulse 128, blood pressure 96 over 60.', 'Allergic to penicillin.'],
  eye: ['Forty year old woman with a hemorrhage in her right eye since this morning.', 'She is suffering from a severe headache and her neighbour says she seemed confused.',
    'Blood pressure 182 over 112, pulse 96.', 'She stopped her blood pressure tablets last month.'],
  calm: ['Twenty eight year old woman with a headache since yesterday.', 'No fever, no cough.', 'Blood pressure 118 over 76, pulse 78, temperature 36.8.', 'Oxygen 98 percent. No known allergies, on no medicines.'],
};
const params = new URLSearchParams(location.search);
// The scripted speaker plays the engine that was chosen, so the preview behaves like the app
// (ADR-30: only online speech goes on to MedGemma for key points).
function scripted(id: EngineId, ev: EngineEvents): Engine {
  const name = params.get('s') ?? 'tb';
  const lines = SCRIPTS[name] ?? SCRIPTS.tb;
  let i = 0, timer: ReturnType<typeof setInterval> | undefined;
  const tick = () => {
    if (name === 'error' && i === 2) { clearInterval(timer); ev.onError('mic_denied'); return; }
    if (i >= lines.length) return clearInterval(timer);
    ev.onDraft(lines[i].split(' ').slice(0, 4).join(' '));
    const said = lines[i++];
    setTimeout(() => { ev.onDraft(''); ev.onFinal(said); }, 600);
    ev.onLevel?.(0.12);
  };
  return { id, start: async () => { tick(); timer = setInterval(tick, 1400); }, pause: () => clearInterval(timer), resume: () => { timer = setInterval(tick, 1400); }, stop: async () => clearInterval(timer) };
}
const previewCase = { id: 'x', code: 'TL-7K3MPQ', createdAt: '', updatedAt: '', ageBand: '35-44' as const, status: 'result' as const, result: null, notes: '', version: 1, synced: false };
const previewRows: InferenceRow[] = [
  ['unsure', 'low_risk', { cough: true, fever: false, night_sweats: true, weight_loss: false }],
  ['refer_now', 'unsure', { cough: true, fever: true, night_sweats: false, weight_loss: false }],
  ['low_risk', 'low_risk', { cough: false, fever: false, night_sweats: false, weight_loss: false }],
  ['unsure', 'unsure', {}],
].map(([tb, pn, symptoms], i) => ({
  id: `p${i}`, created_at: `2026-12-15T${String(8 + i).padStart(2, "0")}:00:00Z`, model_version: 'm', thresholds_version: 'v2-multitask',
  zone: tb === 'refer_now' || pn === 'refer_now' ? 'refer_now' : tb === 'unsure' || pn === 'unsure' ? 'unsure' : 'low_risk',
  latency_ms: 900, outputs: { tb_probability: 0.3 + i * 0.1, condition_zones: { tb, pneumonia: pn }, input_stats: { aspect_ratio: 1, edge_energy: 0.05, mean_brightness: 120, width: 1024 } },
  quality_scores: { passed: true }, device_info: { preprocess: 'cxr-pre-2', app_build: 'dev', timings: { model_ms: 300 } }, symptoms,
} as InferenceRow));
const previewConsult = params.get('role') === 'worker' ? { ...demoConsult, isClinician: async () => false } : demoConsult;

const RedesignPreview = lazy(() => import('../redesign/previews').then((m) => ({ default: m.RedesignPreview })));
function RedesignLazy({ name }: { name: string }) { return <Suspense fallback={null}><RedesignPreview name={name} /></Suspense>; }

export function Preview({ name }: { name: string }) {
  switch (name) {
    case 'r-start': case 'r-about': case 'r-monitor': case 'r-checking': case 'r-retake': case 'r-symptoms': case 'r-symptoms-empty': case 'r-symptoms-carried': case 'r-signin': case 'r-signin-error': case 'r-capture': case 'r-capture-empty': case 'r-capture-under15': case 'r-cases': case 'r-result-refer': case 'r-result-unsure': case 'r-result-low': case 'r-result-raised': return <RedesignLazy name={name} />;
    case 'monitor': return <Monitor onBack={noop} rows={previewRows} />;
    case 'about': return <About onBack={noop} />;
    case 'signin': return <SignIn onSignIn={async () => {}} error={null} />;
    case 'home': return <Home age="25-34" onAge={noop} onFile={noop} ready modelReady onMonitor={noop} backendNote={false} />;
    case 'start': return <Start online clinician />;
    case 'consult': return <Consult deps={previewConsult} directory={{ load: demoReferral.loadDirectory, ownFacilityId: demoReferral.ownFacilityId }} onLeave={noop} makeEngine={params.get('engine') === 'real' ? undefined : scripted} />;
    case 'checking': return <Checking step={2} />;
    case 'symptoms': return <Symptoms ticked={['cough']} carried about="Age 35-44 · TL-7K3MPQ" onChange={noop} onDone={noop} />;
    case 'result-raised': return <Result zone="unsure" zones={{ tb: 'unsure', pneumonia: 'unsure' }} symptoms={['cough', 'night_sweats']} raised ageBand="35-44" versions={versions} saved onDone={noop} onRetake={noop} onRefer={noop} />;
    case 'retake': return <Retake reason="too_dark" onRetake={noop} onCancel={noop} />;
    case 'result-refer': return <Result zone="refer_now" zones={{ tb: 'refer_now', pneumonia: 'refer_now' }} ageBand="35-44" versions={versions} saved onDone={noop} onRetake={noop} onRefer={noop} />;
    case 'result-unsure': return <Result zone="unsure" zones={{ tb: 'unsure', pneumonia: 'low_risk' }} versions={versions} saved onDone={noop} onRetake={noop}
      devScore={{ tb: { probability: 0.471, screenOut: 0.06057, refer: 0.624419 }, pneumonia: { probability: 0.03, screenOut: 0.056074, refer: 0.477053 } }} />;
    case 'result-low': return <Result zone="low_risk" zones={{ tb: 'low_risk', pneumonia: 'low_risk' }} versions={versions} saved onDone={noop} onRetake={noop} />;
    case 'review': return <main className="screen"><div className="body pane" style={{ gap: 20 }}><Review db={null as unknown as IDBDatabase} c={previewCase} appZone="low_risk" allowed onSaved={noop} /></div></main>;
    case 'reviewed': return <main className="screen"><div className="body pane" style={{ gap: 20 }}><Review db={null as unknown as IDBDatabase} c={{ ...previewCase, reviews: [{ id: 'r', zone: 'refer_now' as const, note: 'Opacity, upper left.', at: '', state: 'sent' as const }] }} appZone="low_risk" allowed onSaved={noop} /></div></main>;
    case 'under15': return <Blocked title={t('under15_title')} body={t('under15_body')} action={t('under15_back')} onAction={noop} />;
    default: return <Blocked title={t('not_ready_title')} body={t('not_ready_pending')} />;
  }
}
