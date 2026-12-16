# Demo script: three-minute video and live offline demo (E14-04)

Owner: Micheal (support: Kweku). Status: Draft, December 2026.

**Story:** E14-04. **Acceptance:** 3-minute video; offline live demo rehearsed twice; backup recording ready.

This script follows the intended use ([intended-use.md](../safety/intended-use.md)), the wording rules (TRD 7.3) and the demo data rule (TRD 12.5: the demo says on screen that it uses public or fake data only). Scope is v1.0: chest X-ray for TB and pneumonia only; eye screening was planned and is not delivered ([ADR-32](../adr/0032-drop-dr-from-v1.md)).

## Must-haves

- **Demonstration only, on screen.** Show this on the title slide, the limits slide and the live close: "TriageLens is not fit to screen patients. It is for demonstration with public or fake data only."
- **Data statement on screen.** Show this on the title slide, and as a caption whenever screening is on screen: "The demo uses public, de-identified chest X-ray images only (Shenzhen Hospital and RSNA Pneumonia sets). No real patient data is shown."
- **Public or fake data only.** Use a de-identified image from the team's local dataset copy, kept on the demo phone only. Never put a patient image in the repo, the slides or the video.
- **Offline live demo.** Screening runs on the phone with the real model in airplane mode. Sign-in, records and referrals need internet.
- **Monitoring page shown:** on screen in the video (a short clip or screenshot from an online check) and in the live demo when the venue has internet. It needs a signed-in account and internet. It shows results by condition (TB and pneumonia) and the symptom question; its score chart is TB only.
- **Allowed words only:** high risk, low risk, refer, not sure, retake. Never say diagnosis, positive, negative, healthy or "you do not have".
- **Limits spoken or shown:** neither TB nor pneumonia has been tested on an external set for this model; no Ghanaian images were used; TB calibration missed its target; phone-photo accuracy is not measured; the quality check has no learned image-type gate; the live TB score still follows image shape (aspect ratio alone AUROC 0.697 on validation); the symptom list is not confirmed by a clinician; eye screening is not delivered; the app is for demonstration only.

## Prepare the demo phone (the day before, and again on the day)

1. Use a team Android phone with the production web app: [https://triagelens-korantengnator.vercel.app/](https://triagelens-korantengnator.vercel.app/) in Chrome (HTTPS is required for the model file check). Checked on a Samsung Galaxy A16, Android 16, Chrome on 14 Dec 2026; this is not the reference phone. Re-run the phone check on the current build: the app changed after 14 Dec (symptom question, About and limits screen, per-condition monitoring, delete case). An installed PWA from the same URL works too. The APK is a fallback only after its offline behaviour is checked; its runbook notes offline gaps ([android-apk.md](../runbook/android-apk.md)).
2. While online: sign in with a team app account, wait for "Fill the frame with the film", then screen one test image. This caches the app and the 12.83 MB fp32 model (run `efficientnet_lite0_multitask_seed2_20261208T012008Z`, SHA-256 `6fd94291e26d98189b9d83568889dc4ffd505fc0411db9b622a51a07ba3fe8c1`).
3. Put one or two public chest X-ray images on the phone (Download folder) for the upload button. Pick images that pass the quality check and give a clear result. Do not use a non-X-ray grey image for the live demo: the quality check can pass it and show Not sure for both.
4. Test offline: turn on airplane mode, reload the page, screen one image, tap **Not asked** on the symptom question, then tap **Show result**. Check the result and "Saved cases on this phone". Turn airplane mode off again. The case stays on the phone. A screening done offline is not sent to the server.
5. Keep a printed chest X-ray or a second de-identified image as a spare. Check battery (at least 50%), screen brightness, and that the phone has no lockscreen PIN prompt that cannot be shown.
6. **Monitoring page:** while online and signed in, open the **Monitoring** link on the home screen (`#/monitor`). Check that the records load: screenings, quality check failures, model time on phone p95, preprocessing mismatches, zone mix, results by condition (TB and pneumonia zone counts), the symptom question, any action lines and the versions seen. Take a screenshot for the backup slide. The page needs internet and a signed-in account; in airplane mode it shows "Could not load records. Check that you are signed in." Its score chart is still TB only, so say that if you show it.

## Backup and fallback

- **Backup recording:** record the full three-minute demo on the phone or laptop before the presentation. Copy it to the presentation laptop and to a USB stick. Check it plays with no internet.
  - **If the live phone fails at the screen:**
  1. Switch to the backup recording without debugging on stage.
  2. If only the result screens need showing, use demo mode on a laptop: run `npm run dev` in `apps/pwa` and open the address it prints with `?demo` added. Demo mode is left out of the live site, so `?demo` does nothing there. It shows a banner that the results are made up. Say clearly: "These results are made up for the screen walk-through, not from the real model." Never present it as the real model.
  3. If the Monitoring page does not load (no internet or not signed in), show the monitoring screenshot slide and say it needs internet and a sign-in.
- **Never** open developer tools or raw scores on the projector.

## Three-minute video script

Record in one take if possible, with the phone screen mirrored or held to the camera. Speak slowly. Keep the data statement visible at the start and during the screening shot.

| Time | On screen | Narration |
|------|-----------|-----------|
| 0:00 to 0:20 | Title slide: "TriageLens. Chest X-ray screening support for TB and pneumonia." Demonstration-only line, data statement and team names. | "District clinics in Ghana often have nobody nearby to read a chest X-ray quickly. TriageLens is a research prototype built by four Ashesi students. It checks a chest X-ray photo for TB and pneumonia and suggests a screening result on the phone. It is not fit to screen patients: it is for demonstration with public or fake data only." |
| 0:20 to 0:40 | One line each: who it is for; who it is not for; where the data comes from. | "It is designed for trained health workers, for people aged 15 and over. It is screening support only. A clinician decides. It is not for children, not for emergencies and it does not replace a clinician or a lab test. The model was trained on public, de-identified chest X-ray sets from Shenzhen Hospital and RSNA Pneumonia. The demo uses public images only." |
| 0:40 to 1:30 | Phone in airplane mode. Camera screen. Slide to age band 35 to 44. Upload a public chest X-ray image. Quality check and "Checking" steps. | "I am on a phone with no internet. I choose the age band: 35 to 44. I upload a photo of a chest X-ray film. The app checks the image quality first. If the image is too dark, blurry or has glare, it asks for a retake and gives no result. The model runs on the phone." |
| 1:30 to 1:50 | Symptom question: "Any of these now?" with Cough, Fever, Night sweats, Weight loss, None of these and Not asked. Tap **Not asked**, then **Show result**. | "With a real person, the worker asks about four symptoms here: cough, fever, night sweats and weight loss. A tick can only raise the result, never lower it. The list is not confirmed by a clinician yet. This demo film has no patient, so I tap Not asked." |
| 1:50 to 2:15 | Result screen: case zone, TB and Pneumonia chips, message, reminder, case code. | "Here is the result. [Read the zone shown on the phone.] Both TB and Pneumonia are shown separately, and the case follows the worse condition. The app shows the reminder: 'Screening support only. A clinician decides.' The case is saved on the phone with a code." |
| 2:15 to 2:35 | Saved cases list. Then the Monitoring page (clip or screenshot from the online check while preparing). | "Saved cases work offline. The Monitoring page shows the team what phones have sent: screenings, quality failures, model time, zone mix, results by condition for TB and pneumonia, the symptom question, and any action lines. It needs internet and a sign-in. Its score chart is still TB only." |
| 2:35 to 2:50 | Slide: "Limits". | "TriageLens is not fit to screen patients. Every result is screening support only. Low risk does not rule out disease. Neither TB nor pneumonia has been tested on an external set for this model. No Ghanaian images were used. TB calibration missed its target, phone-photo accuracy is not measured, and the TB score follows image shape. The quality check cannot always tell a chest X-ray from another grey image. The symptom list is not confirmed by a clinician. Eye screening was planned and is not in this version." |
| 2:50 to 3:00 | Closing slide: live URL, repo, thank you. | "Screening runs on the phone with no internet. Sign-in, records and referrals need internet. Model, thresholds, tests and safety checks are in the repository. Thank you." |

## Live demo script (about 3 minutes on the day)

Before walking up: if the venue has internet, sign in, open Monitoring once and confirm records load. Open the app and confirm "Fill the frame with the film". Put the phone in airplane mode. Open the image picker once and cancel. Show the title slide with the demonstration-only line and the data statement on the projector, and keep the monitoring screenshot on the next slide in case the internet fails.

1. **Open (10 s):** "TriageLens is screening support for TB and pneumonia on a chest X-ray photo. It is a research prototype for demonstration with public or fake data only, not fit to screen patients. Screening runs on this phone with no internet. The demo uses public, de-identified chest X-ray images only."
2. **Monitoring (25 s):** if the venue has internet, open Monitoring and show the counts, charts, results by condition and symptom question. If the venue has no internet, show the monitoring screenshot slide. Say: "The Monitoring page shows the team what phones have sent: screenings, quality failures, model time, zone mix, results by condition for TB and pneumonia, the symptom question and any action lines. It needs internet and a sign-in. Its score chart is still TB only." Then say "Now I will turn the internet off" and put the phone in airplane mode.
3. **Screen (60 s):** show the phone is in airplane mode. Choose age band **35-44**. Tap upload, pick the public chest X-ray image. Wait for the quality check. On the symptom question, tap **Not asked** and say: "With a real person, the worker asks about four symptoms here." Then tap **Show result**.
4. **Read the result (40 s):** read the case zone, the **TB** and **Pneumonia** rows, the message and "Screening support only. A clinician decides." Point out the case code.
5. **Saved case (20 s):** tap Next person, open **Saved cases on this phone**, open the case. "The case is saved on the phone. A screening done offline is not sent to the server."
6. **Close with limits (30 s):** "TriageLens is not fit to screen patients. It is for demonstration with public or fake data only. It is designed for people aged 15 and over, not for emergencies, and a clinician decides. Low risk does not rule out disease. Neither TB nor pneumonia has been tested on an external set for this model. No Ghanaian images were used. TB calibration missed its target, phone-photo accuracy is not measured, the TB score follows image shape, and the symptom list is not confirmed by a clinician. Eye screening is not in this version."
7. **If asked about numbers:** quote only the model card or report. Do not give a number that is not written there. If unsure, say "I will send the exact number from the model card."

## Short answers for questions

- **Is this a diagnosis?** "No. It suggests a screening zone. A clinician decides."
- **Can clinics use it now?** "No. It is a research prototype for demonstration with public or fake data only. It has not been tested on Ghanaian images or with health workers."
- **Does it work offline?** "Screening works on the phone with no internet after one online set-up. Sign-in, records and referrals need internet."
- **What about the monitoring page?** "It shows what phones have sent: screenings, quality failures, model time on phone p95, preprocessing mismatches, zone mix, results by condition for TB and pneumonia, the symptom question, action lines and versions. It needs internet and a sign-in. Its score chart is TB only."
- **What about eye screening?** "Planned and not delivered in v1.0. We report that plainly."
- **How accurate is it?** "See the model card. On the one-time internal test, TB AUROC was 0.985 and pneumonia 0.874. Neither TB nor pneumonia has an external result for this model. TB calibration missed its target."
- **What data did you use?** "Public, de-identified datasets. No Ghanaian images were used. No real patient data in the demo, the repo or the preview."

## Design choices: options considered and why

Use this table for "why did you choose..." questions. Every number here comes from the model card and the report; do not quote numbers from outside those documents.

| Question | Options considered | What we chose | Why (evidence) |
|----------|--------------------|---------------|----------------|
| Why an app you open in the browser instead of a native app? | Native Android app; cross-platform framework; PWA | PWA in React, TypeScript and Vite (also wrapped as a test APK) | One codebase; installs from the browser with no app store; screening works offline after one load (sign-in, records and referrals need internet); checked on a Samsung Galaxy A16, not the reference phone (ADR-1, ADR-12). |
| Where does the model run? | Cloud inference; on the phone with ONNX Runtime Web | On the phone in a Web Worker | Works with no internet; patient images stay on the phone unless shared with a referral; the model file is SHA-256 checked before use (ADR-2, ADR-10, H7). |
| Why EfficientNet-Lite0 and not MobileNetV3-Large? | Bake-off of the two backbones | EfficientNet-Lite0 | Validation AUROC tied: 0.912 (sd 0.008) vs 0.924 (sd 0.014) over three seeds; EfficientNet-Lite0 lost about half as much accuracy in int8; smaller file (ADR-3, ADR-15, ADR-18). |
| Why one model with two outputs and not two models? | One two-task network; separate TB and pneumonia networks | One two-task network with masked loss | Inside the ADR-4 tolerance of 0.02 AUROC: TB 0.9188 vs 0.922 (-0.0032); pneumonia 0.8808 vs 0.8804 (+0.0004). One download, one inference (ADR-4). |
| Why 95/95 thresholds and not the 90% sensitivity target? | Keep 95/95; relax screen-out to the 90% target for TB; keep the app on the TB-only thresholds | Keep 95/95 for both conditions (approved 10 Dec 2026) | Fewer missed cases; cuts chosen on validation only. Cost: Not sure share 35.1% TB and 42.9% pneumonia; TB calibration missed its target (ECE 0.139 vs 0.05 target). ADR-20, ADR-31. |
| Why fp32 and not int8 (8-bit)? | fp32; static int8 QDQ; static int8 QOperator | fp32, 12.83 MB | int8 TB AUROC drop 0.0347 [0.0004, 0.0718] is above the 0.03 floor; pneumonia passes at 0.0081; one model ships at one precision; fp32 fits the 15 MB budget (ADR-5, ADR-18, PR #165). |
| Why stretch images to 320 by 320 instead of padding? | Resize with padding (TRD); stretch | Stretch (`cxr-pre-2`) | Image shape alone reached 0.801 validation AUROC on Shenzhen; TB films were cropped narrower, so stretching removed that shortcut for the TB-only model. The live two-task TB score shows it again: aspect ratio alone 0.697 on validation (model card, PR #174). Every run logs a shape check (ADR-16). |
| Why these data sets? | Shenzhen TB plus RSNA pneumonia; add TBX11K; include Kermany children | Shenzhen v2 (TB) plus RSNA v1 (pneumonia), patient-level splits | Kermany paediatric set excluded (TRD 9.2). Adding TBX11K lowered external Montgomery AUROC from 0.887 to 0.734 (paired difference -0.153, 95% CI -0.252 to -0.061), so it was dropped (ADR-23). 76 RSNA films matched TBX11K and 932 films under 15 were removed. No Ghanaian images yet (limitation). |
| Why is eye screening not in v1.0? | Train and ship it by 18 Dec; ship it as experimental; leave it out | Leave it out of v1.0 and say so in the report and demo | The DR model is built but not trained; DR data licences are not verified; no time to train, evaluate and safety-review it safely; the baseline scope is reduced by ADR-32. |
| Which symptoms, and why? | WHO four-symptom TB screen; wait for a clinician | WHO four: cough, fever, night sweats, weight loss | A tick turns Low risk into Not sure and never lowers a result. No clinician has confirmed the list (ADR-33). |
| Why did a grey non-X-ray image get a result? | Learn a modality gate; keep the heuristic quality gate only | Heuristic quality gate; no learned modality gate | E4-03 was not built. A grey non-X-ray image passed the quality gate and got Not sure for both in our one test. Access stays limited to signed-in team accounts, and the gap is stated as a limit (ADR-19, H3). |

## Rehearsal checklist

Rehearse the whole live demo twice, offline, on the same phone and laptop that will be used on the day. Write the date and initials.

- [ ] Rehearsal 1: date ____ initials ____. Offline screening passed, data statement shown, under 3 minutes.
- [ ] Rehearsal 2: date ____ initials ____. Offline screening passed, fallback recording played.
- [ ] Backup recording ready on laptop and USB.
- [ ] Monitoring screenshot/slide ready (or venue internet checked and Monitoring opened once).
- [ ] Demo phone charged and airplane-mode test repeated on the morning of the presentation.
- [ ] Signed in just before the demo. An online phone signs out after 15 idle minutes (ADR-34), so sign in again, wait for "Fill the frame with the film", then go offline. Sign in again before recording the video.
- [ ] Current build re-checked on the phone after the 15 Dec changes (symptom question, About and limits screen, monitoring).
- [ ] Data statement slide and demonstration-only line checked.
