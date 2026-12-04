/**
 * One pond per page. Each route gets its own koi: palette, how many (on a
 * desktop and on a phone), size, mood and at most one special element. Tune
 * them here; the engine (`pond-engine.ts`) only reads this table.
 *
 * Rules the table keeps (tested in `koi-pond.test.ts`): at most 2 koi on a
 * phone, at most 6 on a desktop, and no pond on the study screen.
 */

/** Koi varieties. Each has a body colour and a patch colour, for light and dark themes. */
export type KoiKind = "kohaku" | "sumi" | "ogon" | "asagi" | "utsuri" | "lavanda" | "menta";

/**
 * - `lily`: a lily pad drifts on the surface and the koi pass under it.
 * - `school`: small koi that keep close together and turn as one.
 * - `big`: one koi, half again as long, slower.
 * - `rain`: now and then a drop rings the water where nothing is written.
 */
export type PondSpecial = "none" | "lily" | "school" | "big" | "rain";

export interface PondVariant {
  id: string;
  /** What the pond is meant to feel like, for whoever tunes it. */
  mood: string;
  kinds: KoiKind[];
  /** Koi on screens 700 px and wider. */
  desktop: number;
  /** Koi on phones (narrower than 700 px). */
  phone: number;
  /** Length multiplier (1 = the landing's koi). */
  size: number;
  /** Speed multiplier (1 = the landing's koi, about 90 px/s). */
  speed: number;
  special: PondSpecial;
  /** Opacity of the koi; app pages sit below the landing's 0.92. */
  alpha: number;
  /** Whether a koi now and then surfaces over a card's rim. */
  surface: boolean;
}

/** [body, patch]. Light colours are the landing's; dark ones are lifted so they read on #1A1714. */
export const KOI_PALETTES: Record<KoiKind, { light: [string, string]; dark: [string, string] }> = {
  kohaku: { light: ["#B8741F", "#F4EFE6"], dark: ["#D98B3D", "#F2E6D4"] },
  sumi: { light: ["#2A231C", "#EFC75F"], dark: ["#8C7E70", "#E8B84A"] },
  ogon: { light: ["#EFC75F", "#B8741F"], dark: ["#E8B84A", "#C9973A"] },
  asagi: { light: ["#5E7486", "#C8693A"], dark: ["#8FA7B8", "#E08A5A"] },
  utsuri: { light: ["#2A231C", "#FBF8F2"], dark: ["#F2E6D4", "#4A3F35"] },
  // Pastels for the night: the auth pages are always dark.
  lavanda: { light: ["#8C7AAE", "#E7C2A4"], dark: ["#B7A6D9", "#F2C4A0"] },
  menta: { light: ["#5F8F7A", "#F2E6D4"], dark: ["#A8D5C2", "#F2E6D4"] },
};

export const POND_VARIANTS: Record<string, PondVariant | null> = {
  inicio: { id: "inicio", mood: "the home pond: a small mixed group, the liveliest", kinds: ["kohaku", "sumi", "kohaku", "ogon"], desktop: 4, phone: 1, size: 1, speed: 1, special: "none", alpha: 0.85, surface: true },
  biblioteca: { id: "biblioteca", mood: "shelves of water lilies: two calm asagi under a drifting pad", kinds: ["asagi", "asagi"], desktop: 2, phone: 1, size: 1, speed: 0.75, special: "lily", alpha: 0.8, surface: true },
  destacadas: { id: "destacadas", mood: "the gold ones, like the stars you gave", kinds: ["ogon", "ogon"], desktop: 2, phone: 1, size: 1, speed: 0.85, special: "none", alpha: 0.9, surface: true },
  proximos: { id: "proximos", mood: "a school heading somewhere, like what comes next", kinds: ["kohaku", "asagi", "kohaku", "asagi", "kohaku"], desktop: 5, phone: 2, size: 0.62, speed: 1.1, special: "school", alpha: 0.8, surface: false },
  estadisticas: { id: "estadisticas", mood: "black and white, precise, a little brisk", kinds: ["utsuri", "utsuri", "sumi"], desktop: 3, phone: 1, size: 0.9, speed: 1.15, special: "none", alpha: 0.75, surface: true },
  integraciones: { id: "integraciones", mood: "one big kohaku, waiting for what is being built", kinds: ["kohaku"], desktop: 1, phone: 1, size: 1.5, speed: 0.55, special: "big", alpha: 0.85, surface: true },
  plan: { id: "plan", mood: "a single slow gold koi; nothing to distract from the decision", kinds: ["ogon"], desktop: 1, phone: 0, size: 1.1, speed: 0.6, special: "none", alpha: 0.85, surface: false },
  cuenta: { id: "cuenta", mood: "pastel koi at night, with drops on the water", kinds: ["lavanda", "menta"], desktop: 2, phone: 1, size: 1, speed: 0.8, special: "rain", alpha: 0.8, surface: false },
  legal: { id: "legal", mood: "one small dark koi in the margin while you read", kinds: ["sumi"], desktop: 1, phone: 0, size: 0.8, speed: 0.6, special: "none", alpha: 0.7, surface: false },
  perdido: { id: "perdido", mood: "the 404: one lost koi and a lily pad", kinds: ["kohaku"], desktop: 1, phone: 1, size: 1.25, speed: 0.7, special: "lily", alpha: 0.9, surface: false },
  // The study screen stays still: people read, answer quizzes and flip cards there.
  estudio: null,
};

/** Path prefix → variant id. First match wins. */
export const POND_ROUTES: Array<[prefix: string, variant: keyof typeof POND_VARIANTS]> = [
  ["/dashboard", "inicio"],
  ["/library", "biblioteca"],
  ["/starred", "destacadas"],
  ["/upcoming", "proximos"],
  ["/analytics", "estadisticas"],
  ["/integrations", "integraciones"],
  ["/billing", "plan"],
  ["/sessions", "estudio"],
  ["/sign-in", "cuenta"],
  ["/sign-up", "cuenta"],
  ["/privacy", "legal"],
  ["/terms", "legal"],
  ["/en/privacy", "legal"],
  ["/en/terms", "legal"],
  ["*", "perdido"],
];

/** The pond for a path, or null where there is none. Unknown paths get the 404 pond. */
export function pondVariantFor(pathname: string): PondVariant | null {
  const path = pathname.split(/[?#]/)[0];
  for (const [prefix, id] of POND_ROUTES) {
    if (prefix === "*" || path === prefix || path.startsWith(prefix + "/")) return POND_VARIANTS[id];
  }
  return null;
}
