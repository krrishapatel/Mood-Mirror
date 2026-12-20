// Compare utils/audioFeatures.ts against ml/features.py on the clips in ml/data/parity.json
// (or the JSON file given as the first argument).
// Node >= 22.18 / 23.6 runs .ts files directly (type stripping).
import { readFileSync } from 'node:fs'
import { featuresForClip, N_MELS, N_FRAMES } from '../utils/audioFeatures.ts'

const input = process.argv[2] ?? new URL('./data/parity.json', import.meta.url)
const clips = JSON.parse(readFileSync(input))
let worst = 0
for (const c of clips) {
  const { data, numWindows } = featuresForClip(Float64Array.from(c.audio))
  const shapeOk = numWindows === c.shape[0] && N_MELS === c.shape[1] && N_FRAMES === c.shape[2]
  let maxDiff = 0
  let meanAbs = 0
  for (let i = 0; i < data.length; i++) meanAbs += Math.abs(c.features[i]) / data.length
  for (let i = 0; i < data.length; i++) maxDiff = Math.max(maxDiff, Math.abs(data[i] - c.features[i]))
  worst = Math.max(worst, maxDiff)
  console.log(`${c.name}: windows ${numWindows} (python ${c.shape[0]}) shape ok ${shapeOk}, max |ts - py| = ${maxDiff.toExponential(2)} (mean |py| = ${meanAbs.toFixed(3)})`)
  if (!shapeOk) process.exitCode = 1
}
console.log(`worst max abs diff over ${clips.length} clips: ${worst.toExponential(2)}`)
if (worst > 1e-3) process.exitCode = 1
