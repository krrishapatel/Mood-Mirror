// Copies the onnxruntime-web WebAssembly files the app loads into public/ort/ so they are
// served by the app itself. Runs before `npm run dev` and `npm run build`. public/ort/ is gitignored.
const fs = require('fs')
const path = require('path')

const src = path.join(__dirname, '..', 'node_modules', 'onnxruntime-web', 'dist')
const dest = path.join(__dirname, '..', 'public', 'ort')
const files = [
  'ort-wasm-simd-threaded.mjs', // used by ort.wasm.min.js
  'ort-wasm-simd-threaded.wasm',
  'ort-wasm-simd-threaded.asyncify.mjs', // used by ort.webgpu.min.js
  'ort-wasm-simd-threaded.asyncify.wasm',
]
fs.mkdirSync(dest, { recursive: true })
for (const f of files) fs.copyFileSync(path.join(src, f), path.join(dest, f))
console.log(`copied ${files.length} onnxruntime-web files to public/ort/`)
