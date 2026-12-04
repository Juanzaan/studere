import { describe, expect, it } from "vitest";
import { matchesQuery } from "@/lib/search";
import { localDayKey, shiftLocalDay } from "@/lib/local-date";

describe("matchesQuery", () => {
  it("ignores accents and case", () => {
    expect(matchesQuery(["Clase 14: árboles AVL"], "arboles")).toBe(true);
    expect(matchesQuery(["Álgebra Lineal"], "ALGEBRA")).toBe(true);
  });
  it("needs every word, anywhere in the fields", () => {
    expect(matchesQuery(["Árboles AVL", "Programación 3"], "avl programacion")).toBe(true);
    expect(matchesQuery(["Árboles AVL"], "avl grafos")).toBe(false);
  });
  it("an empty query matches", () => {
    expect(matchesQuery(["x"], "  ")).toBe(true);
  });
});

describe("local days", () => {
  it("uses the local calendar day, not the UTC one", () => {
    const evening = new Date(2026, 11, 3, 22, 30);
    expect(localDayKey(evening)).toBe("2026-12-03");
  });
  it("shifts across months", () => {
    expect(shiftLocalDay("2026-12-01", -1)).toBe("2026-11-30");
  });
});
