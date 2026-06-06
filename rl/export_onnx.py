"""Export a trained Connect-4 net (best.pt) to ONNX for the browser.

    python export_onnx.py                       # best.pt -> connect4.onnx
    python export_onnx.py --model latest.pt --out client.onnx

Copy the resulting .onnx into the web client's public/ folder so it is
served as a static asset (see the client-side AI integration notes).
The network does its own softmax-free policy logits + tanh value; the
JS side applies the legal-move mask and softmax.
"""

from __future__ import annotations

import argparse

import numpy as np
import torch

from model import Connect4Net, HEIGHT, WIDTH


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default="models/best.pt")
    ap.add_argument("--out", default="models/connect4.onnx")
    ap.add_argument("--opset", type=int, default=17)
    ap.add_argument("--check", action="store_true", default=True,
                    help="verify ONNX outputs match PyTorch")
    args = ap.parse_args()

    net = Connect4Net()
    net.load_state_dict(torch.load(args.model, map_location="cpu"))
    net.eval()

    dummy = torch.zeros(1, 2, HEIGHT, WIDTH)
    torch.onnx.export(
        net,
        dummy,
        args.out,
        input_names=["board"],
        output_names=["policy", "value"],
        dynamic_axes={
            "board": {0: "batch"},
            "policy": {0: "batch"},
            "value": {0: "batch"},
        },
        opset_version=args.opset,
        do_constant_folding=True,
        dynamo=False,
    )
    print(f"exported {args.out} (opset {args.opset})")

    if args.check:
        import onnxruntime as ort

        sess = ort.InferenceSession(args.out, providers=["CPUExecutionProvider"])
        rng = np.random.default_rng(0)
        max_p = max_v = 0.0
        for _ in range(20):
            # Random *legal* board states (0/1 in the two planes, disjoint).
            x = np.zeros((1, 2, HEIGHT, WIDTH), dtype=np.float32)
            for c in range(WIDTH):
                filled = rng.integers(0, HEIGHT + 1)
                for r in range(filled):
                    x[0, rng.integers(0, 2), r, c] = 1.0
            with torch.no_grad():
                tp, tv = net(torch.from_numpy(x))
            op, ov = sess.run(None, {"board": x})
            max_p = max(max_p, float(np.abs(tp.numpy() - op).max()))
            max_v = max(max_v, float(np.abs(tv.numpy() - ov.reshape(-1)).max()))
        print(f"parity vs PyTorch: max|d policy|={max_p:.2e}  max|d value|={max_v:.2e}")
        assert max_p < 1e-4 and max_v < 1e-4, "ONNX/PyTorch mismatch!"
        print("ONNX export verified.")


if __name__ == "__main__":
    main()
