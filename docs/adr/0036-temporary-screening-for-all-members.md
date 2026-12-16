# ADR-36. Any account with a facility may screen and refer, for the demo period

- **Status:** Accepted
- **Date:** 16 Dec 2026
- **Decided by:** Kweku (team lead). Team agreement not recorded.
- **Related:** E10-01, E10-03; NFR-SEC; [issue #190](https://github.com/ICS-Capstone-Team-6/TriageLens/issues/190)

## Context

`private.worker_facility()` guards saving a screening, reading cases, referrals and ambulance requests. It accepts only the `health_worker` role. Team accounts with another role could run a screening but could not save or refer it, which blocks demonstrating the flow.

## Options considered

1. Change each demo account's role to `health_worker`: no schema change, but the account loses its other role and each one is a manual edit.
2. Accept any active account with a facility: one migration, wider access while it lasts.

## Decision

Option 2, for the demo period only (`20261216130000_all_members_screen.sql`). An account that is disabled or has no facility is still refused.

## Consequences

- Reviewers, admins and maintainers can read their own facility's screening records and referrals, and can create and change them. Other facilities stay closed.
- The same accounts can share a consented image with their own referral. Who can read an image is unchanged.
- A reviewer can now screen and then review their own screening; monitoring counts these separately.
- This is wider than the role design. It must be undone before any real patient data is used: restore the `role = 'health_worker'` condition from `20261021183250_prosit2_cases_inferences.sql` and `20261125150000_e10_07_referral_images.sql` in a new migration. Nothing enforces this.
- The SQL tests now expect a reviewer with a facility to be allowed.

## Revisit trigger

The demo on 18 Dec 2026 is over, or any site asks to use the app with real patients, whichever comes first.
