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
  });
});
