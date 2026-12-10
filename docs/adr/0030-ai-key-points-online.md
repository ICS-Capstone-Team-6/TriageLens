# ADR-30. MedGemma key points when online, the word list offline

- **Status:** Proposed (draft)
- **Date:** 10 Dec 2026
- **Decided by:** Proposed by Kweku. Needs team agreement; Kweku decides if there is none (Team Rules 2). Off in real builds until accepted and the consent text is checked.
- **Related:** story E8-11; amends [ADR-29](0029-dictation-and-clinician-ai-suggestions.md) points 2 and 4; TRD 3.3, 7.2, 7.3; hazards H22, H23, H27, H28 (new)

## Context

In phone testing (10 Dec 2026) the dictation key points missed "haemorrhage in the right eye" and "internal bleeding". The key points come from a fixed word list (ADR-29 point 2). It works offline and is easy to check, but it misses anything it does not list. MedGemma, which already runs for clinicians (ADR-29 point 4), understands any wording. Kweku asked for MedGemma to find the key points when the phone is online, with the word list as the offline backup.

## Decision

1. **The word list always runs first,** live while recording and offline. Nothing about it changes.
2. **On review, when online and only when the speech was recorded with online speech, MedGemma reads the transcript once** (one answer, temperature 0, prompt `keypoints-prompt-v1`) and returns key points in five groups: complaint, symptom, history, medicine, allergy. This is for any signed-in, active worker, not only clinicians. It gives key points only: no conditions, medicines or next step. Notes recorded "On this phone" or typed never go to MedGemma, because the consent text promises that nothing leaves the phone (H27).
3. **Nothing the person did not say.** Each point must quote the transcript. The server drops any point whose quote is not in the transcript, and the phone checks again. A point is shown as "MedGemma, from" the quoted words, and the worker can change or remove it like any other.
4. **The word list wins.** A MedGemma point is added only when its words were not already a key point. MedGemma never adds a measurement or a number, in any group or field (only a duration such as "3 days"): numbers stay with the word list and its range checks, so a dangerous reading is never shown as fine (H1, H8). The server and the phone both check this.
5. **It can only raise the next step.** A MedGemma point named like a word-list symptom (for example "Convulsions") gets that symptom's key, so the red-flag rules can see it. Nothing it adds can remove a flag (TRD 7.2). A MedGemma "said no" on a word-list symptom is not shown: the word list reads negation itself, and a wrong "no" could hide a red flag that was said (H28).
6. **Offline, or when MedGemma cannot answer,** the screen says the key points come from the word list only.
7. **Limits and privacy.** A separate limit of 30 key-point calls an hour and 150 a day per worker (`take_consult_ai_call('extract')`). The transcript is sent to the Edge Function and the model server and not stored, as in ADR-29. The consent hint says that online, MedGemma reads the text.
8. **Versions.** The model and prompt versions show under the notes, and copied notes mark each MedGemma point.
9. **Switch.** `VITE_FEATURE_AI_KEYPOINTS`, off in real builds, on in development.

## Options considered

- **Keep the word list only and keep adding words.** Free and offline, but it will always miss new wording. Kept as the offline backup.
- **MedGemma for clinicians only (the ADR-29 limit).** Health workers do most consults, so they would not gain.
- **MedGemma for all key points, replacing the word list when online.** Loses the live highlights and the range checks on vital signs, and depends on the network for safety signals. Rejected.

## Consequences

- Better key points online for any wording, with the quote shown so they can be checked.
- Health workers now see AI output (key points only). This widens ADR-29's clinician-only limit and needs team agreement. It also touches the intended use (TRD 3.3) and `docs/safety/intended-use.md`: key points are note-taking help, not a screening result, but a worker may trust them too much (automation bias, as in H25). The quote under each point and the word list that still runs are the checks; usability sessions should watch for this. The TRD 3.3 change-log entry for ADR-29 must cover this before any real use.
- About one model call per consult; on Modal's free credits this is small next to the five-answer suggestion.
- New hazard H28: a MedGemma key point is wrong or misleading.
