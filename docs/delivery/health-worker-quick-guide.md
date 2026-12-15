# TriageLens: quick guide for health workers

Research prototype, not a medical device. December 2026. Version 1.0 is for demonstration with public or fake data only. Do not use it for patients yet.

**Screening support only. A clinician decides.**

## What it does

TriageLens checks a photo of a chest X-ray film and gives a screening result for TB and for pneumonia. It runs on the phone. After one online set-up, the core screening flow works with no internet.

- **Who it is for:** trained health workers at primary-care and district facilities, for people aged 15 and over.
- **Who it is not for:** children under 15; emergencies; eye (retinal) checks, which are not in this version; anyone who needs a clinician or a lab test. It does not replace a clinician or a lab test.
- **Where the data comes from:** the model was trained on public, de-identified chest X-ray sets, Shenzhen Hospital (TB) and RSNA Pneumonia (pneumonia). No patient names or IDs are used. The photo stays on the phone unless you choose to share it with a referral.

## Before you start

1. Sign in with the clinic account while you have internet.
2. On the first use, wait until the screen says "Fill the frame with the film". This means the model is ready on the phone. This first set-up needs internet.
3. After that, the app works with no internet. Turn the phone sideways or find good light if the screen is hard to read.

## Step by step

1. **Choose the age band** on the camera screen: "How old is the person?" For **Under 15**, the shutter and upload turn off. Do not use it for children. Follow your usual care for the child.
2. **Photograph the film or upload an image.** Fill the frame with the film. Hold the film against a bright window or light box. Keep the phone still. Keep glare off the film.
3. **Wait for the quality check.** If the photo is not clear enough, the app shows **Retake** with one reason (for example too dark, too bright, glare, blurred, not framed, too small). No result is made from that image. Fix the problem and take the photo again, or upload another image.
4. **Answer the symptom question.** Ask about cough, fever, night sweats and weight loss. Tick what they have, or choose **None of these** or **Not asked**. A tick can raise a result, never lower it.
5. **Read the result.** Each condition gets its own result: **TB** and **Pneumonia**. The case result follows the worse condition. The screen also shows the reminder "Screening support only. A clinician decides."
6. **Save the case.** A case code like `TL-7K3MPQ` appears. The case is saved on this phone under **Saved cases on this phone**. Tap **Refer** to choose a facility. If there is no signal, follow your clinic's usual referral process.

## What the result means and what to do

| On screen | Message on screen | What to do |
|-----------|-------------------|------------|
| **Refer now**, TB | High risk on this scan. Refer for a TB confirmation test. | Refer for a TB confirmation test, following your clinic's process. |
| **Refer now**, Pneumonia | Possible pneumonia. Assess the patient and refer per protocol. | Assess the patient and refer per protocol. |
| **Not sure** | Not sure. Retake the image, or refer. | Retake the photo if you can, or refer. If you ticked a symptom, a retake will not give Low risk. Refer. |
| **Low risk** | Low risk on this scan. This does not rule out disease. If symptoms continue, test or refer. | Follow normal care. If symptoms continue, test or refer. |

A coloured band, an icon and the words always appear together. Do not read the result from colour alone.

## Limits to remember

- It is for demonstration with public or fake data only. Do not use it for patients yet.
- It is support for screening only. A clinician decides. Do not use it as the only basis for a decision.
- It is designed for chest X-rays of people aged 15 and over. It is not for children.
- It is not for emergencies. If a person is very unwell, get help at once.
- Eye (retinal) checks are not in this version.
- Neither TB nor pneumonia has been tested on an external set for this model. No Ghanaian images were used.
- It has not been tested with health workers.
- Accuracy on phone photos has not been measured yet. Low risk does not rule out disease. If symptoms continue, test or refer.
- The quality check cannot always tell a chest X-ray from another grey image. If the image is not a chest X-ray, do not use the result.
- The TB result follows the shape of the image: aspect ratio alone reached AUROC 0.697 on validation.
- The symptom list (cough, fever, night sweats, weight loss) has not been confirmed by a clinician.
- A screening done offline is not sent to the server later.
- If you are not sure what a result means, refer the person or ask a clinician.
