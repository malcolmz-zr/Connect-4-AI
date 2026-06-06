// mirrors rl/mcts.py
import { WIDTH } from "./engine";

class Node {
    constructor(prior, toPlay) {
        this.prior = prior;
        this.toPlay = toPlay; // +1 / -1
        this.children = new Map(); // action -> Node
        this.N = 0;
        this.W = 0;
        this.Q = 0;
    }
}

function dirichlet(alpha, k, rng) {
    const g = [];
    let sum = 0;
    for (let i = 0; i < k; i++) {
        const x = gamma(alpha, rng);
        g.push(x);
        sum += x;
    }
    return g.map((x) => x / sum);
}

function gamma(alpha, rng) {
    if (alpha < 1) {
        const u = rng();
        return gamma(alpha + 1, rng) * Math.pow(u, 1 / alpha);
    }
    const d = alpha - 1 / 3;
    const c = 1 / Math.sqrt(9 * d);
    while (true) {
        let x, v;
        do {
            x = gaussian(rng);
            v = 1 + c * x;
        } while (v <= 0);
        v = v * v * v;
        const u = rng();
        if (u < 1 - 0.0331 * x * x * x * x) return d * v;
        if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
    }
}

function gaussian(rng) {
    let u = 0, v = 0;
    while (u === 0) u = rng();
    while (v === 0) v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export class MCTS {
    constructor(evaluate, opts = {}) {
        this.evaluate = evaluate; // async (game) => {probs, value}
        this.cPuct = opts.cPuct ?? 1.5;
        this.dirAlpha = opts.dirAlpha ?? 1.0;
        this.dirEps = opts.dirEps ?? 0.25;
        this.cache = new Map(); // board-key -> {probs, value}
    }

    key(game) {
        // Compact key: cells joined; player-to-move folded in via length.
        let s = "";
        for (let c = 0; c < WIDTH; c++) s += game.board[c].join("") + "|";
        return s + game.playerToMove;
    }

    async evalCached(game) {
        const k = this.key(game);
        let v = this.cache.get(k);
        if (v === undefined) {
            v = await this.evaluate(game);
            this.cache.set(k, v);
        }
        return v;
    }

    async expand(node, state) {
        if (state.isTerminal) {
            if (state.winnerSign === 0) return 0;
            else return state.winnerSign === node.toPlay ? 1 : -1;
        }
        const { probs, value } = await this.evalCached(state);
        for (const a of state.legalActions()) {
            node.children.set(a, new Node(probs[a], -node.toPlay));
        }
        return value;
    }

    async run(rootState, nSims, opts = {}) {
        const addNoise = opts.addNoise ?? false;
        const rng = opts.rng ?? Math.random;

        const root = new Node(0, rootState.playerToMove);
        await this.expand(root, rootState);

        if (addNoise && root.children.size > 0) {
            const ks = [...root.children.keys()];
            const noise = dirichlet(this.dirAlpha, ks.length, rng);
            ks.forEach((a, i) => {
                const ch = root.children.get(a);
                ch.prior = (1 - this.dirEps) * ch.prior + this.dirEps * noise[i];
            });
        }

        for (let s = 0; s < nSims; s++) {
            let node = root;
            const state = rootState.clone();
            const path = [node];

            // selection
            while (node.children.size > 0) {
                let bestA = -1;
                let bestU = -Infinity;
                const parent = node;
                for (const [a, child] of node.children) {
                    const u =
                        -child.Q +
                        this.cPuct *
                            child.prior *
                            Math.sqrt(parent.N) /
                            (1 + child.N);
                    if (u > bestU) {
                        bestU = u;
                        bestA = a;
                    }
                }
                node = node.children.get(bestA);
                state.step(bestA);
                path.push(node);
            }

            let value = await this.expand(node, state);

            for (let i = path.length - 1; i >= 0; i--) {
                const nd = path[i];
                nd.N += 1;
                nd.W += value;
                nd.Q = nd.W / nd.N;
                value = -value;
            }
        }

        const counts = new Array(WIDTH).fill(0);
        for (const [a, child] of root.children) counts[a] = child.N;
        return counts;
    }
}

export function argmax(arr) {
    let bi = 0;
    let bv = -Infinity;
    for (let i = 0; i < arr.length; i++) {
        if (arr[i] > bv) {
            bv = arr[i];
            bi = i;
        }
    }
    return bi;
}
