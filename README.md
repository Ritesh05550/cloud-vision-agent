# Cloud Vision Agent — Holiday Edition

A full-stack AI photo details checker and interactive conversational agent built with **React**, **TypeScript**, **Tailwind CSS**, **Vite**, and **Express**, powered by server-side multimodal AI integration (`@google/genai`).

## Features

- **Photo Upload & Optimization**: Supports JPEG, PNG, WebP, JFIF, GIF, BMP, TIFF, AVIF, and HEIC with automatic browser-side resizing/compression (up to 300 KB / 896 px) and server-side magic-byte validation (5 MB cap).
- **Structured Details Card**: Displays Name, Role, Expression, Clothing and style, Setting, Joy Likelihood (`VERY_UNLIKELY` to `VERY_LIKELY`, or `NOT_APPLICABLE`), Photo Properties (format, dimensions, file size, framing, lighting, palette), and quick actions (Ask AI Agent, Zoom Photo, Re-verify, Remove).
- **Public-Figure Recognition & Privacy-First Design**: Recognizes widely known public figures, cinema stars, creators, and fictional characters, while keeping ordinary private portraits anonymous (`Private Individual (Unidentified)` with `Not estimated` age/gender). Uploaded photos stay in browser session memory only and are never written to disk.
- **Interactive AI Verification Agent**: Slide-over chat drawer with an instant greeting, positive highlights, quick-question buttons, and warm, constructive follow-up Q&A.
- **Saved Sample Gallery**: Curated, deduplicated catalog of 12 cards (10 public-figure profiles + 2 holiday scenes) with filtering, Zoom Lightbox, and re-verification.
- **Holiday Experience & Sticky Navigation**: Sticky top header with responsive navigation, Full Screen dark cozy mode, twinkling fairy lights, and interactive snowfall.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, Motion
- **Backend**: Node.js, Express, Multer (in-memory only), `@google/genai`

## Project Structure

```text
├── server.ts                  # Express API server & multimodal AI endpoints
├── index.html                 # HTML entry point & metadata
├── vite.config.ts             # Vite build configuration
├── tsconfig.json              # TypeScript configuration
├── package.json               # Dependencies & scripts
├── .env.example               # Environment variable template (no secrets)
├── public/assets/aistudio/    # Static showcase & catalog portrait assets
└── src/
    ├── App.tsx                # Main application state & layout
    ├── main.tsx               # React entry point & error boundary
    ├── index.css              # Tailwind CSS global styles
    ├── types.ts               # Shared TypeScript types
    ├── lib/http.ts            # Timeout & retry-enabled API client helper
    ├── assets/images/         # Built-in holiday sample photos
    └── components/            # Modular UI components
        ├── FestiveHeader.tsx
        ├── UploadPanel.tsx
        ├── FaceRecordCard.tsx
        ├── AgentChatDrawer.tsx
        ├── PhotoLightbox.tsx
        ├── EditorialPortraitVisual.tsx
        ├── DeveloperProfileSection.tsx
        ├── FeedbackSection.tsx
        ├── SnowfallCanvas.tsx
        └── ErrorBoundary.tsx
```

## API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Server health check |
| `GET` | `/api/faces` | Returns the deduplicated 12-card sample catalog |
| `POST` | `/api/upload` | Analyzes an uploaded photo in memory (JSON base64 or multipart) |
| `POST` | `/api/faces/:id/analyze` | Re-verifies a saved sample card |
| `POST` | `/api/chat` | Stateless AI Agent Q&A with card context and optional image |
| `GET` / `POST` | `/api/feedback` | Reads/submits visitor feedback and lightweight card ratings |

## Getting Started Locally

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and add your server-side API key:
   ```env
   GEMINI_API_KEY="your_api_key_here"
   GEMINI_PRIMARY_MODEL="gemini-4-hydrogen"
   GEMINI_FALLBACK_MODEL="gemini-3.1-flash-lite"
   REQUEST_BUDGET_MS="22000"
   PRIMARY_TIMEOUT_MS="9000"
   GROUNDING_TIMEOUT_MS="3500"
   ```
   *(Never commit `.env` or expose API keys in frontend code.)*

3. **Run in development**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

4. **Type-check & build for production**
   ```bash
   npm run lint
   npm run build
   ```

## Developer Credit

Developed by **Korthiwada Ritesh Kumar** — inspired by AI tech mentor **Mr. Vaibhav Sisinty** and **C. Joseph Vijay (Thalapathy)**.
