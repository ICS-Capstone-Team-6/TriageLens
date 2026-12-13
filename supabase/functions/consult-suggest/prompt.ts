// Prompt and output schema for MedGemma 2 (E8-11, ADR-29). Versioned: change PROMPT_VERSION
// with any change here, so every saved decision names the prompt it came from (TRD rule 5).
export const PROMPT_VERSION = 'consult-prompt-v1';

// Services the model may name. Not "ambulance": the app never suggests an ambulance; the
// worker decides and calls (hazard H19, ADR-28).
export const SERVICE_TAGS = [
  'tb_rapid_test', 'tb_treatment', 'chest_xray', 'oxygen', 'inpatient',
  'eye_clinic', 'retina_laser', 'retina_injection',
] as const;

export interface ConsultInput {
  transcript: string;
  notes: { label: string; value: string }[]; // what the phone's rules already found, checked by the worker
  ageBand?: string | null;
}

export const SYSTEM = `You support a clinician at a district clinic in Ghana. This is a research prototype: your output is a suggestion that the clinician checks, edits, approves or rejects. You never decide.

Read the consultation transcript and the notes. Reply with one line of minified JSON only (no spaces between tokens, no line breaks, no markdown), with exactly these keys:
{"notes":{"age":string|null,"sex":string|null,"complaints":[string],"symptoms":[{"name":string,"present":boolean,"duration":string|null,"evidence":string}],"history":[{"item":string,"evidence":string}],"current_medicines":[string],"allergies":[string],"vitals":[{"name":string,"value":string,"evidence":string}]},"possible_conditions":[{"name":string,"reasons":[string],"against":[string]}],"next_step":{"action":"refer_urgently"|"refer"|"manage_here","reason":string,"services_needed":[SERVICE],"tests":[string]},"medicines_to_consider":[{"name":string,"dose":string,"route":string,"frequency":string,"duration":string,"for":string,"cautions":[string]}],"red_flags":[string],"missing_information":[string]}
SERVICE is one of: ${SERVICE_TAGS.join(', ')}.

Rules:
- Use only facts in the transcript or notes. Never invent a vital sign, test result, age, history or allergy.
- Every "evidence" field is a short exact quote from the transcript.
- notes.symptoms are what the person feels or reports. Measurements (temperature, blood pressure, pulse, breathing rate, oxygen, weight, blood sugar) go only in notes.vitals. Record a symptom the person does not have with present: false.
- Keep each text short: one line.
- possible_conditions: up to 5, most likely first. For each, give the reasons for it and anything that argues against it.
- next_step.action: "refer_urgently" for danger signs, "refer" when the person needs a service this clinic may not have, otherwise "manage_here". When unsure, choose the safer referral. services_needed uses only the allowed codes.
- medicines_to_consider: adult medicines from Ghana's Standard Treatment Guidelines or WHO guidance that a clinician might consider for the most likely condition, with dose, route, how often and for how long. Leave the list empty when the person should be referred urgently. Add a caution when allergies, pregnancy, kidney disease or current medicines were not stated.
- missing_information: what the clinician should still ask or measure.
- Plain English. Do not use the words "diagnosis", "positive", "negative" or "healthy". For tests write "reactive", "non-reactive", "detected" or "not detected".`;

const str = { type: 'string' };
const strs = { type: 'array', items: str };

export const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['notes', 'possible_conditions', 'next_step', 'medicines_to_consider', 'red_flags', 'missing_information'],
  properties: {
    notes: {
      type: 'object',
      additionalProperties: false,
      required: ['age', 'sex', 'complaints', 'symptoms', 'history', 'current_medicines', 'allergies', 'vitals'],
      properties: {
        age: { type: ['string', 'null'] },
        sex: { type: ['string', 'null'] },
        complaints: strs,
        symptoms: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['name', 'present', 'duration', 'evidence'], properties: { name: str, present: { type: 'boolean' }, duration: { type: ['string', 'null'] }, evidence: str } } },
        history: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['item', 'evidence'], properties: { item: str, evidence: str } } },
        current_medicines: strs,
        allergies: strs,
        vitals: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['name', 'value', 'evidence'], properties: { name: str, value: str, evidence: str } } },
      },
    },
    possible_conditions: {
      type: 'array', maxItems: 5,
      items: { type: 'object', additionalProperties: false, required: ['name', 'reasons', 'against'], properties: { name: str, reasons: strs, against: strs } },
    },
    next_step: {
      type: 'object', additionalProperties: false, required: ['action', 'reason', 'services_needed', 'tests'],
      properties: {
        action: { type: 'string', enum: ['refer_urgently', 'refer', 'manage_here'] },
        reason: str,
        services_needed: { type: 'array', items: { type: 'string', enum: [...SERVICE_TAGS] } },
        tests: strs,
      },
    },
    medicines_to_consider: {
      type: 'array', maxItems: 5,
      items: { type: 'object', additionalProperties: false, required: ['name', 'dose', 'route', 'frequency', 'duration', 'for', 'cautions'], properties: { name: str, dose: str, route: str, frequency: str, duration: str, for: str, cautions: strs } },
    },
    red_flags: strs,
    missing_information: strs,
  },
} as const;

export function buildMessages(input: ConsultInput) {
  const notes = input.notes.length ? input.notes.map((n) => `- ${n.label}: ${n.value}`).join('\n') : '- none yet';
  const age = input.ageBand ? `Age band from the app: ${input.ageBand}\n\n` : '';
  return [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: `${age}Notes found so far:\n${notes}\n\nTranscript:\n"""\n${input.transcript}\n"""` },
  ];
}
