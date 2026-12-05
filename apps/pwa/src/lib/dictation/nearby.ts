// Where to send someone after a dictated consult (E8-11, ADR-29). Pure and offline, like
// referral/match.ts: the nearest facilities that have every service the rules ask for,
// measured from the worker's own facility. Straight-line distance is an estimate (H17).
// Never the facility the person is already at.
import { distanceKm, isOpenAt, validPoint, type Facility, type Point } from '../referral/match';
import type { ServiceTag } from '../referral/rules';

export interface Nearby { facility: Facility; km: number; openNow: boolean | null; missing: ServiceTag[] }

export type Places =
  | { kind: 'no_needs' }
  | { kind: 'no_location' }
  | { kind: 'found'; options: Nearby[] }
  /** Nothing has every service: the nearest one with the most of them, so the worker can phone. */
  | { kind: 'partial'; option: Nearby | null };

export function nearestWith(facilities: Facility[], here: Point | null, needs: ServiceTag[], ownId: string | null, now: Date, top = 3): Places {
  if (!needs.length) return { kind: 'no_needs' };
  if (!validPoint(here)) return { kind: 'no_location' };
  const all = facilities
    .filter((f) => f.id !== ownId && validPoint(f))
    .map((f): Nearby => ({ facility: f, km: distanceKm(here, f), openNow: isOpenAt(f.openingHours, now), missing: needs.filter((n) => !f.services.includes(n)) }))
    .sort((a, b) => a.km - b.km || a.facility.name.localeCompare(b.facility.name));
  const full = all.filter((o) => o.missing.length === 0);
  if (full.length) return { kind: 'found', options: full.slice(0, top) };
  const partial = all.filter((o) => o.missing.length < needs.length).sort((a, b) => a.missing.length - b.missing.length || a.km - b.km);
  return { kind: 'partial', option: partial[0] ?? null };
}
