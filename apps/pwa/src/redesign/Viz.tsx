// Drawn pieces that give the screens something to look at: a chest X-ray viewfinder and a
// seven-day activity chart. Line art only, no patient images, and nothing here states a result.
import { cn } from '@/lib/utils';

/** Generic chest line art in a viewfinder, with a slow scan line. Decorative. */
export function XrayScan({ className }: { className?: string }) {
  const ribs = [0, 1, 2, 3, 4, 5];
  return (
    <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false" className={cn('pointer-events-none', className)}>
      <g fill="none" stroke="#9fb4ff" strokeLinecap="round">
        <path d="M200 40 V270" strokeWidth="3" opacity="0.55" />
        {ribs.map((i) => (
          <g key={i} strokeWidth="3" opacity={0.5 - i * 0.04}>
            <path d={`M200 ${78 + i * 26} C 160 ${66 + i * 26}, 118 ${78 + i * 26}, 96 ${112 + i * 26}`} />
            <path d={`M200 ${78 + i * 26} C 240 ${66 + i * 26}, 282 ${78 + i * 26}, 304 ${112 + i * 26}`} />
          </g>
        ))}
        <path d="M188 70 C 150 74, 112 112, 108 190 C 106 232, 150 250, 188 238 Z" strokeWidth="2" opacity="0.9" />
        <path d="M212 70 C 250 74, 288 112, 292 190 C 294 232, 250 250, 212 238 Z" strokeWidth="2" opacity="0.9" />
        <path d="M150 64 C 176 46, 224 46, 250 64" strokeWidth="3" opacity="0.5" />
      </g>
      <g fill="none" stroke="#ffffff" strokeWidth="4" strokeLinecap="round">
        <path d="M44 74 V44 H74" /><path d="M356 74 V44 H326" /><path d="M44 226 V256 H74" /><path d="M356 226 V256 H326" />
      </g>
      <rect className="scan-line" x="52" y="44" width="296" height="3" rx="1.5" fill="#9fb4ff" />
    </svg>
  );
}

export interface Day { label: string; n: number }

/** Seven small bars, today solid and earlier days hatched. Colour comes from the parent text colour. */
export function WeekBars({ days, caption, className }: { days: Day[]; caption: string; className?: string }) {
  const max = Math.max(1, ...days.map((d) => d.n));
  return (
    <figure className={cn('flex flex-col gap-2', className)}>
      <div role="img" aria-label={`${caption}: ${days.map((d) => `${d.label} ${d.n}`).join(', ')}`} className="flex h-24 items-end gap-2">
        {days.map((d, i) => {
          const today = i === days.length - 1;
          return (
            <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1" aria-hidden="true">
              <span className={cn('text-sm tabular-nums', today ? 'font-semibold' : 'opacity-0')}>{d.n}</span>
              <span
                className={cn('w-full max-w-10 rounded-full', today ? 'bg-current' : d.n ? 'hatch' : 'bg-current opacity-25')}
                style={{ height: d.n ? `${Math.max(14, (d.n / max) * 70)}%` : '6px' }}
              />
            </div>
          );
        })}
      </div>
      <div className="flex gap-2 text-sm font-medium opacity-80" aria-hidden="true">
        {days.map((d, i) => <span key={i} className="flex-1 text-center">{d.label}</span>)}
      </div>
      <figcaption className="sr-only">{caption}</figcaption>
    </figure>
  );
}
