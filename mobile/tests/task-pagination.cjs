/* eslint-disable @typescript-eslint/no-require-imports -- Exercise both dashboard entry points against a local backend. */
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { join } = require('node:path');
const { chromium, expect } = require('@playwright/test');
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const bcrypt = require('bcryptjs');

const database = new URL(process.env.DATABASE_URL);
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(database.hostname), 'Use an isolated local database.');
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: database.href }) });
const backend = process.env.TEST_WEB_URL ?? 'http://localhost:3000';
const mobile = process.env.TEST_MOBILE_URL ?? 'http://localhost:8081';
const userId = randomUUID();
const listId = randomUUID();
const otherId = randomUUID();
const email = 'pagination-' + userId + '@example.invalid';
const password = randomUUID() + '9';

function taskResponse(response, cursor = false) {
  const url = new URL(response.url());
  return url.pathname === '/api/tasks' && response.request().method() === 'GET'
    && url.searchParams.has('cursor') === cursor;
}

async function run() {
  let browser;
  try {
    await prisma.user.create({ data: {
      id: userId, name: 'Pagination Check', email, password: await bcrypt.hash(password, 10), isVerified: true,
      lists: { create: [
        { id: listId, name: 'Large collection', createdAt: new Date('2025-01-01') },
        { id: otherId, name: 'Other collection', createdAt: new Date('2025-01-02') },
      ] },
    } });
    await prisma.task.createMany({ data: Array.from({ length: 1000 }, (_, i) => ({
      userId, listId, name: i === 0 ? 'Old task with 100% coverage' : 'Task ' + String(i).padStart(4, '0'),
      createdAt: new Date(Date.UTC(2025, 0, 1, 0, Math.floor(i / 4))),
      status: i % 4 === 0 ? 'completed' : 'pending',
      priority: ['high', 'low', 'medium'][i % 3],
      dueDate: i % 2 ? new Date(Date.UTC(2026, 0, 1 + i % 3)) : null,
    })) });
    const login = await fetch(backend + '/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-planforio-client': 'native' },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(login.status, 200);
    const { token } = await login.json();
    const headers = { Authorization: 'Bearer ' + token, 'x-planforio-client': 'native' };
    const get = async (path, expectedStatus = 200) => {
      const response = await fetch(backend + path, { headers });
      const body = await response.json();
      assert.equal(response.status, expectedStatus, JSON.stringify(body));
      return body;
    };

    const summaries = await get('/api/lists?summary=1');
    const summary = summaries.lists.find(list => list.id === listId);
    assert.equal(summary.taskCounts.total, 1000);
    assert.equal(summary.taskCounts.completed, 250);
    assert.ok(summaries.lists.every(list => !('tasks' in list)));
    assert.equal((await get('/api/lists')).lists.find(list => list.id === listId).tasks.length, 1000);
    const path = '/api/tasks?listId=' + listId;
    const ids = new Set();
    let cursor;
    do {
      const page = await get(path + (cursor ? '&cursor=' + cursor : ''));
      assert.equal(page.tasks.length, 50);
      for (const task of page.tasks) ids.add(task.id);
      cursor = page.nextCursor;
    } while (cursor && ids.size < 1000);
    assert.equal(ids.size, 1000);
    assert.equal(cursor, null);
    const search = await get(path + '&search=' + encodeURIComponent('100% COVERAGE') + '&status=completed&priority=high');
    assert.deepEqual(search.tasks.map(task => task.name), ['Old task with 100% coverage']);
    await get(path + '&cursor=invalid', 400);
    await get('/api/tasks?listId=' + randomUUID(), 404);

    for (const sort of ['dueDate', 'priority', 'name']) {
      for (const order of ['asc', 'desc']) {
        const sortedPath = path + '&sort=' + sort + '&order=' + order;
        const first = await get(sortedPath + '&limit=2');
        // The first two cursor pages should agree with an unbroken page in every sort order.
        const second = await get(sortedPath + '&limit=2&cursor=' + first.nextCursor);
        const combined = await get(sortedPath + '&limit=4');
        assert.deepEqual([...first.tasks, ...second.tasks], combined.tasks);
        if (sort === 'dueDate') assert.ok(combined.tasks.every(task => task.dueDate));
      }
    }
    const dated = await get(path + '&sort=dueDate&status=completed&limit=10');
    assert.ok(dated.tasks.every(task => task.dueDate === null));
    const undatedNext = await get(path + '&sort=dueDate&status=completed&limit=10&cursor=' + dated.nextCursor);
    assert.ok(undatedNext.tasks.every(task => !dated.tasks.some(previous => previous.id === task.id)));
    console.log('Verified all 1,000 task IDs, counts, filters, and sorted cursors.');

    browser = await chromium.launch();
    const webContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await webContext.addCookies([{ name: 'session', value: token, url: backend }]);
    const webPage = await webContext.newPage();
    const webFirst = webPage.waitForResponse(response => taskResponse(response), { timeout: 60000 });
    await webPage.goto(backend + '/dashboard');
    assert.equal((await (await webFirst).json()).tasks.length, 50);
    await expect(webPage.getByRole('list', { name: 'Tasks' }).getByRole('listitem')).toHaveCount(50);
    const webNext = webPage.waitForResponse(response => taskResponse(response, true));
    await webPage.locator('main').evaluate(element => { element.scrollTop = element.scrollHeight; });
    assert.equal((await (await webNext).json()).tasks.length, 50);
    await expect(webPage.getByRole('list', { name: 'Tasks' }).getByRole('listitem')).toHaveCount(100);
    await expect(webPage.getByRole('button', { name: 'Load more' })).toHaveCount(0);
    const screenshots = process.env.TEST_SCREENSHOT_DIR;
    await webPage.locator('main').evaluate(element => { element.scrollTop = 0; });
    if (screenshots) await webPage.screenshot({ path: join(screenshots, 'web-390.png') });
    await webPage.setViewportSize({ width: 1440, height: 900 });
    if (screenshots) await webPage.screenshot({ path: join(screenshots, 'web-1440.png') });
    assert.equal(await webPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    await webPage.getByLabel('Search tasks', { exact: true }).filter({ visible: true }).fill('100% coverage');
    await expect(webPage.getByRole('list', { name: 'Tasks' }).getByRole('listitem')).toHaveCount(1);
    await expect(webPage.getByText('Old task with 100% coverage')).toBeVisible();
    const otherPage = webPage.waitForResponse(response => taskResponse(response)
      && new URL(response.url()).searchParams.get('listId') === otherId);
    await webPage.getByText('Other collection', { exact: true }).click();
    assert.deepEqual((await (await otherPage).json()).tasks, []);
    await webContext.close();

    const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await mobileContext.route('**/api/**', async route => {
      const request = route.request();
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      const url = new URL(request.url());
      const response = await fetch(backend + url.pathname + url.search, { method: request.method(), headers: request.headers(), body: request.postData() ?? undefined });
      await route.fulfill({ status: response.status, headers: { ...cors, 'content-type': 'application/json' }, body: await response.text() });
    });
    const mobilePage = await mobileContext.newPage();
    await mobilePage.goto(mobile);
    await mobilePage.getByLabel('Email address', { exact: true }).fill(email, { timeout: 60000 });
    await mobilePage.getByLabel('Password', { exact: true }).fill(password);
    const mobileFirst = mobilePage.waitForResponse(response => taskResponse(response), { timeout: 60000 });
    await mobilePage.getByRole('button', { name: 'Sign in', exact: true }).click();
    assert.equal((await (await mobileFirst).json()).tasks.length, 50);
    await expect(mobilePage.getByText('1000 tasks · 250 done')).toBeVisible();
    const mobileRows = mobilePage.getByRole('checkbox', { name: /^Mark Task / });
    await mobileRows.first().waitFor();
    assert.ok(await mobileRows.count() < 50, 'Mobile should render a window of the first 50 rows.');
    if (screenshots) await mobilePage.screenshot({ path: join(screenshots, 'mobile-390.png') });
    await mobilePage.getByRole('checkbox', { name: 'Mark Task 0999 complete', exact: true }).click();
    await expect(mobilePage.getByText('1000 tasks · 251 done')).toBeVisible();
    let mobileNext;
    mobilePage.on('response', response => { if (taskResponse(response, true)) mobileNext ??= response; });
    await mobilePage.mouse.move(190, 650);
    await expect.poll(async () => {
      if (!mobileNext) await mobilePage.mouse.wheel(0, 750);
      return mobileNext?.status();
    }, { timeout: 15000 }).toBe(200);
    const secondMobilePage = await mobileNext.json();
    assert.equal(secondMobilePage.tasks.length, 50);
    const nextNames = new Set(secondMobilePage.tasks.map(task => task.name));
    await expect.poll(async () => {
      const visible = await mobilePage.getByText(/^Task \d{4}$/).allTextContents();
      if (visible.some(name => nextNames.has(name))) return true;
      await mobilePage.mouse.wheel(0, 400);
      return false;
    }).toBe(true);
    await expect(mobilePage.getByRole('button', { name: 'Load more' })).toHaveCount(0);
    console.log('Verified scrolling loads the next task page on web and the Expo preview.');
  } finally {
    await browser?.close();
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
