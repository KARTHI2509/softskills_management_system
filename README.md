# SkillForge — Smart Soft Skills & Placement Readiness Platform

A full-stack campus placement readiness platform built with **React 19 + TypeScript + Vite + TanStack Query + Tailwind CSS** on the frontend and **Node 22 + Express + PostgreSQL + Socket.IO + Gemini AI** on the backend.

## Architecture

```
Browser (React 19 + TS)
   ├── HTTPS REST (/api/*) ──▶ Express API (Helmet, CORS, Rate Limit, Zod, CSRF)
   │                              ├── PostgreSQL (pg + ordered SQL migrations)
   │                              ├── Gemini AI (pinned model, timeout, retries, Zod)
   │                              └── Protected /api/uploads/:filename
   └── WebSocket (Socket.IO) ───▶ Authenticated Signaling Server (WebRTC + TURN)
```

## Quick Start (Local Development)

1. **Database & Backend**
   ```bash
   cd Backend
   cp .env.example .env   # Fill DATABASE_URL and JWT_SECRET
   npm install
   npm run migrate
   npm run seed           # Optional: seeds sample questions & test accounts
   npm run dev
   ```
2. **Frontend**
   ```bash
   cd Frontend
   npm install
   npm run dev
   ```
   Open `http://localhost:5173`.

### Docker Compose (App + Postgres)
```bash
docker compose up --build
```

## Environment Variables

See `Backend/.env.example` for the full list:
- **Required**: `NODE_ENV`, `PORT`, `DATABASE_URL`, `JWT_SECRET`
- **Frontend/CORS**: `FRONTEND_URL`, `CORS_ORIGINS`
- **Email**: `EMAIL_STUB=true` (dev) or `SMTP_*` / `BREVO_API_KEY` / `RESEND_API_KEY`
- **AI**: `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-3.5-flash-lite`)
- **WebRTC TURN**: `TURN_URLS`, `TURN_SHARED_SECRET` (or `TURN_USERNAME` + `TURN_CREDENTIAL`)

## Deployment

### Frontend (Vercel)
1. Import `Frontend/` as the root directory.
2. Build command: `npm run build` | Output directory: `dist`.
3. Set `VITE_API_URL=https://your-backend.onrender.com/api`.

### Backend (Render)
1. Create a Web Service with root directory `Backend/`.
2. Build command: `npm ci && npm run migrate` | Start command: `npm start`.
3. Set `NODE_ENV=production`, `DATABASE_URL`, strong `JWT_SECRET` (32+ chars), `FRONTEND_URL`, and `GEMINI_API_KEY`.

## Troubleshooting
- **401 / Cookie issues in local dev**: Ensure `FRONTEND_URL` and `CORS_ORIGINS` match `http://localhost:5173` and `withCredentials` is enabled.
- **WebRTC fails across networks**: Configure `TURN_URLS` + `TURN_SHARED_SECRET` (or `TURN_USERNAME`/`TURN_CREDENTIAL`) in `Backend/.env`.
- **Database schema out of sync**: Run `npm run migrate` inside `Backend/`.
