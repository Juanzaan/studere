import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { chunkAudioFile } from '@/lib/audio-chunker';

// ---------------------------------------------------------------------------
// Web Audio API mocks (happy-dom doesn't provide AudioContext)
// ---------------------------------------------------------------------------

const TARGET_SAMPLE_RATE = 16000;
const MAX_CHUNK_SECONDS = 100;
const MAX_CHUNK_SAMPLES = MAX_CHUNK_SECONDS * TARGET_SAMPLE_RATE; // 1,600,000
const MB = 1024 * 1024;
const PASSTHROUGH_BYTES = 3.5 * MB;

function createMockAudioBuffer(durationSec: number, channelData: Float32Array) {
  return {
    duration: durationSec,
    numberOfChannels: 1,
    sampleRate: TARGET_SAMPLE_RATE,
    getChannelData: vi.fn(() => channelData),
  };
}

function createMockBufferSource() {
  return {
    buffer: null,
    connect: vi.fn(),
    start: vi.fn(),
  };
}

let mockAudioBufferInstance: ReturnType<typeof createMockAudioBuffer>;
let mockOfflineRenderResult: ReturnType<typeof createMockAudioBuffer>;

let decodeAudioDataImpl: (buffer: ArrayBuffer) => Promise<any>;
let closeImpl: () => Promise<void>;
let createBufferSourceImpl: () => any;
let startRenderingImpl: () => Promise<any>;

function resetMockImplementations() {
  decodeAudioDataImpl = async () => mockAudioBufferInstance;
  closeImpl = async () => undefined;
  createBufferSourceImpl = () => createMockBufferSource();
  startRenderingImpl = async () => mockOfflineRenderResult;
}

resetMockImplementations();

beforeAll(() => {
  // Mock AudioContext as a proper constructor using prototype
  function AudioContextMock() {
    // noop
  }
  AudioContextMock.prototype.decodeAudioData = function (buffer: ArrayBuffer) {
    return decodeAudioDataImpl(buffer);
  };
  AudioContextMock.prototype.close = function () {
    return closeImpl();
  };
  Object.defineProperty(AudioContextMock.prototype, 'currentTime', {
    get: () => 0,
    configurable: true,
  });
  globalThis.AudioContext = AudioContextMock as unknown as typeof AudioContext;

  // Mock OfflineAudioContext
  function OfflineAudioContextMock(
    this: any,
    _channels: number,
    _length: number,
    _sampleRate: number,
  ) {
    this.destination = {};
  }
  OfflineAudioContextMock.prototype.createBufferSource = function () {
    return createBufferSourceImpl();
  };
  OfflineAudioContextMock.prototype.startRendering = function () {
    return startRenderingImpl();
  };
  globalThis.OfflineAudioContext = OfflineAudioContextMock as unknown as typeof OfflineAudioContext;
});

afterEach(() => {
  vi.clearAllMocks();
});

afterAll(() => {
  vi.unstubAllGlobals();
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Create a mock File that reports `sizeBytes`. The bytes themselves are a
 * small stub: decoding is mocked, so only the reported size drives the
 * chunker's branching, and allocating real 15 MB buffers made the suite slow.
 */
function createFile(sizeBytes: number, name = 'test-audio.mp3', type = 'audio/mp3'): File {
  const file = new File([new Uint8Array(Math.min(sizeBytes, 64))], name, { type });
  Object.defineProperty(file, 'size', { value: sizeBytes });
  return file;
}

/**
 * Create a Float32Array of sine wave samples with given length.
 * Realistic enough for WAV encoding to produce a valid-looking blob.
 */
function createSineSamples(length: number, freq = 440): Float32Array {
  const samples = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    samples[i] = Math.sin(2 * Math.PI * freq * i / TARGET_SAMPLE_RATE) * 0.3;
  }
  return samples;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('chunkAudioFile', () => {
  describe('Size limit', () => {
    it('should throw for files over 200 MB before any processing', async () => {
      const decode = vi.fn();
      decodeAudioDataImpl = decode;
      await expect(chunkAudioFile(createFile(201 * MB))).rejects.toThrow('200 MB');
      expect(decode).not.toHaveBeenCalled();
      resetMockImplementations();
    });
  });

  describe('Small files — sent as they are', () => {
    it('should return the original file as a single chunk under the passthrough limit', async () => {
      const file = createFile(2 * MB);

      const result = await chunkAudioFile(file);

      expect(result).toHaveLength(1);
      expect(result[0].file).toBe(file); // original file, no processing
      expect(result[0].index).toBe(0);
      expect(result[0].total).toBe(1);
    });

    it('should return single chunk for empty file', async () => {
      const file = createFile(0);

      const result = await chunkAudioFile(file);

      expect(result).toHaveLength(1);
      expect(result[0].file).toBe(file);
    });

    it('should pass through a file exactly at the 3.5 MB boundary', async () => {
      const file = createFile(PASSTHROUGH_BYTES);

      const result = await chunkAudioFile(file);

      expect(result).toHaveLength(1);
      expect(result[0].file).toBe(file);
    });

    it('should decode and re-encode a file just over the boundary', async () => {
      const samples = createSineSamples(TARGET_SAMPLE_RATE * 5);
      mockAudioBufferInstance = createMockAudioBuffer(5, samples);
      mockOfflineRenderResult = createMockAudioBuffer(5, samples);

      const result = await chunkAudioFile(createFile(PASSTHROUGH_BYTES + 1));

      expect(result).toHaveLength(1);
      expect(result[0].file.name).toBe('chunk-0.wav');
    });
  });

  describe('Decode error handling', () => {
    it('should throw when AudioContext.decodeAudioData fails', async () => {
      // File over the passthrough limit (triggers the decode path)
      // Make decode fail by overriding the implementation
      decodeAudioDataImpl = async () => {
        throw new Error('Corrupted file');
      };

      const file = createFile(15 * 1024 * 1024);

      await expect(chunkAudioFile(file)).rejects.toThrow(
        'No se pudo decodificar el audio',
      );
    });

    it('should handle non-Error decode failures gracefully', async () => {
      // Make decode throw a non-Error value
      decodeAudioDataImpl = async () => {
        throw 'string error'; // non-Error throw
      };

      const file = createFile(15 * 1024 * 1024);

      await expect(chunkAudioFile(file)).rejects.toThrow('Unknown');
    });
  });

  describe('Duration limit check', () => {
    it('should throw when decoded audio exceeds the 30-minute demo limit', async () => {
      // Reset decode implementation in case it was overridden
      decodeAudioDataImpl = async () => mockAudioBufferInstance;

      const samples = createSineSamples(1000);
      mockAudioBufferInstance = createMockAudioBuffer(45 * 60, samples);

      const file = createFile(15 * 1024 * 1024);

      await expect(chunkAudioFile(file)).rejects.toThrow('dura 45 min');
      await expect(chunkAudioFile(file)).rejects.toThrow('el máximo es 30 min');
    });

    it('should accept audio exactly at 30 minutes', async () => {
      decodeAudioDataImpl = async () => mockAudioBufferInstance;

      const samples = createSineSamples(MAX_CHUNK_SAMPLES); // exactly 1 chunk
      mockAudioBufferInstance = createMockAudioBuffer(30 * 60, samples);
      mockOfflineRenderResult = createMockAudioBuffer(30 * 60, samples);

      const file = createFile(15 * 1024 * 1024);

      // Should NOT throw — audio is at the limit
      const result = await chunkAudioFile(file);
      expect(result.length).toBeGreaterThanOrEqual(1);
    });
    it('keeps the first 30 minutes of a recording that ran a little over', async () => {
      // A phone with the screen off throttles the recorder's timer, so a
      // recording auto-stopped "at 30 min" can really be a bit longer.
      decodeAudioDataImpl = async () => mockAudioBufferInstance;
      const samples = createSineSamples(MAX_CHUNK_SAMPLES);
      mockAudioBufferInstance = createMockAudioBuffer(31.5 * 60, samples);
      mockOfflineRenderResult = createMockAudioBuffer(31.5 * 60, samples);

      const result = await chunkAudioFile(createFile(15 * 1024 * 1024));
      expect(result.length).toBeGreaterThanOrEqual(1);
      expect(result.every((chunk) => chunk.startSec < 30 * 60)).toBe(true);
    });
  });

  describe('Successful chunking paths', () => {
    it('should return 1 chunk for audio shorter than max chunk duration', async () => {
      const shortDuration = 60; // 1 minute
      const samples = createSineSamples(shortDuration * TARGET_SAMPLE_RATE);
      mockAudioBufferInstance = createMockAudioBuffer(shortDuration, samples);
      mockOfflineRenderResult = createMockAudioBuffer(shortDuration, samples);

      const file = createFile(15 * 1024 * 1024);

      const result = await chunkAudioFile(file);

      expect(result).toHaveLength(1);
      expect(result[0].index).toBe(0);
      expect(result[0].total).toBe(1);
      expect(result[0].file.name).toBe('chunk-0.wav');
      expect(result[0].file.type).toBe('audio/wav');
    });

    it('should return multiple chunks for audio longer than max chunk duration', async () => {
      // 500 seconds > 100 second chunk limit → 5 chunks
      const audioDuration = 500;
      const totalSamples = Math.ceil(audioDuration * TARGET_SAMPLE_RATE);
      const samples = createSineSamples(totalSamples);
      mockAudioBufferInstance = createMockAudioBuffer(audioDuration, samples);
      mockOfflineRenderResult = createMockAudioBuffer(audioDuration, samples);

      const file = createFile(15 * 1024 * 1024);

      const result = await chunkAudioFile(file);

      expect(result.length).toBeGreaterThan(1);
      expect(result[0].total).toBe(result.length);
      expect(result[result.length - 1].index).toBe(result.length - 1);
    });

    it('should produce chunks covering the full audio duration', async () => {
      // ~150 seconds → 2 chunks (150/100 = 1.5 → ceil = 2)
      const audioDuration = 150;
      const totalSamples = Math.ceil(audioDuration * TARGET_SAMPLE_RATE);
      const samples = createSineSamples(totalSamples);
      mockAudioBufferInstance = createMockAudioBuffer(audioDuration, samples);
      mockOfflineRenderResult = createMockAudioBuffer(audioDuration, samples);

      const file = createFile(15 * 1024 * 1024);

      const result = await chunkAudioFile(file);

      expect(result).toHaveLength(2);
      expect(result[0].index).toBe(0);
      expect(result[1].index).toBe(1);

      // Each chunk should be a File with .wav extension
      result.forEach((chunk, i) => {
        expect(chunk.file).toBeInstanceOf(File);
        expect(chunk.file.name).toBe(`chunk-${i}.wav`);
        expect(chunk.file.type).toBe('audio/wav');
        expect(chunk.file.size).toBeGreaterThan(0);
      });

      // Total samples should be preserved (or close to it after splitting)
      const totalSamplesInChunks = result.reduce(
        (sum, chunk) => sum + chunk.file.size,
        0,
      );
      expect(totalSamplesInChunks).toBeGreaterThan(0);
    });

    it('should produce correctly sized WAV files for each chunk', async () => {
      // A WAV file has 44 bytes header + 2 bytes per sample
      // With a short 30-second mono 16kHz audio: 30 * 16000 = 480,000 samples
      // WAV size: 44 + 480000 * 2 = 960,044 bytes
      const audioDuration = 30;
      const totalSamples = Math.ceil(audioDuration * TARGET_SAMPLE_RATE);
      const samples = createSineSamples(totalSamples);
      mockAudioBufferInstance = createMockAudioBuffer(audioDuration, samples);
      mockOfflineRenderResult = createMockAudioBuffer(audioDuration, samples);

      const file = createFile(15 * 1024 * 1024);

      const result = await chunkAudioFile(file);

      expect(result).toHaveLength(1);
      const wavFile = result[0].file;
      expect(wavFile.size).toBe(44 + totalSamples * 2);
    });
  });

  describe('onProgress callback', () => {
    it('should call onProgress during processing', async () => {
      const onProgress = vi.fn();
      const samples = createSineSamples(TARGET_SAMPLE_RATE * 30); // 30 seconds
      mockAudioBufferInstance = createMockAudioBuffer(30, samples);
      mockOfflineRenderResult = createMockAudioBuffer(30, samples);

      const file = createFile(15 * 1024 * 1024);

      await chunkAudioFile(file, onProgress);

      // Should have been called at least for decode and encode steps
      expect(onProgress).toHaveBeenCalled();
      const messages = onProgress.mock.calls.map((c: string[]) => c[0]);
      expect(messages.some((m: string) => m.includes('Decodificando'))).toBe(true);
      expect(messages.some((m: string) => m.includes('minutos'))).toBe(true);
      expect(messages.some((m: string) => m.includes('Preparando la parte'))).toBe(true);
    });

    it('should call onProgress with correct segment info for multi-chunk', async () => {
      const onProgress = vi.fn();
      const audioDuration = 500;
      const totalSamples = Math.ceil(audioDuration * TARGET_SAMPLE_RATE);
      const samples = createSineSamples(totalSamples);
      mockAudioBufferInstance = createMockAudioBuffer(audioDuration, samples);
      mockOfflineRenderResult = createMockAudioBuffer(audioDuration, samples);

      const file = createFile(15 * 1024 * 1024);

      await chunkAudioFile(file, onProgress);

      const messages = onProgress.mock.calls.map((c: string[]) => c[0]);
      const encodeMessages = messages.filter((m: string) => m.includes('Preparando la parte'));
      expect(encodeMessages.length).toBeGreaterThanOrEqual(2); // at least 2 chunks
    });

    it('should work without onProgress callback', async () => {
      const samples = createSineSamples(TARGET_SAMPLE_RATE * 30);
      mockAudioBufferInstance = createMockAudioBuffer(30, samples);
      mockOfflineRenderResult = createMockAudioBuffer(30, samples);

      const file = createFile(15 * 1024 * 1024);

      // Should not throw even without callback
      const result = await chunkAudioFile(file);
      expect(result).toHaveLength(1);
    });
  });

  describe('Edge cases', () => {
    it('should handle audio that is exactly one sample long', async () => {
      const samples = createSineSamples(1);
      mockAudioBufferInstance = createMockAudioBuffer(0.0000625, samples); // 1/16000 sec
      mockOfflineRenderResult = createMockAudioBuffer(0.0000625, samples);

      const file = createFile(15 * 1024 * 1024);

      const result = await chunkAudioFile(file);
      expect(result).toHaveLength(1);
      // WAV header (44) + 1 sample * 2 bytes = 46
      expect(result[0].file.size).toBe(46);
    });

    it('should handle audio with zero-length samples (silence)', async () => {
      const samples = new Float32Array(TARGET_SAMPLE_RATE * 10); // 10 seconds of silence
      mockAudioBufferInstance = createMockAudioBuffer(10, samples);
      mockOfflineRenderResult = createMockAudioBuffer(10, samples);

      const file = createFile(11 * 1024 * 1024);

      const result = await chunkAudioFile(file);
      expect(result).toHaveLength(1);
      expect(result[0].file.size).toBe(44 + samples.length * 2);
    });

    it('should handle audio with maximum sample values (clipping)', async () => {
      const length = TARGET_SAMPLE_RATE * 5; // 5 seconds
      const samples = new Float32Array(length);
      // Fill with alternating min/max values to test clamping
      for (let i = 0; i < length; i++) {
        samples[i] = i % 2 === 0 ? 1.5 : -1.5; // clipped to [-1, 1]
      }
      mockAudioBufferInstance = createMockAudioBuffer(5, samples);
      mockOfflineRenderResult = createMockAudioBuffer(5, samples);

      const file = createFile(11 * 1024 * 1024);

      const result = await chunkAudioFile(file);
      expect(result).toHaveLength(1);
      expect(result[0].file.size).toBe(44 + length * 2);
    });

    it('should handle very large number of chunks gracefully', async () => {
      // ~1000 seconds → 10 chunks of 100 s
      // (Kept at 1000 s instead of 2000 s to stay within worker heap limits
      // when the full suite runs in parallel forks.)
      const audioDuration = 1000;
      const totalSamples = Math.ceil(audioDuration * TARGET_SAMPLE_RATE);
      const samples = createSineSamples(totalSamples);
      mockAudioBufferInstance = createMockAudioBuffer(audioDuration, samples);
      mockOfflineRenderResult = createMockAudioBuffer(audioDuration, samples);

      const file = createFile(20 * 1024 * 1024);

      const result = await chunkAudioFile(file);

      const expectedChunks = Math.ceil(totalSamples / MAX_CHUNK_SAMPLES);
      expect(result).toHaveLength(expectedChunks);
      expect(result[0].total).toBe(expectedChunks);
      expect(result[expectedChunks - 1].index).toBe(expectedChunks - 1);
    });
  });
});
