// Development-only stand-in for the clinician AI suggestions (E8-11), so the screen can be
// clicked through with no model server. Every answer is made up and labelled as a demo; the
// demo user is a clinician. Nothing is sent anywhere and nothing is saved.
import type { AiPoint, ConsultDeps, Suggestion } from '../lib/dictation/consult';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function made(transcript: string): Suggestion {
  const t = transcript.toLowerCase();
  const cough = /cough/.test(t);
  const breath = /short of breath|breathless|cannot breathe/.test(t);
  const conditions = cough
    ? [
        { item: { name: 'Pulmonary tuberculosis', reasons: ['cough for weeks', 'night sweats'], against: ['no sputum result yet'] }, agree: 5 },
        { item: { name: 'Community-acquired pneumonia', reasons: ['fever', 'cough'], against: ['long duration'] }, agree: 3 },
        { item: { name: 'Chronic bronchitis', reasons: ['cough'], against: ['no smoking history said'] }, agree: 1 },
      ]
    : [
        { item: { name: 'Uncomplicated malaria', reasons: ['fever', 'headache'], against: ['no test result yet'] }, agree: 4 },
        { item: { name: 'Viral illness', reasons: ['fever'], against: [] }, agree: 2 },
      ];
  return {
    runs: 5, asked: 5, notes: null, conditions,
    nextStep: breath
      ? { action: 'refer_urgently', agree: 5, reason: 'Low oxygen was mentioned.', services: ['oxygen', 'inpatient'], tests: ['chest X-ray'] }
      : cough
        ? { action: 'refer', agree: 4, reason: 'Needs a TB test the clinic may not have.', services: ['tb_rapid_test', 'chest_xray'], tests: ['GeneXpert on sputum', 'chest X-ray'] }
        : { action: 'manage_here', agree: 4, reason: 'No red flags were mentioned.', services: [], tests: ['malaria rapid test'] },
    medicines: breath
      ? []
      : cough
        ? [{ item: { name: 'Paracetamol', dose: '1 g', route: 'by mouth', frequency: 'every 8 hours', duration: '3 days', for: 'fever', cautions: ['liver disease'] }, agree: 4 }]
        : [
            { item: { name: 'Artemether-lumefantrine', dose: '4 tablets', route: 'by mouth', frequency: 'twice a day', duration: '3 days', for: 'malaria, after a test', cautions: ['first trimester of pregnancy'] }, agree: 4 },
            { item: { name: 'Paracetamol', dose: '1 g', route: 'by mouth', frequency: 'every 8 hours', duration: '3 days', for: 'fever', cautions: [] }, agree: 3 },
          ],
    redFlags: breath ? ['low oxygen'] : [],
    missing: ['weight', 'HIV status'],
    wordingFlag: false,
  };
}

// Made-up key points, as MedGemma would return them: only phrases that are in the transcript.
const DEMO_POINTS: [RegExp, AiPoint['group'], string][] = [
  [/(?:hemorrhage|haemorrhage|bleeding) in (?:her|his|their|the) (?:right |left )?eye/i, 'symptom', 'Bleeding in the eye'],
  [/internal bleeding/i, 'symptom', 'Internal bleeding'],
  [/seemed confused|is confused/i, 'symptom', 'Confusion'],
  [/stopped (?:her|his|their) blood pressure tablets[^.]*/i, 'history', 'Stopped blood pressure tablets'],
  [/chest pain when she breathes in/i, 'symptom', 'Chest pain on breathing in'],
  [/since this morning/i, 'complaint', 'Started this morning'],
];

export const demoConsult: ConsultDeps = {
  async extract(transcript) {
    await wait(1800);
    const points = DEMO_POINTS.flatMap(([re, group, label]) => {
      const m = re.exec(transcript);
      return m ? [{ group, label, value: 'Yes', present: true, quote: m[0] }] : [];
    });
    return { ok: true, points, modelVersion: 'demo-stand-in', promptVersion: 'demo' };
  },
  isClinician: async () => true,
  warm: async () => {},
  async suggest(input) {
    await wait(2600);
    return { ok: true, suggestion: made(input.transcript), modelVersion: 'demo-stand-in', promptVersion: 'demo' };
  },
  async save() { await wait(500); return true; },
};
