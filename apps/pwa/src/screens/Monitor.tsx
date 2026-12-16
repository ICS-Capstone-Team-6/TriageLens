// Monitoring page (Prosit 2 C4). Signed-in team only; reads results through Nana Yaw's RPCs.
// Numbers only: no images, names or patient IDs ever reach this page. The screen is in src/redesign;
// this loads the records and the reference, and hands the screen plain numbers.
import { useEffect, useMemo, useState } from 'react';
import { summarize, toCsv, type Reference } from '../lib/monitor';
import { loadInferences, type InferenceRow } from '../lib/records';
import { alerts } from '../lib/alerts';
import { loadReviewStats, type ReviewStats } from '../lib/review';
import { MonitorScreen, type MonitorRow } from '../redesign/MonitorScreen';

const when = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function Monitor({ onBack, rows: given }: { onBack: () => void; rows?: InferenceRow[] }) {
  const [rows, setRows] = useState<InferenceRow[] | null | 'loading'>(given ?? 'loading');
  const [ref, setRef] = useState<Reference | null>(null);
  const [review, setReview] = useState<ReviewStats | null>(null);

  useEffect(() => {
    if (!given) void loadInferences(100).then(setRows);
    if (!given) void loadReviewStats().then(setReview, () => {});
    fetch('/config/reference.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then(setRef).catch(() => setRef(null));
  }, []);

  const list = Array.isArray(rows) ? rows : [];
  const s = useMemo(() => summarize(list, ref), [rows, ref]);
  const crossed = alerts(Array.isArray(rows) ? s : null, review);
  const latest: MonitorRow[] = list.map((r) => {
    const passed = r.quality_scores.passed !== false;
    return { at: when.format(new Date(r.created_at)), passed, zone: passed && r.zone !== 'retake' ? r.zone : 'retake' };
  });

  function download() {
    if (!Array.isArray(rows)) return;
    const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `triagelens-records-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return <MonitorScreen s={s} review={review} crossed={crossed} rows={latest} onDownload={download} onBack={onBack} status={rows === 'loading' ? 'loading' : rows === null ? 'failed' : undefined} />;
}
