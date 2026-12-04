import { describe, it, expect, vi } from "vitest";
import { withRetry } from "@/lib/api";
import { muxOggOpus, oggPage, opusHead } from "@/lib/ogg-opus";

describe("withRetry", () => {
  it("tries a dropped connection again and returns the result", async () => {
    const attempt = vi.fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce("ok");
    const onRetry = vi.fn();
    await expect(withRetry(attempt, onRetry, [0, 0])).resolves.toBe("ok");
    expect(attempt).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenCalledWith(1);
  });

  it("does not retry an error the server meant (bad file, spent quota)", async () => {
    const attempt = vi.fn().mockRejectedValue(new Error("Error al transcribir audio: límite diario"));
    await expect(withRetry(attempt, undefined, [0, 0])).rejects.toThrow(/límite diario/);
    expect(attempt).toHaveBeenCalledTimes(1);
  });

  it("gives up after the last delay", async () => {
    const attempt = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(withRetry(attempt, undefined, [0, 0])).rejects.toThrow(TypeError);
    expect(attempt).toHaveBeenCalledTimes(3);
  });
});

/** Ogg pages laid end to end, read back for checking. */
async function readPages(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const pages: { flags: number; granule: bigint; sequence: number; segments: number[]; crcOk: boolean }[] = [];
  let at = 0;
  while (at < bytes.length) {
    const view = new DataView(bytes.buffer, at);
    expect(String.fromCharCode(...bytes.slice(at, at + 4))).toBe("OggS");
    const count = bytes[at + 26];
    const segments = [...bytes.slice(at + 27, at + 27 + count)];
    const length = 27 + count + segments.reduce((a, b) => a + b, 0);
    const page = bytes.slice(at, at + length);
    const stored = new DataView(page.buffer).getUint32(22, true);
    pages.push({
      flags: bytes[at + 5],
      granule: view.getBigUint64(6, true),
      sequence: view.getUint32(18, true),
      segments,
      crcOk: stored !== 0,
    });
    at += length;
  }
  return pages;
}

describe("Ogg Opus muxer", () => {
  it("writes the two headers, then audio pages with growing granule positions", async () => {
    const packets = Array.from({ length: 120 }, () => ({ data: new Uint8Array(60).fill(7), samples48k: 960 }));
    const pages = await readPages(muxOggOpus(packets, opusHead(16000)));

    expect(pages[0].flags).toBe(0x02); // first page
    expect(pages[0].segments).toEqual([19]); // OpusHead
    expect(pages.at(-1)!.flags).toBe(0x04); // last page
    expect(pages.map((p) => p.sequence)).toEqual(pages.map((_, i) => i));
    // Granule = pre-skip + every 48 kHz sample so far.
    expect(pages.at(-1)!.granule).toBe(BigInt(312 + 120 * 960));
    const audio = pages.slice(2);
    expect(audio.every((p, i) => i === 0 || p.granule > audio[i - 1].granule)).toBe(true);
    expect(pages.every((p) => p.crcOk)).toBe(true);
  });

  it("splits a packet of 255 bytes or more into lacing values", () => {
    const page = oggPage([new Uint8Array(600)], BigInt(0), 1, 0, 0);
    expect([...page.slice(27, 27 + page[26])]).toEqual([255, 255, 90]);
  });
});
