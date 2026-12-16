# Record the demo video on an Android phone (E14-04)

**You take the photo and you do the dictation.** The script does everything else. It drives the phone over USB, records each scene of the three-minute video in
[demo-script.md](../../docs/delivery/demo-script.md), and joins them with a title slide,
the data statement and a limits slide. Use public, de-identified X-rays only. Never commit
the images or the video.

## Let an agent do it

Open Claude Code (or another coding agent) in the repo on your laptop, with the phone plugged in, and paste:

```text
Record our demo video by following scripts/demo-recording/README.md. My public chest X-ray is at <PATH>.
Do the setup checks, make the dark copy, and run a rehearsal with --dry. Do not do the real run yourself:
I run it in my own terminal, because it needs me to take the photo and speak. If a step fails, look at out/failure.png and fix record.mjs; never
remove the made-up facility check or the Refer now and Retake checks. After my real run, stitch, play out/demo.mp4
and tell me its length and anything that looks wrong. Do not ask for or type my password.
```

## Once, on the laptop

1. Pull the latest code. Install [Node](https://nodejs.org) 22, Google Chrome, ffmpeg and adb
   (macOS: `brew install node ffmpeg android-platform-tools`).
2. `cd scripts/demo-recording && npm install`

## Once, on the phone

1. Settings, About phone, tap **Build number** seven times. In Developer options turn on **USB debugging**.
2. Plug in, accept the prompt on the phone. `adb devices` must list one device.
3. In Chrome open <https://triagelens-korantengnator.vercel.app/>. **You** sign in, with a clinic account that can review.
4. Allow the **camera** and **microphone** for the site.
5. Open the map once, and screen one test image, so the app and model are saved on the phone.
6. Charge to 50% or more. Keep the screen unlocked.

## Images

```sh
ffmpeg -i xray.png -vf "lutrgb=r=val*0.08:g=val*0.08:b=val*0.08" dark.png
```

The X-ray must read **Refer now**. The script stops if it does not.

## Run

Rehearse on the laptop (no phone; results are made up and nothing is sent). In one terminal
run `npm ci && npm run dev` in `apps/pwa`, then:

```sh
node record.mjs --dry --url http://localhost:5173/ --xray xray.png --dark dark.png
```

## Your two turns

The laptop says when it is your turn (on Windows or Linux, watch the terminal). Run the script in your own terminal.

- **Photo:** have the public X-ray open full screen on the laptop, or printed. Point the phone at it and tap the shutter.
  Never photograph a real patient's film. Keep faces and the room out of shot: the camera view is recorded.
  A photo of a screen may fail the quality check or read differently (phone-photo accuracy is not measured).
  After three tries the script uses the saved file.
- **Dictation:** read the sentence shown in the terminal, then tap **Finish** on the phone.

Waiting time is recorded too, so be ready, or the video runs over three minutes.
To have the script do both (saved file, laptop voice), add `--auto`.

The real run takes about three minutes. Sign in again just before it (the app signs out after 15 idle minutes). Do not touch the phone.

```sh
node record.mjs --xray xray.png --dark dark.png
node stitch.mjs
```

The video is `out/demo.mp4`. If recording fails to start on your phone, add `--size 720x1560`.

## Voiceover

`adb screenrecord` records no sound. Either talk over the video afterwards, or record one clip per scene
as `voice/01.m4a` to `voice/11.m4a` and run `node stitch.mjs` again. A clip longer than its scene is cut off.
The lines are the second argument of each `scene(...)` call in `record.mjs`.

## What to know

- Each real run adds screenings, a referral, a review and Monitoring counts to the **live** backend.
- The script sends referrals only to facilities whose names start with TEST or FAKE.
- The offline screening and the dark image use saved files, handed to the upload input, so no file picker shows.
- Each extra photo try also adds to the live backend.
- Monitoring shows failed checks as a **percentage**, which may move little or not at all after one more. Watch that scene before you say it did.
- Screenings done offline are not sent, so they do not appear in Monitoring.
