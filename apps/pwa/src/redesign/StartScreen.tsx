// Start: the one main job first (New screening, one large button), then dictation, shortcuts, the
// latest results and the week. White cards on a soft grey page; colour marks the shortcuts, and
// zones keep their own colours with icon and words. Every number comes from this phone.
import { Building2, ChevronRight, FolderOpen, Map as MapIcon, Mic, ScanLine, Send, type LucideIcon } from 'lucide-react';
import { t } from '@/strings';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { Shell, type NavId } from './Shell';
import { useShellContext } from './ShellContext';
import { XrayScan, WeekBars, type Day } from './Viz';
import { ZoneMark, ZONE, type Zone } from './zones';

// Heights of the drawn voice, fixed so it never shifts between renders.
const WAVE = [35, 60, 90, 55, 75, 100, 65, 40, 80, 55, 30, 70, 45, 25];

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

const card = 'gap-0 rounded-[24px] p-0 text-base ring-0';
const press = 'transition-transform duration-150 ease-out active:scale-[0.98]';
const today = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

const Head = ({ children, more }: { children: React.ReactNode; more?: string }) => (
  <div className="flex items-end justify-between gap-3 px-1">
    <h2 className="text-2xl font-bold tracking-tight">{children}</h2>
    {more && <a href="#/cases" className="flex min-h-16 items-end pb-0.5 text-base font-semibold text-[#2446b8]">{more}</a>}
  </div>
);

export function StartScreen({ online, clinician, savedCases, week, recent, modelReady, draft = false }: StartProps) {
  const { tabs } = useShellContext();
  const has = (id: NavId) => !tabs || tabs.some((x) => x.id === id);
  const tiles = ([
    { id: 'referrals', href: '#/referrals', icon: Send, name: t('nav_referrals'), sub: '', tint: 'bg-[#dde6ff] text-[#1b2f7a]' },
    { id: 'cases', href: '#/cases', icon: FolderOpen, name: t('nav_cases'), sub: t('start_cases_saved', { n: savedCases }), tint: 'bg-[#ebddf7] text-[#4a2268]' },
    { id: 'map', href: '#/map', icon: MapIcon, name: t('nav_map'), sub: '', tint: 'bg-[#d5eeee] text-[#0f4a4c]' },
    { id: 'facility', href: '#/facility', icon: Building2, name: t('nav_facility'), sub: '', tint: 'bg-[#f4e8c8] text-[#553f05]' },
  ] as { id: NavId; href: string; icon: LucideIcon; name: string; sub: string; tint: string }[]).filter((x) => has(x.id));
  const todayCount = week[week.length - 1]?.n ?? 0;
  return (
    <Shell current="screen" online={online}>
      <div className="mb-4">
        <h1 className="text-[28px] font-bold leading-tight tracking-tighter md:text-5xl">{t('start_title')}</h1>
        <p className="mt-1 text-base font-medium text-muted-foreground">{today.format(new Date())}</p>
      </div>
      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-7">
          <Card className={cn(card, 'p-3')}>
            <div className="rounded-[16px] bg-primary px-4 py-3"><XrayScan className="mx-auto h-36 w-full max-w-xs md:h-48" /></div>
            <div className="px-3 pb-2 pt-4">
              <h2 className="text-2xl font-bold tracking-tight">{t('start_new')}</h2>
              <p className="mt-1 text-base text-muted-foreground">{t('start_new_sub')}</p>
              {!modelReady && <p role="status" className="mt-1 text-base font-semibold">{t('start_not_ready')}</p>}
              <Button asChild className="mt-4 h-18 w-full rounded-[20px] text-lg font-semibold">
                <a href="#/scan"><ScanLine data-icon="inline-start" />{t('start_scan')}</a>
              </Button>
            </div>
          </Card>

          <a href="#/consult" className={cn(press, 'flex min-h-28 items-center gap-4 rounded-[24px] bg-card p-4')}>
            <span className="grid size-16 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground" aria-hidden="true"><Mic className="size-8" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-xl font-bold tracking-tight">{t('start_dictate')}</span>
              <span className="my-1 flex h-6 items-center gap-1" aria-hidden="true">
                {WAVE.map((h, i) => <span key={i} className="wave-bar w-1.5 rounded-full bg-[#2446b8]" style={{ height: `${h}%`, animationDelay: `${(i % 7) * 110}ms` }} />)}
              </span>
              <span className="block text-[15px] text-muted-foreground">{draft ? t('start_dictate_draft') : t(online ? 'start_dictate_on' : 'start_dictate_off')}</span>
              {clinician && <span className="block text-[15px] text-muted-foreground">{t('start_ai')}</span>}
            </span>
            <ChevronRight className="size-6 shrink-0 text-muted-foreground" aria-hidden="true" />
          </a>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {tiles.map(({ id, href, icon: Icon, name, sub, tint }) => (
              <a key={id} href={href} className={cn(press, 'flex min-h-36 flex-col justify-between rounded-[24px] p-4', tint)}>
                <span className="grid size-12 place-items-center rounded-full bg-white/70" aria-hidden="true"><Icon className="size-6" /></span>
                <span><span className="block text-xl font-bold tracking-tight">{name}</span>{sub && <span className="block text-[15px] font-medium">{sub}</span>}</span>
              </a>
            ))}
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-5 lg:col-span-5">
          <Head more={t('start_see_all')}>{t('start_recent')}</Head>
          <Card className={cn(card, 'divide-y divide-border overflow-hidden')}>
            {recent.length === 0 && <p className="p-6 text-center text-base text-muted-foreground">{t('cases_empty')}</p>}
            {recent.map((r) => {
              const Icon = r.zone ? ZONE[r.zone].icon : ScanLine;
              return (
                <a key={r.code} href="#/cases" className="flex min-h-22 items-center gap-3 px-4 py-3 active:bg-muted">
                  <span className={cn('grid size-12 shrink-0 place-items-center rounded-full', r.zone ? ZONE[r.zone].field : 'bg-muted text-muted-foreground')} aria-hidden="true"><Icon className="size-6" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center justify-between gap-x-3">
                      <span className="text-lg font-semibold tabular-nums">{r.code}</span>
                      {r.zone ? <ZoneMark zone={r.zone} className="text-[15px]" /> : <span className="text-[15px] text-muted-foreground">{t('cases_filter_none')}</span>}
                    </span>
                    <span className="block text-[15px] text-muted-foreground">{r.at}</span>
                  </span>
                  <ChevronRight className="size-6 shrink-0 text-muted-foreground" aria-hidden="true" />
                </a>
              );
            })}
          </Card>

          <Head>{t('start_week_title')}</Head>
          <Card className={cn(card, 'p-5')}>
            <h3 className="text-lg font-semibold">{t('start_screenings')}</h3>
            <p className="text-[15px] text-muted-foreground">{t('start_last7')}</p>
            <div className="mt-2 grid grid-cols-[auto_1fr] items-end gap-6 text-[#2446b8]">
              <p className="pb-6"><span className="text-5xl font-bold tracking-tighter tabular-nums">{todayCount}</span><span className="block text-[15px] font-semibold">{t('start_today')}</span></p>
              <WeekBars days={week} caption={t('start_week')} />
            </div>
          </Card>
          <p className="px-1 text-[15px] text-muted-foreground">{t('prototype_note')} {t('reminder')}</p>
        </div>
      </div>
    </Shell>
  );
}
