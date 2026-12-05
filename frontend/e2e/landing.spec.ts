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

test('the top bar hides the hero scrolling under it', async ({ page }) => {
  // Paused, so the hero board and the koi hold still between the two shots.
  await page.addInitScript(() => localStorage.setItem('studere-motion', 'paused'));
  for (const vp of [{ width: 1920, height: 1024 }, { width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(vp);
    await open(page);
    await page.mouse.move(vp.width / 2, vp.height - 5);
    const h = await page.evaluate(() => document.getElementById('nav')!.offsetHeight - 2);
    const bar = () => page.screenshot({ clip: { x: 0, y: 0, width: vp.width, height: h } });
    const top = await bar();
    await page.evaluate(() => scrollTo({ top: 280, behavior: 'instant' }));
    await page.waitForTimeout(300);
    const over = await bar();
    // Same pixels at the top of the page and with the dark hero, its headline and its deck under the bar.
    const diff = await page.evaluate(async ([a, b]) => {
      const px = async (s: string) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode();
        const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d')!; x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
      const p = await px(a), q = await px(b); let n = 0;
      for (let k = 0; k < p.length; k += 4) if (Math.abs(p[k] - q[k]) + Math.abs(p[k + 1] - q[k + 1]) + Math.abs(p[k + 2] - q[k + 2]) > 6) n++;
      return n;
    }, [top.toString('base64'), over.toString('base64')]);
    expect(diff, `${vp.width}px`).toBe(0);
  }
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
  const at = () => page.evaluate(() => ({ y: (window as any).__pond.fish[1].y as number, t: performance.now() }));
  const before = await at();
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(40);
  const after = await at();
  // A jump back would be the whole 400 px. A swimming koi covers at most ~200 px/s, and a busy main thread
  // (el profe inflating right then) can stretch the 40 ms gap, so the bound follows the time that passed.
  expect(Math.abs(after.y - before.y)).toBeLessThan(Math.max(12, (after.t - before.t) * 0.2));
});

/** Samples the pond canvas opacity every 25 ms. */
async function opacities(page: Page, ms: number) {
  return page.evaluate((ms) => new Promise<number[]>((done) => {
    const cv = document.getElementById('pond')!, out: number[] = [], t0 = performance.now();
    (function tick() { out.push(+getComputedStyle(cv).opacity); performance.now() - t0 < ms ? setTimeout(tick, 25) : done(out); })();
  }), ms);
}

test('koi fade in past the hero and fade out back over it', async ({ page }) => {
  await open(page);
  await page.mouse.move(700, 450);
  // Down past the hero in one go: they fade in over ~0.3 s instead of popping.
  const sample = opacities(page, 700);
  await page.evaluate(() => scrollTo({ top: document.getElementById('hero')!.offsetHeight, behavior: 'instant' }));
  let o = await sample;
  expect(o.some((v) => v > 0.05 && v < 0.95), `in: ${o.join(',')}`).toBe(true);
  expect(o[o.length - 1]).toBe(1);
  // Back up over the hero: they fade out, then the pond stops.
  const back = opacities(page, 700);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  o = await back;
  expect(o.some((v) => v > 0.05 && v < 0.95), `out: ${o.join(',')}`).toBe(true);
  expect(o[o.length - 1]).toBe(0);
  await expect.poll(() => page.evaluate(() => (window as any).__pond.running)).toBe(false);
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

test('profe inflates and floats when you stop', async ({ page }) => {
  await open(page);
  await restAfterHero(page);
  await expect(page.locator('html')).toHaveAttribute('data-profe', 'float', { timeout: 4000 });
  expect(await page.locator('.profe-say').count()).toBe(0);
});

/** Largest distance a floating head moves within one stay (from inflate to the next deflate). */
async function maxGlide(page: Page, ms: number) {
  let max = 0, from: { x: number; y: number } | null = null;
  for (let t = 0; t < ms; t += 50) {
    const p = await page.evaluate(() => (window as any).__pond.profe);
    if (p.mode === 'float' && !p.hidden) { if (!from) from = p; max = Math.max(max, Math.hypot(p.x - from!.x, p.y - from!.y)); }
    else from = null;
    await page.waitForTimeout(50);
  }
  return max;
}

test('profe talks from where he is or swims there as a koi, never glides as a head', async ({ page }) => {
  for (const vp of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(vp);
    await open(page);
    await restAfterHero(page);
    // The cursor stays far away: the head only drifts aside for a cursor within 110 px.
    await page.mouse.move(vp.width - 5, 5);
    expect(await maxGlide(page, 4000), `${vp.width}px`).toBeLessThan(12);
  }
});

test('in the tour the head swims between stops instead of gliding', async ({ page }) => {
  await open(page);
  await fastScroll(page);
  await page.getByRole('button', { name: 'Mostrame' }).click();
  await page.mouse.move(1275, 5);
  expect(await maxGlide(page, 9000)).toBeLessThan(12);
  await expect(page.locator('html')).toHaveAttribute('data-tour', 'on');
});

test('profe deflates where the head is when you scroll', async ({ page }) => {
  await open(page);
  await restAfterHero(page);
  await expect(page.locator('html')).toHaveAttribute('data-profe', 'float', { timeout: 4000 });
  await page.waitForTimeout(1500);
  const head = await page.evaluate(() => (window as any).__pond.profe);
  await page.mouse.wheel(0, 150);
  await expect(page.locator('html')).toHaveAttribute('data-profe', /deflate|koi/, { timeout: 500 });
  await expect(page.locator('html')).toHaveAttribute('data-profe', 'koi', { timeout: 1000 });
  const koi = await page.evaluate(() => (window as any).__pond.profe);
  expect(Math.hypot(koi.x - (head.x + head.w / 2), koi.y - (head.y + head.h / 2))).toBeLessThan(160);
});

test('head never overlaps a button, a link or the price', async ({ page }) => {
  // The finale is already played, so the closing band only shows the profe.
  await page.addInitScript(() => sessionStorage.setItem('studere-final', 'whale'));
  for (const vp of [{ width: 1280, height: 800 }, { width: 390, height: 844 }, { width: 375, height: 740 }, { width: 768, height: 1024 }]) {
    await page.setViewportSize(vp);
    await open(page);
    await page.mouse.move(5, 5);
    for (const sel of ['#precio .plan', 'section.close']) {
      await page.evaluate((s) => { const el = document.querySelector(s)!; scrollTo({ top: scrollY + el.getBoundingClientRect().top - 100, behavior: 'instant' }); }, sel);
      // The scroll event lands a frame later: wait for the old head to go before waiting for the new one.
      await expect(page.locator('html')).not.toHaveAttribute('data-profe', 'float', { timeout: 1000 });
      // With no room where he is, he swims to the perch before inflating.
      await expect(page.locator('html')).toHaveAttribute('data-profe', 'float', { timeout: 5000 });
      await page.waitForTimeout(1500);
      const bad = await page.evaluate(() => {
        const p = (window as any).__pond.profe;
        // Line boxes, not the bounding box: a link wrapped over two lines has empty corners.
        return [...document.querySelectorAll('a, button, .btn, .amount, input')].some((b) => [...b.getClientRects()].some((r) =>
          r.width && r.bottom > 0 && r.top < innerHeight && p.x < r.right && p.x + p.w > r.left && p.y < r.bottom && p.y + p.h > r.top));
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
  const full = (await page.locator('#profeSaid').textContent())!.trim();
  expect(full.length).toBeGreaterThan(0);
  expect((await shown(page)).length).toBeLessThan(full.length);
  await page.locator('.profe-line .typed').click();
  expect(await shown(page)).toBe(full);
});

test('the line is announced through one live region that exists from the start', async ({ page }) => {
  await open(page);
  await expect(page.locator('#profeSaid')).toHaveAttribute('role', 'status');
  expect(await page.locator('.profe-line [role=status]').count()).toBe(0);
  await restAfterHero(page);
  await expect(page.locator('.profe-line .typed')).toBeVisible({ timeout: 4000 });
  expect((await page.locator('#profeSaid').textContent())!.trim().length).toBeGreaterThan(0);
});

test('on phones the head rests after its line', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await restAfterHero(page);
  await expect(page.locator('.profe-line .typed')).toBeVisible({ timeout: 4000 });
  await page.locator('.profe-line .typed').click();
  await expect(page.locator('html')).toHaveAttribute('data-profe', 'koi', { timeout: 8000 });
  await page.waitForTimeout(2000);
  await expect(page.locator('html')).toHaveAttribute('data-profe', 'koi');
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

test('a hidden line is no obstacle for the koi', async ({ page }) => {
  await open(page);
  await restAfterHero(page);
  await expect(page.locator('.profe-line .typed')).toBeVisible({ timeout: 4000 });
  await page.waitForTimeout(1100);
  // While he talks the line is text you read, so the koi go under it.
  expect(await page.evaluate(() => (window as any).__pond.clips.some((c: any) => c.line))).toBe(true);
  await page.locator('.profe-line .typed').click();
  await expect(page.locator('.profe-line')).toBeHidden({ timeout: 15000 });
  await page.waitForTimeout(1100);
  // Once it fades, neither the empty line nor the screen-reader copy may mask a koi.
  expect(await page.evaluate(() => (window as any).__pond.clips.filter((c: any) => c.line || c.sr).length)).toBe(0);
});

test.describe('koi and the content', () => {
  /** Centres the plan card, rests, freezes the koi and puts koi 1 in the middle of the card. */
  async function koiOnPlan(page: Page, surface: boolean) {
    await open(page);
    await page.mouse.move(5, 5);
    await page.evaluate(() => { const el = document.querySelector('#precio .plan')!; scrollTo({ top: scrollY + el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2 - innerHeight / 2, behavior: 'instant' }); });
    // Let the profe finish inflating first: a frozen morph is neither koi nor head.
    await expect(page.locator('html')).toHaveAttribute('data-profe', 'float', { timeout: 5000 });
    await page.waitForTimeout(400);
    await page.evaluate((surface) => {
      const p = (window as any).__pond, r = document.querySelector('#precio .plan')!.getBoundingClientRect();
      p.freeze = true; p.noSurface = !surface; p.put(1, r.left + r.width / 2, r.top + r.height / 2, 0);
      if (surface) p.surface(1);
    }, surface);
    await page.waitForTimeout(80);
  }
  /** Pond alpha summed inside the rects of a selector, leaving out the profe's head. */
  const alphaIn = (page: Page, sel: string) => page.evaluate((sel) => {
    const cv = document.getElementById('pond') as HTMLCanvasElement, cx = cv.getContext('2d')!, d = cv.width / innerWidth;
    const hd = (window as any).__pond.profe; let sum = 0;
    document.querySelectorAll(sel).forEach((el) => {
      const r = el.getBoundingClientRect(), x0 = Math.max(0, r.left), y0 = Math.max(0, r.top), x1 = Math.min(innerWidth, r.right), y1 = Math.min(innerHeight, r.bottom);
      if (x1 <= x0 || y1 <= y0) return;
      const img = cx.getImageData(x0 * d, y0 * d, (x1 - x0) * d, (y1 - y0) * d), w = img.width;
      for (let k = 3; k < img.data.length; k += 4) {
        const px = x0 + ((k >> 2) % w) / d, py = y0 + Math.floor((k >> 2) / w) / d;
        // The head leans by shifting rows up to 2 cells, so its box gets 3 cells of slack.
        if (hd.w && px >= hd.x - 24 && px <= hd.x + hd.w + 24 && py >= hd.y - 8 && py <= hd.y + hd.h + 8) continue;
        sum += img.data[k];
      }
    });
    return sum;
  }, sel);

  test('koi are not drawn over the plan card', async ({ page }) => {
    await koiOnPlan(page, false);
    expect(await alphaIn(page, '#precio .plan')).toBe(0);
  });

  test('surfacing never over a price or button', async ({ page }) => {
    await koiOnPlan(page, true);
    let seen = 0;
    for (let i = 0; i < 11; i++) {
      expect(await alphaIn(page, '#precio .plan .amount, #precio .plan .btn')).toBe(0);
      seen += await alphaIn(page, '#precio .plan');
      await page.waitForTimeout(100);
    }
    expect(seen).toBeGreaterThan(0);
  });

  test('koi leave a wake', async ({ page }) => {
    await open(page);
    await restAfterHero(page);
    await expect.poll(() => page.evaluate(() => (window as any).__pond.wake), { timeout: 500 }).toBeGreaterThan(0);
  });
});

test.describe('hero cost', () => {
  test('hero idles at about 30 fps', async ({ page }) => {
    await open(page);
    await page.mouse.move(5, 790);
    await page.waitForTimeout(2500);
    const a = await page.evaluate(() => (window as any).__hero.frames);
    await page.waitForTimeout(1000);
    const n = (await page.evaluate(() => (window as any).__hero.frames)) - a;
    expect(n).toBeGreaterThan(20);
    expect(n).toBeLessThan(40);
  });

  test('hero draws no mask and uses a veil', async ({ page }) => {
    await open(page);
    await expect(page.locator('#hero .field-veil')).toBeVisible();
  });

  test('phone hero canvas is smaller', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await open(page);
    await page.waitForTimeout(300);
    const ok = await page.evaluate(() => (document.getElementById('field') as HTMLCanvasElement).width <= innerWidth * 1.5 + 1);
    expect(ok).toBe(true);
    await ctx.close();
  });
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

  test('the head is not drawn while the tour scrolls the page', async ({ page }) => {
    await open(page);
    await fastScroll(page);
    await page.getByRole('button', { name: 'Mostrame' }).click();
    let bad = 0, prev = await page.evaluate(() => scrollY);
    for (let i = 0; i < 120; i++) {
      const s = await page.evaluate(() => ({ y: scrollY, p: (window as any).__pond.profe }));
      if (Math.abs(s.y - prev) > 2 && s.p.mode === 'float' && !s.p.hidden) bad++;
      prev = s.y;
      await page.waitForTimeout(50);
    }
    expect(bad).toBe(0);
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

  test('pausing stops the CSS animations too', async ({ page }) => {
    await open(page);
    const loops = () => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect!.getComputedTiming().iterations === Infinity).length);
    // Wait until the demo shows something looping (the recording dot, the caret or the dots), then pause.
    await expect.poll(loops, { timeout: 15000, intervals: [100] }).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'Pausar animaciones' }).click();
    await page.waitForTimeout(300);
    expect(await loops()).toBe(0);
  });

  test('a hidden tab mid-tour ends the tour instead of hanging it', async ({ page }) => {
    await open(page);
    await fastScroll(page);
    await page.getByRole('button', { name: 'Mostrame' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-tour', 'on');
    await page.waitForTimeout(1000);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.locator('html')).not.toHaveAttribute('data-tour', /.+/, { timeout: 2000 });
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
