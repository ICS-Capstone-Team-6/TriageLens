# Monitoring: signals, lines and actions

Owner: Nana Yaw (operations), Chelsea (model signals). The monitoring page (`#/monitor`) reads the latest 100 records and shows a warning when a line is crossed. The lines are in [alerts.ts](../../apps/pwa/src/lib/alerts.ts); change both together.

**The warning is all that happens by itself.** It reaches whoever opens the page: nothing is sent, and nothing is rolled back automatically. Someone on the team opens the page at least once on each day the app is in use.

Model time comes from the TRD (2.5 s budget, 4 s floor, TRD 3.4 and 8) and drift from the PSI 0.2 line already on the page. **The other lines are team choices made on 15 Dec 2026, not clinical standards**, and are not yet tuned on real use.

| Signal | Line | What happens |
|---|---|---|
| Reviewer marks Refer now where the app showed Low risk | Any one case | Tell the team lead that day; [handle an incident](README.md#handle-an-incident) |
| Records with a different image preparation | Any one | Check which app version made them; roll back if a new release caused it |
| Model time, 95th percentile | Over 4 s, after 30 scored screenings | Roll back |
| Model time, 95th percentile | Over 2.5 s, after 30 scored screenings | Find the slow phones before the next release |
| Reviewer agreement | Under 80%, after 20 reviews | Team reviews the differing cases; no release until done |
| Input drift (PSI) on shape, brightness or texture | 0.2 or more, after 30 scored screenings | ML lead checks how images are captured; do not rely on Low risk until checked |
| Quality check failures | Over 30%, after 30 screenings | Check lighting and film handling; retrain users |
| Not sure results | Over 60%, after 30 scored screenings | ML lead checks recent capture conditions |

## Why these lines

Two different kinds of number are easy to confuse.

**The result cuts** (Refer now, Not sure, Low risk) are not monitoring lines. They follow a rule fixed on validation data only: at least 95% of validation positives stay out of Low risk, and at least 95% of validation normals stay below Refer ([ADR-31](../adr/0031-multitask-thresholds-v1.md)). The TB rule rests on 49 positive films, so its 95.9% screen-out sensitivity has a 95% interval of 86.3 to 98.9%. Three external sets were scored once each on 16 Dec 2026. On Montgomery (US) 3 of 57 TB films were in Low risk, a sensitivity of 94.7% (85.6 to 98.2%). On India DA and DB no TB film was in Low risk, but most normal films were not either (88% and 77%). None of these sites is in Ghana.

**The monitoring lines** decide when a person looks. Most are team choices:

| Line | Basis | What it cannot claim |
|---|---|---|
| Any one missed Refer now | The worst error the app can make (H1), so one case is enough | A reviewer is not a confirmation test |
| Any one different image preparation | The model and cuts were made for one preparation; any other is a fault | Nothing |
| Model time 2.5 s and 4 s | TRD 3.4 and 8 | Measured on one phone, not the reference phone |
| Drift (PSI) 0.2 | A common rule of thumb | Not tuned for chest films; no source checked here |
| Agreement 80% after 20 reviews | Team choice | At 16 of 20 the 95% interval is 58 to 92%, so it only catches large disagreement |
| Quality failures 30% after 30 | Team choice | At 9 of 30 the interval is 17 to 48% |
| Not sure 60% after 30 | Team choice, set above the Not sure shares seen for one condition in validation and internal test (35 to 45%) | The line uses the case zone, the worse of two conditions, which was not compared. At 18 of 30 the interval is 42 to 75% |

**What would turn a team choice into an evidenced line:** records from real use at a site, reviews by a clinician who has not seen the app's result, and a stated cost for a missed case against an extra referral. The team has none of these yet.

## Limits

- The reviewer-miss warning stays on once raised; there is no way to mark it handled. A new miss shows as a higher count.
- Record signals use the latest 100 records, which only a health worker can read (any account with a facility while [ADR-36](../adr/0036-temporary-screening-for-all-members.md) applies). Review counts use all reviews, across model versions, one per case and reviewer; a miss stays counted.
- Review signals cover one facility (the signed-in reviewer's or admin's) and only cases that reached the server. Offline screenings are never sent (no upload queue, `E9-02`).
- The score chart is TB only. Pneumonia shows as zone counts and a Not sure share, so pneumonia probability drift is not watched; only its zones and the shared input drift are. The Not sure warning uses the share of case zones, not each condition's own share. The CSV carries each condition's zone and the symptom answers (`not_asked`, `none` or the ticked list); the latest-records table does not. A Not sure that a symptom raised is not told apart from one the image gave (ADR-33).
- The training films are digital files (RSNA films are square). Phone photos of film are expected to cross the drift line: treat that as a known difference to investigate, not as a new fault. The warning may then stay on, and health workers do not see it.
- `public/config/reference.json` is set for the two-task run (15 Dec 2026): aspect ratio (from the dataset manifests, 20,501 training images), edge energy and mean brightness (training split, from the Modal job below) and the TB validation score histogram (94 validation images). Width is left out on purpose (98% of training images are 1024 wide), so its row shows the live median. Numbers only; the test split is never read.

## Making the drift reference

Already run on 15 Dec 2026 for the two-task run. Rerun it only if the run or training data changes. It needs the two-task run folder and the prepared data on the Modal volumes (`triagelens-runs`, `triagelens-data`). Numbers only come back from Modal: bin counts and edges, no images or IDs. It reads the training and validation splits, never the test split, and leaves width out.

```sh
uvx --with numpy --with pillow modal setup   # once, opens a browser
uvx --with numpy --with pillow modal run ml/modal/train_app.py::reference_multitask \
    --run-dir /runs/multitask/efficientnet_lite0_multitask_seed2_20261208T012008Z
```

It writes `apps/pwa/public/config/reference.json`. Check the counts (edge energy and brightness should each sum to the training images, about 20,501; the score histogram to the TB validation images, 94), then commit it by pull request.
