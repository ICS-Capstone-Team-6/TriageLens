// Clinician-only AI suggestions on a dictated consult (E8-11, ADR-29). Shown only when the
// signed-in user is a clinician (profiles.clinician). Every suggestion is labelled as AI, shows
// how many of the answers agreed (not a probability), and waits for the clinician: each
// medicine is approved, changed or rejected before the decision can be saved. The next step
// starts at the safer of the AI's and the phone's rules (uncertainty moves toward refer, TRD 7.2);
// a rules TB test counts as at least "refer". Medicines are not shown when the age is unknown or
// under 15, or when the step is "refer urgently" (H24). Off in real builds (flags.ts).
// "How serious" heads the answer: the most urgent of the answers, never below the rules' step,
// and never green. When the chosen step is a referral, the nearest facilities with the services
// the answers named are listed; the AI names services, never the facility (ADR-28).
import { useEffect, useRef, useState } from 'react';
import type { Action, ConsultDeps, Decision, Suggestion } from '../lib/dictation/consult';
import type { EngineId } from '../lib/dictation/speech';
import { DICTATION_RULES } from '../lib/dictation/rules';
import { t, type StringKey } from '../strings';
import { SERVICE_TAGS, type ServiceTag } from '../lib/referral/rules';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { Close, Info, Mark, Plus, ZoneIcon } from '../ui/icons';
import { Nearby, type NearbyDirectory } from './Nearby';
import { Notice } from '../ui/kit';

type Med = { choice: 'approved' | 'rejected' | 'changed' | null; dose: string; reason: string };
type Ask =
  | { s: 'idle' }
  | { s: 'asking'; since: number }
  | { s: 'error'; error: 'offline' | 'not_configured' | 'not_clinician' | 'no_answer' | 'failed' | 'rate_limited'; wait?: number }
  | { s: 'done'; suggestion: Suggestion; modelVersion: string; promptVersion: string };

const SAFETY: Action[] = ['refer_urgently', 'refer', 'manage_here'];
const safer = (a: Action, b: Action) => (SAFETY.indexOf(a) <= SAFETY.indexOf(b) ? a : b);
const SERIOUS: Record<Action, StringKey> = { refer_urgently: 'ai_serious_refer_urgently', refer: 'ai_serious_refer', manage_here: 'ai_serious_manage_here' };
const ACT: Record<Action, StringKey> = { refer_urgently: 'ai_act_refer_urgently', refer: 'ai_act_refer', manage_here: 'ai_act_manage_here' };
const ERR: Record<Exclude<Ask, { s: 'idle' | 'asking' | 'done' }>['error'], StringKey> = {
  offline: 'ai_offline', rate_limited: 'ai_err_rate_limited', not_configured: 'ai_err_not_configured', not_clinician: 'ai_err_not_clinician', no_answer: 'ai_err_no_answer', failed: 'ai_err_failed',
};
// An unknown service name is shown as written, never looked up (a missing label would throw).
const svc = (s: string) => ((SERVICE_TAGS as readonly string[]).includes(s) ? t(`service_${s}` as StringKey) || s : s);

const CARD = 'flex flex-col gap-3 rounded-(--radius-card) bg-muted p-4';
const H3 = 'text-lg font-bold tracking-tight';
const BIG = 'h-16 w-full rounded-[20px] text-lg font-semibold';
const PICK = 'h-auto min-h-16 whitespace-normal rounded-[18px] px-3 py-2 text-lg font-semibold leading-tight';
const FIELD = 'flex flex-col gap-2 text-base font-semibold';
const INPUT = 'h-16 rounded-[18px] bg-card px-4 text-lg font-normal';
const NOTE = 'text-base text-muted-foreground';

function Why({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="flex flex-col gap-2 text-base">
      {rows.map(([k, v]) => <div key={k}><dt className="text-muted-foreground">{k}</dt><dd className="font-medium">{v}</dd></div>)}
    </dl>
  );
}

/** n small cells, k filled: how many of the answers agreed. */
function Agree({ k, n }: { k: number; n: number }) {
  return (
    <span className="agree" role="img" aria-label={t('ai_agree', { k, n })}>
      <span className="agree-cells" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} className={i < k ? 'on' : undefined} style={{ animationDelay: `${i * 45}ms` }} />)}</span>
      <span className="agree-n" aria-hidden="true">{t('ai_agree', { k, n })}</span>
    </span>
  );
}

export function ConsultAi({ deps, directory, transcript, notes, rulesStep, age, engine, online }: {
  deps: ConsultDeps; directory: NearbyDirectory; transcript: string; notes: { label: string; value: string }[]; rulesStep: Decision['rulesStep']; age: number | null; engine: EngineId | 'typed'; online: boolean;
}) {
  const rulesRefer = rulesStep === 'refer' || rulesStep === 'tb_test';
  // With no rules check behind it (off or broken), the AI alone never starts below refer (TRD 7.2).
  const floorRefer = rulesRefer || rulesStep === 'no_rules';
  const [ask, setAsk] = useState<Ask>({ s: 'idle' });
  const [now, setNow] = useState(0);
  const [conds, setConds] = useState<Record<string, 'kept' | 'rejected'>>({});
  const [meds, setMeds] = useState<Record<string, Med>>({});
  const [added, setAdded] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [note, setNote] = useState('');
  const [step, setStep] = useState<Action | null>(null);
  const [save, setSave] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const id = useRef<string>('');

  useEffect(() => {
    if (ask.s !== 'asking') return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [ask.s]);

  async function run() {
    if (!online) return setAsk({ s: 'error', error: 'offline' });
    const since = Date.now();
    setNow(since);
    setAsk({ s: 'asking', since });
    const r = await deps.suggest({ transcript, notes, ageBand: age === null ? null : `${age} years` });
    if (!r.ok) return setAsk({ s: 'error', error: r.error, wait: r.error === 'rate_limited' ? Math.ceil(r.retryAfter / 60) : undefined });
    id.current = crypto.randomUUID(); // one id per answer, so a retried save is a safe replay
    const sg = r.suggestion;
    setConds(Object.fromEntries(sg.conditions.map((c) => [c.item.name, 'kept'])));
    setMeds(Object.fromEntries(sg.medicines.map((m) => [m.item.name, { choice: null, dose: '', reason: '' }])));
    setStep(sg.nextStep ? (floorRefer ? safer(sg.nextStep.action, 'refer') : sg.nextStep.action) : floorRefer ? 'refer' : null);
    setSave('idle');
    setAsk({ s: 'done', suggestion: sg, modelVersion: r.modelVersion, promptVersion: r.promptVersion });
  }

  const short = transcript.trim().length < 20;
  const head = (
    <div className="flex flex-col gap-1">
      <h2 className="flex items-center gap-3 text-2xl font-bold tracking-tight"><Mark size={28} />{t('ai_title')}</h2>
      <p className={NOTE}>{t('ai_sub')}</p>
    </div>
  );

  if (ask.s !== 'done') {
    const secs = ask.s === 'asking' ? Math.max(0, Math.round((now - ask.since) / 1000)) : 0;
    return (
      <section className="ai" aria-labelledby="ai-h" aria-busy={ask.s === 'asking'}>
        <span id="ai-h" className="sr">{t('ai_title')}</span>
        {head}
        {ask.s === 'asking' ? (
          <div className="rounded-(--radius-tile) bg-muted p-4" role="status" aria-live="polite">
            <ol className="tl">
              <li className={secs >= 1 ? undefined : 'next'}>{t('ai_step_send')}</li>
              <li className={secs >= 1 ? 'busy' : 'next'}>{t('ai_step_ask', { n: 5 })}<span className="when">{t('ai_wait', { s: secs })}</span></li>
              <li className="next">{t('ai_step_compare')}</li>
            </ol>
          </div>
        ) : (
          <>
            {ask.s === 'error' && <Notice tone="warn" role="alert">{t(ERR[ask.error], { m: ask.wait ?? 0 })}</Notice>}
            {!online && ask.s === 'idle' && <p className={NOTE}>{t('ai_offline')}</p>}
            {online && short && <p className={NOTE}>{t('ai_short')}</p>}
            {online && !short && <p className={NOTE}>{t('ai_send_note')}</p>}
            <Button type="button" className={BIG} disabled={!online || short} onClick={() => void run()}>
              {ask.s === 'error' ? t('ai_retry') : t('ai_ask')}
            </Button>
          </>
        )}
      </section>
    );
  }

  const { suggestion: sg, modelVersion, promptVersion } = ask;
  const n = sg.asked;
  const locked = save === 'saving' || save === 'saved';
  // How serious: the most urgent answer, raised to the rules' step; null only if nothing was said.
  const serious: Action | null = sg.nextStep ? (floorRefer ? safer(sg.nextStep.action, 'refer') : sg.nextStep.action) : floorRefer ? 'refer' : null;
  const named = sg.nextStep?.services ?? []; // every service the answers named, known or not, is shown
  const needs = named.filter((x): x is ServiceTag => (SERVICE_TAGS as readonly string[]).includes(x));
  const split = sg.nextStep?.split ? SAFETY.filter((a) => sg.nextStep!.split![a] > 0) : [];
  const medsWhy: StringKey | null = age === null ? 'ai_meds_hidden_age' : age < 15 ? 'ai_meds_hidden_child' : step === 'refer_urgently' || (sg.nextStep?.split?.refer_urgently ?? 0) > 0 ? 'ai_meds_hidden_urgent' : null;
  const shownMeds = medsWhy ? [] : sg.medicines;
  const medList = shownMeds.map((m) => m.item.name);
  const complete = medList.every((name) => meds[name]?.choice && (meds[name].choice !== 'changed' || meds[name].dose.trim()));
  const setMed = (name: string, patch: Partial<Med>) => setMeds((m) => ({ ...m, [name]: { ...m[name], ...patch } }));

  async function keep() {
    if (!complete || locked || ask.s !== 'done') return;
    setSave('saving');
    const d: Decision = {
      id: id.current, caseId: null, engine, modelVersion, promptVersion, runs: sg.runs, asked: sg.asked,
      nextStep: step ?? 'none',
      conditions: sg.conditions.map((c) => ({ name: c.item.name, agree: c.agree, choice: conds[c.item.name] ?? 'kept' })),
      medicines: shownMeds.map((m) => {
        const x = meds[m.item.name];
        return { name: m.item.name, agree: m.agree, choice: x.choice!, ...(x.choice === 'changed' ? { dose: x.dose.trim() } : {}), ...(x.reason.trim() ? { reason: x.reason.trim() } : {}) };
      }),
      added, note,
      rulesStep, aiStep: sg.nextStep ? { action: sg.nextStep.action, agree: sg.nextStep.agree, split: sg.nextStep.split } : null,
    };
    setSave((await deps.save(d)) ? 'saved' : 'failed');
  }

  return (
    <section className="ai" aria-labelledby="ai-h2">
      <span id="ai-h2" className="sr">{t('ai_title')}</span>
      {head}
      <Notice tone="warn">{t(modelVersion === 'demo-stand-in' ? 'ai_demo' : 'ai_fake_only')}</Notice>
      {sg.wordingFlag && <Notice tone="warn">{t('ai_wording')}</Notice>}
      <p className={NOTE}>{t('ai_agree_note', { n })}</p>

      {serious && (
        <div className={`dx-step ${serious === 'refer_urgently' ? 'zone-refer_now' : serious === 'refer' ? 'zone-unsure' : 'dx-step-none'}`}>
          <span className="sr">{t('ai_serious_h')}</span>
          <h3 className="dx-step-name">
            {serious === 'manage_here' ? <Info size={22} /> : <ZoneIcon zone={serious === 'refer_urgently' ? 'refer_now' : 'unsure'} size={22} />}
            {t(SERIOUS[serious])}
          </h3>
          <p className="dx-step-sub">{t('ai_serious_sub', { n })}</p>
          {sg.redFlags.length > 0 && <ul className="dx-reasons">{sg.redFlags.map((f) => <li key={f}>{f}</li>)}</ul>}
        </div>
      )}

      {sg.conditions.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 className={H3}>{t('ai_conditions')}</h3>
          <ol className="flex flex-col gap-3">
            {sg.conditions.map((c, i) => {
              const out = conds[c.item.name] === 'rejected';
              return (
                <li key={c.item.name} className={cn(CARD, out && 'opacity-60')}>
                  <div className="flex items-start gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-card text-lg font-bold tabular-nums" aria-hidden="true">{i + 1}</span>
                    <span className={cn('min-w-0 flex-1 text-xl font-semibold leading-snug tracking-tight', out && 'line-through')}>{c.item.name}</span>
                  </div>
                  <Agree k={c.agree} n={n} />
                  {(c.item.reasons.length > 0 || c.item.against.length > 0) && (
                    <Why rows={[
                      ...(c.item.reasons.length ? [[t('ai_why'), c.item.reasons.join(', ')] as [string, string]] : []),
                      ...(c.item.against.length ? [[t('ai_against'), c.item.against.join(', ')] as [string, string]] : []),
                    ]} />
                  )}
                  <Button type="button" variant="outline" className={cn(BIG, 'bg-card')} disabled={locked} aria-pressed={out}
                    onClick={() => setConds((x) => ({ ...x, [c.item.name]: out ? 'kept' : 'rejected' }))}>
                    {out ? t('ai_keep') : t('ai_not_this')}
                  </Button>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {(sg.nextStep || floorRefer) && (
        <div className="flex flex-col gap-3">
          <h3 className={H3}>{t('ai_step')}</h3>
          {sg.nextStep && (
            <div className={CARD}>
              <p className="text-xl font-semibold tracking-tight">{t(ACT[sg.nextStep.action])}</p>
              <Agree k={sg.nextStep.agree} n={n} />
              <p className="text-base">{sg.nextStep.reason}</p>
            </div>
          )}
          {split.length > 1 && <p className={NOTE}>{t('ai_split', { list: split.map((a) => `${sg.nextStep!.split![a]} ${t(ACT[a]).toLowerCase()}`).join(', ') })}</p>}
          {rulesRefer && sg.nextStep?.action === 'manage_here' && <Notice tone="warn">{t('ai_conflict')}</Notice>}
          {rulesStep === 'no_rules' && sg.nextStep?.action === 'manage_here' && <Notice tone="warn">{t('ai_no_rules_floor')}</Notice>}
          {named.length > 0 && <p className={NOTE}>{t('dx_needs', { list: named.map(svc).join(', ') })}</p>}
          {sg.nextStep && sg.nextStep.tests.length > 0 && <p className={NOTE}>{t('ai_tests', { list: sg.nextStep.tests.join(', ') })}</p>}
          <div className="flex flex-col gap-2" role="group" aria-label={t('ai_step')}>
            {SAFETY.map((a) => (
              <Button key={a} type="button" variant={step === a ? 'default' : 'outline'} className={PICK} disabled={locked} aria-pressed={step === a} onClick={() => setStep(a)}>{t(ACT[a])}</Button>
            ))}
          </div>
          {(step === 'refer' || step === 'refer_urgently') && (needs.length > 0 ? <Nearby needs={needs} directory={directory} /> : <p className={NOTE}>{t(named.length ? 'ai_places_unknown' : 'ai_places_none_named')}</p>)}
        </div>
      )}

      <div className="flex flex-col gap-3">
        <h3 className={H3}>{t('ai_meds')}</h3>
        {medsWhy ? <p className={NOTE}>{t(medsWhy)}</p> : sg.medicines.length === 0 && <p className={NOTE}>{t('ai_meds_none')}</p>}
        {shownMeds.map(({ item: m, agree }) => {
          const x = meds[m.name] ?? { choice: null, dose: '', reason: '' };
          const out = x.choice === 'rejected';
          return (
            <div key={m.name} className={cn(CARD, x.choice === 'approved' && 'ring-3 ring-inset ring-primary')}>
              <p className={cn('text-xl font-semibold leading-snug tracking-tight', out && 'line-through')}>{m.name}</p>
              <Agree k={agree} n={n} />
              <p className={cn('text-lg font-medium tabular-nums', out && 'line-through')}>{[m.dose, m.route, m.frequency, m.duration].filter(Boolean).join(' · ')}</p>
              {m.for && <p className="text-base">{t('ai_for', { x: m.for })}</p>}
              {m.cautions.length > 0 && <p className="rounded-[18px] bg-zone-unsure px-4 py-3 text-base font-semibold text-zone-unsure-ink">{t('ai_check', { list: m.cautions.join(', ') })}</p>}
              <div className="grid gap-2 sm:grid-cols-3" role="group" aria-label={m.name}>
                {(['approved', 'changed', 'rejected'] as const).map((c) => (
                  <Button key={c} type="button" variant={x.choice === c ? 'default' : 'outline'} className={PICK} disabled={locked} aria-pressed={x.choice === c} onClick={() => setMed(m.name, { choice: c })}>
                    {t(c === 'approved' ? 'ai_approve' : c === 'changed' ? 'ai_change' : 'ai_reject')}
                  </Button>
                ))}
              </div>
              {x.choice === 'changed' && (
                <label className={FIELD}>{t('ai_new_dose')}
                  <Input className={INPUT} value={x.dose} disabled={locked} onChange={(e) => setMed(m.name, { dose: e.target.value })} />
                </label>
              )}
              {(x.choice === 'changed' || x.choice === 'rejected') && (
                <label className={FIELD}>{t('ai_reason')}
                  <Input className={INPUT} value={x.reason} disabled={locked} onChange={(e) => setMed(m.name, { reason: e.target.value })} />
                </label>
              )}
            </div>
          );
        })}
        {added.length > 0 && (
          <ul className="flex flex-col gap-2">
            {added.map((a) => (
              <li key={a} className="flex min-h-18 items-center justify-between gap-3 rounded-[20px] bg-muted px-4 py-2">
                <span className="min-w-0"><span className="block text-lg font-semibold">{a}</span><span className="block text-sm text-muted-foreground">{t('ai_added')}</span></span>
                <Button type="button" variant="outline" className="size-16 shrink-0 rounded-full bg-card" disabled={locked} aria-label={t('ai_remove_added', { x: a })} onClick={() => setAdded((l) => l.filter((y) => y !== a))}><Close size={24} /></Button>
              </li>
            ))}
          </ul>
        )}
        <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); const v = draft.trim(); if (v && !added.includes(v)) setAdded((l) => [...l, v.slice(0, 80)]); setDraft(''); }}>
          <label className="sr" htmlFor="add-med">{t('ai_add')}</label>
          <Input id="add-med" className={cn(INPUT, 'min-w-0 flex-1 bg-muted')} placeholder={t('ai_add')} value={draft} disabled={locked} onChange={(e) => setDraft(e.target.value)} />
          <Button type="submit" className="size-16 shrink-0 rounded-full" disabled={locked || !draft.trim()} aria-label={t('ai_add_btn')}><Plus size={26} /></Button>
        </form>
      </div>

      {((!serious && sg.redFlags.length > 0) || sg.missing.length > 0) && (
        <Why rows={[
          ...(!serious && sg.redFlags.length ? [[t('ai_flags'), sg.redFlags.join(', ')] as [string, string]] : []),
          ...(sg.missing.length ? [[t('ai_ask_more'), sg.missing.join(', ')] as [string, string]] : []),
        ]} />
      )}

      <label className={FIELD}>{t('ai_note')}
        <Textarea rows={3} maxLength={500} value={note} disabled={locked} className="min-h-24 resize-y rounded-[18px] bg-muted p-4 text-lg font-normal" onChange={(e) => setNote(e.target.value)} />
      </label>

      <div className="flex flex-col gap-3">
        <p className="text-base font-semibold">{t('reminder')}</p>
        <Button type="button" className={BIG} disabled={!complete || locked} onClick={() => void keep()}>
          {save === 'saving' ? t('ai_saving') : t('ai_save')}
        </Button>
        <p className={NOTE} role="status" aria-live="polite">
          {save === 'saved' ? t('ai_saved') : save === 'failed' ? t('ai_save_failed') : !complete ? t('ai_save_need') : ''}
        </p>
        <details className="text-sm text-muted-foreground">
          <summary className="flex min-h-12 cursor-pointer items-center">{t('result_details')}</summary>
          <p>{t('ai_versions', { m: modelVersion, p: promptVersion, r: DICTATION_RULES?.version ?? '–' })}</p>
        </details>
      </div>
    </section>
  );
}
