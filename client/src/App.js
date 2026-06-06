import "./App.css";
import { useState, useEffect } from "react";
import socket from "./scripts/socketConnection";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import NavigationBar from "./components/navigationBar/NavigationBar";
import ConnectionRoom from "./pages/connectionRoom/ConnectionRoom";
import BoardRoom from "./pages/boardRoom/BoardRoom";
   import AIRoom from "./pages/aiRoom/AIRoom";
   
const EMPTY_BOARD = Array.from({ length: 7 }, () =>
    Array.from({ length: 6 }, () => "empty")
);

function App() {
    const [connected, setConnected] = useState(false);

    /* MESSAGING */
    // keeps track of messages sent
    const [messages, setMessages] = useState([]);

    /* ROOM */
    // keeps track of current room and if joined
    // - if room is not set, then the user has not tried to join a room
    // - if !joined and room is set, then the user tried to join the room, but the room was full
    // - if joined and room is set, then the user successfully joined the room
    const [room, setRoom] = useState("");
    const [joined, setJoined] = useState(false);

    /* GAME STATE */ 
    // all driven by the server, never computed locally.
    const [board, setBoard] = useState(EMPTY_BOARD);
    const [myColor, setMyColor] = useState(null);
    const [turnColor, setTurnColor] = useState(null);
    const [winnerColor, setWinnerColor] = useState(null);
    const [draw, setDraw] = useState(false);
    const [opponentQuit, setOpponentQuit] = useState(false);

    /* REMATCH */
    const [opponentLeft, setOpponentLeft] = useState(false);
    const [rematch, setRematch] = useState({ mine: false, theirs: false });

    const gameOver = Boolean(winnerColor) || draw || opponentQuit;
    const playing = joined && myColor !== null && !gameOver && !opponentLeft;

    // register every socket listener exactly once, and tear them all down on unmount
    // functional state updaters avoid stale closures
    useEffect(() => {
        const resetGame = () => {
            setBoard(EMPTY_BOARD);
            setMyColor(null);
            setTurnColor(null);
            setWinnerColor(null);
            setDraw(false);
            setOpponentQuit(false);
            setOpponentLeft(false);
            setRematch({ mine: false, theirs: false });
        };

        const onConnect = () => setConnected(true);
        const onDisconnect = () => setConnected(false);

        const onReceiveMessage = (message) =>
            setMessages((prev) => [...prev, message]);

        const onJoinResult = ({ success, roomID }) => {
            setJoined(success);
            setRoom(roomID || "");
            if (success) resetGame();
        };

        const onStartGame = ({ yourColor, board: b, turnColor: t }) => {
            resetGame();
            setMyColor(yourColor);
            setBoard(b);
            setTurnColor(t);
        };

        const onGameUpdate = ({ board: b, turnColor: t, winnerColor: w, draw: d }) => {
            setBoard(b);
            setTurnColor(t);
            setWinnerColor(w);
            setDraw(d);
        };

        const onOpponentQuit = () => setOpponentQuit(true);
        const onOpponentLeft = () => setOpponentLeft(true);
        const onRematchStatus = ({ mine, theirs }) => setRematch({ mine, theirs });

        socket.on("connect", onConnect);
        socket.on("disconnect", onDisconnect);
        socket.on("receive-message", onReceiveMessage);
        socket.on("join-room-result", onJoinResult);
        socket.on("start-game", onStartGame);
        socket.on("game-update", onGameUpdate);
        socket.on("opponent-quit", onOpponentQuit);
        socket.on("opponent-left", onOpponentLeft);
        socket.on("rematch-status", onRematchStatus);

        if (socket.connected) setConnected(true);

        return () => {
            socket.off("connect", onConnect);
            socket.off("disconnect", onDisconnect);
            socket.off("receive-message", onReceiveMessage);
            socket.off("join-room-result", onJoinResult);
            socket.off("start-game", onStartGame);
            socket.off("game-update", onGameUpdate);
            socket.off("opponent-quit", onOpponentQuit);
            socket.off("opponent-left", onOpponentLeft);
            socket.off("rematch-status", onRematchStatus);
        };
    }, []);

    const addMessage = (message) =>
        setMessages((prev) => [...prev, message]);

    // render laoding page while waiting for server connection
    if (!connected) {
        return (
            <div className="app">
                <BrowserRouter>
                    <NavigationBar />
                    <div>Connecting to Server...</div>
                </BrowserRouter>
            </div>
        );
    }

    // render normal page when connected to server
    return (
        <div className="app">
            <BrowserRouter>
                <NavigationBar />
                <Routes>
                    <Route
                        path="/"
                        element={
                            <ConnectionRoom
                                messages={messages}
                                addMessage={addMessage}
                                room={room}
                                joined={joined}
                            />
                        }
                    />
                    <Route
                        path="/board"
                        element={
                            <BoardRoom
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
                                rematch={rematch}
                            />
                        }
                    />
                    <Route path="/ai" element={<AIRoom />} />
                </Routes>
            </BrowserRouter>
        </div>
    );
}

export default App;
