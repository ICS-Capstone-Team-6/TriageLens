// Monitoring page (Prosit 2 C4). Signed-in team only; reads results through Nana Yaw's RPCs.
// Numbers only: no images, names or patient IDs ever reach this page.
import { useEffect, useMemo, useState } from 'react';
import { modelTimeMs, summarize, toCsv, type DriftStat, type Reference } from '../lib/monitor';
import { loadInferences, type InferenceRow } from '../lib/records';
import { alerts } from '../lib/alerts';
import { loadReviewStats, type ReviewStats } from '../lib/review';
import { t, type StringKey } from '../strings';
import { Mark } from '../ui/icons';
import { SYMPTOMS } from '../lib/triage';

const fmt = (v: number | null, d = 2) => (v == null ? '–' : v.toFixed(d));

export function Monitor({ onBack, rows: given }: { onBack: () => void; rows?: InferenceRow[] }) {
  const [rows, setRows] = useState<InferenceRow[] | null | 'loading'>(given ?? 'loading');
  const [ref, setRef] = useState<Reference | null>(null);
  const [review, setReview] = useState<ReviewStats | null>(null);

  useEffect(() => {
    if (!given) void loadInferences(100).then(setRows);
    if (!given) void loadReviewStats().then(setReview, () => {});
    fetch('/config/reference.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then(setRef).catch(() => setRef(null));
  }, []);

  const s = useMemo(() => (Array.isArray(rows) ? summarize(rows, ref) : null), [rows, ref]);
  const max = s ? Math.max(1, ...s.scoreHist.map((v) => v / Math.max(1, s.total - s.qualityFailed)), ...(s.refHist ? s.refHist.map((v) => v / s.refHist!.reduce((a, b) => a + b, 0)) : [])) : 1;

  function download() {
    if (!Array.isArray(rows)) return;
    const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `triagelens-records-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const crossed = alerts(s, review);
  const scoredN = s ? s.total - s.qualityFailed : 0;
  const refN = s?.refHist ? s.refHist.reduce((a, b) => a + b, 0) : 0;

  return (
    <div className="page">
      <div className="wrap">
        <header className="page-head" style={{ alignItems: 'center' }}>
          <span className="brand"><Mark />{t('app_name')} {t('monitor_link').toLowerCase()}</span>
          <button className="link" type="button" onClick={onBack}>{t('back')}</button>
        </header>
        <div className="page-head">
          <h1 className="page-title">{t('monitor_title')}</h1>
          <button className="btn btn-primary" type="button" onClick={download} disabled={!s || !s.total} style={{ minHeight: 48, fontSize: 15 }}>{t('download_csv')}</button>
        </div>

        {rows === 'loading' && <p className="t-lead" role="status">{t('monitor_loading')}</p>}
        {rows === null && <p className="notice notice-danger" role="alert">{t('monitor_failed')}</p>}

        {crossed.length > 0 && (
          <section className="notice notice-danger" role="alert" aria-label={t('alerts_title')} style={{ flexDirection: 'column' }}>
            <h2>{t('alerts_title')}</h2>
            <ul>
              {crossed.map((a) => (
                <li key={a}><strong>{t(`alert_${a}` as StringKey)}</strong> {t(`alert_${a}_do` as StringKey)}</li>
              ))}
            </ul>
          </section>
        )}

        {review && (
          <section className="card">
            <h2>{t('review_counts_title')}</h2>
            <dl className="facts">
              <div><dt>{t('review_counts_reviewed')}</dt><dd>{review.reviewed}</dd></div>
              <div><dt>{t('review_counts_agreed')}</dt><dd>{review.reviewed ? `${review.agreed} (${Math.round((100 * review.agreed) / review.reviewed)}%)` : '–'}</dd></div>
              <div><dt>{t('review_counts_missed')}</dt><dd>{review.missed}</dd></div>
              <div><dt>{t('review_counts_own')}</dt><dd>{review.own_case}</dd></div>
            </dl>
          </section>
        )}

        {s && (
          <>
            <dl className="kpis">
              <div><dt>{t('kpi_screenings')}</dt><dd className="value num">{s.total}</dd><dd className="t-small">{t('kpi_screenings_note')}</dd></div>
              <div><dt>{t('kpi_quality')}</dt><dd className="value num">{s.total ? `${Math.round((100 * s.qualityFailed) / s.total)}%` : '–'}</dd><dd className="t-small">{t('kpi_quality_note')}</dd></div>
              <div><dt>{t('kpi_latency')}</dt><dd className="value num">{s.latencyP95 == null ? '–' : `${(s.latencyP95 / 1000).toFixed(1)} s`}</dd><dd className="t-small">{t('kpi_latency_note')}</dd></div>
              <div><dt>{t('kpi_mismatch')}</dt><dd className="value num">{s.mismatches}</dd><dd className="t-small">{t('kpi_mismatch_note')}</dd></div>
              <div><dt>{t('kpi_last')}</dt><dd className="value num">{s.last ? new Date(s.last).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '–'}</dd><dd className="t-small">{t('kpi_last_note')}</dd></div>
            </dl>

            <div className="grid2">
              <section className="card wide">
                <h2>{t('score_title')}</h2>
                {!s.refHist && <p className="t-small">{t('score_ref_pending')}</p>}
                <div className="hist" role="img" aria-label={t('score_title')}>
                  {s.scoreHist.map((v, i) => (
                    <div key={i}>
                      <span className="bar-live" style={{ height: `${(100 * (scoredN ? v / scoredN : 0)) / max}%` }} />
                      {s.refHist && <span className="bar-ref" style={{ height: `${(100 * (refN ? s.refHist[i] / refN : 0)) / max}%` }} />}
                    </div>
                  ))}
                </div>
                <div className="t-small num" style={{ display: 'flex', justifyContent: 'space-between' }}><span>0</span><span>1</span></div>
                <div className="legend">
                  <span><i className="swatch bar-live" />{t('score_live')}</span>
                  {s.refHist && <span><i className="swatch bar-ref" />{t('score_ref')}</span>}
                </div>
              </section>

              <section className="card">
                <h2>{t('drift_title')}</h2>
                {s.drift.every((d) => d.psi === null) && <p className="t-small">{t('drift_pending')}</p>}
                {s.drift.some((d) => d.psi === null) && s.drift.some((d) => d.psi !== null) && <p className="t-small">{t('drift_partial')}</p>}
                {s.drift.map((d) => (
                  <div key={d.stat} className="stack" style={{ gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15 }}>
                      <span>{t(`drift_${d.stat}` as StringKey)}</span>
                      <span className="num muted">{d.psi != null ? `PSI ${fmt(d.psi)}` : `median ${fmt(d.median, d.stat === 'width' ? 0 : 3)}`}</span>
                    </div>
                    {d.psi != null && (
                      <div className="track"><div className="fill" style={{ width: `${Math.min(100, (d.psi / 0.4) * 100)}%` }} /><div className="mark" /></div>
                    )}
                    <span className="t-small">{t(`drift_${d.stat}_why` as StringKey)}</span>
                  </div>
                ))}
                <span className="t-small">{t('drift_formula')}</span>
              </section>
            </div>

            <div className="grid2">
              <section className="card">
                <h2>{t('zone_mix_title')}</h2>
                <div className="mix" aria-hidden="true">
                  {(['refer_now', 'unsure', 'low_risk'] as const).map((z) => (
                    <div key={z} style={{ width: `${s.total ? (100 * s.zones[z]) / s.total : 0}%`, background: `var(--zone-${z === 'refer_now' ? 'refer' : z === 'unsure' ? 'unsure' : 'low'})` }} />
                  ))}
                </div>
                <dl className="mix-grid num">
                  <div><dt className="t-small">{t('zone_refer_now')}</dt><dd>{s.zones.refer_now}</dd></div>
                  <div><dt className="t-small">{t('zone_unsure')}</dt><dd>{s.zones.unsure}</dd></div>
                  <div><dt className="t-small">{t('zone_low_risk')}</dt><dd>{s.zones.low_risk}</dd></div>
                  <div><dt className="t-small">{t('no_result')}</dt><dd>{s.zones.retake}</dd></div>
                </dl>
                <span className="t-small">{t('zone_mix_note')}</span>
              </section>
              <section className="card">
                <h2>{t('versions_title')}</h2>
                <dl className="facts">
                  <div><dt>{t('v_model')}</dt><dd>{s.versions.model.join(', ') || '–'}</dd></div>
                  <div><dt>{t('v_thresholds')}</dt><dd>{s.versions.thresholds.join(', ') || '–'}</dd></div>
                  <div><dt>{t('v_preprocess')}</dt><dd>{s.versions.preprocess.join(', ') || '–'}</dd></div>
                  <div><dt>{t('v_build')}</dt><dd>{s.versions.build.join(', ') || '–'}</dd></div>
                </dl>
              </section>
            </div>

            <div className="grid2">
              <section className="card">
                <h2>{t('cond_title')}</h2>
                <dl className="facts num">
                  {(['tb', 'pneumonia'] as const).map((c) => {
                    const z = s.conditions[c];
                    const n = z.refer_now + z.unsure + z.low_risk;
                    return (
                      <div key={c}>
                        <dt>{t(`cond_${c}` as StringKey)}</dt>
                        <dd>{t('zone_refer_now')} {z.refer_now} · {t('zone_unsure')} {z.unsure}{n ? ` (${Math.round((100 * z.unsure) / n)}%)` : ''} · {t('zone_low_risk')} {z.low_risk}</dd>
                      </div>
                    );
                  })}
                </dl>
                <span className="t-small">{t('cond_note')}</span>
              </section>
              <section className="card">
                <h2>{t('sym_title')}</h2>
                <dl className="facts num">
                  <div><dt>{t('sym_answered')}</dt><dd>{s.symptoms.answered}</dd></div>
                  <div><dt>{t('sym_not_asked')}</dt><dd>{s.symptoms.notAsked}</dd></div>
                  <div><dt>{t('sym_any')}</dt><dd>{s.symptoms.anyTicked}</dd></div>
                  {SYMPTOMS.map((k) => <div key={k}><dt>{t(`symptom_${k}` as StringKey)}</dt><dd>{s.symptoms.ticked[k]}</dd></div>)}
                </dl>
                <span className="t-small">{t('sym_note')}</span>
              </section>
            </div>

            <section className="stack">
              <h2 style={{ fontSize: 20, fontWeight: 600 }}>{t('latest_title')}</h2>
              <div className="table-box">
                <table className="num">
                  <thead><tr>
                    {(['col_time', 'col_quality', 'col_zone'] as const).map((k) => <th key={k}>{t(k)}</th>)}
                    {(['col_bin', 'col_aspect', 'col_brightness', 'col_edges', 'col_time_ms'] as const).map((k) => <th key={k} className="right">{t(k)}</th>)}
                  </tr></thead>
                  <tbody>
                    {Array.isArray(rows) && rows.length === 0 && <tr><td colSpan={8} className="t-small" style={{ padding: '28px 8px' }}>{t('monitor_none')}</td></tr>}
                    {Array.isArray(rows) && rows.slice(0, 10).map((r) => {
                      const st = r.outputs.input_stats ?? {};
                      const p = r.outputs.tb_probability;
                      return (
                        <tr key={r.id}>
                          <td>{new Date(r.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                          <td>{r.quality_scores.passed ? t('passed') : `${t('failed')}: ${r.quality_scores.reason ?? ''}`}</td>
                          <td>{r.zone === 'retake' ? t('no_result') : t(`zone_${r.zone}` as StringKey)}</td>
                          <td className="right">{typeof p === 'number' ? `${(Math.min(9, Math.floor(p * 10)) / 10).toFixed(1)}–${(Math.min(9, Math.floor(p * 10)) / 10 + 0.1).toFixed(1)}` : '–'}</td>
                          <td className="right">{fmt(st.aspect_ratio ?? null, 3)}</td>
                          <td className="right">{fmt(st.mean_brightness ?? null, 0)}</td>
                          <td className="right">{fmt(st.edge_energy ?? null, 3)}</td>
                          <td className="right">{modelTimeMs(r) == null ? '–' : `${Math.round(modelTimeMs(r)!)} ms`}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

export type { DriftStat };
