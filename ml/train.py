"""Train baselines + a small CNN on RAVDESS speech, evaluate on held-out actors, export ONNX.

Split (speaker-independent, by actor):
  train: actors 1-18   val: actors 19-20   test: actors 21-24

Usage:
  python ml/prepare.py ml/data/raw/ravdess      # once
  python ml/train.py                             # baselines + CNN + ONNX export
  python ml/train.py --cv-only                   # 6-fold cross-validation by actor -> ml/results_cv.json
"""
import argparse
import json
import sys
import time
from pathlib import Path

import librosa
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
from features import N_FRAMES, N_MELS, SR, log_mel, windows  # noqa: E402
from prepare import LABELS  # noqa: E402

TRAIN_ACTORS = list(range(1, 19))
VAL_ACTORS = [19, 20]
TEST_ACTORS = [21, 22, 23, 24]
SEED = 0


def load_clips():
    d = np.load(HERE / "data" / "clips.npz")
    audio, off = d["audio"], d["offsets"]
    clips = [audio[off[i] : off[i + 1]] for i in range(len(off) - 1)]
    return clips, d["labels"], d["actors"]


# ---------------------------------------------------------------- features
def clip_windows(clip, hop_sec):
    return np.stack([log_mel(w) for w in windows(clip, hop_sec=hop_sec, already_trimmed=True)])


def mfcc_stats(clip):
    m = librosa.feature.mfcc(y=clip.astype(np.float32), sr=SR, n_mfcc=40, n_fft=512, hop_length=160)
    return np.concatenate([m.mean(axis=1), m.std(axis=1)])


# ---------------------------------------------------------------- model
class SmallCNN(nn.Module):
    def __init__(self, n_classes=8, ch=(16, 32, 64, 128), dropout=0.3):
        super().__init__()
        layers, c_in = [], 1
        for c in ch:
            layers += [nn.Conv2d(c_in, c, 3, padding=1, bias=False), nn.BatchNorm2d(c), nn.ReLU(), nn.MaxPool2d(2)]
            c_in = c
        self.features = nn.Sequential(*layers)
        self.drop = nn.Dropout(dropout)
        self.fc = nn.Linear(c_in, n_classes)

    def forward(self, x):  # x: (N, 1, 64, 297)
        x = self.features(x)
        x = x.mean(dim=(2, 3))  # global average pool
        return self.fc(self.drop(x))


def spec_augment(x, n_freq=8, n_time=30):
    x = x.clone()
    for i in range(x.shape[0]):
        f0 = np.random.randint(0, N_MELS - n_freq)
        fw = np.random.randint(0, n_freq + 1)
        x[i, :, f0 : f0 + fw, :] = 0
        for _ in range(2):
            t0 = np.random.randint(0, N_FRAMES - n_time)
            tw = np.random.randint(0, n_time + 1)
            x[i, :, :, t0 : t0 + tw] = 0
    return x


def predict_clips(model, clip_feats, device):
    """Average softmax over each clip's 3 s windows (same as the browser)."""
    model.eval()
    probs = []
    with torch.no_grad():
        for w in clip_feats:
            x = torch.from_numpy(w[:, None]).to(device)
            probs.append(F.softmax(model(x), dim=1).mean(0).cpu().numpy())
    return np.stack(probs)


def train_cnn(train_pool, y_train, val_feats, y_val, epochs=60, log=True, device="cpu"):
    """train_pool: list (per clip) of window feature stacks at 0.25 s hop; one random window per clip per step."""
    torch.manual_seed(SEED)
    np.random.seed(SEED)
    model = SmallCNN().to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=2e-3, weight_decay=1e-3)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=3e-3, total_steps=epochs * int(np.ceil(len(train_pool) / 32)))
    best = (-1, None, -1)
    y_train_t = torch.tensor(y_train)
    for ep in range(epochs):
        model.train()
        perm = np.random.permutation(len(train_pool))
        tot = 0.0
        for b in range(0, len(perm), 32):
            idx = perm[b : b + 32]
            x = np.stack([train_pool[i][np.random.randint(len(train_pool[i]))] for i in idx])[:, None]
            x = spec_augment(torch.from_numpy(x)).to(device)
            loss = F.cross_entropy(model(x), y_train_t[idx].to(device), label_smoothing=0.1)
            opt.zero_grad()
            loss.backward()
            opt.step()
            sched.step()
            tot += loss.item() * len(idx)
        if val_feats is not None:
            p = predict_clips(model, val_feats, device)
            f1 = f1_score(y_val, p.argmax(1), average="macro")
            if f1 > best[0]:
                best = (f1, {k: v.clone() for k, v in model.state_dict().items()}, ep)
            if log and (ep % 5 == 4 or ep == epochs - 1):
                print(f"  epoch {ep+1:3d} loss {tot/len(perm):.3f} val acc {accuracy_score(y_val, p.argmax(1)):.3f} val macro-F1 {f1:.3f}")
    if best[1] is not None:
        model.load_state_dict(best[1])
        if log:
            print(f"  best val macro-F1 {best[0]:.3f} at epoch {best[2]+1}")
    return model, best[2] + 1


def metrics(y, pred):
    return {"accuracy": float(accuracy_score(y, pred)), "macro_f1": float(f1_score(y, pred, average="macro"))}


def run_lr(Xtr, ytr, Xva, yva):
    best = None
    for C in [0.01, 0.03, 0.1, 0.3, 1.0, 3.0]:
        clf = make_pipeline(StandardScaler(), LogisticRegression(C=C, max_iter=5000))
        clf.fit(Xtr, ytr)
        f1 = f1_score(yva, clf.predict(Xva), average="macro")
        if best is None or f1 > best[0]:
            best = (f1, C, clf)
    return best[2], best[1]


def run_cv(args, clips, labels, actors, eval_feats, train_pool, mfcc, idx_of, t0):
    print("6-fold cross-validation by actor ...")
    folds = [list(range(k, k + 4)) for k in range(1, 25, 4)]
    cv = {"majority": [], "logreg_mfcc": [], "cnn": []}
    for k, test_acts in enumerate(folds):
        rest = [a for a in range(1, 25) if a not in test_acts]
        val_acts = rest[-2:]
        train_acts = rest[:-2]
        tr_k, va_k, te_k = idx_of(train_acts), idx_of(val_acts), idx_of(test_acts)
        m = int(np.bincount(labels[tr_k], minlength=8).argmax())
        cv["majority"].append(metrics(labels[te_k], np.full(len(te_k), m)))
        lr_k, _ = run_lr(mfcc[tr_k], labels[tr_k], mfcc[va_k], labels[va_k])
        cv["logreg_mfcc"].append(metrics(labels[te_k], lr_k.predict(mfcc[te_k])))
        mk, _ = train_cnn([train_pool[i] for i in tr_k], labels[tr_k], [eval_feats[i] for i in va_k], labels[va_k], args.epochs, log=False, device=args.device)
        pk = predict_clips(mk, [eval_feats[i] for i in te_k], args.device).argmax(1)
        cv["cnn"].append(metrics(labels[te_k], pk))
        print(f"  fold {k+1} test actors {test_acts}: LR acc {cv['logreg_mfcc'][-1]['accuracy']:.3f} CNN acc {cv['cnn'][-1]['accuracy']:.3f} CNN F1 {cv['cnn'][-1]['macro_f1']:.3f}")
    results = {"device": args.device, "epochs": args.epochs, "cv6_by_actor": {
        name: {met: {"mean": float(np.mean([r[met] for r in rs])), "std": float(np.std([r[met] for r in rs])),
                     "folds": [r[met] for r in rs]} for met in ["accuracy", "macro_f1"]}
        for name, rs in cv.items()
    }}

    results["wall_time_sec"] = round(time.time() - t0, 1)
    (HERE / "results_cv.json").write_text(json.dumps(results, indent=1))
    print(json.dumps({k: {m: v[m]["mean"] for m in v} for k, v in results["cv6_by_actor"].items()}, indent=1))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--epochs", type=int, default=60)
    ap.add_argument("--device", default="cpu", help="cpu or mps (the shipped model was trained on cpu)")
    ap.add_argument("--cv-only", action="store_true", help="only run 6-fold CV by actor (no export)")
    args = ap.parse_args()
    torch.set_num_threads(4)
    t0 = time.time()

    clips, labels, actors = load_clips()
    print(f"{len(clips)} clips, {len(set(actors))} actors")
    print("extracting features ...")
    eval_feats = [clip_windows(c, 1.0) for c in clips]  # 1 s hop, as in the browser
    train_pool = [clip_windows(c, 0.25) for c in clips]  # denser windows for training crops
    mfcc = np.stack([mfcc_stats(c) for c in clips])
    print(f"  done in {time.time()-t0:.0f}s")

    def idx_of(acts):
        return np.where(np.isin(actors, acts))[0]

    if args.cv_only:
        run_cv(args, clips, labels, actors, eval_feats, train_pool, mfcc, idx_of, t0)
        return

    tr, va, te = idx_of(TRAIN_ACTORS), idx_of(VAL_ACTORS), idx_of(TEST_ACTORS)
    results = {"split": {"train_actors": TRAIN_ACTORS, "val_actors": VAL_ACTORS, "test_actors": TEST_ACTORS,
                         "n_train": len(tr), "n_val": len(va), "n_test": len(te)}, "labels": LABELS}

    # majority class (from training labels; ties broken by lowest index)
    maj = int(np.bincount(labels[tr], minlength=8).argmax())
    results["majority"] = {**metrics(labels[te], np.full(len(te), maj)), "class": LABELS[maj]}

    lr, C = run_lr(mfcc[tr], labels[tr], mfcc[va], labels[va])
    results["logreg_mfcc"] = {**metrics(labels[te], lr.predict(mfcc[te])), "C": C}

    print("training CNN on the fixed split ...")
    model, best_ep = train_cnn([train_pool[i] for i in tr], labels[tr], [eval_feats[i] for i in va], labels[va], args.epochs, device=args.device)
    model = model.cpu()
    p_te = predict_clips(model, [eval_feats[i] for i in te], "cpu")
    pred = p_te.argmax(1)
    results["cnn"] = {**metrics(labels[te], pred), "best_epoch": best_ep,
                      "params": int(sum(p.numel() for p in model.parameters()))}
    cm = confusion_matrix(labels[te], pred, labels=range(8))
    results["cnn_confusion_matrix"] = cm.tolist()
    results["cnn_per_class_f1"] = dict(zip(LABELS, map(float, f1_score(labels[te], pred, average=None, labels=range(8)))))
    print(json.dumps({k: results[k] for k in ["majority", "logreg_mfcc", "cnn"]}, indent=1))

    # export
    model.eval()
    out_dir = HERE.parent / "public" / "models"
    out_dir.mkdir(parents=True, exist_ok=True)
    onnx_path = out_dir / "emotion_cnn.onnx"
    dummy = torch.zeros(1, 1, N_MELS, N_FRAMES)
    torch.onnx.export(model, dummy, onnx_path, input_names=["logmel"], output_names=["logits"],
                      dynamic_axes={"logmel": {0: "batch"}, "logits": {0: "batch"}}, opset_version=17, dynamo=False)
    torch.save(model.state_dict(), HERE / "data" / "emotion_cnn.pt")
    results["onnx_bytes"] = onnx_path.stat().st_size

    # check ONNX matches PyTorch on the test windows
    import onnxruntime as ort
    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    x = np.concatenate([eval_feats[i] for i in te[:20]])[:, None]
    with torch.no_grad():
        ref = model(torch.from_numpy(x)).numpy()
    got = sess.run(None, {"logmel": x})[0]
    results["onnx_vs_torch_max_abs_diff"] = float(np.abs(ref - got).max())

    # confusion matrix image
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(figsize=(6.5, 5.5))
    ax.imshow(cm, cmap="Blues")
    ax.set_xticks(range(8), LABELS, rotation=45, ha="right")
    ax.set_yticks(range(8), LABELS)
    for i in range(8):
        for j in range(8):
            ax.text(j, i, cm[i, j], ha="center", va="center", color="white" if cm[i, j] > cm.max() / 2 else "black")
    ax.set_xlabel("predicted")
    ax.set_ylabel("true")
    ax.set_title(f"CNN on held-out actors 21-24 (n={len(te)})")
    fig.tight_layout()
    fig.savefig(HERE / "confusion_matrix.png", dpi=120)

    results["wall_time_sec"] = round(time.time() - t0, 1)
    (HERE / "results.json").write_text(json.dumps(results, indent=1))
    print(f"wrote ml/results.json, ml/confusion_matrix.png, {onnx_path} ({results['onnx_bytes']} bytes) in {results['wall_time_sec']}s")


if __name__ == "__main__":
    main()
