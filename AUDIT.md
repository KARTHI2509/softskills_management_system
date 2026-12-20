# Phase 0 Audit — Smart Soft Skills / Placement Readiness Platform

## 1. Baseline Verification (Recorded)
- **Node / npm**: `v22.x` / `npm`
- **Backend `npm install`**: up to date
- **Backend `npm test`**: **6/6 passed** (`Backend/tests/security.test.js` — unit tests for rate limiter, password policy, email/UUID helpers, `JWT_SECRET` production guard). No controller or DB integration tests exist.
- **Backend `npm run lint`**: Missing script.
- **Frontend `npm install`**: up to date
- **Frontend `npm run lint`**: **FAILED** (`'eslint' is not recognized` — `eslint` and plugins are missing from `Frontend/package.json`).
- **Frontend `npm run build`**: **Passed** (`vite v4.5.0`, 1582 modules, 18.38s). Warning: single monolithic JS chunk `dist/assets/index-8feefc1a.js` (838.23 kB / 212.92 kB gzip) and unoptimized `skillforge_hero.png` (817.49 kB).

---

## 2. Architecture Map

### Backend (`Backend/`)
- **Entry**: `server.js` (Express 4.18, CORS allowlist, custom `securityHeaders`, `createRateLimiter`, static `/uploads`, 17 route hubs, `ensureSchema` on boot, `startOverdueTaskJob`).
- **Config**: `config/db.js`, `config/env.js`, `config/cloudinary.js`, `config/ensureSchema.js`.
- **Middleware**: `authMiddleware.js` (`protect`, `authorize`), `errorHandler.js`, `loggingMiddleware.js`, `rateLimiter.js`, `securityHeaders.js`, `uploadMiddleware.js`.
- **Routes & Controllers (17 route files, 18 controllers)**:
  - `authRoutes.js` -> `authController.js` (register, login, logout, forgot-password, reset-password, profile, change-password, send-otp, settings)
  - `studentRoutes.js` -> `studentController.js`, `taskController.js`, `studyController.js` (dashboard, progress-graphs, attendance, my-tasks, faculties, assign-faculty, study-session)
  - `facultyRoutes.js` -> `facultyController.js`, `taskController.js` (students, my-students, assign/unassign, student profile, batch-analytics, tasks CRUD/assign/submissions/evaluate, questions/import)
  - `placementRoutes.js` -> `placementController.js` (eligible, department-comparison, analytics)
  - `adminRoutes.js` -> `adminController.js` (users, users/:userId/role, stats)
  - `liveInterviewRoutes.js` -> `liveInterviewController.js` (schedule, sessions, session/:id, status, reschedule, evaluate, signal/send, signal/poll)
  - `communicationRoutes.js` -> `communicationController.js`
  - `mockInterviewRoutes.js` -> `mockInterviewController.js`
  - `groupDiscussionRoutes.js` -> `groupDiscussionController.js`
  - `resumeRoutes.js` -> `resumeController.js`
  - `aptitudeRoutes.js` -> `aptitudeController.js`
  - `codingRoutes.js` -> `codingController.js`
  - `advisorRoutes.js` -> `careerAdvisorController.js`
  - `forumRoutes.js` -> `forumController.js`
  - `certificateRoutes.js` -> `certificateController.js`
  - `notificationRoutes.js` -> `notificationController.js`
  - `reportRoutes.js` -> `reportController.js`
- **Models (13)**: `User.js`, `Student.js`, `Faculty.js`, `Placement.js`, `Activity.js`, `Attendance.js`, `Aptitude.js`, `MockInterview.js`, `GroupDiscussion.js`, `LiveInterview.js`, `Resume.js`, `questionModel.js`, `answerModel.js`.
- **Services (4)**: `aiService.js`, `emailService.js`, `notificationService.js`, `storageService.js`.
- **Database Scripts**: 4 separate SQL schemas (`schema.sql`, `schema_v2_faculty_tasks.sql`, `schema_v3_study_tracking.sql`, `schema_v4_live_interview.sql`), plus `scripts/initDb.js`, `scripts/initDbFull.js`, `scripts/migrate.js`, `scripts/seed.js`, and `config/ensureSchema.js`.

### Frontend (`Frontend/src/`)
- **Core**: `App.jsx`, `main.jsx`, `routes/AppRoutes.jsx`, `routes/ProtectedRoute.jsx`, `api/axiosClient.js`.
- **Contexts & Hooks**: `AuthContext.jsx`, `ThemeContext.jsx`, `hooks/useAuth.js`, `hooks/useFetch.js`.
- **Layouts**: `MainLayout.jsx`, `AuthLayout.jsx`, `DashboardLayout.jsx`.
- **Components**: `Button.jsx`, `Card.jsx`, `ChartsPlaceholder.jsx`, `LoadingSkeleton.jsx`, `Toast.jsx`.
- **Services**: `authService.js`, `studentService.js`, `facultyService.js`, `placementService.js`, `studyService.js`, `taskService.js`.
- **Pages (30)**:
  - Public: `Landing`, `About`, `Contact`, `NotFound`
  - Auth: `Login`, `Register`, `ForgotPassword`, `ResetPassword`
  - Student: `StudentDashboard`, `CommunicationModule`, `MockInterview`, `ResumeBuilder`, `Aptitude`, `CodingArena`, `CareerAdvisor`, `Leaderboard`, `StudentTaskBoard`
  - Faculty: `FacultyDashboard`, `ManageQuestions`, `FacultyTaskManager`, `FacultyStudentProfile`
  - Placement / Admin: `PlacementDashboard`, `AdminDashboard`
  - Shared: `GroupDiscussion`, `LiveInterviewSchedule`, `LiveInterviewRoom`, `Reports`, `Notifications`, `Settings`, `Profile`, `DiscussionForum`

---

## 3. Key Findings: Bugs, Risks, Dead & Duplicated Code

### Security & Auth Risks
1. **LocalStorage JWT without cookie/revocation**: Tokens are stored in `localStorage`; `/api/auth/logout` is stateless and does not revoke tokens server-side.
2. **Public `/uploads` static route**: `app.use('/uploads', express.static(...))` exposes uploaded resumes/recordings without authentication.
3. **No request body schema validation**: Controllers destructure `req.body` ad-hoc without `zod` or centralized validation.
4. **No `helmet` or CSRF protection**: Custom `securityHeaders.js` covers basics, but `helmet` + cookie-based auth + CSRF protection are missing.
5. **Upload validation**: `multer` configuration needs strict MIME/extension/size enforcement.

### WebRTC & Real-Time Risks
1. **HTTP-polling signaling**: `liveInterviewController` uses `signal/send` + `signal/poll` against Postgres `webrtc_signals` table instead of authenticated WebSockets.
2. **Frontend TURN credentials**: `VITE_TURN_*` env vars expose TURN credentials in the client bundle; backend should issue short-lived TURN credentials.
3. **Missing WebRTC resilience**: No "perfect negotiation", ICE restart, connection-quality indicator, or clean room teardown.

### AI & Data Risks
1. **Unpinned Gemini model**: `aiService.js` uses `'gemini-flash-latest'` with no timeout, no retry, and raw `JSON.parse` without schema validation.
2. **Hardcoded / mock numbers**: `ChartsPlaceholder.jsx` and several dashboards/reports contain placeholder stats instead of real DB queries or proper empty states.

### Codebase & Tooling Debt
1. **Outdated dependencies**: React 18.2, Vite 4.5, React Router 6.11, Express 4.18, no TypeScript, no ESLint/Prettier.
2. **Monolithic files (>300 lines)**: 24 files exceed 300 lines, led by `ResumeBuilder.jsx` (1545), `CommunicationModule.jsx` (1218), `MockInterview.jsx` (972), `GroupDiscussion.jsx` (933), `LiveInterviewRoom.jsx` (931), `FacultyDashboard.jsx` (796), `Profile.jsx` (754), `StudentDashboard.jsx` (736), `aiService.js` (500), `authController.js` (465).
3. **Fragmented DB setup**: 4 `schema*.sql` files + 3 init/migrate scripts + `ensureSchema.js` instead of a single ordered migration runner.
4. **Dead / leftover files**: `Backend/scratch/` contains 30+ leftover one-off scripts/python files from prior work (removed in updated zip's `CHANGES.md` note, still present on disk before cleanup).
5. **Missing route-level code splitting**: All 30 pages are eagerly imported in `AppRoutes.jsx`, producing an 838 kB main JS bundle.
