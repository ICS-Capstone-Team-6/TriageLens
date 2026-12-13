# Licence and usage register

Story `E1-01`. Owner: Micheal. Support: Chelsea (data facts), Kweku (ethics and agreements). Requirement: ML-DATA-01, NFR-PRIV. Sources: TRD Appendix A, TRD 9.2.

**Status: skeleton.** Five rows (Shenzhen, RSNA Pneumonia Detection, VinDr-CXR, DDR and IDRiD) have been checked against a source. APTOS 2019 and EyePACS still need a signed-in read of their Kaggle competition rules. Every "To verify" cell is a gap, not a claim. Do not use this register to justify using a dataset until its row is filled in.

## What this register is for

ML-DATA-01 says every dataset has a data card and a licence entry before use. This register is that entry: for each dataset, what its terms allow, whether we can get it, and which part of the project it may feed. Nana Yaw's E1-02 (download and checksum) and Chelsea's E1-03 (splits and data cards) read from here.

TRD Appendix A points at this file: "Check each dataset's current licence and access terms before use (the licence register in E1-01 records this)."

## How to fill a row

1. Open the dataset's own page or terms. Do not rely on memory, a blog post, or another dataset's terms.
2. Write the licence or terms in plain words, plus the citation the provider asks for. Keep it short.
3. Record who checked it and when. A row without a date is a guess.
4. If a term is unclear, write "To verify" and note what you still need to ask. Never guess a licence (CLAUDE.md).
5. When a dataset needs a request, a registration or credentials, add a row to the access request log below and update it as the request moves.
6. Keep the allowed use in the project's own words: train, validate, internal test, locked external test, robustness test, gate training, none.

## Rules

- Never put credentials, access tokens, download links that carry tokens, or patient data in this file. Record that access was granted and the date, not the key.
- External test sets are locked (TRD 9.2). No training, tuning, early stopping or threshold work on them. Mark them "locked external test".
- The Kermany paediatric set is excluded (TRD 9.2) and must not appear in any training or test split.
- Datasets are never redistributed (TRD 9.2, ML-DATA-07). Do not copy one into the repo or into a shared folder.
- Some approvals are agreements made by the team or the university rather than by one person. Route those through Kweku (ethics) before signing anything.

## 1. Register

| Dataset | Type | Licence or terms | Access status | Allowed use | Handling notes | Checked (who, date) | Source |
|--------------------------------|------------------------|------------------|---------------|-----------------|----------------|-------------------|--------|
| TBX11K | Chest X-ray | To verify | Unknown | Train, validate, internal test (TB) | Check overlap with Shenzhen and Montgomery by hash and metadata (TRD Appendix A). | Not checked | To add |
| Shenzhen Hospital CXR Set | Chest X-ray | Do not share outside the research group. Report errors to NLM. Cite Jaeger et al. 2014 and Candemir et al. 2014. De-identified by the provider; NIH IRB exemption No. 5357. | Public. Downloaded 17 Oct 2026; re-downloaded 7 Dec 2026 and checked against the committed manifest hashes. | Train, validate (TB) | The text reading gives sex and age per image. Keep the images in git-ignored `ml/data/`. Data card v1 also assigns an internal test split; TRD Appendix A does not. Confirm which is right. | Chelsea, 17 Oct 2026 (data card v1); Micheal, 7 Dec 2026 (re-download check) | [NLM file index](https://data.lhncbc.nlm.nih.gov/public/Tuberculosis-Chest-X-ray-Datasets/Shenzhen-Hospital-CXR-Set/index.html) |
| Montgomery County set | Chest X-ray | To verify | Unknown | Locked external test (TB) | US source. Lung masks available. | Not checked | To add |
| India TB sets (DA, DB) | Chest X-ray | To verify | Unknown | Locked external test (TB) | India source. Small. | Not checked | To add |
| RSNA Pneumonia Detection | Chest X-ray | RSNA Terms of Use and Attribution: academic research and education, and other commercial or non-commercial use, if the user does not try to identify or contact subjects and meets the attribution requirements when sharing or redistributing. The project will not redistribute the data (ML-DATA-07). | MD.ai project export of the RSNA adjudicated set, received 2 Dec 2026. The RSNA S3 route was not used. Images `pneumonia-challenge-dataset-adjudicated-kaggle_2018.zip`, SHA-256 `96b97d81eb042c6513196e01079a060a980d5e62502c3266527dd9c0b2a63b50`. Labels `pneumonia-challenge-annotations-adjudicated-kaggle_2018.json`, SHA-256 `f8f5c54bae158fc0e2f019af979471803151a5922463ff3a378d7734e01b18fb`. The Kaggle competition rules are a separate access route and were not read (they need a signed-in session); they do not govern this copy. | Train, validate, internal test (pneumonia) | Derived from the NIH Chest X-ray dataset. Cite Wang et al., CVPR 2017, and acknowledge the NIH Clinical Center. Cite Shih et al., Radiology: AI 2019, https://doi.org/10.1148/ryai.2019180041. Image-level pneumonia labels come from expert bounding-box annotations. Adults. Keep in git-ignored `ml/data/`. Check overlap with TB sets by hash and metadata. If a Kaggle copy is ever used, read and record the Kaggle rules first. | Micheal, 28 Nov 2026 (terms); Micheal, 2 Dec 2026 (access) | [RSNA challenge page](https://www.rsna.org/artificial-intelligence/ai-image-challenge/rsna-pneumonia-detection-challenge-2018) |
| VinDr-CXR | Chest X-ray | PhysioNet Credentialed Health Data License 1.5.0 and Data Use Agreement 1.5.0. Research use only; no redistribution; do not try to identify subjects. | Credentialed access only: PhysioNet account, CITI "Data or Specimens Only Research" certificate, signed data use agreement. Not requested. | Locked external test (pneumonia) | Vietnam source, adults, 18,000 images (15,000 train, 3,000 test). Pneumonia is one of the six global diagnosis labels, not one of the 22 local findings. Training labels: three radiologist rows per image, collapse by majority vote. Test labels: one consensus row per image. Keep in git-ignored storage; never redistribute. | Micheal, 6 Dec 2026 (terms); access not requested | [PhysioNet](https://physionet.org/content/vindr-cxr/1.0.0/) |
| CheXphoto | Phone photos of chest X-rays | To verify. TRD Appendix A notes research terms apply. | Unknown | Robustness test | Stanford. Photos and transformations of CheXpert images. | Not checked | To add |
| CheXpert | Chest X-ray | To verify | Registration required (TRD Appendix A). Not requested. | Optional teacher pretraining | Optional. Not on the critical path. | Not checked | To add |
| JSRT with masks, Montgomery masks | Chest X-ray | To verify | Unknown | Optional lung segmentation (icebox E15-03) | Only if the icebox story is picked up. | Not checked | To add |
| Kermany paediatric set | Chest X-ray | Not applicable | Excluded (TRD 9.2) | None | Paediatric set with known label and shortcut problems. Must not appear in any split. | TRD 9.2 | TRD Appendix A |
| APTOS 2019 | Retinal | To verify. The Kaggle competition rules need a signed-in session and did not render for an automated read (7 Dec 2026). Open https://www.kaggle.com/competitions/aptos2019-blindness-detection/rules while signed in and record the data use terms before use. | Kaggle account; accept the competition rules. Not downloaded. | Train, validate (DR). Paused under proposed ADR-30 until the terms are read. | India source (Aravind Eye Hospital). About 3,700 images. No redistribution until the rules are recorded. | Not checked | [Kaggle competition](https://www.kaggle.com/competitions/aptos2019-blindness-detection) |
| EyePACS (Kaggle DR 2015) | Retinal | To verify. The Kaggle competition rules need a signed-in session and did not render for an automated read (7 Dec 2026). Open https://www.kaggle.com/competitions/diabetic-retinopathy-detection/rules while signed in and record the data use terms before use. | Kaggle account; accept the competition rules. Not downloaded. | Train, validate (DR). Paused under proposed ADR-30 until the terms are read. | US source (EyePACS). Use about 20,000 of 88,000 images. No redistribution until the rules are recorded. | Not checked | [Kaggle competition](https://www.kaggle.com/competitions/diabetic-retinopathy-detection) |
| Messidor-2 | Retinal | To verify | Access on request (TRD Appendix A). Not requested. | Locked external test (DR) | France source. 1,748 images. | Not checked | To add |
| IDRiD | Retinal | CC BY 4.0. IEEE DataPort labels it "Creative Commons Attribution" and links CC BY 4.0. Cite Porwal et al., IEEE DataPort 2018, doi:10.21227/H25W98. | Access unverified. The page says "Open Access" for logged-in users with a free IEEE account and IEEE membership not required, and also says a DataPort subscription is required. Sign in and complete a download before relying on access. Not downloaded. | Locked external test (DR) under proposed ADR-30. | India source. Grading subset 516 images (413 train, 103 test as shipped); all 516 are used only for external evaluation. DR and macular edema grades in CSV. Grading scale and patient IDs are not stated on the page; check on download. | Micheal, 7 Dec 2026 (IEEE DataPort page) | [IEEE DataPort](https://ieee-dataport.org/open-access/indian-diabetic-retinopathy-image-dataset-idrid) |
| mBRSET | Retinal, handheld device | To verify | Credentialed access (TRD Appendix A). Not requested. | Locked external test (DR) | Brazil source. About 5,000 images. Allow weeks for approval. | Not checked | To add |
| DDR (OIA-DDR) | Retinal | CC BY-NC-SA 4.0 for the dataset (README, checked 7 Dec 2026): non-commercial use, attribution, share-alike. Commercial use needs prior written permission. The repository code is MIT. Cite Li et al., Information Sciences 501 (2019), 511-522. | Public. Google Drive or Baidu Drive, no registration stated. The archive arrives in 10 chunks and must be concatenated before extraction. Not downloaded. | Train, validate (DR) under proposed ADR-30. TRD Appendix A lists it as an optional extra external test; ADR-30 moves it to training. | China source. About 13,700 images (TRD Appendix A). The README does not state the grading scale, an ungradable class or patient IDs; check on download. Keep in git-ignored storage. Open question: does a model trained on DDR count as a shared adaptation? Ask Kweku before any public model release. | Micheal, 7 Dec 2026 (README) | [GitHub README](https://github.com/nkicsl/DDR-dataset) |
| Team phone-photo set | Phone photos of displayed or printed X-rays | Built by the team, so no third-party licence. Consent and privacy rules still apply. | Not built yet (story E1-05) | Robustness test | 300 or more photos of distinct X-rays. No personal data in the images. Team storage only. | Not applicable | Product backlog E1-05 |
| Gate negatives | Mixed | To verify per source. Must have clear licences (TRD Appendix A). | Not selected | Gate training | Non-medical and other medical images. | Not checked | To add |

## 2. Access request log

TRD Appendix A already says which datasets are not a plain download. Start with the ones that need approval and are needed soonest, because approval is the slow part.

| Dataset | What is needed | Contact or portal | Requested on | Approved on | Next step |
|-------------------|----------------------------------|-------------------|--------------|-------------|-----------|
| mBRSET | Credentialed access | To add | | | Longest lead time. Needed for the DR external test. Start first. |
| Messidor-2 | Access request | To add | | | Needed for the DR external test. |
| EyePACS | Kaggle account; accept the competition rules; read the rules while signed in | [Kaggle](https://www.kaggle.com/competitions/diabetic-retinopathy-detection/rules) | | | Terms not yet recorded. Needed before EyePACS training. |
| APTOS 2019 | Kaggle account; accept the competition rules; read the rules while signed in | [Kaggle](https://www.kaggle.com/competitions/aptos2019-blindness-detection/rules) | | | Terms not yet recorded. Needed before APTOS training resumes. |
| IDRiD | Access unverified: free IEEE account versus DataPort subscription. Sign in and complete a download check. | [IEEE DataPort](https://ieee-dataport.org/open-access/indian-diabetic-retinopathy-image-dataset-idrid) | | | The page carries both claims. Record the actual requirement before the external run. |
| DDR (OIA-DDR) | None: public Google Drive or Baidu Drive | [GitHub README](https://github.com/nkicsl/DDR-dataset) | | | No registration stated. The archive arrives in 10 chunks; concatenate before extraction. |
| RSNA Pneumonia Detection | Kaggle account only if the Kaggle route is used; our copy came from MD.ai | [Kaggle rules](https://www.kaggle.com/competitions/rsna-pneumonia-detection-challenge/rules) | | | Kaggle route not used. Our copy is governed by the RSNA Terms of Use. |
| VinDr-CXR | PhysioNet credentialing, CITI training, signed data use agreement | [PhysioNet](https://physionet.org/content/vindr-cxr/1.0.0/) | | | Not requested. Deferred: external pneumonia validation is a recorded gap for the sprint 4 freeze. |
| CheXpert | Registration | To add | | | Lowest priority. Optional pretraining only. |

## 3. Open questions

1. **Shenzhen internal test.** TRD Appendix A gives Shenzhen a train and validation role. Data card v1 (PR #78) also builds an internal test split of 96 images. The team needs to confirm whether Shenzhen may serve as an internal test set, or whether internal test images come from TBX11K only. Record the answer here once decided.
2. **Where this file lives.** `ml/manifests/README.md` lists licence register entries in this folder and names Chelsea as its owner. Agree the path and the owner of edits with her before this merges.
3. **RSNA data card and splits.** E1-03 is closed, but `ml/manifests/` has no RSNA data card or patient-level split manifest. Confirm where they are or create them before any pneumonia training run.

## 4. Revision history

| Date | By | Change |
|------------|--------------------|--------|
| 21 Oct 2026 | Michael Sylvester | Skeleton. All 18 datasets from TRD Appendix A listed. Shenzhen row filled from data card v1. Everything else marked "To verify". |
| 28 Nov 2026 | Michael Sylvester | Filled the RSNA Pneumonia Detection row from the RSNA Terms of Use and Attribution and Acknowledgements PDFs. |
| 6 Dec 2026 | Michael Sylvester | Filled the VinDr-CXR row from the PhysioNet page and the VinDr-CXR paper. Recorded the credentialing route, the data use agreement and the pneumonia label definition. Access not requested; external pneumonia validation is deferred. |
| 7 Dec 2026 | Michael Sylvester | Confirmed the DDR (CC BY-NC-SA 4.0) and IDRiD (CC BY 4.0) rows from their source pages. Recorded the Kaggle competition rules as unread because they need a signed-in session, and separated the RSNA Terms of Use from the Kaggle route. |
| 7 Dec 2026 | Michael Sylvester | Review fixes: record IDRiD access as unverified until a signed-in download check, align the access table, and update the DR ADR references to ADR-30. |
| 7 Dec 2026 | Michael Sylvester | Shenzhen re-downloaded and checked against the committed manifest (E2-03). |
