// Page frames, after the sign in screen: a royal blue panel that carries the title, and a white sheet
// that rises over its lower edge and holds the content.
// - Split: panel left, sheet right from lg up (forms and short tasks: Retake, Symptoms, About).
// - Stack: a wide header band over a full-width sheet (lists, maps, tables: Cases, Referrals, Map).
// Jakob: every screen opens the same way. Common region: the title is always in the blue, the work is
// always on the white. A Back control sits in the panel when the screen has somewhere to go back to.
import { ArrowLeft, type LucideIcon } from 'lucide-react';
import { t } from '@/strings';
import { cn } from '@/lib/utils';
import { Shell, type ShellProps } from './Shell';

type Frame = Omit<ShellProps, 'children' | 'current'> & { current?: ShellProps['current'] };

interface PanelProps {
  id: string;
  title: React.ReactNode;
  lead?: React.ReactNode;
  icon?: LucideIcon;
  alert?: boolean;
  onBack?: () => void;
  backLabel?: string;
  /** Extra content in the panel, under the title (big numbers, actions). */
  panelExtra?: React.ReactNode;
}

function Back({ onBack, label }: { onBack: () => void; label?: string }) {
  return (
    <button type="button" onClick={onBack} className="mb-4 -ml-2 flex min-h-12 items-center gap-2 rounded-full px-3 text-base font-medium text-white/90 transition-colors hover:bg-white/10">
      <ArrowLeft className="size-5" aria-hidden="true" />{label ?? t('back')}
    </button>
  );
}

function Heading({ id, title, lead, icon: Icon, alert }: Pick<PanelProps, 'id' | 'title' | 'lead' | 'icon' | 'alert'>) {
  return (
    <>
      {Icon && <span className="rise mb-5 grid size-14 place-items-center rounded-full bg-white/15" aria-hidden="true"><Icon className="size-7" /></span>}
      <h1 id={id} role={alert ? 'alert' : undefined} className="rise text-balance text-4xl font-semibold leading-none tracking-tighter lg:text-5xl">{title}</h1>
      {lead && <p className="rise mt-3 max-w-md text-base text-white/85 md:text-lg" style={{ animationDelay: '60ms' }}>{lead}</p>}
    </>
  );
}

/** Blue panel plus the sheet that rises over it. Phone: stacked. Laptop: side by side. */
export function Split({ id, title, lead, icon, alert, onBack, backLabel, aside, panelExtra, sheetClass, stickyPanel, children, ...shell }: PanelProps & Frame & { aside?: React.ReactNode; sheetClass?: string; /** Keeps the panel in view while a long sheet scrolls (laptop). */ stickyPanel?: boolean; children: React.ReactNode }) {
  return (
    <Shell current={shell.current ?? null} {...shell}>
      <div className={cn('grid lg:grid-cols-12', stickyPanel ? 'lg:items-start' : 'lg:items-stretch')}>
        <section aria-labelledby={id} className={cn('relative overflow-hidden rounded-(--radius-card) bg-brand px-6 pb-14 pt-6 text-brand-ink lg:col-span-5 lg:flex lg:flex-col lg:justify-between lg:p-10 lg:pb-12', stickyPanel && 'lg:sticky lg:top-6')}>
          <div>
            {onBack && <Back onBack={onBack} label={backLabel} />}
            <div className={cn(!onBack && 'pt-2')}><Heading id={id} title={title} lead={lead} icon={icon} alert={alert} /></div>
            {panelExtra}
          </div>
          {aside && <div className="mt-6 hidden lg:block">{aside}</div>}
        </section>
        <section className={cn('relative -mt-8 flex flex-col gap-6 rounded-(--radius-card) bg-card p-6 lg:col-span-7 lg:-ml-6 lg:mt-0 lg:justify-center lg:p-10', sheetClass)}>{children}</section>
      </div>
    </Shell>
  );
}

/** Header band across the top, content sheet over its lower edge. For lists, maps and tables. */
export function Stack({ id, title, lead, icon, alert, onBack, backLabel, panelExtra, sheetClass, children, ...shell }: PanelProps & Frame & { sheetClass?: string; children: React.ReactNode }) {
  return (
    <Shell current={shell.current ?? null} {...shell}>
      <section aria-labelledby={id} className="relative overflow-hidden rounded-(--radius-card) bg-brand px-6 pb-16 pt-6 text-brand-ink md:px-10 md:pb-20 md:pt-8">
        {onBack && <Back onBack={onBack} label={backLabel} />}
        <div className={cn('flex flex-col gap-6 md:flex-row md:items-end md:justify-between', !onBack && 'pt-2')}>
          <div className="min-w-0"><Heading id={id} title={title} lead={lead} icon={icon} alert={alert} /></div>
          {panelExtra && <div className="md:shrink-0">{panelExtra}</div>}
        </div>
      </section>
      <section className={cn('relative -mt-8 flex flex-col gap-6 rounded-(--radius-card) bg-card p-5 md:-mt-10 md:p-8', sheetClass)}>{children}</section>
    </Shell>
  );
}
