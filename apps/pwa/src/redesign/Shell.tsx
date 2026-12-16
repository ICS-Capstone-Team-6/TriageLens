// App shell. One navigation, two forms: a floating obsidian dock at the bottom on a phone (thumb
// reach), a pill bar at the top from tablet width up (pointer reach). Same items, same order.
// The caller passes the tabs that apply (referrals and map need the backend, the facility page is
// for admins), a sign out action, and an optional banner (the ambulance alert, the demo bar).
import { useEffect, useRef } from 'react';
import { Activity, ArrowLeft, Building2, FolderOpen, Info, LogOut, Map, ScanLine, Send, Settings, UserRound, WifiOff, type LucideIcon } from 'lucide-react';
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
                'flex min-h-16 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors',
                !on && labels !== 'always' && 'px-3.5',
                on ? 'bg-white text-[#1c1c20]' : 'text-white/75 hover:text-white',
              )}
            >
              <Icon className="size-[18px]" aria-hidden="true" />
              <span className={cn('nav-label', !on && labels === 'active' && 'sr-only', !on && labels === 'lg' && 'sr-only lg:not-sr-only')}>{label}</span>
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
  /** Initials of the signed-in person, top right; they open the menu. */
  user?: string;
  /** Shows Back at the top left. */
  onBack?: (() => void) | null;
  backLabel?: string;
}

/** Shown only when there is no connection: a bar across the very top. */
export function OfflineBar() {
  return (
    <p role="status" className="sticky top-0 z-40 flex min-h-12 items-center justify-center gap-2 bg-[#b42f18] px-4 text-base font-semibold text-white">
      <WifiOff className="size-5" aria-hidden="true" />{t('offline_bar')}
    </p>
  );
}

/** Initials top right. A native disclosure, so it works by tap and keyboard with no script. */
export function Menu({ user, onSignOut }: { user?: string; onSignOut?: (() => void) | null }) {
  const box = useRef<HTMLDetailsElement>(null);
  const close = () => box.current?.removeAttribute('open');
  // A tap anywhere else closes it, as people expect of a menu.
  useEffect(() => {
    const outside = (e: Event) => { if (!box.current?.contains(e.target as Node)) close(); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, []);
  return (
    <details ref={box} className="relative justify-self-end text-foreground md:ml-auto"
      onClick={(e) => { if ((e.target as Element).closest('a')) close(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') { close(); box.current?.querySelector('summary')?.focus(); } }}>
      <summary aria-label={user ? t('menu_for', { u: user }) : t('menu_label')} className="grid size-16 cursor-pointer list-none place-items-center rounded-full bg-card text-lg font-bold [&::-webkit-details-marker]:hidden">
        {user || <UserRound className="size-7" aria-hidden="true" />}
      </summary>
      <div className="absolute right-0 top-18 z-40 flex w-64 flex-col gap-1 rounded-3xl bg-card p-2 shadow-float">
        <a href="#/settings" className="flex min-h-16 w-full items-center gap-3 rounded-2xl px-4 text-left text-lg font-semibold hover:bg-muted"><Settings className="size-6" aria-hidden="true" />{t('settings_link')}</a>
        <a href="#/about" className="flex min-h-16 w-full items-center gap-3 rounded-2xl px-4 text-left text-lg font-semibold hover:bg-muted"><Info className="size-6" aria-hidden="true" />{t('about_link')}</a>
        <a href="#/monitor" className="flex min-h-16 w-full items-center gap-3 rounded-2xl px-4 text-left text-lg font-semibold hover:bg-muted"><Activity className="size-6" aria-hidden="true" />{t('monitor_link')}</a>
        {onSignOut && <button type="button" onClick={onSignOut} className="flex min-h-16 w-full items-center gap-3 rounded-2xl px-4 text-left text-lg font-semibold hover:bg-muted"><LogOut className="size-6" aria-hidden="true" />{t('sign_out')}</button>}
      </div>
    </details>
  );
}

export function Shell({ current, tabs: tabsProp, online, focus = false, onSignOut: signOutProp, banner: bannerProp, user: userProp, onBack, backLabel, children }: ShellProps) {
  const ctx = useShellContext();
  const tabs = tabsProp ?? ctx.tabs;
  const onSignOut = signOutProp === undefined ? ctx.onSignOut : signOutProp;
  const banner = bannerProp ?? ctx.banner;
  const user = userProp ?? ctx.user;
  const live = useOnline();
  const on = online ?? live;
  return (
    <div className="min-h-dvh bg-background text-foreground">
      {!on && <OfflineBar />}
      {banner}
      <header className="topbar mx-auto grid w-full max-w-6xl grid-cols-[4rem_1fr_4rem] items-center gap-3 px-4 pt-3 md:flex md:px-8 md:pt-6">
        {onBack ? (
          <button type="button" onClick={onBack} className="flex size-16 items-center justify-center rounded-full bg-card transition-transform active:scale-95">
            <ArrowLeft className="size-7" aria-hidden="true" /><span className="sr-only">{backLabel ?? t('back')}</span>
          </button>
        ) : <span className="size-16 md:hidden" />}
        <a href="#/" className="flex min-h-16 items-center justify-center gap-2.5 text-lg font-semibold tracking-tight">
          <span className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground" aria-hidden="true"><ScanLine className="size-5" /></span>
          {t('app_name')}
        </a>
        {!focus && (
          <nav aria-label={t('nav_label')} className="ml-4 hidden rounded-full bg-primary p-1.5 shadow-float md:block">
            <NavLinks current={current} tabs={tabs} labels="lg" />
          </nav>
        )}
        {focus ? (
          <span className="grid size-16 place-items-center justify-self-end rounded-full bg-card text-lg font-bold md:ml-auto" aria-hidden="true">{user || <UserRound className="size-7" />}</span>
        ) : <Menu user={user} onSignOut={onSignOut} />}
      </header>
      <main className={cn('mx-auto w-full max-w-6xl px-4 pt-5 md:px-8 md:pb-16 md:pt-8', focus ? 'pb-10' : 'pb-32')}>{children}</main>
      {!focus && (
        <nav aria-label={t('nav_label')} className="dock fixed inset-x-0 bottom-4 z-30 mx-auto flex w-fit max-w-[calc(100vw-1.5rem)] rounded-full bg-primary p-1.5 shadow-float md:hidden">
          <NavLinks current={current} tabs={tabs} labels="active" />
        </nav>
      )}
    </div>
  );
}
