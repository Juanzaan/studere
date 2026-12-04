import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KOI_PALETTES, POND_ROUTES, POND_VARIANTS, pondVariantFor } from "@/lib/koi/pond-config";
import { MOTION_EVENT, MOTION_KEY, readMotionPaused, setMotionPaused } from "@/lib/koi/motion-pref";
import { buildMask, collectClipRects, PondSim, CELL_BLOCKED, CELL_EDGE, CELL_FREE } from "@/lib/koi/pond-engine";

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

  it("marks cells that touch a rect as blocked and a card's rim as edge", () => {
    const C = 10;
    const mask = buildMask([{ l: 20, t: 20, r: 60, b: 60, card: true }, { l: 85, t: 0, r: 86, b: 5, card: false }], 10, 10, C, 8);
    const cell = (x: number, y: number) => mask[Math.floor(y / C) * 10 + Math.floor(x / C)];
    expect(cell(5, 5)).toBe(CELL_FREE);
    expect(cell(40, 40)).toBe(CELL_BLOCKED);
    expect(cell(22, 40)).toBe(CELL_EDGE);
    expect(cell(85, 2)).toBe(CELL_BLOCKED);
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

  it("lets a surfacing koi over a card's rim but never into it", () => {
    const sim = new PondSim({ width: 600, height: 400, cell: 6, phone: false, dark: false, seed: 3 });
    sim.setVariant(pondVariantFor("/library")!);
    sim.setClips([{ l: 300, t: 0, r: 600, b: 400, card: true }]);
    sim.put(0, 300, 200, 0);
    sim.surface(0);
    sim.step(1 / 30);
    const cols = Math.ceil(600 / 6);
    const xs = sim.cells().map((c) => (c.index % cols) * 6);
    expect(xs.some((x) => x >= 300)).toBe(true);
    expect(Math.max(...xs)).toBeLessThan(300 + 12);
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
