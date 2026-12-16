// The three screens between "choose the image" and "see the result", in the sign in style:
// a blue panel that carries the title and a white sheet that rises over its edge.
// - Checking: Doherty (the person sees each step finish, so a 3 second wait is never silent) and
//   Tesler (the app does all of it, there is nothing to press).
// - Retake: forgiveness and Postel. One reason, in plain words, one action. "No result" is stated.
// - Symptoms: Hick and Miller (four big yes/no rows, one button), Fitts (64 px rows are whole targets),
//   Von Restorff (a ticked row is the only filled row). A tick can only make the result more careful.
// All three use Shell in focus mode: no navigation while a screening is under way.
// No technical text: no model names, versions or scores are shown here (they are stored, not shown).
import { Circle, CircleAlert, CircleCheck, Droplets, Loader2, RotateCcw, Scale, Thermometer, TriangleAlert, Wind, type LucideIcon } from 'lucide-react';
import { t, type StringKey } from '@/strings';
import type { RetakeReason } from '@/lib/quality';
import { SYMPTOMS, type Symptom } from '@/lib/triage';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { Split } from './Page';
import { XrayScan } from './Viz';

/* ---------- Checking ---------- */

const STEPS: StringKey[] = ['step_quality', 'step_prepare', 'step_model'];
const PCT = [22, 58, 88];

export function CheckingScreen({ step }: { step: 0 | 1 | 2 }) {
  return (
    <Split id="chk-title" current="screen" focus title={t('checking_title')} lead={t('checking_body')} aside={<XrayScan className="mx-auto h-52 w-full max-w-xs" />}>
      <ol className="flex flex-col gap-3">
        {STEPS.map((key, i) => {
          const state = i < step ? 'done' : i === step ? 'working' : 'waiting';
          return (
            <li key={key} aria-current={state === 'working' ? 'step' : undefined} className={cn('flex min-h-16 items-center gap-4 rounded-(--radius-tile) px-5 text-lg transition-colors duration-200', state === 'working' ? 'bg-accent font-semibold' : 'bg-muted', state === 'waiting' && 'text-muted-foreground')}>
              {state === 'done' && <CircleCheck className="size-6 shrink-0" aria-hidden="true" />}
              {state === 'working' && <Loader2 className="size-6 shrink-0 motion-safe:animate-spin" aria-hidden="true" />}
              {state === 'waiting' && <Circle className="size-6 shrink-0" aria-hidden="true" />}
              <span className="flex-1">{t(key)}</span>
              <span className="text-sm font-medium text-muted-foreground">{t(state === 'done' ? 'step_done' : state === 'working' ? 'step_working' : 'step_waiting')}</span>
            </li>
          );
        })}
      </ol>
      <Progress value={PCT[step]} aria-label={t('checking_title')} className="h-3" />
      <p role="status" aria-live="polite" className="sr-only">{t(STEPS[step])}</p>
    </Split>
  );
}

/* ---------- Retake ---------- */

export function RetakeScreen({ reason, onRetake, onCancel }: { reason: RetakeReason; onRetake?: () => void; onCancel?: () => void }) {
  return (
    <Split id="rt-title" current="screen" focus alert icon={RotateCcw} title={t(`retake_title_${reason}` as StringKey)}>
      <p className="max-w-prose text-xl leading-snug">{t(`retake_body_${reason}` as StringKey)}</p>
      <p className="text-base text-muted-foreground">{t('retake_no_result')}</p>
      <div className="flex flex-col gap-3 lg:flex-row-reverse">
        <Button type="button" onClick={onRetake} className="h-14 w-full text-base lg:flex-1"><RotateCcw data-icon="inline-start" />{t('retake_button')}</Button>
        <Button type="button" variant="outline" onClick={onCancel} className="h-14 w-full text-base lg:w-40">{t('cancel')}</Button>
      </div>
    </Split>
  );
}

/* ---------- Symptoms ---------- */

const ICONS: Record<Symptom, LucideIcon> = { cough: Wind, fever: Thermometer, night_sweats: Droplets, weight_loss: Scale };

/** Asked after the model runs and before any result shows (ADR-33), so no zone is seen and then
 *  changed. No back or close: a finished screening is never dropped from here. The ticks are held by
 *  the caller, so leaving the screen and coming back keeps them. */
export function SymptomsScreen({ ticked, carried, about, onChange, onDone }: {
  ticked: Symptom[];
  /** True when the ticks came from the last photo. */
  carried: boolean;
  /** Who is being asked about: age band and case code. */
  about: string;
  onChange: (ticked: Symptom[], carried: boolean) => void;
  onDone: (symptoms: Symptom[] | null) => void;
}) {
  const toggle = (s: Symptom, on: boolean) => onChange(SYMPTOMS.filter((x) => (x === s ? on : ticked.includes(x))), carried);
  return (
    <Split id="sym-title" current="screen" focus title={t('symptoms_title')} lead={`${about}. ${t('symptoms_body')}`}>
      {carried && (
        <Alert role="status">
          <TriangleAlert />
          <AlertDescription>
            {t('symptoms_carried')}
            <button type="button" onClick={() => onChange([], false)} className="mt-2 flex min-h-12 items-center font-medium underline underline-offset-4">{t('symptoms_new_person')}</button>
          </AlertDescription>
        </Alert>
      )}
      <div role="group" aria-label={t('symptoms_row')} className="grid gap-3 sm:grid-cols-2">
        {SYMPTOMS.map((s) => {
          const Icon = ICONS[s];
          const on = ticked.includes(s);
          return (
            <label key={s} className={cn('flex min-h-16 cursor-pointer items-center gap-4 rounded-(--radius-tile) border px-5 text-lg font-medium transition-colors duration-150 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50', on ? 'border-primary bg-accent' : 'border-input bg-muted')}>
              <Icon className="size-6 shrink-0" aria-hidden="true" />
              <span className="flex-1">{t(`symptom_${s}` as StringKey)}</span>
              <Checkbox checked={on} onCheckedChange={(v) => toggle(s, v === true)} className="size-6 rounded-md" />
            </label>
          );
        })}
      </div>
      <div className="flex flex-col gap-2">
        <Button type="button" onClick={() => onDone(ticked)} className="h-14 w-full text-base">{ticked.length ? t('symptoms_show') : t('symptoms_none')}</Button>
        {!carried && ticked.length === 0 && <Button type="button" variant="ghost" onClick={() => onDone(null)} className="h-12 w-full text-base">{t('symptoms_not_asked')}</Button>}
      </div>
    </Split>
  );
}

/* ---------- Something went wrong, and cannot start ---------- */

export function ErrorScreen({ onBack }: { onBack: () => void }) {
  return (
    <Split id="err-title" current="screen" focus alert icon={CircleAlert} title={t('error_title')} lead={t('error_body')}>
      <Button type="button" onClick={onBack} className="h-14 w-full text-base">{t('done_new')}</Button>
    </Split>
  );
}

export function Blocked({ title, body, detail, action, onAction }: { title: string; body: string; detail?: string; action?: string; onAction?: () => void }) {
  return (
    <Split id="blk-title" current="screen" focus alert icon={CircleAlert} title={title} lead={body}>
      <p className="max-w-prose text-base text-muted-foreground">{t('prototype_note')}</p>
      {detail && <details className="text-sm text-muted-foreground"><summary className="flex min-h-12 cursor-pointer items-center">{t('more_info')}</summary><p className="break-words">{detail}</p></details>}
      {action && onAction && <Button type="button" onClick={onAction} className="h-14 w-full text-base lg:w-fit lg:px-10">{action}</Button>}
    </Split>
  );
}
