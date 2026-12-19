// Client-side speech emotion recognition.
// Decodes the recorded clip, resamples it to 16 kHz mono, computes log-mel features
// (utils/audioFeatures.ts, identical to ml/features.py), and runs the CNN in
// public/models/emotion_cnn.onnx with onnxruntime-web. WebGPU is tried first; if it is
// unavailable the WebAssembly backend is used. Nothing is sent to a server.

import type { InferenceSession } from 'onnxruntime-web'
import { EMOTION_LABELS, EmotionData, EmotionType } from '@/types/emotion'
import { featuresForClip, N_FRAMES, N_MELS, SR } from '@/utils/audioFeatures'

const MODEL_URL = '/models/emotion_cnn.onnx'
const WASM_PATH = '/ort/' // filled by scripts/copy-ort-wasm.js

type Ort = typeof import('onnxruntime-web')
type Backend = 'webgpu' | 'wasm'

let sessionPromise: Promise<{ ort: Ort; session: InferenceSession; backend: Backend }> | null = null

async function loadSession(): Promise<{ ort: Ort; session: InferenceSession; backend: Backend }> {
  const hasWebGPU = typeof navigator !== 'undefined' && 'gpu' in navigator
  if (hasWebGPU) {
    try {
      const ort = (await import('onnxruntime-web/webgpu')) as unknown as Ort
      ort.env.wasm.wasmPaths = WASM_PATH
      const session = await ort.InferenceSession.create(MODEL_URL, { executionProviders: ['webgpu'] })
      return { ort, session, backend: 'webgpu' }
    } catch (err) {
      console.warn('WebGPU backend unavailable, falling back to wasm', err)
    }
  }
  const ort = (await import('onnxruntime-web/wasm')) as unknown as Ort
  ort.env.wasm.wasmPaths = WASM_PATH
  const session = await ort.InferenceSession.create(MODEL_URL, { executionProviders: ['wasm'] })
  return { ort, session, backend: 'wasm' }
}

/** Load the model once and reuse the session. */
export function getSession() {
  if (!sessionPromise) {
    sessionPromise = loadSession().catch(err => {
      sessionPromise = null
      throw err
    })
  }
  return sessionPromise
}

/** Decode any browser-recorded blob (webm/opus, mp4, wav) into 16 kHz mono samples. */
export async function decodeTo16kMono(blob: Blob): Promise<Float32Array> {
  const bytes = await blob.arrayBuffer()
  const ctx = new AudioContext()
  let decoded: AudioBuffer
  try {
    decoded = await ctx.decodeAudioData(bytes)
  } finally {
    ctx.close()
  }
  const length = Math.max(1, Math.ceil(decoded.duration * SR))
  const offline = new OfflineAudioContext(1, length, SR) // downmixes to mono and resamples
  const src = offline.createBufferSource()
  src.buffer = decoded
  src.connect(offline.destination)
  src.start()
  const rendered = await offline.startRendering()
  return rendered.getChannelData(0)
}

function softmax(logits: Float32Array, offset: number, n: number): number[] {
  let max = -Infinity
  for (let i = 0; i < n; i++) max = Math.max(max, logits[offset + i])
  const exps = Array.from({ length: n }, (_, i) => Math.exp(logits[offset + i] - max))
  const sum = exps.reduce((a, b) => a + b, 0)
  return exps.map(e => e / sum)
}

/** Run the model on 16 kHz audio. Softmax is averaged over 3 s windows (1 s hop), as in ml/train.py. */
export async function classify(samples16k: Float32Array) {
  const { ort, session, backend } = await getSession()
  const t0 = performance.now()
  const { data, numWindows } = featuresForClip(samples16k)
  const t1 = performance.now()
  const input = new ort.Tensor('float32', data, [numWindows, 1, N_MELS, N_FRAMES])
  const out = await session.run({ [session.inputNames[0]]: input })
  const logits = out[session.outputNames[0]].data as Float32Array
  const t2 = performance.now()

  const n = EMOTION_LABELS.length
  const avg: number[] = new Array(n).fill(0)
  for (let w = 0; w < numWindows; w++) {
    softmax(logits, w * n, n).forEach((p, i) => (avg[i] += p / numWindows))
  }
  const probabilities = Object.fromEntries(EMOTION_LABELS.map((l, i) => [l, avg[i]])) as Record<EmotionType, number>
  const best = avg.indexOf(Math.max(...avg))
  return {
    emotion: EMOTION_LABELS[best] as EmotionType,
    confidence: avg[best],
    probabilities,
    backend,
    featureMs: t1 - t0,
    inferenceMs: t2 - t1,
    numWindows,
  }
}

/** Blob from MediaRecorder -> predicted emotion. `confidence` is the averaged softmax probability. */
export async function analyzeEmotion(audioBlob: Blob, duration: number): Promise<EmotionData> {
  const samples = await decodeTo16kMono(audioBlob)
  const r = await classify(samples)
  return {
    emotion: r.emotion,
    confidence: r.confidence,
    probabilities: r.probabilities,
    backend: r.backend,
    inferenceMs: r.featureMs + r.inferenceMs,
    timestamp: new Date(),
    audioDuration: duration,
  }
}
