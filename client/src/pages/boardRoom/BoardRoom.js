import "./BoardRoom.css";
import Board from "../../components/board/Board";
import socket from "../../scripts/socketConnection";

const BoardRoom = ({
    room,
    joined,
    playing,
    board,
    myColor,
    turnColor,
    winnerColor,
    draw,
    opponentQuit,
    opponentLeft,
    gameOver,
    rematch,
}) => {
    const handleRematch = () => {
        if (!room || !gameOver || opponentQuit || opponentLeft) return;
        socket.emit("request-rematch", room);
    };

    return (
        <div className="game-page">
            <main className="board-container">
                <Board
                    room={room}
                    joined={joined}
                    playing={playing}
                    board={board}
                    myColor={myColor}
                    turnColor={turnColor}
                    winnerColor={winnerColor}
                    draw={draw}
                    opponentQuit={opponentQuit}
                    opponentLeft={opponentLeft}
                    gameOver={gameOver}
                    iWantRematch={rematch.mine}
                    opponentWantsRematch={rematch.theirs}
                    onRematch={handleRematch}
                />
            </main>
        </div>
    );
};

export default BoardRoom;
