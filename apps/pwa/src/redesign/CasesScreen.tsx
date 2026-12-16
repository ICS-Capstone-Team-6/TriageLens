// Saved cases. Phone: a searchable list, tap a row for the case in a bottom sheet. Tablet and up:
// list and case side by side, so a reviewer can walk down the list without losing their place.
// Delete is deliberate: Keep the case is the main button; the destructive action is outlined.
import { useMemo, useState } from 'react';
import { Search, Trash2 } from 'lucide-react';
import { t } from '@/strings';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import { Shell } from './Shell';
import { WeekBars, type Day } from './Viz';
import { ZoneMark, ZONE, zoneWord, type Zone } from './zones';
import { useIsDesktop } from './useIsDesktop';

export interface CaseRow {
  code: string;
  at: string;
  ageBand: string;
  zone: Zone | null;
  zones?: { tb: Zone; pneumonia: Zone };
  symptoms: string;
}

type Filter = 'all' | Zone | 'none';

function Detail({ c, onDelete }: { c: CaseRow; onDelete: () => void }) {
  const open = c.zone === 'refer_now' || c.zone === 'unsure';
  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="text-sm text-muted-foreground">{t('case_label')}</p>
        <p className="text-3xl font-semibold tabular-nums tracking-tight">{c.code}</p>
        <p className="mt-1 text-base text-muted-foreground">{t('case_time')} {c.at}</p>
      </div>
      {c.zone ? (
        <dl className="flex flex-col">
          <div className="flex min-h-12 items-center justify-between"><dt className="text-base text-muted-foreground">{t('condition_tb')}</dt><dd><ZoneMark zone={c.zones?.tb ?? c.zone} /></dd></div>
          <Separator />
          <div className="flex min-h-12 items-center justify-between"><dt className="text-base text-muted-foreground">{t('condition_pneumonia')}</dt><dd><ZoneMark zone={c.zones?.pneumonia ?? c.zone} /></dd></div>
          <Separator />
          <div className="flex min-h-12 items-center justify-between"><dt className="text-base text-muted-foreground">{t('age_band')}</dt><dd className="font-semibold">{c.ageBand}</dd></div>
          <Separator />
          <div className="flex min-h-12 items-center justify-between gap-4"><dt className="text-base text-muted-foreground">{t('symptoms_row')}</dt><dd className="text-right font-semibold">{c.symptoms}</dd></div>
        </dl>
      ) : (
        <p className="text-base">{t('case_no_result_retake')}</p>
      )}
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="outline" className="h-12 w-full self-start text-base text-zone-refer-ink md:w-auto"><Trash2 data-icon="inline-start" />{t('case_delete')}</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('case_delete_title', { code: c.code })}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('case_delete_body')}
              {open && c.zone ? ` ${t('case_delete_open', { zone: zoneWord(c.zone) })}` : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel variant="default" size="lg" className="h-12">{t('case_delete_keep')}</AlertDialogCancel>
            <AlertDialogAction variant="outline" size="lg" className="h-12 text-zone-refer-ink" onClick={onDelete}>{t('case_delete_confirm')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function CasesScreen({ cases, week }: { cases: CaseRow[]; week: Day[] }) {
  const desktop = useIsDesktop();
  const [rows, setRows] = useState(cases);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [pick, setPick] = useState<string | null>(null);
  const shown = useMemo(
    () => rows.filter((r) => (filter === 'all' || (filter === 'none' ? r.zone === null : r.zone === filter)) && r.code.toLowerCase().startsWith(q.trim().toLowerCase())),
    [rows, q, filter],
  );
  const active = rows.find((r) => r.code === pick) ?? (desktop ? shown[0] : undefined);
  const remove = (code: string) => { setRows((r) => r.filter((x) => x.code !== code)); setPick(null); };

  return (
    <Shell current="cases">
      <div className="mb-6 flex flex-col gap-1">
        <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">{t('cases_title')}</h1>
        <p className="text-lg text-muted-foreground">{t(rows.length === 1 ? 'cases_count_one' : 'cases_count', { n: rows.length })}</p>
      </div>


      <div className="mb-5 grid grid-cols-3 gap-3 md:grid-cols-4 md:gap-5">
        <Card className="col-span-3 ring-1 ring-border md:col-span-1 [--card-spacing:--spacing(5)]">
          <CardHeader>
            <CardDescription className="text-base">{t('cases_stat_all')}</CardDescription>
            <CardTitle className="text-6xl font-semibold leading-none tracking-tighter tabular-nums">{rows.length}</CardTitle>
          </CardHeader>
          <CardContent className="mt-auto text-foreground"><WeekBars days={week} caption={t('start_week')} className="[&>div]:h-16" /></CardContent>
        </Card>
        {(['refer_now', 'unsure', 'low_risk'] as Zone[]).map((z) => {
          const n = rows.filter((r) => r.zone === z).length;
          const { icon: Icon, field, iconColor } = ZONE[z];
          return (
            <button
              key={z}
              type="button"
              aria-pressed={filter === z}
              aria-label={t('cases_stat_show', { zone: zoneWord(z), n })}
              onClick={() => setFilter(filter === z ? 'all' : z)}
              className={cn('flex min-h-36 flex-col justify-between rounded-(--radius-card) p-4 md:min-h-40 md:p-5 text-left transition-[transform,box-shadow] duration-150 ease-out hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2', field, filter === z && 'ring-2 ring-foreground ring-offset-2 ring-offset-background')}
            >
              <Icon className={cn('size-8', iconColor)} aria-hidden="true" />
              <span className="flex flex-col">
                <span className="text-5xl font-semibold leading-none tracking-tighter tabular-nums md:text-6xl">{n}</span>
                <span className="mt-2 text-base font-semibold md:text-lg">{zoneWord(z)}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-5 md:grid-cols-12">
        <Card className="md:col-span-7 [--card-spacing:--spacing(5)]">
          <CardHeader className="gap-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                aria-label={t('cases_search_label')}
                placeholder={t('cases_search_label')}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="h-12 pl-12 text-base"
              />
            </div>
            <ToggleGroup type="single" value={filter} onValueChange={(v) => setFilter((v || 'all') as Filter)} aria-label={t('cases_filter_label')} variant="outline" className="flex-wrap justify-start">
              {([['all', t('cases_filter_all')], ['refer_now', zoneWord('refer_now')], ['unsure', zoneWord('unsure')], ['low_risk', zoneWord('low_risk')], ['none', t('cases_filter_none')]] as [Filter, string][]).map(([v, label]) => (
                <ToggleGroupItem key={v} value={v} className="h-12 px-4 text-sm">{label}</ToggleGroupItem>
              ))}
            </ToggleGroup>
          </CardHeader>
          <CardContent>
            {shown.length === 0 ? (
              <p className="py-10 text-center text-base text-muted-foreground">{t('cases_no_match_title')}</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('case_label')}</TableHead>
                    <TableHead className="hidden sm:table-cell">{t('case_time')}</TableHead>
                    <TableHead className="hidden sm:table-cell">{t('age_band')}</TableHead>
                    <TableHead className="text-right">{t('cases_col_result')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((r) => (
                    <TableRow key={r.code} data-state={active?.code === r.code ? 'selected' : undefined} className="h-14">
                      <TableCell>
                        <button type="button" onClick={() => setPick(r.code)} className={cn('min-h-12 rounded-lg px-1 text-base font-semibold tabular-nums', active?.code === r.code && 'underline underline-offset-4')} aria-label={t('case_title', { code: r.code })} aria-current={active?.code === r.code ? 'true' : undefined}>{r.code}</button>
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground sm:table-cell">{r.at}</TableCell>
                      <TableCell className="hidden text-muted-foreground sm:table-cell">{r.ageBand}</TableCell>
                      <TableCell className="text-right">{r.zone ? <ZoneMark zone={r.zone} /> : <span className="text-muted-foreground">{t('cases_filter_none')}</span>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {desktop && (
          <Card className="h-fit md:col-span-5 md:sticky md:top-6 [--card-spacing:--spacing(6)]">
            {active ? (
              <CardContent><Detail c={active} onDelete={() => remove(active.code)} /></CardContent>
            ) : (
              <CardHeader><CardTitle>{t('cases_pick_title')}</CardTitle><CardDescription>{t('cases_pick_body')}</CardDescription></CardHeader>
            )}
          </Card>
        )}
      </div>

      {!desktop && (
        <Sheet open={pick !== null} onOpenChange={(o) => !o && setPick(null)}>
          <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-(--radius-card) p-6">
            <SheetHeader className="p-0 text-left">
              <SheetTitle className="sr-only">{active ? t('case_title', { code: active.code }) : t('cases_pick_title')}</SheetTitle>
              <SheetDescription className="sr-only">{t('cases_pick_body')}</SheetDescription>
            </SheetHeader>
            {active && <Detail c={active} onDelete={() => remove(active.code)} />}
          </SheetContent>
        </Sheet>
      )}
    </Shell>
  );
}
