# Engagement: changes for review

**For:** Kweku (UX, safety and ethics lead; owner of the files below). **From:** Chelsea. **Date:** 16 Dec 2026. **Status:** For review. Nothing listed here has been changed yet.

## Why this exists

The team ran one interview with a health worker (with a short app demonstration) and a stakeholder survey of 3 district-hospital doctors. The presentation now uses them (slides 2 and 9 of [presentation-outline.md](presentation-outline.md)), and their findings are written up as roles in [personas.md](../usability/ux-plan/personas.md).

Several documents still say that no interviews or human-subject work took place. If the panel reads the report after the talk, they will see the conflict. Please review each item, change the wording as you see fit, and tick it.

Keep every change free of identifying details: roles and counts only, no names, facility names or response timestamps (Team Rules 8). Scope stays v1.0: chest X-ray, TB and pneumonia, ages 15 and over.

## Questions to answer first

1. **Dates.** In which month were the interview and the survey run? The rubric asks for dates, and slide 9 shows "to confirm".
2. **Ethics route.** The report says no ethics approval or exemption was received. How was this engagement cleared (for example, an exemption, or the supervisor's approval for a course activity)? The answer goes in the report, 4.7, and in [irb-checklist.md](../ethics/irb-checklist.md).
3. **Voice consent.** Slide 9 says the dictation consent tick follows the survey answer that speech should go online only if the person is told and agrees. Please confirm that link.

## Changes to make

| # | File and place | Says now | Proposed change | Why |
|---|----------------|----------|-----------------|-----|
| 1 | [Report](../report/system-design-hci-safety.md), 1. Summary | "No usability evidence exists. No ethics approval was received, so no sessions with health workers were run" | "Engagement: one interview with a health worker, with an app demonstration, and a survey of 3 district-hospital doctors. No usability test and no SUS score yet." | Conflicts with slides 2 and 9 |
| 2 | Report, 3.5 Usability evidence | "None ... So no interviews and no usability rounds took place" | Rename to "Engagement and usability evidence". Add counts, roles and consent method; the two changes traced to what was said (Low risk wording; referral cards with last-confirmed dates); then keep the SUS table as Not measured | Same; the rubric asks for two traced changes |
| 3 | Report, 3.5, last paragraph | "The only outside observation is Team 1's manual testing" | Remove "only"; keep Team 1 as a second source | No longer true |
| 4 | Report, 4.7 Ethics | "No approval or exemption was received, so no human-subject work was done" | State how the interview and survey were cleared (question 2), and how consent was taken: a consent tick before the survey, with no contact details asked; verbal consent at the start of the interview, with a de-identified transcript | Conflicts; consent is part of the rubric |
| 5 | Report, 4.6 Limitations | "No usability evidence" | "No usability test with nurses or community health workers, and no SUS score; engagement so far is 4 people, 3 of them doctors" | Accurate limit |
| 6 | Report, 4.8 Open items | "Say plainly that no usability sessions took place, and tell the supervisor" | Replace with "Record the interview and survey (dates, consent) and tell the supervisor" | The task has changed |
| 7 | [Safety case](../safety/safety-case.md), 3. Limitations | "No usability evidence. No ethics approval was received, so no sessions were run." | Same wording as item 5 | Conflicts |
| 8 | Safety case, 4, rows H2, H22, H29; report 4.3, H2 | "not tested with users" | Keep, if accurate: the demonstration showed the result cards, not a usability test. Consider adding "shown to one health worker" to H2 | Check it is still true |
| 9 | [synthesis.md](../usability/ux-plan/synthesis.md) | Empty template | Fill participants (roles only), findings with counts, and the two design implications | Evidence for slide 9 |
| 10 | [UX-plan README](../usability/ux-plan/README.md) | synthesis.md "Empty until interviews" | Update the status once item 9 is done | Out of date |
| 11 | [clinic-contacts.md](../ethics/clinic-contacts.md) | One row, "Not contacted" | One row per contact: facility type, district, region, role, status Interviewed or Surveyed. No names | Record of contact |
| 12 | [irb-checklist.md](../ethics/irb-checklist.md) | Nothing ticked | Tick what applies, with evidence (question 2) | Ethics record |
| 13 | [personas.md](../usability/ux-plan/personas.md) | New draft by Chelsea | Review: check the "(engagement)" lines against the transcript and survey, and that nothing identifies anyone | You own UX |

## After the changes

Run `python3 scripts/check_links.py` and `npx markdownlint-cli2 "**/*.md"`, then tell Chelsea, so slide 9 can quote the final wording and dates.
