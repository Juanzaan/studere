/**
 * The app's koi pond: the landing's pixel koi (`public/landing.html`, "Pond")
 * on one canvas over a page region, made for pages where people work.
 *
 * - Koi are stamped into a grid of square cells, like the landing.
 * - A mask built from the page says where they may show: every cell that
 *   touches text, a control, an image or a card is blocked, so a koi is never
 *   drawn over anything you read or press; it swims "under" it and shows
 *   again in the gaps. Koi prefer open water, so they spend their time there.
 * - Now and then one surfaces over a card's rim: only the outer few pixels
 *   of the card (inside its padding), never over its content.
 * - About 30 steps a second; painting touches only the cells a koi covers.
 *
 * `PondSim` is the pure part (tested); `createPond` wires it to a canvas,
 * the page and the pause switch.
 */

import { KOI_PALETTES, type PondVariant } from "./pond-config";
import { MOTION_EVENT } from "./motion-pref";

export const CELL_FREE = 0;
export const CELL_BLOCKED = 1;
/** A card's rim: blocked, except for a surfacing koi. */
export const CELL_EDGE = 2;

export interface ClipRect {
  l: number;
  t: number;
  r: number;
  b: number;
  /** A surface (panel, card, row): its rim may host a surfacing koi. */
  card: boolean;
}

export interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}

// ── Clipping ───────────────────────────────────────────────────────────────

/** Tags whose whole box is content: never draw over them. */
const CONTENT_TAGS = new Set([
  "A", "BUTTON", "INPUT", "TEXTAREA", "SELECT", "LABEL", "IMG", "SVG", "CANVAS", "VIDEO", "TABLE",
  "H1", "H2", "H3", "H4", "H5", "H6", "P", "LI", "DT", "DD", "SUMMARY", "PRE", "BLOCKQUOTE", "FIGURE",
]);
const CONTENT_ROLES = new Set(["button", "tab", "link", "dialog", "tablist", "menu", "listbox", "switch", "checkbox"]);
/** Class tokens that give a box its own surface (a filled or bordered box). */
const SURFACE_TOKEN = /^(?:bg-c-(?!bg\b)|bg-white|bg-black|border$|border-c-|rounded-(?:panel|card)$|shadow)/;
/** Text and controls get a little air around them. */
const PAD = 4;

function hasSurface(el: Element): boolean {
  if (el.hasAttribute("data-pond-surface")) return true;
  const cls = el.getAttribute("class");
  if (!cls) return false;
  for (const token of cls.split(/\s+/)) if (SURFACE_TOKEN.test(token)) return true;
  return false;
}

function hasOwnText(el: Element): boolean {
  for (let n = el.firstChild; n; n = n.nextSibling) {
    if (n.nodeType === 3 && n.nodeValue && n.nodeValue.trim()) return true;
  }
  return false;
}

/**
 * Rects (relative to the region) of everything a koi must not cover inside
 * `root`: text, controls, media and surfaces. A surface is taken whole and
 * its insides are not visited, so a page with many cards stays cheap.
 */
export function collectClipRects(root: Element, region: Region): ClipRect[] {
  const out: ClipRect[] = [];
  const visit = (el: Element) => {
    if (el.hasAttribute("data-pond-ignore")) return;
    const r = el.getBoundingClientRect();
    const empty = !r.width || !r.height;
    if (!empty && (r.right < region.x || r.left > region.x + region.w || r.bottom < region.y || r.top > region.y + region.h)) return;
    const role = el.getAttribute("role");
    const content = CONTENT_TAGS.has(el.tagName.toUpperCase()) || (role !== null && CONTENT_ROLES.has(role)) || hasOwnText(el);
    const surface = !content && hasSurface(el);
    if (!empty && (content || surface)) {
      const pad = surface ? 0 : PAD;
      out.push({ l: r.left - region.x - pad, t: r.top - region.y - pad, r: r.right - region.x + pad, b: r.bottom - region.y + pad, card: surface });
      return;
    }
    for (let c = el.firstElementChild; c; c = c.nextElementSibling) visit(c);
  };
  for (let c = root.firstElementChild; c; c = c.nextElementSibling) visit(c);
  return out;
}

/** Grid of CELL_* values: what a koi may cover, cell by cell. */
export function buildMask(rects: ClipRect[], cols: number, rows: number, C: number, band: number): Uint8Array {
  const mask = new Uint8Array(cols * rows);
  for (const c of rects) {
    const i0 = Math.max(0, Math.floor(c.l / C));
    const i1 = Math.min(cols - 1, Math.ceil(c.r / C) - 1);
    const j0 = Math.max(0, Math.floor(c.t / C));
    const j1 = Math.min(rows - 1, Math.ceil(c.b / C) - 1);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const k = j * cols + i;
        if (c.card) {
          const cx = (i + 0.5) * C;
          const cy = (j + 0.5) * C;
          const d = Math.min(cx - c.l, c.r - cx, cy - c.t, c.b - cy);
          if (d < band) {
            if (mask[k] === CELL_FREE) mask[k] = CELL_EDGE;
            continue;
          }
        }
        mask[k] = CELL_BLOCKED;
      }
    }
  }
  return mask;
}

// ── Simulation ─────────────────────────────────────────────────────────────

interface Fish {
  x: number;
  y: number;
  a: number;
  sp: number;
  turn: number;
  len: number;
  r: number;
  kind: keyof typeof KOI_PALETTES;
  seed: number;
  trail: number[];
  dart: number;
  dartT: number;
  wt: number;
  pa: number;
}

interface Ring {
  x: number;
  y: number;
  r: number;
  a: number;
}

export interface PaintCell {
  index: number;
  color: string;
  alpha: number;
}

export interface SimOptions {
  width: number;
  height: number;
  cell: number;
  phone: boolean;
  dark: boolean;
  seed?: number;
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const wrapA = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

const LILY = { light: ["#6F8F5C", "#E9B7C0"], dark: ["#5E7F50", "#D9A3AE"] };
const WAKE = { light: "#8A590B", dark: "#E8B84A" };
/** How far into a card a surfacing koi may come, in px (cards have >= 12 px of padding). */
export const RIM = 8;
/** Phones: px along each side where koi stay hidden. */
const PHONE_GUTTER = 24;

export class PondSim {
  W = 0;
  H = 0;
  C = 6;
  cols = 0;
  rows = 0;
  phone = false;
  dark = false;
  mask: Uint8Array = new Uint8Array(0);
  variant: PondVariant | null = null;
  fish: Fish[] = [];
  wake: { x: number; y: number; a: number; life: number }[] = [];
  rings: Ring[] = [];
  lily: { x: number; y: number; vx: number; vy: number } | null = null;
  mouse = { x: -1e4, y: -1e4 };
  t = 0;
  private surf: { f: Fish; until: number } | null = null;
  private nextSurf = 6;
  private nextDrop = 2;
  private rand: () => number;
  private val = new Float32Array(0);
  private col = new Int16Array(0);
  private touched: number[] = [];

  constructor(o: SimOptions) {
    this.rand = rng(o.seed ?? (Math.random() * 1e9) | 0);
    this.dark = o.dark;
    this.resize(o.width, o.height, o.cell, o.phone);
  }

  get fishCount() {
    return this.fish.length;
  }

  resize(w: number, h: number, C: number, phone: boolean) {
    const changed = phone !== this.phone;
    this.W = w;
    this.H = h;
    this.C = C;
    this.phone = phone;
    this.cols = Math.max(1, Math.ceil(w / C));
    this.rows = Math.max(1, Math.ceil(h / C));
    this.val = new Float32Array(this.cols * this.rows);
    this.col = new Int16Array(this.cols * this.rows);
    this.mask = new Uint8Array(this.cols * this.rows);
    for (const f of this.fish) {
      f.x = Math.min(Math.max(f.x, 0), w);
      f.y = Math.min(Math.max(f.y, 0), h);
    }
    if (changed && this.variant) this.setVariant(this.variant);
  }

  setClips(rects: ClipRect[]) {
    // On a phone the side gutters are a few pixels wide: a koi there reads as
    // a glitch at the screen's edge, so it only shows in real open water.
    const all = this.phone
      ? [...rects, { l: -1, t: -1, r: PHONE_GUTTER, b: this.H + 1, card: false }, { l: this.W - PHONE_GUTTER, t: -1, r: this.W + 1, b: this.H + 1, card: false }]
      : rects;
    this.mask = buildMask(all, this.cols, this.rows, this.C, RIM);
  }

  setVariant(v: PondVariant) {
    this.variant = v;
    const n = this.phone ? v.phone : v.desktop;
    this.fish = [];
    this.wake = [];
    this.surf = null;
    for (let i = 0; i < n; i++) this.fish.push(this.spawn(i, v));
    this.lily = v.special === "lily" ? { x: this.W * (0.55 + 0.3 * this.rand()), y: this.H * (0.3 + 0.5 * this.rand()), vx: 6, vy: 3 } : null;
  }

  private spawn(i: number, v: PondVariant): Fish {
    const school = v.special === "school";
    const fromLeft = school ? true : this.rand() < 0.5;
    const big = v.special === "big";
    const base = school ? 11 : 14;
    return {
      x: fromLeft ? -30 - i * 26 : this.W + 30 + i * 26,
      y: this.H * (school ? 0.55 + (i % 3) * 0.04 : 0.2 + 0.6 * this.rand()),
      a: fromLeft ? 0 : Math.PI,
      sp: (80 + this.rand() * 25) * v.speed,
      turn: 0,
      len: Math.round((base + ((this.rand() * 4) | 0)) * v.size),
      r: (big ? 2.9 : 2.5 + this.rand() * 0.5) * Math.max(0.7, Math.min(1.3, v.size)),
      kind: v.kinds[i % v.kinds.length],
      seed: (this.rand() * 1000) | 0,
      trail: [],
      dart: 0,
      dartT: 3 + this.rand() * 6,
      wt: 0,
      pa: fromLeft ? 0 : Math.PI,
    };
  }

  /** Test hook: place koi i with a straight body behind it. */
  put(i: number, x: number, y: number, a: number) {
    const f = this.fish[i];
    if (!f) return;
    f.x = x;
    f.y = y;
    f.a = a;
    f.pa = a;
    f.trail = [];
    for (let k = 0; k < f.len; k++) f.trail.push(x - Math.cos(a) * k * this.C * 0.85, y - Math.sin(a) * k * this.C * 0.85);
  }

  surface(i: number) {
    const f = this.fish[i];
    if (f) this.surf = { f, until: this.t + 1.2 };
  }

  private maskAt(x: number, y: number) {
    const i = Math.floor(x / this.C);
    const j = Math.floor(y / this.C);
    if (i < 0 || j < 0 || i >= this.cols || j >= this.rows) return CELL_FREE;
    return this.mask[j * this.cols + i];
  }

  step(dt: number) {
    const v = this.variant;
    this.t += dt;
    for (let k = this.wake.length - 1; k >= 0; k--) {
      this.wake[k].life -= dt;
      if (this.wake[k].life <= 0) this.wake.splice(k, 1);
    }
    for (let k = this.rings.length - 1; k >= 0; k--) {
      const r = this.rings[k];
      r.r += 40 * dt;
      r.a -= dt * 0.9;
      if (r.a <= 0) this.rings.splice(k, 1);
    }
    if (!v) return;
    const { W, H } = this;
    const lead = this.fish[0];
    for (let i = 0; i < this.fish.length; i++) {
      const f = this.fish[i];
      let desired: number;
      let speed = f.sp;
      if (v.special === "school" && i > 0 && lead) {
        // Keep a loose wedge behind the first koi.
        const side = i % 2 ? 1 : -1;
        const back = Math.ceil(i / 2) * 26;
        const tx = lead.x - Math.cos(lead.a) * back - Math.sin(lead.a) * side * 18 * Math.ceil(i / 2);
        const ty = lead.y - Math.sin(lead.a) * back + Math.cos(lead.a) * side * 18 * Math.ceil(i / 2);
        desired = Math.atan2(ty - f.y, tx - f.x);
        const d = Math.hypot(tx - f.x, ty - f.y);
        speed = f.sp * Math.min(1.6, 0.7 + d / 60);
      } else {
        f.turn += (this.rand() - 0.5) * dt * 4;
        f.turn *= 0.97;
        desired = f.a + f.turn;
        // Loose school for the others: keep apart, drift the same way.
        let ax = 0, ay = 0, sx = 0, sy = 0;
        for (const g of this.fish) {
          if (g === f) continue;
          const dx = g.x - f.x, dy = g.y - f.y, d2 = dx * dx + dy * dy;
          if (d2 < 160 * 160) {
            ax += Math.cos(g.a);
            ay += Math.sin(g.a);
            if (d2 < 55 * 55) { sx -= dx; sy -= dy; }
          }
        }
        if (ax || ay || sx || sy) desired = Math.atan2(Math.sin(desired) + ay * 0.2 + sy * 0.02, Math.cos(desired) + ax * 0.2 + sx * 0.02);
        // Prefer open water: if the way ahead is under the page, lean toward a gap.
        const look = 48;
        if (this.maskAt(f.x + Math.cos(f.a) * look, f.y + Math.sin(f.a) * look) !== CELL_FREE) {
          for (const off of [0.7, -0.7, 1.4, -1.4]) {
            const a2 = f.a + off;
            if (this.maskAt(f.x + Math.cos(a2) * look, f.y + Math.sin(a2) * look) === CELL_FREE) {
              desired = wrapA(desired + wrapA(a2 - desired) * 0.6);
              break;
            }
          }
        }
        f.dartT -= dt;
        if (f.dartT <= 0) {
          f.dart = 0.35;
          f.dartT = 4 + this.rand() * 6;
          f.a += (this.rand() - 0.5) * 0.6;
        }
      }
      // Give the cursor room: a koi never parks where you point.
      const md = Math.hypot(this.mouse.x - f.x, this.mouse.y - f.y);
      if (md < 90) desired = Math.atan2(f.y - this.mouse.y, f.x - this.mouse.x);
      // Stay in the pond (koi arriving from outside swim in first).
      const m = 36;
      const inside = f.x > -10 && f.x < W + 10 && f.y > -10 && f.y < H + 10;
      if (inside) {
        if (f.x < m) desired = Math.atan2(Math.sin(desired), Math.abs(Math.cos(desired)) + 1);
        if (f.x > W - m) desired = Math.atan2(Math.sin(desired), -Math.abs(Math.cos(desired)) - 1);
        if (f.y < m) desired = Math.atan2(Math.abs(Math.sin(desired)) + 1, Math.cos(desired));
        if (f.y > H - m) desired = Math.atan2(-Math.abs(Math.sin(desired)) - 1, Math.cos(desired));
      } else {
        desired = Math.atan2(H / 2 - f.y, W / 2 - f.x);
      }
      if (f.dart > 0) {
        f.dart -= dt;
        speed *= 1.7;
      }
      f.a += wrapA(desired - f.a) * Math.min(1, dt * (v.special === "big" ? 0.9 : 1.4));
      const sp = speed * (1 + 0.15 * Math.sin(this.t * 3 + f.seed));
      f.x += Math.cos(f.a) * sp * dt;
      f.y += Math.sin(f.a) * sp * dt;
      const tr = f.trail;
      if (!tr.length || Math.hypot(tr[0] - f.x, tr[1] - f.y) > this.C * 0.85) {
        tr.unshift(f.x, f.y);
        if (tr.length > f.len * 2) tr.length = f.len * 2;
      }
      // Wake: a faint V behind the tail, denser on a dart or a hard turn.
      const da = Math.abs(wrapA(f.a - f.pa)) / Math.max(dt, 1e-3);
      f.pa = f.a;
      f.wt -= dt;
      if (f.wt <= 0 && tr.length >= 4) {
        f.wt = f.dart > 0 || da > 2 ? 0.08 : 0.16;
        this.wake.push({ x: tr[tr.length - 2], y: tr[tr.length - 1], a: f.a, life: 0.6 });
      }
    }
    if (this.lily) {
      const L = this.lily;
      L.x += L.vx * dt;
      L.y += L.vy * dt;
      if (L.x < 40 || L.x > W - 40) L.vx = -L.vx;
      if (L.y < 40 || L.y > H - 40) L.vy = -L.vy;
    }
    // Surfacing: one koi at a time comes up over a card's rim for 1.2 s.
    if (this.surf && (this.t > this.surf.until || !this.fish.includes(this.surf.f))) {
      this.rings.push({ x: this.surf.f.x, y: this.surf.f.y, r: 4, a: 0.5 });
      this.surf = null;
      this.nextSurf = this.t + 10 + this.rand() * 6;
    }
    if (!this.surf && v.surface && this.t > this.nextSurf) {
      this.nextSurf = this.t + 0.5;
      for (const f of this.fish) {
        if (this.maskAt(f.x, f.y) === CELL_EDGE) {
          this.surf = { f, until: this.t + 1.2 };
          this.rings.push({ x: f.x, y: f.y, r: 4, a: 0.5 });
          break;
        }
      }
    }
    // Rain: a drop now and then, only where nothing is written.
    if (v.special === "rain" && this.t > this.nextDrop) {
      this.nextDrop = this.t + 2.5 + this.rand() * 3;
      for (let tries = 0; tries < 12; tries++) {
        const x = 30 + this.rand() * (W - 60), y = 30 + this.rand() * (H - 60);
        if (this.maskAt(x, y) === CELL_FREE) {
          this.rings.push({ x, y, r: 3, a: 0.55 });
          break;
        }
      }
    }
  }

  private stamp(x: number, y: number, r: number, c: number, v: number) {
    const C = this.C, cols = this.cols, rows = this.rows;
    const ci = x / C, cj = y / C, R = Math.ceil(r);
    for (let j = (cj | 0) - R; j <= (cj | 0) + R; j++) {
      if (j < 0 || j >= rows) continue;
      for (let i = (ci | 0) - R; i <= (ci | 0) + R; i++) {
        if (i < 0 || i >= cols) continue;
        const dx = i + 0.5 - ci, dy = j + 0.5 - cj;
        if (dx * dx + dy * dy > r * r) continue;
        const q = j * cols + i;
        if (this.val[q] === 0) this.touched.push(q);
        if (this.val[q] < v) {
          this.val[q] = v;
          this.col[q] = c;
        }
      }
    }
  }

  private drawFish(f: Fish, colors: string[]) {
    const tr = f.trail, L = tr.length / 2, t = this.t, C = this.C;
    if (L < 4) return;
    const pal = KOI_PALETTES[f.kind][this.dark ? "dark" : "light"];
    const b = colors.length;
    colors.push(pal[0], pal[1]);
    for (let p = 0; p < L; p++) {
      const u = p / (L - 1);
      const prof = u < 0.2 ? 0.6 + (0.4 * u) / 0.2 : 1 - (0.8 * (u - 0.2)) / 0.8;
      const patch = (Math.floor(u * 7) * 31 + f.seed) % 5 === 0 || (f.kind !== "ogon" && u > 0.08 && u < 0.18);
      const pc = b + (patch ? 1 : 0);
      this.stamp(tr[p * 2], tr[p * 2 + 1], f.r * prof, pc, 1);
      if (p + 1 < L) this.stamp((tr[p * 2] + tr[p * 2 + 2]) / 2, (tr[p * 2 + 1] + tr[p * 2 + 3]) / 2, f.r * prof, pc, 1);
      if (p === Math.round(L * 0.28) && p + 1 < L) {
        const dx = tr[p * 2] - tr[p * 2 + 2], dy = tr[p * 2 + 1] - tr[p * 2 + 3], dl = Math.hypot(dx, dy) || 1;
        const nx = -dy / dl, ny = dx / dl, o = f.r * C * 1.05, fl = Math.sin(t * 6 + f.seed) * 0.3;
        this.stamp(tr[p * 2] + nx * o * (1 + fl) - (dx / dl) * C, tr[p * 2 + 1] + ny * o * (1 + fl) - (dy / dl) * C, 1.2, b, 0.85);
        this.stamp(tr[p * 2] - nx * o * (1 - fl) - (dx / dl) * C, tr[p * 2 + 1] - ny * o * (1 - fl) - (dy / dl) * C, 1.2, b, 0.85);
      }
    }
    const e = (L - 1) * 2, ex = tr[e], ey = tr[e + 1], bx = tr[e - 2], by = tr[e - 1];
    const tx = ex - bx, ty = ey - by, tl = Math.hypot(tx, ty) || 1, px = -ty / tl, py = tx / tl, sw = Math.sin(t * 5 + f.seed) * 0.5;
    for (let q = 1; q <= 3; q++) {
      this.stamp(ex + (tx / tl) * q * C * 0.8 + px * q * C * (0.6 + sw), ey + (ty / tl) * q * C * 0.8 + py * q * C * (0.6 + sw), 1, b, 0.8);
      this.stamp(ex + (tx / tl) * q * C * 0.8 - px * q * C * (0.6 - sw), ey + (ty / tl) * q * C * 0.8 - py * q * C * (0.6 - sw), 1, b, 0.8);
    }
  }

  /** Cells to paint this frame, already clipped. */
  cells(): PaintCell[] {
    const out: PaintCell[] = [];
    const v = this.variant;
    if (!v) return out;
    const colors: string[] = [];
    const alpha = v.alpha;
    const emit = (allowEdgeNear: Fish | null) => {
      const C = this.C;
      let hx = 0, hy = 0, R2 = 0;
      if (allowEdgeNear && allowEdgeNear.trail.length) {
        hx = allowEdgeNear.trail[0];
        hy = allowEdgeNear.trail[1];
        const R = allowEdgeNear.len * C * 0.85 * 0.4;
        R2 = R * R;
      }
      for (const q of this.touched) {
        const m = this.mask[q];
        let ok = m === CELL_FREE;
        if (!ok && m === CELL_EDGE && allowEdgeNear) {
          const dx = ((q % this.cols) + 0.5) * C - hx, dy = (((q / this.cols) | 0) + 0.5) * C - hy;
          ok = dx * dx + dy * dy < R2;
        }
        if (ok) out.push({ index: q, color: colors[this.col[q]], alpha: this.val[q] >= 0.9 ? alpha : alpha * 0.65 });
        this.val[q] = 0;
      }
      this.touched.length = 0;
    };
    for (const f of this.fish) if (!this.surf || f !== this.surf.f) this.drawFish(f, colors);
    emit(null);
    if (this.surf) {
      this.drawFish(this.surf.f, colors);
      emit(this.surf.f);
    }
    if (this.lily) {
      // Drawn after the koi: they pass under the pad.
      const pal = LILY[this.dark ? "dark" : "light"];
      const b = colors.length;
      colors.push(pal[0], pal[1]);
      const L = this.lily;
      const r = this.phone ? 2.6 : 3.2;
      const C = this.C;
      const ci = L.x / C, cj = L.y / C;
      for (let j = Math.floor(cj - r); j <= Math.ceil(cj + r); j++) {
        for (let i = Math.floor(ci - r); i <= Math.ceil(ci + r); i++) {
          if (i < 0 || j < 0 || i >= this.cols || j >= this.rows) continue;
          const dx = i + 0.5 - ci, dy = j + 0.5 - cj;
          if (dx * dx + dy * dy > r * r) continue;
          // The notch: a wedge cut toward the upper right.
          if (dx > 0.2 && dy < -0.2 && Math.abs(dx + dy) < 0.9) continue;
          const q = j * this.cols + i;
          this.touched.push(q);
          this.val[q] = 1;
          this.col[q] = i === Math.round(ci - 1) && j === Math.round(cj) ? b + 1 : b;
        }
      }
      emit(null);
    }
    return out;
  }

  /** Wake and ring dots (in px), clipped like the koi. */
  marks(): { x: number; y: number; alpha: number }[] {
    const out: { x: number; y: number; alpha: number }[] = [];
    const C = this.C;
    const ok = (x: number, y: number) => x >= 0 && y >= 0 && x < this.W && y < this.H && this.maskAt(x, y) === CELL_FREE;
    for (const e of this.wake) {
      const al = (e.life / 0.6) * 0.3;
      for (let sd = -1; sd <= 1; sd += 2) {
        const ang = e.a + Math.PI + sd * 0.5;
        for (let m = 1; m <= 3; m++) {
          const x = e.x + Math.cos(ang) * C * m, y = e.y + Math.sin(ang) * C * m;
          if (ok(x, y)) out.push({ x: Math.floor(x / C) * C, y: Math.floor(y / C) * C, alpha: al });
        }
      }
    }
    for (const r of this.rings) {
      const n = Math.max(8, (r.r / 2) | 0);
      for (let s = 0; s < n; s++) {
        const a = (s / n) * Math.PI * 2;
        const x = r.x + Math.cos(a) * r.r, y = r.y + Math.sin(a) * r.r * 0.6;
        if (ok(x, y)) out.push({ x: Math.floor(x / C) * C, y: Math.floor(y / C) * C, alpha: Math.max(0, r.a) });
      }
    }
    return out;
  }

  /** The page scrolled under the pond: marks on the water stay where they were. */
  shift(dy: number) {
    for (const w of this.wake) w.y -= dy;
    for (const r of this.rings) r.y -= dy;
  }

  get wakeColor() {
    return WAKE[this.dark ? "dark" : "light"];
  }
}

// ── Canvas, page and pause switch ─────────────────────────────────────────

export interface PondOptions {
  /** The element whose box is the pond; null for the whole viewport. */
  region: HTMLElement | null;
  /** Where to look for text, controls and cards (usually the region). */
  clipRoot: Element;
  variant: PondVariant;
  /** Always-dark pages (sign-in) use the night palettes. */
  forceDark?: boolean;
}

export interface PondHandle {
  setVariant(v: PondVariant): void;
  destroy(): void;
}

export interface PondStats {
  running: boolean;
  variant: string;
  fish: number;
  frames: number;
  /** Mean main-thread time of a step + paint, ms. */
  frameMs: number;
  /** Mean time to re-read the page for clipping, ms. */
  clipMs: number;
  cells: number;
}

declare global {
  interface Window {
    __koiPond?: () => PondStats;
  }
}

export function createPond(canvas: HTMLCanvasElement, opts: PondOptions): PondHandle {
  const ctx = canvas.getContext("2d");
  const root = document.documentElement;
  const isDark = () => !!opts.forceDark || root.classList.contains("dark");
  const sim = new PondSim({ width: 1, height: 1, cell: 6, phone: false, dark: isDark() });
  let region: Region = { x: 0, y: 0, w: 0, h: 0 };
  let raf = 0;
  let running = false;
  let last = 0;
  let clipDirty = true;
  let clipAt = 0;
  let frames = 0, frameMs = 0, clipMs = 0, clipRuns = 0, lastCells = 0;
  let variant = opts.variant;

  function measure() {
    const el = opts.region;
    if (el) {
      const r = el.getBoundingClientRect();
      region = { x: r.left + el.clientLeft, y: r.top + el.clientTop, w: el.clientWidth, h: el.clientHeight };
    } else {
      region = { x: 0, y: 0, w: document.documentElement.clientWidth, h: window.innerHeight };
    }
    const phone = window.innerWidth < 700;
    const dpr = Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2);
    Object.assign(canvas.style, { left: region.x + "px", top: region.y + "px", width: region.w + "px", height: region.h + "px" });
    canvas.width = Math.max(1, Math.round(region.w * dpr));
    canvas.height = Math.max(1, Math.round(region.h * dpr));
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    const wasPhone = sim.phone;
    sim.resize(region.w, region.h, phone ? 5 : 6, phone);
    if (wasPhone !== phone || !sim.fish.length) sim.setVariant(variant);
    clipDirty = true;
    if (synced) sync();
  }

  function clips() {
    const t0 = performance.now();
    sim.dark = isDark();
    sim.setClips(collectClipRects(opts.clipRoot, region));
    clipDirty = false;
    clipAt = t0;
    clipMs += performance.now() - t0;
    clipRuns++;
  }

  function paint() {
    if (!ctx) return;
    ctx.clearRect(0, 0, region.w, region.h);
    // A dialog is open: the pond goes quiet under it.
    if (document.querySelector('[aria-modal="true"]')) return;
    const C = sim.C;
    const cells = sim.cells();
    lastCells = cells.length;
    const groups = new Map<string, number[]>();
    for (const c of cells) {
      const key = c.color + "|" + c.alpha.toFixed(2);
      let g = groups.get(key);
      if (!g) groups.set(key, (g = []));
      g.push(c.index);
    }
    for (const [key, list] of groups) {
      const [color, al] = key.split("|");
      ctx.fillStyle = color;
      ctx.globalAlpha = Number(al);
      ctx.beginPath();
      for (const q of list) ctx.rect((q % sim.cols) * C + 0.5, ((q / sim.cols) | 0) * C + 0.5, C - 1, C - 1);
      ctx.fill();
    }
    ctx.fillStyle = sim.wakeColor;
    for (const m of sim.marks()) {
      ctx.globalAlpha = m.alpha;
      ctx.fillRect(m.x + 1, m.y + 1, C - 2, C - 2);
    }
    ctx.globalAlpha = 1;
  }

  function loop(ts: number) {
    raf = 0;
    if (!running) return;
    raf = requestAnimationFrame(loop);
    // About 30 steps a second: calm koi, half the work.
    if (ts - last < 30) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0.033);
    last = ts;
    const t0 = performance.now();
    if (clipDirty || t0 - clipAt > 1000) clips();
    sim.step(dt);
    paint();
    frames++;
    frameMs += performance.now() - t0;
  }

  const live = () => root.dataset.motion !== "paused" && !document.hidden && region.w > 0 && (sim.fishCount > 0 || !!sim.lily);
  function start() {
    if (running || !live()) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }
  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    ctx?.clearRect(0, 0, region.w, region.h);
  }
  let synced = false;
  function sync() {
    synced = true;
    if (live()) start();
    else stop();
  }

  let lastScroll = opts.region ? opts.region.scrollTop : window.scrollY;
  const onScroll = (e: Event) => {
    clipDirty = true;
    if (opts.region ? e.target === opts.region : e.target === document) {
      const now = opts.region ? opts.region.scrollTop : window.scrollY;
      sim.shift(now - lastScroll);
      lastScroll = now;
    }
  };
  const onPointer = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    sim.mouse.x = e.clientX - region.x;
    sim.mouse.y = e.clientY - region.y;
  };
  const onLeave = () => {
    sim.mouse.x = sim.mouse.y = -1e4;
  };
  let resizeT: ReturnType<typeof setTimeout> | undefined;
  const onResize = () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(measure, 120);
  };
  const ro = typeof ResizeObserver !== "undefined" && opts.region ? new ResizeObserver(onResize) : null;

  measure();
  ro?.observe(opts.region!);
  addEventListener("resize", onResize);
  addEventListener("scroll", onScroll, { capture: true, passive: true });
  addEventListener("pointermove", onPointer, { passive: true });
  document.addEventListener("pointerleave", onLeave);
  document.addEventListener(MOTION_EVENT, sync);
  document.addEventListener("visibilitychange", sync);
  sync();

  window.__koiPond = () => ({
    running,
    variant: variant.id,
    fish: sim.fishCount,
    frames,
    frameMs: frames ? frameMs / frames : 0,
    clipMs: clipRuns ? clipMs / clipRuns : 0,
    cells: lastCells,
  });

  return {
    setVariant(v) {
      if (v.id === variant.id) return;
      variant = v;
      sim.setVariant(v);
      clipDirty = true;
      sync();
    },
    destroy() {
      stop();
      ro?.disconnect();
      clearTimeout(resizeT);
      removeEventListener("resize", onResize);
      removeEventListener("scroll", onScroll, { capture: true });
      removeEventListener("pointermove", onPointer);
      document.removeEventListener("pointerleave", onLeave);
      document.removeEventListener(MOTION_EVENT, sync);
      document.removeEventListener("visibilitychange", sync);
      delete window.__koiPond;
    },
  };
}
