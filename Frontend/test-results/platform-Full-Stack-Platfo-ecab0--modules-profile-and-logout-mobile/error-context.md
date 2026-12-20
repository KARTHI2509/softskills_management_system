# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: platform.spec.ts >> Full-Stack Platform E2E >> Student walks all training modules, profile, and logout
- Location: e2e\platform.spec.ts:66:3

# Error details

```
Test timeout of 60000ms exceeded.
```

```
Error: page.waitForEvent: Test timeout of 60000ms exceeded.
=========================== logs ===========================
waiting for event "download"
============================================================
```

# Page snapshot

```yaml
- generic [ref=f3e3]:
  - banner [ref=f3e4]:
    - link "SkillForge" [ref=f3e5] [cursor=pointer]:
      - /url: /
    - button "Switch to dark mode" [ref=f3e11] [cursor=pointer]
  - main [ref=f3e14]:
    - generic [ref=f3e16]:
      - generic [ref=f3e17]:
        - heading "Sign in" [level=1] [ref=f3e18]
        - paragraph [ref=f3e19]: Access your placement readiness workspace.
      - generic [ref=f3e20]:
        - generic [ref=f3e21]:
          - generic [ref=f3e22]: Email Address
          - textbox "Email Address" [required] [ref=f3e23]:
            - /placeholder: you@college.edu
        - generic [ref=f3e24]:
          - generic [ref=f3e25]: Password
          - textbox "Password" [required] [ref=f3e26]:
            - /placeholder: ••••••••
        - link "Forgot password?" [ref=f3e28] [cursor=pointer]:
          - /url: /forgot-password
        - button "Sign in" [ref=f3e29] [cursor=pointer]
      - paragraph [ref=f3e30]:
        - text: Don't have an account?
        - link "Create account" [ref=f3e31] [cursor=pointer]:
          - /url: /register
```

# Test source

```ts
  1   | import { test, expect, type Page } from '@playwright/test';
  2   | 
  3   | const PASS = 'TestPass123!';
  4   | 
  5   | function attachErrorGuards(page: Page) {
  6   |   const consoleErrors: string[] = [];
  7   |   const pageErrors: string[] = [];
  8   |   const serverErrors: string[] = [];
  9   | 
  10  |   page.on('console', (msg) => {
  11  |     if (msg.type() === 'error') {
  12  |       consoleErrors.push(msg.text());
  13  |     }
  14  |   });
  15  |   page.on('pageerror', (err) => {
  16  |     pageErrors.push(err.message);
  17  |   });
  18  |   page.on('response', (res) => {
  19  |     if (res.status() >= 400) {
  20  |       serverErrors.push(`${res.status()} ${res.url()}`);
  21  |     }
  22  |   });
  23  | 
  24  |   return () => {
  25  |     expect(pageErrors, 'Uncaught page errors').toEqual([]);
  26  |     expect(consoleErrors, 'Console errors').toEqual([]);
  27  |     expect(serverErrors, 'HTTP 5xx errors').toEqual([]);
  28  |   };
  29  | }
  30  | 
  31  | async function loginViaUI(page: Page, email: string, expectedPath: string) {
  32  |   await page.goto('/login');
  33  |   await page.getByLabel(/email address/i).fill(email);
  34  |   await page.getByLabel(/password/i).fill(PASS);
  35  |   await page.getByRole('button', { name: /sign in/i }).click();
  36  |   await expect(page).toHaveURL(new RegExp(expectedPath), { timeout: 15_000 });
  37  | }
  38  | 
  39  | async function logoutViaUI(page: Page) {
  40  |   const menuBtn = page.getByRole('button', { name: /open navigation menu/i });
  41  |   if (await menuBtn.isVisible()) {
  42  |     await menuBtn.click();
  43  |   }
  44  |   await page.getByRole('button', { name: /logout/i }).click();
  45  | }
  46  | 
  47  | test.describe('Full-Stack Platform E2E', () => {
  48  |   test('Public pages, forgot password, and registration flow', async ({ page }) => {
  49  |     const assertClean = attachErrorGuards(page);
  50  | 
  51  |     await page.goto('/');
  52  |     await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  53  |     await page.goto('/about');
  54  |     await expect(page.getByText(/about skillforge/i)).toBeVisible();
  55  |     await page.goto('/contact');
  56  |     await expect(page.getByText(/contact support/i)).toBeVisible();
  57  | 
  58  |     await page.goto('/forgot-password');
  59  |     await page.getByLabel(/email address/i).fill('student@test.local');
  60  |     await page.getByRole('button', { name: /send reset link/i }).click();
  61  |     await expect(page.getByText(/reset link has been dispatched/i)).toBeVisible();
  62  | 
  63  |     assertClean();
  64  |   });
  65  | 
  66  |   test('Student walks all training modules, profile, and logout', async ({ page }) => {
  67  |     const assertClean = attachErrorGuards(page);
  68  |     await loginViaUI(page, 'student@test.local', '/student/dashboard');
  69  | 
  70  |     await expect(page.getByText(/placement score/i)).toBeVisible();
  71  | 
  72  |     // Mock Interview AI feedback
  73  |     await page.goto('/mock-interview');
  74  |     await page
  75  |       .locator('textarea')
  76  |       .fill('In my internship I built a PostgreSQL API that reduced latency by 30 percent.');
  77  |     await page.getByRole('button', { name: /analyze with gemini ai/i }).click();
  78  |     await expect(page.getByText(/overall:/i)).toBeVisible({ timeout: 20_000 });
  79  | 
  80  |     // Resume Builder & PDF export
  81  |     await page.goto('/resume-builder');
> 82  |     const downloadPromise = page.waitForEvent('download');
      |                                  ^ Error: page.waitForEvent: Test timeout of 60000ms exceeded.
  83  |     await page.getByRole('button', { name: /export pdf/i }).click();
  84  |     const download = await downloadPromise;
  85  |     expect(download.suggestedFilename()).toContain('.pdf');
  86  | 
  87  |     // Remaining student routes render cleanly
  88  |     for (const path of [
  89  |       '/student/tasks',
  90  |       '/communication',
  91  |       '/aptitude',
  92  |       '/coding',
  93  |       '/advisor',
  94  |       '/leaderboard',
  95  |       '/group-discussion',
  96  |       '/forum',
  97  |       '/reports',
  98  |       '/notifications',
  99  |       '/profile',
  100 |       '/settings'
  101 |     ]) {
  102 |       await page.goto(path);
  103 |       await expect(page.locator('main')).toBeVisible();
  104 |     }
  105 | 
  106 |     await logoutViaUI(page);
  107 |     await expect(page).toHaveURL(/\/login/);
  108 |     assertClean();
  109 |   });
  110 | 
  111 |   test('Placement Officer & Admin dashboards + role change', async ({ page }) => {
  112 |     const assertClean = attachErrorGuards(page);
  113 | 
  114 |     await loginViaUI(page, 'placement@test.local', '/placement/dashboard');
  115 |     await expect(page.getByRole('heading', { name: 'Eligible Candidates' })).toBeVisible();
  116 |     await logoutViaUI(page);
  117 | 
  118 |     await loginViaUI(page, 'admin@test.local', '/admin/dashboard');
  119 |     await expect(page.getByText(/user management/i)).toBeVisible();
  120 | 
  121 |     const studentSelect = page
  122 |       .getByRole('row', { name: /student@test\.local/i })
  123 |       .getByRole('combobox');
  124 |     await expect(studentSelect).toBeVisible();
  125 |     await studentSelect.selectOption('FACULTY');
  126 |     await expect(page.getByText(/user role updated/i)).toBeVisible();
  127 |     // Restore back to STUDENT
  128 |     await studentSelect.selectOption('STUDENT');
  129 |     await page.waitForTimeout(500);
  130 | 
  131 |     await logoutViaUI(page);
  132 |     assertClean();
  133 |   });
  134 | 
  135 |   test('Live WebRTC Interview: Faculty schedules, two browser contexts connect, and Faculty evaluates', async ({
  136 |     browser
  137 |   }, testInfo) => {
  138 |     // Run the 2-context WebRTC test on desktop project to avoid redundant runs
  139 |     if (testInfo.project.name !== 'desktop') test.skip();
  140 | 
  141 |     const facultyCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  142 |     const studentCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  143 |     const facultyPage = await facultyCtx.newPage();
  144 |     const studentPage = await studentCtx.newPage();
  145 | 
  146 |     const assertFacultyClean = attachErrorGuards(facultyPage);
  147 |     const assertStudentClean = attachErrorGuards(studentPage);
  148 | 
  149 |     await loginViaUI(facultyPage, 'faculty@test.local', '/faculty/dashboard');
  150 |     await loginViaUI(studentPage, 'student@test.local', '/student/dashboard');
  151 | 
  152 |     // Faculty schedules live interview for Test Student (TEST2026001)
  153 |     const uniqueTitle = `WebRTC E2E ${Date.now()}`;
  154 |     await facultyPage.goto('/live-interview/schedule');
  155 |     const studentOption = facultyPage
  156 |       .getByLabel(/select student/i)
  157 |       .locator('option', { hasText: 'TEST2026001' });
  158 |     const studentVal = await studentOption.getAttribute('value');
  159 |     await facultyPage.getByLabel(/select student/i).selectOption(studentVal!);
  160 |     await facultyPage.getByLabel(/session title/i).fill(uniqueTitle);
  161 |     await facultyPage.getByRole('button', { name: /schedule live interview/i }).click();
  162 |     await expect(facultyPage.getByText(/live interview scheduled/i)).toBeVisible();
  163 | 
  164 |     // Both join the exact same newly-scheduled room
  165 |     const sessionRow = facultyPage.locator('div', { hasText: uniqueTitle }).filter({
  166 |       has: facultyPage.getByRole('link', { name: /join room/i })
  167 |     }).last();
  168 |     await sessionRow.getByRole('link', { name: /join room/i }).click();
  169 |     await expect(facultyPage).toHaveURL(/\/live-interview\/room\//);
  170 |     const roomPath = new URL(facultyPage.url()).pathname;
  171 | 
  172 |     await studentPage.goto(roomPath);
  173 |     await expect(studentPage).toHaveURL(/\/live-interview\/room\//);
  174 | 
  175 |     // Confirm peer connection & active media streams
  176 |     await expect(facultyPage.getByText(/peer connected/i)).toBeVisible({ timeout: 20_000 });
  177 |     await expect(studentPage.getByText(/peer connected/i)).toBeVisible({ timeout: 20_000 });
  178 | 
  179 |     // Faculty submits evaluation
  180 |     await facultyPage.getByRole('button', { name: /submit evaluation/i }).click();
  181 |     await expect(facultyPage.getByText(/interview evaluation saved/i)).toBeVisible();
  182 | 
```