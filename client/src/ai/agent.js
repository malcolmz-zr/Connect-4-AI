import * as ort from "onnxruntime-web";
import { WIDTH, HEIGHT } from "./engine";
import { MCTS, argmax } from "./mcts";

let sessionPromise = null;

function getSession(modelUrl) {
    if (!sessionPromise) {
        sessionPromise = ort.InferenceSession.create(modelUrl, {
            executionProviders: ["wasm"],
            graphOptimizationLevel: "all",
        });
    }
    return sessionPromise;
}

function softmaxMasked(logits, mask) {
    let max = -Infinity;
    for (let i = 0; i < logits.length; i++) {
        if (mask[i] && logits[i] > max) max = logits[i];
    }
    const exp = new Array(logits.length).fill(0);
    let sum = 0;
    for (let i = 0; i < logits.length; i++) {
        if (mask[i]) {
            exp[i] = Math.exp(logits[i] - max);
            sum += exp[i];
        }
    }
    for (let i = 0; i < logits.length; i++) exp[i] = sum > 0 ? exp[i] / sum : 0;
    return exp;
}

// create an agent: `sims` controls MCTS strength (0 -> raw policy).
export async function createAgent({ modelUrl = "/connect4.onnx", sims = 120 } = {}) {
    const session = await getSession(modelUrl);
    const inName = session.inputNames[0];

    const evaluate = async (game) => {
        const input = game.toInput();
        const tensor = new ort.Tensor("float32", input, [1, 2, HEIGHT, WIDTH]);
        const out = await session.run({ [inName]: tensor });
        const logits = Array.from(out.policy.data);
        const value = out.value.data[0];
        const probs = softmaxMasked(logits, game.legalMask());
        return { probs, value };
    };

    const mcts = new MCTS(evaluate, {});

    return {
        sims,
        async chooseMove(game) {
            if (sims > 0) {
                const counts = await mcts.run(game, sims, { addNoise: false });
                const total = counts.reduce((a, b) => a + b, 0) || 1;
                const { value } = await evaluate(game);
                return {
                    col: argmax(counts),
                    value,
                    visits: counts.map((c) => c / total),
                };
            }
            const { probs, value } = await evaluate(game);
            return { col: argmax(probs), value, visits: probs };
        },
    };
}
