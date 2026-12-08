"""DR model: pretrained backbone, global average pooling, a rank-consistent ordinal head (story E3-02).

TRD 9.3 and 10.6: a separate retinal network with 4 ordinal logits (grade steps) and the
feature map. ADR-9: pooling plus one linear map, so the class activation map needs no
gradients. Grade maths and the referable score are in ordinal.py.

CoralHead follows CORAL (Cao et al. 2020): one weight vector shared by all 4 steps, plus
one bias per step. Two choices go beyond the paper:
- **Ordered biases by construction.** The paper shows the learned biases end up ordered;
  here bias k+1 = bias k - softplus(gap k), so P(grade > k) can never rise with k, even
  early in training or after int8. Grade probabilities are then never negative.
- **Starting biases from the training grade mix** (``set_priors``), so the first epochs
  do not spend their time learning how common each grade is.

Because the weight is shared, one class activation map serves every step, including the
referable step (grade 2 or higher).
"""

import sys
from pathlib import Path

import timm
import torch
from torch import nn
from torch.nn import functional as F

sys.path.insert(0, str(Path(__file__).resolve().parent))
from models import BACKBONES  # noqa: E402  (same two candidates as the TB model, ADR-15)
from ordinal import N_STEPS  # noqa: E402


def _inverse_softplus(y):
    return y + torch.log(-torch.expm1(-y))


class CoralHead(nn.Module):
    """Pooled features (B, C) -> 4 step logits (B, 4), with biases that never increase."""

    def __init__(self, in_features, n_steps=N_STEPS):
        super().__init__()
        self.fc = nn.Linear(in_features, 1, bias=False)
        self.first_bias = nn.Parameter(torch.zeros(1))
        # gaps start at about 1, so the starting step probabilities are spread out
        self.raw_gaps = nn.Parameter(_inverse_softplus(torch.ones(n_steps - 1)))

    def biases(self):
        gaps = F.softplus(self.raw_gaps)
        return torch.cat([self.first_bias, self.first_bias - torch.cumsum(gaps, 0)])

    def forward(self, pooled):
        return self.fc(pooled) + self.biases()[None, :]

    @torch.no_grad()
    def set_priors(self, priors):
        """Start the biases at logit(P(grade > k)) from the training split (ordinal.step_priors)."""
        p = torch.as_tensor(priors, dtype=self.first_bias.dtype)
        if p.shape != (len(self.raw_gaps) + 1,) or not torch.all(p[1:] <= p[:-1]):
            raise ValueError("priors must be one non-increasing probability per step")
        b = torch.logit(p)
        self.first_bias.copy_(b[:1])
        gaps = (b[:-1] - b[1:]).clamp_min(1e-4)  # equal priors would need a gap of 0
        self.raw_gaps.copy_(_inverse_softplus(gaps))


class DRNet(nn.Module):
    def __init__(self, backbone="efficientnet_lite0", pretrained=True):
        super().__init__()
        if backbone not in BACKBONES:
            raise ValueError(f"unknown backbone {backbone!r}, expected one of {sorted(BACKBONES)}")
        self.backbone = timm.create_model(BACKBONES[backbone], pretrained=pretrained,
                                          num_classes=0, global_pool="")
        self.head = CoralHead(self.backbone.num_features)

    def forward_features(self, x):
        return self.backbone.forward_features(x)

    def forward(self, x, return_features=False):
        fmap = self.forward_features(x)
        logits = self.head(fmap.mean(dim=(2, 3)))
        return (logits, fmap) if return_features else logits

    def cam(self, fmap):
        """Class activation map shared by all steps: (B, C, h, w) -> (B, h, w)."""
        return torch.einsum("bchw,c->bhw", fmap, self.head.fc.weight[0])

    def head_parameters(self):
        return self.head.parameters()

    def freeze_backbone(self, frozen=True):
        for p in self.backbone.parameters():
            p.requires_grad = not frozen


def coral_loss(logits, grades, smoothing=0.0, step_weights=None):
    """Mean binary cross-entropy over the 4 grade steps (Cao et al. 2020).

    grades: integer tensor (B,) with values 0..4. smoothing moves each 0/1 target towards
    0.5, as in the TB recipe (TRD 9.4). step_weights: optional (4,) weights, for example to
    stress the referable step; by default every step counts the same.
    """
    if logits.ndim != 2 or logits.shape[1] != N_STEPS:
        raise ValueError(f"logits must have shape (B, {N_STEPS})")
    if logits.shape[0] == 0:
        raise ValueError("coral_loss requires a non-empty batch")
    # integer dtype rules out fractional grades and NaN, which the comparison below would
    # otherwise turn into 0/1 targets without complaint
    if grades.ndim != 1 or len(grades) != len(logits) or grades.dtype.is_floating_point or grades.dtype == torch.bool:
        raise ValueError("grades must be a 1-D integer tensor with one grade per logit row")
    if grades.min() < 0 or grades.max() > N_STEPS:
        raise ValueError(f"grades must be 0 to {N_STEPS}")
    steps = torch.arange(N_STEPS, device=logits.device)
    target = (grades[:, None] > steps[None, :]).to(logits.dtype)
    target = target * (1 - smoothing) + 0.5 * smoothing
    per_step = F.binary_cross_entropy_with_logits(logits, target, reduction="none").mean(0)
    if step_weights is None:
        return per_step.mean()
    w = torch.as_tensor(step_weights, dtype=logits.dtype, device=logits.device)
    if w.shape != (N_STEPS,) or not torch.all(torch.isfinite(w)) or torch.any(w < 0) or w.sum() <= 0:
        raise ValueError(f"step_weights must be {N_STEPS} finite, non-negative values with a positive sum")
    return (per_step * w).sum() / w.sum()
