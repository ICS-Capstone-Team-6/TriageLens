// Zone words, icons and colours for the redesign. Colour is never the only signal (TRD 7.3, H8):
// every zone is an icon plus words, and the words use the zone's dark ink (at least 7:1).
import { ArrowDown, CircleHelp, TriangleAlert, type LucideIcon } from 'lucide-react';
import { t, type StringKey } from '@/strings';
import { cn } from '@/lib/utils';

export type Zone = 'refer_now' | 'unsure' | 'low_risk';

export const ZONE: Record<Zone, { icon: LucideIcon; field: string; ink: string; iconColor: string }> = {
  refer_now: { icon: TriangleAlert, field: 'bg-zone-refer text-zone-refer-ink', ink: 'text-zone-refer-ink', iconColor: 'text-zone-refer-icon' },
  unsure: { icon: CircleHelp, field: 'bg-zone-unsure text-zone-unsure-ink', ink: 'text-zone-unsure-ink', iconColor: 'text-zone-unsure-icon' },
  low_risk: { icon: ArrowDown, field: 'bg-zone-low text-zone-low-ink', ink: 'text-zone-low-ink', iconColor: 'text-zone-low-icon' },
};

export const zoneWord = (z: Zone) => t(`zone_${z}` as StringKey);

/** A zone as icon plus words in its ink. No pill, no dot (design rule). */
export function ZoneMark({ zone, className }: { zone: Zone; className?: string }) {
  const { icon: Icon, ink, iconColor } = ZONE[zone];
  return (
    <span data-zone-mark={zone} className={cn('inline-flex items-center gap-2 font-semibold', ink, className)}>
      <Icon className={cn('size-[1.15em]', iconColor)} aria-hidden="true" />
      {zoneWord(zone)}
    </span>
  );
}
