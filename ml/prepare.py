"""Load RAVDESS speech clips, resample to 16 kHz, trim silence, cache to ml/data/clips.npz.

Usage: python ml/prepare.py ml/data/raw/ravdess
"""
import sys
from pathlib import Path

import librosa
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from features import SR, pad_wrap, trim_silence  # noqa: E402

# RAVDESS emotion code (3rd field of the filename) -> label
RAVDESS = {1: "neutral", 2: "calm", 3: "happy", 4: "sad", 5: "angry", 6: "fearful", 7: "disgust", 8: "surprised"}
LABELS = [RAVDESS[i] for i in range(1, 9)]


def main(root):
    files = sorted(Path(root).rglob("03-01-*.wav"))
    assert len(files) == 1440, f"expected 1440 speech clips, found {len(files)}"
    waves, labels, actors, names = [], [], [], []
    for f in files:
        parts = f.stem.split("-")
        y, _ = librosa.load(f, sr=SR, mono=True)  # soxr_hq resampling
        y = pad_wrap(trim_silence(y.astype(np.float64))).astype(np.float32)
        waves.append(y)
        labels.append(int(parts[2]) - 1)
        actors.append(int(parts[6]))
        names.append(f.name)
    lengths = np.array([len(w) for w in waves])
    out = Path(__file__).parent / "data" / "clips.npz"
    np.savez_compressed(
        out,
        audio=np.concatenate(waves),
        offsets=np.concatenate([[0], np.cumsum(lengths)]),
        labels=np.array(labels),
        actors=np.array(actors),
        names=np.array(names),
    )
    print(f"saved {len(waves)} clips to {out}; trimmed length mean {lengths.mean()/SR:.2f}s")


if __name__ == "__main__":
    main(sys.argv[1])
