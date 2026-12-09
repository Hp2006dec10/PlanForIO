/* Check continuous drawer dragging and distance-based settling with touch input. */
const assert = require('node:assert/strict');
const { chromium, expect } = require('@playwright/test');
const { mkdirSync } = require('node:fs');

(async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [320, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: true });
      const touch = await page.context().newCDPSession(page);
      await page.route('**/api/**', async route => {
        const path = new URL(route.request().url()).pathname;
        const body = path.endsWith('/login') ? { token: 'preview' } : path.endsWith('/me') ? { user: { id: 'owner', name: 'Preview', email: 'preview@example.invalid' } }
          : path === '/api/lists' ? { lists: [{ id: 'personal', name: 'Personal', type: 'regular', tasks: [] }] } : { success: true, tasks: [], reminders: [] };
        await route.fulfill({ headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json' }, body: JSON.stringify(body) });
      });
      const button = name => page.getByRole('button', { name, exact: true });
      await page.goto(process.env.MOBILE_PREVIEW_URL || 'http://localhost:8093', { timeout: 120000 });
      await page.getByLabel('Email address', { exact: true }).fill('preview@example.invalid', { timeout: 60000 });
      await page.getByLabel('Password', { exact: true }).fill('Password123');
      await button('Sign in').click();
      await button('Open navigation').click();
      const drawer = page.getByTestId('sidebar-drawer');
      await drawer.waitFor();
      const box = await drawer.boundingBox();
      async function drag(fraction, reverse = false) {
        const start = box.width - 15, y = 500;
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: start, y }] });
        for (let step = 1; step <= 12; step++) {
          await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start - box.width * fraction * step / 12, y }] });
          await page.waitForTimeout(20);
        }
        await page.waitForTimeout(150);
        await expect.poll(async () => (await drawer.boundingBox()).x).toBeLessThan(-box.width * fraction * 0.6);
        const opacity = await page.getByTestId('sidebar-backdrop').evaluate(element => Number(getComputedStyle(element).opacity));
        assert(opacity < 1 && opacity > 0, 'Backdrop must fade while drawer is dragged');
        mkdirSync('artifacts', { recursive: true });
        await page.screenshot({ path: `artifacts/drawer-drag-${width}.png` });
        if (reverse) {
          await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start - box.width * 0.1, y }] });
          await page.waitForTimeout(150);
        }
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
      await drag(0.25);
      await expect.poll(async () => Math.abs((await drawer.boundingBox()).x)).toBeLessThan(1);
      await drag(0.7, true);
      await expect.poll(async () => Math.abs((await drawer.boundingBox()).x)).toBeLessThan(1);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 180, y: 500 }] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 175, y: 380 }] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect(drawer).toBeVisible();
      await drag(0.75);
      await expect(drawer).toHaveCount(0);
      await button('Open navigation').click();
      await expect.poll(async () => Math.abs((await drawer.boundingBox()).x)).toBeLessThan(1);
      await page.getByTestId('sidebar-dismiss').click({ position: { x: width - box.width - 5, y: 500 } });
      await expect(drawer).toHaveCount(0);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
