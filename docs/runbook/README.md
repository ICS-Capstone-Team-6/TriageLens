# Operations runbook

Procedures for operating TriageLens (TRD 14.3). Owner: Nana Yaw (E14-02). Deploy, Roll back and Handle an incident were drafted on 15 Dec 2026 from the repository and Vercel settings, **for Nana Yaw to check; the roll back steps have not been tried**. The other sections are still placeholders. Do not invent commands.

Never put secrets, keys or tokens in this folder (Team Rules 6).

## Deploy

**Web app (Vercel, root `apps/pwa`).**

1. Open a pull request into `main`. Wait for every check to pass and check the Vercel preview.
2. Merge. Vercel builds `main` and publishes it to <https://triagelens-korantengnator.vercel.app/>.
3. Check: the commit on `main` shows "Vercel: Deployment has completed"; the app opens, signs in and screens one public-dataset image; `#/monitor` shows it.

Settings are read at build time (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_MODEL_URL`, `VITE_MODEL_SHA256`), in the Vercel project and in the GitHub repository variables used by the APK. Redeploy after changing one.

**Database.** Migrations are in `supabase/migrations/`. CI applies them to a throwaway database and runs the access tests; merging does **not** apply them to the live project. After merge, the project owner reviews the pending list with `supabase db push --dry-run`, then runs `supabase db push`. Apply the migration before people use a build that needs it.

**Android APK.** Every push to `main` builds it; download the `triagelens-apk-…` artifact of the Android APK run ([android-apk.md](android-apk.md)).

## Roll back

Decide with the signal table in [monitoring.md](monitoring.md). Rolling back is always a person's action; nothing does it automatically.

| What is wrong | How to go back |
|---|---|
| App code or thresholds | In Vercel, Deployments, choose the last good production deployment and use **Instant Rollback** (or `vercel rollback <deployment-url>`). Then revert the bad commit on `main` by pull request, or the next merge brings it back |
| Model | The model, its SHA-256 and `public/config/thresholds-multitask.json` change together. Revert the commit and set `VITE_MODEL_URL` and `VITE_MODEL_SHA256` to the previous values, then redeploy. The app shows no result for a file the thresholds were not set for |
| Database | Migrations are not undone by editing them. Write a new migration that reverses the change, test it locally, and push it |
| Android APK | Install the artifact from the last good run |

Phones pick up a rolled-back web app the next time they open it online. A phone that stays offline keeps the old version: tell the clinic directly. TRD 14.2 asks for a one-command rollback; `vercel rollback` covers the web app only.

## Rotate keys

TODO (E14-02). Rotate any key that leaks (Team Rules 6).

## Start from the frozen TB model

See [frozen-tb-checkpoint.md](frozen-tb-checkpoint.md): where the weights are, how to check and load them, and the rules for building on them (`E2-03`).

## Publish a model version

TODO (E9-04, E2-05, E14-02). A new model follows: train, validate, freeze, sign, release (TRD 9.11).

## Handle an incident

1. **Tell the team lead at once** for: a suspected data leak, a possible harm from a result, or a reviewer marking Refer now where the app showed Low risk.
2. **Stop the harm.** Roll back (above). For a leak, disable the affected accounts (`profiles.disabled_at`) and rotate any exposed key.
3. **Keep the evidence.** Do not delete records or logs. Note the time, the case code (never a name), the model and thresholds versions and the app build.
4. **For a data leak,** follow the ethics committee's instructions (TRD 11.4).
5. **Write it up** within two working days: what happened, who was affected, the cause, the fix, and a new or updated row in the [hazard log](../safety/hazard-log.md).

## Backups

TODO (E13-04). Daily database backup; restore tested once before the final gate (TRD 14.3).
