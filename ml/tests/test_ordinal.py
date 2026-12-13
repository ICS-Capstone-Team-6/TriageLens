"""Tests for the DR ordinal helpers (story E3-02). numpy only, so they run in the light CI job."""

import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "train"))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pipeline"))
import ordinal  # noqa: E402


def logit(p):
    p = np.asarray(p, dtype=np.float64)
    return np.log(p / (1 - p))


class StepTargets(unittest.TestCase):
    def test_each_grade_sets_its_steps(self):
        np.testing.assert_array_equal(ordinal.step_targets([0, 1, 2, 3, 4]), [
            [0, 0, 0, 0], [1, 0, 0, 0], [1, 1, 0, 0], [1, 1, 1, 0], [1, 1, 1, 1]])

    def test_bad_grades_refused(self):
        for bad in ([5], [-1], [1.5], [[1, 2]]):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                ordinal.step_targets(np.array(bad))

    def test_referable_matches_the_pipeline(self):
        import build_dr  # one definition of referable DR across the repo
        self.assertEqual(ordinal.REFERABLE_GRADE, build_dr.REFERABLE_GRADE)


class FromLogits(unittest.TestCase):
    def setUp(self):
        # one confident image per grade, step probabilities in order
        self.p_steps = np.array([
            [0.1, 0.05, 0.02, 0.01], [0.9, 0.2, 0.05, 0.01], [0.95, 0.8, 0.1, 0.02],
            [0.99, 0.95, 0.7, 0.1], [0.99, 0.98, 0.9, 0.8]])
        self.z = logit(self.p_steps)

    def test_predicted_grade(self):
        np.testing.assert_array_equal(ordinal.predicted_grade(self.z), [0, 1, 2, 3, 4])

    def test_grade_probabilities_sum_to_one_and_are_not_negative(self):
        g = ordinal.grade_probabilities(self.z)
        np.testing.assert_allclose(g.sum(1), 1)
        self.assertTrue(np.all(g >= 0))
        np.testing.assert_array_equal(g.argmax(1), [0, 1, 2, 3, 4])

    def test_referable_score_is_p_grade_2_or_more(self):
        g = ordinal.grade_probabilities(self.z)
        np.testing.assert_allclose(ordinal.referable_score(self.z), g[:, 2:].sum(1))
        np.testing.assert_allclose(ordinal.referable_score(self.z), self.p_steps[:, 1])

    def test_sigmoid_is_stable_for_large_logits(self):
        p = ordinal.step_probabilities(np.array([[1000.0, 30.0, -30.0, -1000.0]]))
        self.assertTrue(np.all(np.isfinite(p)))
        np.testing.assert_allclose(p, [[1, 1, 0, 0]], atol=1e-12)

    def test_wrong_shape_refused(self):
        with self.assertRaises(ValueError):
            ordinal.referable_score(np.zeros((3, 5)))  # 5 class logits are not 4 steps


class Priors(unittest.TestCase):
    def test_priors_are_shares_above_each_step(self):
        np.testing.assert_allclose(ordinal.step_priors([0, 0, 1, 2, 4]), [0.6, 0.4, 0.2, 0.2])

    def test_missing_grade_stays_finite(self):
        p = ordinal.step_priors([0, 0, 1])
        self.assertTrue(np.all((p > 0) & (p < 1)))
        self.assertTrue(np.all(p[1:] <= p[:-1]))


class Kappa(unittest.TestCase):
    def test_perfect_agreement_is_one(self):
        g = [0, 1, 2, 3, 4, 2]
        self.assertAlmostEqual(ordinal.quadratic_weighted_kappa(g, g), 1.0)

    def test_matches_a_hand_computed_value(self):
        # Only grades 0 and 1 are used. Grades 0 and 1 are one step apart: weight 1/16.
        # Observed: one disagreement (true 0, predicted 1).
        # Expected by chance: outer(true counts [2, 2], predicted counts [1, 3]) / 4
        #   = [[0.5, 1.5], [0.5, 1.5]], so 1.5 + 0.5 = 2 off-diagonal.
        # kappa = 1 - (1 * w) / (2 * w) = 0.5
        self.assertAlmostEqual(ordinal.quadratic_weighted_kappa([0, 0, 1, 1], [0, 1, 1, 1]), 0.5)

    def test_far_errors_cost_more_than_near_errors(self):
        t = [0, 1, 2, 3, 4] * 4
        near = [min(g + 1, 4) for g in t]
        far = [4 - g for g in t]
        self.assertGreater(ordinal.quadratic_weighted_kappa(t, near), ordinal.quadratic_weighted_kappa(t, far))

    def test_reversed_grades_are_worse_than_chance(self):
        t = [0, 1, 2, 3, 4]
        self.assertLess(ordinal.quadratic_weighted_kappa(t, t[::-1]), 0)

    def test_one_grade_everywhere_is_undefined(self):
        self.assertTrue(np.isnan(ordinal.quadratic_weighted_kappa([2, 2, 2], [2, 2, 2])))

    def test_lengths_must_match(self):
        with self.assertRaises(ValueError):
            ordinal.quadratic_weighted_kappa([0, 1], [0])


if __name__ == "__main__":
    unittest.main()
