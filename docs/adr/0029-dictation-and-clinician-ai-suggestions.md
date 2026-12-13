# ADR-29. Dictated consults, offline key points, and clinician-only AI suggestions

- **Status:** Proposed (draft)
- **Date:** 5 Dec 2026
- **Decided by:** Proposed by Kweku. Needs team agreement; Kweku decides if there is none (Team Rules 2). The rules file and the AI panel need a clinician's sign-off before any use outside a demo.
- **Related:** new story E8-11 (swap below), E8-10 (Start screen sits on the age dial branch); TRD 3.3, 7.2, 7.3, 8, 11.3; FR-05; [ADR-6](0006-supabase-backend.md), [ADR-13](0013-modal-gpu-compute.md), [ADR-28](0028-referral-routing-and-transfer.md); hazards H22 to H27 (new)

## Context

Stakeholder questions (December 2026, UX plan in [docs/usability/ux-plan](../usability/ux-plan/README.md)) asked whether clinicians would use voice notes during a consult, and whether AI help with possible conditions and medicines would be welcome if a clinician always decides. Kweku asked for a working prototype to show in those conversations. Constraints:

- The app must keep working offline on a 2 GB Android phone (TRD 8). A medical language model cannot run there.
- TRD 3.3 says the app suggests a screening result and referral advice and does not diagnose. Ranked possible conditions and medicine suggestions go beyond that intended use.
- No real patient data in the repo, chat, dev or preview (CLAUDE.md rule 3). Audio is personal data.

## Decision

1. **Speech to text, two engines.** Online, the browser recogniser (Web Speech), live word by word; the screen says before recording that the audio goes to Google's speech service. Offline, Moonshine tiny int8 (ONNX, about 32 MB, downloaded once, SHA-256 checked, run in a worker with ONNX Runtime Web). Text appears after each pause, with a grey draft while someone talks. Typing is always possible. Audio is never stored.
2. **Key points on the phone, by rules.** A lexicon and patterns (including Ghanaian English phrasings such as "hot body" or "sugar patient") pick out age, sex, complaint, symptoms with negation and duration, vital signs, history, medicines and allergies, with the quote they came from. Every value can be changed or removed. Vital signs are highlighted green as they are heard, or amber or red when a rule flags them, so a dangerous reading is never shown in green.
3. **Next step from a versioned rules file** (`dictation-rules-v0`, status `demo_draft`): red-flag vitals and symptoms suggest Refer and the services needed; the WHO four-symptom screen suggests a TB test; with no flag the screen says "No red flags heard. This is not an all-clear". The nearest facilities with those services come from the ADR-28 directory, offline.
4. **AI suggestions only for clinicians, only online.** A `clinician` flag on the profile (not a new role, so clinicians keep every health-worker right). A Supabase Edge Function checks the flag and asks MedGemma 2 E4B (pinned revision) five times; the answers are merged and each item shows "k of 5 answers agreed", which the screen says is not a probability. The next step starts at the safer of the AI's and the rules' step. Each medicine must be approved, changed or rejected before the decision is saved. What is saved: names, doses, agreement counts, the decision, and the model, prompt and rules versions. Never the transcript.
5. **Hosting.** MedGemma runs on Modal (ADR-13), one L4 GPU that scales to zero, using the free monthly credits; vLLM 0.34, request logging off (`--no-enable-log-requests`). The Edge Function holds the key; the phone never sees it. Each clinician may ask 20 times an hour and 60 times a day, and wake the server 30 times an hour (`take_consult_ai_call`); over that, the app says how long to wait and the phone's own next step stands.
5a. **How serious, and where (amendment, 10 Dec 2026).** The AI answer opens with how serious the case sounds: the most urgent of the answers, never below the rules' step, and never below "refer" when the rules are off or broken (nothing on the phone checked the answer), red for "refer urgently", amber for "refer", and never green ("Could be managed here. Not an all-clear"). When the clinician's chosen step is a referral, the nearest facilities with the services the answers named are listed, from the cached directory. The AI names services only; distance sorts and a person picks the facility, as in ADR-28. When the rules are switched off, the review says so in an amber card ("No next step on this phone yet ... refer if unsure"), never the grey "no red flags" card; a broken rules file is a red alert. Where the AI panel is switched on (development, or a build with `VITE_FEATURE_CONSULT_AI`), the card points a clinician to MedGemma.
5b. **Notes kept while scanning (amendment, 10 Dec 2026).** Leaving dictation, for example to scan the person's chest X-ray, keeps the notes in memory only (never storage) for up to 2 hours with no change; they are cleared on any end of the session, on clear and when the app closes. On return the worker first confirms they are for the same person (H29).
6. **Start screen.** After sign-in the app opens on a choice between scanning an image and dictating.

## Options considered

- On-phone language model for suggestions: rejected (memory and speed on 2 GB RAM).
- Hosted speech for both modes: rejected (no offline use).
- Whisper tiny instead of Moonshine: larger and slower on short phrases.
- Show model probabilities: rejected; five-answer agreement is honest about what we have.

## Consequences

- **Intended use changes** for clinicians: TRD 3.3 must be updated through the change log before any real use. Until then the AI panel is for demonstrations with fake cases only.
- **Footprint:** Moonshine adds about 32 MB on first use of offline dictation, over the 60 MB total offline budget once added to the X-ray model (TRD 8). It downloads only when chosen. Recorded as a budget exception to review at G4.
- **Privacy:** online live dictation sends audio to Google. The worker tells the person and ticks a box before recording; offline mode sends nothing.
- **Scope (swap rule, Team Rules 12):** E8-11 (about 8 points) is proposed in exchange for E10-02 admin dashboard (first in the cut order) plus 5 points of Should work chosen by the team. Pending team agreement.
- **Feature switches:** the AI panel (`VITE_FEATURE_CONSULT_AI`) and the unsigned rules draft (`VITE_FEATURE_DRAFT_RULES`) are on in development and off in a real build. Turning either on in a real build is a release step that needs the sign-offs above; until then a real build shows the dictation and key points, with "rules missing" in place of a next step.
- **Clinical sign-off** needed for: the rules file values, the lexicon, the prompt, and the medicines list source (Ghana STG).
