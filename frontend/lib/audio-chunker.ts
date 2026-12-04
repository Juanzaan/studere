// ---------------------------------------------------------------------------
// Audio chunking: decodes audio in the browser, resamples to 16kHz mono and
// splits it into WAV chunks small enough for a serverless request body.
// ---------------------------------------------------------------------------

import { AUDIO_LIMITS } from './constants';

const TARGET_SAMPLE_RATE = 16000;
const MAX_CHUNK_SECONDS = 100; // 100 s of 16 kHz mono PCM ≈ 3.2 MB, under the ~4.5 MB body cap
/** Files up to this size are sent untouched, without decoding. */
const PASSTHROUGH_MAX_BYTES = AUDIO_LIMITS.PASSTHROUGH_MAX_MB * 1024 * 1024;
const MAX_AUDIO_DURATION_SECONDS = AUDIO_LIMITS.MAX_DURATION_MIN * 60;

/** Decode an audio/video file into an AudioBuffer. */
async function decodeFile(file: File): Promise<AudioBuffer> {
  const arrayBuffer = await file.arrayBuffer();
  const audioCtx = new AudioContext();
  const decoded = await audioCtx.decodeAudioData(arrayBuffer);
  await audioCtx.close();
  return decoded;
}

/** Resample an AudioBuffer to 16kHz mono using OfflineAudioContext. */
async function resampleToMono16k(audioBuffer: AudioBuffer): Promise<Float32Array> {
  const outLength = Math.ceil(audioBuffer.duration * TARGET_SAMPLE_RATE);
  const offlineCtx = new OfflineAudioContext(1, outLength, TARGET_SAMPLE_RATE);
  const source = offlineCtx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(offlineCtx.destination);
  source.start();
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
 * Split an audio/video file into WAV chunks of ~100 s each.
 * If the file is small enough, returns a single-element array with the original.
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
  
  const durationSec = audioBuffer.duration;
  
  // Check duration limit
  if (durationSec > MAX_AUDIO_DURATION_SECONDS) {
    const maxMinutes = Math.floor(MAX_AUDIO_DURATION_SECONDS / 60);
    const actualMinutes = Math.floor(durationSec / 60);
    throw new Error(`El audio dura ${actualMinutes} min y en la demo el máximo es ${maxMinutes} min. Recortalo o subí una parte.`);
  }

  onProgress?.(`Audio: ${Math.round(durationSec / 60)} minutos. Preparando segmentos...`);
  const monoSamples = await resampleToMono16k(audioBuffer);

  const samplesPerChunk = MAX_CHUNK_SECONDS * TARGET_SAMPLE_RATE;
  const chunks: AudioChunk[] = [];
  const totalChunks = Math.ceil(monoSamples.length / samplesPerChunk);

  for (let i = 0; i < totalChunks; i++) {
    const start = i * samplesPerChunk;
    const end = Math.min(start + samplesPerChunk, monoSamples.length);
    const segment = monoSamples.slice(start, end);

    onProgress?.(`Codificando segmento ${i + 1} de ${totalChunks}...`);
    const wavBlob = encodeWav(segment);
    const wavFile = new File([wavBlob], `chunk-${i}.wav`, { type: "audio/wav" });

    chunks.push({ file: wavFile, index: i, total: totalChunks, startSec: i * MAX_CHUNK_SECONDS });
  }

  return chunks;
}
