# Product

<!-- impeccable:product-schema 1 -->

## Platform

web (installable PWA, also wrapped for Android with Capacitor)

## Stack

React 19, TypeScript, Vite, Tailwind v4 and shadcn/ui (radix base) for the redesign. Plain `sky.css` still styles the screens that have not moved yet.

## Users

Trained health workers at district clinics in Ghana, on a low-end Android phone (2 GB RAM), often offline, often in bright light, working through a queue of patients. Clinicians and supervisors who review cases, referrals and monitoring on a phone or a laptop. Not patients.

## Product Purpose

TriageLens runs on the phone with no internet, checks a chest X-ray photo for image quality, and suggests Refer now, Not sure, or Low risk for TB and pneumonia (ages 15 and over). It is a nine-week capstone research prototype for screening support only. It does not diagnose. A clinician decides. Success is a nurse getting a clear, safe next step in seconds, and never being falsely reassured.

## Positioning

Offline-first AI screening that fails toward referral: uncertainty moves toward refer or retake, symptoms can raise a result and never lower it, and every result says "Screening support only. A clinician decides."

## Constraints

- Allowed result words: high risk, low risk, refer, not sure, retake. Never: diagnosis, positive, negative, healthy, "you do not have".
- Zones always show colour plus icon plus words; zone words at least 7:1 contrast.
- Every control at least 48px tall (NFR-USAB-02).
- No real patient data in the repo, chat, dev or preview.
- App shell at most 300 KB gzip; runs on a 2 GB phone.
- Demonstration only: not fit to screen patients.
