from __future__ import annotations

import torch
import torch.nn as nn
import torch.nn.functional as F

from connect4 import WIDTH, HEIGHT


class ResBlock(nn.Module):
    def __init__(self, ch: int):
        super().__init__()
        self.c1 = nn.Conv2d(ch, ch, 3, padding=1, bias=False)
        self.b1 = nn.BatchNorm2d(ch)
        self.c2 = nn.Conv2d(ch, ch, 3, padding=1, bias=False)
        self.b2 = nn.BatchNorm2d(ch)

    def forward(self, x):
        y = F.relu(self.b1(self.c1(x)))
        y = self.b2(self.c2(y))
        return F.relu(x + y)


# input: (2, 6, 7), one channel for each player's pieces
# policy: 7 logits one per column. illegal columns masked during inference not by network
# value: scalar in [-1, 1], expected game result for the player to move
class Connect4Net(nn.Module):
    def __init__(self, channels: int=64, blocks: int=4):
        super().__init__()
        self.stem = nn.Sequential(
            nn.Conv2d(2, channels, 3, padding=1, bias=False),
            nn.BatchNorm2d(channels),
            nn.ReLU(inplace=True),
        )
        self.res = nn.Sequential(*[ResBlock(channels) for _ in range(blocks)])

        # Policy head
        self.p_conv = nn.Conv2d(channels, 2, 1, bias=False)
        self.p_bn = nn.BatchNorm2d(2)
        self.p_fc = nn.Linear(2*HEIGHT*WIDTH, WIDTH)

        # Value head
        self.v_conv = nn.Conv2d(channels, 1, 1, bias=False)
        self.v_bn = nn.BatchNorm2d(1)
        self.v_fc1 = nn.Linear(HEIGHT*WIDTH, 64)
        self.v_fc2 = nn.Linear(64, 1)

    def forward(self, x):
        x = self.stem(x)
        x = self.res(x)

        p = F.relu(self.p_bn(self.p_conv(x)))
        p = self.p_fc(p.flatten(1))  # raw logits (mask later)

        v = F.relu(self.v_bn(self.v_conv(x)))
        v = F.relu(self.v_fc1(v.flatten(1)))
        v = torch.tanh(self.v_fc2(v)).squeeze(-1)
        return p, v

    @torch.no_grad()
    def infer(self, obs, legal_mask):
        self.eval()
        x = torch.as_tensor(obs).unsqueeze(0)
        logits, value = self.forward(x)
        logits = logits.squeeze(0)
        mask = torch.as_tensor(legal_mask, dtype=torch.bool)
        logits = logits.masked_fill(~mask, float("-inf"))
        probs = F.softmax(logits, dim=-1)
        return probs.cpu().numpy(), value.item()
