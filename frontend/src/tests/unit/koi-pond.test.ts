import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KOI_PALETTES, POND_ROUTES, POND_VARIANTS, pondVariantFor } from "@/lib/koi/pond-config";
import { MOTION_EVENT, MOTION_KEY, readMotionPaused, setMotionPaused } from "@/lib/koi/motion-pref";
import { buildMask, collectClipRects, openWater, PondSim, CELL_BLOCKED, CELL_FREE } from "@/lib/koi/pond-engine";

describe("pond variants", () => {
  it("gives each main page its own pond", () => {
    const ids = ["/dashboard", "/library", "/starred", "/upcoming", "/analytics", "/integrations", "/billing"].map(
      (p) => pondVariantFor(p)?.id,
    );
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("matches nested paths by prefix and keeps the study screen still", () => {
    expect(pondVariantFor("/library?q=x")?.id).toBe(pondVariantFor("/library")?.id);
    expect(pondVariantFor("/sessions/abc")).toBeNull();
    expect(pondVariantFor("/sign-up/verify")?.id).toBe(pondVariantFor("/sign-in")?.id);
    expect(pondVariantFor("/en/privacy")?.id).toBe(pondVariantFor("/privacy")?.id);
  });

  it("gives the materias pages the library's list pond, not the 404 one", () => {
    expect(pondVariantFor("/materias")?.id).toBe("biblioteca");
    expect(pondVariantFor("/materias/course%3Afisica")?.id).toBe("biblioteca");
  });

  it("keeps phones sparse and focused pages quiet", () => {
    for (const v of Object.values(POND_VARIANTS)) {
      if (!v) continue;
      expect(v.phone).toBeLessThanOrEqual(2);
      expect(v.phone).toBeLessThanOrEqual(v.desktop);
      expect(v.desktop).toBeLessThanOrEqual(6);
      expect(v.kinds.length).toBeGreaterThan(0);
      for (const k of v.kinds) {
        expect(KOI_PALETTES[k].light).toHaveLength(2);
        expect(KOI_PALETTES[k].dark).toHaveLength(2);
      }
    }
    expect(pondVariantFor("/dashboard")!.desktop).toBeGreaterThan(pondVariantFor("/billing")!.desktop);
  });

  it("lists every route once", () => {
    const prefixes = POND_ROUTES.map(([p]) => p);
    expect(new Set(prefixes).size).toBe(prefixes.length);
  });
});

describe("motion preference", () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.motion;
  });

  it("reads the landing's key", () => {
    expect(readMotionPaused()).toBe(false);
    localStorage.setItem(MOTION_KEY, "paused");
    expect(readMotionPaused()).toBe(true);
  });

  it("stores, marks <html> and tells everyone", () => {
    const heard = vi.fn();
    document.addEventListener(MOTION_EVENT, heard as EventListener);
    setMotionPaused(true);
    expect(localStorage.getItem(MOTION_KEY)).toBe("paused");
    expect(document.documentElement.dataset.motion).toBe("paused");
    expect((heard.mock.calls[0][0] as CustomEvent).detail).toEqual({ paused: true });
    setMotionPaused(false);
    expect(localStorage.getItem(MOTION_KEY)).toBe("on");
    expect(document.documentElement.dataset.motion).toBeUndefined();
    document.removeEventListener(MOTION_EVENT, heard as EventListener);
  });
});

describe("clipping", () => {
  const rects = new Map<Element, DOMRect>();
  const original = Element.prototype.getBoundingClientRect;
  beforeEach(() => {
    Element.prototype.getBoundingClientRect = function (this: Element) {
      return rects.get(this) ?? ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 } as DOMRect);
    };
  });
  afterEach(() => {
    Element.prototype.getBoundingClientRect = original;
    rects.clear();
    document.body.innerHTML = "";
  });
  const at = (el: Element, l: number, t: number, w: number, h: number) =>
    rects.set(el, { left: l, top: t, right: l + w, bottom: t + h, width: w, height: h, x: l, y: t } as DOMRect);

  it("collects text, controls and cards, not what is inside a card", () => {
    document.body.innerHTML = `<main id="m"><h1 id="h">Hola</h1><div id="wrap"><button id="b">Ir</button></div>
      <section id="card" class="rounded-panel border bg-c-surface"><p id="inner">texto</p></section><div id="empty"></div></main>`;
    const q = (id: string) => document.getElementById(id)!;
    at(q("m"), 0, 0, 800, 600);
    at(q("h"), 20, 20, 200, 30);
    at(q("wrap"), 20, 60, 300, 40);
    at(q("b"), 20, 60, 80, 40);
    at(q("card"), 20, 120, 400, 200);
    at(q("inner"), 36, 136, 200, 20);
    at(q("empty"), 500, 400, 100, 100);
    const got = collectClipRects(q("m"), { x: 0, y: 0, w: 800, h: 600 });
    const boxes = got.map((r) => [r.l, r.t, r.card]);
    expect(boxes).toContainEqual([20 - 4, 20 - 4, false]);
    expect(boxes).toContainEqual([20 - 4, 60 - 4, false]);
    expect(boxes).toContainEqual([20, 120, true]);
    expect(got.some((r) => r.l === 36 - 4)).toBe(false);
    expect(got.some((r) => r.l === 500 || r.l === 496)).toBe(false);
  });

  it("marks cells that touch a rect as blocked", () => {
    const C = 10;
    const mask = buildMask([{ l: 20, t: 20, r: 60, b: 60, card: true }, { l: 85, t: 0, r: 86, b: 5, card: false }], 10, 10, C);
    const cell = (x: number, y: number) => mask[Math.floor(y / C) * 10 + Math.floor(x / C)];
    expect(cell(5, 5)).toBe(CELL_FREE);
    expect(cell(40, 40)).toBe(CELL_BLOCKED);
    expect(cell(22, 40)).toBe(CELL_BLOCKED);
    expect(cell(85, 2)).toBe(CELL_BLOCKED);
  });

  it("measures open water: cells to the nearest blocked cell or the pond's edge", () => {
    const mask = buildMask([{ l: 0, t: 0, r: 30, b: 100, card: false }], 10, 10, 10);
    const d = openWater(mask, 10, 10);
    expect(d[5 * 10 + 1]).toBe(0);
    expect(d[5 * 10 + 3]).toBe(1);
    expect(d[5 * 10 + 6]).toBe(4);
    expect(d[0 * 10 + 6]).toBe(1);
  });
});

describe("pond simulation", () => {
  it("never paints a cell that is blocked, and paints the free ones", () => {
    const sim = new PondSim({ width: 600, height: 400, cell: 6, phone: false, dark: false, seed: 1 });
    sim.setVariant(pondVariantFor("/library")!);
    // Block the left half of the pond.
    sim.setClips([{ l: 0, t: 0, r: 300, b: 400, card: false }]);
    sim.put(0, 290, 200, 0);
    sim.put(1, 450, 200, Math.PI);
    for (let i = 0; i < 20; i++) sim.step(1 / 30);
    const cells = sim.cells();
    expect(cells.length).toBeGreaterThan(0);
    const cols = Math.ceil(600 / 6);
    for (const c of cells) expect((c.index % cols) * 6).toBeGreaterThanOrEqual(300);
  });

  it("follows the variant's fish count, fewer on phones", () => {
    const v = pondVariantFor("/dashboard")!;
    const desk = new PondSim({ width: 1000, height: 700, cell: 6, phone: false, dark: false, seed: 2 });
    desk.setVariant(v);
    const phone = new PondSim({ width: 390, height: 700, cell: 5, phone: true, dark: false, seed: 2 });
    phone.setVariant(v);
    expect(desk.fishCount).toBe(v.desktop);
    expect(phone.fishCount).toBe(v.phone);
  });

  /** Paint frames for `secs` seconds and return the cells of the last one. */
  const run = (sim: PondSim, secs: number) => {
    let cells = sim.cells();
    for (let i = 0; i < Math.round(secs * 30); i++) {
      sim.step(1 / 30);
      cells = sim.cells();
    }
    return cells;
  };

  it("draws a koi in open water whole, at full strength", () => {
    const sim = new PondSim({ width: 600, height: 400, cell: 6, phone: false, dark: false, seed: 5 });
    sim.setVariant(pondVariantFor("/starred")!);
    sim.setClips([]);
    sim.put(0, 300, 200, 0);
    sim.put(1, 300, 320, 0);
    const cells = run(sim, 0.5);
    expect(cells.length).toBeGreaterThan(40);
    expect(Math.max(...cells.map((c) => c.alpha))).toBeCloseTo(pondVariantFor("/starred")!.alpha, 2);
  });

  it("fades out a koi that goes under the page instead of drawing a fragment", () => {
    const sim = new PondSim({ width: 600, height: 400, cell: 6, phone: false, dark: false, seed: 6 });
    sim.setVariant(pondVariantFor("/integrations")!);
    sim.setClips([]);
    sim.put(0, 300, 200, 0);
    run(sim, 0.5);
    // A card now covers the koi's back half.
    sim.setClips([{ l: 0, t: 0, r: 280, b: 400, card: true }]);
    const first = run(sim, 1 / 30);
    const peak = Math.max(...first.map((c) => c.alpha));
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThan(pondVariantFor("/integrations")!.alpha);
    expect(run(sim, 0.4)).toHaveLength(0);
  });

  it("shows no koi where no open water is big enough for one", () => {
    const sim = new PondSim({ width: 600, height: 400, cell: 6, phone: false, dark: false, seed: 7 });
    sim.setVariant(pondVariantFor("/dashboard")!);
    // Content everywhere but a 30 px strip.
    sim.setClips([{ l: 0, t: 0, r: 600, b: 370, card: true }]);
    expect(sim.hasOpenWater).toBe(false);
    expect(run(sim, 2)).toHaveLength(0);
    expect(sim.marks()).toHaveLength(0);
  });

  it("does not show a koi while it passes a gap on its way to open water", () => {
    const sim = new PondSim({ width: 800, height: 600, cell: 6, phone: false, dark: false, seed: 9 });
    sim.setVariant(pondVariantFor("/billing")!);
    // An 84 px corridor between two cards, and a big open room below.
    sim.setClips([{ l: 0, t: 0, r: 800, b: 100, card: true }, { l: 0, t: 184, r: 800, b: 300, card: true }]);
    sim.put(0, 400, 142, 0);
    sim.cells();
    expect(sim.fish[0].clear).toBe(true);
    expect(run(sim, 0.3)).toHaveLength(0);
  });

  it("keeps a school whole: followers drop out of formation instead of going under the page", () => {
    const sim = new PondSim({ width: 1000, height: 700, cell: 6, phone: false, dark: false, seed: 11 });
    sim.setVariant(pondVariantFor("/upcoming")!);
    sim.setClips([
      { l: 0, t: 0, r: 1000, b: 120, card: true },
      { l: 0, t: 120, r: 600, b: 420, card: true },
      { l: 0, t: 560, r: 1000, b: 700, card: true },
    ]);
    let shown = 0, broken = 0;
    for (let i = 0; i < 30 * 30; i++) {
      sim.step(1 / 30);
      sim.cells();
      for (const f of sim.fish) {
        if (f.vis <= 0.05) continue;
        shown++;
        if (f.cut > 0.1) broken++;
      }
    }
    expect(shown).toBeGreaterThan(300);
    expect(broken / shown).toBeLessThan(0.01);
  });

  it("measures how much of a koi is cut by its own cells, each counted once", () => {
    const C = 6, W = 600, H = 400, cols = Math.ceil(W / C);
    const sim = new PondSim({ width: W, height: H, cell: C, phone: false, dark: false, seed: 12 });
    sim.setVariant(pondVariantFor("/integrations")!);
    sim.setClips([]);
    sim.put(0, 300, 200, 0);
    run(sim, 0.5);
    const body = new Set(sim.cells().map((c) => c.index));
    // Cover the koi's tail end: a strip a few cells wide.
    const xs = [...body].map((q) => q % cols);
    const tail = Math.min(...xs);
    const rect = { l: 0, t: 0, r: (tail + 2) * C, b: H, card: true };
    const i1 = Math.ceil(rect.r / C) - 1;
    const covered = [...body].filter((q) => q % cols <= i1).length;
    sim.setClips([rect]);
    sim.cells();
    expect(sim.fish[0].cut).toBeCloseTo(covered / body.size, 1);
    expect(sim.fish[0].cut).toBeGreaterThan(0.02);
  });

  it("a hidden koi stuck in a narrow gap still finds the open water", () => {
    for (const seed of [2, 15, 27]) {
    const sim = new PondSim({ width: 800, height: 600, cell: 6, phone: false, dark: false, seed });
    sim.setVariant(pondVariantFor("/billing")!);
    // A 36 px gutter between two cards (too narrow for a koi), open room below.
    sim.setClips([
      { l: 0, t: 0, r: 800, b: 100, card: true },
      { l: 0, t: 136, r: 800, b: 300, card: true },
    ]);
    sim.put(0, 400, 118, 0);
    run(sim, 15);
    expect(sim.fish[0].vis, `seed ${seed}`).toBeGreaterThan(0.5);
    }
  });

  it("steers koi into the open water", () => {
    const sim = new PondSim({ width: 800, height: 600, cell: 6, phone: false, dark: false, seed: 8 });
    sim.setVariant(pondVariantFor("/billing")!);
    // Only the bottom-right quarter is open.
    sim.setClips([{ l: 0, t: 0, r: 800, b: 300, card: true }, { l: 0, t: 300, r: 400, b: 600, card: true }]);
    expect(sim.hasOpenWater).toBe(true);
    sim.put(0, 100, 100, Math.PI);
    const cells = run(sim, 12);
    expect(cells.length).toBeGreaterThan(20);
    expect(sim.fish[0].x).toBeGreaterThan(400);
    expect(sim.fish[0].y).toBeGreaterThan(300);
  });
});

describe("phones", () => {
  it("keep koi out of the thin side gutters", () => {
    const sim = new PondSim({ width: 390, height: 700, cell: 5, phone: true, dark: false, seed: 4 });
    sim.setVariant(pondVariantFor("/starred")!);
    sim.setClips([]);
    sim.put(0, 8, 300, Math.PI / 2);
    sim.step(1 / 30);
    const cols = Math.ceil(390 / 5);
    for (const c of sim.cells()) expect((c.index % cols) * 5).toBeGreaterThanOrEqual(24);
  });
});
