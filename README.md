<p align="center">
  <img src="public/icon.svg" alt="VaniPure Logo" width="128" height="128" />
</p>

<h1 align="center">VaniPure (वाणीप्योर)</h1>

<p align="center">
  <strong>Studio-Grade AI Voice &amp; Video Audio Cleaner for Creators</strong><br/>
  Remove fan, cooler, AC hum, room echo, traffic &amp; wire buzz in 1 click — with lip-synced 4K/1080p video, MP3 (192k/320k), and Studio WAV export.
</p>

---

## ✨ Key Features

- **1-Click All-in-One Studio Voice Clean**
  - **Smart Pre-Gain + Smooth Single-Pass AI Neural Voice Isolation** (`sh.rnnn` RNNoise model) + non-tracking spectral polish (`afftdn`) for zero mid-speech stuttering or word dropouts
  - **50Hz &amp; 100Hz Electrical Hum Notch Filter** for AC, fan, and inverter buzz
  - **Room Echo Absorption (De-Reverb)** &amp; **Anti-Robotic Wire-Buzz Control**
  - **Studio Mic Warmth EQ**, **Gentle De-Esser**, **Optical Peak Leveler**, **Pure Linear Broadcast Loudness**, and **Soft-Knee Downward Expander**
- **Smart Silence &amp; Gap Cutter (Audio &amp; Video)**
  - Automatically detects and trims dead-air pauses longer than `1s`, `2s`, `3s`, or `5s` down to a short natural breath pause — with 100% frame-accurate lip-sync on MP4/MOV videos
- **Pitch-Preserved Voice Speed Adjuster (`0.8x` – `1.5x`)**
  - Adjust speech tempo smoothly without altering natural vocal pitch on both audio and video
- **Live Before vs After Demo Player**
  - Instant timestamp-synced A/B comparison on the homepage processed through the real VaniPure audio engine
- **Direct Live Microphone Recording**
  - Built-in browser mic recorder with live level meter, pause/resume, preview playback, and instant upload &amp; clean (Android, iPhone/iOS Safari, Tablet &amp; Desktop)
- **Multi-File Batch Clean**
  - Upload or drag-and-drop up to 10 audio/video files at once with active studio settings, retry support, and 1-click download all
- **Flexible Export Formats**
  - Audio export in **MP3 (192k)**, **MP3 HD (320k)**, or **Studio WAV (48kHz)**
  - Video export in original quality or custom **480p / 720p / 1080p / 2K / 4K** &amp; **24 / 30 / 60 FPS** + extracted clean MP3
  - **1-Click Social Media Export** for Instagram Reels / Shorts (`9:16`), YouTube (`16:9`), Podcast (`320kbps`), and WhatsApp Voice Note
- **Dark Mode &amp; Normal (Light) Mode** + **Hindi (हिन्दी) &amp; English** full UI toggle
- **Installable PWA** with bundled SVG &amp; PNG icons for Android, iOS &amp; Desktop

---

## 🛠️ Tech Stack

- **Frontend:** React 18, Vite, Tailwind CSS, WaveSurfer.js, Lucide Icons
- **Backend:** Node.js, Express, Multer, FFmpeg + RNNoise Neural Models (`models/`)
- **Deployment:** Docker-ready (`Dockerfile` &amp; `render.yaml`)

---

## 🚀 Run Locally

### Prerequisites
- Node.js 18+ (or 20+)
- FFmpeg installed on your system (`ffmpeg` and `ffprobe` in `PATH`)

### Setup &amp; Start
```bash
npm install
npm run build
npm start
```
Then open `http://localhost:3000` in your browser.

For development:
```bash
npm run dev
```

---

## ☁️ Deploy Live on Render (Free Docker Hosting)

1. Push this repository to GitHub.
2. Go to [Render.com](https://render.com) → **New +** → **Web Service** (or **Blueprint** using `render.yaml`).
3. Connect your GitHub repository — Render automatically uses `Dockerfile` (which installs FFmpeg + Node 20 and builds the app).
4. *(Optional — Visitor Analytics)* In Render **Environment** tab, add `GA_MEASUREMENT_ID=G-XXXXXXXXXX` from [Google Analytics](https://analytics.google.com) to track live visitors, countries, and devices automatically with zero code changes.
5. Wait for deployment to finish and share your live URL!

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).
