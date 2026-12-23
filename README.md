# SkillForge — Smart Soft Skills & Placement Readiness Platform

Full-stack campus placement readiness platform built with **React 19 + TypeScript + Vite + Tailwind + TanStack Query** on the frontend, **Node 22 + Express + PostgreSQL + Socket.IO + Zod** on the backend, **WebRTC** for live 1-on-1 interviews, and **Google Gemini AI** for structured coaching and evaluation.

## Architecture

```mermaid
flowchart LR
  Browser["React 19 SPA (Vite / Vercel)"] -->|REST + httpOnly Cookies + CSRF| API["Express API (Node 22 / Render)"]
  Browser <-->|Socket.IO WebRTC Signaling| API
  Browser <-->|ICE / TURN Media| TURN["STUN / TURN Server"]
  API -->|SQL| DB[(PostgreSQL)]
  API -->|Structured JSON| Gemini["Google Gemini API"]
```

## Quick Start (Local Development)

### Prerequisites
- Node.js `>= 22`
- PostgreSQL `>= 14` (or Docker Desktop)

### 1. Backend Setup
```bash
cd Backend
cp .env.example .env
# Fill in DATABASE_URL, JWT_SECRET, GEMINI_API_KEY (and optional TURN/SMTP)
npm install
npm run migrate
npm run seed
npm run dev
```

### 2. Frontend Setup
```bash
cd Frontend
cp .env.example .env
npm install
npm run dev
```

### 3. Docker Compose (App + Postgres)
```bash
docker compose up --build
```

## Environment Variables
See [Backend/.env.example](Backend/.env.example) and [Frontend/.env.example](Frontend/.env.example):
- `NODE_ENV`, `PORT`, `DATABASE_URL`
- `JWT_SECRET` (32+ chars required in production), `JWT_REFRESH_SECRET`, `CSRF_SECRET`
- `FRONTEND_URL`, `CORS_ORIGINS`, `SELF_REGISTER_ROLES`
- `EMAIL_STUB`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `BREVO_API_KEY`, `RESEND_API_KEY`
- `GEMINI_API_KEY`, `GEMINI_MODEL` (default: `gemini-3.5-flash-lite`)
- `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL`, `TURN_SHARED_SECRET`
- Frontend: `VITE_API_URL`

## Deployment

### Frontend (Vercel)
1. Import repository in Vercel with Root Directory `Frontend`.
2. Set `VITE_API_URL=https://your-backend.onrender.com/api`.
3. Deploy (SPA rewrites are configured in `Frontend/vercel.json`).

### Backend (Render)
1. Create a Web Service in Render with Root Directory `Backend` (or Docker runtime using `Backend/Dockerfile`).
2. Set `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, `FRONTEND_URL`, `GEMINI_API_KEY`, and email/TURN env vars.
3. Run `npm run migrate` as part of your release command, then `npm start`.

## Troubleshooting
- **CORS or Cookie Auth issues in production**: Ensure `FRONTEND_URL` and `CORS_ORIGINS` match your exact Vercel origin (no trailing slash) and `NODE_ENV=production` is set so cookies use `SameSite=None; Secure`.
- **WebRTC fails across different networks**: Configure `TURN_URLS` + `TURN_SHARED_SECRET` (or `TURN_USERNAME` / `TURN_CREDENTIAL`) in `Backend/.env` so the `/api/live-interview/ice-servers` endpoint issues relay credentials.
- **Database migrations**: `npm run migrate` is idempotent and safe to run on both empty and existing databases.
