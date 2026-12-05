/**
 * The app's koi pond: the landing's pixel koi (`public/landing.html`, "Pond")
 * on one canvas over a page region, made for pages where people work.
 *
 * - Koi are stamped into a grid of square cells, like the landing.
 * - A mask built from the page says where they may show: every cell that
 *   touches text, a control, an image or a card is blocked.
 * - A koi is either a whole fish or not there: when any noticeable part of
 *   it would be cut by the mask (or the pond's edge) it fades out in 300 ms,
 *   and it fades back in only when its whole body is in open water. No
 *   half-hidden fragments.
 * - Koi steer toward "open water": gaps in the page big enough for a whole
 *   body. A page with no such gap shows no koi at all.
 * - About 30 steps a second; painting touches only the cells a koi covers.
 *
 * `PondSim` is the pure part (tested); `createPond` wires it to a canvas,
 * the page and the pause switch.
 */

import { KOI_PALETTES, type PondVariant } from "./pond-config";
import { MOTION_EVENT } from "./motion-pref";

export const CELL_FREE = 0;
export const CELL_BLOCKED = 1;

export interface ClipRect {
  l: number;
  t: number;
  r: number;
  b: number;
  /** A surface (panel, card, row) rather than text or a control. */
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
export function buildMask(rects: ClipRect[], cols: number, rows: number, C: number): Uint8Array {
  const mask = new Uint8Array(cols * rows);
  for (const c of rects) {
    const i0 = Math.max(0, Math.floor(c.l / C));
    const i1 = Math.min(cols - 1, Math.ceil(c.r / C) - 1);
    const j0 = Math.max(0, Math.floor(c.t / C));
    const j1 = Math.min(rows - 1, Math.ceil(c.b / C) - 1);
    for (let j = j0; j <= j1; j++) mask.fill(CELL_BLOCKED, j * cols + i0, j * cols + i1 + 1);
  }
  return mask;
}

/**
 * Open water: for each cell, how many cells to the nearest blocked cell or
 * the pond's edge (chessboard distance; blocked cells are 0). Two passes.
 */
export function openWater(mask: Uint8Array, cols: number, rows: number): Uint16Array {
  const d = new Uint16Array(cols * rows);
  const at = (i: number, j: number) => (i < 0 || j < 0 || i >= cols || j >= rows ? 0 : d[j * cols + i]);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      if (mask[k] !== CELL_FREE) continue;
      d[k] = Math.min(at(i - 1, j), at(i - 1, j - 1), at(i, j - 1), at(i + 1, j - 1)) + 1;
    }
  }
  for (let j = rows - 1; j >= 0; j--) {
    for (let i = cols - 1; i >= 0; i--) {
      const k = j * cols + i;
      if (mask[k] !== CELL_FREE) continue;
      d[k] = Math.min(d[k], at(i + 1, j) + 1, at(i + 1, j + 1) + 1, at(i, j + 1) + 1, at(i - 1, j + 1) + 1);
    }
  }
  return d;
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
  /** 0..1: how much of the koi is drawn (fades, never pops). */
  vis: number;
  /** Whether the whole body was clear of the page on the last paint. */
  clear: boolean;
  /** Share of the body's cells cut by the page on the last paint. */
  cut: number;
  /** Where in open water it is heading, in px. */
  home: { x: number; y: number } | null;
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
/** Phones: px along each side where koi stay hidden. */
const PHONE_GUTTER = 24;
/** Fade in or out over this many seconds. */
const FADE = 0.3;
/** A visible koi starts fading once more than this share of it is cut (a fin tip, no more). */
const CUT_HIDE = 0.02;
/** Extra cells of open water a koi needs around its body to appear or settle, so it has room to turn. */
const ROOM = 2;

export class PondSim {
  W = 0;
  H = 0;
  C = 6;
  cols = 0;
  rows = 0;
  phone = false;
  dark = false;
  mask: Uint8Array = new Uint8Array(0);
  /** Distance (cells) to the nearest content or edge; see `openWater`. */
  water: Uint16Array = new Uint16Array(0);
  variant: PondVariant | null = null;
  fish: Fish[] = [];
  wake: { x: number; y: number; a: number; life: number }[] = [];
  rings: Ring[] = [];
  lily: { x: number; y: number; ax: number; ay: number; ph: number; vis: number } | null = null;
  mouse = { x: -1e4, y: -1e4 };
  t = 0;
  /** Cells deep enough for a whole koi, as candidate homes. */
  private homes: number[] = [];
  private nextDrop = 2;
  private rand: () => number;
  private val = new Float32Array(0);
  private col = new Int16Array(0);
  private touched: number[] = [];
  private stamped = 0;
  private cutCells = 0;
  private seen = new Set<number>();

  constructor(o: SimOptions) {
    this.rand = rng(o.seed ?? (Math.random() * 1e9) | 0);
    this.dark = o.dark;
    this.resize(o.width, o.height, o.cell, o.phone);
  }

  get fishCount() {
    return this.fish.length;
  }

  /** Whether any gap on the page is big enough for a whole koi. */
  get hasOpenWater() {
    return this.homes.length > 0;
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
    this.setClips([]);
    for (const f of this.fish) {
      f.x = Math.min(Math.max(f.x, 0), w);
      f.y = Math.min(Math.max(f.y, 0), h);
    }
    if (changed && this.variant) this.setVariant(this.variant);
  }

  /** Half a body plus fins, in cells: the open water a koi needs around its middle. */
  private need(len: number, r: number) {
    return Math.ceil((len * 0.85) / 2 + r) + 1;
  }

  setClips(rects: ClipRect[]) {
    // On a phone the side gutters are a few pixels wide: keep koi out of them.
    const all = this.phone
      ? [...rects, { l: -1, t: -1, r: PHONE_GUTTER, b: this.H + 1, card: false }, { l: this.W - PHONE_GUTTER, t: -1, r: this.W + 1, b: this.H + 1, card: false }]
      : rects;
    this.mask = buildMask(all, this.cols, this.rows, this.C);
    this.water = openWater(this.mask, this.cols, this.rows);
    let need = 0;
    for (const f of this.fish) need = Math.max(need, this.need(f.len, f.r) + ROOM);
    if (!this.fish.length) need = 9;
    this.homes = [];
    for (let k = 0; k < this.water.length; k++) if (this.water[k] >= need) this.homes.push(k);
    // A home that went under the page: pick another.
    for (const f of this.fish) if (f.home && this.waterAt(f.home.x, f.home.y) < need) f.home = null;
    if (this.lily && this.waterAt(this.lily.ax, this.lily.ay) < 6) this.placeLily();
  }

  setVariant(v: PondVariant) {
    this.variant = v;
    const n = this.phone ? v.phone : v.desktop;
    this.fish = [];
    this.wake = [];
    for (let i = 0; i < n; i++) this.fish.push(this.spawn(i, v));
    this.lily = null;
    if (v.special === "lily") {
      this.lily = { x: 0, y: 0, ax: 0, ay: 0, ph: this.rand() * 6, vis: 0 };
      this.placeLily();
    }
    this.setClipsFromMask();
  }

  /** Recompute homes for the new koi sizes without re-reading the page. */
  private setClipsFromMask() {
    let need = 9;
    for (const f of this.fish) need = Math.max(need, this.need(f.len, f.r) + ROOM);
    this.homes = [];
    for (let k = 0; k < this.water.length; k++) if (this.water[k] >= need) this.homes.push(k);
  }

  private placeLily() {
    const L = this.lily;
    if (!L) return;
    const cands: number[] = [];
    for (let k = 0; k < this.water.length; k++) if (this.water[k] >= 7) cands.push(k);
    if (!cands.length) {
      L.ax = L.ay = -1e4;
      return;
    }
    const k = cands[(this.rand() * cands.length) | 0];
    L.ax = ((k % this.cols) + 0.5) * this.C;
    L.ay = (((k / this.cols) | 0) + 0.5) * this.C;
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
      vis: 0,
      clear: false,
      cut: 1,
      home: null,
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

  private waterAt(x: number, y: number) {
    const i = Math.floor(x / this.C);
    const j = Math.floor(y / this.C);
    if (i < 0 || j < 0 || i >= this.cols || j >= this.rows) return 0;
    return this.water[j * this.cols + i];
  }

  /** A home in open water, the nearest of a few random picks. */
  private pickHome(f: Fish) {
    if (!this.homes.length) return null;
    let best: { x: number; y: number } | null = null;
    let bd = Infinity;
    for (let n = 0; n < 6; n++) {
      const k = this.homes[(this.rand() * this.homes.length) | 0];
      const x = ((k % this.cols) + 0.5) * this.C, y = (((k / this.cols) | 0) + 0.5) * this.C;
      const d = Math.hypot(x - f.x, y - f.y) + this.rand() * 80;
      if (d < bd) {
        bd = d;
        best = { x, y };
      }
    }
    return best;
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
    const { W, H, C } = this;
    const lead = this.fish[0];
    for (let i = 0; i < this.fish.length; i++) {
      const f = this.fish[i];
      const need = this.need(f.len, f.r);
      // Whole or nothing: fade in only when the whole body is clear and the koi
      // is in open water (not just passing a gap on its way there), fade out as
      // soon as a noticeable part of it is cut.
      const show = f.vis > 0 ? f.cut <= CUT_HIDE : f.clear && this.waterAt(f.x, f.y) >= need + ROOM;
      const target = this.homes.length && show ? 1 : 0;
      if (target > f.vis) f.vis = Math.min(1, f.vis + dt / FADE);
      else if (target < f.vis) f.vis = Math.max(0, f.vis - dt / FADE);

      let desired: number;
      let speed = f.sp;
      // Keep a loose wedge behind the first koi, but only while the slot is in
      // open water: a follower never chases its slot under the page.
      let slot: { x: number; y: number } | null = null;
      if (v.special === "school" && i > 0 && lead && lead.vis > 0.5) {
        const side = i % 2 ? 1 : -1;
        const back = Math.ceil(i / 2) * 26;
        const sx = lead.x - Math.cos(lead.a) * back - Math.sin(lead.a) * side * 18 * Math.ceil(i / 2);
        const sy = lead.y - Math.sin(lead.a) * back + Math.cos(lead.a) * side * 18 * Math.ceil(i / 2);
        if (this.waterAt(sx, sy) >= need && this.waterAt(f.x, f.y) >= need) slot = { x: sx, y: sy };
      }
      if (slot) {
        desired = Math.atan2(slot.y - f.y, slot.x - f.x);
        const d = Math.hypot(slot.x - f.x, slot.y - f.y);
        speed = f.sp * Math.min(1.6, 0.7 + d / 60);
      } else {
        f.turn += (this.rand() - 0.5) * dt * 4;
        f.turn *= 0.97;
        desired = f.a + f.turn;
        // Keep apart from the others.
        let sx = 0, sy = 0;
        for (const g of this.fish) {
          if (g === f) continue;
          const dx = g.x - f.x, dy = g.y - f.y;
          if (dx * dx + dy * dy < 55 * 55) { sx -= dx; sy -= dy; }
        }
        if (sx || sy) desired = Math.atan2(Math.sin(desired) + sy * 0.02, Math.cos(desired) + sx * 0.02);
        const here = this.waterAt(f.x, f.y);
        if (f.vis <= 0 && here < need + ROOM) {
          // Hidden and not yet where it may show: swim to a home in open water.
          // (Climbing to the deepest water nearby could strand it in a gap
          // too narrow to ever show in.)
          if (!f.home || Math.hypot(f.home.x - f.x, f.home.y - f.y) < C * 2) f.home = this.pickHome(f);
          if (f.home) desired = Math.atan2(f.home.y - f.y, f.home.x - f.x);
        } else if (here < need) {
          // Visible and drifting out of open water: head back to the deepest
          // water close by, never straight across the page.
          f.home = null;
          let best = desired, bw = -1;
          for (let k = 0; k < 12; k++) {
            const a2 = desired + (k * Math.PI) / 6;
            const w = this.waterAt(f.x + Math.cos(a2) * C * 3, f.y + Math.sin(a2) * C * 3);
            if (w > bw) { bw = w; best = a2; }
          }
          desired = best;
          speed *= 0.8;
        } else {
          f.home = null;
          // In open water: if the way ahead gets shallow, turn toward deeper water.
          const look = need * C;
          if (this.waterAt(f.x + Math.cos(desired) * look, f.y + Math.sin(desired) * look) < need) {
            let best = desired, bw = -1;
            for (const off of [0.5, -0.5, 1.1, -1.1, 1.8, -1.8, Math.PI]) {
              const a2 = desired + off;
              const w = this.waterAt(f.x + Math.cos(a2) * look, f.y + Math.sin(a2) * look);
              if (w > bw) { bw = w; best = a2; }
            }
            desired = best;
            speed *= 0.8;
          }
        }
        f.dartT -= dt;
        if (f.dartT <= 0) {
          f.dart = 0.35;
          f.dartT = 4 + this.rand() * 6;
        }
      }
      // Give the cursor room: a koi never parks where you point.
      const md = Math.hypot(this.mouse.x - f.x, this.mouse.y - f.y);
      if (md < 90) desired = Math.atan2(f.y - this.mouse.y, f.x - this.mouse.x);
      // Koi arriving from outside swim in first.
      if (!(f.x > -10 && f.x < W + 10 && f.y > -10 && f.y < H + 10) && !f.home) desired = Math.atan2(H / 2 - f.y, W / 2 - f.x);
      if (f.dart > 0) {
        f.dart -= dt;
        speed *= 1.6;
      }
      f.a += wrapA(desired - f.a) * Math.min(1, dt * (v.special === "big" ? 1.2 : 1.8));
      const sp = speed * (1 + 0.15 * Math.sin(this.t * 3 + f.seed));
      f.x += Math.cos(f.a) * sp * dt;
      f.y += Math.sin(f.a) * sp * dt;
      const tr = f.trail;
      if (!tr.length || Math.hypot(tr[0] - f.x, tr[1] - f.y) > C * 0.85) {
        tr.unshift(f.x, f.y);
        if (tr.length > f.len * 2) tr.length = f.len * 2;
      }
      // Wake: a faint V behind the tail, only behind a koi you can see.
      const da = Math.abs(wrapA(f.a - f.pa)) / Math.max(dt, 1e-3);
      f.pa = f.a;
      f.wt -= dt;
      if (f.vis > 0.95 && f.wt <= 0 && tr.length >= 4) {
        f.wt = f.dart > 0 || da > 2 ? 0.08 : 0.16;
        this.wake.push({ x: tr[tr.length - 2], y: tr[tr.length - 1], a: f.a, life: 0.6 });
      }
    }
    if (this.lily) {
      const L = this.lily;
      L.ph += dt * 0.25;
      L.x = L.ax + Math.cos(L.ph) * 14;
      L.y = L.ay + Math.sin(L.ph * 0.8) * 9;
      const ok = this.waterAt(L.x, L.y) >= 5;
      if (ok) L.vis = Math.min(1, L.vis + dt / FADE);
      else L.vis = Math.max(0, L.vis - dt / FADE);
    }
    // Rain: a drop now and then, only in open water.
    if (v.special === "rain" && this.t > this.nextDrop) {
      this.nextDrop = this.t + 2.5 + this.rand() * 3;
      for (let tries = 0; tries < 12; tries++) {
        const x = 30 + this.rand() * (W - 60), y = 30 + this.rand() * (H - 60);
        if (this.waterAt(x, y) >= 6) {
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
      for (let i = (ci | 0) - R; i <= (ci | 0) + R; i++) {
        const dx = i + 0.5 - ci, dy = j + 0.5 - cj;
        if (dx * dx + dy * dy > r * r) continue;
        // Each cell of this koi counts once, however many of its body
        // circles overlap it, so `cut` is a true share of the body.
        const id = (j + 4096) * 16384 + (i + 4096);
        const first = !this.seen.has(id);
        if (first) {
          this.seen.add(id);
          this.stamped++;
        }
        // Off the pond counts as cut, like a cell under the page.
        if (j < 0 || j >= rows || i < 0 || i >= cols) {
          if (first) this.cutCells++;
          continue;
        }
        const q = j * cols + i;
        if (first && this.mask[q] !== CELL_FREE) this.cutCells++;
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

  /** Emits the stamped cells that are in open water, at `alpha`, and clears the grid. */
  private flush(colors: string[], alpha: number, out: PaintCell[]) {
    for (const q of this.touched) {
      if (alpha > 0 && this.mask[q] === CELL_FREE) out.push({ index: q, color: colors[this.col[q]], alpha: this.val[q] >= 0.9 ? alpha : alpha * 0.65 });
      this.val[q] = 0;
    }
    this.touched.length = 0;
  }

  /** Cells to paint this frame, already clipped. Also records how much of each koi is cut. */
  cells(): PaintCell[] {
    const out: PaintCell[] = [];
    const v = this.variant;
    if (!v) return out;
    const colors: string[] = [];
    for (const f of this.fish) {
      this.stamped = this.cutCells = 0;
      this.seen.clear();
      this.drawFish(f, colors);
      f.cut = this.stamped ? this.cutCells / this.stamped : 1;
      f.clear = this.stamped > 0 && this.cutCells === 0;
      // Round to steps of 0.05 so a fade paints in a few batches, not one per cell.
      this.flush(colors, Math.round(v.alpha * f.vis * 20) / 20, out);
    }
    const L = this.lily;
    if (L && L.vis > 0) {
      // Drawn after the koi: they pass under the pad.
      const pal = LILY[this.dark ? "dark" : "light"];
      const b = colors.length;
      colors.push(pal[0], pal[1]);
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
      this.flush(colors, Math.round(v.alpha * L.vis * 20) / 20, out);
    }
    return out;
  }

  /** Wake and ring dots (in px), only in open water. */
  marks(): { x: number; y: number; alpha: number }[] {
    const out: { x: number; y: number; alpha: number }[] = [];
    const C = this.C;
    const ok = (x: number, y: number) => this.waterAt(x, y) >= 2;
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
  /** Koi drawn this frame. */
  shown: number;
  /** Koi drawn this frame while part of the body is cut (should stay 0, or briefly while fading out). */
  partial: number;
  /** Largest cut share among koi drawn this frame. */
  maxCut: number;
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
    shown: sim.fish.filter((f) => f.vis > 0.05).length,
    partial: sim.fish.filter((f) => f.vis > 0.05 && f.cut > 0).length,
    maxCut: Math.max(0, ...sim.fish.filter((f) => f.vis > 0.05).map((f) => f.cut)),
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
