export const WIDTH = 7;
export const HEIGHT = 6;

const DIRS = [
    [1, 0],
    [0, 1],
    [1, 1],
    [1, -1],
];

export class Connect4 {
    constructor() {
        this.board = Array.from({ length: WIDTH }, () =>
            new Array(HEIGHT).fill(0)
        );
        this.moves = 0;
        this.winnerSign = 0; // +1 / -1 / 0
    }

    static newGame() {
        return new Connect4();
    }

    clone() {
        const g = new Connect4();
        g.board = this.board.map((c) => c.slice());
        g.moves = this.moves;
        g.winnerSign = this.winnerSign;
        return g;
    }

    get playerToMove() {
        return this.moves % 2 === 0 ? 1 : -1;
    }

    get isDraw() {
        return this.winnerSign === 0 && this.moves === WIDTH * HEIGHT;
    }

    get isTerminal() {
        return this.winnerSign !== 0 || this.isDraw;
    }

    legalActions() {
        const out = [];
        for (let c = 0; c < WIDTH; c++) {
            if (this.board[c][HEIGHT - 1] === 0) out.push(c);
        }
        return out;
    }

    legalMask() {
        const m = new Array(WIDTH).fill(0);
        for (let c = 0; c < WIDTH; c++) {
            if (this.board[c][HEIGHT - 1] === 0) m[c] = 1;
        }
        return m;
    }

    run(c, r, dc, dr, sign) {
        let n = 0;
        let cc = c + dc;
        let rr = r + dr;
        while (
            cc >= 0 && cc < WIDTH &&
            rr >= 0 && rr < HEIGHT &&
            this.board[cc][rr] === sign
        ) {
            n++;
            cc += dc;
            rr += dr;
        }
        return n;
    }

    checkWin(c, r, sign) {
        for (const [dc, dr] of DIRS) {
            const count =
                1 + this.run(c, r, dc, dr, sign) + this.run(c, r, -dc, -dr, sign);
            if (count >= 4) return true;
        }
        return false;
    }

    // apply move for the player and returns { col, row, sign } (throws on illegal actions)
    step(column) {
        if (this.isTerminal) throw new Error("step() on a terminal state");
        const col = this.board[column];
        if (col === undefined || col[HEIGHT - 1] !== 0) {
            throw new Error(`illegal action ${column}`);
        }
        let row = 0;
        while (col[row] !== 0) row++;
        const sign = this.playerToMove;
        col[row] = sign;
        this.moves += 1;
        if (this.checkWin(column, row, sign)) this.winnerSign = sign;
        return { col: column, row, sign };
    }

    // (2, HEIGHT, WIDTH) observation as nested arrays (plane 0 = perspective discs, plane 1 = opponent. Row 0 = bottom)
    observation(perspective = null) {
        const p = perspective === null ? this.playerToMove : perspective;
        const planes = [
            Array.from({ length: HEIGHT }, () => new Array(WIDTH).fill(0)),
            Array.from({ length: HEIGHT }, () => new Array(WIDTH).fill(0)),
        ];
        for (let c = 0; c < WIDTH; c++) {
            for (let r = 0; r < HEIGHT; r++) {
                const v = this.board[c][r];
                if (v === p) planes[0][r][c] = 1;
                else if (v === -p) planes[1][r][c] = 1;
            }
        }
        return planes;
    }

    toInput(perspective = null) {
        const p = perspective === null ? this.playerToMove : perspective;
        const buf = new Float32Array(2 * HEIGHT * WIDTH);
        for (let c = 0; c < WIDTH; c++) {
            for (let r = 0; r < HEIGHT; r++) {
                const v = this.board[c][r];
                if (v === p) buf[0 * HEIGHT * WIDTH + r * WIDTH + c] = 1;
                else if (v === -p) buf[1 * HEIGHT * WIDTH + r * WIDTH + c] = 1;
            }
        }
        return buf;
    }

    colorBoard() {
        return this.board.map((col) => col.map((v) => (v === 1 ? "red" : v === -1 ? "yellow" : "empty")));
    }
}
