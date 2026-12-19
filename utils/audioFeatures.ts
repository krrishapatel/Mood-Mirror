// Log-mel features for the emotion CNN. This file mirrors ml/features.py step by step;
// ml/parity_check.py + ml/parity_check.mjs compare the two outputs numerically.
// No imports, so the parity script can load it directly with Node.

export const SR = 16000
export const N_FFT = 512
export const HOP = 160
export const N_MELS = 64
const FMIN = 0
const FMAX = 8000
const TRIM_DB = 30
export const WINDOW_SAMPLES = 48000 // 3 s
export const N_FRAMES = Math.floor((WINDOW_SAMPLES - N_FFT) / HOP) + 1 // 297
const LOG_EPS = 1e-6
const CMVN_EPS = 1e-5
const N_BINS = N_FFT / 2 + 1

// Slaney mel scale (librosa default, htk=False)
function hzToMel(f: number): number {
  const fSp = 200 / 3
  const minLogHz = 1000
  const minLogMel = minLogHz / fSp
  const logstep = Math.log(6.4) / 27
  return f >= minLogHz ? minLogMel + Math.log(f / minLogHz) / logstep : f / fSp
}

function melToHz(m: number): number {
  const fSp = 200 / 3
  const minLogHz = 1000
  const minLogMel = minLogHz / fSp
  const logstep = Math.log(6.4) / 27
  return m >= minLogMel ? minLogHz * Math.exp(logstep * (m - minLogMel)) : fSp * m
}

function buildMelFilterbank(): Float64Array[] {
  const fftFreqs = new Float64Array(N_BINS)
  for (let k = 0; k < N_BINS; k++) fftFreqs[k] = (k * (SR / 2)) / (N_BINS - 1)
  const mMin = hzToMel(FMIN)
  const mMax = hzToMel(FMAX)
  const melF = new Float64Array(N_MELS + 2)
  for (let i = 0; i < N_MELS + 2; i++) melF[i] = melToHz(mMin + ((mMax - mMin) * i) / (N_MELS + 1))
  const fb: Float64Array[] = []
  for (let i = 0; i < N_MELS; i++) {
    const row = new Float64Array(N_BINS)
    const fdiffLo = melF[i + 1] - melF[i]
    const fdiffHi = melF[i + 2] - melF[i + 1]
    const enorm = 2 / (melF[i + 2] - melF[i])
    for (let k = 0; k < N_BINS; k++) {
      const lower = (fftFreqs[k] - melF[i]) / fdiffLo
      const upper = (melF[i + 2] - fftFreqs[k]) / fdiffHi
      row[k] = Math.max(0, Math.min(lower, upper)) * enorm
    }
    fb.push(row)
  }
  return fb
}

const MEL_FB = buildMelFilterbank()
const HANN = (() => {
  const w = new Float64Array(N_FFT)
  for (let n = 0; n < N_FFT; n++) w[n] = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / N_FFT) // periodic
  return w
})()

// In-place iterative radix-2 FFT
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t
      t = im[i]; im[i] = im[j]; im[j] = t
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len
    const wr = Math.cos(ang)
    const wi = Math.sin(ang)
    for (let i = 0; i < n; i += len) {
      let cr = 1
      let ci = 0
      for (let k = 0; k < len / 2; k++) {
        const a = i + k
        const b = a + len / 2
        const xr = re[b] * cr - im[b] * ci
        const xi = re[b] * ci + im[b] * cr
        re[b] = re[a] - xr; im[b] = im[a] - xi
        re[a] += xr; im[a] += xi
        const ncr = cr * wr - ci * wi
        ci = cr * wi + ci * wr
        cr = ncr
      }
    }
  }
}

function numFrames(len: number): number {
  return Math.floor((len - N_FFT) / HOP) + 1
}

export function trimSilence(y: Float64Array): Float64Array {
  if (y.length < N_FFT) return y
  const n = numFrames(y.length)
  const rms = new Float64Array(n)
  let max = 0
  for (let f = 0; f < n; f++) {
    let s = 0
    for (let k = 0; k < N_FFT; k++) { const v = y[f * HOP + k]; s += v * v }
    rms[f] = Math.sqrt(s / N_FFT)
    if (rms[f] > max) max = rms[f]
  }
  const thresh = max * Math.pow(10, -TRIM_DB / 20)
  let first = -1
  let last = -1
  for (let f = 0; f < n; f++) if (rms[f] > thresh) { if (first < 0) first = f; last = f }
  if (first < 0) return y
  return y.slice(first * HOP, Math.min(y.length, last * HOP + N_FFT))
}

export function padWrap(y: Float64Array, length = WINDOW_SAMPLES): Float64Array {
  if (y.length === 0) return new Float64Array(length)
  if (y.length >= length) return y
  const out = new Float64Array(length)
  for (let i = 0; i < length; i++) out[i] = y[i % y.length]
  return out
}

/** Normalized log-mel of one window. Returns Float32Array of shape (N_MELS, frames), row-major. */
export function logMel(y: Float64Array): Float32Array {
  const n = numFrames(y.length)
  const logmel = new Float64Array(N_MELS * n)
  const re = new Float64Array(N_FFT)
  const im = new Float64Array(N_FFT)
  const power = new Float64Array(N_BINS)
  for (let f = 0; f < n; f++) {
    for (let k = 0; k < N_FFT; k++) { re[k] = y[f * HOP + k] * HANN[k]; im[k] = 0 }
    fft(re, im)
    for (let k = 0; k < N_BINS; k++) power[k] = re[k] * re[k] + im[k] * im[k]
    for (let m = 0; m < N_MELS; m++) {
      const row = MEL_FB[m]
      let s = 0
      for (let k = 0; k < N_BINS; k++) s += power[k] * row[k]
      logmel[m * n + f] = Math.log(s + LOG_EPS)
    }
  }
  const out = new Float32Array(N_MELS * n)
  for (let m = 0; m < N_MELS; m++) {
    let mu = 0
    for (let f = 0; f < n; f++) mu += logmel[m * n + f]
    mu /= n
    let v = 0
    for (let f = 0; f < n; f++) { const d = logmel[m * n + f] - mu; v += d * d }
    const sd = Math.sqrt(v / n)
    for (let f = 0; f < n; f++) out[m * n + f] = (logmel[m * n + f] - mu) / (sd + CMVN_EPS)
  }
  return out
}

/** Trim silence, pad, and cut into 3 s windows with a 1 s hop (same as ml/features.py windows()). */
export function makeWindows(y: Float64Array, hopSec = 1.0): Float64Array[] {
  const x = padWrap(trimSilence(y))
  const hop = Math.round(SR * hopSec)
  const starts: number[] = []
  for (let s = 0; s + WINDOW_SAMPLES <= x.length; s += hop) starts.push(s)
  if (starts[starts.length - 1] !== x.length - WINDOW_SAMPLES) starts.push(x.length - WINDOW_SAMPLES)
  return starts.map(s => x.slice(s, s + WINDOW_SAMPLES))
}

/** Full pipeline: 16 kHz mono waveform -> batch tensor data (numWindows, 1, N_MELS, N_FRAMES). */
export function featuresForClip(y16k: Float32Array | Float64Array): { data: Float32Array; numWindows: number } {
  const wins = makeWindows(Float64Array.from(y16k))
  const data = new Float32Array(wins.length * N_MELS * N_FRAMES)
  wins.forEach((w, i) => data.set(logMel(w), i * N_MELS * N_FRAMES))
  return { data, numWindows: wins.length }
}
