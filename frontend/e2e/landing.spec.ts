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

test('feeding shows no toast and brings a gold companion', async ({ page }) => {
  await open(page);
  await restAfterHero(page);
  await page.evaluate(() => (window as any).__pond.feed(12));
  await page.waitForTimeout(300);
  await expect(page.locator('.pond-note')).toHaveCount(0);
  const gold = await page.evaluate(() => (window as any).__pond.fish.filter((f: any) => f.gold).length);
  expect(gold).toBe(1);
});

test('profe inflates where he is and floats when you stop', async ({ page }) => {
  await open(page);
  await restAfterHero(page);
  await expect(page.locator('html')).toHaveAttribute('data-profe', 'float', { timeout: 2500 });
  expect(await page.locator('.profe-say').count()).toBe(0);
});

test('profe deflates where the head is when you scroll', async ({ page }) => {
  await open(page);
  await restAfterHero(page);
  await expect(page.locator('html')).toHaveAttribute('data-profe', 'float', { timeout: 2500 });
  await page.waitForTimeout(1500);
  const head = await page.evaluate(() => (window as any).__pond.profe);
  await page.mouse.wheel(0, 150);
  await expect(page.locator('html')).toHaveAttribute('data-profe', /deflate|koi/, { timeout: 500 });
  await expect(page.locator('html')).toHaveAttribute('data-profe', 'koi', { timeout: 1000 });
  const koi = await page.evaluate(() => (window as any).__pond.profe);
  expect(Math.hypot(koi.x - (head.x + head.w / 2), koi.y - (head.y + head.h / 2))).toBeLessThan(160);
});

test('head never overlaps a button', async ({ page }) => {
  // The finale is already played, so the closing band only shows the profe.
  await page.addInitScript(() => sessionStorage.setItem('studere-final', 'whale'));
  for (const vp of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(vp);
    await open(page);
    await page.mouse.move(5, 5);
    for (const sel of ['#precio .plan', 'section.close']) {
      await page.evaluate((s) => { const el = document.querySelector(s)!; scrollTo({ top: scrollY + el.getBoundingClientRect().top - 100, behavior: 'instant' }); }, sel);
      await expect(page.locator('html')).toHaveAttribute('data-profe', 'float', { timeout: 3000 });
      await page.waitForTimeout(1500);
      const bad = await page.evaluate(() => {
        const p = (window as any).__pond.profe;
        return [...document.querySelectorAll('a.btn, button, .btn')].some((b) => {
          const r = b.getBoundingClientRect();
          return r.width && r.bottom > 0 && r.top < innerHeight && p.x < r.right && p.x + p.w > r.left && p.y < r.bottom && p.y + p.h > r.top;
        });
      });
      expect(bad, `${vp.width}px ${sel}`).toBe(false);
    }
  }
});

/** Letters of the typed line that are showing so far. */
const shown = (page: Page) => page.evaluate(() => [...document.querySelectorAll('.profe-line .typed i')]
  .filter((i) => getComputedStyle(i).visibility === 'visible').map((i) => i.textContent).join(''));

test('the line types itself and completes on click', async ({ page }) => {
  await open(page);
  await restAfterHero(page);
  await expect(page.locator('.profe-line .typed')).toBeVisible({ timeout: 4000 });
  const full = (await page.locator('.profe-line .sr-only').textContent())!.trim();
  expect(full.length).toBeGreaterThan(0);
  expect((await shown(page)).length).toBeLessThan(full.length);
  await page.locator('.profe-line .typed').click();
  expect(await shown(page)).toBe(full);
});

test('scrolling mid-line clears it', async ({ page }) => {
  await open(page);
  await restAfterHero(page);
  await expect(page.locator('.profe-line .typed')).toBeVisible({ timeout: 4000 });
  await page.mouse.wheel(0, 150);
  await expect(page.locator('.profe-line')).toBeHidden({ timeout: 400 });
  const n = (await shown(page)).length;
  await page.waitForTimeout(1000);
  expect((await shown(page)).length).toBe(n);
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

  test('no Salir button in the tour', async ({ page }) => {
    await open(page);
    await fastScroll(page);
    await page.getByRole('button', { name: 'Mostrame' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-tour', 'on');
    await expect(page.locator('.profe-line')).toBeVisible({ timeout: 6000 });
    await expect(page.getByRole('button', { name: 'Salir' })).toHaveCount(0);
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

/** Past the hero, then straight to the closing band. */
async function toClose(page: Page) {
  await page.mouse.move(700, 300);
  for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(60); }
  await page.evaluate(() => {
    const c = document.querySelector('section.close')!;
    scrollTo({ top: scrollY + c.getBoundingClientRect().top - 120, behavior: 'instant' });
  });
}

test.describe('pause switch', () => {
  test('pausing stops the hero, the koi and is remembered', async ({ page }) => {
    await open(page);
    const btn = page.getByRole('button', { name: 'Pausar animaciones' });
    await expect(btn).toBeVisible();
    await btn.click();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'paused');
    const f0 = await page.evaluate(() => (window as any).__hero.frames);
    const demo0 = await page.locator('#hero .hero-frame').textContent();
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => (window as any).__hero.frames)).toBe(f0);
    expect(await page.locator('#hero .hero-frame').textContent()).toBe(demo0);
    await restAfterHero(page);
    expect(await page.evaluate(() => (window as any).__pond.running)).toBe(false);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'paused');
    await expect(page.getByRole('button', { name: 'Reanudar animaciones' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('pausing ends the finale and the tour', async ({ page }) => {
    await open(page);
    await toClose(page);
    await expect(page.locator('html')).toHaveAttribute('data-finale', /word|whale/, { timeout: 6000 });
    await page.getByRole('button', { name: 'Pausar animaciones' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-finale', 'done');
  });
});

test.describe('finale', () => {

  test('pickFinale order', async ({ page }) => {
    await open(page);
    const order = await page.evaluate(() => {
      const p = (window as any).__pond, f = p.flags, out: string[] = [];
      const set = (o: any) => { Object.assign(f, { mate: false, deckDone: false, eaten: 0, scares: 0, tourTaken: false }, o); out.push(p.pickFinale()); };
      set({}); set({ tourTaken: true }); set({ tourTaken: true, scares: 8 }); set({ scares: 8, eaten: 7 });
      set({ eaten: 7, deckDone: true }); set({ deckDone: true, mate: true });
      return out;
    });
    expect(order).toEqual(['whale', 'ride', 'sharks', 'gold', 'deck', 'mate']);
  });

  test('the whale eats Studere', async ({ page }) => {
    await open(page);
    await toClose(page);
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-finale', 'word', { timeout: 6000 });
    await expect(html).toHaveAttribute('data-finale-kind', 'whale');
    await expect(html).toHaveAttribute('data-finale', 'whale', { timeout: 6000 });
    await expect(html).toHaveAttribute('data-finale', 'done', { timeout: 12000 });
  });

  test('the CTA stays clickable', async ({ page }) => {
    await open(page);
    await toClose(page);
    await expect(page.locator('html')).toHaveAttribute('data-finale', 'whale', { timeout: 10000 });
    const hit = await page.evaluate(() => {
      const a = document.querySelector('section.close .btn') as HTMLElement, b = a.getBoundingClientRect();
      const el = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return !!el && (el === a || a.contains(el));
    });
    expect(hit).toBe(true);
  });

  test('typing mate gives the mate finale', async ({ page }) => {
    await open(page);
    await page.keyboard.type('mate');
    await toClose(page);
    await expect(page.locator('html')).toHaveAttribute('data-finale-kind', 'mate', { timeout: 6000 });
  });
});
