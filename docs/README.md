# Documentation index

Every document in `docs/`, who owns it and how it changes.

**Update rules**

- **Baseline (frozen):** do not edit in place. Change a requirement through an ADR in `adr/` plus an entry in the change log of `planning/04_Team_Rules_and_Requirements.md` (Team Rules 12).
- **Living:** update through a pull request with one review (Team Rules 6).
- **Template:** copy it, do not fill it in place. Change the template itself through a pull request.

## AI context

| Document | Description | Owner | Update rule |
|----------|-------------|-------|-------------|
| [ai-context.md](ai-context.md) | Cited digest of the baseline, loaded into every Claude Code session by `CLAUDE.md` | Kweku | Living; update only after an ADR or a decision D1 to D6 |

## Planning (baseline v1.0, 15 Oct 2026)

| Document | Description | Owner | Update rule |
|----------|-------------|-------|-------------|
| [planning/01_TRD.md](planning/01_TRD.md) | Technical requirements: goals, metrics, requirements, ML, architecture, security, safety, QA, risks | Kweku | Baseline |
| [planning/02_Product_Backlog.md](planning/02_Product_Backlog.md) | 63 stories and 10 icebox ideas with priority, points, owner and acceptance criteria; cut order | Kweku | Baseline |
| [planning/03_Sprint_Plan.md](planning/03_Sprint_Plan.md) | Calendar, capacity, per-person sprint plans, gates | Micheal | Baseline |
| [planning/04_Team_Rules_and_Requirements.md](planning/04_Team_Rules_and_Requirements.md) | Decision rights, workload guardrails, Definitions of Ready and Done, code, ML, data and safety rules, change log | Kweku and Micheal | Baseline; change log is appended |
| [planning/product_backlog.csv](planning/product_backlog.csv) | The backlog as data; source for GitHub issues and the board | Micheal | Baseline |

## Figures

| Document | Description | Owner | Update rule |
|----------|-------------|-------|-------------|
| [figures/architecture.png](figures/architecture.png) | System architecture (TRD 10.1) | Kweku | Baseline |
| [figures/architecture-v1.png](figures/architecture-v1.png) | v1.0 as built: learned-component boundaries, inputs and outputs, ML pipeline (E14-03). Source [make_architecture_v1.py](figures/make_architecture_v1.py) | Chelsea | Living |
| [figures/roadmap.png](figures/roadmap.png) | Nine-week roadmap (TRD 5.2) | Micheal | Baseline |

## Architecture decisions

| Document | Description | Owner | Update rule |
|----------|-------------|-------|-------------|
| [adr/0000-template.md](adr/0000-template.md) | ADR template | Kweku | Template |
| [adr/0001-pwa-first.md](adr/0001-pwa-first.md) | ADR-1. App type | Kweku | Living (supersede with a new ADR) |
| [adr/0002-onnx-runtime-web.md](adr/0002-onnx-runtime-web.md) | ADR-2. Inference runtime | Kweku | Living (supersede with a new ADR) |
| [adr/0003-backbone-bake-off.md](adr/0003-backbone-bake-off.md) | ADR-3. Backbone | Kweku | Living (supersede with a new ADR) |
| [adr/0004-multi-task-chest-xray.md](adr/0004-multi-task-chest-xray.md) | ADR-4. Chest X-ray outputs | Kweku | Living (supersede with a new ADR) |
| [adr/0005-static-int8.md](adr/0005-static-int8.md) | ADR-5. Compression | Kweku | Living (supersede with a new ADR) |
| [adr/0006-supabase-backend.md](adr/0006-supabase-backend.md) | ADR-6. Backend | Kweku | Living (supersede with a new ADR) |
| [adr/0007-indexeddb-outbox.md](adr/0007-indexeddb-outbox.md) | ADR-7. Offline storage | Kweku | Living (supersede with a new ADR) |
| [adr/0008-temperature-scaling-thresholds.md](adr/0008-temperature-scaling-thresholds.md) | ADR-8. Uncertainty | Kweku | Living (supersede with a new ADR) |
| [adr/0009-class-activation-map.md](adr/0009-class-activation-map.md) | ADR-9. Explanation | Kweku | Living (supersede with a new ADR) |
| [adr/0010-opt-in-image-upload.md](adr/0010-opt-in-image-upload.md) | ADR-10. Image upload | Kweku | Living (supersede with a new ADR) |
| [adr/0011-ecdsa-p256-signing.md](adr/0011-ecdsa-p256-signing.md) | ADR-11. Model signing | Kweku | Living (supersede with a new ADR) |
| [adr/0012-react-typescript-vite.md](adr/0012-react-typescript-vite.md) | ADR-12. Web framework | Kweku | Living (supersede with a new ADR) |
| [adr/0013-modal-gpu-compute.md](adr/0013-modal-gpu-compute.md) | ADR-13. GPU compute on Modal (answers D4) | Chelsea | Living (supersede with a new ADR) |
| [adr/0014-tb-only-output-m2.md](adr/0014-tb-only-output-m2.md) | ADR-14. TB-only output for the chest X-ray model at M2 | Chelsea | Living (supersede with a new ADR) |
| [adr/0015-interim-bake-off-criteria.md](adr/0015-interim-bake-off-criteria.md) | ADR-15. Interim bake-off criteria while no external test set exists | Chelsea | Living (supersede with a new ADR) |
| [adr/0016-stretch-not-pad-preprocessing.md](adr/0016-stretch-not-pad-preprocessing.md) | ADR-16. Stretch chest X-rays to square instead of padding | Chelsea | Living (supersede with a new ADR) |
| [adr/0017-int8-calibration-from-train.md](adr/0017-int8-calibration-from-train.md) | ADR-17. int8 calibration images come from the train split | Chelsea | Living (supersede with a new ADR) |
| [adr/0018-efficientnet-lite0-full-precision.md](adr/0018-efficientnet-lite0-full-precision.md) | ADR-18. EfficientNet-Lite0 chosen; shipped at full precision until int8 passes | Chelsea | Living (supersede with a new ADR) |
| [adr/0019-m2-thin-slice-pulled-forward.md](adr/0019-m2-thin-slice-pulled-forward.md) | ADR-19. M2 thin slice pulled forward (proposed) | Kweku | Living (supersede with a new ADR) |
| [adr/0020-interim-slice-thresholds.md](adr/0020-interim-slice-thresholds.md) | ADR-20. Interim slice thresholds (proposed) | Kweku | Living (supersede with a new ADR) |
| [adr/0024-india-da-db-external-sets.md](adr/0024-india-da-db-external-sets.md) | ADR-24. India DA and DB external sets without age, scored locally (proposed) | Chelsea | Living (supersede with a new ADR) |
| [adr/0023-tbx11k-without-age-or-patient-ids.md](adr/0023-tbx11k-without-age-or-patient-ids.md) | ADR-23. TBX11K onboarded without age or patient IDs; not used for training (proposed) | Chelsea | Living (supersede with a new ADR) |
| [adr/0025-chest-xray-execution-and-distillation.md](adr/0025-chest-xray-execution-and-distillation.md) | ADR-25. Chest X-ray execution and two-teacher distillation (proposed) | Micheal | Living (supersede with a new ADR) |
| [adr/0026-dr-data-aptos-eyepacs.md](adr/0026-dr-data-aptos-eyepacs.md) | ADR-26. DR training data: APTOS without patient IDs, EyePACS subsample, padded crop (proposed) | Kweku | Living (supersede with a new ADR) |
| [adr/0027-calibration-v1-thresholds.md](adr/0027-calibration-v1-thresholds.md) | ADR-27. Thresholds v1: raw-scale cuts, temperature recorded, ECE target missed (proposed) | Chelsea | Living (supersede with a new ADR) |
| [adr/0028-referral-routing-and-transfer.md](adr/0028-referral-routing-and-transfer.md) | ADR-28. Referral routing: nearest capable facility, case transfer, ambulance request (proposed) | Kweku | Living (supersede with a new ADR) |
| [adr/0029-dictation-and-clinician-ai-suggestions.md](adr/0029-dictation-and-clinician-ai-suggestions.md) | ADR-29. Dictated consults, offline key points, clinician-only AI suggestions (proposed) | Kweku | Living (supersede with a new ADR) |
| [adr/0030-ai-key-points-online.md](adr/0030-ai-key-points-online.md) | ADR-30. MedGemma key points when online, the word list offline (proposed) | Kweku | Living (supersede with a new ADR) |
| [adr/0030-dr-training-data-ddr.md](adr/0030-dr-training-data-ddr.md) | ADR-30. DR training data: DDR in place of APTOS and EyePACS until their terms are checked (proposed) | Kweku | Living (supersede with a new ADR) |
| [adr/0031-multitask-thresholds-v1.md](adr/0031-multitask-thresholds-v1.md) | ADR-31. Multi-task thresholds: per-condition 95/95 cuts, TB ECE missed (accepted) | Kweku | Living (supersede with a new ADR) |

## Safety and ethics

| Document | Description | Owner | Update rule |
|----------|-------------|-------|-------------|
| [safety/intended-use.md](safety/intended-use.md) | One-page intended use and success metrics for sign-off (TRD 3.3, 3.4; E0-04) | Kweku | Frozen after sign-off; change by ADR |
| [safety/hazard-log.md](safety/hazard-log.md) | Hazards H1 to H29 with status and evidence (TRD 12.2) | Kweku | Living |
| [safety/safety-case.md](safety/safety-case.md) | Safety claims, evidence, limitations and proposed hazard dispositions (E12-04) | Kweku | Draft |
| [ethics/ethics-pathway.md](ethics/ethics-pathway.md) | Review route, protocol outline, submission checklist, timing (E12-01) | Kweku | Living |
| [ethics/clinic-contacts.md](ethics/clinic-contacts.md) | Clinic contact log; roles only, no personal details (E12-01) | Kweku | Living |
| [ethics/irb-checklist.md](ethics/irb-checklist.md) | Ethics pathway checklist (TRD 12.3) | Kweku | Living |
| [ethics/consent-template.md](ethics/consent-template.md) | Consent form for usability testers; draft pending Ashesi IRB review | Kweku | Living; IRB wording overrides |

## ML, benchmarks and usability

| Document | Description | Owner | Update rule |
|----------|-------------|-------|-------------|
| [model-cards/TEMPLATE.md](model-cards/TEMPLATE.md) | Model card template (TRD 9.10) | Chelsea | Template |
| [model-cards/cxr-tb-m2-slice.md](model-cards/cxr-tb-m2-slice.md) | E11-03 model card for the M2 slice TB model (run `efficientnet_lite0_seed1_20261021T114608Z`, fp32, thresholds `v1-calibrated`) | Chelsea | Living until E2-05 freezes a release model |
| [model-cards/cxr-tb-pneu-multitask-seed2.md](model-cards/cxr-tb-pneu-multitask-seed2.md) | E11-03 model card for the two-task TB and pneumonia candidate (run `efficientnet_lite0_multitask_seed2_20261208T012008Z`, fp32, thresholds `v2-multitask`); draft | Chelsea | Living until E2-05 freezes it |
| [benchmarks/README.md](benchmarks/README.md) | Where device benchmark reports go | Nana Yaw | Living |
| [benchmarks/2026-12-11-samsung-galaxy-a16-fp32.md](benchmarks/2026-12-11-samsung-galaxy-a16-fp32.md) | On-device fp32 multi-task model on a Samsung Galaxy A16, Android 16: p95 295.6 ms, single thread (E5-01) | Nana Yaw | Living |
| [report/ml-methods-results.md](report/ml-methods-results.md) | E14-01 report: ML methods and results (draft) | Chelsea | Living until G4 |
| [usability/ux-plan/README.md](usability/ux-plan/README.md) | E8-01 UX plan: interview guide, notes and synthesis templates, personas, user journeys, low-fi flows | Kweku | Living |
| [usability/test-plan.md](usability/test-plan.md) | Usability test plan (TRD 13.4) | Kweku | Living |

## Sprints, operations and process

| Document | Description | Owner | Update rule |
|----------|-------------|-------|-------------|
| [sprints/sprint-00.md](sprints/sprint-00.md) | Sprint 0 plan, gate, review, retro, workload, velocity | Micheal | Living |
| [sprints/sprint-01.md](sprints/sprint-01.md) | Sprint 1 plan, gate, review, retro, workload, velocity | Micheal | Living |
| [sprints/sprint-02.md](sprints/sprint-02.md) | Sprint 2 plan, gate, review, retro, workload, velocity | Micheal | Living |
| [sprints/sprint-03.md](sprints/sprint-03.md) | Sprint 3 plan, gate, review, retro, workload, velocity | Micheal | Living |
| [sprints/sprint-04.md](sprints/sprint-04.md) | Sprint 4 plan, gate, review, retro, workload, velocity | Micheal | Living |
| [sprints/board-snapshot-2026-10-16.csv](sprints/board-snapshot-2026-10-16.csv) | First board snapshot, taken after setup | Micheal | Record |
| [Supabase teammate handoff](../supabase/TEAM_HANDOFF.md) | Live Prosit 2 backend, app accounts, connection and RPC contract | Nana Yaw | Living |
| [runbook/README.md](runbook/README.md) | Deploy, rollback and incidents (draft for Nana Yaw to check); keys, model publishing and backups still to write | Nana Yaw | Living |
| [process/README.md](process/README.md) | How the team works with its tools | Micheal | Living |
| [process/claude-code-setup.md](process/claude-code-setup.md) | What Claude Code loads, when, and who updates it | Kweku | Living |
| [process/skills-and-agents.md](process/skills-and-agents.md) | Every Claude Code skill and agent, and how to use /sprint-ops and /board-sync | Kweku | Living |
| [process/onboarding.md](process/onboarding.md) | First-hour guide for new teammates: tools, sign-in, Claude Code, first PR, rhythm, workload rule | Micheal | Living |
| [process/how-we-use-claude-code.md](process/how-we-use-claude-code.md) | Plan mode, citing stories, commands, what never to paste, reviewing AI-written code | Kweku | Living |
| [process/definition-of-ready.md](process/definition-of-ready.md) | Team Rules 5.1 as a checklist | Micheal | Copy of baseline; Team Rules win |
| [process/definition-of-done.md](process/definition-of-done.md) | Team Rules 5.2 and 5.3 as checklists | Micheal | Copy of baseline; Team Rules win |
| [process/decision-log.md](process/decision-log.md) | Open decisions D1 to D6 and other team decisions | Micheal | Living |
| [process/risk-register.md](process/risk-register.md) | Risks R1 to R16 with status; reviewed weekly | Micheal | Living |
| [process/github-board-views.md](process/github-board-views.md) | How to finish the GitHub board views by hand | Micheal | Living |
| [process/setup-report-01-repo.md](process/setup-report-01-repo.md) | Report on the repository setup | Kweku | Record; do not edit after merge |
| [process/setup-report-04-github.md](process/setup-report-04-github.md) | Report on labels, milestones, issues and the board | Kweku | Record; do not edit after merge |
| [process/setup-report-05-hygiene.md](process/setup-report-05-hygiene.md) | Report on templates, CI, wording lint and process docs | Kweku | Record; do not edit after merge |
| [process/setup-report-final.md](process/setup-report-final.md) | Final audit of the whole setup, with the manual to-do list | Kweku | Record; do not edit after merge |

## Delivery (E14, E0-06)

| Document | Description | Owner | Update rule |
|----------|-------------|-------|-------------|
| [delivery/README.md](delivery/README.md) | Delivery documents index and rules | Micheal | Living |
| [delivery/presentation-outline.md](delivery/presentation-outline.md) | Final ICS 591 presentation outline: 12-minute running order mapped to the rubric, speakers, evidence, likely questions, backup slides | Chelsea | Living |
| [delivery/engagement-changes-for-review.md](delivery/engagement-changes-for-review.md) | Changes for Kweku to review so the report, safety case and ethics records match the interview and survey | Chelsea (Kweku reviews) | Living; remove once applied |
| [delivery/demo-script.md](delivery/demo-script.md) | E14-04 three-minute video script, live offline demo, fallback plan and rehearsal checklist | Micheal | Living |
| [delivery/health-worker-quick-guide.md](delivery/health-worker-quick-guide.md) | E14-05 one-page guide for health workers | Micheal | Living |
| [delivery/handover-pack.md](delivery/handover-pack.md) | E0-06 handover skeleton: deliverables, provenance, limits, checklist and sign-off | Micheal | Living |

## Folder READMEs

Each folder has a `README.md` with its purpose, owner, and what must not go in it: [planning](planning/README.md), [figures](figures/README.md), [adr](adr/README.md), [safety](safety/README.md), [ethics](ethics/README.md), [model-cards](model-cards/README.md), [benchmarks](benchmarks/README.md), [usability](usability/README.md), [sprints](sprints/README.md), [runbook](runbook/README.md), [process](process/README.md), [delivery](delivery/README.md).

## Android test distribution

| Document | Description | Owner | Update rule |
|----------|-------------|-------|-------------|
| [adr/0021-android-test-apks.md](adr/0021-android-test-apks.md) | Proposed Android test packaging decision | Nana Yaw | Living |
| [runbook/monitoring.md](runbook/monitoring.md) | Monitoring signals, alert lines, actions and the drift reference | Nana Yaw | Living |
| [report/system-design-hci-safety.md](report/system-design-hci-safety.md) | E14-03 report: system design, usability and HCI, safety (draft) | Kweku | Living |
| [runbook/android-apk.md](runbook/android-apk.md) | Build, download, signing and device checks | Nana Yaw | Living |
| [runbook/frozen-tb-checkpoint.md](runbook/frozen-tb-checkpoint.md) | Frozen TB checkpoint: run ID, hash, settings, preprocessing, how to load and build on it (E2-03) | Chelsea | Living |
