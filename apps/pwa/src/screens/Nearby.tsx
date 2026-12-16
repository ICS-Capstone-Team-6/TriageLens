// Nearest facilities that have the services a next step needs (E8-11, ADR-28 rules plus
// distance). Used by the phone's rules step and by the clinician's AI step. The facility
// is never chosen by the AI: the services filter the directory, distance sorts it, and a
// person picks. Works offline from the cached directory.
import { useEffect, useState } from 'react';
import { nearestWith, type Places } from '../lib/dictation/nearby';
import type { DirectoryCache } from '../lib/referral/api';
import type { ServiceTag } from '../lib/referral/rules';
import { isMadeUp } from '../lib/referral/madeUp';
import { t } from '../strings';

export interface NearbyDirectory { load(): Promise<DirectoryCache | null>; ownFacilityId(): Promise<string | null> }

export const km = (n: number) => (n < 10 ? n.toFixed(1) : String(Math.round(n)));

export function Nearby({ needs, directory }: { needs: ServiceTag[]; directory: NearbyDirectory }) {
  const [places, setPlaces] = useState<Places | 'loading' | 'no_directory'>('loading');
  const key = needs.join(',');
  useEffect(() => {
    if (!needs.length) return;
    let on = true;
    setPlaces('loading');
    void Promise.all([directory.load(), directory.ownFacilityId()]).then(([d, own]) => {
      if (!on) return;
      if (!d) return setPlaces('no_directory');
      const me = d.facilities.find((f) => f.id === own) ?? null;
      setPlaces(nearestWith(d.facilities, me, needs, own, new Date()));
    });
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, directory]);

  if (!needs.length) return null;
  const note = (text: string, role?: 'status') => <p className="rounded-[20px] bg-muted p-4 text-base font-medium" role={role}>{text}</p>;
  return (
    <div className="flex flex-col gap-2">
      {places === 'loading' && note(t('dx_places_loading'), 'status')}
      {places === 'no_directory' && note(t('dx_places_nodir'))}
      {typeof places === 'object' && places.kind === 'no_location' && note(t('dx_places_noloc'))}
      {typeof places === 'object' && places.kind === 'partial' && note(places.option ? t('dx_places_partial', { name: places.option.facility.name, km: km(places.option.km) }) : t('dx_places_none'))}
      {typeof places === 'object' && places.kind === 'found' && (
        <>
          <h3 className="text-lg font-bold tracking-tight">{t('dx_places')}</h3>
          {places.options.some((o) => isMadeUp(o.facility.name)) && <p className="rounded-[20px] bg-zone-unsure p-4 text-base font-semibold text-zone-unsure-ink">{t('made_up')}</p>}
          <ul className="place-list flex flex-col gap-2">
            {places.options.map((o) => (
              <li key={o.facility.id} className="flex min-h-18 items-center justify-between gap-3 rounded-[20px] bg-muted px-4 py-3">
                <span className="min-w-0">
                  <b className="block text-lg font-semibold leading-snug tracking-tight">{o.facility.name}</b>
                  <span className="block text-base text-muted-foreground">{o.facility.district}{o.openNow === null ? '' : ` · ${t(o.openNow ? 'dx_open' : 'dx_closed')}`}</span>
                </span>
                <span className="whitespace-nowrap text-2xl font-bold tabular-nums tracking-tight">{t('dx_km', { km: km(o.km) })}</span>
              </li>
            ))}
          </ul>
          <p className="text-base text-muted-foreground">{t('dx_straight')}</p>
        </>
      )}
    </div>
  );
}
