# Personas (E8-01)

Owner: Kweku (UX). Status: Draft, 16 Dec 2026. Scope: v1.0 only, a chest X-ray for TB and pneumonia, for people aged 15 and over ([ADR-32](../../adr/0032-drop-dr-from-v1.md), [TRD 3.3](../../planning/01_TRD.md)).

Each persona is a role, not a person. No names, facility names, dates of contact or other details that could identify a participant appear here (Team Rules 8).

**Sources.**

- [TRD 6.1 and 6.2](../../planning/01_TRD.md): users and operating context.
- One semi-structured interview with a health worker at a rural health centre, with a short app demonstration. Verbal consent at the start; the transcript is de-identified and kept off the repo.
- A stakeholder survey: 3 doctors at district hospitals. Each ticked a consent statement before the first question; the form asked for no contact details.

Lines marked **(engagement)** come from the interview or survey. Lines marked **(assumed)** come from the TRD and have not been checked with people in that role.

## P1. Health worker at a rural health centre (the user)

- **Work:** sees patients, takes the history, checks signs, decides who to refer. Records are mostly on paper, with a referral book. Patients are followed up by phone (engagement).
- **Setting:** no specialist on site, so some cases must be referred elsewhere (engagement). A low-end Android phone with little storage; internet and power come and go (assumed, TRD 6.2).
- **Can take a chest X-ray image but cannot read it** (assumed, TRD 6.1).
- **Needs:** a clear result and what to do next; a place to refer that can actually help; something that works offline.
- **On an uncertain result:** "further labs" after Not sure, and again after Low risk with a cough that continues (engagement).
- **Worst outcome:** sends home a person with TB; or loses trust in the tool after too many retakes.

## P2. Doctor at a district hospital (refers on, and receives referrals)

- **Work:** 20 to 40 patients a day for most, over 60 for some (engagement, 3 respondents).
- **Chooses where to refer by:** services available, cost to the person, transport, distance, free beds and whether NHIS is accepted (engagement).
- **Wants:** three facilities to choose from, not one (all 3 respondents); service and bed information that someone keeps up to date (2 of 3 said a facility could update it daily, 1 said maybe).
- **On an uncertain result:** still refer, do further investigations, or monitor. None said to send the person home (engagement).
- **Worry:** an AI tool can be consistent and still wrong (engagement).
- **Worst outcome:** swamped by unneeded referrals, or a person arrives where the service or bed is not available.

## P3. Person aged 15 or over with a cough for weeks (affected, never uses the app)

- **Situation:** has travelled to the clinic; may not afford a wasted second trip (assumed).
- **Needs:** to be referred early if at risk; to be sent somewhere that has the test or bed; privacy, because TB carries stigma (assumed).
- **On voice notes:** the respondents said a person's speech should go to an online service only if the person is told and agrees (engagement, all 3).
- **Worst outcome:** told Low risk while TB goes untreated, or sent on a costly trip to the wrong place.
- **Not interviewed.** This persona is built from the TRD and from what health workers said about their patients.
