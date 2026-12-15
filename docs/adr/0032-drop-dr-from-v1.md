# ADR-32. Eye screening (referable diabetic retinopathy) is not part of v1.0

- **Status:** Accepted
- **Date:** 14 Dec 2026
- **Decided by:** Kweku (team lead and product owner; owns scope and DR data), 14 Dec 2026, using the team lead's final call (Team Rules 2). This changes Must requirements, for which Team Rules 12 asks for team agreement; no agreement from the other members is recorded.
- **Related:** E3-01, E3-02, E4-03, E11-01; TRD 3.3, 3.4, FR-04, Appendix A; Team Rules 11; ADR-26, ADR-30 (DR data); hazards H1, H10

## Context

The baseline plans three conditions: TB and pneumonia on chest X-rays, and referable diabetic retinopathy (DR) on retinal images. On 14 Dec 2026, four days before gate G4:

- The DR model is built but not trained (`ml/train/dr_model.py`, `E3-02`). No DR target in TRD 3.4 has been measured.
- The app has no retinal capture, DR inference or DR result.
- Model freeze was planned for the start of Sprint 4, and no new features start in this sprint (Sprint Plan 3.5).
- In the [licence register](../../ml/manifests/licence-register.md), APTOS 2019 and EyePACS are still "To verify". The DDR replacement is only proposed (ADR-30), and IDRiD download access is unverified. Messidor-2 and mBRSET have not been requested.

A DR model trained and evaluated in the time left could not meet the Definition of Done for a model version (Team Rules 5.3).

## Options considered

1. **Train and ship DR by 18 Dec.** Keeps the baseline scope. It would need training, export, external tests, thresholds, app work and safety review in four working days.
2. **Ship a DR screen labelled experimental.** Shows the idea in the demo, but puts an unvalidated result in front of a health worker (H1, H10).
3. **Leave DR out of v1.0 and say so.** Keeps claims to what was measured. The project delivers two of its three conditions.

## Decision

Option 3. v1.0 screens chest X-rays for TB and pneumonia only. It accepts no retinal images and shows no DR result, and the report and demo state that DR was planned and not delivered.

This is a removal. No story is added in its place.

## Consequences

**Requirements**

- TRD 3.3: intended use covers chest X-rays of people aged 15 and over. The retinal image and "adults with diabetes" clauses no longer apply to v1.0.
- TRD 3.4: the two DR rows are reported as "Not measured, not delivered". The targets are not edited or deleted.
- FR-04: the retinal model clause does not apply to v1.0.
- Team Rules 11 asks for external validation of all three conditions. For DR this is not met. This ADR does not change what TB and pneumonia still owe.

**Stories**

- `E3-02` (3 points) is closed as not delivered. It does not count as done in the Must-points metric.
- `E3-01` stops where it is. The pipeline and model code stay in `ml/` with their tests, unused by the app.
- `E4-03` stays. The gate still has to refuse images that are not chest X-rays, including retinal images.
- `E11-01` covers chest X-ray sets only.

**Other decisions**

- ADR-26 and ADR-30 (DR data) are not pursued for v1.0. No DR weights are released, so the open DDR share-alike question does not need an answer for v1.0.

**Documents to update**

- `README.md`, `docs/ai-context.md`, `CLAUDE.md` and `docs/safety/intended-use.md`, so none of them says the product screens for DR. The intended-use page changes through this ADR and its change-log row.
- `docs/safety/hazard-log.md`: H1 and other rows that name DR.
- The ML report (`E14-01`), system report (`E14-03`), user guide (`E14-05`) and demo script (`E14-04`).
- The project board and issues for `E3-01` and `E3-02`.

**No app code changes.** Referral services such as "eye clinic" stay: a worker picks them when referring, and they are not a screening result.

## Revisit trigger

Work on the project continues after 18 Dec 2026, a DR training source has a filled licence row that allows use, and an external DR test set can be downloaded.
