// Run with: npm test   (uses Node's built-in test runner, no extra dependencies)
const test = require('node:test');
const assert = require('node:assert');
const { createRateLimiter } = require('../middleware/rateLimiter');
const { validatePassword, isValidEmail, normalizeEmail, isUuid } = require('../utils/validators');

const fakeRes = () => {
  const res = { headers: {}, statusCode: 200, body: null };
  res.setHeader = (k, v) => { res.headers[k] = v; };
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (b) => { res.body = b; return res; };
  return res;
};

test('rate limiter blocks after max and sets Retry-After', () => {
  const limiter = createRateLimiter({ windowMs: 60000, max: 3 });
  const req = { ip: '1.2.3.4' };
  let passed = 0;
  for (let i = 0; i < 3; i++) limiter(req, fakeRes(), () => { passed++; });
  const blocked = fakeRes();
  limiter(req, blocked, () => { passed++; });
  assert.strictEqual(passed, 3);
  assert.strictEqual(blocked.statusCode, 429);
  assert.ok(blocked.headers['Retry-After']);
});

test('rate limiter tracks clients independently', () => {
  const limiter = createRateLimiter({ windowMs: 60000, max: 1 });
  let passed = 0;
  limiter({ ip: 'a' }, fakeRes(), () => passed++);
  limiter({ ip: 'b' }, fakeRes(), () => passed++);
  assert.strictEqual(passed, 2);
});

test('password policy', () => {
  assert.ok(validatePassword('short1'));
  assert.ok(validatePassword('allletters'));
  assert.ok(validatePassword('12345678'));
  assert.strictEqual(validatePassword('Goodpass1'), null);
});

test('email helpers', () => {
  assert.strictEqual(normalizeEmail('  A@B.com '), 'a@b.com');
  assert.ok(isValidEmail('a@b.com'));
  assert.ok(!isValidEmail('not-an-email'));
});

test('uuid check', () => {
  assert.ok(isUuid('123e4567-e89b-12d3-a456-426614174000'));
  assert.ok(!isUuid("1' OR '1'='1"));
});

test('production refuses to start with a weak JWT secret', () => {
  const { execFileSync } = require('node:child_process');
  const run = (secret) => {
    try {
      execFileSync(process.execPath, ['-e', "require('./config/env')"], {
        cwd: require('path').join(__dirname, '..'),
        env: { PATH: process.env.PATH, NODE_ENV: 'production', JWT_SECRET: secret },
        stdio: 'pipe'
      });
      return true;
    } catch (_) { return false; }
  };
  assert.strictEqual(run('supersecrettokenkeyhere'), false);
  assert.strictEqual(run(''), false);
  assert.strictEqual(run('a'.repeat(48)), true);
});

test('CORS origin allowlist normalizes trailing slashes and blocks unrelated origins', () => {
  const { execFileSync } = require('node:child_process');
  const script = `
    const assert = require('node:assert');
    const { isAllowedOrigin } = require('./config/env');
    assert.strictEqual(isAllowedOrigin(undefined), true);
    assert.strictEqual(isAllowedOrigin('https://softskillsmanagementsystem.vercel.app'), true);
    assert.strictEqual(isAllowedOrigin('https://softskillsmanagementsystem.vercel.app/'), true);
    assert.strictEqual(isAllowedOrigin('https://softskills-management-system-abc123.vercel.app'), true);
    assert.strictEqual(isAllowedOrigin('https://custom.example.com'), true);
    assert.strictEqual(isAllowedOrigin('https://evil.vercel.app'), false);
    assert.strictEqual(isAllowedOrigin('https://attacker.example.com'), false);
  `;
  execFileSync(process.execPath, ['-e', script], {
    cwd: require('path').join(__dirname, '..'),
    env: {
      PATH: process.env.PATH,
      NODE_ENV: 'production',
      JWT_SECRET: 'a'.repeat(48),
      CORS_ORIGINS: '"https://custom.example.com/", https://softskillsmanagementsystem.vercel.app/'
    },
    stdio: 'pipe'
  });
});

test('csrfProtection enforces token for cookie-only sessions and allows Bearer requests', () => {
  const { csrfProtection } = require('../middleware/csrfMiddleware');

  const blocked = fakeRes();
  let nextCalled = false;
  csrfProtection(
    /** @type {any} */ ({ method: 'POST', originalUrl: '/api/student/profile', cookies: { access_token: 'tok', csrf_token: 'abc' }, headers: {} }),
    /** @type {any} */ (blocked),
    () => { nextCalled = true; }
  );
  assert.strictEqual(nextCalled, false);
  assert.strictEqual(blocked.statusCode, 403);

  const allowedCsrf = fakeRes();
  nextCalled = false;
  csrfProtection(
    /** @type {any} */ ({ method: 'POST', originalUrl: '/api/student/profile', cookies: { access_token: 'tok', csrf_token: 'abc' }, headers: { 'x-csrf-token': 'abc' } }),
    /** @type {any} */ (allowedCsrf),
    () => { nextCalled = true; }
  );
  assert.strictEqual(nextCalled, true);

  const allowedBearer = fakeRes();
  nextCalled = false;
  csrfProtection(
    /** @type {any} */ ({ method: 'POST', originalUrl: '/api/student/profile', cookies: { access_token: 'tok', csrf_token: 'abc' }, headers: { authorization: 'Bearer tok' } }),
    /** @type {any} */ (allowedBearer),
    () => { nextCalled = true; }
  );
  assert.strictEqual(nextCalled, true);
});

