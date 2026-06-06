from __future__ import annotations

import math
import numpy as np
import config as config

from connect4 import Connect4, WIDTH


class Node:
    __slots__ = ("prior", "to_play", "children", "N", "W", "Q")

    def __init__(self, prior: float, to_play: int):
        self.prior = prior
        self.to_play = to_play # +1 / -1
        self.children: dict[int, Node] = {}
        self.N = 0   # visit count
        self.W = 0.0 # total accumulated value
        self.Q = 0.0 # position goodness estimator (W / N)


def ucb(parent: Node, child: Node, c_puct: float) -> float:
    return -child.Q + (c_puct * child.prior * math.sqrt(parent.N) / (1 + child.N))


class MCTS:
    def __init__(self, net, c_puct: float=config.C_PUCT, dirichlet_alpha: float=config.DIRICHLET_ALPHA, dirichlet_epsilon: float=config.DIRICHLET_ALPHA):
        self.net = net
        self.c_puct = c_puct
        self.dirichlet_alpha = dirichlet_alpha
        self.dirichlet_epsilon = dirichlet_epsilon

    def run(self, root_state: Connect4, sims: int=config.SIMS, add_noise: bool=True, rng: np.random.Generator=np.random.default_rng()):
        root = Node(0.0, root_state.player_to_move)
        self.expand(root, root_state)

        if add_noise and root.children:
            noise_samples = rng.dirichlet([self.dirichlet_alpha] * len(root.children))
            for action, noise in zip(root.children, noise_samples):
                child = root.children[action]
                child.prior = (1-self.dirichlet_epsilon) * child.prior + self.dirichlet_epsilon * noise

        for _ in range(sims):
            node = root
            state = root_state.clone()
            path = [node]

            while len(node.children) > 0:
                action, node = max(node.children.items(), key=lambda kv: ucb(path[-1], kv[1], self.c_puct))
                state.step(action)
                path.append(node)

            value = self.expand(node, state)

            for backnode in reversed(path):
                backnode.N += 1
                backnode.W += value
                backnode.Q = backnode.W / backnode.N
                value = -value

        counts = np.zeros(WIDTH)
        for action, child in root.children.items(): counts[action] = child.N
        return counts
    

    def expand(self, node: Node, state: Connect4) -> float:
        if state.is_terminal: 
            if state.winner_sign == 0: return 0.0
            else: return 1.0 if state.winner_sign == node.to_play else -1.0
        else:
            probs, value = self.net.infer(state.observation(), state.legal_mask())
            for a in state.legal_actions(): node.children[a] = Node(probs[a], -node.to_play)
            return value
