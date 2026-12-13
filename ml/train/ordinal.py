"""Ordinal grade helpers for the DR model (story E3-02; TRD 9.3, 10.6; ADR-26).

The DR model grades a retinal image 0 to 4 (none, mild, moderate, severe, proliferative).
Following the rank-consistent ordinal method in TRD 9.3 (Cao et al. 2020, TRD reference 10),
it has 4 outputs, one per grade step: logit k says "grade is above k", for k = 0..3.

- Referable DR is grade 2 or higher (TRD glossary, build_dr.REFERABLE_GRADE), so the
  referable score is P(grade > 1) = sigmoid(logit 1). Thresholds and zones use this score.
- The model keeps the step probabilities in order (P(>0) >= P(>1) >= ...), so the grade
  probabilities below are never negative (dr_model.CoralHead).

numpy only, so the light CI job runs the tests. The torch model and loss are in dr_model.py.
"""

import numpy as np

N_GRADES = 5
N_STEPS = N_GRADES - 1
REFERABLE_GRADE = 2  # same as ml/pipeline/build_dr.py
REFERABLE_STEP = REFERABLE_GRADE - 1  # logit 1: "grade is above 1"


def _grades(grades):
    g = np.asarray(grades)
    if g.ndim != 1 or not np.issubdtype(g.dtype, np.integer) or g.min(initial=0) < 0 or g.max(initial=0) >= N_GRADES:
        raise ValueError(f"grades must be a 1-D integer array with values 0 to {N_GRADES - 1}")
    return g


def _logits(logits):
    z = np.asarray(logits, dtype=np.float64)
    if z.ndim != 2 or z.shape[1] != N_STEPS:
        raise ValueError(f"logits must have shape (N, {N_STEPS})")
    return z


def step_targets(grades):
    """Binary target per grade step: row i, column k is 1 if grade i is above k. Shape (N, 4)."""
    g = _grades(grades)
    return (g[:, None] > np.arange(N_STEPS)[None, :]).astype(np.float32)


def sigmoid(z):
    z = np.asarray(z, dtype=np.float64)
    return np.where(z >= 0, 1 / (1 + np.exp(-np.abs(z))), np.exp(-np.abs(z)) / (1 + np.exp(-np.abs(z))))


def step_probabilities(logits):
    """P(grade > k) for k = 0..3. Shape (N, 4)."""
    return sigmoid(_logits(logits))


def grade_probabilities(logits):
    """P(grade = g) for g = 0..4, from the step probabilities. Shape (N, 5); rows sum to 1."""
    p = step_probabilities(logits)
    n = len(p)
    above = np.hstack([np.ones((n, 1)), p, np.zeros((n, 1))])  # P(>-1)=1 ... P(>4)=0
    return above[:, :-1] - above[:, 1:]


def predicted_grade(logits):
    """Grade = number of steps with probability above 0.5 (Cao et al. 2020). Integer array."""
    return (step_probabilities(logits) > 0.5).sum(axis=1)


def referable_score(logits):
    """P(grade >= 2), the referable-DR score that thresholds and zones use."""
    return step_probabilities(logits)[:, REFERABLE_STEP]


def step_priors(grades):
    """Share of training grades above each step, for setting the starting biases. Shape (4,).

    Clipped away from 0 and 1 so the logit stays finite when a grade is missing.
    """
    return np.clip(step_targets(grades).mean(axis=0), 1e-3, 1 - 1e-3)


def quadratic_weighted_kappa(y_true, y_pred):
    """Cohen's kappa with quadratic weights over grades 0 to 4 (E3-02 acceptance criteria).

    1 is perfect agreement, 0 is chance. NaN when it is undefined: both raters give one
    single grade, so there is no spread to agree on.
    """
    t, p = _grades(y_true), _grades(y_pred)
    if len(t) != len(p) or len(t) == 0:
        raise ValueError("y_true and y_pred must be non-empty and the same length")
    observed = np.zeros((N_GRADES, N_GRADES))
    np.add.at(observed, (t, p), 1)
    expected = np.outer(np.bincount(t, minlength=N_GRADES), np.bincount(p, minlength=N_GRADES)) / len(t)
    i, j = np.indices((N_GRADES, N_GRADES))
    weights = (i - j) ** 2 / (N_GRADES - 1) ** 2
    denom = (weights * expected).sum()
    if denom == 0:
        return float("nan")
    return float(1 - (weights * observed).sum() / denom)
