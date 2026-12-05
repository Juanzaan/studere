/**
 * Inline photos sent to the vision model. Only data URLs are accepted: a
 * remote URL would make the provider fetch an arbitrary address on our
 * behalf. The browser downscales photos to ~1600 px JPEG first, which lands
 * well under the size cap.
 */
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
export const IMAGE_DATA_URL = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

/** Decoded size in bytes of an inline image, or null when it is not a PNG/JPEG/WEBP data URL. */
export function inlineImageBytes(value: unknown): number | null {
  const match = typeof value === "string" ? value.match(IMAGE_DATA_URL) : null;
  return match ? Math.floor((match[2].length * 3) / 4) : null;
}
