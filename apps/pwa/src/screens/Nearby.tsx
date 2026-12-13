// Nearest facilities that have the services a next step needs (E8-11, ADR-28 rules plus
// distance). Used by the phone's rules step and by the clinician's AI step. The facility
// is never chosen by the AI: the services filter the directory, distance sorts it, and a
// person picks. Works offline from the cached directory.
import { useEffect, useState } from 'react';
import { nearestWith, type Places } from '../lib/dictation/nearby';
import type { DirectoryCache } from '../lib/referral/api';
import type { ServiceTag } from '../lib/referral/rules';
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
  return (
    <div className="dx-places">
      {places === 'loading' && <p className="t-small" role="status">{t('dx_places_loading')}</p>}
      {places === 'no_directory' && <p className="t-small">{t('dx_places_nodir')}</p>}
      {typeof places === 'object' && places.kind === 'no_location' && <p className="t-small">{t('dx_places_noloc')}</p>}
      {typeof places === 'object' && places.kind === 'partial' && (
        <p className="t-small">{places.option ? t('dx_places_partial', { name: places.option.facility.name, km: km(places.option.km) }) : t('dx_places_none')}</p>
      )}
      {typeof places === 'object' && places.kind === 'found' && (
        <>
          <h3 className="kp-h">{t('dx_places')}</h3>
          <ul className="place-list">
            {places.options.map((o) => (
              <li key={o.facility.id}>
                <span><b>{o.facility.name}</b><span className="t-cap" style={{ display: 'block', color: 'inherit' }}>{o.facility.district}{o.openNow === null ? '' : ` · ${t(o.openNow ? 'dx_open' : 'dx_closed')}`}</span></span>
                <span className="place-km num">{t('dx_km', { km: km(o.km) })}</span>
              </li>
            ))}
          </ul>
          <p className="t-cap" style={{ color: 'inherit' }}>{t('dx_straight')}</p>
        </>
      )}
    </div>
  );
}
