"""Chest X-ray models: pretrained backbone, global average pooling, one linear layer.

`TBNet` is the frozen TB model (story E2-01): one output, a TB logit (ADR-14).
`ChestNet` adds pneumonia as a second row of the same head (story E2-03, ADR-4). TB stays
row 0 so the app interface and the frozen checkpoint survive.

ADR-3 and ADR-15: two backbone candidates. ADR-9: pooling plus one linear layer, so a
class activation map is the feature map weighted by that row of the linear layer, with no
gradients.
"""

import timm
import torch
from torch import nn

BACKBONES = {
    "mobilenetv3_large": "mobilenetv3_large_100.ra_in1k",
    "efficientnet_lite0": "efficientnet_lite0.ra_in1k",
}


class TBNet(nn.Module):
    def __init__(self, backbone="mobilenetv3_large", pretrained=True):
        super().__init__()
        if backbone not in BACKBONES:
            raise ValueError(f"unknown backbone {backbone!r}, expected one of {sorted(BACKBONES)}")
        # num_classes=0 and global_pool='' return the last feature map, unpooled
        self.backbone = timm.create_model(BACKBONES[backbone], pretrained=pretrained,
                                          num_classes=0, global_pool="")
        self.fc = nn.Linear(self.backbone.num_features, 1)

    def forward_features(self, x):
        return self.backbone.forward_features(x)

    def forward(self, x, return_features=False):
        fmap = self.forward_features(x)
        logit = self.fc(fmap.mean(dim=(2, 3))).squeeze(1)
        return (logit, fmap) if return_features else logit

    def cam(self, fmap):
        """Class activation map for the TB output: (B, C, h, w) -> (B, h, w)."""
        return torch.einsum("bchw,c->bhw", fmap, self.fc.weight[0])

    def head_parameters(self):
        return self.fc.parameters()

    def freeze_backbone(self, frozen=True):
        for p in self.backbone.parameters():
            p.requires_grad = not frozen


# Multi-task order is part of the model interface: TB is row 0 (ADR-4, ADR-14).
TASKS = ("tb", "pneumonia")
TB_INDEX = 0
PNEUMONIA_INDEX = 1


class ChestNet(nn.Module):
    """One backbone and a two-row head: TB first, pneumonia second (ADR-4).

    Masked labels let each film train only the condition its source provides
    (`train_multitask.py`). The CAM for a row is the feature map weighted by that row.
    """

    def __init__(self, backbone="efficientnet_lite0", pretrained=True):
        super().__init__()
        if backbone not in BACKBONES:
            raise ValueError(f"unknown backbone {backbone!r}, expected one of {sorted(BACKBONES)}")
        self.backbone = timm.create_model(BACKBONES[backbone], pretrained=pretrained,
                                          num_classes=0, global_pool="")
        self.fc = nn.Linear(self.backbone.num_features, len(TASKS))

    def forward_features(self, x):
        return self.backbone.forward_features(x)

    def forward(self, x, return_features=False):
        fmap = self.forward_features(x)
        logits = self.fc(fmap.mean(dim=(2, 3)))  # (B, len(TASKS))
        return (logits, fmap) if return_features else logits

    def cam(self, fmap, task=TB_INDEX):
        """Class activation map for one condition: (B, C, h, w) -> (B, h, w)."""
        return torch.einsum("bchw,c->bhw", fmap, self.fc.weight[task])

    def head_parameters(self):
        return self.fc.parameters()

    def freeze_backbone(self, frozen=True):
        for p in self.backbone.parameters():
            p.requires_grad = not frozen


def load_tb_row(model, state_dict):
    """Copy a `TBNet` state dict into `ChestNet`: the backbone and the TB row.

    A model fine-tuned from the frozen checkpoint is still a new model: it gets a new run
    ID, full re-validation and new thresholds (docs/runbook/frozen-tb-checkpoint.md).
    The pneumonia row keeps its fresh initialisation so the two tasks can diverge.
    """
    if not isinstance(model, ChestNet):
        raise TypeError(f"expected ChestNet, got {type(model).__name__}")
    if "fc.weight" not in state_dict or "fc.bias" not in state_dict:
        raise ValueError("state dict has no fc.weight/fc.bias, so it is not a TBNet checkpoint")
    row = state_dict["fc.weight"]
    if tuple(row.shape) != (1, model.fc.in_features):
        raise ValueError(f"TB row shape {tuple(row.shape)} does not fit a {model.fc.in_features}-wide head")
    backbone = {k[len("backbone."):]: v for k, v in state_dict.items() if k.startswith("backbone.")}
    if not backbone:
        raise ValueError("state dict has no backbone weights")
    with torch.no_grad():
        model.backbone.load_state_dict(backbone, strict=True)
        model.fc.weight[TB_INDEX].copy_(state_dict["fc.weight"][0].to(model.fc.weight.dtype))
        model.fc.bias[TB_INDEX].copy_(state_dict["fc.bias"][0].to(model.fc.bias.dtype))
    return model
