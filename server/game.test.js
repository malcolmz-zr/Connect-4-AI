const { Game, WIDTH, HEIGHT } = require("./game");

// Drop a sequence of [color, column] moves, returning the last result.
function play(game, moves) {
    let last;
    for (const [color, col] of moves) last = game.drop(col, color);
    return last;
}

describe("Game — initial state", () => {
    test("starts empty, red to move, not over", () => {
        const g = new Game();
        expect(g.turn).toBe("red");
        expect(g.over).toBe(false);
        expect(g.winner).toBeNull();
        expect(g.draw).toBe(false);
        expect(g.board).toHaveLength(WIDTH);
        expect(g.board[0]).toHaveLength(HEIGHT);
        expect(g.board.flat().every((c) => c === "empty")).toBe(true);
    });
});

describe("Game — move validation", () => {
    test("legal drop returns position and advances the turn", () => {
        const g = new Game();
        expect(g.drop(3, "red")).toEqual({ col: 3, row: 0, color: "red" });
        expect(g.board[3][0]).toBe("red");
        expect(g.turn).toBe("yellow");
    });

    test("moving out of turn is rejected", () => {
        const g = new Game();
        expect(g.drop(0, "yellow")).toBeNull();
        expect(g.turn).toBe("red");
    });

    test("out-of-bounds and non-integer columns are rejected", () => {
        const g = new Game();
        expect(g.drop(-1, "red")).toBeNull();
        expect(g.drop(WIDTH, "red")).toBeNull();
        expect(g.drop(1.5, "red")).toBeNull();
        expect(g.turn).toBe("red");
    });

    test("dropping into a full column is rejected", () => {
        const g = new Game();
        for (let k = 0; k < HEIGHT; k++) g.drop(0, g.turn);
        expect(g.board[0][HEIGHT - 1]).not.toBe("empty");
        expect(g.drop(0, g.turn)).toBeNull();
    });

    test("pieces stack from the bottom up", () => {
        const g = new Game();
        g.drop(2, "red"); // row 0
        g.drop(2, "yellow"); // row 1
        expect(g.board[2][0]).toBe("red");
        expect(g.board[2][1]).toBe("yellow");
    });
});

describe("Game — win detection", () => {
    test("horizontal four wins", () => {
        const g = new Game();
        play(g, [
            ["red", 0], ["yellow", 0],
            ["red", 1], ["yellow", 1],
            ["red", 2], ["yellow", 2],
            ["red", 3],
        ]);
        expect(g.winner).toBe("red");
        expect(g.over).toBe(true);
    });

    test("vertical four wins", () => {
        const g = new Game();
        play(g, [
            ["red", 0], ["yellow", 1],
            ["red", 0], ["yellow", 1],
            ["red", 0], ["yellow", 1],
            ["red", 0],
        ]);
        expect(g.winner).toBe("red");
    });

    test("ascending diagonal four wins", () => {
        const g = new Game();
        play(g, [
            ["red", 0],
            ["yellow", 1], ["red", 1],
            ["yellow", 2], ["red", 2],
            ["yellow", 3], ["red", 2],
            ["yellow", 3], ["red", 3],
            ["yellow", 0], ["red", 3],
        ]);
        expect(g.winner).toBe("red");
    });

    test("no move is accepted after the game is over", () => {
        const g = new Game();
        play(g, [
            ["red", 0], ["yellow", 0],
            ["red", 1], ["yellow", 1],
            ["red", 2], ["yellow", 2],
            ["red", 3],
        ]);
        expect(g.over).toBe(true);
        expect(g.drop(4, "yellow")).toBeNull();
    });
});

describe("Game — draw detection", () => {
    test("a full board with no line ends in a draw", () => {
        const g = new Game();
        const groupA = [0, 1, 4, 5]; // red on even rows, yellow on odd

        // Fill every cell except the very last (top of column 6).
        for (let c = 0; c < WIDTH; c++) {
            for (let r = 0; r < HEIGHT; r++) {
                if (c === WIDTH - 1 && r === HEIGHT - 1) continue;
                const even = r % 2 === 0;
                g.board[c][r] = groupA.includes(c)
                    ? even ? "red" : "yellow"
                    : even ? "yellow" : "red";
            }
        }

        // Column 6 is in the "yellow on even" group; its top cell
        // (row 5, odd) should be red.
        g.turn = "red";
        const res = g.drop(6, "red");

        expect(res).toEqual({ col: 6, row: HEIGHT - 1, color: "red" });
        expect(g.winner).toBeNull();
        expect(g.draw).toBe(true);
        expect(g.over).toBe(true);
    });
});

describe("Game — snapshot", () => {
    test("snapshot is a deep copy of the board", () => {
        const g = new Game();
        g.drop(0, "red");
        const snap = g.snapshot();
        snap.board[0][0] = "yellow"; // mutate the copy
        expect(g.board[0][0]).toBe("red"); // original untouched
        expect(snap.turn).toBe("yellow");
        expect(snap.winner).toBeNull();
        expect(snap.draw).toBe(false);
    });
});