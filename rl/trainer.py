from __future__ import annotations

import numpy as np
import torch
import torch.nn.functional as F
from tqdm.auto import tqdm

from connect4 import Connect4, WIDTH
from mcts import MCTS
import config as config
from collections import deque


def self_play_game(net, rng, exploration_moves=config.EXPLORATION_MOVES):
    state = Connect4.new()
    mcts = MCTS(net)

    history = []
    ply = 0
    while not state.is_terminal:
        counts = mcts.run(state, add_noise=True, rng=rng)
        if ply < exploration_moves:
            pi = counts / counts.sum()
            action = rng.choice(WIDTH, p=pi)
        else:
            pi = np.zeros(WIDTH)
            pi[counts.argmax()] = 1.0
            action = counts.argmax()
        
        history.append((state.observation(), pi, state.player_to_move))
        state.step(action)
        ply += 1

    samples = []
    for obs, pi, who in history:
        target_v = 0.0 if state.winner_sign == 0 else (1.0 if state.winner_sign == who else -1.0)
        samples.append((obs, pi, target_v))
    return samples, state.winner_sign, ply


class Trainer:
    def __init__(self, optimizer, rng):
        self.optimizer = optimizer
        self.rng = rng
        self.buffer = deque(maxlen=config.BUFFER_LEN)
        self.iter_label = None


    def self_play_step(self, best):
        samples = []
        red_wins = yel_wins = draws = 0
        ply_num = 0
        bar = tqdm(range(config.GAMES), desc=f"{self.iter_label} self-play", unit="games", leave=False)
        for game_i in bar:
            new_samples, winner_sign, ply = self_play_game(best, self.rng)
            samples.extend(new_samples)
            if winner_sign == 1: red_wins += 1
            elif winner_sign == -1: yel_wins += 1
            else: draws += 1
            ply_num += ply
            bar.set_postfix(R=red_wins, Y=yel_wins, D=draws, avg_ply=f"{ply_num / (game_i+1):.1f}")
        self.buffer.extend(samples)
        return dict(red=red_wins, yellow=yel_wins, draws=draws, avg_ply=ply_num/config.GAMES)


    def train_step(self, cand):
        total_policy_loss = total_value_loss = total_entropy = 0.0
        total_num = 0

        for ep in range(1, config.EPOCHS + 1):
            cand.train()
            idx = self.rng.permutation(len(self.buffer))
            epoch_policy_loss = epoch_value_loss = epoch_entropy = 0.0
            epoch_num = 0

            bar = tqdm(range(0, len(idx) - config.BATCH_SIZE + 1, config.BATCH_SIZE), desc=f"{self.iter_label} train ep{ep}/{config.EPOCHS}", unit="b", leave=False)
            for s in bar:
                batch = [self.buffer[i] for i in idx[s:s + config.BATCH_SIZE]]
                obs = torch.as_tensor(np.stack([b[0] for b in batch]))
                pi = torch.as_tensor(np.stack([b[1] for b in batch]))
                z = torch.as_tensor(np.array([b[2] for b in batch]))

                self.optimizer.zero_grad()
                logits, v = cand(obs)
                policy_loss = -(pi * F.log_softmax(logits, dim=-1)).sum(dim=1).mean()
                value_loss = F.mse_loss(v, z)
                loss = policy_loss + value_loss
                loss.backward()
                self.optimizer.step()

                with torch.no_grad():
                    probs = F.softmax(logits, dim=-1)
                    entropy = -(probs * probs.clamp_min(1e-9).log()).sum(dim=1).mean()

                epoch_policy_loss += policy_loss.item()
                epoch_value_loss += value_loss.item()
                epoch_entropy += entropy.item()
                epoch_num += 1
                bar.set_postfix(ploss=f"{epoch_policy_loss / epoch_num:.3f}", vloss=f"{epoch_value_loss / epoch_num:.3f}", ent=f"{epoch_entropy / epoch_num:.3f}")

            tqdm.write(f"{self.iter_label}   ep{ep}/{config.EPOCHS}: "
                        f"ploss={epoch_policy_loss / epoch_num:.3f}  "
                        f"vloss={epoch_value_loss / epoch_num:.3f}  "
                        f"ent={epoch_entropy / epoch_num:.3f}  "
                        f"({epoch_num} batches)")
            total_policy_loss += epoch_policy_loss
            total_value_loss += epoch_value_loss
            total_entropy += epoch_entropy
            total_num += epoch_num

        return dict(ploss=total_policy_loss / total_num, vloss=total_value_loss / total_num, entropy=total_entropy / total_num, batches=total_num)


    def arena_step(self, cand, best):
        cand_mcts, best_mcts = MCTS(cand), MCTS(best)
        cand_wins = best_wins = draws = 0
        bar = tqdm(range(config.ARENA), desc=f"{self.iter_label} arena", unit="g", leave=False)
        for g in bar:
            state = Connect4.new()

            if g % 2 == 0: red_mcts, yellow_mcts = cand_mcts, best_mcts
            else: red_mcts, yellow_mcts = best_mcts, cand_mcts

            while not state.is_terminal:
                mcts = red_mcts if state.player_to_move == 1 else yellow_mcts
                counts = mcts.run(state, add_noise=False, rng=self.rng)
                state.step(int(counts.argmax()))

            if state.winner_sign == 0: draws += 1
            elif (state.winner_sign == 1 and red_mcts is cand_mcts) or (state.winner_sign == -1 and yellow_mcts is cand_mcts): cand_wins += 1
            else: best_wins += 1
            bar.set_postfix(cand=cand_wins, best=best_wins, draw=draws)
        return dict(cand_wins=cand_wins, best_wins=best_wins, draws=draws)