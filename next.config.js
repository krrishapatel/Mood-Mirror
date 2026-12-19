const path = require('path')

const ortDist = path.join(__dirname, 'node_modules/onnxruntime-web/dist')

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    domains: ['localhost'],
  },
  webpack: (config) => {
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
    };
    // Use onnxruntime-web's prebuilt non-ESM builds. The default ESM bundles use import.meta,
    // which Next 14's minifier rejects. Their .wasm files are served from /ort/ (see scripts/copy-ort-wasm.js).
    config.resolve.alias = {
      ...config.resolve.alias,
      'onnxruntime-web/webgpu$': path.join(ortDist, 'ort.webgpu.min.js'),
      'onnxruntime-web/wasm$': path.join(ortDist, 'ort.wasm.min.js'),
    };
    return config;
  },
}

module.exports = nextConfig
