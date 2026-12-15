// Saved cases on this phone (E8-06, FR-07): a list with search by case code, and one case
// with its result, versions and notes. Zones keep colour plus icon plus text (TRD 7.3);
// raw scores are never shown here. Phone: list, then the case on its own screen.
// Desktop: list and case side by side.
import { useEffect, useState } from 'react';
import { countCases, deleteCase, findByCode, getCase, listCases, NOTES_MAX, PAGE_SIZE, setNotes, type LocalCase } from '../lib/caseStore';
import { symptomText } from './Flow';
import { raisedZone, Review } from './Review';
import { t, type StringKey } from '../strings';
import { AlertCircle, Camera, Folder, Search, ZoneIcon } from '../ui/icons';
import { Empty, Facts, Sheet, TopBar, useWide, ZoneRow } from '../ui/kit';
import { useStorageWarning } from '../lib/storage';

const when = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const whenLong = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

// A Low risk whose symptom question was never answered is not a result yet (ADR-33): showing it
// could send the person home. Not sure and Refer now still show, since answering cannot lower them.
const unanswered = (c: LocalCase) => c.status === 'result' && c.result?.awaitingSymptoms === true && c.result.zone === 'low_risk';
const zoneOf = (c: LocalCase) => (c.status === 'result' && !unanswered(c) && c.result && c.result.zone !== 'retake' ? c.result.zone : null);
const statusKey = (c: LocalCase) => (unanswered(c) ? 'unanswered' : c.status === 'result' ? 'error' : c.status);

/** One row's state: the zone's icon and words in its ink (colour plus icon plus text), no pill. */
function RowState({ c }: { c: LocalCase }) {
  const z = zoneOf(c);
  // A reviewer who is more worried than the app must be seen from the list; a lower review
  // never replaces the app's result here.
  const up = raisedZone(z, c.reviews);
  if (up) {
    return <span className={`case-state case-${up}`}><ZoneIcon zone={up} size={16} />{t('review_row', { zone: t(`zone_${up}` as StringKey) })}</span>;
  }
  if (z) return <span className={`case-state case-${z}`}><ZoneIcon zone={z} size={16} />{t(`zone_${z}` as StringKey)}</span>;
  return <span className="case-state">{t(`status_${statusKey(c)}` as StringKey)}</span>;
}

/** Confirm before a case leaves the phone. Keeping it is the main button: deleting is the quieter one. */
function DeleteSheet({ c, onKeep, onDelete, failed }: { c: LocalCase; onKeep: () => void; onDelete: () => void; failed: boolean }) {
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
    <Sheet label={t('case_delete_title', { code: c.code })} onClose={onKeep}>
      <div className="body" style={{ gap: 16, paddingBottom: 24 }}>
        <h2 className="t-title">{t('case_delete_title', { code: c.code })}</h2>
        <p className="t-lead" style={{ color: 'var(--ink)' }}>{t('case_delete_body')}</p>
        {warning && <p className="notice notice-warn" role="note">{warning}</p>}
        {unsent && <p className="notice notice-warn" role="note">{t('case_delete_review')}</p>}
        {failed && <p className="notice notice-danger" role="alert">{t('case_delete_failed')}</p>}
        <button className="btn btn-primary btn-full" type="button" onClick={onKeep}>{t('case_delete_keep')}</button>
        <button className="btn btn-danger btn-full" type="button" onClick={onDelete}>{t('case_delete_confirm')}</button>
      </div>
    </Sheet>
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

  if (c === undefined) return <p className="t-small" role="status">{t('cases_loading')}</p>;
  if (c === null) return <Empty tone="problem" role="alert" icon={<AlertCircle size={26} />} title={t('case_missing_title')} body={t('case_missing_body')} />;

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
    <>
      <div className="stack-tight">
        <p className="code-xl">{c.code}</p>
        <p className="t-small num">{whenLong.format(new Date(c.createdAt))}</p>
      </div>
      {raised && <p className="notice notice-danger" role="alert">{t('review_banner', { zone: t(`zone_${raised}` as StringKey) })}</p>}
      {z ? (
        <section className="stack-tight" aria-label={t(`zone_${z}` as StringKey)}>
          <ZoneRow zone={z} word={t(`zone_${z}` as StringKey)} />
          <p className="t-lead" style={{ color: 'var(--ink)' }}>{t(`message_${z}` as StringKey)}</p>
        </section>
      ) : (
        <section className="cloud">
          <h2 className="t-title">{t(`status_${statusKey(c)}` as StringKey)}</h2>
          <p className="t-small">{t(`case_no_result_${statusKey(c)}` as StringKey)}</p>
          {c.status === 'retake' && c.result?.quality.reason && <p className="t-strong">{t(`retake_title_${c.result.quality.reason}` as StringKey)}</p>}
        </section>
      )}
      <Facts rows={[
        [t('case_age'), c.ageBand],
        ...(c.status === 'result' && c.result?.symptoms !== undefined ? [[t('symptoms_row'), c.result.awaitingSymptoms ? t('symptoms_unanswered') : symptomText(c.result.symptoms)] as [string, string]] : []),
        ...(c.result ? [[t('case_quality'), t(c.result.quality.passed ? 'passed' : 'failed')] as [string, string]] : []),
      ]} />
      {review}
      <label className="field">{t('notes_label')}
        <textarea className="input" rows={4} maxLength={NOTES_MAX} value={notes} style={{ padding: 14, minHeight: 112, resize: 'vertical' }}
          onChange={(e) => { setNotesText(e.target.value); setSaved('idle'); }} aria-describedby="case-notes-hint" />
        <span className="hint" id="case-notes-hint">{t('notes_hint')}</span>
      </label>
      <button className="btn btn-ghost btn-full" type="button" style={{ background: '#fff', maxWidth: 440 }} disabled={notes === c.notes} onClick={() => void save()}>{t('notes_save')}</button>
      {saved !== 'idle' && <p className="t-small" role="status">{t(saved === 'ok' ? 'notes_saved' : 'notes_failed')}</p>}
      <button className="link" type="button" style={{ alignSelf: 'flex-start', minHeight: 48 }} onClick={() => { setDeleteFailed(false); setAsking(true); }}>{t('case_delete')}</button>
      {asking && <DeleteSheet c={c} failed={deleteFailed} onKeep={() => setAsking(false)} onDelete={() => void remove()} />}
      <p className="remind" style={{ textAlign: 'left' }}>{t('reminder')}</p>
      {c.result && <p className="t-cap">{t('versions', { model: c.result.modelVersion, thresholds: c.result.thresholdsVersion, preprocess: c.result.preprocessVersion })}</p>}
    </>
  );
}

export function Cases({ db, onScreen, dock, reviewer = false }: { db: IDBDatabase | null | 'unavailable'; onScreen: () => void; dock?: React.ReactNode; reviewer?: boolean }) {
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

  // Phone: a chosen case takes the whole screen.
  if (open && !wide && db && db !== 'unavailable') {
    const code = cases?.find((c) => c.id === open)?.code ?? '';
    return (
      <main className="screen">
        <TopBar title={t('case_title', { code })} onBack={() => setOpen(null)} />
        <div className="body pane" style={{ gap: 20, paddingBottom: 48 }}><CaseView db={db} id={open} allowed={reviewer} onSaved={onSaved} onDeleted={onDeleted} /></div>
      </main>
    );
  }

  const q = query.trim();
  const list = db === 'unavailable' ? (
    <Empty tone="problem" role="alert" icon={<AlertCircle size={26} />} title={t('cases_unavailable_title')} body={t('cases_unavailable')} />
  ) : (
    <>
      {gone && <p className="notice notice-info" role="status">{t('case_deleted', { code: gone })}</p>}
      {storage && <p className="notice notice-warn" role="status">{t(storage === 'low' ? 'storage_low' : 'storage_not_kept')}</p>}
      {(total > 0 || q) && (
        <label className="search">
          <span className="sr">{t('cases_search_label')}</span>
          <Search size={18} color="#60606c" />
          <input className="input code" type="search" autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="TL-7K3MPQ"
            value={query} onChange={(e) => setQuery(e.target.value)} aria-describedby="case-search-hint" />
          <span className="sr" id="case-search-hint">{t('cases_search_hint')}</span>
        </label>
      )}
      {cases === null ? (
        <p className="t-small" role="status">{t('cases_loading')}</p>
      ) : cases.length === 0 ? (
        q ? (
          <Empty icon={<Search size={26} />} title={t('cases_no_match_title')} body={t('cases_no_match', { q: q.toUpperCase() })}
            action={<button className="btn btn-ghost" type="button" style={{ background: '#fff' }} onClick={() => setQuery('')}>{t('cases_clear')}</button>} />
        ) : (
          <Empty icon={<Folder size={26} />} title={t('cases_empty_title')} body={t('cases_empty')}
            action={<button className="btn btn-primary" type="button" onClick={onScreen}><Camera />{t('cases_start')}</button>} />
        )
      ) : (
        <>
          {!q && <p className="t-cap" role="status">{total === 1 ? t('cases_count_one') : t('cases_count', { n: total })}</p>}
          {!q && <p className="t-cap">{t('storage_only_phone')}</p>}
          <ul className="list" aria-label={t('cases_title')}>
            {cases.map((c) => (
              <li key={c.id}>
                <button className="item" type="button" aria-current={wide && open === c.id ? true : undefined} onClick={() => { setGone(null); setOpen(c.id); }}>
                  <span className="row"><span className="code">{c.code}</span><RowState c={c} /></span>
                  <span className="t-small num">{when.format(new Date(c.createdAt))}, {c.ageBand}</span>
                </button>
              </li>
            ))}
          </ul>
          {more && <button className="btn btn-ghost btn-full" type="button" style={{ background: '#fff' }} onClick={() => void older()}>{t('cases_more')}</button>}
        </>
      )}
    </>
  );

  return (
    <main className="screen">
      <TopBar title={t('cases_title')} big />
      <div className="body has-dock pane">
        <div className="split">
          <div className="split-list">{list}</div>
          {wide && db && db !== 'unavailable' && (cases?.length ?? 0) > 0 && (
            <section className="split-detail" aria-live="polite">
              {open ? <CaseView key={open} db={db} id={open} allowed={reviewer} onSaved={onSaved} onDeleted={onDeleted} />
                : <Empty icon={<Folder size={26} />} title={t('cases_pick_title')} body={t('cases_pick_body')} />}
            </section>
          )}
        </div>
      </div>
      {dock}
    </main>
  );
}
