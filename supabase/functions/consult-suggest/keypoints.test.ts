// Run: node --experimental-strip-types --test supabase/functions/consult-suggest/keypoints.test.ts
// Made-up transcripts only. Checks that MedGemma key points cannot add what was not said (ADR-30).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPoints } from './keypoints.ts';

const said = 'They have a hemorrhage in their right eye, and they are suffering from a severe headache. No fever. Temperature 39.';
const answer = (points: unknown[]) => JSON.stringify({ points });
const p = (group: string, label: string, quote: string, extra: Record<string, unknown> = {}) => ({ group, label, value: 'Yes', present: true, quote, ...extra });

test('keeps points whose quote is in the transcript, ignoring case and commas', () => {
  const got = checkPoints(answer([p('symptom', 'Bleeding in the eye', 'Hemorrhage in their right eye'), p('symptom', 'Severe headache', 'suffering from a severe headache')]), said);
  assert.deepEqual(got.map((x) => x.label), ['Bleeding in the eye', 'Severe headache']);
});

test('drops a point whose quote was never said', () => {
  const got = checkPoints(answer([p('symptom', 'Vomiting blood', 'vomiting blood since morning'), p('history', 'Diabetes', 'known diabetic')]), said);
  assert.equal(got.length, 0);
});

test('records "no fever" as said no', () => {
  const [f] = checkPoints(answer([p('symptom', 'Fever', 'No fever', { present: false })]), said);
  assert.equal(f.present, false);
  assert.equal(f.value, 'No');
});

test('never takes measurements, unknown groups or forbidden words', () => {
  const got = checkPoints(answer([
    p('symptom', 'Temperature 39', 'Temperature 39'),
    p('vital', 'Temperature', 'Temperature 39'),
    p('symptom', 'Negative for fever', 'No fever'),
  ]), said);
  assert.equal(got.length, 0);
});

test('drops a number in any group or field, keeps a duration', () => {
  const t = 'She says pressure was one eighty two over one twelve at the pharmacy. Headache for 3 days. Temperature 39.';
  const got = checkPoints(answer([
    p('history', 'BP 182 over 112', 'one eighty two over one twelve'),
    p('complaint', 'High pressure', 'pressure was one eighty two', { value: '182/112' }),
    p('symptom', 'Fever', 'Temperature 39', { value: '39' }),
    p('symptom', 'High pressure', 'pressure was one eighty two over one twelve'),
    p('symptom', 'Raised reading', 'one eighty two over one twelve'),
    p('symptom', 'Headache', 'Headache for 3 days', { value: '3 days' }),
  ]), t);
  assert.deepEqual(got.map((x) => x.label), ['Headache']);
});

test('a broken or empty answer gives no points, and duplicates are merged', () => {
  assert.deepEqual(checkPoints('not json', said), []);
  assert.deepEqual(checkPoints(null, said), []);
  const twice = checkPoints('```json\n' + answer([p('symptom', 'Headache', 'severe headache'), p('symptom', 'headache', 'a severe headache')]) + '\n```', said);
  assert.equal(twice.length, 1);
});

test('a duration in words is kept', () => {
  const got = checkPoints(answer([p('symptom', 'Cough', 'coughing for three weeks', { value: 'three weeks' })]), 'He has been coughing for three weeks now.');
  assert.equal(got.length, 1);
});
