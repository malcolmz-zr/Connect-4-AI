import config as config
import torch
import random
import numpy as np
from model import Connect4Net
from trainer import Trainer
import os
os.makedirs("models", exist_ok=True)

print(f"device={config.DEVICE}")
torch.manual_seed(config.SEED)
random.seed(config.SEED)
rng = np.random.default_rng(config.SEED)

best = Connect4Net().to(config.DEVICE)
cand = Connect4Net().to(config.DEVICE)
cand.load_state_dict(best.state_dict())

optimizer = torch.optim.Adam(cand.parameters(), lr=config.STEP_SIZE, weight_decay=config.WEIGHT_DECAY)
trainer = Trainer(optimizer=optimizer, rng=rng)
for it in range(1, config.ITERS+1):
    trainer.iter_label = f"[iter {it:>3}/{config.ITERS}]"

    summary = trainer.self_play_step(best)
    train = trainer.train_step(cand)
    arena = trainer.arena_step(cand, best)

    decisive = arena["cand_wins"] + arena["best_wins"]
    win_rate = arena["cand_wins"] / decisive if decisive else 0.0
    if decisive > 0 and win_rate >= config.PROMOTE_THRESHOLD:
        best.load_state_dict(cand.state_dict())
        torch.save(best.state_dict(), "models/best.pt")
        print(f"PROMOTED (best updated)")
    else:
        print(f"kept best")
    torch.save(cand.state_dict(), "models/latest.pt")

    print()
    print(f"self-play: win_ratios={summary['red']:>3}R / {summary['yellow']:>3}Y / {summary['draws']:>3}D, " 
                     f"avg_ply={summary['avg_ply']:.1f}, "
                     f"buffer_len={len(trainer.buffer):>6}")
    print(f"training : policy_loss={train['ploss']:.3f}, "
                     f"value_loss={train['vloss']:.3f}, "
                     f"entropy={train['entropy']:.3f}, ({train['batches']} batches)")
    print(f"arena    : candidate={arena['cand_wins']}-{arena['best_wins']}-{arena['draws']}, "
                     f"decisive_wins={win_rate:.1%}")