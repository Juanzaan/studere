// ---------------------------------------------------------------------------
// Opus in Ogg (RFC 7845), encoded in the browser with WebCodecs.
//
// A class recorded as m4a or mp3 is already small; decoding it and sending
// it back as 16 kHz WAV makes it about four times larger, which is what a
// student on a weak mobile connection then has to upload. Speech at 24 kbps
// Opus keeps everything a transcription model needs at ~180 KB a minute.
// ---------------------------------------------------------------------------

/** Opus at this bitrate keeps speech clear for transcription. */
const OPUS_BITRATE = 24_000;
/** Ogg Opus granule positions always count 48 kHz samples. */
const GRANULE_RATE = 48_000;
/** Encoder delay of libopus at 48 kHz, used when the encoder gives no header. */
const DEFAULT_PRE_SKIP = 312;
/** Packets per Ogg page: about one second of 20 ms frames. */
const PACKETS_PER_PAGE = 50;

// ── CRC-32 as Ogg uses it (polynomial 0x04C11DB7, not reflected, init 0) ──

let crcTable: Uint32Array | null = null;
function oggCrc(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let r = i << 24;
      for (let j = 0; j < 8; j++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
      crcTable[i] = r >>> 0;
    }
  }
  let crc = 0;
  for (let i = 0; i < bytes.length; i++) crc = ((crc << 8) ^ crcTable[((crc >>> 24) ^ bytes[i]) & 0xff]) >>> 0;
  return crc >>> 0;
}

const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

/** One Ogg page holding whole packets (each packet under 255 * 255 bytes). */
export function oggPage(packets: Uint8Array[], granule: bigint, serial: number, sequence: number, flags: number): Uint8Array {
  const lacing: number[] = [];
  for (const p of packets) {
    let n = p.length;
    while (n >= 255) { lacing.push(255); n -= 255; }
    lacing.push(n);
  }
  if (lacing.length > 255) throw new Error("Too many segments for one Ogg page");
  const bodyLength = packets.reduce((s, p) => s + p.length, 0);
  const page = new Uint8Array(27 + lacing.length + bodyLength);
  const view = new DataView(page.buffer);
  page.set(ascii("OggS"), 0);
  page[4] = 0; // version
  page[5] = flags; // 1 continued, 2 first page, 4 last page
  view.setBigUint64(6, granule, true);
  view.setUint32(14, serial, true);
  view.setUint32(18, sequence, true);
  // bytes 22..25: CRC, filled in below over the page with this field at 0
  page[26] = lacing.length;
  page.set(lacing, 27);
  let offset = 27 + lacing.length;
  for (const p of packets) { page.set(p, offset); offset += p.length; }
  view.setUint32(22, oggCrc(page), true);
  return page;
}

/** The identification header (OpusHead) for a mono stream. */
export function opusHead(inputRate: number, preSkip = DEFAULT_PRE_SKIP): Uint8Array {
  const head = new Uint8Array(19);
  const view = new DataView(head.buffer);
  head.set(ascii("OpusHead"), 0);
  head[8] = 1; // version
  head[9] = 1; // channels
  view.setUint16(10, preSkip, true);
  view.setUint32(12, inputRate, true);
  view.setInt16(16, 0, true); // output gain
  head[18] = 0; // channel mapping family: mono/stereo
  return head;
}

function opusTags(): Uint8Array {
  const vendor = ascii("studere");
  const tags = new Uint8Array(8 + 4 + vendor.length + 4);
  const view = new DataView(tags.buffer);
  tags.set(ascii("OpusTags"), 0);
  view.setUint32(8, vendor.length, true);
  tags.set(vendor, 12);
  view.setUint32(12 + vendor.length, 0, true); // no comments
  return tags;
}

/** Encoded Opus packets with their length in 48 kHz samples. */
export type OpusPacket = { data: Uint8Array; samples48k: number };

/** Wrap Opus packets in an Ogg file. */
export function muxOggOpus(packets: OpusPacket[], head: Uint8Array): Blob {
  const serial = (Math.random() * 0xffffffff) >>> 0;
  const pages: Uint8Array[] = [
    oggPage([head], BigInt(0), serial, 0, 0x02),
    oggPage([opusTags()], BigInt(0), serial, 1, 0),
  ];
  const preSkip = new DataView(head.buffer, head.byteOffset).getUint16(10, true);
  let granule = BigInt(preSkip);
  let sequence = 2;
  for (let i = 0; i < packets.length; i += PACKETS_PER_PAGE) {
    const group = packets.slice(i, i + PACKETS_PER_PAGE);
    for (const p of group) granule += BigInt(p.samples48k);
    const last = i + PACKETS_PER_PAGE >= packets.length;
    pages.push(oggPage(group.map((p) => p.data), granule, serial, sequence++, last ? 0x04 : 0));
  }
  return new Blob(pages as BlobPart[], { type: "audio/ogg" });
}

// ── Encoding ─────────────────────────────────────────────────────────────

type OpusConfig = { codec: "opus"; sampleRate: number; numberOfChannels: 1; bitrate: number };

/**
 * The Opus config this browser can encode, preferring the rate the samples
 * are already at; null when WebCodecs audio encoding is not available.
 */
export async function supportedOpusConfig(preferredRate: number): Promise<OpusConfig | null> {
  if (typeof AudioEncoder === "undefined" || typeof AudioData === "undefined") return null;
  for (const sampleRate of [preferredRate, GRANULE_RATE]) {
    const config: OpusConfig = { codec: "opus", sampleRate, numberOfChannels: 1, bitrate: OPUS_BITRATE };
    try {
      const { supported } = await AudioEncoder.isConfigSupported(config);
      if (supported) return config;
    } catch {
      // An unsupported config can throw instead of answering; try the next one.
    }
  }
  return null;
}

/** Encode mono samples (at `config.sampleRate`) into an Ogg Opus file. */
export async function encodeOggOpus(samples: Float32Array, config: OpusConfig): Promise<Blob> {
  const packets: OpusPacket[] = [];
  let head: Uint8Array | null = null;
  let failure: unknown = null;

  const encoder = new AudioEncoder({
    output: (chunk, meta) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      const micros = chunk.duration ?? 20_000;
      packets.push({ data, samples48k: Math.round((micros * GRANULE_RATE) / 1_000_000) });
      const description = meta?.decoderConfig?.description;
      if (!head && description) {
        const bytes = ArrayBuffer.isView(description)
          ? new Uint8Array(description.buffer, description.byteOffset, description.byteLength)
          : new Uint8Array(description as ArrayBuffer);
        // Some browsers hand over a full OpusHead; use its pre-skip when they do.
        if (bytes.length >= 19 && String.fromCharCode(...bytes.slice(0, 8)) === "OpusHead") head = bytes.slice(0, 19);
      }
    },
    error: (e) => { failure = e; },
  });
  encoder.configure(config);

  const block = config.sampleRate; // one second per AudioData
  for (let start = 0; start < samples.length; start += block) {
    const frame = samples.subarray(start, Math.min(start + block, samples.length));
    const data = new AudioData({
      format: "f32",
      sampleRate: config.sampleRate,
      numberOfFrames: frame.length,
      numberOfChannels: 1,
      timestamp: Math.round((start / config.sampleRate) * 1_000_000),
      data: frame.slice(),
    });
    encoder.encode(data);
    data.close();
  }
  await encoder.flush();
  encoder.close();
  if (failure) throw failure instanceof Error ? failure : new Error("Opus encoding failed");
  if (!packets.length) throw new Error("Opus encoding produced no audio");

  return muxOggOpus(packets, head ?? opusHead(config.sampleRate));
}
