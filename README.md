# Connect-Four-Online

Connect-Four-Online is a full-stack website for playing Connect Four online against other people in real time and against a self-trained AlphaZero-style AI that runs locally in the browser.

## Features

* **Real-time online multiplayer** over Socket.IO, with a **server-authoritative** game engine: the server validates every move, win/draw, and rematch, so no game state is trusted from the client.
* **Single-player vs AI** that runs **fully client-side**. The trained network (ONNX) and Monte-Carlo Tree Search both execute in the browser, with no inference server and no round-trips.
* **An AlphaZero-lite training pipeline** in Python (self-play + MCTS + a residual policy/value network) used to produce the AI.

## Repository layout

```
client/                 React frontend
  src/ai/               browser AI: game engine + MCTS + onnxruntime-web agent
  src/pages/aiRoom/     local "play vs AI" page
  public/connect4.onnx  exported model
server/                 Node + Express + Socket.IO backend
  game.js               authoritative game engine (+ RL API)
  game.test.js          Jest tests for the rules engine
rl/                     Python training & tooling
  connect4.py           fast bitboard engine (mirrors game.js)
  connect4_env.py       Gymnasium environment
  model.py              residual policy/value network (PyTorch)
  mcts.py               PUCT Monte-Carlo Tree Search
  train.py              self-play training loop with arena gating
  play.py               play the agent in the terminal
  export_onnx.py        export a trained model to ONNX for the browser
```

## The web app

The frontend is built with **ReactJS**; the backend uses **Node**, **Express**, and **Socket.IO**. The game rules live in a single authoritative JavaScript engine on the server (`server/game.js`).

### Running locally

Two processes, on two terminals:

```bash
# 1. backend
cd server
npm install
npm run devStart        # nodemon; or `npm start` for plain node

# 2. frontend
cd client
npm install
npm start               # opens http://localhost:3000
```

To play multiplayer, open two browser windows, enter the **same room name** in each, and join. The second join starts the game.

### Tests

```bash
cd server
npm test                # Jest suite for the rules engine
```

### Deployment

The frontend deploys to **Google Firebase** and the backend to **Heroku**. The server reads `PORT` and `CLIENT_ORIGIN` from the environment; the client reads `REACT_APP_SERVER_URL` at build time (set it to the deployed backend URL).

## The AI

The opponent is trained with a compact **AlphaZero**-style loop:

1. **Self-play** generates training data. The current best network plays itself, using MCTS to choose moves. Each position is stored with the search's visit distribution (the policy target) and the final game result (the value target).
2. **Training** fits the network to that data on a replay buffer of recent games.
3. **Arena gating** promotes a newly trained network to "best" only if it beats the current best in a majority of head-to-head games, which protects the run from regressions.

### Train a model

```bash
cd rl
pip install -r requirements.txt

# a real run (CPU; multi-hour)
python training.py
```

Training writes `best.pt` (the promoted network) and `latest.pt`.

### Play against it in the terminal

```bash
cd rl
python play.py                       # MCTS agent, random who-moves-first
```

### Play against it in the browser

```bash
# 1. export the trained model to ONNX
cd rl
python export_onnx.py                # best.pt -> connect4.onnx

# 2. serve it as a static asset
cp connect4.onnx ../client/public/connect4.onnx

# 3. add the browser runtime
cd ../client
npm install onnxruntime-web
```

The page loads the ONNX model and runs MCTS in the browser to pick the agent's moves. Strength is controlled by the `SIMS` constant in `AIRoom.js` (more simulations = stronger but slower). If inference throws a WASM-related error, copy the `onnxruntime-web` `.wasm` files into `client/public/` (or point `ort.env.wasm.wasmPaths` at a CDN).

## Tech stack

* **Frontend:** React, Socket.IO client, onnxruntime-web
* **Backend:** Node, Express, Socket.IO, Jest
* **AI / RL:** Python, PyTorch, NumPy, Gymnasium, ONNX