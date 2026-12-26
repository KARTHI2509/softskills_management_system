import { test, expect, type Page } from '@playwright/test';

const PASS = 'TestPass123!';

function attachErrorGuards(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const serverErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      serverErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  return () => {
    expect(pageErrors, 'Uncaught page errors').toEqual([]);
    expect(consoleErrors, 'Console errors').toEqual([]);
    expect(serverErrors, 'HTTP 5xx errors').toEqual([]);
  };
}

async function loginViaUI(page: Page, email: string, expectedPath: string) {
  await page.goto('/login');
  await page.getByLabel(/email address/i).fill(email);
  await page.getByLabel(/password/i).fill(PASS);
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page).toHaveURL(new RegExp(expectedPath), { timeout: 15_000 });
}

async function logoutViaUI(page: Page) {
  const menuBtn = page.getByRole('button', { name: /open navigation menu/i });
  if (await menuBtn.isVisible()) {
    await menuBtn.click();
  }
  await page.getByRole('button', { name: /logout/i }).click();
}

test.describe('Full-Stack Platform E2E', () => {
  test('Public pages, forgot password, and registration flow', async ({ page }) => {
    const assertClean = attachErrorGuards(page);

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goto('/about');
    await expect(page.getByText(/about skillforge/i)).toBeVisible();
    await page.goto('/contact');
    await expect(page.getByText(/contact support/i)).toBeVisible();

    await page.goto('/forgot-password');
    await page.getByLabel(/email address/i).fill('student@test.local');
    await page.getByRole('button', { name: /send reset link/i }).click();
    await expect(page.getByText(/reset link has been dispatched/i)).toBeVisible();

    assertClean();
  });

  test('Student walks all training modules, profile, and logout', async ({ page }) => {
    const assertClean = attachErrorGuards(page);
    await loginViaUI(page, 'student@test.local', '/student/dashboard');

    await expect(page.getByText(/placement score/i)).toBeVisible();

    // Mock Interview AI feedback
    await page.goto('/mock-interview');
    await page
      .locator('textarea')
      .fill('In my internship I built a PostgreSQL API that reduced latency by 30 percent.');
    await page.getByRole('button', { name: /analyze & ask follow-up/i }).click();
    await expect(page.getByText(/overall:/i)).toBeVisible({ timeout: 20_000 });

    // Resume Builder & PDF export
    await page.goto('/resume-builder');
    await page.getByRole('button', { name: 'Build Resume' }).click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /export pdf/i }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain('.pdf');

    // Remaining student routes render cleanly
    for (const path of [
      '/student/tasks',
      '/communication',
      '/aptitude',
      '/coding',
      '/advisor',
      '/leaderboard',
      '/group-discussion',
      '/forum',
      '/reports',
      '/notifications',
      '/profile',
      '/settings'
    ]) {
      await page.goto(path);
      await expect(page.locator('main')).toBeVisible();
    }

    await logoutViaUI(page);
    await expect(page).toHaveURL(/\/login/);
    assertClean();
  });

  test('Placement Officer & Admin dashboards + role change', async ({ page }) => {
    const assertClean = attachErrorGuards(page);

    await loginViaUI(page, 'placement@test.local', '/placement/dashboard');
    await expect(page.getByRole('heading', { name: 'Eligible Candidates' })).toBeVisible();
    await page.getByRole('button', { name: 'Campus Drives' }).click();
    await expect(page.getByText(/publish campus placement drive/i)).toBeVisible();
    await page.getByRole('button', { name: 'Verification' }).click();
    await expect(page.getByText(/student academic profile verification/i)).toBeVisible();
    await page.getByRole('button', { name: 'NAAC / NIRF' }).click();
    await expect(page.getByText(/naac \/ nirf placement summary/i)).toBeVisible();
    await logoutViaUI(page);

    await loginViaUI(page, 'admin@test.local', '/admin/dashboard');
    await expect(page.getByText(/system & integration status/i)).toBeVisible();
    await expect(page.getByText(/user management/i)).toBeVisible();

    const studentSelect = page
      .getByRole('row', { name: /student@test\.local/i })
      .getByRole('combobox');
    await expect(studentSelect).toBeVisible();
    await studentSelect.selectOption('FACULTY');
    await expect(page.getByText(/user role updated/i)).toBeVisible();
    // Restore back to STUDENT
    await studentSelect.selectOption('STUDENT');
    await page.waitForTimeout(500);

    await logoutViaUI(page);
    assertClean();
  });

  test('Student Campus Drives, Mock Interview Follow-Up, JD Resume ATS, and PWA manifest', async ({
    page
  }) => {
    const assertClean = attachErrorGuards(page);
    const manifestRes = await page.request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const swRes = await page.request.get('/sw.js');
    expect(swRes.status()).toBe(200);

    await loginViaUI(page, 'student@test.local', '/student/dashboard');
    await page.goto('/student/drives');
    await expect(page.getByRole('heading', { name: /campus placement drives/i })).toBeVisible();

    await page.goto('/mock-interview');
    await page
      .getByPlaceholder(/type or click voice input/i)
      .fill('I built a Node.js and PostgreSQL API that reduced latency by 35 percent.');
    await page.getByRole('button', { name: /analyze & ask follow-up/i }).click();
    await expect(page.getByText(/overall:/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Follow-Up Question', { exact: true })).toBeVisible();

    await page.goto('/resume-builder');
    await page
      .getByPlaceholder(/paste the job description/i)
      .fill('Looking for React, TypeScript, Node.js, Docker, and Kubernetes engineer.');
    await page.locator('input[type="file"]').setInputFiles({
      name: 'sample_resume.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(
        'Test Student\nSoftware Engineer\nSkills: React, TypeScript, Node.js, PostgreSQL, Docker\nBuilt scalable APIs reducing latency by 35 percent.'
      )
    });
    await page.getByRole('button', { name: /upload & check ats score/i }).click();
    await expect(page.getByText(/jd match:/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/extracted text preview/i)).toBeVisible();

    await page.goto('/aptitude');
    await page.locator('input[type="radio"]').first().check();
    await page.getByRole('button', { name: /submit aptitude test/i }).click();
    await expect(page.getByRole('button', { name: /retake/i })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/recent attempts/i)).toBeVisible();

    await page.goto('/communication');
    await expect(page.getByRole('button', { name: /start mic/i })).toBeVisible();
    await page
      .getByPlaceholder(/click "start mic" and read/i)
      .fill('Good morning everyone, thank you for giving me this opportunity to introduce myself.');
    await page.getByRole('button', { name: /check my speech/i }).click();
    await expect(page.getByText(/accuracy: 100%/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Correct', { exact: true })).toBeVisible();

    await logoutViaUI(page);
    assertClean();
  });

  test('Live WebRTC Interview: Faculty schedules, two browser contexts connect, and Faculty evaluates', async ({
    browser
  }, testInfo) => {
    // Run the 2-context WebRTC test on desktop project to avoid redundant runs
    if (testInfo.project.name !== 'desktop') test.skip();

    const facultyCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const studentCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const facultyPage = await facultyCtx.newPage();
    const studentPage = await studentCtx.newPage();

    const assertFacultyClean = attachErrorGuards(facultyPage);
    const assertStudentClean = attachErrorGuards(studentPage);

    await loginViaUI(facultyPage, 'faculty@test.local', '/faculty/dashboard');
    await loginViaUI(studentPage, 'student@test.local', '/student/dashboard');

    // Faculty schedules live interview for Test Student (TEST2026001)
    const uniqueTitle = `WebRTC E2E ${Date.now()}`;
    await facultyPage.goto('/live-interview/schedule');
    const studentOption = facultyPage
      .getByLabel(/select student/i)
      .locator('option', { hasText: 'TEST2026001' });
    const studentVal = await studentOption.getAttribute('value');
    await facultyPage.getByLabel(/select student/i).selectOption(studentVal!);
    await facultyPage.getByLabel(/session title/i).fill(uniqueTitle);
    await facultyPage.getByRole('button', { name: /schedule live interview/i }).click();
    await expect(facultyPage.getByText(/live interview scheduled/i)).toBeVisible();

    // Both join the exact same newly-scheduled room
    const sessionRow = facultyPage.locator('div', { hasText: uniqueTitle }).filter({
      has: facultyPage.getByRole('link', { name: /join room/i })
    }).last();
    await sessionRow.getByRole('link', { name: /join room/i }).click();
    await expect(facultyPage).toHaveURL(/\/live-interview\/room\//);
    const roomPath = new URL(facultyPage.url()).pathname;

    await studentPage.goto(roomPath);
    await expect(studentPage).toHaveURL(/\/live-interview\/room\//);

    // Confirm peer connection & active media streams
    await expect(facultyPage.getByText(/peer connected/i)).toBeVisible({ timeout: 20_000 });
    await expect(studentPage.getByText(/peer connected/i)).toBeVisible({ timeout: 20_000 });

    // Faculty submits evaluation
    await facultyPage.getByRole('button', { name: /submit evaluation/i }).click();
    await expect(facultyPage.getByText(/interview evaluation saved/i)).toBeVisible();

    await facultyCtx.close();
    await studentCtx.close();

    assertFacultyClean();
    assertStudentClean();
  });
});
