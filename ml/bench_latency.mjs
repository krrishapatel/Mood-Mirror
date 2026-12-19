// Times the exported model with onnxruntime-web's WebAssembly backend running in Node
// (not in a browser), plus the TypeScript feature extraction, on a 3 s window and a 10 s clip.
// Usage: node ml/bench_latency.mjs
import { readFileSync, statSync } from 'node:fs'
import * as ort from 'onnxruntime-web'
import { featuresForClip, N_MELS, N_FRAMES, SR } from '../utils/audioFeatures.ts'

const modelPath = new URL('../public/models/emotion_cnn.onnx', import.meta.url)
const threads = Number(process.env.ORT_THREADS || 1)
ort.env.wasm.numThreads = threads
const session = await ort.InferenceSession.create(readFileSync(modelPath), { executionProviders: ['wasm'] })

function stats(xs) {
  const s = [...xs].sort((a, b) => a - b)
  return { median: s[Math.floor(s.length / 2)], p90: s[Math.floor(s.length * 0.9)], n: s.length }
}

// deterministic pseudo-speech: noise with a slow amplitude envelope
function fakeAudio(seconds) {
  const n = Math.round(seconds * SR)
  const y = new Float32Array(n)
  let seed = 1
  for (let i = 0; i < n; i++) {
    seed = (seed * 1103515245 + 12345) % 2147483648
    y[i] = (seed / 2147483648 - 0.5) * 0.2 * (0.6 + 0.4 * Math.sin((2 * Math.PI * i) / SR * 3))
  }
  return y
}

const results = {}
for (const seconds of [3, 10]) {
  const audio = fakeAudio(seconds)
  const feat = [], infer = []
  for (let it = 0; it < 60; it++) {
    const t0 = performance.now()
    const { data, numWindows } = featuresForClip(audio)
    const t1 = performance.now()
    await session.run({ logmel: new ort.Tensor('float32', data, [numWindows, 1, N_MELS, N_FRAMES]) })
    const t2 = performance.now()
    if (it >= 10) { feat.push(t1 - t0); infer.push(t2 - t1) } // first 10 = warmup
    results[`${seconds}s`] = { windows: numWindows }
  }
  results[`${seconds}s`].featuresMs = stats(feat)
  results[`${seconds}s`].modelMs = stats(infer)
}
console.log(JSON.stringify({
  runtime: `onnxruntime-web ${ort.env.versions?.web ?? ''} wasm backend in Node ${process.version}, ${threads} thread(s)`,
  modelBytes: statSync(modelPath).size,
  results,
}, null, 1))
