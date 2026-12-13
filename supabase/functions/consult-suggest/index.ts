// Clinician-only AI suggestions (E8-11, ADR-29), and key points for any signed-in worker
// ("extract", ADR-30: one answer, quotes checked against the transcript, no suggestions). The phone sends the transcript and the notes
// the worker checked; this asks MedGemma 2 several times and returns the merged answer with
// agreement counts. Only a signed-in clinician (profiles.clinician) gets an answer. The
// transcript is not stored or logged here; the decision is saved later by the app through
// save_consult_decision, with versions and no transcript.
//
// Secrets (supabase secrets set ...):
//   MEDGEMMA_URL        OpenAI-compatible base URL, e.g. https://<workspace>--triagelens-medgemma-serve.modal.run/v1
//   MEDGEMMA_API_KEY    the key the model server checks
//   MEDGEMMA_MODEL      model name the server knows (default google/medgemma-2-E4B-it)
//   MEDGEMMA_RUNS       answers to ask for, 1 to 10 (default 5)
//   MEDGEMMA_JSON_MODE  "prompt" (default: shape in the prompt, then checked and repaired here) or "schema" (server-enforced)
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import { aggregate } from './aggregate.ts';
import { buildMessages, PROMPT_VERSION, SCHEMA } from './prompt.ts';
import { checkPoints, keypointMessages, KEYPOINTS_PROMPT_VERSION } from './keypoints.ts';

const BASE = (Deno.env.get('MEDGEMMA_URL') ?? '').replace(/\/+$/, '');
const KEY = Deno.env.get('MEDGEMMA_API_KEY') ?? '';
const MODEL = Deno.env.get('MEDGEMMA_MODEL') ?? 'google/medgemma-2-E4B-it';
const RUNS = Math.min(10, Math.max(1, Number(Deno.env.get('MEDGEMMA_RUNS') ?? 5) || 5));
const JSON_MODE = Deno.env.get('MEDGEMMA_JSON_MODE') === 'schema' ? 'schema' : 'prompt';
const MAX_TRANSCRIPT = 12_000;

const CORS = {
  'Access-Control-Allow-Origin': '*', // calls carry the user's token; no cookies are used
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Expose-Headers': 'retry-after',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cross-Origin-Resource-Policy': 'cross-origin', // the app page is cross-origin isolated (COEP)
};
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });

const asUser = (auth: string) => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });

async function isClinician(auth: string): Promise<boolean> {
  const { data, error } = await asUser(auth).rpc('my_role');
  return !error && (data as { clinician?: boolean } | null)?.clinician === true;
}

/**
 * Takes one slot of the user's limit (take_consult_ai_call: 20 asks an hour, 60 a day). Fails
 * closed: if the count cannot be checked, the model is not called. Null means go ahead.
 */
async function overLimit(auth: string, kind: 'ask' | 'warm' | 'extract'): Promise<Response | null> {
  const { data, error } = await asUser(auth).rpc('take_consult_ai_call', { p_kind: kind });
  if (error) return reply(503, { error: 'limit_unavailable' });
  const r = data as { ok?: boolean; retry_after?: number } | null;
  if (r?.ok === true) return null;
  const wait = Math.max(1, Math.round(r?.retry_after ?? 3600));
  return new Response(JSON.stringify({ error: 'rate_limited', retryAfter: wait }), { status: 429, headers: { ...CORS, 'content-type': 'application/json', 'retry-after': String(wait) } });
}

function ask(messages: unknown, seed: number, signal: AbortSignal, mode: 'suggest' | 'extract' = 'suggest'): Promise<string | null> {
  const body = mode === 'extract'
    // Key points: one careful answer, not a spread.
    ? { model: MODEL, messages, temperature: 0, seed, max_tokens: 1500, chat_template_kwargs: { enable_thinking: false } }
    : {
      model: MODEL, messages, temperature: 0.7, seed, max_tokens: 2500,
      chat_template_kwargs: { enable_thinking: false }, // thinking spends the token budget; five runs give the spread instead
      ...(JSON_MODE === 'schema' ? { response_format: { type: 'json_schema', json_schema: { name: 'consult', schema: SCHEMA, strict: true } } } : {}),
    };
  return fetch(`${BASE}/chat/completions`, { method: 'POST', signal, headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify(body) })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => (j?.choices?.[0]?.message?.content as string | undefined) ?? null)
    .catch(() => null);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  const auth = req.headers.get('authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return reply(401, { error: 'signed_out' });

  let input: { action?: string; transcript?: unknown; notes?: unknown; ageBand?: unknown };
  try { input = await req.json(); } catch { return reply(400, { error: 'bad_request' }); }

  // Key points (ADR-30): any active worker; take_consult_ai_call checks the profile and the limit.
  if (input.action === 'extract') {
    if (!BASE || !KEY) return reply(503, { error: 'not_configured' });
    const transcript = typeof input.transcript === 'string' ? input.transcript.trim() : '';
    if (transcript.length < 20 || transcript.length > MAX_TRANSCRIPT) return reply(400, { error: 'transcript_length' });
    const limited = await overLimit(auth, 'extract');
    if (limited) return limited;
    const raw = await ask(keypointMessages(transcript), 1, AbortSignal.timeout(60_000), 'extract');
    if (raw === null) return reply(502, { error: 'no_answer' });
    return reply(200, { points: checkPoints(raw, transcript), modelVersion: MODEL, promptVersion: KEYPOINTS_PROMPT_VERSION });
  }

  if (!(await isClinician(auth))) return reply(403, { error: 'not_clinician' });
  if (!BASE || !KEY) return reply(503, { error: 'not_configured' });

  // "warm" wakes the model server when the clinician opens the screen, so the first
  // answer does not wait for a cold start on top of the model's own time.
  if (input.action === 'warm') {
    const limited = await overLimit(auth, 'warm');
    if (limited) return reply(200, { ready: false });
    const ok = await fetch(`${BASE}/models`, { headers: { authorization: `Bearer ${KEY}` }, signal: AbortSignal.timeout(8_000) }).then((r) => r.ok, () => false);
    return reply(200, { ready: ok });
  }

  const transcript = typeof input.transcript === 'string' ? input.transcript.trim() : '';
  if (transcript.length < 20 || transcript.length > MAX_TRANSCRIPT) return reply(400, { error: 'transcript_length' });
  const notes = Array.isArray(input.notes)
    ? input.notes.slice(0, 80).filter((n): n is { label: string; value: string } => typeof n?.label === 'string' && typeof n?.value === 'string')
      .map((n) => ({ label: n.label.slice(0, 60), value: n.value.slice(0, 120) }))
    : [];
  const ageBand = typeof input.ageBand === 'string' ? input.ageBand.slice(0, 12) : null;

  const limited = await overLimit(auth, 'ask');
  if (limited) return limited;

  const messages = buildMessages({ transcript, notes, ageBand });
  const signal = AbortSignal.timeout(140_000);
  const raws = await Promise.all(Array.from({ length: RUNS }, (_, i) => ask(messages, i + 1, signal)));
  const suggestion = aggregate(raws);
  if (suggestion.runs === 0) return reply(502, { error: 'no_answer', asked: RUNS });
  return reply(200, { suggestion, modelVersion: MODEL, promptVersion: PROMPT_VERSION });
});
