import Position from "../position/Position";
import socket from "../../scripts/socketConnection";
import "./Board.css";

const WIDTH = 7;
const HEIGHT = 6;

const EMPTY_BOARD = Array.from({ length: WIDTH }, () =>
    Array.from({ length: HEIGHT }, () => "empty")
);

// `board` is the server snapshot: board[col][row], row 0 = bottom, values "empty" | "red" | "yellow"
// we render the top row first, so iterate rows from HEIGHT-1 down to 0
const Board = ({
    room,
    joined,
    playing,
    board = EMPTY_BOARD,
    myColor,
    turnColor,
    winnerColor,
    draw,
    opponentQuit,
    iWantRematch,
    opponentWantsRematch,
    onRematch,
}) => {
    const myTurn = playing && myColor !== null && turnColor === myColor;
    const gameOver = Boolean(winnerColor) || draw;
    const canRematch = gameOver && !opponentQuit;

    const dropPiece = (column) => {
        if (!myTurn) return;
        socket.emit("make-move", room, column);
        // no local mutation, we wait for the server's game-update.
    };

    const status = () => {
        if (winnerColor) return winnerColor === myColor ? "YOU WON" : "YOU LOST";
        if (draw) return "DRAW";
        if (opponentQuit) return "Opponent left — YOU WIN";
        if (!joined) return "Join a Room to start playing!";
        if (!playing) return `Joined Room ${room}. Waiting for an opponent...`;
        return myTurn ? `Playing in Room ${room}. Your Turn.` : `Playing in Room ${room}. Opponent's Turn.`;
    };

    return (
        <div className="board-container">
            <h3 className="turn-indicator">{status()}</h3>

            {canRematch && (
                <div className="rematch">
                    <button
                        className="rematch-button"
                        onClick={onRematch}
                        disabled={iWantRematch}
                    >
                        {iWantRematch ? "Waiting for opponent..." : "Play Again"}
                    </button>
                    {opponentWantsRematch && !iWantRematch && (
                        <span className="rematch-hint">
                            Opponent wants a rematch
                        </span>
                    )}
                </div>
            )}
            {opponentQuit && gameOver && (
                <div className="rematch-hint">
                    Opponent left — no rematch available.
                </div>
            )}

            <div className="board">
                {Array.from({ length: WIDTH }, (_, col) => (
                    <div
                        key={col}
                        className={`column column-${col}`}
                        onClick={() => dropPiece(col)}
                    >
                        {Array.from({ length: HEIGHT }, (_, i) => {
                            const row = HEIGHT - 1 - i; // top row first
                            const value =
                                (board && board[col] && board[col][row]) ||
                                "empty";
                            return (
                                <Position
                                    key={row}
                                    pieceColor={
                                        value === "empty" ? "white" : value
                                    }
                                />
                            );
                        })}
                    </div>
                ))}
            </div>
        </div>
    );
};

export default Board;
