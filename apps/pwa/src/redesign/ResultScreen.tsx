// Result. The zone is the whole point of this screen, so it gets the largest field and the one
// action line; everything else is reference, grouped in quiet cards. Uncertainty keeps pointing
// at refer or retake: for Not sure the main button is Retake, unless symptoms raised the result,
// then Refer leads. Low risk never leads with Refer. "Screening support only" is in the zone card, above the actions.
// The model, threshold and preprocessing versions are stored with every result (FR-12); here they sit
// in a closed "About this result" line, not in the main view (no technical text on screens).
import { useEffect, useState } from 'react';
import { usePrefs } from '@/lib/prefs';
import { speak, stopSpeaking } from '@/lib/speak';
import { useCanSpeak } from './useCanSpeak';
import { ArrowUpRight, CircleDashed, Droplets, RotateCcw, Scale, ScanLine, Thermometer, Volume2, Wind, type LucideIcon } from 'lucide-react';
import { t, type StringKey } from '@/strings';
import type { Timings } from '@/inference/messages';
import type { Condition, Symptom } from '@/lib/triage';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { Shell } from './Shell';
import { ZONE, ZoneMark, zoneWord, type Zone } from './zones';

export interface ResultProps {
  /** The case zone: the worst condition zone (TRD 7.2). */
  zone: Zone;
  /** Per-condition zones (E2-03). When absent, the screen shows the single TB condition. */
  zones?: Record<Condition, Zone>;
  ageBand?: string;
  /** The photo that was checked, shown back to the person who took it. */
  image?: Blob;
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

const card = 'gap-0 rounded-[24px] p-0 text-base ring-0';
const SYMPTOM_ICON: Record<Symptom, LucideIcon> = { cough: Wind, fever: Thermometer, night_sweats: Droplets, weight_loss: Scale };
const Head = ({ children }: { children: React.ReactNode }) => <h2 className="px-1 text-2xl font-bold tracking-tight">{children}</h2>;

function ConditionRow({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[80px] items-center gap-4 px-5">
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[#e9e8ef]" aria-hidden="true"><Icon className="size-6" /></span>
      <dt className="flex-1 text-lg font-semibold">{label}</dt>
      <dd className="text-right text-lg font-semibold">{children}</dd>
    </div>
  );
}

function Photo({ image }: { image: Blob }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (typeof URL.createObjectURL !== 'function') return;
    const next = URL.createObjectURL(image);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [image]);
  if (!url) return null;
  return (
    <>
      <Head>{t('result_image_title')}</Head>
      <Card className={cn(card, 'p-3')}><img src={url} alt={t('result_image_alt')} className="max-h-96 w-full rounded-[16px] bg-primary object-contain" /></Card>
    </>
  );
}

export function ResultScreen({ zone, zones, ageBand, image, symptoms, raised = false, caseCode, saved, versions, onDone, onRetake, onRefer, referBusy = false, devScore, timings, totalMs, threads }: ResultProps) {
  const [referred, setReferred] = useState(false);
  const refer = () => (onRefer ? onRefer() : setReferred(true));
  const { icon: Icon, field, iconColor } = ZONE[zone];
  const msgs = zones ? caseMessages(zones) : [t(`message_${zone}` as StringKey)];
  const showDev = import.meta.env.DEV;
  const voice = useCanSpeak();
  const aloud = usePrefs().readAloud && voice;
  useEffect(() => stopSpeaking, []);
  // Only words that are on the screen: the zone, its advice and the reminder (not the condition rows).
  const spoken = () => [zoneWord(zone), ...msgs, ...(zone === 'low_risk' ? [t('action_low_risk')] : []), ...(raised ? [t('symptoms_raised')] : []), t('reminder')].join('. ').replace(/\.\./g, '.');
  const outline = 'bg-card';
  const referBtn = (primary: boolean) => (
    <Button key="refer" type="button" variant={primary ? 'default' : 'outline'} className={cn('h-18 w-full rounded-[20px] text-lg font-semibold', !primary && outline)} onClick={refer} disabled={referBusy}>
      <ArrowUpRight data-icon="inline-start" />{referBusy && zone === 'refer_now' ? t('refer_saving') : t('refer')}
    </Button>
  );
  const retakeBtn = (primary: boolean) => (
    <Button key="retake" type="button" variant={primary ? 'default' : 'outline'} className={cn('h-18 w-full rounded-[20px] text-lg font-semibold', !primary && outline)} onClick={onRetake}><RotateCcw data-icon="inline-start" />{t('retake')}</Button>
  );
  const nextBtn = (primary: boolean) => (
    <Button key="next" type="button" variant={primary ? 'default' : 'outline'} className={cn('h-18 w-full rounded-[20px] text-lg font-semibold', !primary && outline)} onClick={onDone}>{t('next_person')}</Button>
  );
  // Refer now: Refer leads when a place to refer to exists; without one the only action is the next person.
  const actions = zone === 'refer_now' ? (onRefer ? [referBtn(true), nextBtn(false)] : [nextBtn(true)])
    : zone === 'unsure' ? (raised ? [referBtn(true), retakeBtn(false)] : [retakeBtn(true), referBtn(false)])
    : [nextBtn(true)];

  return (
    <Shell current="screen" focus>
      <div className="mb-4">
        <p className="text-[28px] font-bold leading-tight tracking-tighter md:text-5xl">{t('result_header')}</p>
        {(caseCode || ageBand) && (
          <p className="mt-1 text-base font-medium text-muted-foreground">
            {caseCode && <span className="tabular-nums">{caseCode}</span>}{caseCode && ageBand ? ' · ' : ''}{ageBand && `${t('age_band')} ${ageBand}`}
          </p>
        )}
      </div>
      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-7">
          <section data-zone-field={zone} aria-labelledby="zone-name" className={cn('rounded-[24px] p-6', field)}>
            <div className="flex items-center gap-4">
              <Icon className={cn('size-14 shrink-0', iconColor)} aria-hidden="true" strokeWidth={2.2} />
              <h1 id="zone-name" className="text-5xl font-bold leading-none tracking-tighter md:text-7xl">{zoneWord(zone)}</h1>
            </div>
            <div className="mt-4 flex flex-col gap-2">
              {msgs.map((m) => <p key={m} className="text-lg font-medium">{m}</p>)}
              {zone === 'low_risk' && <p className="text-lg font-medium">{t('action_low_risk')}</p>}
              {raised && <p className="text-lg font-semibold">{t('symptoms_raised')}</p>}
              <p className="text-base font-bold">{t('reminder')}</p>
            </div>
          </section>
          <div className={cn('grid gap-3', actions.length > 1 && 'sm:grid-cols-2')}>{actions}</div>
          {aloud && <Button type="button" variant="outline" onClick={() => speak(spoken())} className="h-18 w-full rounded-[20px] bg-card text-lg font-semibold"><Volume2 data-icon="inline-start" />{t('read_aloud')}</Button>}
          {referred && <Alert role="status"><AlertDescription>{t('refer_confirm')}</AlertDescription></Alert>}
          {caseCode === null && <Alert role="status"><AlertDescription>{t('result_case_failed')}</AlertDescription></Alert>}

          <Head>{t('result_by_condition')}</Head>
          <Card className={cn(card, 'overflow-hidden')}>
            <dl className="divide-y divide-border">
              <ConditionRow icon={ScanLine} label={t('condition_tb')}><ZoneMark zone={zones ? zones.tb : zone} /></ConditionRow>
              <ConditionRow icon={CircleDashed} label={t('condition_pneumonia')}>{zones ? <ZoneMark zone={zones.pneumonia} /> : <span className="text-base font-medium text-muted-foreground">{t('not_checked')}</span>}</ConditionRow>
            </dl>
          </Card>
          {zones && <p className="px-1 text-[15px] text-muted-foreground">{t('case_zone_note')}</p>}
        </div>

        <div className="flex min-w-0 flex-col gap-4 lg:col-span-5">
          {image && <Photo image={image} />}
          {symptoms !== undefined && (
            <>
              <Head>{t('symptoms_row')}</Head>
              {symptoms?.length ? (
                <ul className="grid grid-cols-2 gap-3">
                  {symptoms.map((x) => {
                    const S = SYMPTOM_ICON[x];
                    return (
                      <li key={x} className="flex min-h-24 flex-col justify-between gap-2 rounded-[20px] bg-[#ebddf7] p-4 text-[#4a2268]">
                        <S className="size-7" aria-hidden="true" />
                        <span className="text-base font-semibold">{t(`symptom_${x}` as StringKey)}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="rounded-[20px] bg-card p-5 text-base font-medium">{symptomText(symptoms)}</p>}
            </>
          )}
          {saved !== null && <p className="px-1 text-[15px] text-muted-foreground" role="status">{saved ? t('saved') : t('not_saved')}</p>}
          <details className="px-1 text-sm text-muted-foreground">
            <summary className="flex min-h-16 cursor-pointer items-center">{t('result_details')}</summary>
            <p className="break-words tabular-nums">{t('versions', versions)}</p>
            {showDev && devScore?.tb && <p className="tabular-nums">{t('dev_score', { p: devScore.tb.probability.toFixed(3), so: devScore.tb.screenOut.toFixed(4), ref: devScore.tb.refer.toFixed(3) })}</p>}
            {showDev && devScore?.pneumonia && <p className="tabular-nums">{t('dev_score_pneumonia', { p: devScore.pneumonia.probability.toFixed(3), so: devScore.pneumonia.screenOut.toFixed(4), ref: devScore.pneumonia.refer.toFixed(3) })}</p>}
            {showDev && timings && totalMs != null && (
              <p className="tabular-nums">{t('dev_timings', { total: Math.round(totalMs), decode: Math.round(timings.decode_ms), quality: Math.round(timings.quality_ms), preprocess: Math.round(timings.preprocess_ms), model: Math.round(timings.model_ms), threads: threads ?? 0 })}</p>
            )}
          </details>
        </div>
      </div>
    </Shell>
  );
}
