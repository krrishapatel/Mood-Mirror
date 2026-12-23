'use client'

import { motion } from 'framer-motion'
import Link from 'next/link'
import Header from '@/components/Header'
import { Users, Target, Lightbulb, Heart, Mic, Shield } from 'lucide-react'

export default function AboutPage() {
  const stats = [
    { number: '8', label: 'Emotions recognized', icon: Users },
    { number: '53.75%', label: 'Test accuracy, 8 emotions', icon: Target },
    { number: '1,440', label: 'Clips in the dataset', icon: Mic },
    { number: 'On-device', label: 'Audio never leaves your browser', icon: Shield }
  ]

  const values = [
    {
      icon: Heart,
      title: 'Empathy First',
      description: 'Technology should help people notice how they feel.'
    },
    {
      icon: Shield,
      title: 'Privacy & Security',
      description: 'Your data belongs to you. Every recording is processed on your own device.'
    },
    {
      icon: Target,
      title: 'Honest Results',
      description: 'Accuracy is measured on speakers the model never heard, and every result shows its probabilities.'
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
            About MoodMirror
          </h1>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto">
            A browser app that listens to a few seconds of speech and guesses the emotion in it.
          </p>
        </motion.div>

        {/* Mission Section */}
        <motion.section
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="mb-20"
        >
          <div className="grid lg:grid-cols-2 gap-12 items-center max-w-6xl mx-auto">
            <div>
              <h2 className="text-3xl font-bold text-gray-800 mb-6">What It Does</h2>
              <p className="text-lg text-gray-600 mb-6">
                MoodMirror turns a short voice clip into a guess about the emotion in it, and keeps
                a dashboard so you can compare recordings.
              </p>
              <div className="flex items-center space-x-4">
                <Lightbulb className="w-8 h-8 text-yellow-500" />
                <span className="text-lg font-semibold text-gray-800">
                  What does your voice give away?
                </span>
              </div>
            </div>
            <div className="emotion-card p-8 text-center">
              <div className="w-24 h-24 bg-gradient-to-r from-blue-100 to-purple-100 rounded-full flex items-center justify-center mx-auto mb-6">
                <Target className="w-12 h-12 text-blue-600" />
              </div>
              <h3 className="text-2xl font-bold text-gray-800 mb-4">Made for Reflection</h3>
              <p className="text-gray-600 mb-6">
                Record a clip, see what the model hears, and decide for yourself whether it fits.
              </p>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="text-center">
                  <div className="text-2xl font-bold text-blue-600">8</div>
                  <div className="text-gray-500">Emotions</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-purple-600">24</div>
                  <div className="text-gray-500">Voices in the dataset</div>
                </div>
              </div>
            </div>
          </div>
        </motion.section>

        {/* Stats Section */}
        <motion.section
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="mb-20"
        >
          <div className="grid md:grid-cols-4 gap-8 max-w-6xl mx-auto">
            {stats.map((stat, index) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.6 + index * 0.1 }}
                className="emotion-card p-6 text-center"
              >
                <div className="w-16 h-16 bg-gradient-to-r from-blue-100 to-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <stat.icon className="w-8 h-8 text-blue-600" />
                </div>
                <div className="text-3xl font-bold text-gray-800 mb-2">{stat.number}</div>
                <div className="text-gray-600">{stat.label}</div>
              </motion.div>
            ))}
          </div>
        </motion.section>

        {/* Values Section */}
        <motion.section
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.8 }}
          className="mb-20"
        >
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-800 mb-4">Values</h2>
            <p className="text-gray-600 max-w-2xl mx-auto">
              The principles that guide MoodMirror.
            </p>
          </div>
          
          <div className="grid md:grid-cols-3 gap-8 max-w-6xl mx-auto">
            {values.map((value, index) => (
              <motion.div
                key={value.title}
                initial={{ opacity: 0, x: index % 2 === 0 ? -20 : 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.6, delay: 1.0 + index * 0.1 }}
                className="emotion-card p-6"
              >
                <div className="flex items-start space-x-4">
                  <div className="w-12 h-12 bg-gradient-to-r from-blue-100 to-purple-100 rounded-full flex items-center justify-center">
                    <value.icon className="w-6 h-6 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold text-gray-800 mb-2">{value.title}</h3>
                    <p className="text-gray-600">{value.description}</p>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.section>

        {/* Story Section */}
        <motion.section
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 1.0 }}
          className="mb-20"
        >
          <div className="emotion-card p-8 max-w-4xl mx-auto">
            <div className="text-center mb-8">
              <h2 className="text-3xl font-bold text-gray-800 mb-4">The Story</h2>
              <p className="text-gray-600">
                How MoodMirror came to be.
              </p>
            </div>
            
            <div className="space-y-6 text-gray-600">
              <p>
                MoodMirror started as a simple question: how much of what we feel shows up in our
                voice? The first version only simulated an answer. This one actually listens.
              </p>
              <p>
                The emotion model is a small convolutional network trained on log-mel spectrograms
                of the RAVDESS speech dataset. It was evaluated on actors it never heard during
                training, and it runs entirely in your browser, so your recordings never leave your
                device.
              </p>
              <p>
                It recognizes 8 emotions from acted speech. Real everyday voices are harder, so treat
                its guesses as a starting point for reflection, not a diagnosis.
              </p>
            </div>
          </div>
        </motion.section>

        {/* CTA Section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 1.2 }}
          className="text-center"
        >
          <h2 className="text-2xl font-bold text-gray-800 mb-4">
            Try It Yourself
          </h2>
          <p className="text-gray-600 mb-6 max-w-2xl mx-auto">
            All it takes is a few seconds and a microphone.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/" className="inline-block bg-gradient-to-r from-blue-600 to-purple-600 text-white px-8 py-3 rounded-lg hover:from-blue-700 hover:to-purple-700 transition-all duration-300 font-semibold">
            Try MoodMirror
          </Link>
          </div>
        </motion.div>
      </main>
    </div>
  )
}
