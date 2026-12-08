/* eslint-disable @typescript-eslint/no-require-imports -- Browser regression check with mocked API data. */
const assert = require('node:assert/strict');
const { chromium, expect } = require('@playwright/test');
const { mkdirSync } = require('node:fs');
const { resolve } = require('node:path');

// Run Expo web on port 8086 first. No real accounts or database writes are used.
(async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [390, 768]) {
      const page = await browser.newPage({ viewport: { width, height: 844 } });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const lists = [
        { id: 'tasks', name: 'Personal', type: 'regular', tasks: [] },
        { id: 'special', name: 'Specials', type: 'anniversary', tasks: [], anniversaries: [] },
        { id: 'routine', name: 'Routine', type: 'routine', tasks: [] },
      ];
      const mutations = [];
      let lastRoutineView = '';
      let routines = [];
      await page.route('**/api/**', async route => {
        const request = route.request(), path = new URL(request.url()).pathname;
        let body = { success: true };
        if (path.endsWith('/login')) body.token = 'preview';
        else if (path.endsWith('/me')) body.user = { id: 'owner', name: 'Preview', email: 'preview@example.invalid' };
        else if (path === '/api/lists') body.lists = lists;
        else if (path === '/api/routines' && request.method() === 'GET') { lastRoutineView = new URL(request.url()).searchParams.get('view'); Object.assign(body, { routines, occurrences: [], nextCursor: null }); }
        else if (path.endsWith('/preview')) Object.assign(body, { today: '2026-12-08', occurrences: [] });
        else if (request.method() !== 'GET' && request.method() !== 'OPTIONS') {
          const data = request.postDataJSON(); mutations.push({ path, method: request.method(), data });
          if (path === '/api/tasks' && request.method() === 'POST') { body.task = { ...data, id: 't1' }; lists[0].tasks.push(body.task); }
          if (path === '/api/tasks/t1' && request.method() === 'DELETE') lists[0].tasks = [];
          if (path === '/api/routines' && request.method() === 'POST') routines.push({ ...data, id: 'r1', version: 1, completedCount: 0, nextDate: '2026-12-09' });
          if (path === '/api/routines/r1' && request.method() === 'DELETE') routines = [];
          if (path === '/api/anniversaries') { body.anniversary = { ...data, id: 'a1' }; lists[1].anniversaries.push(body.anniversary); }
        }
        await route.fulfill({ headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json' }, body: JSON.stringify(body) });
      });
      const button = name => page.getByRole('button', { name, exact: true });
      async function choose(name) {
        if (width < 768) await button('Open navigation').click();
        await button(name).click();
      }
      await page.goto(process.env.MOBILE_PREVIEW_URL || 'http://localhost:8086', { waitUntil: 'domcontentloaded', timeout: 120000 });
      await page.getByLabel('Email address', { exact: true }).fill('preview@example.invalid', { timeout: 60000 });
      await page.getByLabel('Password', { exact: true }).fill('Password123');
      await button('Sign in').click();
      await button('New task').click();
      await page.getByLabel('Task name', { exact: true }).fill('Keep this task');
      assert.equal(await page.getByRole('dialog').count(), 0, 'Editor must be a page');
      await button('Select date and time').click();
      assert.equal(await page.getByRole('dialog').count(), 1, 'Only the picker is a dialog');
      await button('Cancel').last().click();
      await expect(page.getByLabel('Task name', { exact: true })).toHaveValue('Keep this task');
      mkdirSync(resolve(__dirname, '../artifacts'), { recursive: true });
      await page.screenshot({ path: resolve(__dirname, `../artifacts/task-page-${width}.png`) });
      await button('Create task').click();
      await button('Keep this task').click();
      await expect(page.getByLabel('Task name', { exact: true })).toHaveValue('Keep this task');
      await button('Back').click();
      await button('Keep this task').click();
      await button('Delete task').click(); await button('Delete').click();
      await button('New task').waitFor();
      await expect(button('Keep this task')).toHaveCount(0);
      await choose('Specials'); await button('Add date').click();
      await page.getByLabel('Event name', { exact: true }).fill('Birthday');
      await page.getByLabel('Date (YYYY-MM-DD)', { exact: true }).fill('2026-12-10');
      assert.equal(await page.getByRole('dialog').count(), 0);
      await button('Back').click(); await button('Add date').click();
      await expect(page.getByLabel('Event name', { exact: true })).toHaveValue('');
      await page.getByLabel('Event name', { exact: true }).fill('Birthday');
      await page.getByLabel('Date (YYYY-MM-DD)', { exact: true }).fill('2026-12-10');
      await button('Add date').click();
      await button('Birthday').waitFor();
      await choose('Routine'); await page.getByRole('tab', { name: 'History', exact: true }).click();
      await button('Add routine').click();
      await page.getByLabel('Routine name', { exact: true }).fill('Evening walk');
      assert.equal(await page.getByRole('dialog').count(), 0);
      await page.screenshot({ path: resolve(__dirname, `../artifacts/routine-page-${width}.png`) });
      await button('Cancel').click();
      assert.equal(lastRoutineView, 'history');
      await button('Add routine').click(); await page.getByLabel('Routine name', { exact: true }).fill('Evening walk');
      await button('Add routine').click();
      assert.equal(lastRoutineView, 'history');
      await page.getByRole('tab', { name: 'Schedules', exact: true }).click();
      await button('Evening walk').click();
      await expect(page.getByLabel('Routine name', { exact: true })).toHaveValue('Evening walk');
      await button('Back').click();
      assert.equal(lastRoutineView, 'schedules');
      await button('Evening walk').click(); await button('Delete routine').click(); await button('Delete').click();
      await button('Add routine').waitFor();
      await expect(button('Evening walk')).toHaveCount(0);
      assert.equal(lastRoutineView, 'schedules');
      assert.ok(mutations.some(item => item.path === '/api/tasks'));
      assert.ok(mutations.some(item => item.path === '/api/routines' && item.method === 'POST'));
      assert.deepEqual(errors, []);
      console.log(`Verified editor pages, picker stacking, save, delete, back, and routine tab preservation at ${width}px`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
