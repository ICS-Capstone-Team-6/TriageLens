import { describe, expect, it } from 'vitest';
import type { Facility } from '../referral/match';
import { nearestWith } from './nearby';

const fac = (id: string, lat: number, services: string[]): Facility => ({
  id, name: `Fake ${id}`, district: 'D', region: 'R', lat, lng: -0.2, phone: '0300000000', openingHours: { always: true }, services, servicesConfirmedAt: null,
});
const here = { lat: 5.6, lng: -0.2 };
const now = new Date('2026-12-05T10:00:00Z');
const list = [fac('own', 5.6, ['oxygen', 'inpatient']), fac('far', 6.6, ['oxygen', 'inpatient']), fac('near', 5.7, ['oxygen', 'inpatient']), fac('half', 5.65, ['oxygen'])];

describe('nearestWith', () => {
  it('lists full matches nearest first and never the own facility', () => {
    const r = nearestWith(list, here, ['oxygen', 'inpatient'], 'own', now);
    expect(r.kind).toBe('found');
    if (r.kind === 'found') expect(r.options.map((o) => o.facility.id)).toEqual(['near', 'far']);
  });
  it('falls back to the facility with most of the services', () => {
    const r = nearestWith(list.slice(3), here, ['oxygen', 'inpatient'], 'own', now);
    expect(r).toMatchObject({ kind: 'partial', option: { facility: { id: 'half' }, missing: ['inpatient'] } });
  });
  it('says when there is nothing to look for or no location', () => {
    expect(nearestWith(list, here, [], 'own', now).kind).toBe('no_needs');
    expect(nearestWith(list, null, ['oxygen'], 'own', now).kind).toBe('no_location');
  });
  it('returns no option when nothing has any service', () => {
    expect(nearestWith([fac('x', 5.7, [])], here, ['oxygen'], null, now)).toEqual({ kind: 'partial', option: null });
  });
});
