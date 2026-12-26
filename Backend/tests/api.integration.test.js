import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../server';
import { runSeed } from '../scripts/seed';

const PASS = 'TestPass123!';

async function loginAs(email) {
  const res = await request(app).post('/api/auth/login').send({ email, password: PASS });
  expect(res.status).toBe(200);
  const rawCookies = res.headers['set-cookie'];
  const cookies = Array.isArray(rawCookies) ? rawCookies : [];
  const csrfCookie = cookies.find((c) => c.startsWith('csrf_token='));
  const csrf = csrfCookie ? csrfCookie.split(';')[0].split('=')[1] : '';
  return { token: res.body.token, cookies, csrf, user: res.body.user };
}

describe('API Security, RBAC, Auth & Core Modules Integration', () => {
  let student;
  let faculty;
  let placement;
  let admin;
  let createdSessionId;

  beforeAll(async () => {
    await runSeed();
    student = await loginAs('student@test.local');
    faculty = await loginAs('faculty@test.local');
    placement = await loginAs('placement@test.local');
    admin = await loginAs('admin@test.local');
  });

  it('GET /api/health returns UP', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('UP');
  });

  it('sets httpOnly access_token & refresh_token cookies on login and enforces CSRF for cookie sessions', async () => {
    const cookieStr = student.cookies.map((c) => c.split(';')[0]).join('; ');
    // Missing X-CSRF-Token should be rejected with 403
    const blocked = await request(app)
      .post('/api/mock-interview/ai-evaluate')
      .set('Cookie', cookieStr)
      .send({ question: 'Tell me about yourself', responseText: 'I built several full stack apps.' });
    expect(blocked.status).toBe(403);

    // Valid X-CSRF-Token succeeds
    const allowed = await request(app)
      .post('/api/mock-interview/ai-evaluate')
      .set('Cookie', cookieStr)
      .set('X-CSRF-Token', student.csrf)
      .send({
        question: 'Tell me about yourself',
        responseText: 'In my capstone project, I designed and built a PostgreSQL-backed API that improved latency by 30%.'
      });
    expect(allowed.status).toBe(200);
    expect(allowed.body.score).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(allowed.body.strengths)).toBe(true);
    expect(Array.isArray(allowed.body.suggestions)).toBe(true);
  });

  it('blocks unauthenticated access to protected routes and /api/uploads', async () => {
    const r1 = await request(app).get('/api/student/dashboard');
    expect(r1.status).toBe(401);
    const r2 = await request(app).get('/api/uploads/nonexistent.pdf');
    expect(r2.status).toBe(401);
  });

  it('enforces RBAC: STUDENT cannot access FACULTY, PLACEMENT_OFFICER, or ADMIN endpoints', async () => {
    const fRes = await request(app)
      .get('/api/faculty/students')
      .set('Authorization', `Bearer ${student.token}`);
    expect(fRes.status).toBe(403);

    const pRes = await request(app)
      .get('/api/placement/eligible')
      .set('Authorization', `Bearer ${student.token}`);
    expect(pRes.status).toBe(403);

    const aRes = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${student.token}`);
    expect(aRes.status).toBe(403);

    const roleRes = await request(app)
      .put(`/api/admin/users/${student.user.user_id}/role`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ role: 'ADMIN' });
    expect(roleRes.status).toBe(403);
  });

  it('enforces Live Interview permissions: student cannot schedule or evaluate, and outsider cannot view session', async () => {
    // Student cannot schedule
    const sFail = await request(app)
      .post('/api/live-interview/schedule')
      .set('Authorization', `Bearer ${student.token}`)
      .send({
        studentId: student.user.user_id,
        title: 'Unauthorized',
        scheduledAt: new Date(Date.now() + 3600_000).toISOString()
      });
    expect(sFail.status).toBe(403);

    // Faculty schedules for student
    const sOk = await request(app)
      .post('/api/live-interview/schedule')
      .set('Authorization', `Bearer ${faculty.token}`)
      .send({
        studentId: student.user.user_id,
        title: 'Integration Test Interview',
        category: 'Technical',
        scheduledAt: new Date(Date.now() + 3600_000).toISOString()
      });
    expect(sOk.status).toBe(201);
    createdSessionId = sOk.body.session.session_id;

    // Placement officer (not a participant) cannot inspect the session
    const outsider = await request(app)
      .get(`/api/live-interview/session/${createdSessionId}`)
      .set('Authorization', `Bearer ${placement.token}`);
    expect(outsider.status).toBe(403);

    // Student cannot evaluate
    const evalFail = await request(app)
      .post(`/api/live-interview/evaluate/${createdSessionId}`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ communicationScore: 90, technicalScore: 90, confidenceScore: 90 });
    expect(evalFail.status).toBe(403);

    // Faculty evaluates
    const evalOk = await request(app)
      .post(`/api/live-interview/evaluate/${createdSessionId}`)
      .set('Authorization', `Bearer ${faculty.token}`)
      .send({
        communicationScore: 85,
        technicalScore: 88,
        confidenceScore: 82,
        feedback: 'Strong system design explanation.'
      });
    expect(evalOk.status).toBe(200);

    // Ice servers issued from backend
    const ice = await request(app)
      .get('/api/live-interview/ice-servers')
      .set('Authorization', `Bearer ${student.token}`);
    expect(ice.status).toBe(200);
    expect(Array.isArray(ice.body.iceServers)).toBe(true);
  });

  it('validates payloads with Zod (rejects invalid role or weak password)', async () => {
    const badRole = await request(app)
      .put(`/api/admin/users/${student.user.user_id}/role`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ role: 'SUPER_GOD' });
    expect(badRole.status).toBe(400);

    const badReg = await request(app).post('/api/auth/register').send({
      name: 'X',
      email: 'not-an-email',
      password: '123'
    });
    expect(badReg.status).toBe(400);
  });

  it('revokes access token on logout and supports refresh rotation', async () => {
    const temp = await loginAs('student@test.local');
    const cookieStr = temp.cookies.map((c) => c.split(';')[0]).join('; ');

    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', cookieStr);
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.token).toBeTruthy();

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${temp.token}`);
    expect(logoutRes.status).toBe(200);

    // Old access token is now revoked
    const afterLogout = await request(app)
      .get('/api/auth/profile')
      .set('Authorization', `Bearer ${temp.token}`);
    expect(afterLogout.status).toBe(401);
  });

  it('serves all core modules cleanly', async () => {
    const endpoints = [
      '/api/student/dashboard',
      '/api/communication/exercises',
      '/api/aptitude/questions',
      '/api/aptitude/leaderboard',
      '/api/coding/challenges',
      '/api/forum/posts',
      '/api/certificates',
      '/api/notifications',
      '/api/reports/weekly'
    ];
    for (const ep of endpoints) {
      const r = await request(app).get(ep).set('Authorization', `Bearer ${student.token}`);
      expect(r.status).toBe(200);
    }

    const adminUsers = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(adminUsers.status).toBe(200);
    expect(adminUsers.body.users.length).toBeGreaterThanOrEqual(4);

    const adminStats = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(adminStats.status).toBe(200);
    expect(adminStats.body.stats.totalUsers).toBeGreaterThanOrEqual(4);
    expect(adminStats.body.stats.ai?.model).toBeTruthy();
  });

  it('supports full Placement Drives lifecycle, eligibility, offer tracking, CSV & NIRF reports, and profile verification', async () => {
    // Student cannot create a drive
    const denied = await request(app)
      .post('/api/placement/drives')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ company_name: 'DeniedCo', role_title: 'SDE', ctc_lpa: 10 });
    expect(denied.status).toBe(403);

    // Placement Officer publishes an ineligible drive (high CGPA)
    const hardDrive = await request(app)
      .post('/api/placement/drives')
      .set('Authorization', `Bearer ${placement.token}`)
      .send({
        company_name: 'StrictCorp',
        role_title: 'Quant Engineer',
        ctc_lpa: 25,
        min_cgpa: 9.9,
        max_backlogs: 0
      });
    expect(hardDrive.status).toBe(201);
    const failApply = await request(app)
      .post(`/api/placement/drives/${hardDrive.body.drive.drive_id}/apply`)
      .set('Authorization', `Bearer ${student.token}`);
    expect(failApply.status).toBe(400);

    // Placement Officer publishes an eligible drive
    const driveRes = await request(app)
      .post('/api/placement/drives')
      .set('Authorization', `Bearer ${placement.token}`)
      .send({
        company_name: 'AcmeTech',
        role_title: 'Software Engineer',
        ctc_lpa: 12.5,
        min_cgpa: 7.0,
        max_backlogs: 0,
        eligible_departments: ['CSE']
      });
    expect(driveRes.status).toBe(201);
    const driveId = driveRes.body.drive.drive_id;

    // Student sees drive as eligible and applies
    const listRes = await request(app)
      .get('/api/placement/drives')
      .set('Authorization', `Bearer ${student.token}`);
    expect(listRes.status).toBe(200);
    const foundDrive = listRes.body.drives.find((d) => d.drive_id === driveId);
    expect(foundDrive.eligible).toBe(true);

    const applyRes = await request(app)
      .post(`/api/placement/drives/${driveId}/apply`)
      .set('Authorization', `Bearer ${student.token}`);
    expect(applyRes.status).toBe(201);
    const appId = applyRes.body.application.application_id;

    // Duplicate apply blocked
    const dupRes = await request(app)
      .post(`/api/placement/drives/${driveId}/apply`)
      .set('Authorization', `Bearer ${student.token}`);
    expect(dupRes.status).toBe(409);

    // Placement Officer advances round and records offer
    const updateRes = await request(app)
      .put(`/api/placement/applications/${appId}`)
      .set('Authorization', `Bearer ${placement.token}`)
      .send({ current_round: 'HR Interview', status: 'OFFERED', offered_ctc: 12.5 });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.application.status).toBe('OFFERED');

    // Shortlist CSV export works
    const csvRes = await request(app)
      .get(`/api/placement/drives/${driveId}/export-csv`)
      .set('Authorization', `Bearer ${placement.token}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('Test Student');

    // NAAC/NIRF report aggregates real offer
    const nirfRes = await request(app)
      .get('/api/placement/nirf-report')
      .set('Authorization', `Bearer ${placement.token}`);
    expect(nirfRes.status).toBe(200);
    expect(nirfRes.body.report.totalOffers).toBeGreaterThanOrEqual(1);
    expect(nirfRes.body.report.highestCtc).toBeGreaterThanOrEqual(12.5);

    // TPO verifies student academic profile
    const verifyRes = await request(app)
      .put(`/api/placement/students/${student.user.user_id}/verify`)
      .set('Authorization', `Bearer ${placement.token}`)
      .send({ verified: true });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.student.profile_verified).toBe(true);
  });

  it('supports JD-matched Resume ATS, AI Rewrite, Follow-Up Mock Interview, and Public Certificate Verify', async () => {
    const rewriteRes = await request(app)
      .post('/api/resume/ai-rewrite')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ resumeText: 'Built React and Node.js APIs for campus projects.', targetRole: 'Full Stack Engineer' });
    expect(rewriteRes.status).toBe(200);
    expect(rewriteRes.body.rewrittenText).toBeTruthy();

    const atsRes = await request(app)
      .post('/api/resume/evaluate-json')
      .set('Authorization', `Bearer ${student.token}`)
      .send({
        targetRole: 'Full Stack Engineer',
        jobDescription: 'Seeking engineer skilled in React, TypeScript, Docker, and Kubernetes.',
        resumeData: { fullName: 'Test Student', skills: ['React', 'TypeScript', 'Node.js'] }
      });
    expect(atsRes.status).toBe(200);
    expect(atsRes.body.atsScore).toBeGreaterThanOrEqual(0);
    expect(typeof atsRes.body.jdMatchScore).toBe('number');

    const followUpRes = await request(app)
      .post('/api/mock-interview/follow-up')
      .set('Authorization', `Bearer ${student.token}`)
      .send({
        question: 'Tell me about a project you built.',
        responseText: 'I built a PostgreSQL-backed API and improved response times by 35 percent.',
        targetRole: 'Backend Engineer',
        history: []
      });
    expect(followUpRes.status).toBe(200);
    expect(followUpRes.body.nextQuestion).toBeTruthy();
    expect(['gemini', 'fallback']).toContain(followUpRes.body.source);

    // Public certificate verification returns 404 for unknown hash without auth
    const badCert = await request(app).get('/api/certificates/verify/NOTREALHASH1234');
    expect(badCert.status).toBe(404);
  });

  it('evaluates spoken sentence accuracy word-by-word in communication practice', async () => {
    const exactRes = await request(app)
      .post('/api/communication/submit')
      .set('Authorization', `Bearer ${student.token}`)
      .send({
        targetSentence: 'Good morning everyone, thank you for this opportunity.',
        answerText: 'good morning everyone thank you for this opportunity'
      });
    expect(exactRes.status).toBe(200);
    expect(exactRes.body.accuracy).toBe(100);
    expect(exactRes.body.isCorrect).toBe(true);
    expect(exactRes.body.missedWords).toEqual([]);

    const missRes = await request(app)
      .post('/api/communication/submit')
      .set('Authorization', `Bearer ${student.token}`)
      .send({
        targetSentence: 'Effective communication and active listening help teams resolve conflicts smoothly.',
        answerText: 'Effective communication help teams'
      });
    expect(missRes.status).toBe(200);
    expect(missRes.body.isCorrect).toBe(false);
    expect(missRes.body.missedWords.length).toBeGreaterThan(0);
    expect(missRes.body.accuracy).toBeLessThan(85);
  });

  it('grades aptitude tests server-side without leaking correct_answer and supports resume file upload ATS check', async () => {
    // 1. Aptitude questions must NOT expose correct_answer
    const qRes = await request(app)
      .get('/api/aptitude/questions?category=APTITUDE')
      .set('Authorization', `Bearer ${student.token}`);
    expect(qRes.status).toBe(200);
    expect(qRes.body.questions.length).toBeGreaterThan(0);
    for (const q of qRes.body.questions) {
      expect(q.correct_answer).toBeUndefined();
    }

    // 2. Submit aptitude answers and verify server-side grading + stats
    const firstQ = qRes.body.questions[0];
    const subRes = await request(app)
      .post('/api/aptitude/submit')
      .set('Authorization', `Bearer ${student.token}`)
      .send({
        category: 'APTITUDE',
        answers: { [firstQ.question_id]: firstQ.options[0] }
      });
    expect(subRes.status).toBe(200);
    expect(typeof subRes.body.score).toBe('number');
    expect(subRes.body.totalQuestions).toBe(qRes.body.questions.length);
    expect(Array.isArray(subRes.body.review)).toBe(true);
    expect(subRes.body.review.length).toBe(qRes.body.questions.length);

    const statsRes = await request(app)
      .get('/api/aptitude/stats')
      .set('Authorization', `Bearer ${student.token}`);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.stats.testsCompleted).toBeGreaterThanOrEqual(1);

    // 3. Upload valid TXT resume with JD for ATS evaluation
    const sampleResume = Buffer.from(
      'Test Student\nSoftware Engineer\nSkills: React, TypeScript, Node.js, PostgreSQL, Docker, REST APIs\nExperience: Built scalable web applications reducing latency by 40 percent.'
    );
    const upRes = await request(app)
      .post('/api/resume/upload')
      .set('Authorization', `Bearer ${student.token}`)
      .field('targetRole', 'Full Stack Engineer')
      .field('jobDescription', 'Looking for React, TypeScript, Node.js, Docker, and Kubernetes.')
      .attach('resume', sampleResume, { filename: 'test_resume.txt', contentType: 'text/plain' });
    expect(upRes.status).toBe(201);
    expect(typeof upRes.body.atsScore).toBe('number');
    expect(typeof upRes.body.jdMatchScore).toBe('number');
    expect(upRes.body.textPreview).toContain('Test Student');

    const histRes = await request(app)
      .get('/api/resume/history')
      .set('Authorization', `Bearer ${student.token}`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.history.length).toBeGreaterThanOrEqual(1);
    expect(histRes.body.resumes.length).toBeGreaterThanOrEqual(1);

    // 4. Reject empty/unreadable resume cleanly with 400
    const badUp = await request(app)
      .post('/api/resume/upload')
      .set('Authorization', `Bearer ${student.token}`)
      .attach('resume', Buffer.from('tiny'), { filename: 'empty.txt', contentType: 'text/plain' });
    expect(badUp.status).toBe(400);
  });
});
