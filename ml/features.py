"""Log-mel feature extraction shared by training and the browser.

Every step here is mirrored line for line in utils/audioFeatures.ts.
ml/parity_check.py + ml/parity_check.mjs compare the two numerically.

Pipeline (input: mono float waveform at 16 kHz):
  1. trim leading/trailing silence: frame RMS (512 / hop 160), keep frames
     within 30 dB of the loudest frame
  2. power spectrogram: periodic Hann window, n_fft = 512, hop = 160, no centering
  3. 64-band mel filterbank (Slaney scale + Slaney area norm, 0-8000 Hz)
  4. log(mel + 1e-6)
  5. per-band mean/std normalization over the window (CMVN)
"""
import numpy as np

SR = 16000
N_FFT = 512
HOP = 160
N_MELS = 64
FMIN = 0.0
FMAX = 8000.0
TRIM_DB = 30.0
WINDOW_SEC = 3.0
WINDOW_SAMPLES = int(SR * WINDOW_SEC)  # 48000
N_FRAMES = (WINDOW_SAMPLES - N_FFT) // HOP + 1  # 297
LOG_EPS = 1e-6
CMVN_EPS = 1e-5


def hz_to_mel(f):
    f = np.asarray(f, dtype=np.float64)
    f_sp = 200.0 / 3
    mels = f / f_sp
    min_log_hz = 1000.0
    min_log_mel = min_log_hz / f_sp
    logstep = np.log(6.4) / 27.0
    return np.where(f >= min_log_hz, min_log_mel + np.log(np.maximum(f, 1e-10) / min_log_hz) / logstep, mels)


def mel_to_hz(m):
    m = np.asarray(m, dtype=np.float64)
    f_sp = 200.0 / 3
    freqs = f_sp * m
    min_log_hz = 1000.0
    min_log_mel = min_log_hz / f_sp
    logstep = np.log(6.4) / 27.0
    return np.where(m >= min_log_mel, min_log_hz * np.exp(logstep * (m - min_log_mel)), freqs)


def mel_filterbank():
    """Same as librosa.filters.mel(sr=16000, n_fft=512, n_mels=64, fmin=0, fmax=8000)."""
    n_bins = N_FFT // 2 + 1
    fftfreqs = np.linspace(0, SR / 2, n_bins)
    mel_f = mel_to_hz(np.linspace(hz_to_mel(FMIN), hz_to_mel(FMAX), N_MELS + 2))
    fdiff = np.diff(mel_f)
    ramps = mel_f[:, None] - fftfreqs[None, :]
    weights = np.zeros((N_MELS, n_bins))
    for i in range(N_MELS):
        lower = -ramps[i] / fdiff[i]
        upper = ramps[i + 2] / fdiff[i + 1]
        weights[i] = np.maximum(0, np.minimum(lower, upper))
    enorm = 2.0 / (mel_f[2 : N_MELS + 2] - mel_f[:N_MELS])
    return weights * enorm[:, None]


MEL_FB = mel_filterbank()
HANN = 0.5 - 0.5 * np.cos(2 * np.pi * np.arange(N_FFT) / N_FFT)  # periodic


def trim_silence(y):
    if len(y) < N_FFT:
        return y
    n = (len(y) - N_FFT) // HOP + 1
    idx = np.arange(N_FFT)[None, :] + HOP * np.arange(n)[:, None]
    rms = np.sqrt(np.mean(y[idx] ** 2, axis=1))
    thresh = rms.max() * 10 ** (-TRIM_DB / 20)
    keep = np.where(rms > thresh)[0]
    if len(keep) == 0:
        return y
    start = keep[0] * HOP
    end = min(len(y), keep[-1] * HOP + N_FFT)
    return y[start:end]


def pad_wrap(y, length=WINDOW_SAMPLES):
    """Repeat the clip until it is at least `length` samples long."""
    if len(y) == 0:
        return np.zeros(length)
    if len(y) >= length:
        return y
    reps = int(np.ceil(length / len(y)))
    return np.tile(y, reps)[:length]


def log_mel(y):
    """y: float waveform (>= N_FFT samples). Returns (N_MELS, frames) normalized log-mel."""
    y = np.asarray(y, dtype=np.float64)
    n = (len(y) - N_FFT) // HOP + 1
    idx = np.arange(N_FFT)[None, :] + HOP * np.arange(n)[:, None]
    frames = y[idx] * HANN[None, :]
    spec = np.abs(np.fft.rfft(frames, n=N_FFT, axis=1)) ** 2  # (n, 257)
    mel = spec @ MEL_FB.T  # (n, 64)
    logmel = np.log(mel + LOG_EPS).T  # (64, n)
    mu = logmel.mean(axis=1, keepdims=True)
    sd = logmel.std(axis=1, keepdims=True)
    return ((logmel - mu) / (sd + CMVN_EPS)).astype(np.float32)


def windows(y, hop_sec=1.0, already_trimmed=False):
    """Trim, pad, and cut a clip into 3 s windows (1 s hop). Returns list of waveforms."""
    y = np.asarray(y, dtype=np.float64)
    if not already_trimmed:
        y = pad_wrap(trim_silence(y))
    hop = int(SR * hop_sec)
    starts = list(range(0, len(y) - WINDOW_SAMPLES + 1, hop))
    if starts[-1] != len(y) - WINDOW_SAMPLES:
        starts.append(len(y) - WINDOW_SAMPLES)
    return [y[s : s + WINDOW_SAMPLES] for s in starts]
