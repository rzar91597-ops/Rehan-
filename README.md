# JARVIS AI REHAN RZA — Backend & Android APK Guide

Node.js + Express backend server powering **JARVIS AI** (multilingual chat in Hindi, English, and Hinglish, real-time Gemini Live voice WebSocket `/live`, voice transcription, TTS, singing synthesis, vision analysis, and music search), plus Capacitor Android APK automation.

---

## Security Features Included

- **Server-side API key isolation:** `GEMINI_API_KEY` is read strictly from server environment variables (`process.env.GEMINI_API_KEY`) and is never bundled into frontend code.
- **Origin-validated CORS:** Allows Capacitor Android/iOS (`https://localhost`, `http://localhost`, `capacitor://localhost`), local dev origins, `APP_URL`, and any comma-separated origin in `ALLOWED_ORIGINS` (no wildcard `*`).
- **Reverse-proxy HTTPS support:** Configured with `app.set('trust proxy', 1)` for Render, Railway, and Cloud Run HTTPS termination and WebSocket (`wss://`) upgrades.
- **Rate limiting & payload limits:** Built-in per-IP rate limiting on AI routes, 15 MB JSON limit, 4 MB WebSocket frame cap, and clean JSON error responses.
- **Graceful shutdown & reconnection:** Handles `SIGTERM`/`SIGINT` cleanly and includes WebSocket heartbeat pings plus client auto-reconnect logic.

---

## API & WebSocket Endpoints

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/api/health` (and `/healthz`) | `GET` | Health check returning status, uptime, supported languages (`hindi`, `english`, `hinglish`), and whether `GEMINI_API_KEY` is configured |
| `/api/chat` | `POST` | Streaming SSE AI chat with Hindi/English/Hinglish support and tool execution |
| `/api/transcribe` | `POST` | Audio-to-text transcription and speaker voice verification |
| `/api/tts` | `POST` | Multilingual Text-to-Speech synthesis |
| `/api/sing` | `POST` | Original song lyrics + singing vocal synthesis |
| `/api/vision/analyze` | `POST` | Camera/screen image analysis |
| `/api/music/search` | `GET` / `POST` | Music search for the built-in JARVIS Music Player |
| `/api/music/youtube` | `GET` | YouTube track video lookup |
| `/live` | `WSS` / `WS` | Real-time bidirectional voice + vision WebSocket |

---

## Run Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and add your Gemini API key:
   ```bash
   cp .env.example .env
   ```
   Set `GEMINI_API_KEY="YOUR_ACTUAL_GEMINI_API_KEY"` inside `.env` (never commit `.env`).
3. Start the server:
   ```bash
   npm run dev
   ```
4. Verify health:
   Open `http://localhost:3000/api/health` in your browser and confirm `"ok": true` and `"geminiConfigured": true`.

---

## Option 1: Deploy to Render (Free HTTPS + WebSockets)

1. Push this project to your GitHub account using the **GitHub** button in AI Studio.
2. Go to [https://render.com](https://render.com) and sign in with GitHub.
3. Click **New +** -> **Web Service** and select your GitHub repository (Render automatically reads `render.yaml`, or use these settings):
   - **Runtime:** `Node`
   - **Build Command:** `npm ci && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
4. Open **Environment** -> **Environment Variables** and add:
   - `NODE_ENV` = `production`
   - `GEMINI_API_KEY` = `YOUR_GEMINI_API_KEY`
   - `ALLOWED_ORIGINS` = *(optional, comma-separated extra frontend URLs if hosting frontend separately)*
5. Click **Deploy Web Service**. Render will provision an `https://...onrender.com` URL automatically.
6. Verify your live backend by opening `https://<YOUR_RENDER_APP>.onrender.com/api/health`.

---

## Option 2: Deploy to Railway (HTTPS + WebSockets)

1. Push this project to GitHub.
2. Go to [https://railway.app](https://railway.app) and sign in with GitHub.
3. Click **New Project** -> **Deploy from GitHub repo** and select your repository (`railway.json` configures the build, start command, and `/api/health` health check automatically).
4. Open your service **Variables** tab and add:
   - `NODE_ENV` = `production`
   - `GEMINI_API_KEY` = `YOUR_GEMINI_API_KEY`
5. Open **Settings** -> **Networking** -> **Generate Domain** to receive your `https://...up.railway.app` URL.
6. Verify your live backend by opening `https://<YOUR_RAILWAY_APP>.up.railway.app/api/health`.

---

## Connect Your Deployed Backend to the Android APK

Once your server is live on Render or Railway and `/api/health` returns `"ok": true`:

1. **Instant connection inside the installed APK (no rebuild needed):**
   - Open **JARVIS AI** on your phone -> go to **Voice** tab -> tap **Server URL** -> paste your deployed `https://...` backend URL -> tap **Save & Connect**.
2. **Bake the URL permanently into future GitHub Actions APK builds:**
   - Open your GitHub repository -> **Settings** -> **Secrets and variables** -> **Actions** -> **Variables** -> add `JARVIS_BACKEND_URL` with your deployed `https://...` URL, then re-run **Build Jarvis AI Android APK**.
