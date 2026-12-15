// Clinician review of one saved case (E10-01). A clinician or reviewer records the zone they
// would give; the app's result is never changed. Words and zones as on a result (TRD 7.3).
// Every review is kept, and the most urgent one is the headline (uncertainty moves toward refer).
import { useEffect, useState } from 'react';
import { addReview, type CaseReview, type LocalCase } from '../lib/caseStore';
import { currentUserId, REVIEW_NOTE_MAX, sendReview, type ReviewZone } from '../lib/review';
import { t, type StringKey } from '../strings';
import { ZoneRow } from '../ui/kit';

const ZONES: ReviewZone[] = ['refer_now', 'unsure', 'low_risk'];
const RANK: Record<ReviewZone, number> = { low_risk: 0, unsure: 1, refer_now: 2 };

/** The most urgent review, if it is more urgent than the app's zone. */
export function raisedZone(app: ReviewZone | null, reviews: CaseReview[] | undefined): ReviewZone | null {
  if (!app) return null;
  const top = (reviews ?? []).reduce<ReviewZone>((z, r) => (RANK[r.zone] > RANK[z] ? r.zone : z), app);
  return top === app ? null : top;
}

export function Review({ db, c, appZone, allowed, onSaved }: {
  db: IDBDatabase; c: LocalCase; appZone: ReviewZone; allowed: boolean; onSaved: (c: LocalCase) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [zone, setZone] = useState<ReviewZone | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [me, setMe] = useState<string | undefined>();
  useEffect(() => { void currentUserId().then(setMe); }, []);
  const all = c.reviews ?? [];
  const latest = all.length ? all[all.length - 1] : undefined;
  const raised = raisedZone(appZone, all);
  const unsent = all.filter((r) => r.state === 'unsent' && me !== undefined && r.by === me);

  async function store(reviews: CaseReview[]) {
    setBusy(true);
    setFailed(false);
    try {
      for (const review of reviews) {
        // On the phone first, so a dropped connection never loses it.
        onSaved(await addReview(db, c.id, review));
        const state = await sendReview({ id: review.id, caseId: c.id, zone: review.zone });
        onSaved(await addReview(db, c.id, { ...review, state }));
      }
      setEditing(false);
      setZone(null);
      setNote('');
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  if (latest && !editing) {
    return (
      <section className="cloud" aria-label={t('review_title')}>
        <h2 className="t-title">{t('review_title')}</h2>
        {raised ? (
          <>
            <ZoneRow zone={raised} word={t(`zone_${raised}` as StringKey)} />
            <p className="t-strong">{t('review_follow')}</p>
          </>
        ) : (
          // Words only: a large Low risk banner here could be read as the app's result.
          <p className="t-strong">{t(latest.zone === appZone ? 'review_agrees' : 'review_lower')}</p>
        )}
        <ul className="stack-tight" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {[...all].reverse().map((r) => (
            <li key={r.id} className="t-small">
              {t('review_entry', { zone: t(`zone_${r.zone}` as StringKey) })} {t(`review_state_${r.state}` as StringKey)}
              {r.note && <span style={{ display: 'block', whiteSpace: 'pre-wrap' }}>{r.note}</span>}
            </li>
          ))}
        </ul>
        {allowed && (
          <div className="row" style={{ gap: 16 }}>
            <button className="link" type="button" onClick={() => setEditing(true)}>{t('review_change')}</button>
            {unsent.length > 0 && <button className="link" type="button" disabled={busy} onClick={() => void store(unsent)}>{t('review_send')}</button>}
          </div>
        )}
        {failed && <p className="t-small" role="alert">{t('review_failed')}</p>}
      </section>
    );
  }
  if (!allowed) return null;

  return (
    <form className="stack-tight" aria-label={t('review_title')} style={{ gap: 12 }}
      onSubmit={(e) => { e.preventDefault(); if (zone) void store([{ id: crypto.randomUUID(), zone, note: note.trim(), at: new Date().toISOString(), state: 'unsent', by: me }]); }}>
      <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 8 }}>
        <legend className="t-title" style={{ marginBottom: 8 }}>{t('review_question')}</legend>
        <p className="t-small">{t('review_hint')}</p>
        {ZONES.map((z) => (
          <label key={z} className="choice">
            <input type="radio" name="review-zone" value={z} checked={zone === z} onChange={() => setZone(z)} />
            {t(`zone_${z}` as StringKey)}
          </label>
        ))}
      </fieldset>
      <label className="field">{t('review_note')}
        <textarea className="input" rows={3} maxLength={REVIEW_NOTE_MAX} value={note} style={{ padding: 14, minHeight: 88, resize: 'vertical' }}
          onChange={(e) => setNote(e.target.value)} />
        <span className="hint">{t('notes_hint')}</span>
      </label>
      <button className="btn btn-primary btn-full" type="submit" disabled={!zone || busy} style={{ maxWidth: 440 }}>{t('review_save')}</button>
      {failed && <p className="t-small" role="alert">{t('review_failed')}</p>}
    </form>
  );
}
