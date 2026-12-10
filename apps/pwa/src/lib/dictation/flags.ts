// Feature switches for E8-11 (ADR-29). Both are on in development and tests, and off in a
// real build unless the build sets them. The clinician AI panel widens the intended use
// (TRD 3.3) and the rules file is an unsigned demo draft, so neither may reach real users
// until ADR-29 is accepted, TRD 3.3 is changed through the change log and a clinician signs
// the rules off. Turning either on in a real build is a release step that needs that sign-off.
export const consultAiOn = import.meta.env.DEV || import.meta.env.VITE_FEATURE_CONSULT_AI === 'true';
export const draftRulesOn = import.meta.env.DEV || import.meta.env.VITE_FEATURE_DRAFT_RULES === 'true';
// Key points from MedGemma when online (ADR-30). Sends the transcript to the model server, so
// it is off in a real build until ADR-30 is accepted and the consent text has been checked.
export const aiKeyPointsOn = import.meta.env.DEV || import.meta.env.VITE_FEATURE_AI_KEYPOINTS === 'true';
