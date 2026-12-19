import { NextResponse } from 'next/server'
import { EMOTION_LABELS } from '@/types/emotion'

// Emotion detection runs in the browser (utils/emotionDetection.ts + public/models/emotion_cnn.onnx),
// so audio never leaves the device. This route only describes the model.

export async function POST() {
  return NextResponse.json(
    { error: 'Server-side inference is not supported. The model runs client-side with onnxruntime-web.' },
    { status: 501 }
  )
}

export async function GET() {
  return NextResponse.json({
    message: 'Emotion detection runs client-side with onnxruntime-web',
    model: '/models/emotion_cnn.onnx',
    trainingData: 'RAVDESS speech (24 actors), speaker-independent split',
    supportedEmotions: EMOTION_LABELS,
  })
}
