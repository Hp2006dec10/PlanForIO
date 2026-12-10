/* Check mobile routine row placement, repeated tab swipes, and date pagination. */
const assert = require('node:assert/strict');
const { chromium, expect } = require('@playwright/test');
const { mkdirSync } = require('node:fs');

(async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [320, 390, 768]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: true });
      const touch = await page.context().newCDPSession(page);
      const routine = { id: 'walk', name: 'Evening walk', notes: null, version: 1, completedCount: 0, nextDate: '2026-12-09',
        rule: { startDate: '2026-12-01', endDate: '9998-12-31', frequency: 'daily', interval: 1, slots: [{ day: 0, times: ['18:00'] }], timeZone: 'UTC', skipBehavior: 'missed', totalOccurrences: null } };
      const mutations = [];
      const migrations = [];
      const requests = [];
      await page.addInitScript(() => localStorage.setItem('routine-delays-owner', JSON.stringify({
        'walk/2026-12-09/18:00': { at: '2026-12-09T18:30:00.000Z' },
      })));
      await page.route('**/api/**', async route => {
        const request = route.request(), url = new URL(request.url()), path = url.pathname;
        let body = { success: true };
        if (path.endsWith('/login')) body.token = 'preview';
        else if (path.endsWith('/me')) body.user = { id: 'owner', name: 'Preview', email: 'preview@example.invalid' };
        else if (path === '/api/lists') body.lists = [{ id: 'routine', name: 'Routine', type: 'routine', tasks: [] }];
        else if (path === '/api/routines') {
          const view = url.searchParams.get('view'); requests.push(url);
          // Return an older server's larger page to exercise the mobile limit.
          const dates = view === 'upcoming' ? ['10', '11', '12', '13', '14'] : view === 'history' ? ['08', '07', '06', '05', '04'] : ['09'];
          body = { routines: [routine], occurrences: dates.flatMap(day => (view === 'today' ? ['18:00', '19:00'] : ['18:00']).map(time => ({ routineId: 'walk', date: '2026-12-' + day, time, status: 'pending', recorded: false, canUndo: false }))), nextCursor: null };
        } else if (request.method() === 'PATCH') mutations.push(request.postDataJSON());
        else if (request.method() === 'POST' && path.startsWith('/api/routines/')) migrations.push(request.postDataJSON());
        await route.fulfill({ headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json' }, body: JSON.stringify(body) });
      });
      const button = name => page.getByRole('button', { name, exact: true });
      await page.clock.setFixedTime(new Date('2026-12-09T17:00:00Z'));
      await page.goto(process.env.MOBILE_PREVIEW_URL || 'http://localhost:8087', { timeout: 120000 });
      await page.getByLabel('Email address', { exact: true }).fill('preview@example.invalid', { timeout: 60000 });
      await page.getByLabel('Password', { exact: true }).fill('Password123');
      await button('Sign in').click();
      if (width < 768) await button('Open navigation').click();
      await button('Routine').click();
      const complete = page.getByRole('checkbox', { name: 'Mark Evening walk complete' }).first();
      await complete.waitFor();
      await expect.poll(() => migrations.length).toBe(1);
      assert.deepEqual(migrations[0], { date: '2026-12-09', time: '18:00', targetAt: '2026-12-09T18:30:00.000Z' });
      assert.equal(await page.evaluate(() => localStorage.getItem('routine-delays-owner')), '{}');
      mkdirSync('artifacts', { recursive: true });
      await page.getByTestId('routine-page-today').getByRole('button', { name: 'Evening walk', exact: true }).first().click();
      await expect(page.getByText('Routine iteration', { exact: true })).toBeVisible();
      await expect(button('Edit routine')).toBeVisible();
      await page.screenshot({ path: `artifacts/routine-iteration-${width}.png`, fullPage: true });
      await button('Close dialog').last().click();
      await page.screenshot({ path: `artifacts/routine-${width}.png`, fullPage: true });
      const names = page.getByTestId('routine-page-today').getByText('Evening walk', { exact: true });
      const control = await complete.boundingBox(), name = await names.first().boundingBox(), skip = await button('Skip').first().boundingBox();
      const separator = await names.nth(1).evaluate(element => {
        for (let row = element.parentElement; row; row = row.parentElement) {
          if (getComputedStyle(row).borderTopWidth === '1px') { const box = row.getBoundingClientRect(); return { left: box.left, right: box.right }; }
        }
        return null;
      });
      assert(separator && separator.left < skip.x && separator.right > skip.x + skip.width, 'Separator must span beneath the Skip column');
      assert(control.x < name.x, 'Completion control must precede the name');
      assert(skip.x > name.x && Math.abs(skip.y - control.y) < 8, 'Skip must be inline on the right');
      await complete.click();
      await expect.poll(() => mutations.length).toBe(1);
      assert.equal(mutations[0].status, 'completed');
      assert.equal(await page.getByLabel('Routine name', { exact: true }).count(), 0, 'Completion must not open editor');
      async function swipe(direction, target, fraction = 0.7) {
        const box = await page.getByRole('tab', { name: 'Today', exact: true }).boundingBox();
        const pane = await page.getByTestId('routine-page-today').boundingBox();
        const indicator = await page.getByTestId('routine-tab-indicator').boundingBox();
        const start = direction === 'left' ? width - 25 : box.x + 10;
        const y = box.y + box.height + 70;
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: start, y }] });
        for (let step = 1; step <= 12; step++) {
          await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start + (direction === 'left' ? -1 : 1) * pane.width * fraction * step / 12, y }] });
          await page.waitForTimeout(20);
        }
        await page.waitForTimeout(150);
        if (direction === 'left' && target === 'Upcoming' && fraction > 0.5) {
          const dragged = await page.getByTestId('routine-page-today').boundingBox();
          assert(dragged.x < pane.x - pane.width * 0.3, 'Page must follow the finger before release');
          const movedIndicator = await page.getByTestId('routine-tab-indicator').boundingBox();
          assert(movedIndicator.x > indicator.x + 10, 'Tab indicator must move before releasing the drag');
          const expectedMovement = (pane.x - dragged.x) * indicator.width / pane.width;
          assert(Math.abs(movedIndicator.x - indicator.x - expectedMovement) < 3, 'Indicator must track page drag progress');
          await page.screenshot({ path: `artifacts/routine-drag-${width}.png`, fullPage: true });
        }
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await expect(page.getByRole('tab', { name: target, exact: true })).toHaveAttribute('aria-selected', 'true');
        await expect.poll(async () => Math.abs((await page.getByTestId('routine-page-' + target.toLowerCase()).boundingBox()).x - (box.x - 16))).toBeLessThan(2);
      }
      await swipe('left', 'Today', 0.2);
      await swipe('left', 'Upcoming');
      await expect(page.getByTestId('routine-page-upcoming').getByText('Evening walk', { exact: true })).toHaveCount(3);
      const upcoming = page.getByTestId('routine-page-upcoming');
      await upcoming.getByRole('button', { name: 'Search & filters' }).click();
      await button('Group by').click();
      await page.getByRole('radio', { name: 'Routine', exact: true }).click();
      await button('Apply').click();
      const nested = upcoming.getByRole('button', { name: /^Activities for Evening walk on / }).first();
      await expect(nested).toHaveAttribute('aria-expanded', 'true');
      await nested.click();
      await expect(nested).toHaveAttribute('aria-expanded', 'false');
      await expect(upcoming.getByText('Evening walk', { exact: true })).toHaveCount(5);
      await nested.click();
      await expect(upcoming.getByText('Evening walk', { exact: true })).toHaveCount(6);
      await page.screenshot({ path: `artifacts/routine-grouped-${width}.png`, fullPage: true });
      await upcoming.getByRole('button', { name: 'Search & filters' }).click();
      await button('Group by').click();
      await page.getByRole('radio', { name: 'None', exact: true }).click();
      await button('Apply').click();
      const upcomingDate = page.getByTestId('routine-page-upcoming').getByRole('button', { name: /^Activities for / }).first();
      await expect(upcomingDate).toHaveAttribute('aria-expanded', 'true');
      await upcomingDate.click();
      await expect(upcomingDate).toHaveAttribute('aria-expanded', 'false');
      await expect(page.getByTestId('routine-page-upcoming').getByText('Evening walk', { exact: true })).toHaveCount(2);
      await page.screenshot({ path: `artifacts/routine-collapsed-${width}.png`, fullPage: true });
      await upcomingDate.click();
      await expect(page.getByTestId('routine-page-upcoming').getByText('Evening walk', { exact: true })).toHaveCount(3);
      assert.equal(requests.find(url => url.searchParams.get('view') === 'upcoming').searchParams.get('days'), '3');
      await swipe('left', 'History');
      await expect(page.getByTestId('routine-page-history').getByText('Evening walk', { exact: true })).toHaveCount(3);
      const historyDate = page.getByTestId('routine-page-history').getByRole('button', { name: /^Activities for / }).first();
      await expect(historyDate).toHaveAttribute('aria-expanded', 'true');
      await historyDate.click();
      await expect(historyDate).toHaveAttribute('aria-expanded', 'false');
      await expect(page.getByTestId('routine-page-history').getByText('Evening walk', { exact: true })).toHaveCount(2);
      await historyDate.click();
      await expect(page.getByTestId('routine-page-history').getByText('Evening walk', { exact: true })).toHaveCount(3);
      await swipe('left', 'Schedules');
      const schedules = page.getByTestId('routine-page-schedules');
      await schedules.getByRole('button', { name: 'Search & filters' }).click();
      await button('Group by').click();
      await page.getByRole('radio', { name: 'Frequency', exact: true }).click();
      await button('Apply').click();
      const frequency = schedules.getByRole('button', { name: 'daily routines' });
      await expect(frequency).toHaveAttribute('aria-expanded', 'true');
      await frequency.click();
      await expect(schedules.getByText('Evening walk', { exact: true })).toHaveCount(0);
      await frequency.click();
      await swipe('right', 'History');
      await swipe('right', 'Upcoming');
      await swipe('right', 'Today');
      await complete.waitFor();
      await page.waitForTimeout(180);
      await page.screenshot({ path: `artifacts/routine-${width}.png`, fullPage: true });
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
