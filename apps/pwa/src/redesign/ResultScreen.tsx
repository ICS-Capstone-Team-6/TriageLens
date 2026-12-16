// Result. The zone is the whole point of this screen, so it gets the largest field and the one
// action line; everything else is reference, grouped in quiet cards. Uncertainty keeps pointing
// at refer or retake: for Not sure the main button is Retake, unless symptoms raised the result,
// then Refer leads. Low risk never leads with Refer. "Screening support only" is always visible.
// The model, threshold and preprocessing versions are stored with every result (FR-12); here they sit
// in a closed "About this result" line, not in the main view (no technical text on screens).
import { useState } from 'react';
import { ArrowUpRight, RotateCcw } from 'lucide-react';
import { t, type StringKey } from '@/strings';
import type { Timings } from '@/inference/messages';
import type { Condition, Symptom } from '@/lib/triage';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { Shell } from './Shell';
import { ZONE, ZoneMark, zoneWord, type Zone } from './zones';
import { useIsDesktop } from './useIsDesktop';

export interface ResultProps {
  /** The case zone: the worst condition zone (TRD 7.2). */
  zone: Zone;
  /** Per-condition zones (E2-03). When absent, the screen shows the single TB condition. */
  zones?: Record<Condition, Zone>;
  ageBand?: string;
  /** Ticked symptoms; null when not asked; undefined hides the row. */
  symptoms?: Symptom[] | null;
  /** True when symptoms moved the image's Low risk to Not sure. */
  raised?: boolean;
  /** Local case code (E8-06); null when the phone could not save the case; undefined hides it. */
  caseCode?: string | null;
  /** True once saved to the server, false if not, null while unknown (or no backend). */
  saved: boolean | null;
  /** Stored with the result (model, threshold, preprocessing). Shown only in the closed details line. */
  versions: { model: string; thresholds: string; preprocess: string };
  onDone: () => void;
  onRetake: () => void;
  /** Opens "Choose where to refer" (E10-03). Without it, a short confirmation is shown instead. */
  onRefer?: () => void;
  /** True while the result is still being saved; the Refer button waits for it. */
  referBusy?: boolean;
  /** Development builds only: the raw scores, for the team (TRD 7.3 keeps them off real screens). */
  devScore?: { tb?: { probability: number; screenOut: number; refer: number }; pneumonia?: { probability: number; screenOut: number; refer: number } };
  /** Development builds only: the worker's stage timings. */
  timings?: Timings;
  totalMs?: number;
  threads?: number;
}

function caseMessages(z: Record<Condition, Zone>): string[] {
  const m: string[] = [];
  if (z.tb === 'refer_now') m.push(t('message_refer_now'));
  if (z.pneumonia === 'refer_now') m.push(t('message_refer_now_pneumonia'));
  if (m.length) return m;
  if (z.tb === 'unsure' || z.pneumonia === 'unsure') return [t('message_unsure')];
  return [t('message_low_risk')];
}

export function symptomText(symptoms: Symptom[] | null): string {
  if (!symptoms) return t('symptoms_not_asked');
  return symptoms.length ? symptoms.map((s) => t(`symptom_${s}` as StringKey)).join(', ') : t('symptoms_row_none');
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 py-1">
      <dt className="text-base text-muted-foreground">{label}</dt>
      <dd className="text-right text-base font-semibold">{children}</dd>
    </div>
  );
}

export function ResultScreen({ zone, zones, ageBand, symptoms, raised = false, caseCode, saved, versions, onDone, onRetake, onRefer, referBusy = false, devScore, timings, totalMs, threads }: ResultProps) {
  const [referred, setReferred] = useState(false);
  const refer = () => (onRefer ? onRefer() : setReferred(true));
  const { icon: Icon, field, iconColor } = ZONE[zone];
  const msgs = zones ? caseMessages(zones) : [t(`message_${zone}` as StringKey)];
  const showDev = import.meta.env.DEV;
  // The actions sit in the card on a laptop and in a bar at the bottom on a phone, in one place at a time.
  const desktop = useIsDesktop();

  const outline = 'bg-white';
  const referBtn = (primary: boolean) => (
    <Button key="refer" type="button" variant={primary ? 'default' : 'outline'} className={cn('h-14 w-full text-base', !primary && outline)} onClick={refer} disabled={referBusy}>
      <ArrowUpRight data-icon="inline-start" />{referBusy && zone === 'refer_now' ? t('refer_saving') : t('refer')}
    </Button>
  );
  const retakeBtn = (primary: boolean) => (
    <Button key="retake" type="button" variant={primary ? 'default' : 'outline'} className={cn('h-14 w-full text-base', !primary && outline)} onClick={onRetake}><RotateCcw data-icon="inline-start" />{t('retake')}</Button>
  );
  const nextBtn = (primary: boolean) => (
    <Button key="next" type="button" variant={primary ? 'default' : 'outline'} className={cn('h-14 w-full text-base', !primary && outline)} onClick={onDone}>{t('next_person')}</Button>
  );
  // Refer now: Refer leads when a place to refer to exists; without one the only action is the next person.
  const actions = zone === 'refer_now' ? (onRefer ? [referBtn(true), nextBtn(false)] : [nextBtn(true)])
    : zone === 'unsure' ? (raised ? [referBtn(true), retakeBtn(false)] : [retakeBtn(true), referBtn(false)])
    : [nextBtn(true)];

  return (
    <Shell current="screen" focus>
      <div className="grid gap-5 md:grid-cols-12">
        <Card data-zone-field={zone} className={cn('ring-0 md:col-span-7 [--card-spacing:--spacing(7)] md:[--card-spacing:--spacing(9)]', field)}>
          <CardHeader className="gap-5">
            <Icon className={cn('size-14 md:size-16', iconColor)} aria-hidden="true" strokeWidth={2.2} />
            <CardTitle className="text-5xl font-semibold leading-none tracking-tight md:text-7xl"><h1 id="zone-name">{zoneWord(zone)}</h1></CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {msgs.map((m, i) => (
              <p key={m} className={cn('text-balance', i === 0 ? 'text-xl font-semibold leading-snug md:text-2xl' : 'text-lg font-medium')}>{m}</p>
            ))}
            {zone === 'low_risk' && <p className="text-lg font-medium">{t('action_low_risk')}</p>}
            {raised && (
              <>
                <Separator className="my-1 bg-current/25" />
                <p className="text-lg font-semibold">{t('symptoms_raised')}</p>
              </>
            )}
          </CardContent>
          {desktop && (
            <CardFooter className="mt-auto flex-col items-stretch gap-4">
              <p className="text-base font-semibold">{t('reminder')}</p>
              <div className="flex max-w-md flex-col gap-3">{actions}</div>
            </CardFooter>
          )}
        </Card>

        <div className="flex flex-col gap-5 md:col-span-5">
          <Card className="[--card-spacing:--spacing(6)]">
            <CardHeader><CardDescription className="text-sm font-medium">{t('result_by_condition')}</CardDescription></CardHeader>
            <CardContent>
              <dl className="flex flex-col">
                <Row label={t('condition_tb')}><ZoneMark zone={zones ? zones.tb : zone} /></Row>
                <Separator />
                <Row label={t('condition_pneumonia')}>{zones ? <ZoneMark zone={zones.pneumonia} /> : <span className="text-sm font-normal text-muted-foreground">{t('not_checked')}</span>}</Row>
              </dl>
              {zones && <p className="mt-3 text-sm text-muted-foreground">{t('case_zone_note')}</p>}
            </CardContent>
          </Card>

          <Card className="[--card-spacing:--spacing(6)]">
            <CardContent>
              <dl className="flex flex-col">
                {ageBand && <><Row label={t('age_band')}>{ageBand}</Row><Separator /></>}
                {symptoms !== undefined && <><Row label={t('symptoms_row')}>{symptomText(symptoms)}</Row>{caseCode ? <Separator /> : null}</>}
                {caseCode && <Row label={t('case_label')}><span className="tabular-nums">{caseCode}</span></Row>}
              </dl>
            </CardContent>
          </Card>

          {referred && <Alert role="status"><AlertDescription>{t('refer_confirm')}</AlertDescription></Alert>}
          {caseCode === null && <Alert role="status"><AlertDescription>{t('result_case_failed')}</AlertDescription></Alert>}
          {saved !== null && <p className="px-2 text-sm leading-relaxed text-muted-foreground" role="status">{saved ? t('saved') : t('not_saved')}</p>}

          <details className="px-2 text-sm text-muted-foreground">
            <summary className="flex min-h-12 cursor-pointer items-center">{t('result_details')}</summary>
            <p className="break-words tabular-nums">{t('versions', versions)}</p>
            {showDev && devScore?.tb && <p className="tabular-nums">{t('dev_score', { p: devScore.tb.probability.toFixed(3), so: devScore.tb.screenOut.toFixed(4), ref: devScore.tb.refer.toFixed(3) })}</p>}
            {showDev && devScore?.pneumonia && <p className="tabular-nums">{t('dev_score_pneumonia', { p: devScore.pneumonia.probability.toFixed(3), so: devScore.pneumonia.screenOut.toFixed(4), ref: devScore.pneumonia.refer.toFixed(3) })}</p>}
            {showDev && timings && totalMs != null && (
              <p className="tabular-nums">{t('dev_timings', { total: Math.round(totalMs), decode: Math.round(timings.decode_ms), quality: Math.round(timings.quality_ms), preprocess: Math.round(timings.preprocess_ms), model: Math.round(timings.model_ms), threads: threads ?? 0 })}</p>
            )}
          </details>
        </div>
      </div>

      {!desktop && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <p className="mb-3 text-center text-sm font-semibold">{t('reminder')}</p>
          <div className="flex flex-col gap-3">{actions}</div>
        </div>
      )}
    </Shell>
  );
}
