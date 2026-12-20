# Update notes — security & reliability pass

## Fixed
- **Admin self-registration**: public sign-up only allows STUDENT/FACULTY (`SELF_REGISTER_ROLES`). ADMIN and PLACEMENT_OFFICER must be granted by an admin.
- **JWT secret**: no more hardcoded fallback. Production refuses to start without a strong `JWT_SECRET`.
- **Hardcoded email credentials removed** from `emailService.js` (Gmail app password + Brevo key). Use env vars only.
- **Password reset now works**: random single-use token, stored hashed, expires in 30 minutes; same response whether or not the email exists.
- **OTP**: cryptographically random, no longer logged, no longer changes the account email before verification, timing-safe compare.
- **Registration is transactional** (no orphan users when the student profile insert fails); email is normalised; password policy enforced (8+ chars, letter + number).
- **Live interviews**: every endpoint now checks the caller belongs to the session. Only faculty/admin can schedule, reschedule, evaluate. Signal receiver is derived server-side, types and size are validated.
- **Hardening**: security headers, CORS allowlist, 1 MB body limit, rate limits (strict on auth, generous on signaling), generic 500 messages in production, process exits on uncaught exceptions, Docker image runs as non-root on Node 22.
- **WebRTC**: configurable TURN via `VITE_TURN_*`; STUN list cut from 6 to 2.
- Removed committed `Backend/scratch/` scripts.

## Deploy checklist
1. **Revoke the old Gmail app password and Brevo API key** (they were public in git history) and create new ones.
2. Set on the backend host: `JWT_SECRET`, `SMTP_USER`, `SMTP_PASS` (or `BREVO_API_KEY`), `FRONTEND_URL`, `NODE_ENV=production`. See `Backend/.env.example`.
3. Optional but recommended: your own TURN server → set `VITE_TURN_URLS`, `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL` on Vercel.
4. Deploy. The new `users.reset_token_hash` / `reset_expires` columns are created automatically on boot.
5. Run `npm test` in `Backend/`.

## Still to do (next phases)
- Replace HTTP-polling signaling with WebSockets.
- Split the 900–1500 line pages, add TypeScript/ESLint, move tokens to httpOnly cookies.
- Pin the Gemini model version; replace hardcoded dashboard numbers with real queries.
- `/uploads` is publicly readable; put files behind auth or object storage.
