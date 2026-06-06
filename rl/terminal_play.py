from __future__ import annotations

import numpy as np
import torch

from connect4 import Connect4, WIDTH
from model import Connect4Net
from mcts import MCTS
import config

SIMS = 400
RNG = np.random.default_rng()
FIRST = "human" # or "agent" or None
VERBOSE = True
MODEL = "old_models/best.pt"

net = Connect4Net().to(config.DEVICE)
net.load_state_dict(torch.load(MODEL, map_location=config.DEVICE))
net.eval()

print(f"Loaded {MODEL} on {config.DEVICE}. Agent: {"MCTS" if SIMS > 0 else "raw-policy"}")


def human_move(game: Connect4):
    legal = game.legal_actions()
    while True:
        col = input(f"Your move — column 0-{WIDTH-1} (q to quit): ").strip().lower()

        if col in ("q"): return None
        elif not col.lstrip("-").isdigit(): 
            print("please enter a column number")
            continue

        col = int(col)
        if col < 0 or col >= WIDTH:
            print(f"column must be 0-{WIDTH-1}")
            continue
        elif col not in legal:
            print(f"column {col} is full; legal columns: {legal}")
            continue
        return col


def agent_move(game, mcts):
    if SIMS > 0:
        counts = mcts.run(game, SIMS, add_noise=False)
        col = counts.argmax()
        if VERBOSE:
            _, value = net.infer(game.observation(), game.legal_mask())
            visits = counts / counts.sum() if counts.sum() else counts
            print(f"[agent eval {value:+.2f} for itself | visit share {np.array2string(visits, precision=2, suppress_small=True)}]")
    else:
        probs, value = net.infer(game.observation(), game.legal_mask())
        col = np.argmax(probs)
        if VERBOSE:
            print(f"[agent eval {value:+.2f} for itself | policy {np.array2string(probs, precision=2, suppress_small=True)}]")
    return col

if FIRST == "human": human_first = True
elif FIRST == "agent": human_first = False
else: human_first = bool(RNG.integers(2))

game = Connect4.new()
mcts = MCTS(net)

human_sign = 1 if human_first else -1
human_letter = "R" if human_sign == 1 else "Y"
agent_letter = "Y" if human_sign == 1 else "R"

print(f"You are '{human_letter}'. The agent is '{agent_letter}'.  {'You move' if human_first else 'The agent moves'} first.\n")
print(game.render())
print()

while not game.is_terminal:
    if game.player_to_move == human_sign: col = human_move(game)
    else: col = agent_move(game, mcts)
    
    if col == None: break
    game.step(col)
    print(game.render())
    print()
else:
    if game.winner_sign == 0:
        print("It's a draw.")
    elif game.winner_sign == human_sign:
        print("You win")
    else:
        print("The agent wins.")
