# 1. opponent=None 
# two-agent / self-play. One ply per step(). The
# observation is always canonical for the player to
# move, so it flips sides every call. Reward is +1
# to the player who just moved on a winning move,
# 0 otherwise; the loser's -1 must be assigned by
# your learner (negate the value target across plies).

# 2. opponent=fn 
# single-agent. fn(env) -> column picks the opponent
# move; the env auto-plays it so the agent always
# observes its own turn. Reward is from the agent's          
# perspective: +1 win, -1 loss, 0 draw.

from __future__ import annotations

import numpy as np
import gymnasium as gym
from gymnasium import spaces
from connect4 import Connect4, WIDTH, HEIGHT


def random_opponent(env: "Connect4Env") -> int:
    return int(env.np_random.choice(env.game.legal_actions()))


class Connect4Env(gym.Env):
    metadata = {"render_modes": ["ansi"]}

    def __init__(self, opponent=None, agent_plays_first: bool | None = None, illegal_move_penalty: float = -1.0, render_mode: str | None = None):
        super().__init__()
        self.opponent = opponent
        self.agent_plays_first = agent_plays_first # None = randomise who is red each episode
        self.illegal_move_penalty = illegal_move_penalty
        self.render_mode = render_mode

        self.action_space = spaces.Discrete(WIDTH)
        self.observation_space = spaces.Box(low=0.0, high=1.0, shape=(2, HEIGHT, WIDTH), dtype=np.float32)
        self.game = Connect4.new()
        self.agent_sign = 1  # used only in single-agent mode

    def reset(self, *, seed=None, options=None):
        super().reset(seed=seed)
        self.game = Connect4.new()

        if self.opponent is not None:
            if self.agent_plays_first is None: first = bool(self.np_random.integers(2))
            else: first = self.agent_plays_first
            self.agent_sign = 1 if first else -1.
            if self.agent_sign == -1: self.opponent_move()

        return self.obs(), self.info()

    def step(self, action):
        if action not in self.game.legal_actions(): return (self.obs(), float(self.illegal_move_penalty), True, False, self.info())

        _, r_mover, done, info = self.game.step(action)
        if self.opponent is None: return self.obs(), float(r_mover), done, False, info
        if done: return self.obs(), self.agent_reward(), True, False, self.info()

        self.opponent_move()
        done = self.game.is_terminal
        return self.obs(), self.agent_reward(), done, False, self.info()

    def render(self):
        if self.render_mode == "ansi":
            return self.game.render()

    def action_masks(self) -> np.ndarray:
        return self.game.legal_mask().astype(bool)

    def opponent_move(self):
        if self.game.is_terminal: return
        col = self.opponent(self)
        if col not in self.game.legal_actions(): raise ValueError(f"opponent returned illegal action {col}")
        self.game.step(col)

    def obs(self) -> np.ndarray:
        if self.opponent is not None: return self.game.observation(perspective=self.agent_sign)
        else: return self.game.observation()  # player to move

    def agent_reward(self) -> float:
        if self.game.winner_sign == 0: return 0.0
        else: return 1.0 if self.game.winner_sign == self.agent_sign else -1.0

    def info(self) -> dict:
        return {
            "winner_sign": self.game.winner_sign,
            "draw": self.game.is_draw,
            "player_to_move": self.game.player_to_move,
            "legal_mask": self.game.legal_mask(),
            "action_mask": self.action_masks(),
        }
