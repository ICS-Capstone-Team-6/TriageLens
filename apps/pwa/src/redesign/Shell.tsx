// App shell. One navigation, two forms: a floating obsidian dock at the bottom on a phone (thumb
// reach), a pill bar at the top from tablet width up (pointer reach). Same items, same order.
// The caller passes the tabs that apply (referrals and map need the backend, the facility page is
// for admins), a sign out action, and an optional banner (the ambulance alert, the demo bar).
import { Building2, FolderOpen, LogOut, Map, ScanLine, Send, Wifi, WifiOff, type LucideIcon } from 'lucide-react';
import { t } from '@/strings';
import { cn } from '@/lib/utils';
import { useOnline } from '@/lib/useOnline';
import { useShellContext } from './ShellContext';

export type NavId = 'screen' | 'cases' | 'referrals' | 'map' | 'facility';
const ITEMS: { id: NavId; label: string; icon: LucideIcon; href: string }[] = [
  { id: 'screen', label: t('nav_screen'), icon: ScanLine, href: '#/' },
  { id: 'cases', label: t('nav_cases'), icon: FolderOpen, href: '#/cases' },
  { id: 'referrals', label: t('nav_referrals'), icon: Send, href: '#/referrals' },
  { id: 'map', label: t('nav_map'), icon: Map, href: '#/map' },
  { id: 'facility', label: t('nav_facility'), icon: Building2, href: '#/facility' },
];
export type NavTab = { id: NavId; href: string };

/** labels: inactive items show their words always, only from lg up, or never (icon only). */
function NavLinks({ current, tabs, className, labels = 'always' }: { current: NavId | null; tabs?: NavTab[]; className?: string; labels?: 'always' | 'lg' | 'active' }) {
  const items = tabs ? tabs.flatMap((x) => { const i = ITEMS.find((y) => y.id === x.id); return i ? [{ ...i, href: x.href }] : []; }) : ITEMS;
  return (
    <ul className={cn('flex items-center gap-1', className)}>
      {items.map(({ id, label, icon: Icon, href }) => {
        const on = id === current;
        return (
          <li key={id}>
            <a
              href={href}
              aria-current={on ? 'page' : undefined}
              className={cn(
                'flex min-h-12 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors',
                !on && labels !== 'always' && 'px-3.5',
                on ? 'bg-white text-[#1c1c20]' : 'text-white/75 hover:text-white',
              )}
            >
              <Icon className="size-[18px]" aria-hidden="true" />
              <span className={cn(!on && labels === 'active' && 'sr-only', !on && labels === 'lg' && 'sr-only lg:not-sr-only')}>{label}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

export interface ShellProps {
  /** The tab that is open; null on screens that are not a tab (About, Monitoring, Consult). */
  current: NavId | null;
  /** Tabs to show. Leave out to show all five (previews). */
  tabs?: NavTab[];
  /** Forces the connection chip; by default it follows the browser. */
  online?: boolean;
  /** Hides the navigation during a screening, so nothing pulls the worker away mid-task. */
  focus?: boolean;
  onSignOut?: (() => void) | null;
  /** Shown above the page (ambulance alert, demo bar). */
  banner?: React.ReactNode;
  children: React.ReactNode;
}

export function Shell({ current, tabs: tabsProp, online, focus = false, onSignOut: signOutProp, banner: bannerProp, children }: ShellProps) {
  const ctx = useShellContext();
  const tabs = tabsProp ?? ctx.tabs;
  const onSignOut = signOutProp === undefined ? ctx.onSignOut : signOutProp;
  const banner = bannerProp ?? ctx.banner;
  const live = useOnline();
  const on = online ?? live;
  return (
    <div className="min-h-dvh bg-background text-foreground">
      {banner}
      <header className="mx-auto flex w-full max-w-6xl items-center gap-4 px-4 pt-4 md:px-8 md:pt-6">
        <a href="#/" className="flex min-h-12 items-center gap-2.5 text-lg font-semibold tracking-tight">
          <span className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground" aria-hidden="true">
            <ScanLine className="size-5" />
          </span>
          {t('app_name')}
        </a>
        {!focus && (
          <nav aria-label={t('nav_label')} className="ml-4 hidden rounded-full bg-primary p-1.5 shadow-float md:block">
            <NavLinks current={current} tabs={tabs} labels="lg" />
          </nav>
        )}
        <div className="ml-auto flex items-center gap-2">
          <span role="status" className="flex min-h-11 items-center gap-2 rounded-full bg-card px-4 text-sm font-medium">
            {on ? <Wifi className="size-4" aria-hidden="true" /> : <WifiOff className="size-4" aria-hidden="true" />}
            {on ? t('online') : t('offline')}
          </span>
          {onSignOut && !focus && (
            <button type="button" onClick={onSignOut} aria-label={t('sign_out')} className="flex size-12 items-center justify-center gap-2 rounded-full bg-card text-sm font-medium transition-colors hover:bg-muted md:w-auto md:px-5">
              <LogOut className="size-[18px]" aria-hidden="true" /><span className="hidden md:inline">{t('sign_out')}</span>
            </button>
          )}
        </div>
      </header>
      <main className={cn('mx-auto w-full max-w-6xl px-4 pt-6 md:px-8 md:pb-16 md:pt-8', focus ? 'pb-56' : 'pb-32')}>{children}</main>
      {!focus && (
        <nav aria-label={t('nav_label')} className="fixed inset-x-0 bottom-4 z-30 mx-auto flex w-fit max-w-[calc(100vw-1.5rem)] rounded-full bg-primary p-1.5 shadow-float md:hidden">
          <NavLinks current={current} tabs={tabs} labels="active" />
        </nav>
      )}
    </div>
  );
}
