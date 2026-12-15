// Development only (import.meta.env.DEV): renders one screen with sample props so the UI
// checkers (taste-skill inspector, impeccable detect) can see every state. Not in builds.
import { Blocked, Checking, Retake, Result, Symptoms } from './Flow';
import { Home } from './Home';
import { SignIn } from './SignIn';
import { Start } from './Start';
import { Consult } from './Consult';
import { demoConsult } from '../demo/consultDemo';
import { Review } from './Review';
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
const previewConsult = params.get('role') === 'worker' ? { ...demoConsult, isClinician: async () => false } : demoConsult;

export function Preview({ name }: { name: string }) {
  switch (name) {
    case 'signin': return <SignIn onSignIn={async () => {}} error={null} />;
    case 'home': return <Home age="25-34" onAge={noop} onFile={noop} ready modelReady onMonitor={noop} onSignOut={noop} backendNote={false} tabs={[{ id: 'screen', href: '#/' }, { id: 'referrals', href: '#/referrals' }]} />;
    case 'start': return <Start tabs={[{ id: 'screen', href: '#/' }, { id: 'cases', href: '#/cases' }, { id: 'referrals', href: '#/referrals' }, { id: 'map', href: '#/map' }]} online clinician onPick={noop} onSignOut={noop} />;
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
