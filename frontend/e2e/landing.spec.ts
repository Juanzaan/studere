import { test, expect, type Page } from '@playwright/test';

// The static landing: koi, el profe, the walkthrough and the finale.
// State is mirrored on <html> (data-profe, data-tour, data-finale) and on window.__pond.

const URL = '/landing.html';

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Resource 404s are left out: a plain static server lacks the routes Next serves (icons).
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text()); });
  await page.goto(URL);
  await page.evaluate(() => document.fonts.ready);
  return errors;
}

/** Scrolls past the hero with small wheel steps and rests 1.5 s. */
async function restAfterHero(page: Page) {
  await page.mouse.move(700, 450);
  for (let i = 0; i < 10; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(80); }
  await page.waitForTimeout(1500);
}

test('loads without errors', async ({ page }) => {
  const errors = await open(page);
  await restAfterHero(page);
  expect(errors).toEqual([]);
});

test('reduced motion shows no pond', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await restAfterHero(page);
  await expect(page.locator('#pond')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.dataset.profe)).toBeUndefined();
});

test('koi do not jump back on scroll', async ({ page }) => {
  await open(page);
  await restAfterHero(page);
  const before = await page.evaluate(() => (window as any).__pond.fish[0].y as number);
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(40);
  const after = await page.evaluate(() => (window as any).__pond.fish[0].y as number);
  expect(Math.abs(after - before)).toBeLessThan(12);
});
