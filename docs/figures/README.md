# Figures

Images that the planning documents and other docs link to.

**Owner:** Kweku

## What goes here

- `architecture.png` (TRD 10.1), `roadmap.png` (TRD 5.2, Sprint Plan 1)
- `architecture-boundary.png` (Prosit 1 Section C1): the same architecture with the learned-component boundary drawn and the monitoring hook points [1] to [9]. Source: `architecture-boundary.dot`; render with `dot -Tpng -Gdpi=150 architecture-boundary.dot -o architecture-boundary.png`. `architecture.png` is part of the frozen baseline (TRD 10.1) and stays unchanged.
- `architecture-v1.png` and `.svg` (`E14-03`): v1.0 as built, 16 Dec 2026, with every learned-component boundary (screening model, two speech models, MedGemma), the referral image path, what goes in and out, and the ML pipeline. Use this one in the report and the final presentation. Source: `make_architecture_v1.py`; run it, then `rsvg-convert -z 2 architecture-v1.svg -o architecture-v1.png`. `architecture-boundary.png` above is the planned design and is kept as a record.
- `photo-sim-samples.png` (`E7-01`): phone-photo simulation sample sheet on a synthetic phantom, not a medical image. Source: `ml/train/photo_sim.py --sheet`.
- New diagrams in PNG or SVG, with a source file next to them if one exists

## What must not go here

- Medical images, dataset samples or screenshots that show any patient data.
- Large binaries over about 2 MB.
