// Run: node --experimental-strip-types --test supabase/functions/consult-suggest/aggregate.test.ts
// Made-up answers only. Checks the merge rules that the clinician-only panel relies on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aggregate, cleanWords, conditionKey, parseRun, repairJson } from './aggregate.ts';

const notes = { age: '34', sex: 'male', complaints: [], symptoms: [], history: [], current_medicines: [], allergies: [], vitals: [] };
const run = (conds: string[], action: string, meds: string[] = [], services: string[] = []) => JSON.stringify({
  notes,
  possible_conditions: conds.map((name) => ({ name, reasons: ['r'], against: [] })),
  next_step: { action, reason: 'because', services_needed: services, tests: ['x'] },
  medicines_to_consider: meds.map((name) => ({ name, dose: '1 g', route: 'oral', frequency: 'daily', duration: '3 days', for: 'y', cautions: ['None', 'Check allergies'] })),
  red_flags: ['None'], missing_information: ['Weight'],
});

test('counts agreement across runs and ranks by it', () => {
  const s = aggregate([run(['Tuberculosis', 'Pneumonia'], 'refer'), run(['Pulmonary TB'], 'refer'), run(['Suspected tuberculosis', 'Malaria'], 'refer'), run(['Pneumonia'], 'manage_here'), 'not json']);
  assert.equal(s.runs, 4);
  assert.equal(s.asked, 5);
  assert.deepEqual(s.conditions.map((c) => [c.item.name, c.agree]), [['Tuberculosis', 3], ['Pneumonia', 2], ['Malaria', 1]]);
  assert.equal(s.nextStep?.action, 'refer');
  assert.equal(s.nextStep?.agree, 3);
});

test('the next step is the most urgent any answer gave, never a majority vote (TRD 7.2)', () => {
  const s = aggregate([run(['A'], 'manage_here'), run(['A'], 'manage_here'), run(['A'], 'manage_here'), run(['A'], 'refer_urgently'), run(['A'], 'refer_urgently')]);
  assert.equal(s.nextStep?.action, 'refer_urgently');
  assert.equal(s.nextStep?.agree, 2);
  assert.deepEqual(s.nextStep?.split, { refer_urgently: 2, refer: 0, manage_here: 3 });
  const t = aggregate([run(['A'], 'manage_here'), run(['A'], 'refer')]);
  assert.equal(t.nextStep?.action, 'refer');
});

test('property: the step is at least as urgent as every answer', () => {
  const acts = ['refer_urgently', 'refer', 'manage_here'];
  for (let mask = 1; mask < 243; mask++) {
    const picks = [0, 1, 2, 3, 4].map((i) => acts[Math.floor(mask / 3 ** i) % 3]);
    const s = aggregate(picks.map((a) => run(['A'], a)));
    const worst = Math.min(...picks.map((a) => acts.indexOf(a)));
    assert.equal(acts.indexOf(s.nextStep!.action), worst, picks.join(','));
  }
});

test('never passes on an ambulance or an unknown service (H19)', () => {
  const s = aggregate([run(['A'], 'refer_urgently', [], ['ambulance', 'oxygen', 'teleport'])]);
  assert.deepEqual(s.nextStep?.services, ['oxygen']);
});

test('merges medicine names, keeps cautions once, drops filler', () => {
  const s = aggregate([run(['A'], 'manage_here', ['Amoxicillin 500 mg']), run(['A'], 'manage_here', ['amoxicillin'])]);
  assert.equal(s.medicines.length, 1);
  assert.equal(s.medicines[0].agree, 2);
  assert.deepEqual(s.medicines[0].item.cautions, ['Check allergies']);
  assert.deepEqual(s.redFlags, []);
});

test('merges qualifiers like acute and suspected', () => {
  assert.equal(conditionKey('Acute myocardial infarction'), conditionKey('Myocardial infarction'));
  assert.equal(conditionKey('Suspected pulmonary tuberculosis (PTB)'), 'tuberculosis');
});

test('repairs a JSON object closed too early, or with an extra closing brace', () => {
  const early = '{"a":{"b":1}},"c":2}';
  assert.deepEqual(JSON.parse(repairJson(early)!), { a: { b: 1 }, c: 2 });
  assert.deepEqual(JSON.parse(repairJson('```json\n{"a":[1,2]}}\n```')!), { a: [1, 2] });
  assert.equal(repairJson('no json'), null);
});

test('drops an answer with the wrong shape instead of guessing', () => {
  assert.equal(parseRun('{"notes":{}}'), null);
  assert.equal(parseRun(JSON.stringify({ notes, possible_conditions: [], next_step: { action: 'pray' }, medicines_to_consider: [] })), null);
  assert.equal(aggregate([]).nextStep, null);
});

test('wording: diagnosis becomes assessment; any other forbidden word hides the text (H26)', () => {
  assert.deepEqual(cleanWords('Working diagnosis: malaria'), { text: 'Working assessment: malaria', fixed: true });
  for (const bad of ['Gram-negative organisms', 'Sputum positive TB', 'Chest is healthy', 'You do not have TB', 'No disease found', 'TB ruled out']) {
    assert.deepEqual(cleanWords(bad), { text: '', fixed: true }, bad);
  }
  assert.deepEqual(cleanWords('Malaria test reactive'), { text: 'Malaria test reactive', fixed: false });
});

test('model output with a forbidden word never reaches the screen', () => {
  const bad = JSON.stringify({
    notes, possible_conditions: [{ name: 'Healthy', reasons: ['negative sputum', 'cough'], against: [] }, { name: 'Tuberculosis', reasons: ['you do not have fever'], against: [] }],
    next_step: { action: 'manage_here', reason: 'No disease seen', services_needed: [], tests: [] },
    medicines_to_consider: [], red_flags: ['positive contact'], missing_information: [],
  });
  const s = aggregate([bad]);
  const shown = JSON.stringify(s);
  assert.doesNotMatch(shown, /positive|negative|healthy|do not have|no disease/i);
  assert.deepEqual(s.conditions.map((c) => [c.item.name, c.item.reasons]), [['Tuberculosis', []]]);
  assert.equal(s.nextStep?.reason, '');
  assert.equal(s.wordingFlag, true);
});
