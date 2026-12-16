// Small shared pieces for the screens, on the "clinic bento" styles (Tailwind and shadcn).
// Kept as one place so a notice, an empty state or a sheet looks and behaves the same on every screen.
import { useEffect, useState, type ReactNode } from 'react';
import { CircleAlert, Info as InfoIcon, Minus, Plus, X, ArrowLeft } from 'lucide-react';
import { t } from '../strings';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Sheet as ShSheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { ZONE, zoneWord } from '../redesign/zones';
import type { NavId } from '../redesign/Shell';

export type Tab = NavId;

/** A plain top bar for the full-height working screens (dictation). Other screens use the page frames. */
export function TopBar({ title, onBack, close = false, big = false, right }: { title: ReactNode; onBack?: () => void; close?: boolean; big?: boolean; right?: ReactNode }) {
  return (
    <header className="bar">
      {onBack && (
        <button className="round" type="button" aria-label={close ? t('close') : t('back')} onClick={onBack}>
          {close ? <X size={20} aria-hidden="true" /> : <ArrowLeft size={20} aria-hidden="true" />}
        </button>
      )}
      <h1 className={big ? 'bar-big' : 'bar-title'}>{title}</h1>
      {right && <span className="right">{right}</span>}
    </header>
  );
}

/** Bottom action area; the reminder line sits above the main action on every result screen. */
export function Foot({ children, remind = true }: { children: ReactNode; remind?: boolean }) {
  return (
    <section className="foot" aria-label={t('actions_label')}>
      <div className="foot-in">
        {remind && <p className="remind">{t('reminder')}</p>}
        {children}
      </div>
    </section>
  );
}

/** A message in the page: info (neutral), warn (amber) or danger (red). Words carry the meaning, the icon repeats it. */
export function Notice({ tone = 'info', children, role }: { tone?: 'info' | 'warn' | 'danger'; children: ReactNode; role?: 'alert' | 'status' | 'note' }) {
  return (
    <Alert role={role} className={cn(tone === 'warn' && 'border-0 bg-zone-unsure text-zone-unsure-ink', tone === 'danger' && 'border-0 bg-zone-refer text-zone-refer-ink')}>
      {tone === 'info' ? <InfoIcon aria-hidden="true" /> : <CircleAlert aria-hidden="true" />}
      <AlertDescription className="text-current">{children}</AlertDescription>
    </Alert>
  );
}

/** A zone as a field: icon and words in the zone's own ink. */
export function ZoneRow({ zone, word, sub }: { zone: 'refer_now' | 'unsure' | 'low_risk'; word?: string; sub?: string }) {
  const { icon: Icon, field, iconColor } = ZONE[zone];
  return (
    <div className={cn('flex items-center gap-3 rounded-(--radius-tile) px-4 py-3.5', field)}>
      <Icon className={cn('size-6 shrink-0', iconColor)} aria-hidden="true" />
      <span>
        <span className="text-lg font-semibold tracking-tight">{word ?? zoneWord(zone)}</span>
        {sub && <span className="block text-sm">{sub}</span>}
      </span>
    </div>
  );
}

export function Facts({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <dl className="flex flex-col divide-y divide-border">
      {rows.map(([k, v], i) => (
        <div key={i} className="flex min-h-12 items-baseline justify-between gap-4 py-3 text-base">
          <dt className="min-w-0 text-muted-foreground">{k}</dt>
          <dd className="min-w-0 max-w-[60%] break-words text-right font-medium tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * A panel that rises from the bottom and closes with its close button, Escape, or a tap outside.
 * Focus moves into it when it opens and back to the opener when it closes (Radix handles both).
 * Not used where an inline control would do.
 */
export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  return (
    <ShSheet open onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent side="bottom" className="mx-auto max-h-[92dvh] max-w-xl overflow-y-auto rounded-t-(--radius-card) p-0">
        <SheetTitle className="sr-only">{label}</SheetTitle>
        <SheetDescription className="sr-only">{label}</SheetDescription>
        {children}
      </SheetContent>
    </ShSheet>
  );
}

/** Beds stepper: one bigger target per side, the count announced as it changes. */
export function Stepper({ value, max, onChange, label }: { value: number; max: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="stepper">
      <button className="round" type="button" aria-label={t('beds_less')} onClick={() => onChange(Math.max(0, value - 1))}><Minus size={22} aria-hidden="true" /></button>
      <p className="text-center">
        <b aria-live="polite" aria-label={label}>{value}</b>
        <span className="t-small block">{t('beds_free_of', { total: max })}</span>
      </p>
      <button className="round" type="button" aria-label={t('beds_more')} onClick={() => onChange(Math.min(max, value + 1))}><Plus size={22} aria-hidden="true" /></button>
    </div>
  );
}

/**
 * Empty or nothing-found state: a mark, one plain title, one line on what to do next, and at most
 * one action (an empty screen is an invitation to act, not a dead end).
 */
export function Empty({ icon, title, body, action, tone = 'calm', role }: {
  icon: ReactNode; title: string; body?: ReactNode; action?: ReactNode; tone?: 'calm' | 'problem'; role?: 'status' | 'alert';
}) {
  return (
    <div role={role} className={cn('flex flex-col items-center gap-2 rounded-(--radius-card) px-6 py-9 text-center', tone === 'problem' ? 'bg-zone-refer text-zone-refer-ink' : 'bg-muted')}>
      <span className="mb-1 grid size-16 place-items-center rounded-full bg-card" aria-hidden="true">{icon}</span>
      <p className="max-w-[30ch] text-lg font-semibold tracking-tight">{title}</p>
      {body && <p className="max-w-[36ch] text-base text-current/80">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** True on screens wide enough for list and detail side by side (1024px, Tailwind lg). */
export function useWide() {
  const q = '(min-width: 1024px)';
  const [wide, setWide] = useState(() => typeof matchMedia === 'function' && matchMedia(q).matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const m = matchMedia(q);
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}
