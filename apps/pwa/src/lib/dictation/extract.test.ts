// Offline extractor (E8-11): made-up consultations only, never real patient words.
import { describe, expect, it } from 'vitest';
import { extract, type Finding } from './extract';
import { normaliseNumbers, wordsToNumber } from './numbers';

const get = (t: string, id: string): Finding | undefined => extract(t).findings.find((f) => f.id === id);
const val = (t: string, id: string) => get(t, id)?.value;

describe('spoken numbers', () => {
  it.each([
    [['thirty', 'eight', 'point', 'one'], 38.1],
    [['one', 'eighteen'], 118],
    [['one', 'hundred', 'and', 'eighteen'], 118],
    [['seventy', 'six'], 76],
    [['ninety', 'five'], 95],
    [['nine'], 9],
  ])('%j -> %d', (w, n) => { expect(wordsToNumber(w)).toBe(n); });

  it('keeps positions so quotes point at the spoken words', () => {
    const raw = 'BP one eighteen over seventy six today';
    const n = normaliseNumbers(raw);
    expect(n.text).toBe('BP 118 over 76 today');
    const f = get(raw, 'vital:bp')!;
    expect(f.value).toBe('118/76 mmHg');
    expect(f.quote).toBe('BP one eighteen over seventy six');
  });
});

describe('the Moonshine test sentence', () => {
  const t = '34-year-old man, coughed for three weeks, worse at night, fever and night sweats, he has lost weight, blood pressure 118 over 76, pulse 96, temperature 38.1, oxygen 95%.';
  it('finds bio data, symptoms with duration and all vitals', () => {
    expect(val(t, 'bio:age')).toBe('34 years');
    expect(val(t, 'bio:sex')).toBe('Male');
    expect(val(t, 'symptom:cough')).toBe('3 weeks');
    expect(val(t, 'symptom:fever')).toBe('Yes');
    expect(val(t, 'symptom:night_sweats')).toBe('Yes');
    expect(val(t, 'symptom:weight_loss')).toBe('Yes');
    expect(val(t, 'vital:bp')).toBe('118/76 mmHg');
    expect(val(t, 'vital:pulse')).toBe('96 per min');
    expect(val(t, 'vital:temp')).toBe('38.1 °C');
    expect(val(t, 'vital:spo2')).toBe('95 %');
  });
  it('lists what was not said', () => {
    expect(extract(t).missing.map((m) => m.key)).toEqual(['medicines', 'allergies']);
  });
});

describe('unusual ways of saying vitals', () => {
  it.each([
    ['His pressure was 140 on 90.', 'vital:bp', '140/90 mmHg'],
    ['BP is 150 by 95', 'vital:bp', '150/95 mmHg'],
    ['b.p. 132/84', 'vital:bp', '132/84 mmHg'],
    ['she came at 128 over 80 this morning', 'vital:bp', '128/80 mmHg'],
    ['heart is racing at 118', 'vital:pulse', '118 per min'],
    ['temp of 39 degrees', 'vital:temp', '39 °C'],
    ['sats 91 on room air', 'vital:spo2', '91 %'],
    ['breathing 28 breaths per minute', 'vital:rr', '28 per min'],
    ['respiratory rate is 24', 'vital:rr', '24 per min'],
    ['she weighs 52 kilos', 'vital:weight', '52 kg'],
    ['random blood sugar 11.2', 'vital:glucose', '11.2 mmol/L'],
    ['temperature thirty eight point five', 'vital:temp', '38.5 °C'],
  ])('%s', (t, id, v) => { expect(val(t, id)).toBe(v); });

  it('marks a number that cannot be that vital as "check", never drops it (H22)', () => {
    const p = get('pulse 960', 'vital:pulse')!;
    expect(p.check).toBe(true);
    expect(p.nums).toBeUndefined();
    expect(get('temperature 102', 'vital:temp')?.value).toBe('102? check'); // Fahrenheit said
    const mixed = get('temperature 37, recheck temperature 102', 'vital:temp')!; // never dropped beside a good reading
    expect(mixed.check).toBe(true);
    expect(mixed.value).toBe('37 °C; also heard 102? check');
    expect(get('pressure was 20 over 300', 'vital:bp')?.check).toBe(true);
  });

  it('keeps every reading, latest last (H23)', () => {
    const bp = get('BP 85/50, repeated BP 120/80', 'vital:bp')!;
    expect(bp.value).toBe('85/50, then 120/80 mmHg');
    expect(bp.nums).toEqual([120, 80]);
    expect(bp.readings?.map((r) => r.nums)).toEqual([[85, 50], [120, 80]]);
  });
});

describe('Ghanaian English phrasings', () => {
  it.each([
    ['He has hot body since yesterday', 'symptom:fever', '1 day'],
    ['my chest is paining me', 'symptom:chest_pain', 'Yes'],
    ['running stomach for 2 days', 'symptom:diarrhoea', '2 days'],
    ['she is getting thin', 'symptom:weight_loss', 'Yes'],
    ['the whole body is paining', 'symptom:body_pains', 'Yes'],
    ['he has no strength', 'symptom:tiredness', 'Yes'],
    ['sugar patient for ten years', 'history:diabetes', 'Yes'],
  ])('%s', (t, id, v) => { expect(val(t, id)).toBe(v); });
});

describe('negation never turns into a symptom', () => {
  it('reads "no fever" as absent', () => {
    expect(get('Cough, no fever.', 'symptom:fever')?.present).toBe(false);
    expect(get('Cough, no fever.', 'symptom:cough')?.present).toBe(true);
  });
  it('carries one negation across a list', () => {
    const t = 'Denies fever, chills or night sweats.';
    for (const k of ['fever', 'chills', 'night_sweats']) expect(get(t, `symptom:${k}`)?.present).toBe(false);
  });
  it('stops the negation at a new verb', () => {
    expect(get('No fever, has a cough for 2 weeks', 'symptom:cough')?.value).toBe('2 weeks');
  });
  it('a present mention wins over an earlier absent one', () => {
    expect(get('No cough at first. Now coughing for a week.', 'symptom:cough')?.present).toBe(true);
  });
  it('reads "no known diabetes" as none known', () => {
    expect(val('No known diabetes.', 'history:diabetes')).toBe('None known');
  });
  it('coughing blood is its own symptom, not also a plain cough', () => {
    const f = extract('He is coughing blood.').findings.map((x) => x.id);
    expect(f).toContain('symptom:cough_blood');
    expect(f).not.toContain('symptom:cough');
  });
});

describe('medicines, allergies and complaints', () => {
  it('finds medicines taken and allergies, without mixing them', () => {
    const t = 'She takes metformin and amlodipine. Allergic to penicillin.';
    const ids = extract(t).findings.map((f) => f.id);
    expect(ids).toEqual(expect.arrayContaining(['medicine:metformin', 'medicine:amlodipine', 'allergy:penicillin']));
    expect(extract(t).missing.map((m) => m.key)).not.toContain('allergies');
  });
  it('records "no known drug allergies" and "not on any medication"', () => {
    const t = 'No known drug allergies. Not on any medication.';
    expect(val(t, 'allergy:none')).toBe('None known');
    expect(val(t, 'medicine:none')).toBe('None');
    expect(extract(t).missing.map((m) => m.key)).not.toContain('allergies');
  });
  it('picks out the main complaint', () => {
    expect(val('Patient complains of cough and chest pain. BP 120/80.', 'complaint:main')).toBe('Cough and chest pain');
  });
  it('handles an empty or partial transcript (live updates)', () => {
    expect(extract('').findings).toEqual([]);
    expect(extract('blood pressure 1').findings).toEqual([]);
  });
});

describe('bleeding, eyes and consciousness (from phone testing)', () => {
  const t = 'They have a hemorrhage in their right eye and they are currently suffering from a severe headache. Possible internal bleeding.';
  it('finds the eye bleed, internal bleeding and the headache', () => {
    expect(val(t, 'symptom:eye_bleeding')).toBe('Yes');
    expect(val(t, 'symptom:internal_bleeding')).toBe('Yes');
    expect(val(t, 'symptom:headache')).toBe('Yes');
  });
  it.each([
    ['she is bleeding heavily', 'symptom:bleeding'],
    ['he vomited blood this morning', 'symptom:bleeding'],
    ['haemorrhage after delivery', 'symptom:bleeding'],
    ['pain in their left eye', 'symptom:eye_pain'],
    ['sudden loss of vision', 'symptom:vision_loss'],
    ['he collapsed at home and is drowsy', 'symptom:confusion'],
    ['pain in their chest', 'symptom:chest_pain'],
  ])('"%s" -> %s', (s, id) => { expect(get(s, id)).toBeDefined(); });
  it('marks "no bleeding" as said no, not yes', () => {
    expect(val('no bleeding, no fever', 'symptom:bleeding')).not.toBe('Yes');
  });
});
