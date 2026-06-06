// Connect Four server.
// - Authoritative game state per room (server validates every move).
// - Port and CORS origin come from the environment so this runs on
//   Heroku (which injects PORT) as well as locally.

const http = require("http");
const express = require("express");
const { Server } = require("socket.io");
const { Game } = require("./game");

const PORT = process.env.PORT || 8080;
// Comma-separated list, e.g. "https://your-app.web.app,http://localhost:3000"
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:3000";

const app = express();
app.get("/health", (_req, res) => res.json({ ok: true }));

const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: CLIENT_ORIGIN.split(",").map((s) => s.trim()) },
});

// roomID -> {
//   game: Game,
//   players: Map<socketId, "red"|"yellow"|null>,
//   rematch: Set<socketId>   // players who requested a rematch
// }
const rooms = new Map();

function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function broadcastState(roomID) {
    const room = rooms.get(roomID);
    if (!room) return;
    const snap = room.game.snapshot();
    io.to(roomID).emit("game-update", {
        board: snap.board,
        turnColor: snap.turn,
        winnerColor: snap.winner,
        draw: snap.draw,
    });
}

// Start (or restart) the game for a full room: fresh board, freshly
// randomized colors, rematch votes cleared. Shared by first-join and
// rematch.
function startGame(roomID) {
    const room = rooms.get(roomID);
    if (!room || room.players.size !== 2) return;

    const ids = shuffle(Array.from(room.players.keys()));
    room.players.set(ids[0], "red");
    room.players.set(ids[1], "yellow");
    room.game = new Game(); // red moves first
    room.rematch.clear();

    const snap = room.game.snapshot();
    for (const [sid, color] of room.players) {
        io.to(sid).emit("start-game", {
            yourColor: color,
            board: snap.board,
            turnColor: snap.turn,
        });
    }
}

// Per-socket view of the current rematch vote.
function emitRematchStatus(roomID) {
    const room = rooms.get(roomID);
    if (!room) return;
    for (const sid of room.players.keys()) {
        io.to(sid).emit("rematch-status", {
            mine: room.rematch.has(sid),
            theirs: [...room.rematch].some((s) => s !== sid),
        });
    }
}

// Remove a socket from a room. Mid-game departure = forfeit (the
// remaining player wins). Post-game departure = the lobby is gone, so
// the remaining player just can't rematch here.
function handleLeave(socket, roomID) {
    if (!roomID) return;
    socket.leave(roomID);
    if (socket.data.roomID === roomID) socket.data.roomID = null;

    const room = rooms.get(roomID);
    if (!room) return;

    const wasPlayer = room.players.delete(socket.id);
    room.rematch.delete(socket.id);
    if (!wasPlayer) {
        if (room.players.size === 0) rooms.delete(roomID);
        return;
    }

    for (const [sid, color] of room.players) {
        if (room.game.over) {
            io.to(sid).emit("opponent-left");
        } else {
            io.to(sid).emit("opponent-quit", { winnerColor: color });
        }
    }
    rooms.delete(roomID);
}

io.on("connection", (socket) => {
    socket.on("join-room", (roomID) => {
        if (typeof roomID !== "string" || roomID.trim() === "") {
            socket.emit("join-room-result", {
                success: false,
                roomID,
                reason: "invalid",
            });
            return;
        }

        // Leave any room we were already in before joining a new one.
        if (socket.data.roomID) handleLeave(socket, socket.data.roomID);

        let room = rooms.get(roomID);
        if (room && room.players.size >= 2) {
            socket.emit("join-room-result", {
                success: false,
                roomID,
                reason: "full",
            });
            return;
        }
        if (!room) {
            room = { game: new Game(), players: new Map(), rematch: new Set() };
            rooms.set(roomID, room);
        }

        socket.join(roomID);
        socket.data.roomID = roomID;
        room.players.set(socket.id, null); // color assigned at game start
        socket.emit("join-room-result", { success: true, roomID });

        if (room.players.size === 2) startGame(roomID);
    });

    socket.on("make-move", (roomID, column) => {
        const room = rooms.get(roomID);
        if (!room) return;
        const color = room.players.get(socket.id);
        if (!color) return; // not a player in this room

        // Game validates turn, bounds, and column fullness.
        const result = room.game.drop(column, color);
        if (!result) return; // illegal move: ignore silently

        broadcastState(roomID);
        // Room is kept alive after game over so players can rematch;
        // it is torn down on leave/disconnect.
    });

    socket.on("request-rematch", (roomID) => {
        const room = rooms.get(roomID);
        if (!room) return;
        if (!room.players.has(socket.id)) return; // players only
        if (!room.game.over) return; // only after a finished game

        room.rematch.add(socket.id);

        if (room.players.size === 2 && room.rematch.size === 2) {
            startGame(roomID); // resets board, colors, and votes
        } else {
            emitRematchStatus(roomID);
        }
    });

    socket.on("send-message", (message, roomID) => {
        if (typeof message !== "string") return;
        if (typeof roomID === "string" && roomID !== "") {
            socket.to(roomID).emit("receive-message", message);
        } else {
            socket.broadcast.emit("receive-message", message);
        }
    });

    socket.on("leave-room", (roomID) => {
        handleLeave(socket, roomID);
    });

    socket.on("disconnecting", () => {
        if (socket.data.roomID) handleLeave(socket, socket.data.roomID);
    });
});

server.listen(PORT, () => {
    console.log(`Listening on ${PORT}; CORS origin: ${CLIENT_ORIGIN}`);
});
