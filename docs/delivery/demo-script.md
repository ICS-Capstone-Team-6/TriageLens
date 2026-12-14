# Demo script: three-minute video and live offline demo (E14-04)

Owner: Micheal (support: Kweku). Status: Draft, December 2026.

**Story:** E14-04. **Acceptance:** 3-minute video; offline live demo rehearsed twice; backup recording ready.

This script follows the intended use ([intended-use.md](../safety/intended-use.md)), the wording rules (TRD 7.3) and the demo data rule (TRD 12.5: the demo says on screen that it uses public or fake data only). Scope is v1.0: chest X-ray for TB and pneumonia only; eye screening was planned and is not delivered ([ADR-32](../adr/0032-drop-dr-from-v1.md)).

## Must-haves

- **Data statement on screen.** Show this wording on the title slide, and as a caption whenever screening is on screen: "The demo uses public, de-identified chest X-ray images only (Shenzhen Hospital and RSNA Pneumonia sets). No real patient data is shown."
- **Public or fake data only.** Use a de-identified image from the team's local dataset copy, kept on the demo phone only. Never put a patient image in the repo, the slides or the video.
- **Offline live demo.** The phone runs the real model with airplane mode on.
- **Allowed words only:** high risk, low risk, refer, not sure, retake. Never say diagnosis, positive, negative, healthy or "you do not have".
- **Limits spoken or shown:** no external pneumonia validation yet; TB calibration missed its target; phone-photo accuracy is not measured; the quality check has no learned image-type gate; the 4-symptom checklist is not wired; eye screening is not delivered.

## Prepare the demo phone (the day before, and again on the day)

1. Use a team Android phone with the production web app: [https://triagelens-korantengnator.vercel.app/](https://triagelens-korantengnator.vercel.app/) in Chrome (HTTPS is required for the model file check). Verified on a Samsung Galaxy A16, Android 16, Chrome on 14 Dec 2026. An installed PWA from the same URL works too. The APK is a fallback only after its offline behaviour is checked; its runbook notes offline gaps ([android-apk.md](../runbook/android-apk.md)).
2. While online: sign in with a team app account, wait for "Fill the frame with the film", then screen one test image. This caches the app and the 12.83 MB fp32 model (run `efficientnet_lite0_multitask_seed2_20261208T012008Z`, SHA-256 `6fd94291e26d98189b9d83568889dc4ffd505fc0411db9b622a51a07ba3fe8c1`).
3. Put one or two public chest X-ray images on the phone (Download folder) for the upload button. Pick images that pass the quality check and give a clear result. Do not use a non-X-ray grey image for the live demo: the quality check can pass it and show Not sure for both.
4. Test offline: turn on airplane mode, reload the page, screen one image, check the result and "Saved cases on this phone". Turn airplane mode off again. The case stays on the phone.
5. Keep a printed chest X-ray or a second de-identified image as a spare. Check battery (at least 50%), screen brightness, and that the phone has no lockscreen PIN prompt that cannot be shown.

## Backup and fallback

- **Backup recording:** record the full three-minute demo on the phone or laptop before the presentation. Copy it to the presentation laptop and to a USB stick. Check it plays with no internet.
- **If the live phone fails at the screen:**
  1. Switch to the backup recording without debugging on stage.
  2. If only the result screens need showing, open `?demo` (for example `https://triagelens-korantengnator.vercel.app/?demo`). It shows a banner that the results are made up. Say clearly: "These results are made up for the screen walk-through, not from the real model." Never present it as the real model.
- **Never** open developer tools or raw scores on the projector.

## Three-minute video script

Record in one take if possible, with the phone screen mirrored or held to the camera. Speak slowly. Keep the data statement visible at the start and during the screening shot.

| Time | On screen | Narration |
|------|-----------|-----------|
| 0:00 to 0:20 | Title slide: "TriageLens. Offline chest X-ray screening support for TB and pneumonia." Data statement in small print. Team names. | "District clinics in Ghana often wait days for a chest X-ray to be read. TriageLens is a research prototype built by four Ashesi students. It checks a chest X-ray photo for TB and pneumonia and suggests a screening result, on the phone, with no internet." |
| 0:20 to 0:40 | One line each: who it is for; who it is not for; where the data comes from. | "It is for trained health workers, for people aged 15 and over. It is screening support only. A clinician decides. It is not for children, not for emergencies and it does not replace a clinician or a lab test. The model was trained on public, de-identified chest X-ray sets from Shenzhen Hospital and RSNA Pneumonia. The demo uses public images only." |
| 0:40 to 1:40 | Phone in airplane mode. Camera screen. Slide to age band 35 to 44. Upload a public chest X-ray image. Quality check and "Checking" steps. | "I am on a phone with no internet. I choose the age band: 35 to 44. I upload a photo of a chest X-ray film. The app checks the image quality first. If the image is too dark, blurry or has glare, it asks for a retake and gives no result." |
| 1:40 to 2:10 | Result screen: case zone, TB and Pneumonia chips, message, reminder, case code. | "Here is the result. [Read the zone shown on the phone.] Both TB and Pneumonia are shown separately, and the case follows the worse condition. The app shows the reminder: 'Screening support only. A clinician decides.' The case is saved on the phone with a code." |
| 2:10 to 2:35 | Saved cases list. Then a slide: "Limits". | "Saved cases work offline. Now the limits. Every result is screening support only. Low risk does not rule out disease. Pneumonia has no external validation yet, TB calibration missed its target, and accuracy on phone photos has not been measured. The quality check cannot always tell a chest X-ray from another grey image. Eye screening was planned and is not in this version." |
| 2:35 to 3:00 | Closing slide: live URL, repo, thank you. | "TriageLens runs fully on a low-end Android phone with no internet. Model, thresholds, tests and safety checks are in the repository. Thank you." |

## Live demo script (about 3 minutes on the day)

Before walking up: airplane mode on; open the app; confirm "Fill the frame with the film"; open the image picker once and cancel; show the data statement slide on the projector.

1. **Open (10 s):** "TriageLens is screening support for TB and pneumonia on a chest X-ray photo. It runs on this phone with no internet. The demo uses public, de-identified chest X-ray images only."
2. **Screen (60 s):** show the phone is in airplane mode. Choose age band **35-44**. Tap upload, pick the public chest X-ray image. Wait for the quality check and result.
3. **Read the result (40 s):** read the case zone, the **TB** and **Pneumonia** rows, the message and "Screening support only. A clinician decides." Point out the case code.
4. **Saved case (20 s):** tap Next person, open **Saved cases on this phone**, open the case. "The case is saved on the phone. Reloading keeps it."
5. **Close with limits (30 s):** "It is for people aged 15 and over, not for emergencies, and a clinician decides. Low risk does not rule out disease. Pneumonia has no external validation yet, TB calibration missed its target, phone-photo accuracy is not measured, and eye screening is not in this version."
6. **If asked about numbers:** quote only the model card or report. Do not give a number that is not written there. If unsure, say "I will send the exact number from the model card."

## Short answers for questions

- **Is this a diagnosis?** "No. It suggests a screening zone. A clinician decides."
- **Does it work offline?** "Yes, after one online set-up. We showed it in airplane mode."
- **What about eye screening?** "Planned and not delivered in v1.0. We report that plainly."
- **How accurate is it?** "See the model card. On the one-time internal test, TB AUROC was 0.98 and pneumonia 0.87. TB calibration missed its target, and pneumonia has no external validation yet."
- **What data did you use?** "Public, de-identified datasets. No real patient data in the demo, the repo or the preview."

## Rehearsal checklist

Rehearse the whole live demo twice, offline, on the same phone and laptop that will be used on the day. Write the date and initials.

- [ ] Rehearsal 1: date ____ initials ____. Offline screening passed, data statement shown, under 3 minutes.
- [ ] Rehearsal 2: date ____ initials ____. Offline screening passed, fallback recording played.
- [ ] Backup recording ready on laptop and USB.
- [ ] Demo phone charged and airplane-mode test repeated on the morning of the presentation.
- [ ] Data statement slide checked (public or fake data only).
