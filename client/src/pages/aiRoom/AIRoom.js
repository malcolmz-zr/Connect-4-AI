import { useEffect, useRef, useState, useCallback } from "react";
import Position from "../../components/position/Position";
import { Connect4, WIDTH, HEIGHT } from "../../ai/engine";
import { createAgent } from "../../ai/agent";
import "./AIRoom.css";

const SIMS = 120; // MCTS strength; lower = faster moves

export default function AIRoom() {
    const gameRef = useRef(new Connect4());
    const agentRef = useRef(null);

    const [grid, setGrid] = useState(gameRef.current.colorBoard());
    const [status, setStatus] = useState("Loading agent...");
    const [ready, setReady] = useState(false);
    const [thinking, setThinking] = useState(false);
    const [humanSign, setHumanSign] = useState(1);
    const [over, setOver] = useState(false);

    const sync = () => setGrid(gameRef.current.colorBoard().map((c) => c.slice()));

    const finishIfOver = useCallback(() => {
        const g = gameRef.current;
        if (!g.isTerminal) return false;
        if (g.winnerSign === 0) setStatus("Draw.");
        else if (g.winnerSign === humanSign) setStatus("You win!");
        else setStatus("The agent wins.");
        setOver(true);
        return true;
    }, [humanSign]);

    const agentMove = useCallback(async () => {
        const g = gameRef.current;
        if (g.isTerminal || !agentRef.current) return;
        setThinking(true);
        setStatus("Agent is thinking...");
        // Yield so the UI can paint the "thinking" state before the
        // (synchronous-ish) search runs.
        await new Promise((r) => setTimeout(r, 20));
        const { col } = await agentRef.current.chooseMove(g);
        g.step(col);
        sync();
        setThinking(false);
        if (!finishIfOver()) setStatus("Your turn.");
    }, [finishIfOver]);

    const startGame = useCallback(
        async (humanFirst) => {
            gameRef.current = new Connect4();
            const sign = humanFirst ? 1 : -1;
            setHumanSign(sign);
            setOver(false);
            sync();
            if (humanFirst) {
                setStatus("Your turn. You are red.");
            } else {
                setStatus("You are yellow. Agent moves first.");
                await agentMove();
            }
        },
        [agentMove]
    );

    // Load the ONNX agent once.
    useEffect(() => {
        let cancelled = false;
        createAgent({ sims: SIMS })
            .then((agent) => {
                if (cancelled) return;
                agentRef.current = agent;
                setReady(true);
                startGame(true);
            })
            .catch((err) => {
                console.error(err);
                setStatus(
                    "Could not load the agent. Is connect4.onnx in public/?"
                );
            });
        return () => {
            cancelled = true;
        };
        // startGame intentionally omitted: load-once on mount.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const onColumn = async (col) => {
        const g = gameRef.current;
        if (!ready || thinking || over) return;
        if (g.playerToMove !== humanSign) return;
        if (g.board[col][HEIGHT - 1] !== 0) return; // full column
        g.step(col);
        sync();
        if (finishIfOver()) return;
        await agentMove();
    };

    return (
        <div className="ai-room">
            <h3 className="ai-status">{status}</h3>
            <div className="ai-controls">
                <button disabled={!ready || thinking} onClick={() => startGame(true)}>
                    New game (you first)
                </button>
                <button disabled={!ready || thinking} onClick={() => startGame(false)}>
                    New game (agent first)
                </button>
            </div>
            <div className="ai-board">
                {Array.from({ length: WIDTH }, (_, col) => (
                    <div
                        key={col}
                        className={`ai-column ${
                            !ready || thinking || over ? "disabled" : ""
                        }`}
                        onClick={() => onColumn(col)}
                    >
                        {Array.from({ length: HEIGHT }, (_, i) => {
                            const row = HEIGHT - 1 - i; // top row first
                            const value = grid[col][row];
                            return (
                                <Position
                                    key={row}
                                    pieceColor={value === "empty" ? "white" : value}
                                />
                            );
                        })}
                    </div>
                ))}
            </div>
        </div>
    );
}
