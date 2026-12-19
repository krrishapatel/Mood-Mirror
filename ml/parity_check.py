"""Write Python features for a few raw RAVDESS clips so parity_check.mjs can compare the TS version.

Usage: python ml/parity_check.py ml/data/raw/ravdess && node ml/parity_check.mjs
"""
import json
import sys
from pathlib import Path

import librosa
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from features import SR, log_mel, windows  # noqa: E402

files = sorted(Path(sys.argv[1]).rglob("03-01-*.wav"))
rng = np.random.default_rng(0)
picks = [[files[i]] for i in rng.choice(len(files), 6, replace=False)]
picks.append([files[i] for i in rng.choice(len(files), 4, replace=False)])  # ~14 s concatenation -> several windows
out = []
for group in picks:
    y = np.concatenate([librosa.load(f, sr=SR, mono=True)[0] for f in group])
    f = Path("+".join(g.name for g in group))
    feats = np.stack([log_mel(w) for w in windows(y.astype(np.float64))])
    out.append({"name": f.name, "audio": y.astype(np.float64).tolist(), "features": feats.ravel().tolist(), "shape": list(feats.shape)})
(Path(__file__).parent / "data" / "parity.json").write_text(json.dumps(out))
print(f"wrote {len(out)} clips")
