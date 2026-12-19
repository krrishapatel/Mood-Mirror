"""Time the ONNX model with onnxruntime (Python, CPUExecutionProvider) on one 3 s window.
Usage: python ml/bench_latency.py"""
import time
from pathlib import Path

import numpy as np
import onnxruntime as ort

path = Path(__file__).parent.parent / "public" / "models" / "emotion_cnn.onnx"
for threads in [1, 4]:
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = threads
    sess = ort.InferenceSession(str(path), opts, providers=["CPUExecutionProvider"])
    x = np.random.default_rng(0).standard_normal((1, 1, 64, 297)).astype(np.float32)
    for _ in range(20):
        sess.run(None, {"logmel": x})
    ts = []
    for _ in range(200):
        t0 = time.perf_counter()
        sess.run(None, {"logmel": x})
        ts.append((time.perf_counter() - t0) * 1000)
    ts.sort()
    print(f"onnxruntime {ort.__version__} CPU, {threads} thread(s): median {ts[100]:.3f} ms, p90 {ts[180]:.3f} ms (n=200, batch 1, 3 s window)")
print(f"model size: {path.stat().st_size} bytes")
