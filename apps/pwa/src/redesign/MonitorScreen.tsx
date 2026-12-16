// Monitoring for the team, in the sign in style: a blue panel with the title and the three numbers that
// matter, a white sheet over it holding alerts and small panels.
// - Von Restorff: crossed alert lines come first and are the only tinted block.
// - Miller: three headline numbers; each panel carries one idea.
// - Common region: each idea is one muted tile. Zone colours are used only for the results bar.
// Plain wording: no statistic names or model timings (kept in the CSV). The versions panel stays: the
// team needs it to tell a model or threshold change from a change in the images (drift hazards).
import { ArrowLeft, Download } from 'lucide-react';
import { t, type StringKey } from '@/strings';
import type { Summary } from '@/lib/monitor';
import type { ReviewStats } from '@/lib/review';
import { LINES, type AlertId } from '@/lib/alerts';
import { SYMPTOMS } from '@/lib/triage';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Shell } from './Shell';
import { ZONE, ZoneMark, type Zone } from './zones';

export interface MonitorRow { at: string; passed: boolean; zone: Zone | 'retake' }
const ZONES: Zone[] = ['refer_now', 'unsure', 'low_risk'];
const NAMES: Record<string, StringKey> = { aspect_ratio: 'mon_in_aspect', edge_energy: 'mon_in_texture', mean_brightness: 'mon_in_brightness', width: 'mon_in_size' };

function Tile({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-(--radius-tile) bg-muted p-5">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

export function MonitorScreen({ s, review, crossed, rows, onDownload, onBack, status }: { s: Summary; review?: ReviewStats | null; crossed: AlertId[]; rows: MonitorRow[]; onDownload?: () => void; onBack?: () => void; /** loading: records are being fetched; failed: they could not be read. */ status?: 'loading' | 'failed' }) {
  const scored = Math.max(1, s.total - s.qualityFailed);
  const refN = s.refHist ? s.refHist.reduce((a, b) => a + b, 0) : 0;
  const max = Math.max(0.01, ...s.scoreHist.map((v) => v / scored), ...(s.refHist ? s.refHist.map((v) => v / Math.max(1, refN)) : []));
  const big = [
    [t('mon_kpi_screenings'), String(s.total)],
    [t('mon_kpi_unreadable'), s.total ? `${Math.round((100 * s.qualityFailed) / s.total)}%` : '–'],
    [t('mon_kpi_time'), s.latencyP95 == null ? '–' : `${(s.latencyP95 / 1000).toFixed(1)} s`],
  ];
  return (
    <Shell current={null}>
      <div className="grid lg:grid-cols-12 lg:items-stretch">
        <section aria-labelledby="mon-title" className="relative overflow-hidden rounded-(--radius-card) bg-brand px-6 pb-14 pt-8 text-brand-ink lg:col-span-4 lg:flex lg:flex-col lg:justify-between lg:p-10">
          <div>
            {onBack && <button type="button" onClick={onBack} className="mb-4 -ml-2 flex min-h-12 items-center gap-2 rounded-full px-3 text-base font-medium text-white/90 transition-colors hover:bg-white/10"><ArrowLeft className="size-5" aria-hidden="true" />{t('back')}</button>}
            <h1 id="mon-title" className="rise text-balance text-4xl font-semibold leading-none tracking-tighter lg:text-5xl">{t('mon_title')}</h1>
            <p className="rise mt-3 max-w-sm text-base text-white/85 md:text-lg" style={{ animationDelay: '60ms' }}>{t('mon_lead')}</p>
          </div>
          <dl className="mt-8 grid grid-cols-3 gap-3 lg:grid-cols-1 lg:gap-5">
            {big.map(([k, v]) => (
              <div key={k} className="flex flex-col-reverse gap-1">
                <dt className="text-sm text-white/80">{k}</dt>
                <dd className="text-3xl font-semibold tabular-nums tracking-tight lg:text-5xl">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="relative -mt-8 flex flex-col gap-6 rounded-(--radius-card) bg-card p-6 lg:col-span-8 lg:-ml-6 lg:mt-0 lg:p-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-base text-muted-foreground">{t('mon_kpi_last')}: <span className="font-semibold text-foreground">{s.last ? new Date(s.last).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '–'}</span></p>
            <Button type="button" onClick={onDownload} disabled={!s.total} className="h-12 px-6"><Download data-icon="inline-start" />{t('mon_download')}</Button>
          </div>

          {status === 'loading' && <p className="text-base text-muted-foreground" role="status">{t('monitor_loading')}</p>}
          {status === 'failed' && <Alert variant="destructive" role="alert"><AlertDescription>{t('monitor_failed')}</AlertDescription></Alert>}

          {crossed.length > 0 && (
            <Alert variant="destructive" role="alert">
              <AlertTitle className="text-base">{t('alerts_title')}</AlertTitle>
              <AlertDescription>
                <ul className="mt-1 flex flex-col gap-2">{crossed.map((a) => <li key={a}><strong>{t(`alert_${a}` as StringKey)}</strong> {t(`alert_${a}_do` as StringKey)}</li>)}</ul>
              </AlertDescription>
            </Alert>
          )}

          <Tile title={t('mon_mix_title')}>
            <div className="flex h-5 overflow-hidden rounded-full bg-card" role="img" aria-label={t('mon_mix_title')}>
              {ZONES.map((z) => <div key={z} className={ZONE[z].field} style={{ width: `${s.total ? (100 * s.zones[z]) / s.total : 0}%` }} />)}
            </div>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {ZONES.map((z) => (
                <div key={z}><dt><ZoneMark zone={z} className="text-sm" /></dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{s.zones[z]}</dd></div>
              ))}
              <div><dt className="text-sm font-semibold">{t('no_result')}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{s.zones.retake}</dd></div>
            </dl>
          </Tile>

          {s.total > 0 && (
            <Tile title={t('cond_title')}>
              <div className="overflow-x-auto"><table className="w-full text-base">
                <thead><tr className="text-left text-sm text-muted-foreground"><th className="pb-2 font-medium"><span className="sr-only">{t('cond_title')}</span></th>{ZONES.map((z) => <th key={z} className="pb-2 pr-2 font-medium"><ZoneMark zone={z} className="text-sm" /></th>)}</tr></thead>
                <tbody>
                  {(['tb', 'pneumonia'] as const).map((c) => (
                    <tr key={c} className="border-t border-border"><th scope="row" className="py-3 pr-3 text-left font-medium">{t(`condition_${c}` as StringKey)}</th>{ZONES.map((z) => <td key={z} className="py-3 pr-2 font-semibold tabular-nums">{s.conditions[c][z]}</td>)}</tr>
                  ))}
                </tbody>
              </table></div>
              <p className="text-sm text-muted-foreground">{t('zone_mix_note')}</p>
            </Tile>
          )}

          <div className="grid gap-6 md:grid-cols-2">
            <Tile title={t('mon_conf_title')}>
              {!s.refHist && <p className="text-sm text-muted-foreground">{t('mon_conf_pending')}</p>}
              <div className="flex h-28 items-end gap-1" role="img" aria-label={t('mon_conf_title')}>
                {s.scoreHist.map((v, i) => (
                  <div key={i} className="flex h-full flex-1 items-end gap-px">
                    <span className="w-full rounded-t-sm bg-primary" style={{ height: `${Math.max(2, (100 * v) / scored / max)}%` }} />
                    {s.refHist && <span className="hatch w-full rounded-t-sm" style={{ height: `${Math.max(2, (100 * s.refHist[i]) / Math.max(1, refN) / max)}%` }} />}
                  </div>
                ))}
              </div>
              <div className="flex justify-between text-sm text-muted-foreground"><span>{t('mon_conf_low')}</span><span>{t('mon_conf_high')}</span></div>
              <p className="flex flex-wrap gap-x-5 text-sm font-medium"><span className="flex items-center gap-2"><i className="size-3.5 rounded-sm bg-primary" aria-hidden="true" />{t('mon_conf_live')}</span>{s.refHist && <span className="flex items-center gap-2"><i className="hatch size-3.5 rounded-sm" aria-hidden="true" />{t('mon_conf_ref')}</span>}</p>
            </Tile>

            <Tile title={t('mon_in_title')}>
              {s.drift.every((d) => d.psi === null) && <p className="text-sm text-muted-foreground">{t('mon_in_pending')}</p>}
              <ul className="flex flex-col gap-4">
                {s.drift.map((d) => {
                  const moving = d.psi != null && d.psi >= LINES.psi;
                  return (
                    <li key={d.stat} className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap justify-between gap-x-3 text-base"><span className="whitespace-nowrap font-medium">{t(NAMES[d.stat])}</span>{d.psi != null && <span className={moving ? 'font-semibold text-destructive' : 'text-muted-foreground'}>{t(moving ? 'mon_in_moving' : 'mon_in_steady')}</span>}</div>
                      {d.psi != null && (
                        <div className="relative h-2.5 rounded-full bg-card" aria-hidden="true">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (d.psi / 0.4) * 100)}%` }} />
                          <div className="absolute inset-y-[-3px] w-0.5 bg-foreground" style={{ left: `${(LINES.psi / 0.4) * 100}%` }} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Tile>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <Tile title={t('sym_title')}>
              <dl className="flex flex-col gap-2 text-base">
                <div className="flex justify-between"><dt>{t('sym_answered')}</dt><dd className="font-semibold tabular-nums">{s.symptoms.answered}</dd></div>
                <div className="flex justify-between"><dt>{t('sym_not_asked')}</dt><dd className="font-semibold tabular-nums">{s.symptoms.notAsked}</dd></div>
                {SYMPTOMS.map((k) => <div key={k} className="flex justify-between text-muted-foreground"><dt>{t(`symptom_${k}` as StringKey)}</dt><dd className="font-semibold tabular-nums text-foreground">{s.symptoms.ticked[k]}</dd></div>)}
              </dl>
            </Tile>
            {review && (
              <Tile title={t('review_counts_title')}>
                <dl className="flex flex-col gap-2 text-base">
                  <div className="flex justify-between"><dt>{t('review_counts_reviewed')}</dt><dd className="font-semibold tabular-nums">{review.reviewed}</dd></div>
                  <div className="flex justify-between"><dt>{t('review_counts_agreed')}</dt><dd className="font-semibold tabular-nums">{review.reviewed ? `${Math.round((100 * review.agreed) / review.reviewed)}%` : '–'}</dd></div>
                  <div className="flex justify-between"><dt>{t('review_counts_missed')}</dt><dd className="font-semibold tabular-nums">{review.missed}</dd></div>
                </dl>
              </Tile>
            )}
          </div>

          <Tile title={t('versions_title')}>
            <dl className="grid gap-2 text-base sm:grid-cols-2">
              {([['v_model', s.versions.model], ['v_thresholds', s.versions.thresholds], ['v_preprocess', s.versions.preprocess], ['v_build', s.versions.build]] as const).map(([k, list]) => (
                <div key={k} className="flex flex-col"><dt className="text-sm text-muted-foreground">{t(k)}</dt><dd className="break-words font-semibold">{list.join(', ') || '–'}</dd></div>
              ))}
            </dl>
          </Tile>

          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold tracking-tight">{t('mon_latest')}</h2>
            {rows.length === 0 ? <p className="text-base text-muted-foreground">{t('mon_none')}</p> : (
              <ul className="flex flex-col">
                {rows.slice(0, 6).map((r, i) => (
                  <li key={i} className="flex min-h-12 items-center gap-4 border-b border-border py-2 text-base last:border-0">
                    <span className="w-28 tabular-nums text-muted-foreground">{r.at}</span>
                    <span className="flex-1">{r.passed ? t('passed') : t('mon_failed')}</span>
                    {r.zone === 'retake' ? <span className="font-semibold">{t('no_result')}</span> : <ZoneMark zone={r.zone} />}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </section>
      </div>
    </Shell>
  );
}
