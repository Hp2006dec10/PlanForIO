/* Exercise gestures, destructive confirmations, and partial deletion retries in the mobile renderer. */
const assert = require('node:assert/strict');
const { chromium, expect } = require('@playwright/test');

async function longPress(page, locator) {
  await locator.hover();
  const box = await locator.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [320, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 844 } });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
      const today = new Date().toISOString().slice(0, 10);
      let tasks = ['One', 'Two'].map((name, i) => ({ id: 't' + i, name, status: 'pending', priority: 'medium', dueDate: null }));
      let dates = ['Birthday', 'Anniversary'].map((name, i) => ({ id: 'a' + i, name, date: today, description: null }));
      let collections = [{ id: 'personal', name: 'Personal', type: 'regular' }, { id: 'work', name: 'Work', type: 'regular' }];
      let routines = ['Walk', 'Water'].map((name, i) => ({ id: 'r' + i, name, notes: null, version: 1, completedCount: 0, nextDate: today,
        rule: { startDate: today, endDate: '9998-12-31', frequency: 'daily', interval: 1, slots: [{ day: 0, times: [''] }], timeZone: 'UTC', skipBehavior: 'missed', totalOccurrences: null } }));
      let failTwo = true;
      const deleted = [];
      const mutations = [];
      await page.route('**/api/**', route => {
        const request = route.request();
        const url = new URL(request.url());
        const p = url.pathname;
        if (request.method() === 'DELETE') {
          if (p === '/api/tasks/t1' && failTwo) { failTwo = false; return route.fulfill({ status: 500, json: { message: 'Try again later' } }); }
          deleted.push(p);
          const id = p.split('/').at(-1);
          tasks = tasks.filter(item => item.id !== id);
          dates = dates.filter(item => item.id !== id);
          routines = routines.filter(item => item.id !== id);
          collections = collections.filter(item => item.id !== id);
          return route.fulfill({ json: { success: true } });
        }
        if (request.method() === 'PATCH' || request.method() === 'PUT') mutations.push(p);
        const json = p.endsWith('/login') ? { token: 'test' }
          : p.endsWith('/me') ? { user: { id: 'user', name: 'Test', email: 'test@example.com' } }
            : p === '/api/lists' ? { lists: [...collections.map(item => ({ ...item, tasks })), { id: 'specials', name: 'Specials', type: 'anniversary', tasks: [], anniversaries: dates }, { id: 'routine', name: 'Routine', type: 'routine', tasks: [] }] }
              : p.endsWith('/preview') ? { today, occurrences: [] }
                : { routines, occurrences: routines.map(item => ({ routineId: item.id, date: today, time: '', status: 'pending', recorded: false, skipBehavior: 'missed' })), nextCursor: null };
        return route.fulfill({ json });
      });
      await page.goto('http://localhost:8081', { timeout: 120000 });
      await page.getByLabel('Email address', { exact: true }).fill('test@example.com');
      await page.getByLabel('Password', { exact: true }).fill('password');
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      const entry = name => page.getByRole('button', { name, exact: true });
      const checked = name => page.getByRole('checkbox', { name, exact: true });
      const nav = async name => { await entry('Open navigation').click(); await entry(name).click(); };
      const checkHeader = async label => {
        const icon = await entry(label).boundingBox();
        const close = await entry('Close dialog').last().boundingBox();
        assert.equal(icon.y, close.y);
        assert.ok(icon.x + icon.width <= close.x);
        assert.equal(await page.getByText(label, { exact: true }).count(), 0);
      };
      await entry('One').click();
      await expect(page.getByLabel('Task name')).toHaveValue('One');
      const priorityBox = await entry('Priority').boundingBox();
      const statusBox = await entry('Status').boundingBox();
      assert.equal(priorityBox.y, statusBox.y);
      assert.ok(priorityBox.x + priorityBox.width < statusBox.x);
      await page.screenshot({ path: `artifacts/task-editor-${width}.png` });
      await checkHeader('Delete task');
      await entry('Delete task').click();
      await entry('Cancel').last().click();
      assert.equal(deleted.length, 0);
      await entry('Cancel').click();
      await longPress(page, entry('One'));
      await expect(checked('One')).toBeChecked();
      await checked('Two').click();
      await expect(page.getByText('2 selected', { exact: true })).toBeVisible();
      await page.screenshot({ path: `artifacts/selection-tasks-${width}.png` });
      await entry('Delete').click();
      await entry('Delete').last().click();
      await page.getByText('Two: Try again later', { exact: true }).waitFor();
      assert.deepEqual(deleted, ['/api/tasks/t0']);
      await entry('Delete').last().click();
      await page.getByText('No tasks yet', { exact: true }).waitFor();
      assert.deepEqual(deleted, ['/api/tasks/t0', '/api/tasks/t1']);
      await nav('Specials');
      await entry('Birthday').click();
      await expect(page.getByLabel('Event name')).toHaveValue('Birthday');
      const trash = entry('Delete special date');
      const close = entry('Close dialog').last();
      const trashBox = await trash.boundingBox();
      const closeBox = await close.boundingBox();
      assert.equal(trashBox.y, closeBox.y);
      assert.ok(trashBox.x + trashBox.width <= closeBox.x);
      assert.equal(await page.getByText('Delete special date', { exact: true }).count(), 0);
      await page.screenshot({ path: `artifacts/special-date-header-${width}.png` });
      await trash.click();
      await page.getByText(/Birthday will be permanently deleted/).waitFor();
      await entry('Cancel').last().click();
      await page.getByText(/Birthday will be permanently deleted/).waitFor({ state: 'hidden' });
      await entry('Cancel').click();
      await page.getByLabel('Event name').waitFor({ state: 'hidden' });
      await longPress(page, entry('Birthday'));
      await checked('Anniversary').click();
      await entry('Delete').click(); await entry('Delete').last().click();
      await page.getByText('No special dates yet', { exact: true }).waitFor();
      await nav('Routine');
      await entry('Walk').click();
      await expect(page.getByLabel('Routine name')).toHaveValue('Walk');
      await checkHeader('Delete routine');
      await page.screenshot({ path: `artifacts/routine-header-${width}.png` });
      await entry('Delete routine').click();
      await page.getByText(/entire schedule and completion history/).waitFor();
      await entry('Cancel').last().click(); await entry('Cancel').click();
      await entry('Complete').first().click();
      assert.equal(mutations.at(-1), '/api/routines/r0');
      assert.equal(await page.getByLabel('Routine name').count(), 0);
      await page.getByRole('tab', { name: 'Schedules', exact: true }).click();
      await longPress(page, entry('Walk'));
      await checked('Water').click();
      await page.screenshot({ path: `artifacts/selection-routines-${width}.png` });
      await entry('Delete').click(); await entry('Delete').last().click();
      await page.getByText('No routines yet', { exact: true }).waitFor();
      await entry('Open navigation').click();
      await entry('Options for Work').click();
      await entry('Rename').click();
      await expect(page.getByLabel('Collection name')).toHaveValue('Work');
      await checkHeader('Delete collection');
      await entry('Cancel').click();
      await page.getByLabel('Collection name').waitFor({ state: 'hidden' });
      await entry('Open navigation').click();
      await longPress(page, entry('Personal'));
      await entry('Work').click();
      await page.getByText('2 selected', { exact: true }).waitFor();
      await page.screenshot({ path: `artifacts/selection-collections-${width}.png` });
      await entry('Delete').click();
      await page.getByText(/All tasks in these collections/).waitFor();
      await entry('Delete').last().click();
      await expect(entry('Personal')).toHaveCount(0);
      assert.equal(deleted.length, 8);
      const expectedNetworkError = 'Failed to load resource: the server responded with a status of 500 (Internal Server Error)';
      assert.equal(errors.filter(error => error === expectedNetworkError).length, 1);
      assert.deepEqual(errors.filter(error => error !== expectedNetworkError), []);
      console.log(`Passed ${width}px: tap edit, long-press multi-select, cancellation, partial failure retry, nested action isolation, and all deletion kinds.`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
