# ADR-34. Sign out an unused phone, only when it can sign in again

- **Status:** Accepted
- **Date:** 15 Dec 2026
- **Decided by:** Kweku (team lead). Team agreement not recorded.
- **Related:** E9-03; FR-09; TRD threat table (lost or shared phone); hazard H29

## Context

A security review by another team found no session timeout and no visible sign-out. A signed-in shared phone stayed signed in for anyone who picked it up. FR-09 plans an offline PIN, which is not built. Signing in needs internet, so a timeout without it would stop screening.

## Options considered

1. No timeout; wait for the PIN.
2. Time out always, online or not.
3. Time out only when the sign-in server answers.

## Decision

Option 3, after 15 minutes without a touch or key press. The 15 minutes is a team choice, not from a standard or a clinical source.

- The last use is stored, so closing the app or locking the phone does not restart the count.
- Signing out removes the dictation draft and the unlocked referral key, as the Sign out button does.
- Dictation recording, the incoming ambulance requests screen and the unseen-request alert do not time out, because they are watched without being touched.

## Consequences

- **A phone that stays offline stays signed in.** This remains a limit until the offline PIN exists.
- A phone left on the Referrals page with ambulance requests turned on also stays signed in.
- A receiving clinician must unlock referrals again after a timeout.
- Saved cases stay on the phone and are not encrypted (no PIN yet); any signed-in user of the phone can open them.
- The server session is not revoked if the sign-out happens while the network drops.

## Revisit trigger

The offline PIN is built, or workers report being signed out during normal work.
