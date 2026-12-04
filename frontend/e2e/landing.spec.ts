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

// fish[0] is el profe; fish[1] is an ordinary koi.
test('koi do not jump back on scroll', async ({ page }) => {
  await open(page);
  await restAfterHero(page);
  const before = await page.evaluate(() => (window as any).__pond.fish[1].y as number);
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(40);
  const after = await page.evaluate(() => (window as any).__pond.fish[1].y as number);
  expect(Math.abs(after - before)).toBeLessThan(12);
});

test('profe stands up when you stop', async ({ page }) => {
  await open(page);
  await restAfterHero(page);
  await expect(page.locator('html')).toHaveAttribute('data-profe', 'tutor', { timeout: 2500 });
  // The bubble exists from the start (opacity 0); "on" is when he has arrived and speaks.
  const say = page.locator('.profe-say.on');
  await expect(say).toBeVisible({ timeout: 4000 });
  expect((await say.textContent())?.trim().length).toBeGreaterThan(0);
});

test('profe swims when you scroll', async ({ page }) => {
  await open(page);
  await restAfterHero(page);
  await expect(page.locator('html')).toHaveAttribute('data-profe', 'tutor', { timeout: 2500 });
  for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 150); await page.waitForTimeout(60); }
  await expect(page.locator('html')).toHaveAttribute('data-profe', /koi|disassemble/, { timeout: 800 });
});

/** Past the hero, then a burst of fast wheel steps. */
async function fastScroll(page: Page) {
  await page.mouse.move(700, 450);
  for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(60); }
  await page.waitForTimeout(400);
  for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 1200); await page.waitForTimeout(50); }
}

test.describe('walkthrough', () => {
  test('fast scroll offers the tour', async ({ page }) => {
    await open(page);
    await fastScroll(page);
    await expect(page.locator('html')).toHaveAttribute('data-tour', 'offer', { timeout: 4000 });
    await expect(page.getByRole('button', { name: 'Mostrame' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'No, gracias' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mostrame' })).toBeFocused();
  });

  test('the offer never moves the page', async ({ page }) => {
    await open(page);
    await fastScroll(page);
    await expect(page.locator('html')).toHaveAttribute('data-tour', 'offer', { timeout: 4000 });
    const y = await page.evaluate(() => scrollY);
    await page.waitForTimeout(2000);
    expect(await page.evaluate(() => scrollY)).toBe(y);
  });

  test('No, gracias closes it for the visit', async ({ page }) => {
    await open(page);
    await fastScroll(page);
    await page.getByRole('button', { name: 'No, gracias' }).click();
    await expect(page.locator('html')).not.toHaveAttribute('data-tour', /.+/);
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await fastScroll(page);
    await page.waitForTimeout(2500);
    await expect(page.locator('html')).not.toHaveAttribute('data-tour', /.+/);
  });

  test('Mostrame runs the tour and Esc ends it', async ({ page }) => {
    await open(page);
    await fastScroll(page);
    await expect(page.locator('html')).toHaveAttribute('data-tour', 'offer', { timeout: 4000 });
    const start = await page.evaluate(() => scrollY);
    await page.getByRole('button', { name: 'Mostrame' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-tour', 'on');
    await expect.poll(() => page.evaluate(() => scrollY), { timeout: 3000 }).toBeLessThan(start - 200);
    await page.keyboard.press('Escape');
    await expect(page.locator('html')).not.toHaveAttribute('data-tour', /.+/);
  });
});
