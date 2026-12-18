/* eslint-disable @typescript-eslint/no-require-imports -- Exercise the actual Expo UI with isolated API fixtures. */
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
const { chromium, expect } = require('@playwright/test');

(async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [390, 768]) {
      const page = await browser.newPage({ viewport: { width, height: 844 } });
      const task = { id: 'task-1', listId: 'personal', name: 'Existing task', description: null, status: 'pending', priority: 'medium', dueDate: null, createdAt: '2026-12-18T10:00:00Z' };
      const tasks = [task];
      const routine = { id: 'walk', name: 'Evening walk', notes: null, version: 1, completedCount: 0, nextDate: '2026-12-18',
        rule: { startDate: '2026-12-01', endDate: '9998-12-31', frequency: 'daily', interval: 1, slots: [{ day: 0, times: ['18:00'] }], timeZone: 'UTC', skipBehavior: 'missed', totalOccurrences: null } };
      let status = 'pending';
      let routineDeleted = false;
      let rescheduledAt = '2026-12-18T18:30:00Z';
      let nextWrite;
      function holdWrite(fail = false) {
        let release;
        const gate = { fail, started: false, promise: new Promise(resolve => { release = resolve; }), release: () => release() };
        nextWrite = gate;
        return gate;
      }
      let releaseTasks;
      let releaseRoutines;
      let taskRefresh;
      let routineRefresh;
      let taskRefreshStarted = false;
      let routineRefreshStarted = false;
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      await page.route('**/api/**', async route => {
        const request = route.request();
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
        const url = new URL(request.url());
        if (request.method() !== 'GET' && nextWrite) {
          const gate = nextWrite;
          nextWrite = undefined;
          gate.started = true;
          await gate.promise;
          if (gate.fail) return route.fulfill({ status: 500, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ success: false, message: 'Test write rejected' }) });
        }
        let body = { success: true };
        if (url.pathname === '/api/auth/login') body.token = 'preview';
        else if (url.pathname === '/api/auth/me') body.user = { id: 'owner', name: 'Preview', email: 'preview@example.invalid' };
        else if (url.pathname === '/api/lists') body.lists = [
          { id: 'personal', name: 'Personal', type: 'regular', taskCounts: { total: tasks.length, completed: tasks.filter(task => task.status === 'completed').length, pending: tasks.filter(task => task.status !== 'completed').length, highPriority: 0 } },
          { id: 'routine', name: 'Routine', type: 'routine', taskCounts: { total: 0, completed: 0, pending: 0, highPriority: 0 } },
        ];
        else if (url.pathname === '/api/tasks' && request.method() === 'POST') {
          const added = { ...task, ...request.postDataJSON(), id: 'task-2' };
          tasks.unshift(added);
          body.task = added;
          taskRefresh = new Promise(resolve => { releaseTasks = resolve; });
        } else if (url.pathname === '/api/tasks/task-1' && request.method() === 'PUT') {
          Object.assign(task, request.postDataJSON());
          body.task = task;
        } else if (url.pathname === '/api/tasks') {
          if (taskRefresh) { taskRefreshStarted = true; await taskRefresh; }
          body = { tasks, nextCursor: null };
        } else if (url.pathname === '/api/routines/walk' && request.method() === 'PATCH') {
          status = request.postDataJSON().status;
          routineRefresh = new Promise(resolve => { releaseRoutines = resolve; });
        } else if (url.pathname === '/api/routines/walk' && request.method() === 'POST') {
          const payload = request.postDataJSON();
          rescheduledAt = payload.targetDate + 'T' + payload.targetTime + ':00Z';
        } else if (url.pathname === '/api/routines/walk' && request.method() === 'DELETE') {
          routineDeleted = true;
        } else if (url.pathname === '/api/routines') {
          if (routineRefresh) { routineRefreshStarted = true; await routineRefresh; }
          body = { routines: routineDeleted ? [] : [routine], occurrences: routineDeleted ? [] : [{ routineId: 'walk', date: '2026-12-18', time: '18:00', status,
            recorded: status === 'completed', canUndo: true, rescheduledAt }], nextCursor: null };
        }
        await route.fulfill({ headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      });
      const button = name => page.getByRole('button', { name, exact: true });
      await page.goto(process.env.MOBILE_PREVIEW_URL || 'http://localhost:8087', { timeout: 120000 });
      await page.getByLabel('Email address', { exact: true }).fill('preview@example.invalid', { timeout: 60000 });
      await page.getByLabel('Password', { exact: true }).fill('Password123');
      await button('Sign in').click();
      await page.getByRole('checkbox', { name: 'Mark Existing task complete', exact: true }).waitFor();
      await button('New task').click();
      await page.getByLabel('Task name', { exact: true }).fill('New task after refresh');
      const create = holdWrite();
      await button('Create task').click();
      await expect(page.getByRole('checkbox', { name: 'Mark New task after refresh complete', exact: true })).toBeVisible();
      assert.equal(tasks.length, 1, 'The new task must appear before the server accepts the write.');
      create.release();
      await expect.poll(() => taskRefreshStarted).toBe(true);
      await expect(page.getByRole('checkbox', { name: 'Mark Existing task complete', exact: true })).toBeVisible();
      const completeTask = holdWrite();
      await page.getByRole('checkbox', { name: 'Mark Existing task complete', exact: true }).click();
      await expect(page.getByRole('checkbox', { name: 'Mark Existing task incomplete', exact: true })).toBeVisible();
      assert.equal(task.status, 'pending');
      completeTask.release();
      await expect(page.getByRole('checkbox', { name: 'Mark Existing task incomplete', exact: true })).toBeEnabled();
      const rejectTaskUndo = holdWrite(true);
      await page.getByRole('checkbox', { name: 'Mark Existing task incomplete', exact: true }).click();
      await expect(page.getByRole('checkbox', { name: 'Mark Existing task complete', exact: true })).toBeVisible();
      rejectTaskUndo.release();
      await expect(page.getByRole('checkbox', { name: 'Mark Existing task incomplete', exact: true })).toBeVisible();
      await expect(page.getByText('Test write rejected', { exact: true })).toBeVisible();
      await expect(page.getByRole('progressbar', { name: 'Loading workspace' })).toHaveCount(0);
      releaseTasks();
      await expect(page.getByRole('checkbox', { name: 'Mark New task after refresh complete', exact: true })).toBeVisible();
      await expect(page.getByRole('checkbox', { name: 'Mark Existing task incomplete', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Existing task', exact: true }).click();
      await page.getByLabel('Task name', { exact: true }).fill('Edited task');
      const rejectEdit = holdWrite(true);
      await button('Save changes').click();
      await expect(page.getByRole('button', { name: 'Edited task', exact: true })).toBeVisible();
      rejectEdit.release();
      await expect(page.getByRole('button', { name: 'Existing task', exact: true })).toBeVisible();
      if (width < 768) await button('Open navigation').click();
      await button('Routine').click();
      const today = page.getByTestId('routine-page-today');
      await expect(today.getByText(/ · rescheduled$/)).toBeVisible();
      mkdirSync(resolve(__dirname, '../artifacts'), { recursive: true });
      await page.screenshot({ path: resolve(__dirname, `../artifacts/rescheduled-${width}.png`) });
      const completeRoutine = holdWrite();
      await today.getByRole('checkbox', { name: 'Mark Evening walk complete', exact: true }).click();
      await expect(today.getByText(/ · completed$/)).toBeVisible();
      await expect(today.getByText(/rescheduled/)).toHaveCount(0);
      assert.equal(status, 'pending');
      completeRoutine.release();
      await expect.poll(() => routineRefreshStarted).toBe(true);
      await expect(today.getByText('Evening walk', { exact: true })).toBeVisible();
      await expect(today.getByRole('progressbar', { name: 'Loading workspace' })).toHaveCount(0);
      releaseRoutines();
      await expect(today.getByRole('checkbox', { name: 'Mark Evening walk incomplete', exact: true })).toBeVisible();
      await expect(today.getByText(/ · completed$/)).toBeVisible();
      await expect(today.getByText(/rescheduled/)).toHaveCount(0);
      const rejectRoutineUndo = holdWrite(true);
      await today.getByRole('button', { name: 'Undo', exact: true }).click();
      await expect(today.getByText(/ · rescheduled$/)).toBeVisible();
      rejectRoutineUndo.release();
      await expect(today.getByText(/ · completed$/)).toBeVisible();
      await expect(today.getByText('Test write rejected', { exact: true })).toBeVisible();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.screenshot({ path: resolve(__dirname, `../artifacts/completed-${width}.png`) });

      await today.getByRole('button', { name: 'Evening walk', exact: true }).click();
      await page.getByLabel('Iteration time', { exact: true }).fill('19:00');
      const reschedule = holdWrite();
      await button('Save date and time').click();
      await expect(today.getByText(/7:00 PM.*completed/)).toBeVisible();
      assert.equal(rescheduledAt, '2026-12-18T18:30:00Z');
      reschedule.release();
      await expect.poll(() => rescheduledAt).toBe('2026-12-18T19:00:00Z');
      await today.getByRole('button', { name: 'Evening walk', exact: true }).click();
      await page.getByLabel('Iteration time', { exact: true }).fill('20:00');
      const rejectReschedule = holdWrite(true);
      await button('Save date and time').click();
      await expect(today.getByText(/8:00 PM.*completed/)).toBeVisible();
      rejectReschedule.release();
      await expect(today.getByText(/7:00 PM.*completed/)).toBeVisible();
      await expect(button('Save date and time')).toBeVisible();
      await button('Close dialog').last().click();

      const row = await today.getByRole('button', { name: 'Evening walk', exact: true }).boundingBox();
      await page.mouse.move(row.x + row.width / 2, row.y + row.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(650);
      await page.mouse.up();
      await button('Delete').click();
      const rejectDelete = holdWrite(true);
      await button('Delete').last().click();
      await expect(today.getByText('Evening walk', { exact: true })).toHaveCount(0);
      assert.equal(routineDeleted, false);
      rejectDelete.release();
      await expect(today.getByText('Evening walk', { exact: true })).toBeVisible();
      const deleteRoutine = holdWrite();
      await button('Delete').last().click();
      await expect(today.getByText('Evening walk', { exact: true })).toHaveCount(0);
      deleteRoutine.release();
      await expect.poll(() => routineDeleted).toBe(true);
      await page.close();
      console.log(`Verified ${width}px: immediate task creation/edit/completion and routine completion/rescheduling/deletion, with rollback on rejected writes and no refresh skeletons.`);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
