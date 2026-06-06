from dataclasses import dataclass
import numpy as np

WIDTH = 7
HEIGHT = 6

@dataclass
class Connect4:
    board: list[list[int]] = None
    moves: int = 0
    winner_sign: int = 0  # +1 red, -1 yellow, 0 none

    def __post_init__(self):
        if self.board is None:
            self.board = [[0 for _ in range(WIDTH)] for _ in range(HEIGHT)]

    @classmethod
    def new(cls) -> "Connect4": return cls()

    def clone(self) -> "Connect4": 
        return Connect4(board=[row[:] for row in self.board], moves=self.moves, winner_sign=self.winner_sign)

    @property
    def player_to_move(self) -> int: return 1 if self.moves % 2 == 0 else -1

    @property
    def is_draw(self) -> bool: return self.winner_sign == 0 and self.moves == WIDTH * HEIGHT

    @property
    def is_terminal(self) -> bool: return self.winner_sign != 0 or self.is_draw

    def legal_actions(self) -> list[int]:
        return [c for c in range(WIDTH) if self.board[HEIGHT-1][c] == 0]

    def legal_mask(self) -> np.ndarray:
        mask = np.zeros(WIDTH)
        for c in self.legal_actions(): mask[c] = 1
        return mask

    def observation(self, perspective: int | None = None) -> np.ndarray:
        if perspective is None:
            perspective = self.player_to_move

        obs = np.zeros((2, HEIGHT, WIDTH), dtype=np.float32)
        for r in range(HEIGHT):
            for c in range(WIDTH):
                if self.board[r][c] == perspective: obs[0, r, c] = 1.0
                elif self.board[r][c] == -perspective: obs[1, r, c] = 1.0
        return obs

    def step(self, column: int):
        if self.is_terminal: raise ValueError("step() on a terminal state")
        elif column not in self.legal_actions(): raise ValueError(f"illegal action {column}; legal={self.legal_actions()}")

        mover = self.player_to_move
        placed_row = None
        for r in range(HEIGHT):
            if self.board[r][column] == 0:
                self.board[r][column] = mover
                placed_row = r
                break

        self.moves += 1
        if self.has_won_from(placed_row, column): self.winner_sign = mover
        done = self.is_terminal
        reward = 1.0 if self.winner_sign == mover else 0.0
        info = {"winner_sign": self.winner_sign, "draw": self.is_draw, "mover_sign": mover, "player_to_move": self.player_to_move, "legal_mask": self.legal_mask()}

        return self.observation(), reward, done, info

    def has_won_from(self, row, col) -> bool:
        player = self.board[row][col]
        directions = [(1, 0), (0, 1), (1, 1), (1, -1)]
        for dr, dc in directions:
            count = 1
            count += self.count_direction(row, col, dr, dc, player)
            count += self.count_direction(row, col, -dr, -dc, player)
            if count >= 4: return True
        return False

    def count_direction(self, row, col, dr, dc, player) -> int:
        count = 0
        while 0 <= row+dr < HEIGHT and 0 <= col+dc < WIDTH and self.board[row+dr][col+dc] == player:
            count += 1
            row += dr
            col += dc
        return count

    def render(self) -> str:
        rows = []

        for r in range(HEIGHT - 1, -1, -1):
            cells = []
            for c in range(WIDTH):
                if self.board[r][c] == 1:
                    cells.append("R")
                elif self.board[r][c] == -1:
                    cells.append("Y")
                else:
                    cells.append(".")
            rows.append(" ".join(cells))

        rows.append(" ".join(str(c) for c in range(WIDTH)))
        return "\n".join(rows)