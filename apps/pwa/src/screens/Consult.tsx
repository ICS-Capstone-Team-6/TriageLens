// Dictated consult (E8-11, ADR-29). The worker talks with the patient; the words appear as
// they are heard and the key points (person, complaint, symptoms, vital signs, history,
// medicines, allergies) fill in beside them. Then they check the notes, see the next step
// from the versioned rules with the nearest facilities that have the services, and a
// clinician can ask MedGemma for suggestions (ConsultAi.tsx). When online, MedGemma also reads
// the transcript once for key points the word list missed (ADR-30); offline, the list is all.
// Nothing here is stored: no audio ever, and the text lives in memory only. Leaving the screen
// (for example to scan the person's X-ray) keeps it in memory for 2 hours (draft.ts), so it
// comes back on return; clearing the consult drops it.
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { holdActive } from '../lib/idle';
import { extract, GROUPS, plausible, type Finding, type Group } from '../lib/dictation/extract';
import { DICTATION_RULES, flagsFor, nextStep, RULES_STATE, type Level, type NextStep } from '../lib/dictation/rules';
import { asr, ASR_DOWNLOAD_MB, MoonshineEngine, WebSpeechEngine, webSpeechAvailable, type Engine, type EngineEvents, type EngineId, type SpeechError } from '../lib/dictation/speech';
import type { AiPoint, ConsultDeps } from '../lib/dictation/consult';
import { mergeAiPoints } from '../lib/dictation/aiPoints';
import { clearDraft, keepDraft, readDraft } from '../lib/dictation/draft';
import type { DirectoryCache } from '../lib/referral/api';
import type { ServiceTag } from '../lib/referral/rules';
import { t, type StringKey } from '../strings';
import { Close, Copy, Info, Keyboard, Mic, Pause, ZoneIcon } from '../ui/icons';
import { Foot, Notice, Sheet, TopBar } from '../ui/kit';
import { useOnline } from './Home';
import { ConsultAi } from './ConsultAi';
import { Nearby } from './Nearby';
import { aiKeyPointsOn, consultAiOn } from '../lib/dictation/flags';

export interface ConsultProps {
  deps: ConsultDeps;
  directory: { load: () => Promise<DirectoryCache | null>; ownFacilityId: () => Promise<string | null> };
  onLeave: () => void;
  /** Opens the scan; the notes stay in memory for when the worker comes back. */
  onScan?: () => void;
  /** Tests pass their own engines; the app uses the real ones. */
  makeEngine?: (id: EngineId, ev: EngineEvents) => Engine;
}

type Phase = 'setup' | 'live' | 'review';
const GROUP_KEY: Record<Group, StringKey> = { bio: 'dx_g_bio', complaint: 'dx_g_complaint', symptom: 'dx_g_symptom', vital: 'dx_g_vital', history: 'dx_g_history', medicine: 'dx_g_medicine', allergy: 'dx_g_allergy' };
const ERR: Record<SpeechError, StringKey> = {
  mic_denied: 'dx_err_mic_denied', mic_missing: 'dx_err_mic_missing', network: 'dx_err_network',
  model_unreachable: 'dx_err_model', model_load: 'dx_err_model', model_checksum: 'dx_err_checksum', engine: 'dx_err_engine',
};
const realEngine = (id: EngineId, ev: EngineEvents): Engine => (id === 'web-speech' ? new WebSpeechEngine(ev) : new MoonshineEngine(ev));
const svc = (s: ServiceTag) => t(`service_${s}` as StringKey);
const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/** Colour of a heard vital: green when captured, the flag's amber or red when a rule trips,
 *  so a dangerous reading is never shown in reassuring green (H1, H8). */
const vitalTone = (f: Finding, levels: Map<string, Level>) => (f.group !== 'vital' ? '' : levels.get(f.id) === 'red' ? 'vital red' : levels.get(f.id) === 'watch' ? 'vital watch' : 'vital');

/** The transcript with each heard finding marked (vital signs in colour); the words still being heard in grey. */
function Marked({ text, draftFrom, findings, levels }: { text: string; draftFrom: number; findings: Finding[]; levels: Map<string, Level> }) {
  const cuts = new Set([0, text.length, draftFrom]);
  const spans = (f: Finding) => (f.readings?.length ? f.readings.map((r) => r.span) : [f.span]);
  for (const f of findings) for (const [a, b] of spans(f)) { cuts.add(a); cuts.add(b); }
  const at = [...cuts].filter((c) => c >= 0 && c <= text.length).sort((a, b) => a - b);
  const parts: React.ReactNode[] = [];
  for (let i = 0; i < at.length - 1; i++) {
    const [a, b] = [at[i], at[i + 1]];
    const piece = text.slice(a, b);
    if (!piece) continue;
    const over = findings.filter((f) => spans(f).some(([x, y]) => x <= a && y >= b));
    const hit = over.length > 0;
    const vital = over.find((f) => f.group === 'vital');
    const cls = [hit ? 'hit' : '', vital ? vitalTone(vital, levels) : '', a >= draftFrom ? 'draft' : ''].filter(Boolean).join(' ');
    const level = vital ? levels.get(vital.id) : undefined;
    const ends = vital && level && spans(vital).some(([, y]) => y === b);
    parts.push(hit ? <mark key={a} className={cls}>{piece}{ends && <FlagTag level={level} />}</mark> : cls ? <span key={a} className={cls}>{piece}</span> : piece);
  }
  return <>{parts}</>;
}

/** A flagged vital says so in words and an icon, not colour alone (TRD 7.3, H8). */
function FlagTag({ level }: { level: Level }) {
  return <span className="flag-tag"><ZoneIcon zone={level === 'red' ? 'refer_now' : 'unsure'} size={14} />{t(level === 'red' ? 'dx_flag_red' : 'dx_flag_watch')}</span>;
}

function applyEdits(found: Finding[], edits: Record<string, string>, removed: Set<string>): Finding[] {
  return found.filter((f) => !removed.has(f.id)).map((f) => {
    const v = edits[f.id];
    if (v === undefined) return f;
    const nums = f.group === 'vital' ? (v.match(/\d+(?:\.\d+)?/g) ?? []).map(Number) : f.nums;
    // A typed value is range-checked like a heard one; an impossible number asks for a check (H22).
    const odd = f.group === 'vital' && nums && nums.length > 0 && !plausible(f.key, nums);
    return { ...f, value: v, nums: odd ? undefined : nums, readings: undefined, check: odd || undefined, source: 'edited' as const };
  });
}

function grouped(found: Finding[]) {
  return GROUPS.map((g) => [g, found.filter((f) => f.group === g)] as const).filter(([, l]) => l.length > 0);
}

export function Consult({ deps, directory, onLeave, onScan, makeEngine = realEngine }: ConsultProps) {
  // Notes kept from an earlier visit come back as they were; recording does not restart by itself.
  const [saved] = useState(() => readDraft());
  // Kept notes are shown only after the worker says they are for the person in front of them (H29).
  const [confirmed, setConfirmed] = useState(!saved);
  const online = useOnline();
  const webOk = webSpeechAvailable();
  const [phase, setPhase] = useState<Phase>(saved?.phase ?? 'setup');
  const [typed, setTyped] = useState(saved?.typed ?? false);
  const [engineId, setEngineId] = useState<EngineId>(online && webOk ? 'web-speech' : 'moonshine-tiny-int8');
  const [usedEngine, setUsedEngine] = useState<EngineId | 'typed'>(saved?.usedEngine ?? 'typed');
  const [consent, setConsent] = useState(Boolean(saved));
  const [text, setText] = useState(saved?.text ?? '');
  const [draft, setDraft] = useState('');
  const [paused, setPaused] = useState(Boolean(saved));
  const [error, setError] = useState<SpeechError | null>(null);
  const [loadPct, setLoadPct] = useState<number | null>(null);
  const [secs, setSecs] = useState(0);
  const [edits, setEdits] = useState<Record<string, string>>(saved?.edits ?? {});
  const [removed, setRemoved] = useState<Set<string>>(new Set(saved?.removed ?? []));
  useEffect(() => {
    if (phase !== 'setup') keepDraft({ text, phase, typed, usedEngine, edits, removed: [...removed] });
  }, [text, phase, typed, usedEngine, edits, removed]);
  const [consultRevision, invalidateSuggestions] = useReducer((revision: number) => revision + 1, 0);
  const [sure, setSure] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [clinician, setClinician] = useState(false);
  const [aiPts, setAiPts] = useState<AiPoint[]>([]);
  const [aiState, setAiState] = useState<'idle' | 'reading' | 'done' | 'offline' | 'failed' | 'on_phone'>('idle');
  const [aiVersion, setAiVersion] = useState<string | null>(null);
  const engine = useRef<Engine | null>(null);
  const ring = useRef<HTMLSpanElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  // Offline the browser recogniser cannot work; switch to the phone's own model.
  useEffect(() => { if (!online && phase === 'setup') setEngineId('moonshine-tiny-int8'); }, [online, phase]);
  useEffect(() => {
    let on = true;
    void deps.isClinician().then((c) => { if (!on) return; setClinician(c); if (c) void deps.warm(); });
    return () => { on = false; };
  }, [deps]);
  useEffect(() => () => { void engine.current?.stop(); }, []);
  useEffect(() => {
    if (phase !== 'live' || paused || typed) return;
    // Recording is watched, not touched, so it holds off the idle sign-out (ADR-34).
    const tick = setInterval(() => { setSecs((s) => s + 1); holdActive(); }, 1000);
    return () => clearInterval(tick);
  }, [phase, paused, typed]);
  // Follow the words as they come, unless the worker scrolled up to read.
  useEffect(() => {
    const el = scroller.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 120) el.scrollTop = el.scrollHeight;
  }, [text, draft]);

  const live = draft ? `${text}${text ? ' ' : ''}${draft}` : text;
  const draftFrom = draft ? (text ? text.length + 1 : 0) : live.length;
  const heard = useMemo(() => extract(live), [live]);
  const found = useMemo(() => applyEdits(phase === 'review' ? mergeAiPoints(extract(text).findings, aiPts, text) : heard.findings, edits, removed), [phase, text, heard, aiPts, edits, removed]);
  const aiAdded = found.filter((f) => f.source === 'medgemma').length;

  // ADR-30: on review, MedGemma reads the transcript once (again after the text is changed).
  useEffect(() => {
    if (phase !== 'review' || !aiKeyPointsOn || !deps.extract || text.trim().length < 20) return;
    // Only when the speech already went online (Web Speech). "On this phone" and typed notes
    // promise that nothing leaves the phone, so they never go to MedGemma (H27).
    if (usedEngine !== 'web-speech') { setAiState('on_phone'); return; }
    if (!online) { setAiState('offline'); return; }
    let on = true;
    setAiState('reading');
    const id = setTimeout(() => {
      void deps.extract!(text).then((r) => {
        if (!on) return;
        if (r.ok) { setAiPts(r.points); setAiVersion(`${r.modelVersion} · ${r.promptVersion}`); setAiState('done'); } else setAiState(r.error === 'offline' ? 'offline' : 'failed');
      });
    }, 700);
    return () => { on = false; clearTimeout(id); };
  }, [phase, text, online, deps, usedEngine]);
  const missing = useMemo(() => (phase === 'review' ? extract(text).missing : heard.missing), [phase, text, heard]);
  const step: NextStep = useMemo(() => nextStep(found, DICTATION_RULES), [found]);
  const levels = useMemo(() => {
    const m = new Map<string, Level>();
    for (const f of flagsFor(found, DICTATION_RULES)) if (f.findingId && m.get(f.findingId) !== 'red') m.set(f.findingId, f.level);
    return m;
  }, [found]);

  const events: EngineEvents = {
    onFinal: (s) => {
      if (!s) return;
      setText((x) => (x ? `${x} ${s}` : s));
      invalidateSuggestions();
    },
    onDraft: setDraft,
    onLevel: (l) => {
      const el = ring.current;
      if (el) el.style.transform = `scale(${(1 + Math.min(1, l * 5) * 0.3).toFixed(3)})`;
    },
    onError: (e) => { setError(e); setPaused(true); setDraft(''); },
  };

  async function begin() {
    setError(null);
    setTyped(false);
    setPaused(false);
    const e = makeEngine(engineId, events);
    engine.current = e;
    const onProgress = (loaded: number, total: number) => {
      if (engine.current === e) setLoadPct(Math.round((loaded / Math.max(1, total)) * 100));
    };
    if (engineId === 'moonshine-tiny-int8') {
      setLoadPct(0);
      asr.onProgress = onProgress;
    }
    setUsedEngine(e.id);
    setPhase('live');
    try {
      await e.start();
    } finally {
      if (asr.onProgress === onProgress) asr.onProgress = null;
      if (engine.current === e) setLoadPct(null);
    }
  }
  function pause() { engine.current?.pause(); setPaused(true); }
  function resume() {
    // Back from another screen: the engine was stopped on the way out, so start a new one.
    if (!engine.current) return void begin();
    setError(null); engine.current.resume(); setPaused(false);
  }
  async function finish() {
    await engine.current?.stop();
    engine.current = null;
    setDraft('');
    setPhase('review');
    scrollTo({ top: 0 });
  }
  function changeTranscript(value: string) {
    setText(value);
    invalidateSuggestions();
  }
  function typeInstead() {
    void engine.current?.stop();
    engine.current = null;
    setLoadPct(null);
    setDraft('');
    setTyped(true);
    setPaused(true);
    setError(null);
    if (usedEngine === 'typed' || !text) setUsedEngine('typed');
    setPhase('live');
  }
  function leave() {
    void engine.current?.stop();
    setText(''); setDraft(''); setEdits({}); setRemoved(new Set());
    clearDraft();
    onLeave();
  }
  const askLeave = () => (text.trim() ? setLeaving(true) : leave());
  /** Not the same person: drop the kept notes and begin a new consult (consent asked again). */
  function startFresh() {
    clearDraft();
    setText(''); setEdits({}); setRemoved(new Set()); setTyped(false); setUsedEngine('typed');
    setConsent(false); setPaused(false); setPhase('setup'); setConfirmed(true);
  }
  /** Leave with the notes kept in memory (draft.ts). */
  function stepAway(to: () => void) {
    void engine.current?.stop();
    engine.current = null;
    setLeaving(false);
    to();
  }

  async function copyNotes() {
    const lines = grouped(found).flatMap(([g, l]) => [`${t(GROUP_KEY[g])}:`, ...l.map((f) => `  ${f.label}: ${f.present ? f.value : t('dx_said_no')}${f.source === 'medgemma' ? ` (${t('dx_ai_mark')})` : ''}`)]);
    try { await navigator.clipboard.writeText(lines.join('\n')); setCopied(true); setTimeout(() => setCopied(false), 2400); } catch { /* clipboard blocked: nothing to do */ }
  }

  const leaveSheet = leaving && (
    <Sheet label={t('dx_leave_title')} onClose={() => setLeaving(false)}>
      <div className="body" style={{ gap: 16, paddingBottom: 28 }}>
        <h2 className="t-title">{t('dx_leave_title')}</h2>
        <p className="t-lead">{t('dx_leave_body')}</p>
        <button className="btn btn-primary btn-full" type="button" onClick={() => stepAway(onLeave)}>{t('dx_leave_keep')}</button>
        <button className="btn btn-ghost btn-full" type="button" onClick={leave}>{t('dx_leave_yes')}</button>
        <button className="btn btn-ghost btn-full" type="button" onClick={() => setLeaving(false)}>{t('dx_leave_no')}</button>
      </div>
    </Sheet>
  );

  if (!confirmed && saved) {
    const time = new Date(saved.since).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return (
      <main className="screen consult">
        <TopBar title={t('dx_title')} onBack={() => stepAway(onLeave)} close />
        <div className="body">
          <section className="dx-step zone-unsure" aria-labelledby="dx-back">
            <h2 id="dx-back" className="dx-step-name"><ZoneIcon zone="unsure" size={24} />{t('dx_back_title', { time })}</h2>
            <p className="dx-step-sub">{t('dx_back_body')}</p>
          </section>
          <button className="btn btn-primary btn-full" type="button" onClick={() => setConfirmed(true)}>{t('dx_back_yes')}</button>
          <button className="btn btn-ghost btn-full" type="button" onClick={startFresh}>{t('dx_back_no')}</button>
        </div>
      </main>
    );
  }

  if (phase === 'review') {
    return (
      <main className="screen consult">
        <TopBar title={t('dx_review')} onBack={askLeave} close />
        <div className="body has-foot">
          <StepBlock step={step} directory={directory} aiHint={clinician && consultAiOn && online} />

          {missing.length > 0 && (
            <section className="stack-tight" aria-labelledby="dx-miss">
              <h2 id="dx-miss" className="t-sub">{t('dx_missing')}</h2>
              <p className="t-lead">{missing.map((m) => m.label).join(', ')}</p>
              <p className="t-small">{t('dx_missing_sub')}</p>
              <button className="btn btn-ghost btn-sm" type="button" style={{ alignSelf: 'flex-start', marginTop: 6 }} onClick={() => (typed ? typeInstead() : void begin())}>
                {typed ? <Keyboard size={18} /> : <Mic size={18} />}{t('dx_record_more')}
              </button>
            </section>
          )}

          <section className="stack" aria-labelledby="dx-points">
            <h2 id="dx-points" className="t-sub">{t('dx_points')}</h2>
            {aiKeyPointsOn && aiState !== 'idle' && (
              <p className="t-small" role="status">{aiState === 'reading' ? t('dx_ai_reading') : aiState === 'offline' ? t('dx_ai_offline') : aiState === 'on_phone' ? t('dx_ai_on_phone') : aiState === 'failed' ? t('dx_ai_failed') : aiAdded ? t('dx_ai_added', { n: aiAdded }) : t('dx_ai_none')}</p>
            )}
            {found.length === 0 && <p className="t-small">{t('dx_empty')}</p>}
            {grouped(found).map(([g, list]) => (
              <div key={g} className="kp-group">
                <h3 className="kp-h">{t(GROUP_KEY[g])}</h3>
                <ul className="rv-list">
                  {list.map((f) => (
                    <li key={f.id} className="rv-row">
                      {editing === f.id ? (
                        <>
                        <form className="rv-edit" onSubmit={(e) => {
                          e.preventDefault();
                          // The change applies on Done. If it takes away a red flag, ask once more (TRD 7.2).
                          const after = flagsFor(applyEdits([f], { [f.id]: editDraft }, new Set()), DICTATION_RULES);
                          const losesRed = levels.get(f.id) === 'red' && !after.some((x) => x.level === 'red');
                          if (losesRed && sure !== `edit:${f.id}`) return setSure(`edit:${f.id}`);
                          setSure(null); setEdits((x) => ({ ...x, [f.id]: editDraft })); setEditing(null);
                          invalidateSuggestions();
                        }}>
                          <label className="field">{f.label}
                            <input className="input" autoFocus value={editDraft} inputMode={f.group === 'vital' ? 'decimal' : undefined}
                              onChange={(e) => { setEditDraft(e.target.value); if (sure === `edit:${f.id}`) setSure(null); }} />
                          </label>
                          <button className="btn btn-primary btn-sm" type="submit">{t('dx_edit_done')}</button>
                        </form>
                        {sure === `edit:${f.id}` && <p className="t-small rv-warn" role="alert">{t('dx_edit_red')}</p>}
                        </>
                      ) : (
                        <>
                          <button className="rv-main" type="button" aria-label={t('dx_change', { label: f.label })} onClick={() => { setEditing(f.id); setEditDraft(edits[f.id] ?? f.value); setSure(null); }}>
                            <span className="rv-label">{f.label}</span>
                            <span className="rv-value num">{f.present ? f.value : t('dx_said_no')}{levels.get(f.id) && <FlagTag level={levels.get(f.id)!} />}</span>
                            {f.quote && f.source !== 'edited' && <span className="rv-quote">{t(f.source === 'medgemma' ? 'dx_heard_ai' : 'dx_heard', { q: f.quote })}</span>}
                          </button>
                          <button className="round rv-x" type="button" aria-label={t(sure === f.id ? 'dx_remove_sure' : 'dx_remove', { label: f.label })}
                            onClick={() => {
                              // Removing a red flag can lower the next step: ask once more (TRD 7.2).
                              if (levels.get(f.id) === 'red' && sure !== f.id) return setSure(f.id);
                              setSure(null); setRemoved((x) => new Set(x).add(f.id));
                              invalidateSuggestions();
                            }}><Close size={16} /></button>
                          {sure === f.id && <p className="t-small rv-warn" role="alert">{t('dx_remove_red')}</p>}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>

          {onScan && (
            <section className="stack-tight" aria-labelledby="dx-scan">
              <h2 id="dx-scan" className="t-sub">{t('dx_scan_h')}</h2>
              <p className="t-small">{t('dx_scan_sub')}</p>
              <button className="btn btn-ghost btn-sm" type="button" style={{ alignSelf: 'flex-start', marginTop: 6 }} onClick={() => stepAway(onScan)}>{t('dx_scan')}</button>
            </section>
          )}

          <details className="must">
            <summary>{t('dx_transcript')}</summary>
            <label className="field" style={{ padding: '0 16px 16px' }}>
              <span className="hint">{t('dx_transcript_hint')}</span>
              <textarea className="input dx-text" value={text} onChange={(e) => changeTranscript(e.target.value)} rows={8} />
            </label>
          </details>

          {/* Each input revision owns its requests and save state. An old reply cannot update the new panel. */}
          {clinician && consultAiOn && (
            <ConsultAi key={consultRevision} deps={deps} directory={directory} transcript={text} engine={usedEngine} online={online} rulesStep={step.kind}
              age={found.find((f) => f.id === 'bio:age')?.nums?.[0] ?? null}
              notes={found.map((f) => ({ label: `${t(GROUP_KEY[f.group])}: ${f.label}`, value: f.present ? f.value : t('dx_said_no') }))} />
          )}

          <p className="t-cap">{t('dx_versions', { e: usedEngine, r: DICTATION_RULES?.version ?? '–' })}{aiVersion && aiAdded > 0 ? ` · ${t('dx_ai_versions', { v: aiVersion })}` : ''}</p>
        </div>
        <Foot>
          <div className="grid2">
            <button className="btn btn-ghost" type="button" onClick={() => void copyNotes()}><Copy size={18} />{copied ? t('dx_copied') : t('dx_copy')}</button>
            <button className="btn btn-primary" type="button" onClick={askLeave}>{t('dx_finish_consult')}</button>
          </div>
        </Foot>
        {leaveSheet}
      </main>
    );
  }

  const recording = phase === 'live' && !paused && !typed && !error;
  const status = phase === 'setup' ? t('dx_ready') : typed ? t('dx_type') : paused ? t('dx_paused') : t('dx_listening');
  return (
    <main className={`screen consult dx${recording ? ' is-rec' : ''}`}>
      <TopBar title={t('dx_title')} onBack={askLeave} close
        right={<span className="dx-status" role="status"><span className="num">{clock(secs)}</span> {status}</span>} />

      {phase === 'setup' && (
        <section className="dx-setup pane" aria-label={t('dx_engine')}>
          <label className="check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span className="check-text">
              <span className="check-label">{t('dx_consent')}</span>
              <span className="hint">{t(aiKeyPointsOn ? 'dx_consent_hint_ai' : 'dx_consent_hint')}</span>
            </span>
          </label>
          {online && webOk && (
            <div className="seg" role="group" aria-label={t('dx_engine')}>
              <button type="button" aria-pressed={engineId === 'web-speech'} onClick={() => setEngineId('web-speech')}>{t('dx_engine_web')}</button>
              <button type="button" aria-pressed={engineId === 'moonshine-tiny-int8'} onClick={() => setEngineId('moonshine-tiny-int8')}>{t('dx_engine_local')}</button>
            </div>
          )}
          <p className="t-small">
            {engineId === 'web-speech' ? t('dx_web_note') : `${t('dx_local_note')} ${t('dx_local_download', { mb: ASR_DOWNLOAD_MB })}`}
          </p>
        </section>
      )}

      <div className="dx-split">
        {typed ? (
          <label className="dx-typed">
            <span className="sr">{t('dx_type_label')}</span>
            <textarea className="input dx-text" autoFocus placeholder={t('dx_type_hint')} value={text} onChange={(e) => changeTranscript(e.target.value)} />
          </label>
        ) : (
          <div className="dx-words" ref={scroller} aria-live="off" tabIndex={0}>
            {loadPct !== null && (
              <div className="stack-tight" role="status">
                <p className="t-small">{t('dx_loading_model', { pct: loadPct })}</p>
                <div className="progress"><i style={{ width: `${loadPct}%` }} /></div>
              </div>
            )}
            {live ? <p className="dx-transcript"><Marked text={live} draftFrom={draftFrom} findings={heard.findings} levels={levels} /></p>
              : loadPct === null && <p className="dx-transcript dx-hint">{t('dx_empty')}</p>}
          </div>
        )}

        <section className="dx-points" aria-labelledby="dx-kp">
          <div className="row">
            <h2 id="dx-kp" className="t-sub">{t('dx_points')}</h2>
            <span className="t-small num" role="status" aria-atomic="true">{t('dx_points_count', { n: found.length })}</span>
          </div>
          {grouped(found).map(([g, list]) => (
            <div key={g} className="kp-group">
              <h3 className="kp-h">{t(GROUP_KEY[g])}</h3>
              <ul>
                {list.map((f) => (
                  <li key={f.id} className={`kp-row${f.present ? '' : ' no'} ${vitalTone(f, levels)}`}>
                    <span>{f.label}</span>
                    <b key={f.value} className="kp-val num">{f.present ? f.value : t('dx_said_no')}{levels.get(f.id) && <FlagTag level={levels.get(f.id)!} />}</b>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      </div>

      {error && (
        <div className="dx-error pane">
          <Notice tone="warn" role="alert">{t(ERR[error])}</Notice>
        </div>
      )}

      <div className="dx-controls">
        <button className="round dx-side" type="button" aria-label={typed ? t('dx_speak') : t('dx_type')}
          onClick={() => (typed ? (consent ? void begin() : (setTyped(false), setPhase('setup'))) : typeInstead())}>
          {typed ? <Mic size={22} /> : <Keyboard size={22} />}
        </button>
        <span className="rec-wrap">
          <span className="rec-ring" ref={ring} aria-hidden="true" />
          <button className="rec" type="button" disabled={(phase === 'setup' && !consent) || typed || loadPct !== null}
            aria-label={phase === 'setup' ? t('dx_start') : paused ? t('dx_resume') : t('dx_pause')}
            onClick={() => (phase === 'setup' ? void begin() : paused ? (error ? void begin() : resume()) : pause())}>
            {phase !== 'setup' && !paused ? <Pause size={28} /> : <Mic size={30} />}
          </button>
        </span>
        <button className="btn btn-white dx-finish" type="button" disabled={phase === 'setup' || !text.trim()} onClick={() => void finish()}>{t('dx_finish')}</button>
      </div>
      {leaveSheet}
    </main>
  );
}

/** The rules' next step, the services it needs and where to find them. Never an all-clear. */
function StepBlock({ step, directory, aiHint }: { step: NextStep; directory: ConsultProps['directory']; aiHint: boolean }) {
  const needs = step.kind === 'refer' || step.kind === 'tb_test' ? step.needs : [];
  if (step.kind === 'no_rules') {
    // 'off': the draft rules are held back until a clinician signs them off (ADR-29); 'broken': a bad file.
    // Either way nothing here reads as an all-clear (TRD 7.2).
    // Never the grey "no red flags" card: off is amber (not sure), broken is a red alert (H23).
    const off = RULES_STATE === 'off';
    return (
      <section className={`dx-step ${off ? 'zone-unsure' : 'zone-refer_now'}`} aria-labelledby="dx-next" role={off ? undefined : 'alert'}>
        <h2 id="dx-next" className="dx-step-name"><ZoneIcon zone={off ? 'unsure' : 'refer_now'} size={24} />{t(off ? 'dx_rules_off' : 'dx_no_rules')}</h2>
        <p className="dx-step-sub">{t(off ? 'dx_rules_off_sub' : 'dx_no_rules_sub')}</p>
        {aiHint && <p className="t-small" style={{ color: 'inherit' }}>{t('dx_rules_off_ai')}</p>}
        <p className="remind" style={{ textAlign: 'left', color: 'inherit' }}>{t('reminder')}</p>
      </section>
    );
  }
  const draftNote = DICTATION_RULES?.status === 'demo_draft' ? <p className="t-cap">{t('dx_rules_draft', { v: DICTATION_RULES.version })}</p> : null;
  if (step.kind === 'none_found') {
    return (
      <section className="dx-step dx-step-none" aria-labelledby="dx-next">
        <h2 id="dx-next" className="dx-step-name"><Info size={22} />{t('dx_none')}</h2>
        <p className="t-lead">{t('dx_none_sub')}</p>
        {draftNote}
        <p className="remind" style={{ textAlign: 'left' }}>{t('reminder')}</p>
      </section>
    );
  }
  const refer = step.kind === 'refer';
  return (
    <section className={`dx-step ${refer ? 'zone-refer_now' : 'zone-unsure'}`} aria-labelledby="dx-next">
      <span className="sr">{t('dx_next')}</span>
      <h2 id="dx-next" className="dx-step-name"><ZoneIcon zone={refer ? 'refer_now' : 'unsure'} size={24} />{t(refer ? 'dx_refer' : 'dx_tb')}</h2>
      <p className="dx-step-sub">{t(refer ? 'dx_refer_sub' : 'dx_tb_sub')}</p>
      <ul className="dx-reasons">{step.reasons.map((r) => <li key={r.label}>{r.label}</li>)}</ul>
      {needs.length > 0 && <p className="dx-needs">{t('dx_needs', { list: needs.map(svc).join(', ') })}</p>}
      <Nearby needs={needs} directory={directory} />
      {draftNote}
      <p className="remind" style={{ textAlign: 'left', color: 'inherit' }}>{t('reminder')}</p>
    </section>
  );
}
