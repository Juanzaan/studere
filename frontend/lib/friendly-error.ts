/**
 * Turns an error into a sentence a student can act on, in Spanish. Browser
 * and network errors arrive in English ("Failed to fetch", "The source image
 * could not be decoded."); messages the app wrote itself pass through.
 */
export function friendlyError(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const text = message.trim();
  if (!text) return "Algo salió mal. Probá de nuevo.";
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(text)) {
    return "No pudimos conectar con el servidor. Revisá tu conexión y probá de nuevo, o pegá el texto en Notas.";
  }
  if (/could not be decoded|decode|invalidstateerror/i.test(text) || (error instanceof DOMException && error.name === "InvalidStateError")) {
    return "No pudimos abrir esa imagen. Probá con una foto JPG o PNG.";
  }
  if (/aborted|timeout/i.test(text)) {
    return "El servidor tardó demasiado en responder. Probá de nuevo en un rato.";
  }
  // English text we did not write: do not show it as is.
  if (/^[\x00-\x7F]+$/.test(text) && /\b(the|failed|error|unexpected|cannot|could not)\b/i.test(text)) {
    return "Algo salió mal. Probá de nuevo.";
  }
  return text.replace(/\.+$/, "") + ".";
}
