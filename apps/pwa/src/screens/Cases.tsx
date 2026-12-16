// Saved cases on this phone (E8-06, FR-07): a list with search by case code, and one case
// with its result, versions and notes. Zones keep colour plus icon plus text (TRD 7.3);
// raw scores are never shown here. Phone: list, then the case in a bottom sheet.
// Laptop: list and case side by side, so a reviewer can walk down the list without losing their place.
// Delete is deliberate: keeping the case is the main button; deleting is the quieter one (H9, H30).
import { useEffect, useState } from 'react';
import { Camera, ChevronRight, CircleAlert, CircleDashed, Folder, Search, Trash2 } from 'lucide-react';
import { countCases, deleteCase, findByCode, getCase, listCases, NOTES_MAX, PAGE_SIZE, setNotes, type LocalCase } from '../lib/caseStore';
import { statusKey, unanswered, zoneOf } from '../lib/caseView';
import { symptomText } from './Flow';
import { raisedZone, Review } from './Review';
import { t, type StringKey } from '../strings';
import { Empty, Facts, Notice, Sheet, useWide } from '../ui/kit';
import { useStorageWarning } from '../lib/storage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import { Work } from '../redesign/Page';
import { ZONE, ZoneMark } from '../redesign/zones';

const when = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
const dayLabel = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/** Cases under Today, Yesterday or their date, keeping the newest-first order. */
function byDay(cases: LocalCase[]): [string, LocalCase[]][] {
  const today = new Date().toDateString();
  const yesterday = new Date(Date.now() - 86_400_000).toDateString();
  const groups = new Map<string, LocalCase[]>();
  for (const c of cases) {
    const d = new Date(c.createdAt);
    const label = d.toDateString() === today ? t('day_today') : d.toDateString() === yesterday ? t('day_yesterday') : dayLabel.format(d);
    groups.set(label, [...(groups.get(label) ?? []), c]);
  }
  return [...groups];
}

/** The zone's icon on its own colour; a dashed ring when there is no result to show. */
function RowIcon({ c }: { c: LocalCase }) {
  const z = raisedZone(zoneOf(c), c.reviews) ?? zoneOf(c);
  const Icon = z ? ZONE[z].icon : CircleDashed;
  return <span className={cn('grid size-12 shrink-0 place-items-center rounded-full', z ? ZONE[z].field : 'bg-muted text-muted-foreground')} aria-hidden="true"><Icon className="size-6" /></span>;
}
const whenLong = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

/** One row's state: the zone's icon and words in its ink (colour plus icon plus text), no pill. */
function RowState({ c }: { c: LocalCase }) {
  const z = zoneOf(c);
  // A reviewer who is more worried than the app must be seen from the list; a lower review
  // never replaces the app's result here.
  const up = raisedZone(z, c.reviews);
  if (up) return <ZoneMark zone={up} className="text-sm" />;
  if (z) return <ZoneMark zone={z} className="text-sm" />;
  return <span className="text-sm font-semibold text-muted-foreground">{t(`status_${statusKey(c)}` as StringKey)}</span>;
}

/** Confirm before a case leaves the phone. Keeping it is the main button: deleting is the quieter one. */
function DeleteDialog({ c, onKeep, onDelete, failed }: { c: LocalCase; onKeep: () => void; onDelete: () => void; failed: boolean }) {
  // Someone may still be waiting on this case, so say so before it goes (H9, H30): a reviewer
  // who was more worried than the app comes first, then a symptom question never answered
  // (never called Low risk, ADR-33), then a result above Low risk.
  const zone = zoneOf(c);
  const raised = raisedZone(zone, c.reviews);
  const warning = raised ? t('case_delete_reviewed', { zone: t(`zone_${raised}` as StringKey) })
    : unanswered(c) ? t('case_delete_unanswered')
    : zone && zone !== 'low_risk' ? t('case_delete_open', { zone: t(`zone_${zone}` as StringKey) })
    : null;
  // A review that never reached the server exists only on this phone.
  const unsent = c.reviews?.some((r) => r.state !== 'sent') ?? false;
  return (
    <AlertDialog open onOpenChange={(o) => { if (!o) onKeep(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('case_delete_title', { code: c.code })}</AlertDialogTitle>
          <AlertDialogDescription>{t('case_delete_body')}</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-col gap-3">
          {warning && <Notice tone="warn" role="note">{warning}</Notice>}
          {unsent && <Notice tone="warn" role="note">{t('case_delete_review')}</Notice>}
          {failed && <Notice tone="danger" role="alert">{t('case_delete_failed')}</Notice>}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel variant="default" size="lg" className="h-16" onClick={onKeep}>{t('case_delete_keep')}</AlertDialogCancel>
          <Button type="button" variant="outline" size="lg" className="h-16 text-zone-refer-ink" onClick={onDelete}>{t('case_delete_confirm')}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function CaseView({ db, id, allowed, onSaved, onDeleted }: { db: IDBDatabase; id: string; allowed: boolean; onSaved: (c: LocalCase) => void; onDeleted: (c: LocalCase) => void }) {
  const [c, setC] = useState<LocalCase | null | undefined>(undefined);
  const [asking, setAsking] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const [notes, setNotesText] = useState('');
  const [saved, setSaved] = useState<'idle' | 'ok' | 'failed'>('idle');

  useEffect(() => {
    let live = true;
    void getCase(db, id).then((found) => { if (live) { setC(found ?? null); setNotesText(found?.notes ?? ''); } });
    return () => { live = false; };
  }, [db, id]);

  if (c === undefined) return <p className="text-base text-muted-foreground" role="status">{t('cases_loading')}</p>;
  if (c === null) return <Empty tone="problem" role="alert" icon={<CircleAlert size={26} />} title={t('case_missing_title')} body={t('case_missing_body')} />;

  const z = zoneOf(c);
  const save = async () => {
    try { const next = await setNotes(db, c.id, notes); setC(next); onSaved(next); setSaved('ok'); } catch { setSaved('failed'); }
  };
  const remove = async () => {
    try { await deleteCase(db, c.id); onDeleted(c); } catch { setDeleteFailed(true); }
  };
  const review = z && <Review db={db} c={c} appZone={z} allowed={allowed} onSaved={(next) => { setC(next); onSaved(next); }} />;
  const raised = raisedZone(z, c.reviews);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="text-3xl font-semibold tabular-nums tracking-tight">{c.code}</p>
        <p className="mt-1 text-base tabular-nums text-muted-foreground">{whenLong.format(new Date(c.createdAt))}</p>
      </div>
      {raised && <Notice tone="danger" role="alert">{t('review_banner', { zone: t(`zone_${raised}` as StringKey) })}</Notice>}
      {z ? (
        <section className="flex flex-col gap-3" aria-label={t(`zone_${z}` as StringKey)}>
          <ZoneMark zone={z} className="text-2xl" />
          <p className="text-lg">{t(`message_${z}` as StringKey)}</p>
        </section>
      ) : (
        <section className="flex flex-col gap-2 rounded-(--radius-tile) bg-muted p-5">
          <h2 className="text-lg font-semibold tracking-tight">{t(`status_${statusKey(c)}` as StringKey)}</h2>
          <p className="text-base text-muted-foreground">{t(`case_no_result_${statusKey(c)}` as StringKey)}</p>
          {c.status === 'retake' && c.result?.quality.reason && <p className="text-base font-semibold">{t(`retake_title_${c.result.quality.reason}` as StringKey)}</p>}
        </section>
      )}
      <Facts rows={[
        [t('case_age'), c.ageBand],
        ...(c.status === 'result' && c.result?.symptoms !== undefined ? [[t('symptoms_row'), c.result.awaitingSymptoms ? t('symptoms_unanswered') : symptomText(c.result.symptoms)] as [string, string]] : []),
        ...(c.result ? [[t('case_quality'), t(c.result.quality.passed ? 'passed' : 'failed')] as [string, string]] : []),
      ]} />
      {review}
      <div className="flex flex-col gap-2">
        <label htmlFor="case-notes" className="text-base font-medium">{t('notes_label')}</label>
        <Textarea id="case-notes" rows={4} maxLength={NOTES_MAX} value={notes} className="min-h-28 text-base"
          onChange={(e) => { setNotesText(e.target.value); setSaved('idle'); }} aria-describedby="case-notes-hint" />
        <span className="text-sm text-muted-foreground" id="case-notes-hint">{t('notes_hint')}</span>
      </div>
      <Button type="button" variant="outline" className="h-16 w-full bg-white text-base md:w-fit md:px-8" disabled={notes === c.notes} onClick={() => void save()}>{t('notes_save')}</Button>
      {saved !== 'idle' && <p className="text-sm text-muted-foreground" role="status">{t(saved === 'ok' ? 'notes_saved' : 'notes_failed')}</p>}
      <Button type="button" variant="ghost" className="h-16 w-fit px-3 text-base text-zone-refer-ink" onClick={() => { setDeleteFailed(false); setAsking(true); }}><Trash2 data-icon="inline-start" />{t('case_delete')}</Button>
      {asking && <DeleteDialog c={c} failed={deleteFailed} onKeep={() => setAsking(false)} onDelete={() => void remove()} />}
      <p className="text-base font-semibold">{t('reminder')}</p>
      {c.result && (
        <details className="text-sm text-muted-foreground">
          <summary className="flex min-h-16 cursor-pointer items-center">{t('result_details')}</summary>
          <p className="break-words tabular-nums">{t('versions', { model: c.result.modelVersion, thresholds: c.result.thresholdsVersion, preprocess: c.result.preprocessVersion })}</p>
        </details>
      )}
    </div>
  );
}

export function Cases({ db, onScreen, reviewer = false }: { db: IDBDatabase | null | 'unavailable'; onScreen: () => void; reviewer?: boolean }) {
  const wide = useWide();
  const [query, setQuery] = useState('');
  const [cases, setCases] = useState<LocalCase[] | null>(null);
  const [total, setTotal] = useState(0);
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const storage = useStorageWarning();
  const [gone, setGone] = useState<string | null>(null);

  useEffect(() => {
    if (!db || db === 'unavailable') return;
    let live = true;
    const q = query.trim();
    void Promise.all([q ? findByCode(db, q) : listCases(db), countCases(db)]).then(([list, n]) => {
      if (!live) return;
      setCases(list); setTotal(n); setMore(!q && list.length === PAGE_SIZE);
    });
    return () => { live = false; };
  }, [db, query]);

  const older = async () => {
    if (!db || db === 'unavailable' || !cases?.length) return;
    const next = await listCases(db, cases[cases.length - 1].createdAt);
    setCases([...cases, ...next]); setMore(next.length === PAGE_SIZE);
  };
  const onSaved = (c: LocalCase) => setCases((l) => l?.map((x) => (x.id === c.id ? c : x)) ?? l);
  const onDeleted = (c: LocalCase) => {
    setCases((l) => l?.filter((x) => x.id !== c.id) ?? l);
    setTotal((n) => Math.max(0, n - 1));
    setOpen(null);
    setGone(c.code);
  };

  const q = query.trim();
  const ready = db && db !== 'unavailable' ? db : null;
  const list = db === 'unavailable' ? (
    <Empty tone="problem" role="alert" icon={<CircleAlert size={26} />} title={t('cases_unavailable_title')} body={t('cases_unavailable')} />
  ) : (
    <div className="flex flex-col gap-4">
      {gone && <Notice role="status">{t('case_deleted', { code: gone })}</Notice>}
      {storage && <Notice tone="warn" role="status">{t(storage === 'low' ? 'storage_low' : 'storage_not_kept')}</Notice>}
      {(total > 0 || q) && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input type="search" aria-label={t('cases_search_label')} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="TL-7K3MPQ"
            value={query} onChange={(e) => setQuery(e.target.value)} aria-describedby="case-search-hint" className="h-16 rounded-full border-0 bg-card pl-12 text-lg tabular-nums" />
          <span className="sr-only" id="case-search-hint">{t('cases_search_hint')}</span>
        </div>
      )}
      {cases === null ? (
        <p className="text-base text-muted-foreground" role="status">{t('cases_loading')}</p>
      ) : cases.length === 0 ? (
        q ? (
          <Empty icon={<Search size={26} />} title={t('cases_no_match_title')} body={t('cases_no_match', { q: q.toUpperCase() })}
            action={<Button type="button" variant="outline" className="h-16 bg-white text-base" onClick={() => setQuery('')}>{t('cases_clear')}</Button>} />
        ) : (
          <Empty icon={<Folder size={26} />} title={t('cases_empty_title')} body={t('cases_empty')}
            action={<Button type="button" className="h-16 text-base" onClick={onScreen}><Camera data-icon="inline-start" />{t('cases_start')}</Button>} />
        )
      ) : (
        <>
          {byDay(cases).map(([label, group]) => (
            <section key={label} className="flex flex-col gap-3">
              <h2 className="px-1 text-2xl font-bold tracking-tight">{label}</h2>
              <ul aria-label={t('cases_title')} className="flex flex-col divide-y divide-border overflow-hidden rounded-[24px] bg-card">
                {group.map((c) => (
                  <li key={c.id}>
                    <button type="button" className={cn('flex min-h-22 w-full items-center gap-3 px-4 py-3 text-left transition-colors active:bg-muted', open === c.id && wide && 'bg-muted')} aria-current={wide && open === c.id ? true : undefined} onClick={() => { setGone(null); setOpen(c.id); }}>
                      <RowIcon c={c} />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="text-lg font-semibold tabular-nums tracking-tight">{c.code}</span><RowState c={c} /></span>
                        <span className="block text-[15px] tabular-nums text-muted-foreground">{when.format(new Date(c.createdAt))}, {c.ageBand}</span>
                      </span>
                      <ChevronRight className="size-6 shrink-0 text-muted-foreground" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {!q && <p className="px-1 text-[15px] text-muted-foreground">{t('storage_only_phone')}</p>}
          {more && <Button type="button" variant="outline" className="h-16 w-full bg-white text-base" onClick={() => void older()}>{t('cases_more')}</Button>}
        </>
      )}
    </div>
  );

  const code = cases?.find((c) => c.id === open)?.code ?? '';
  return (
    <Work id="cases-title" current="cases" title={t('cases_title')}
      aside={(cases?.length ?? 0) > 0 ? <Button type="button" onClick={onScreen} className="h-16 rounded-full px-6 text-base"><Camera data-icon="inline-start" />{t('cases_start')}</Button> : undefined}>
      {total > 0 && <p className="-mt-3 text-base font-medium text-muted-foreground" role="status">{total === 1 ? t('cases_count_one') : t('cases_count', { n: total })}</p>}
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-5">{list}</div>
        {wide && ready && (cases?.length ?? 0) > 0 && (
          <section className="self-start rounded-[24px] bg-card p-6 lg:col-span-7" aria-live="polite">
            {open ? <CaseView key={open} db={ready} id={open} allowed={reviewer} onSaved={onSaved} onDeleted={onDeleted} />
              : <Empty icon={<Folder size={26} />} title={t('cases_pick_title')} body={t('cases_pick_body')} />}
          </section>
        )}
      </div>
      {!wide && open && ready && (
        <Sheet label={t('case_title', { code })} onClose={() => setOpen(null)}>
          <div className="p-6 pt-10"><CaseView db={ready} id={open} allowed={reviewer} onSaved={onSaved} onDeleted={onDeleted} /></div>
        </Sheet>
      )}
    </Work>
  );
}
