// Triage zones for one condition (TRD 7.2, ADR-20). Pure and tested: src/lib/triage.test.ts.
// Rules:
//  - a failed quality check gives no zone, only a retake reason (zone 'retake' in the record);
//  - score at or above the refer threshold -> refer_now;
//  - score strictly below the screen-out threshold -> low_risk (a tie goes to unsure,
//    toward refer, never toward reassurance);
//  - anything else, or any invalid input, -> unsure.
// Thresholds come only from the versioned thresholds file (config.ts), never literals here.

export type Zone = 'refer_now' | 'unsure' | 'low_risk' | 'retake';

export interface Thresholds {
  version: string;
  screenOut: number; // probability
  refer: number; // probability
}

export function sigmoid(logit: number): number {
  // Invalid model output stays unknown; -Infinity must not become a low-risk zero.
  if (!Number.isFinite(logit)) return Number.NaN;
  return 1 / (1 + Math.exp(-logit));
}

export function zoneFor(probability: number, t: Thresholds, qualityPassed: boolean): Zone {
  if (!qualityPassed) return 'retake';
  if (!Number.isFinite(probability) || probability < 0 || probability > 1) return 'unsure';
  if (!validThresholds(t)) return 'unsure';
  if (probability >= t.refer) return 'refer_now';
  if (probability < t.screenOut) return 'low_risk';
  return 'unsure';
}

export function validThresholds(t: Pick<Thresholds, 'screenOut' | 'refer'>): boolean {
  return (
    Number.isFinite(t.screenOut) && Number.isFinite(t.refer) &&
    t.screenOut > 0 && t.refer < 1 && t.screenOut <= t.refer
  );
}

// Symptoms (FR-05, TRD 7.2): an optional checklist can raise a zone, never lower it.
// Any symptom ticked against a low score is a contradiction, so low_risk becomes unsure.
// Refer now and unsure are never lowered, and a retake stays a retake (no zone without a
// good image). The list is the WHO four-symptom TB screen (ADR-33): the team lead's choice,
// not yet confirmed by a clinician.
export const SYMPTOMS = ['cough', 'fever', 'night_sweats', 'weight_loss'] as const;
export type Symptom = (typeof SYMPTOMS)[number];

export function withSymptoms(zone: Zone, symptomsTicked: number): Zone {
  if (zone === 'low_risk' && !(symptomsTicked === 0)) return 'unsure';
  return zone;
}

// Two conditions share one image (E2-03, ADR-4). Each condition has its own cuts in the
// versioned file. The case zone is the worst condition zone (TRD 7.2): refer_now beats
// unsure, unsure beats low_risk. A failed quality check gives no zone at all, so a retake
// in any condition makes the whole case a retake.
export type Condition = 'tb' | 'pneumonia';

export interface ConditionThresholds {
  tb: Thresholds;
  pneumonia: Thresholds;
}

const SEVERITY: Record<Zone, number> = { retake: 3, refer_now: 2, unsure: 1, low_risk: 0 };

export function caseZone(zones: Partial<Record<Condition, Zone>>): Zone {
  if (zones.tb === undefined && zones.pneumonia === undefined) return 'retake';
  // A condition with no zone (for example a model with no pneumonia output) is treated as
  // unsure, never low risk: missing input must never reassure (NFR-SAFE-02).
  const values: Zone[] = [zones.tb ?? 'unsure', zones.pneumonia ?? 'unsure'];
  if (values.includes('retake')) return 'retake';
  return values.reduce<Zone>((worst, z) => (SEVERITY[z] > SEVERITY[worst] ? z : worst), 'low_risk');
}

export interface CaseZones {
  conditions: Record<Condition, Zone>;
  case: Zone;
}

export function zonesForCase(
  scores: Record<Condition, number>,
  t: ConditionThresholds,
  qualityPassed: boolean,
  symptomsTicked = 0,
): CaseZones {
  const conditions: Record<Condition, Zone> = {
    tb: withSymptoms(zoneFor(scores.tb, t.tb, qualityPassed), symptomsTicked),
    pneumonia: withSymptoms(zoneFor(scores.pneumonia, t.pneumonia, qualityPassed), symptomsTicked),
  };
  return { conditions, case: caseZone(conditions) };
}
