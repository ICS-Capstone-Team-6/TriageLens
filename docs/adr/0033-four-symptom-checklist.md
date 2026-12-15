# ADR-33. The four-symptom checklist is the WHO TB screen, asked before the result

- **Status:** Accepted
- **Date:** 14 Dec 2026
- **Decided by:** Kweku (team lead; safety and ethics). No clinician has confirmed the list.
- **Related:** E8-05; TRD 6.3 (J1, J3), 7.2, FR-05; hazards H1, H2

## Context

FR-05 asks for an optional four-symptom checklist that can raise a zone and never lower it. The TRD does not name the four symptoms. The design notes say to confirm them with a clinician and not to guess. The raising rule was built (`withSymptoms`) but no screen fed it.

## Options considered

1. The WHO four-symptom TB screen: cough, fever, night sweats, weight loss. Already used by the draft dictation rules (ADR-29). Not confirmed by a clinician for this app.
2. Wait for a clinician and ship without the checklist.

## Decision

Option 1.

- The checklist is asked after the model runs and **before** any zone is shown, so a worker never sees Low risk and then a change. TRD J1 lists the result first; this changes the order of the screens, not a requirement.
- Any ticked symptom moves a Low risk condition to Unsure, for TB and for pneumonia (the existing rule). Unsure and Refer now do not change.
- "Not asked" is stored separately from "None of these".
- Ticks stay across a retake for the same age band. They are labelled as from the last photo and can be cleared for a new person, or unticked as a correction. A finished or cancelled screening clears them.
- The screening is saved on the phone, with no symptoms, before the question is asked. The answer may keep or raise the zone once.
- A change of signed-in person drops the question and any ticks.

## Consequences

- A symptom-raised Unsure result still shows the TRD 7.2 text "Retake the image, or refer", with a line saying symptoms were reported. A retake cannot make it Low risk while the ticks stay.
- Expect more Unsure results.
- The server record stores the symptoms on the case, and the image-only zones beside the final ones.
- While the question is unanswered, the case log shows an image-only Low risk as "Question not answered", with no result; Unsure and Refer now still show, and it stays that way if the app is closed. No server record is made, because there is no upload queue yet (`E9-02`).
- The monitoring page does not separate symptom-raised results from image results, so more ticks raise its Unsure share (hazard H4).

## Revisit trigger

A clinician names a different list, or usability testing shows workers tick without asking.
