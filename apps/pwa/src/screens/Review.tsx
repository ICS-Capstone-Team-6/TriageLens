// Clinician review of one saved case (E10-01). A clinician or reviewer records the zone they
// would give; the app's result is never changed. Words and zones as on a result (TRD 7.3).
// Every review is kept, and the most urgent one is the headline (uncertainty moves toward refer).
import { useEffect, useState } from 'react';
import { addReview, type CaseReview, type LocalCase } from '../lib/caseStore';
import { currentUserId, REVIEW_NOTE_MAX, sendReview, type ReviewZone } from '../lib/review';
import { t, type StringKey } from '../strings';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { ZONE, zoneWord } from '../redesign/zones';
import { Notice, ZoneRow } from '../ui/kit';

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

  const big = 'h-16 w-full rounded-[20px] text-lg font-semibold';
  const card = 'flex flex-col gap-4 rounded-(--radius-card) bg-muted p-4';
  const title = 'text-xl font-bold tracking-tight';

  if (latest && !editing) {
    return (
      <section className={card} aria-label={t('review_title')}>
        <h2 className={title}>{t('review_title')}</h2>
        {raised ? (
          <>
            <ZoneRow zone={raised} word={zoneWord(raised)} />
            <p className="text-lg font-semibold">{t('review_follow')}</p>
          </>
        ) : (
          // Words only: a large Low risk banner here could be read as the app's result.
          <p className="text-lg font-semibold">{t(latest.zone === appZone ? 'review_agrees' : 'review_lower')}</p>
        )}
        <ul className="flex flex-col gap-2">
          {[...all].reverse().map((r) => (
            <li key={r.id} className="rounded-[18px] bg-card px-4 py-3 text-base">
              {t('review_entry', { zone: t(`zone_${r.zone}` as StringKey) })} {t(`review_state_${r.state}` as StringKey)}
              {r.note && <span className="mt-1 block whitespace-pre-wrap text-muted-foreground">{r.note}</span>}
            </li>
          ))}
        </ul>
        {allowed && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="button" variant="outline" className={cn(big, 'bg-card sm:flex-1')} onClick={() => setEditing(true)}>{t('review_change')}</Button>
            {unsent.length > 0 && <Button type="button" className={cn(big, 'sm:flex-1')} disabled={busy} onClick={() => void store(unsent)}>{t('review_send')}</Button>}
          </div>
        )}
        {failed && <Notice tone="danger" role="alert">{t('review_failed')}</Notice>}
      </section>
    );
  }
  if (!allowed) return null;

  return (
    <form className={card} aria-label={t('review_title')}
      onSubmit={(e) => { e.preventDefault(); if (zone) void store([{ id: crypto.randomUUID(), zone, note: note.trim(), at: new Date().toISOString(), state: 'unsent', by: me }]); }}>
      <fieldset className="m-0 grid gap-2 border-0 p-0">
        <legend className={cn(title, 'mb-1')}>{t('review_question')}</legend>
        <p className="text-base text-muted-foreground">{t('review_hint')}</p>
        {ZONES.map((z) => {
          const { icon: Icon, iconColor } = ZONE[z];
          return (
            <label key={z} className="flex min-h-18 cursor-pointer items-center gap-4 rounded-[20px] bg-card px-4 text-lg font-semibold ring-inset ring-primary has-checked:ring-3">
              <input type="radio" className="size-7 shrink-0 accent-(--primary)" name="review-zone" value={z} checked={zone === z} onChange={() => setZone(z)} />
              <Icon className={cn('size-7 shrink-0', iconColor)} aria-hidden="true" />
              {t(`zone_${z}` as StringKey)}
            </label>
          );
        })}
      </fieldset>
      <label className="flex flex-col gap-2 text-base font-semibold">
        {t('review_note')}
        <Textarea rows={3} maxLength={REVIEW_NOTE_MAX} value={note} className="min-h-24 resize-y rounded-[18px] bg-card p-4 text-lg font-normal" onChange={(e) => setNote(e.target.value)} />
        <span className="text-sm font-normal text-muted-foreground">{t('notes_hint')}</span>
      </label>
      <Button type="submit" className={big} disabled={!zone || busy}>{t('review_save')}</Button>
      {failed && <Notice tone="danger" role="alert">{t('review_failed')}</Notice>}
    </form>
  );
}
