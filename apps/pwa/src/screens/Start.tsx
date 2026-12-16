// Start (E8-11): the first screen after sign-in. Two ways to begin with a patient, and what has
// happened on this phone. The screen is in src/redesign; this reads the saved cases and the draft.
import { useEffect, useState } from 'react';
import { listCases, countCases, type LocalCase } from '../lib/caseStore';
import { lastDays, zoneOf } from '../lib/caseView';
import { readDraft } from '../lib/dictation/draft';
import { StartScreen, type RecentCase } from '../redesign/StartScreen';

const when = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function Start({ online, clinician, modelReady = true, db = null }: { online: boolean; clinician: boolean; modelReady?: boolean; db?: IDBDatabase | null | 'unavailable' }) {
  const [cases, setCases] = useState<LocalCase[]>([]);
  const [total, setTotal] = useState(0);
  useEffect(() => {
    if (!db || db === 'unavailable') return;
    let live = true;
    void Promise.all([listCases(db, undefined, 100), countCases(db)]).then(([list, n]) => { if (live) { setCases(list); setTotal(n); } }, () => {});
    return () => { live = false; };
  }, [db]);
  const recent: RecentCase[] = cases.slice(0, 6).map((c) => ({ code: c.code, at: when.format(new Date(c.createdAt)), zone: zoneOf(c) }));
  return <StartScreen online={online} clinician={clinician} modelReady={modelReady} savedCases={total} week={lastDays(cases)} recent={recent} draft={Boolean(readDraft())} />;
}
