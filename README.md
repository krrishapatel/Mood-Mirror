# MoodMirror

A Next.js app that records a short voice clip, classifies the emotion in it with a small CNN that runs in the browser, and tracks the results over time on a dashboard.

The model is trained on the RAVDESS speech dataset, exported to ONNX, and run client-side with onnxruntime-web (WebGPU when the browser has it, WebAssembly otherwise). Audio never leaves the device.

## What it does

- Records from the microphone with the MediaRecorder and Web Audio APIs, with a live audio level meter and a timer
- Decodes the clip, resamples it to 16 kHz, computes log-mel features in TypeScript, and runs the CNN in the browser
- Shows the predicted emotion, a probability bar for each of the eight labels, the backend used, and how long inference took
- Dashboard with the distribution of emotions, recent recordings, and time filters
- Eight labels, the same ones RAVDESS uses: neutral, calm, happy, sad, angry, fearful, disgust, surprised

## Emotion model

### Data

[RAVDESS](https://zenodo.org/records/1188976) speech audio: 1,440 clips from 24 professional actors (12 female, 12 male), each reading two fixed English sentences in 8 emotions. Neutral has 4 clips per actor; the other 7 emotions have 8 (two intensities). License: CC BY-NC-SA 4.0, so this model and app are for non-commercial use only.

Earlier versions of the app had 7 labels (happy, sad, angry, calm, excited, anxious, neutral). RAVDESS has no "excited" or "anxious" class, so instead of mapping classes the model never learned, the app now uses the RAVDESS labels directly:

| RAVDESS class | App label | Old app label |
|---|---|---|
| neutral | neutral | neutral |
| calm | calm | calm |
| happy | happy | happy |
| sad | sad | sad |
| angry | angry | angry |
| fearful | fearful | (anxious was the closest; removed) |
| disgust | disgust | (none) |
| surprised | surprised | (excited was the closest; removed) |

### Split

Split by actor so the test speakers are never heard in training (splitting by clip would leak the speaker and inflate accuracy):

- train: actors 1-18 (1,080 clips)
- validation: actors 19-20 (120 clips), used for epoch selection and the logistic regression C
- test: actors 21-24 (240 clips), used once at the end

### Features

`ml/features.py` and `utils/audioFeatures.ts` implement the same pipeline:

1. 16 kHz mono
2. trim leading and trailing silence (frames more than 30 dB below the loudest frame)
3. repeat the clip if it is shorter than 3 s, then cut it into 3 s windows with a 1 s hop
4. power spectrogram: periodic Hann window, n_fft 512, hop 160 (10 ms), no centering
5. 64-band mel filterbank, 0-8000 Hz (Slaney scale and normalization, same as `librosa.filters.mel`)
6. log(mel + 1e-6), then mean/std normalization per mel band within the window

Each window is a 64 x 297 input. The clip's prediction is the average of the window softmax outputs.

Parity check: `ml/parity_check.py` computes Python features for 7 inputs (6 random RAVDESS clips plus one 14 s concatenation that produces 11 windows) and `ml/parity_check.mjs` runs the TypeScript code on the same waveforms. The maximum absolute difference was 0 on every input (both sides end in float32). The Python filterbank matches `librosa.filters.mel` to 1.1e-9. Not covered by this check: browser resampling (OfflineAudioContext) differs from the librosa/soxr resampling used in training.

`ml/test_features.py` turns this into a test: it runs the same comparison on synthetic clips (short, silent edges, a chirp, 14 s of noise bursts), so it works without the dataset, and on the RAVDESS clips too when `ml/data/parity.json` exists. It also checks the filterbank against librosa. Run it with `npm test`.

### Model

4 conv blocks (3x3 conv, batch norm, ReLU, 2x2 max pool; 16/32/64/128 channels), global average pooling, dropout 0.3, and a linear layer to 8 classes. 98,424 parameters; the ONNX file is 395,565 bytes (386 KB). Trained on CPU for 60 epochs with AdamW, one-cycle learning rate, label smoothing 0.1, SpecAugment-style time and frequency masking, and random 3 s crops. The checkpoint with the best validation macro-F1 (epoch 53) was exported. ONNX output matches PyTorch to 4.5e-6.

### Results on held-out actors 21-24 (240 clips)

| Model | Accuracy | Macro-F1 |
|---|---|---|
| Majority class (predicts "calm") | 13.33% | 0.029 |
| Logistic regression on mean + std of 40 MFCCs | 42.08% | 0.423 |
| CNN on log-mel (this app) | 53.75% | 0.528 |

Chance for 8 classes is 12.5%.

Because 4 test actors is a small sample, I also ran 6-fold cross-validation by actor (`ml/train.py --cv-only`): each fold tests on 4 actors (1-4, 5-8, ..., 21-24), validates on the last 2 remaining actors, and trains on the other 18. Same model, features, and 60 epochs; these runs were on the Apple GPU (PyTorch MPS) instead of CPU. Mean ± standard deviation over the 6 folds:

| Model | Accuracy | Macro-F1 |
|---|---|---|
| Majority class | 13.33% ± 0.00 | 0.029 ± 0.000 |
| Logistic regression on MFCC stats | 42.36% ± 5.37 | 0.406 ± 0.052 |
| CNN on log-mel | 58.33% ± 6.89 | 0.577 ± 0.074 |

Per-fold CNN accuracy: 68.33%, 65.42%, 55.83%, 55.00%, 57.92%, 47.50%. The CNN beat logistic regression on every fold. Fold 6 uses the same actors as the fixed split above but scored 47.50% instead of 53.75%; the only differences are the device (MPS vs CPU) and therefore the random training trajectory. So a single run on this data can move by about 6 points, and the 53.75% of the shipped model is one draw from that range. All numbers are in `ml/results_cv.json`.

Confusion matrix of the CNN on the test actors (rows: true, columns: predicted):

![confusion matrix](ml/confusion_matrix.png)

| true \ pred | neutral | calm | happy | sad | angry | fearful | disgust | surprised |
|---|---|---|---|---|---|---|---|---|
| neutral | 13 | 3 | 0 | 0 | 0 | 0 | 0 | 0 |
| calm | 7 | 23 | 0 | 2 | 0 | 0 | 0 | 0 |
| happy | 5 | 4 | 14 | 1 | 3 | 1 | 0 | 4 |
| sad | 7 | 13 | 2 | 7 | 2 | 0 | 1 | 0 |
| angry | 2 | 0 | 5 | 0 | 21 | 1 | 0 | 3 |
| fearful | 1 | 1 | 5 | 10 | 2 | 11 | 1 | 1 |
| disgust | 1 | 3 | 1 | 2 | 9 | 0 | 15 | 1 |
| surprised | 1 | 0 | 1 | 0 | 5 | 0 | 0 | 25 |

Per-class F1: surprised 0.76, disgust 0.61, calm 0.58, angry 0.57, neutral 0.49, fearful 0.49, happy 0.47, sad 0.26. Sad is mostly confused with calm and neutral; fearful with sad.

All numbers are in `ml/results.json`.

### Size and latency

- Model: 98,424 parameters, `public/models/emotion_cnn.onnx` is 395,565 bytes (float32, no quantization).
- onnxruntime 1.32.0 in Python, CPU execution provider, 1 thread, one 3 s window (batch 1): median 2.88 ms, p90 4.83 ms over 200 runs (`ml/bench_latency.py`).
- onnxruntime-web 1.31.1, WebAssembly backend, run in Node 24 (not in a browser), 1 thread (`ml/bench_latency.mjs`), median over 50 runs after 10 warmup runs:

| Input | Windows | TypeScript features | Model | Sum of medians |
|---|---|---|---|---|
| 3 s clip | 1 | 16.1 ms | 10.1 ms | 26.2 ms |
| 10 s clip | 8 | 153.9 ms | 98.5 ms | 252.4 ms |

All on an Apple M4 (16 GB) that had other heavy jobs running (load average about 25-30), so these are not best-case numbers. I did not run a controlled latency benchmark in a browser. The app shows the measured time for each recording; in one manual check in Chromium with WebGPU, a 15 s recording (mostly silence after trimming) showed 596 ms for the first WebGPU inference, and a WASM run on an 8 s recording showed 116 ms. Those are single runs, not benchmarks.

### Limits

- RAVDESS is acted speech: 24 North American actors, two sentences, studio recording. Real voices are less exaggerated, noisier, and say other things, so accuracy on your own voice will be lower than the table above, and the number does not transfer.
- The test set is 4 actors (240 clips), and accuracy varies by about 7 points across actor folds and by about 6 points between training runs on the same split. The cross-validation mean (58.33%) is a better guide than any single number.
- English only.
- The browser path resamples with OfflineAudioContext and records through MediaRecorder (usually Opus); training used WAV files resampled with soxr. That mismatch is not measured.
- The "confidence" shown in the app is the averaged softmax probability. It is not calibrated.
- CC BY-NC-SA 4.0 data: non-commercial use only.

### Reproduce

```bash
# Python 3.12 environment
uv venv .venv -p 3.12
uv pip install --python .venv/bin/python torch librosa soundfile scikit-learn onnx onnxruntime matplotlib pytest

# data (208 MB zip, 1,440 WAV files)
mkdir -p ml/data/raw && cd ml/data/raw
curl -L -o speech.zip "https://zenodo.org/records/1188976/files/Audio_Speech_Actors_01-24.zip?download=1"
unzip -q speech.zip -d ravdess && rm speech.zip && cd ../../..

.venv/bin/python ml/prepare.py ml/data/raw/ravdess   # resample + trim, cache to ml/data/clips.npz
.venv/bin/python ml/train.py                          # baselines + CNN, writes ml/results.json and public/models/emotion_cnn.onnx
.venv/bin/python ml/train.py --cv-only                # 6-fold cross-validation by actor, writes ml/results_cv.json

# TypeScript vs Python feature parity
.venv/bin/python ml/parity_check.py ml/data/raw/ravdess && node ml/parity_check.mjs
npm test                                              # same check as a pytest test

# latency
.venv/bin/python ml/bench_latency.py
node ml/bench_latency.mjs
```

Training uses a fixed seed on CPU; on a loaded Apple M4 the fixed-split run took about 11 minutes.

## Stack

Next.js 14 (App Router), TypeScript, Tailwind CSS, Framer Motion, lucide-react, onnxruntime-web. Training: PyTorch, librosa, scikit-learn.

## Run it

Needs Node.js 18+ and a browser with microphone access. Browsers only allow the microphone on HTTPS or localhost.

```bash
npm install
npm run dev
```

`npm run dev` and `npm run build` first copy the onnxruntime-web WebAssembly files into `public/ort/` (about 43 MB, gitignored) so the app serves them itself.

Open http://localhost:3000, allow microphone access, and record a few seconds of speech.

## Layout

```
app/
├── page.tsx                 # main page
├── about/, features/, contact/
└── api/emotion/route.ts     # GET describes the model; inference is client-side only
components/
├── Header.tsx
├── VoiceRecorder.tsx        # mic permissions, capture, level meter, timer, calls the model
├── EmotionDisplay.tsx       # result, probability bars, backend and latency
└── EmotionDashboard.tsx     # stats, trends, history
types/emotion.ts             # label list in model output order
utils/
├── audioFeatures.ts         # log-mel features (mirror of ml/features.py)
└── emotionDetection.ts      # decode, resample, onnxruntime-web inference
public/models/emotion_cnn.onnx
ml/
├── features.py              # feature pipeline
├── prepare.py               # load + resample + trim RAVDESS
├── train.py                 # baselines, CNN, ONNX export, cross-validation
├── parity_check.py / .mjs   # Python vs TypeScript feature check
├── test_features.py         # pytest version of the parity check
├── bench_latency.py / .mjs  # latency measurements
├── results.json, results_cv.json, confusion_matrix.png
scripts/copy-ort-wasm.js
```

## Next

- Collect a small set of real, non-acted recordings to measure how far accuracy drops outside RAVDESS
- Add CREMA-D (91 speakers) to training for more speaker variety
- Accounts and saved history
- Support languages other than English
