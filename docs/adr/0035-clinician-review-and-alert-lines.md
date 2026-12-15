# ADR-35. Clinician review on the phone, and monitoring alert lines

- **Status:** Accepted
- **Date:** 15 Dec 2026
- **Decided by:** Kweku (team lead). Team agreement not recorded; no clinician has confirmed the flow.
- **Related:** E10-01, E13-04; FR-10, FR-11; journey J5; hazard H30

## Context

FR-10 lets a reviewer confirm or correct a result and add a note. The story depended on sync (`E9-02`), which is not built, and the app does not store images. The monitoring page showed numbers with no action attached.

## Decision

- A profile with the clinician flag or the `reviewer` role reviews a case **on the phone that screened it**, with the film in hand, by choosing Refer now, Not sure or Low risk, with an optional note.
- A review never changes the app's result. Every review is kept. The most urgent one is shown first and on the case list, even after a later lower one; a lower one never replaces the app's result.
- Reviews are stored on the phone and, when the case is on the server, in an append-only table without the note. The app's zone is read by the server from its own record.
- The monitoring page shows review counts to clinicians, reviewers and admins, and warnings at the lines in [monitoring.md](../runbook/monitoring.md), which the team lead approves as team choices.

## Consequences

- No review queue across phones. A review and its note are visible only on the phone, to anyone later signed in on it.
- A Refer now chosen by mistake cannot be removed, only followed by another review.
- Counts cover all time and all model versions, one per case and reviewer.
- A case screened offline is never on the server, so its review is not counted.
- Agreement is weak evidence: the reviewer sees the app's result first, and may be the person who screened (counted separately).
- FR-11 is only partly met: counts per facility, not by week.

## Revisit trigger

Sync is built, or a clinician tries the flow.
