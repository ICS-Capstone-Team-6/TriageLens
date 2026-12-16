import { useState } from 'react';
import { t } from '@/strings';
import type { Symptom } from '@/lib/triage';
// Development-only previews of the redesigned screens: ?preview=r-start, r-result-refer,
// r-result-unsure, r-result-low, r-result-raised, r-cases. Fake data only.
import './redesign.css';
import { StartScreen } from './StartScreen';
import { ResultScreen, type ResultProps } from './ResultScreen';
import { CaptureScreen } from './CaptureScreen';
import { CheckingScreen, RetakeScreen, SymptomsScreen } from './FlowScreens';
import { AboutScreen } from './AboutScreen';
import { MonitorScreen, type MonitorRow } from './MonitorScreen';
import type { Summary } from '@/lib/monitor';
import { SignInScreen } from './SignInScreen';
import { CasesScreen, type CaseRow } from './CasesScreen';

const versions = { model: 'efficientnet_lite0_multitask_seed2', thresholds: 'v2-multitask', preprocess: 'cxr-pre-2' };
const noop = () => {};
const base = { ageBand: '35-44', caseCode: 'TL-7K3MPQ', saved: true, versions, onDone: noop, onRetake: noop, onRefer: noop };
const result: Record<string, ResultProps> = {
  'r-result-refer': { ...base, zone: 'refer_now', zones: { tb: 'refer_now', pneumonia: 'refer_now' }, symptoms: ['cough', 'night_sweats'] as Symptom[] },
  'r-result-unsure': { ...base, zone: 'unsure', zones: { tb: 'unsure', pneumonia: 'low_risk' }, symptoms: [] },
  'r-result-low': { ...base, zone: 'low_risk', zones: { tb: 'low_risk', pneumonia: 'low_risk' }, symptoms: [] },
  'r-result-raised': { ...base, zone: 'unsure', zones: { tb: 'unsure', pneumonia: 'unsure' }, symptoms: ['cough', 'night_sweats'] as Symptom[], raised: true },
};
const cases: CaseRow[] = [
  { code: 'TL-7K3MPQ', at: 'Today 11:42', ageBand: '35-44', zone: 'refer_now', symptoms: 'Cough, Night sweats' },
  { code: 'TL-4D9XWA', at: 'Today 10:15', ageBand: '25-34', zone: 'unsure', zones: { tb: 'unsure', pneumonia: 'low_risk' }, symptoms: 'None reported' },
  { code: 'TL-2R8HNB', at: 'Today 09:30', ageBand: '45-54', zone: 'low_risk', symptoms: 'None reported' },
  { code: 'TL-9F3KCE', at: 'Yesterday', ageBand: '15-24', zone: null, symptoms: 'Not asked' },
  { code: 'TL-5M2QZD', at: '13 Dec', ageBand: '55-64', zone: 'low_risk', symptoms: 'None reported' },
  { code: 'TL-8B6TYR', at: '12 Dec', ageBand: '35-44', zone: 'unsure', symptoms: 'Cough' },
];

const week = ['W', 'T', 'F', 'S', 'S', 'M', 'T'].map((label, i) => ({ label, n: [0, 0, 0, 1, 1, 1, 3][i] }));

const summary: Summary = {
  total: 42, qualityFailed: 6, latencyP95: 1900, mismatches: 0, last: '2026-12-16T09:42:00Z',
  scoreHist: [9, 8, 6, 5, 3, 2, 1, 1, 1, 0], refHist: [28, 22, 15, 12, 8, 6, 4, 3, 2, 1],
  zones: { refer_now: 5, unsure: 14, low_risk: 17, retake: 6 },
  conditions: { tb: { refer_now: 5, unsure: 14, low_risk: 17 }, pneumonia: { refer_now: 2, unsure: 8, low_risk: 26 } },
  symptoms: { answered: 30, notAsked: 6, anyTicked: 17, ticked: { cough: 12, fever: 6, night_sweats: 7, weight_loss: 4 } },
  drift: [{ stat: 'aspect_ratio', psi: 0.31, median: 1 }, { stat: 'edge_energy', psi: 0.08, median: 0.05 }, { stat: 'mean_brightness', psi: 0.12, median: 120 }, { stat: 'width', psi: 0.03, median: 1024 }],
  versions: { model: [], thresholds: [], preprocess: [], build: [] },
};
const monitorRows: MonitorRow[] = [
  { at: 'Today 09:42', passed: true, zone: 'refer_now' }, { at: 'Today 09:15', passed: true, zone: 'unsure' }, { at: 'Today 08:50', passed: false, zone: 'retake' },
  { at: 'Today 08:31', passed: true, zone: 'low_risk' }, { at: 'Yesterday', passed: true, zone: 'low_risk' }, { at: 'Yesterday', passed: true, zone: 'unsure' },
];

function SymptomsDemo({ start, carried }: { start: Symptom[]; carried: boolean }) {
  const [ticked, setTicked] = useState<Symptom[]>(start);
  const [from, setFrom] = useState(carried);
  return <SymptomsScreen about={t('symptoms_about', { age: '35-44' })} ticked={ticked} carried={from} onChange={(x, c) => { setTicked(x); setFrom(c); }} onDone={noop} />;
}

export function RedesignPreview({ name }: { name: string }) {
  if (name === 'r-start') return <StartScreen online clinician savedCases={cases.length} week={week} recent={cases.slice(0, 6).map(({ code, at, zone }) => ({ code, at, zone }))} modelReady />;
  if (name === 'r-capture') return <CaptureScreen age="25-34" />;
  if (name === 'r-capture-empty') return <CaptureScreen />;
  if (name === 'r-capture-under15') return <CaptureScreen age="under15" />;
  if (name === 'r-checking') return <CheckingScreen step={1} />;
  if (name === 'r-retake') return <RetakeScreen reason="too_dark" />;
  if (name === 'r-symptoms') return <SymptomsDemo start={['cough']} carried={false} />;
  if (name === 'r-symptoms-empty') return <SymptomsDemo start={[]} carried={false} />;
  if (name === 'r-symptoms-carried') return <SymptomsDemo start={['cough', 'fever']} carried />;
  if (name === 'r-about') return <AboutScreen />;
  if (name === 'r-monitor') return <MonitorScreen s={summary} review={{ reviewed: 12, agreed: 10, missed: 0, own_case: 1 }} crossed={['drift']} rows={monitorRows} />;
  if (name === 'r-signin') return <SignInScreen />;
  if (name === 'r-signin-error') return <SignInScreen online={false} error={t('signin_failed')} />;
  if (name === 'r-cases') return <CasesScreen cases={cases} week={week} />;
  const r = result[name];
  return r ? <ResultScreen {...r} /> : null;
}
