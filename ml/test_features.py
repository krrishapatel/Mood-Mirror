"""Check that utils/audioFeatures.ts gives the same features as ml/features.py.

Runs ml/parity_check.mjs on synthetic clips, so it works without the RAVDESS data.
If ml/data/parity.json exists (from ml/parity_check.py), the real clips are checked too.

Run: .venv/bin/python -m pytest ml   (or npm test)
"""
import json
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).parent))
from features import MEL_FB, N_FFT, N_MELS, SR, log_mel, windows  # noqa: E402

ML = Path(__file__).parent
SCRIPT = ML / "parity_check.mjs"
REAL = ML / "data" / "parity.json"

pytestmark = pytest.mark.skipif(shutil.which("node") is None, reason="node not installed")


def synthetic_clips():
    rng = np.random.default_rng(0)
    t = lambda sec: np.arange(int(SR * sec)) / SR  # noqa: E731
    silence = lambda sec: np.zeros(int(SR * sec))  # noqa: E731
    tone = 0.3 * np.sin(2 * np.pi * 220 * t(2.0)) + 0.1 * np.sin(2 * np.pi * 1760 * t(2.0))
    chirp = 0.4 * np.sin(2 * np.pi * (100 + 1500 * t(4.0)) * t(4.0))
    return {
        "noise_1s": 0.1 * rng.standard_normal(SR),  # shorter than 3 s, gets repeated
        "tone_with_silence": np.concatenate([silence(0.5), tone, silence(0.7)]),  # trimmed
        "chirp_4s": chirp,  # two windows
        "noise_bursts_14s": np.concatenate(
            [np.concatenate([0.2 * rng.standard_normal(int(SR * 1.5)), 0.001 * rng.standard_normal(SR // 5)]) for _ in range(8)]
        ),  # many windows
        "exact_3s": 0.05 * rng.standard_normal(3 * SR),
    }


def python_features(name, y):
    y = np.asarray(y, dtype=np.float64)
    feats = np.stack([log_mel(w) for w in windows(y)])
    return {"name": name, "audio": y.tolist(), "features": feats.ravel().tolist(), "shape": list(feats.shape)}


def run_parity(path):
    proc = subprocess.run(["node", "--no-warnings", str(SCRIPT), str(path)], capture_output=True, text=True)
    assert proc.returncode == 0, proc.stdout + proc.stderr
    return proc.stdout


def test_ts_matches_python_on_synthetic_clips(tmp_path):
    clips = [python_features(n, y) for n, y in synthetic_clips().items()]
    path = tmp_path / "parity.json"
    path.write_text(json.dumps(clips))
    out = run_parity(path)
    assert f"over {len(clips)} clips" in out


@pytest.mark.skipif(not REAL.exists(), reason="run ml/parity_check.py first to build ml/data/parity.json")
def test_ts_matches_python_on_ravdess_clips():
    run_parity(REAL)


def test_filterbank_matches_librosa():
    librosa = pytest.importorskip("librosa")
    ref = librosa.filters.mel(sr=SR, n_fft=N_FFT, n_mels=N_MELS, fmin=0.0, fmax=8000.0)
    assert np.max(np.abs(MEL_FB - ref)) < 1e-6
