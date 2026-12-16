// Page frames for gloved hands in a high-stakes room: no colour bands or hero blocks. One large Back,
// one large title, then the work on white. Colour is kept for clinical zones only (Von Restorff).
// - Split: short tasks (Retake, Symptoms, About). Title beside the card on a laptop.
// - Stack: a title over one full-width card.
// - Work: a title over cards of its own (referrals, map, facility).
import { type LucideIcon } from 'lucide-react';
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

function Heading({ id, title, lead, icon: Icon, alert }: Pick<PanelProps, 'id' | 'title' | 'lead' | 'icon' | 'alert'>) {
  return (
    <>
      {Icon && <span className="rise mb-4 grid size-16 place-items-center rounded-full bg-card" aria-hidden="true"><Icon className="size-8" /></span>}
      <div role={alert ? 'alert' : undefined}><h1 id={id} className="rise text-balance text-[28px] font-bold leading-tight tracking-tighter md:text-5xl">{title}</h1></div>
      {lead && <p className="rise mt-3 max-w-md text-lg text-muted-foreground" style={{ animationDelay: '60ms' }}>{lead}</p>}
    </>
  );
}

/** Title, then the work. Laptop: title on the left, card on the right. */
export function Split({ id, title, lead, icon, alert, onBack, backLabel, aside, panelExtra, sheetClass, stickyPanel, children, ...shell }: PanelProps & Frame & { aside?: React.ReactNode; sheetClass?: string; /** Keeps the title in view while a long card scrolls (laptop). */ stickyPanel?: boolean; children: React.ReactNode }) {
  return (
    <Shell current={shell.current ?? null} {...shell} onBack={onBack} backLabel={backLabel}>
      <div className="grid gap-5 lg:grid-cols-12 lg:items-start lg:gap-8">
        <section aria-labelledby={id} className={cn('flex flex-col gap-4 lg:col-span-5', stickyPanel && 'lg:sticky lg:top-6')}>
          <div><Heading id={id} title={title} lead={lead} icon={icon} alert={alert} /></div>
          {panelExtra}
          {aside && <div className="hidden rounded-(--radius-card) bg-primary p-6 lg:block">{aside}</div>}
        </section>
        <section className={cn('flex flex-col gap-5 rounded-(--radius-card) bg-card p-5 lg:col-span-7 lg:p-8', sheetClass)}>{children}</section>
      </div>
    </Shell>
  );
}

/** Title over one full-width card. */
export function Stack({ id, title, lead, icon, alert, onBack, backLabel, panelExtra, sheetClass, children, ...shell }: PanelProps & Frame & { sheetClass?: string; children: React.ReactNode }) {
  return (
    <Shell current={shell.current ?? null} {...shell} onBack={onBack} backLabel={backLabel}>
      <section aria-labelledby={id} className="flex flex-col gap-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0"><Heading id={id} title={title} lead={lead} icon={icon} alert={alert} /></div>
          {panelExtra && <div className="md:shrink-0">{panelExtra}</div>}
        </div>
      </section>
      <section className={cn('mt-5 flex flex-col gap-5 rounded-(--radius-card) bg-card p-4 md:p-8', sheetClass)}>{children}</section>
    </Shell>
  );
}

/** Working screens (referrals, map, facility): a title over cards of its own. */
export function Work({ id, title, onBack, backLabel, aside, className, children, ...shell }: Pick<PanelProps, 'id' | 'title' | 'onBack' | 'backLabel'> & Frame & { aside?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <Shell current={shell.current ?? null} {...shell} onBack={onBack} backLabel={backLabel}>
      <div className="flex items-center gap-3">
        <h1 id={id} className="min-w-0 text-[28px] font-bold leading-tight tracking-tighter md:text-5xl">{title}</h1>
        {aside && <div className="ml-auto">{aside}</div>}
      </div>
      <div className={cn('mt-4 flex flex-col gap-5', className)}>{children}</div>
    </Shell>
  );
}
