# Final presentation outline (ICS 591)

Owner: Chelsea (deck). Status: Draft, 16 Dec 2026, for the presentation on Thu 17 Dec 2026. **Story:** `E14-04`.

The slot is 19 minutes: 12 minutes to present, including the recorded demo, then 6 minutes of questions and 1 minute to change over. The panel stops us at 12 minutes. This outline plans **11 min 30 s**, so the four speaker changes have 30 seconds of slack.

Every number here comes from a document in this repository, linked in the slide. Do not put a number on a slide that is not in the model card, the report or the benchmark (TRD 12.5). Allowed result words only: high risk, low risk, refer, not sure, retake (TRD 7.3).

## Running order

Speakers are a **proposal** that follows each person's role (Team Rules 2). Change them at the run-through if needed, but every member must present a real part.

| # | Slide | Rubric line (points) | Speaker | Time | Clock at end |
|---|-------|----------------------|---------|------|--------------|
| 1 | The problem and why it matters | Problem, context and cost of failure (8) | Kweku | 1:00 | 1:00 |
| 2 | Who it affects: stakeholders and personas | Stakeholder map (5); cost of failure | Kweku | 0:45 | 1:45 |
| 3 | Recorded demo | Demonstration (15) | Micheal | 3:00 | 4:45 |
| 4 | Architecture | Architecture and trade-offs (10) | Chelsea | 0:45 | 5:30 |
| 5 | Three trade-offs | Architecture and trade-offs | Chelsea | 0:45 | 6:15 |
| 6 | Evaluation: model and system | Evaluation and monitoring (12) | Chelsea | 0:45 | 7:00 |
| 7 | Monitoring: signal, line, action | Evaluation and monitoring | Nana Yaw | 0:45 | 7:45 |
| 8 | AI-specific threats and findings | Security and residual risk (15) | Nana Yaw | 2:00 | 9:45 |
| 9 | Engagement and what it changed | Engagement (10) | Kweku | 1:00 | 10:45 |
| 10 | For a clinic manager: should you use it? | Communicating (5) | Micheal | 0:45 | 11:30 |
| 11 | Questions (stays up during Q&A) | Delivery and defence (20) | All | | |

Speaker time: Kweku 2:45, Micheal 3:45, Chelsea 2:15, Nana Yaw 2:45. Handovers: 2 to 3, 3 to 4, 6 to 7, 8 to 9, 9 to 10.

## Slide by slide

### 1. The problem and why it matters (Kweku, 1:00)

Only the problem and its setting. Nothing about how TriageLens works yet: that comes in the demo.

**On the slide**

- **The problem.** District clinics in Ghana often take chest X-rays but have nobody nearby to read them quickly. Radiologists are few, and most work in big cities ([TRD 2](../planning/01_TRD.md)).
- **The setting.** The person holding the X-ray is a community health nurse, trained to take images but not to read them. They work on a low-end Android phone (2 GB of memory, often a cracked screen, little storage), in bright light with glare on the film, with patients waiting, and the internet can be off for days ([TRD 6.1, 6.2](../planning/01_TRD.md)).
- **Why it matters.** TB and pneumonia are treatable when found early and dangerous when missed ([TRD 2](../planning/01_TRD.md)). A person with TB who is not referred gets sicker and can infect their family and community while waiting.
- **The numbers that show the size of the gap** (two at most, each with its source on the slide):
  - TB in Ghana: estimated new cases a year, and the share never found or reported. **Source needed:** WHO Global Tuberculosis Report, Ghana country profile.
  - Radiologists in Ghana: how many, and where they work. **Source needed:** a published count (for example a Ghana or WHO workforce source).
  - These are not in the repository. Do not put a number on the slide until it has a source we have read (CLAUDE.md: never guess clinical claims).
- **What success would look like** (one line, so it can be measured): catch at least 9 in 10 people with TB (85% at the least) while clearing at least 7 in 10 people without it, the WHO triage target, on X-rays from other hospitals ([TRD 3.4](../planning/01_TRD.md)).
- Footer on every slide: "Research prototype. Demonstration with public data only. A clinician decides."

**Say:** "Today the X-ray exists, but the person who can read it is hours away. The cost of that delay falls on the patient."

**Likely question:** "Why Ghana, and why these two diseases?" Answer: the team is in Ghana; the clinics already take chest X-rays; both diseases are treatable if found early; public chest X-ray data exists to train on.

### 2. Who it affects: stakeholders and personas (Kweku, 0:45)

Two halves on one slide: three personas on the left, the stakeholder map on the right. The "who pays if it fails" column covers the rubric's "who bears the cost when it is wrong". Scope is v1.0 only: chest X-ray, TB and pneumonia, ages 15 and over.

**Personas** (full text in [personas.md](../usability/ux-plan/personas.md)). Roles, not people: no names, facility names or contact dates on the slide. Small print on the slide: "From one interview with a health worker, a survey of 3 district-hospital doctors, and TRD 6. P3 was not interviewed."

| Persona | Day to day | Needs from the tool | Worst outcome for them |
|---------|------------|---------------------|------------------------|
| P1. Health worker at a rural health centre (the user) | Paper records and a referral book; no specialist on site; cannot read an X-ray | A clear result and what to do next; a place to refer that can help; works offline | Sends home a person with TB |
| P2. Doctor at a district hospital (refers and receives) | 20 to 40 patients a day, some over 60 | Three facilities to choose from, with services and free beds kept up to date | Swamped by unneeded referrals |
| P3. Person 15 or over with a cough for weeks (never uses it) | Travelled to the clinic; a second trip costs money | Early referral to a place that has the test; privacy | Told Low risk while TB goes untreated |

**Stakeholder map**

| Group | Who, specifically | Needs | Who pays if it fails |
|-------|-------------------|-------|----------------------|
| End users | Nurses, physician assistants and community health workers at rural health centres and district hospitals | A clear "refer or not" and where to refer | Wrong referral, time lost to retakes, lost trust |
| Affected, not users | People 15 and over with chest symptoms, and their families and communities | Early referral to a facility with the service; privacy | A missed case: late treatment and spread. A wrong referral: travel cost and worry |
| Operators | Facility staff who keep services and free beds up to date; clinicians who review results | A simple update; a clear record of reviews | Stale facility data sends people to the wrong place |
| Data subjects | People whose X-rays and voice notes are processed; people in the Shenzhen, RSNA and India X-ray sets | Consent before voice notes; lawful, de-identified use | Voice sent online without consent; re-identification |
| Regulators | Ghana Health Service, Ashesi IRB, Data Protection Commission (Act 843) | Approval before patient use | Use without approval |
| Partners | Google speech service (online dictation); district hospitals that receive referrals | Clear data terms; referrals they can handle | A data breach; referrals beyond capacity |

**Likely question:** "Who is affected but never uses it?" The person being screened and their family. They bear a wrong Low risk or a referral to a place without the service, and never touch the app. Also the people in the training data.

### 3. Recorded demo (Micheal, 3:00)

Play the video from a **local file** on the presentation laptop, with sound. Micheal says two lines before pressing play: "This is the live app on a Samsung Galaxy A16, using public de-identified X-rays only. Watch for when it holds back: a poor image gets Retake and no result, a borderline score gets Not sure, under 15 is refused, and a model file that fails its check gives no result."

That second line covers the rubric's "says when the system defers, degrades or declines to act", which moved here from slide 1.

**What the video must show** (2 min 50 s; the rubric asks for all three parts in one recording):

| Time | Part | What the viewer sees |
|------|------|----------------------|
| 0:00 to 1:00 | Normal case | Airplane mode on. Age band 35 to 44. Upload a public chest X-ray. Quality check passes. Symptom question: Not asked. Result: case zone, TB and pneumonia rows, "Screening support only. A clinician decides." Case saved with a code. |
| 1:00 to 1:45 | Failure on purpose | Upload a dark or blurred film photo. The app shows **Retake**, the reason, and **no zone**. Say why: a result from a bad image would be meaningless (hazard H3). |
| 1:45 to 2:50 | Monitoring reacts | Back online. Open Monitoring. The quality-failure warning line appears because the failure just pushed the share over 30% (see the set-up below). Show the line's action: "Check lighting and film handling; retrain users." |

**Set-up so the monitoring reacts on camera** (Nana Yaw and Micheal, before recording): on the demo clinic, with a clean record history, screen 21 passing images and 9 failing images (30 records, 30% failures, which is on the line, not over it). The normal case and the failure in the video make 32 records with 10 failures (31%), so the warning appears. Fewer than 30 scored screenings means the drift and Not sure lines stay quiet, so only this warning shows ([alerts.ts](../../apps/pwa/src/lib/alerts.ts), [monitoring.md](../runbook/monitoring.md)). **To confirm:** that the monitoring page counts only the demo clinic's latest 100 records, and that retakes are saved to the server when online (the code saves them: `App.tsx`). Alternative, if issue #181 is applied in time: a reviewer marks a Low risk case as Refer now, which raises the "reviewer miss" warning on one case.

**Do not show:** a grey image that is not an X-ray. It can pass the quality check (a known limit, H3), and it is a limit to state, not to demonstrate.

**Likely question:** "What happens when the system isn't confident?" Answer: it says Not sure and asks for a retake or a referral; it never falls back to Low risk. On validation, 35.1% of TB films and 42.9% of pneumonia films land in Not sure. That is the price of the safety rule ([ADR-31](../adr/0031-multitask-thresholds-v1.md)).

**Likely question:** "What did the user see in that failure case, and why?" Answer: Retake, the reason (for example too dark), and no zone, because a result from an unusable image could be falsely reassuring.

### 4. Architecture (Chelsea, 0:45)

**On the slide:** [architecture-v1.png](../figures/architecture-v1.png), full width.

**Say, pointing at the red box:** "Only numbers cross this line. A 320 by 320 image goes in. A TB score, a pneumonia score and a feature map come out. The zone is set outside the model, by plain code that we can test line by line. The quality check before the model is rules, not AI." Then: "The other red boxes are the dictation models. None of them is in the screening path or can change a zone."

### 5. Three trade-offs (Chelsea, 0:45)

From the [report, 2.3.1](../report/system-design-hci-safety.md). One line each on the slide:

| Choice | What we gained | What we gave up |
|--------|----------------|-----------------|
| Model on the phone, not a server (engineering and privacy) | Works offline; the X-ray never leaves the phone; 295.6 ms p95 on the A16 | Small model only; we cannot see errors; offline screenings never reach monitoring |
| Ship fp32, not int8 (ML) | TB accuracy: int8 lost 0.035 AUROC, over the 0.03 floor | 12.83 MB download instead of about 3.5 MB |
| Hash check, not signature (security) | A wrong model file gives no result; built in days | Whoever can change the web deploy can swap the model, hash and cuts together |

**Likely question:** "What did you give up by choosing this?" Each row answers it. Backup: the 95/95 thresholds (slide B4).

### 6. Evaluation: model and system (Chelsea, 0:45)

**On the slide**

| Evidence | Result | Source |
|----------|--------|--------|
| Internal test, TB (93 films, same hospital) | AUROC 0.985 (95% CI 0.960 to 0.999); no TB film in Low risk | [model card](../model-cards/cxr-tb-pneu-multitask-seed2.md) |
| Internal test, pneumonia (4,300 films) | AUROC 0.874 (0.863 to 0.886); 94.9% kept out of Low risk, just below the 95% rule | model card |
| Other hospitals (earlier TB-only model) | Montgomery AUROC 0.887, but sensitivity 0.702 (0.573 to 0.805): **below the 85% floor** | [TB-only card](../model-cards/cxr-tb-m2-slice.md) |
| On the phone | Model time p95 295.6 ms, budget 2,500 ms (A16, not the reference phone) | [benchmark](../benchmarks/2026-12-11-samsung-galaxy-a16-fp32.md) |
| People | 1 interview with an app demo, a survey of 3 doctors (slide 9); Team 1 tested the app by hand, 18 Nov to 9 Dec. No usability test, no SUS score | [personas](../usability/ux-plan/personas.md), [report 2.6](../report/system-design-hci-safety.md) |

**Say:** "The internal numbers are strong because the test films come from the same hospitals as training. The other-hospital result is the honest one: the ranking held, but the threshold did not travel."

### 7. Monitoring: signal, line, action (Nana Yaw, 0:45)

Four rows from [monitoring.md](../runbook/monitoring.md):

| Signal | Line | What happens |
|--------|------|--------------|
| Reviewer says Refer now where the app said Low risk | Any one case | Team lead told that day; incident procedure |
| Input drift (PSI) on shape, brightness or texture | 0.2 or more, after 30 screenings | ML lead checks capture; do not rely on Low risk until checked |
| Not sure share | Over 60%, after 30 | ML lead checks recent capture conditions |
| Model time p95 | Over 4 s, after 30 | Roll back |

**Say:** "Model time comes from the requirements, and drift uses the PSI 0.2 line already on the page. The other lines are team choices made on 15 Dec, not clinical standards. A warning is all that happens by itself: a person acts."

**Likely question:** "Why that threshold, and what happens when it trips?" Answer from the row, and say the lines are not tuned on real use yet.

### 8. AI-specific threats and findings (Nana Yaw, 2:00)

Risks that exist because there is a model. Each with what we did and how we know. Sources: [hazard log](../safety/hazard-log.md), [safety case](../safety/safety-case.md), [report 2.6](../report/system-design-hci-safety.md).

| Surface | Finding | Status | How we know |
|---------|---------|--------|-------------|
| Shortcut learning | TB score follows image shape: aspect ratio alone AUROC 0.697 on validation | Accepted for demo; stated as a limit | Shape check logged on every run (ADR-16) |
| Domain shift | Other-hospital TB sensitivity 0.70 to 0.78, below the 85% floor; no Ghanaian images | Accepted for demo; not fit for patients | External tests (H4) |
| Wrong input | No image-type gate: a grey non-X-ray image passed the quality check and got Not sure | Accepted; access limited to team accounts | Seen in live testing, 14 Dec (H3) |
| Model tampering | Hash check binds model and thresholds; no signature | Mitigated in part; signing not built | `config.test.ts` (H7) |
| Language model output | MedGemma could state a diagnosis or invent a symptom | Mitigated: forbidden words hidden; every point must quote the transcript; feature off in real builds | Server and phone tests (H26, H28) |
| Data leaving the phone | Dictated audio goes to Google; text goes to MedGemma | Kept open: consent wording not ethics-reviewed | H27 |

Not tested by anyone: adversarial images and model inversion (Team 1 marked them out of scope). Say so.

**Likely question:** "Which finding still worries you most?" Answer: domain shift. On other hospitals' X-rays the model missed more TB than our floor allows, and we have no Ghanaian images. That is why the safety case says not fit for patients.

### 9. Engagement and what it changed (Kweku, 1:00)

**Real contact, with numbers** (no names, facility names or personal details on the slide):

- 1 semi-structured interview with a health worker at a rural health centre, with a short app demonstration (the Low risk and Not sure cards, and the retake flow).
- 1 survey: 3 doctors at district hospitals.
- **Dates: to confirm** (Kweku). The rubric asks for them; use the month the interview and survey were run.

**Change 1: what a Low risk result tells the worker to do.**

- *What they said:* after Not sure, "further labs". After Low risk with a cough that continues, "further labs" again. In the survey: still refer, further investigations, or monitor. Nobody said to send the person home.
- *What we changed:* Low risk is never presented as an all-clear. The card says "Low risk on this scan. This does not rule out disease. If symptoms continue, test or refer." Not sure says "Retake the image, or refer." ([en.json](../../apps/pwa/src/strings/en.json))

**Change 2: where to refer.**

- *What they said:* they choose by services available, cost, transport, distance, free beds and NHIS. All 3 said three facilities is the right number. 2 of 3 said a facility could keep services and beds up to date daily; 1 said maybe.
- *What we changed:* the referral screen shows the nearest facilities that have the service the person needs, with free beds. Because one doctor was unsure about daily updates, every card shows when its information was last confirmed: services older than 90 days say "Check by phone first", and beds older than 24 hours say "Call first" ([ADR-28](../adr/0028-referral-routing-and-transfer.md)). Cost and NHIS are **not** shown yet: say so.

**Also from the survey:** all 3 said a person's voice should go to an online speech service only if the person is told and agrees. Dictation now needs a tick, "I told the person I am taking voice notes", and the hint says the speech goes to Google when online.

**Consent and personal data:** survey respondents ticked a consent statement before the first question, and the form asked for no contact details. The interviewee gave verbal consent at the start of the recording, and the transcript is de-identified. Nothing that identifies a participant or a facility is in the slides, the repo or the demo.

**Limits to say:** 4 people, 3 of them doctors. No nurse or community health worker has used the app in a clinic, and there is no SUS score.

**Likely question:** "What did a stakeholder say that changed your design?" "Further labs": so Low risk tells the worker to test or refer if symptoms continue, and never reads as an all-clear.

### 10. For a clinic manager: should you use it? (Micheal, 0:45)

Plain words, no jargon. Draft text for the slide:

> **What it does.** A health worker photographs a chest X-ray. The phone says Refer now, Not sure, or Low risk for TB and for pneumonia, in a few seconds, with no internet.
>
> **What it does not do.** It cannot tell anyone they have TB or pneumonia. A clinician decides. It is not for children or emergencies.
>
> **Should you use it tomorrow? No.** It has not been tested on X-rays from Ghana. On other hospitals' X-rays it missed more TB than we accept. We have spoken with four health workers, but none has used it with patients, and it has no Ghana Health Service approval.
>
> **What comes next.** A test with five nurses and community health workers; a check on X-rays from Ghana; then, with approval, a small pilot at one district hospital and one rural health centre, where a clinician reviews every result and staff give feedback each month.

**Likely question:** "Should anyone use this tomorrow?" No, and the slide says why. Also: "The AI can be consistent and still wrong", in a surveyed doctor's words, is a good line to close on.

### 11. Questions

Keep the architecture diagram small in a corner. Everyone answers: the person whose part it is answers first, then anyone can add.

## Backup slides (after the questions slide)

| # | Backup | Source |
|---|--------|--------|
| B1 | Full metrics table, including India DA and DB (AUROC 0.846 and 0.908) and the int8 table | [model cards](../model-cards/README.md), [ml/export/README.md](../../ml/export/README.md) |
| B2 | Full hazard dispositions: 2 mitigated, 16 accepted for demo only, 12 kept open | [safety case 4](../safety/safety-case.md) |
| B3 | Full monitoring table (8 lines) | [monitoring.md](../runbook/monitoring.md) |
| B4 | 95/95 thresholds: 47 of 49 TB kept out of Low risk on validation (95.9%, 95% CI 86.3 to 98.9); cost 35.1% Not sure; TB calibration missed (ECE 0.139) | [ADR-31](../adr/0031-multitask-thresholds-v1.md) |
| B5 | Engagement log: interview and survey (counts, roles, consent), survey answers behind the two changes, Team 1's 7 findings with responses | [personas.md](../usability/ux-plan/personas.md), [report 2.6](../report/system-design-hci-safety.md) |
| B6 | What was planned and not built: eye screening (ADR-32), image-type gate, int8, signing, offline upload queue | [handover pack 5](handover-pack.md) |
| B7 | Monitoring page screenshot, in case the video fails | Take it during the demo set-up |

## Before Thursday

| Task | Owner | Status |
|------|-------|--------|
| Seed the demo clinic and record the 3-minute video (normal, failure, monitoring reacting) | Micheal, Nana Yaw | Not started |
| Copy the video to the presentation laptop and a USB stick; check sound | Micheal | Not started |
| Build the slides from this outline | Chelsea | Not started |
| Confirm the AI switches are off in the production build (needed for slide 8) | Nana Yaw | Open (H23 to H28) |
| Timed run-through at 12 minutes or less, with handovers | All | Not started |
| Everyone reads slides 6, 8 and 9, since anyone may be asked | All | Not started |
