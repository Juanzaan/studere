// ---------------------------------------------------------------------------
// Audio chunking: decodes audio in the browser and splits it into parts
// small enough for a serverless request body. Each part is encoded as Opus
// (~180 KB a minute) where the browser can, and as 16 kHz WAV (~1.9 MB a
// minute) where it cannot.
// ---------------------------------------------------------------------------

import { AUDIO_LIMITS } from './constants';
import { encodeOggOpus, supportedOpusConfig } from './ogg-opus';

const TARGET_SAMPLE_RATE = 16000;
const WAV_CHUNK_SECONDS = 100; // 100 s of 16 kHz mono PCM ≈ 3.2 MB, under the ~4.5 MB body cap
const OPUS_CHUNK_SECONDS = 300; // 5 min of 24 kbps Opus ≈ 0.9 MB: fewer, smaller uploads
/** Files up to this size are sent untouched, without decoding. */
const PASSTHROUGH_MAX_BYTES = AUDIO_LIMITS.PASSTHROUGH_MAX_MB * 1024 * 1024;
const MAX_AUDIO_DURATION_SECONDS = AUDIO_LIMITS.MAX_DURATION_MIN * 60;
/**
 * Audio up to this much over the limit is trimmed to the limit instead of
 * refused: the recorder's own auto-stop can overshoot when the browser
 * throttles timers (phone screen off, tab in the background).
 */
const OVERSHOOT_GRACE_SECONDS = 120;

/** Decode an audio/video file into an AudioBuffer. */
async function decodeFile(file: File): Promise<AudioBuffer> {
  const arrayBuffer = await file.arrayBuffer();
  const audioCtx = new AudioContext();
  const decoded = await audioCtx.decodeAudioData(arrayBuffer);
  await audioCtx.close();
  return decoded;
}

/**
 * Resample one stretch of an AudioBuffer to mono at `rate`. Working a part at
 * a time keeps memory to one part instead of the whole class.
 */
async function resampleWindow(audioBuffer: AudioBuffer, startSec: number, seconds: number, rate: number): Promise<Float32Array> {
  const outLength = Math.max(1, Math.ceil(seconds * rate));
  const offlineCtx = new OfflineAudioContext(1, outLength, rate);
  const source = offlineCtx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(offlineCtx.destination);
  source.start(0, startSec, seconds);
  const rendered = await offlineCtx.startRendering();
  return rendered.getChannelData(0);
}

/** Write a string into a DataView at a given offset. */
function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/** Encode a Float32Array of mono 16kHz PCM samples into a WAV Blob. */
function encodeWav(samples: Float32Array): Blob {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  writeString(view, 0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(view, 8, "WAVE");
  writeString(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, TARGET_SAMPLE_RATE, true);
  view.setUint32(28, TARGET_SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeString(view, 36, "data");
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export type AudioChunk = {
  /** Where this chunk starts in the original recording, in seconds. */
  startSec: number;
  file: File;
  index: number;
  total: number;
};

/**
 * Split an audio/video file into Opus parts of ~5 min (WAV parts of ~100 s
 * where the browser cannot encode Opus). If the file is small enough,
 * returns a single-element array with the original.
 */
export async function chunkAudioFile(
  file: File,
  onProgress?: (message: string) => void,
): Promise<AudioChunk[]> {
  
  if (file.size > AUDIO_LIMITS.ABSOLUTE_MAX_MB * 1024 * 1024) {
    throw new Error(`El archivo pesa más de ${AUDIO_LIMITS.ABSOLUTE_MAX_MB} MB. Recortalo o subí solo el audio.`);
  }

  if (file.size <= PASSTHROUGH_MAX_BYTES) {
    return [{ file, index: 0, total: 1, startSec: 0 }];
  }
  onProgress?.("Decodificando audio...");
  
  let audioBuffer: AudioBuffer;
  try {
    audioBuffer = await decodeFile(file);
  } catch (error) {
    throw new Error(`No se pudo decodificar el audio. El archivo puede estar corrupto o en un formato no soportado. Error: ${error instanceof Error ? error.message : 'Unknown'}`);
  }
  
  const fullDurationSec = audioBuffer.duration;

  // Check duration limit
  if (fullDurationSec > MAX_AUDIO_DURATION_SECONDS + OVERSHOOT_GRACE_SECONDS) {
    const maxMinutes = Math.floor(MAX_AUDIO_DURATION_SECONDS / 60);
    const actualMinutes = Math.floor(fullDurationSec / 60);
    throw new Error(`El audio dura ${actualMinutes} min y en la demo el máximo es ${maxMinutes} min. Recortalo o subí una parte.`);
  }
  const durationSec = Math.min(fullDurationSec, MAX_AUDIO_DURATION_SECONDS);

  onProgress?.(`Audio: ${Math.round(durationSec / 60)} minutos. Preparando las partes...`);
  const opus = await supportedOpusConfig(TARGET_SAMPLE_RATE);
  const chunkSeconds = opus ? OPUS_CHUNK_SECONDS : WAV_CHUNK_SECONDS;
  const rate = opus?.sampleRate ?? TARGET_SAMPLE_RATE;
  const totalChunks = Math.max(1, Math.ceil(durationSec / chunkSeconds));
  const chunks: AudioChunk[] = [];

  for (let i = 0; i < totalChunks; i++) {
    const startSec = i * chunkSeconds;
    const seconds = Math.min(chunkSeconds, durationSec - startSec);
    onProgress?.(`Preparando la parte ${i + 1} de ${totalChunks}...`);
    const samples = await resampleWindow(audioBuffer, startSec, seconds, rate);
    let file: File;
    if (opus) {
      try {
        file = new File([await encodeOggOpus(samples, opus)], `chunk-${i}.ogg`, { type: "audio/ogg" });
      } catch {
        // An encoder that fails mid-way: this part goes as WAV instead.
        const pcm = rate === TARGET_SAMPLE_RATE ? samples : await resampleWindow(audioBuffer, startSec, seconds, TARGET_SAMPLE_RATE);
        file = new File([encodeWav(pcm)], `chunk-${i}.wav`, { type: "audio/wav" });
      }
    } else {
      file = new File([encodeWav(samples)], `chunk-${i}.wav`, { type: "audio/wav" });
    }
    chunks.push({ file, index: i, total: totalChunks, startSec });
  }

  return chunks;
}
