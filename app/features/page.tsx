'use client'

import { motion } from 'framer-motion'
import Link from 'next/link'
import Header from '@/components/Header'
import { ArrowRight, Brain, Shield, BarChart3, Zap } from 'lucide-react'

export default function FeaturesPage() {
  const features = [
    {
      icon: Brain,
      title: 'Voice Emotion Detection',
      description: 'A small neural network listens to a short clip and picks from 8 emotions: neutral, calm, happy, sad, angry, fearful, disgust and surprised.',
      benefits: ['8 emotions', 'A probability for each one', 'Tested on speakers it never heard']
    },
    {
      icon: Shield,
      title: 'Private by Design',
      description: 'The model runs in your browser, so your audio never leaves your device.',
      benefits: ['On-device processing', 'No account needed', 'No audio uploads']
    },
    {
      icon: BarChart3,
      title: 'Mood Dashboard',
      description: 'See how your recordings compare: which emotions come up most, your recent clips, and filters by time.',
      benefits: ['Emotion breakdown', 'Recent recordings', 'Time filters']
    },
    {
      icon: Zap,
      title: 'Quick Results',
      description: 'Stop recording to see the result, along with how long the model took.',
      benefits: ['Live audio level meter', 'WebGPU when available', 'Inference time shown']
    }
  ]

  return (
    <div className="min-h-screen">
      <Header />
      
      <main className="container mx-auto px-4 py-8">
        {/* Hero Section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <h1 className="text-4xl md:text-6xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent mb-6">
            Features
          </h1>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto">
            Record a few seconds of speech and see which emotion the model hears.
          </p>
        </motion.div>

        {/* Features Grid */}
        <div className="grid md:grid-cols-2 gap-8 max-w-5xl mx-auto mb-16">
          {features.map((feature, index) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: index * 0.1 }}
              className="emotion-card p-6 hover:shadow-lg transition-all duration-300"
            >
              <div className="w-16 h-16 bg-gradient-to-r from-blue-100 to-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <feature.icon className="w-8 h-8 text-blue-600" />
              </div>
              <h3 className="text-xl font-semibold mb-3 text-gray-800">{feature.title}</h3>
              <p className="text-gray-600 mb-4">{feature.description}</p>
              <ul className="space-y-2">
                {feature.benefits.map((benefit, idx) => (
                  <li key={idx} className="flex items-center text-sm text-gray-500">
                    <ArrowRight className="w-4 h-4 mr-2 text-blue-500" />
                    {benefit}
                  </li>
                ))}
              </ul>
            </motion.div>
          ))}
        </div>

        {/* Technology Section */}
        <motion.section
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="bg-gradient-to-r from-blue-50 to-purple-50 rounded-2xl p-8 mb-16"
        >
          <div className="text-center mb-8">
            <h2 className="text-3xl font-bold text-gray-800 mb-4">
              How It Works
            </h2>
            <p className="text-gray-600 max-w-2xl mx-auto">
              From your voice to a result, all in the browser.
            </p>
          </div>
          
          <div className="grid md:grid-cols-3 gap-6 max-w-4xl mx-auto">
            <div className="text-center">
              <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-3">
                <span className="text-blue-600 font-bold text-lg">1</span>
              </div>
              <h3 className="font-semibold mb-2">Listen</h3>
              <p className="text-sm text-gray-600">Your clip is trimmed and resampled to 16 kHz</p>
            </div>
            <div className="text-center">
              <div className="w-12 h-12 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-3">
                <span className="text-purple-600 font-bold text-lg">2</span>
              </div>
              <h3 className="font-semibold mb-2">Transform</h3>
              <p className="text-sm text-gray-600">It becomes a mel spectrogram, a picture of the sound</p>
            </div>
            <div className="text-center">
              <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3">
                <span className="text-green-600 font-bold text-lg">3</span>
              </div>
              <h3 className="font-semibold mb-2">Classify</h3>
              <p className="text-sm text-gray-600">A convolutional network trained on the RAVDESS dataset scores all 8 emotions</p>
            </div>
          </div>
        </motion.section>

        {/* CTA Section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.6 }}
          className="text-center"
        >
          <h2 className="text-2xl font-bold text-gray-800 mb-4">
            Try It Yourself
          </h2>
          <p className="text-gray-600 mb-6 max-w-2xl mx-auto">
            Record a few seconds of speech and see what the model hears. It runs entirely
            in your browser, so your audio never leaves your device.
          </p>
          <Link href="/" className="inline-block bg-gradient-to-r from-blue-600 to-purple-600 text-white px-8 py-3 rounded-lg hover:from-blue-700 hover:to-purple-700 transition-all duration-300 font-semibold">
            Try MoodMirror
          </Link>
        </motion.div>
      </main>
    </div>
  )
}
