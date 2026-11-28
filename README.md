# MoodMirror

A Next.js app that records a short voice clip, labels it with an emotion and a confidence score, and tracks those results over time on a dashboard.

The emotion detection is simulated right now. `utils/emotionDetection.ts` and the `/api/emotion` route return placeholder results instead of calling a real model. Hooking up an actual emotion detection API is the main item on the list below.

## What it does

- Records from the microphone with the MediaRecorder and Web Audio APIs, with a live audio level meter and a timer
- Shows the detected emotion and a confidence score for each recording
- Dashboard with the distribution of emotions, whether mood is trending up, down or flat, recent recordings, and time filters
- Seven labels: happy, sad, angry, calm, excited, anxious, neutral

Audio is handled in the browser and recordings are not stored on a server.

## Stack

Next.js 14 (App Router), TypeScript, Tailwind CSS, Framer Motion, lucide-react.

## Run it

Needs Node.js 18+ and a browser with microphone access. Browsers only allow the microphone on HTTPS or localhost.

```bash
npm install
npm run dev
```

Open http://localhost:3000, allow microphone access, and record for 10 to 30 seconds.

## Layout

```
app/
├── page.tsx               # main page
├── about/, features/, contact/
└── api/emotion/route.ts   # POST audio, returns an emotion (simulated)
components/
├── Header.tsx
├── VoiceRecorder.tsx      # mic permissions, capture, level meter, timer
├── EmotionDisplay.tsx     # result and confidence
└── EmotionDashboard.tsx   # stats, trends, history
types/emotion.ts
utils/emotionDetection.ts
```

## Next

- Replace the simulated detector with a real emotion detection API or model
- Accounts and saved history
- Detect intensity, not just a label
- Support languages other than English
