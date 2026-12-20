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
