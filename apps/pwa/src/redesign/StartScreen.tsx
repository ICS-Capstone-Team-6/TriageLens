// Start: two ways to begin with a patient, then what has happened on this phone. On a phone the cards
// stack (scan first, the thumb's job); from tablet width they sit in a bento grid so the screen
// uses its width. Lavender and lime hold neutral facts only; zones appear in the Recent list in
// their own colours with icon and words.
import { ArrowUpRight, CircleCheck, FolderOpen, Info, Mic, ScanLine } from 'lucide-react';
import { t } from '@/strings';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Shell } from './Shell';
import { XrayScan, WeekBars, type Day } from './Viz';
import { ZoneMark, ZONE, type Zone } from './zones';
import { cn } from '@/lib/utils';
import healthFair from './assets/health-fair.webp';

// Heights of the drawn voice, fixed so it never shifts between renders.
const WAVE = [28, 50, 78, 46, 92, 62, 36, 70, 100, 58, 30, 66, 42, 84, 50, 24, 60, 38, 74, 44];

export interface RecentCase { code: string; at: string; zone: Zone | null }
export interface StartProps {
  online: boolean;
  clinician: boolean;
  savedCases: number;
  week: Day[];
  recent: RecentCase[];
  modelReady: boolean;
  /** An unfinished dictation is kept on this phone. */
  draft?: boolean;
}

const lift = 'relative transition-transform duration-150 ease-out hover:-translate-y-0.5 active:scale-[0.99]';
const stretch = "after:absolute after:inset-0 after:content-['']";

export function StartScreen({ online, clinician, savedCases, week, recent, modelReady, draft = false }: StartProps) {
  return (
    <Shell current="screen" online={online}>
      <div className="grid gap-5 md:grid-cols-12">
        <div className="md:col-span-12">
          <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">{t('start_title')}</h1>
          <p className="mt-2 text-lg text-muted-foreground">{t('start_sub')}</p>
        </div>

        <Card className={cn(lift, 'min-h-96 bg-primary text-primary-foreground ring-0 md:col-span-7 [--card-spacing:--spacing(7)]')}>
          <XrayScan className="absolute inset-x-0 top-3 h-[58%] w-full md:h-[70%]" />
          <CardHeader className="relative">
            <span className="grid size-12 place-items-center rounded-full bg-brand text-brand-ink" aria-hidden="true"><ScanLine className="size-6" /></span>
          </CardHeader>
          <CardContent className="relative mt-auto flex items-end justify-between gap-4">
            <div>
              <CardTitle className="text-3xl font-semibold tracking-tight md:text-4xl">{t('start_scan')}</CardTitle>
              <CardDescription className="mt-2 max-w-xs text-base text-primary-foreground/75">{t('start_scan_sub')}</CardDescription>
            </div>
            <Button asChild size="icon-lg" className="size-14 shrink-0 bg-white text-[#1c1c20] hover:bg-white/90">
              <a href="#/scan" aria-label={t('start_scan')} className={cn('size-14', stretch)}><ArrowUpRight className="size-6" /></a>
            </Button>
          </CardContent>
        </Card>

        <Card className={cn(lift, 'bg-brand text-brand-ink ring-0 md:col-span-5 [--card-spacing:--spacing(7)]')}>
          <CardHeader>
            <CardDescription className="text-base text-brand-ink/80">{t('cases_title')}</CardDescription>
            <CardTitle className="text-7xl font-semibold leading-none tracking-tighter tabular-nums">{savedCases}</CardTitle>
          </CardHeader>
          <CardContent className="mt-auto"><WeekBars days={week} caption={t('start_week')} /></CardContent>
          <CardFooter className="justify-between">
            <span className="flex items-center gap-2 text-base font-medium"><FolderOpen className="size-5" aria-hidden="true" />{t('cases_link')}</span>
            <Button asChild size="icon-lg" className="size-12 bg-white text-[#1c1c20] hover:bg-white/90">
              <a href="#/cases" aria-label={t('cases_link')} className={cn('size-12', stretch)}><ArrowUpRight className="size-5" /></a>
            </Button>
          </CardFooter>
        </Card>

        <Card className="ring-1 ring-border md:col-span-7 md:row-span-2 [--card-spacing:--spacing(7)]">
          <CardHeader className="flex items-center justify-between gap-3">
            <CardTitle className="text-2xl font-semibold tracking-tight">{t('start_recent')}</CardTitle>
            <Button asChild variant="secondary" className="h-12 px-5 text-base"><a href="#/cases">{t('start_see_all')}</a></Button>
          </CardHeader>
          <CardContent>
            {recent.length === 0 ? <p className="py-8 text-center text-base text-muted-foreground">{t('cases_empty')}</p> : <ol className="relative flex flex-col">
              <span className="absolute bottom-7 left-6 top-7 w-px bg-border" aria-hidden="true" />
              {recent.map((r) => {
                const Icon = r.zone ? ZONE[r.zone].icon : ScanLine;
                return (
                  <li key={r.code}>
                    <a href="#/cases" className="relative flex min-h-16 items-center gap-4 rounded-xl px-0 py-2 transition-colors duration-150 hover:bg-muted">
                      <span className={cn('relative z-10 grid size-12 shrink-0 place-items-center rounded-full ring-4 ring-card', r.zone ? ZONE[r.zone].field : 'bg-muted text-muted-foreground')} aria-hidden="true">
                        <Icon className={cn('size-5', r.zone && ZONE[r.zone].iconColor)} />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-base font-semibold tabular-nums">{r.code}</span>
                        <span className="text-sm text-muted-foreground">{r.at}</span>
                      </span>
                      {r.zone ? <ZoneMark zone={r.zone} className="text-base" /> : <span className="text-base text-muted-foreground">{t('cases_filter_none')}</span>}
                    </a>
                  </li>
                );
              })}
            </ol>}
          </CardContent>
        </Card>

        <Card className={cn(lift, 'ring-1 ring-border md:col-span-5 [--card-spacing:--spacing(7)]')}>
          <CardHeader>
            <div className="flex h-14 items-center gap-1" aria-hidden="true">
              {WAVE.map((h, i) => <span key={i} className="wave-bar w-1.5 rounded-full bg-brand" style={{ height: `${h}%`, animationDelay: `${(i % 7) * 110}ms` }} />)}
            </div>
          </CardHeader>
          <CardContent className="flex items-end justify-between gap-4">
            <div>
              <CardTitle className="text-2xl font-semibold tracking-tight">{t('start_dictate')}</CardTitle>
              <CardDescription className="mt-2 max-w-sm text-base">{draft ? t('start_dictate_draft') : t(online ? 'start_dictate_on' : 'start_dictate_off')}</CardDescription>
              {clinician && <p className="mt-2 text-sm text-muted-foreground">{t('start_ai')}</p>}
            </div>
            <Button asChild size="icon-lg" variant="secondary" className="size-14 shrink-0">
              <a href="#/consult" aria-label={t('start_dictate')} className={cn('size-14', stretch)}><Mic className="size-6" /></a>
            </Button>
          </CardContent>
        </Card>

        <Card className="relative min-h-80 overflow-hidden bg-muted ring-0 md:col-span-5">
          <img src={healthFair} width={900} height={599} alt={t('photo_alt_health_fair')} loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" />
          <div className="relative mt-auto p-4">
            <div className="rounded-xl bg-lime p-4 text-lime-ink">
              <p className="flex items-center gap-2 text-lg font-semibold tracking-tight"><CircleCheck className="size-6 shrink-0" aria-hidden="true" />{t(modelReady ? 'start_ready' : 'start_not_ready')}</p>
              <p className="mt-1 text-sm text-lime-ink/85">{t('prototype_note')}</p>
            </div>
          </div>
        </Card>

        <a href="#/about" className="flex min-h-12 w-fit items-center gap-2 rounded-full px-2 text-base font-medium underline underline-offset-4 md:col-span-12"><Info className="size-5" aria-hidden="true" />{t('about_link')}</a>
      </div>
    </Shell>
  );
}
