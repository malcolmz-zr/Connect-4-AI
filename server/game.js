// Authoritative Connect Four game state. 
/*
    *   board[0][5]          board[6][5]
    *        |--------------------|
    *        |  |  |  |  |  |  |  |
    *        |--------------------|
    *        |  |  |  |  |  |  |  |
    *        |--------------------|
    *        |  |  |  |  |  |  |  |
    *        |--------------------|
    *        |  |  |  |  |  |  |  |
    *        |--------------------|
    *        |  |  |  |  |  |  |  |
    *        |--------------------|
    *        |  |  |  |  |  |  |  |
    *        |--------------------|
    *   board[0][0]          board[6][0]
    */
// board[col][row], row 0 = bottom. Values: "empty" | "red" | "yellow".

const WIDTH = 7;
const HEIGHT = 6;

class Game {
    constructor() {
        this.board = Array.from({ length: WIDTH }, () =>
            Array.from({ length: HEIGHT }, () => "empty")
        );
        this.turn = "red";
        this.winner = null;
        this.draw = false;
    }

    get over() {
        return this.winner !== null || this.draw;
    }

    // Attempt to drop `color` into `column`.
    // Returns { col, row, color } on success, or null if the move is illegal (game over/wrong turn/full column).
    drop(column, color) {
        if (this.over) return null;
        if (color !== this.turn) return null;
        if (!Number.isInteger(column) || column < 0 || column >= WIDTH) return null;

        const row = this.board[column].indexOf("empty");
        if (row === -1) return null;

        this.board[column][row] = color;

        if (this.checkWin(column, row, color)) {
            this.winner = color;
        } else if (this.isBoardFull()) {
            this.draw = true;
        } else {
            this.turn = color === "red" ? "yellow" : "red";
        }
        return { col: column, row, color };
    }

    isBoardFull() {
        return this.board.every((c) => c[HEIGHT - 1] !== "empty");
    }

    checkWin(c, r, color) {
        // [horizontal, vertical, diagonal1, diagonal2]
        const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
        for (const [dc, dr] of dirs) {
            const count = 1 + this.extends(c, r, dc, dr, color) + this.extends(c, r, -dc, -dr, color);
            if (count >= 4) return true;
        }
        return false;
    }

    extends(c, r, dc, dr, color) {
        let n = 0;
        let cc = c + dc;
        let rr = r + dr;
        while (cc >= 0 && cc < WIDTH && rr >= 0 && rr < HEIGHT && this.board[cc][rr] === color) {
            n++;
            cc += dc;
            rr += dr;
        }
        return n;
    }

    snapshot() {
        return {
            board: this.board.map((c) => c.slice()),
            turn: this.turn,
            winner: this.winner,
            draw: this.draw,
        };
    }
}

module.exports = { Game, WIDTH, HEIGHT };