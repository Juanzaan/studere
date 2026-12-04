/**
 * Audio file checks shown before upload.
 *
 * Size is only a rough proxy for duration (about 1 MB per minute for a
 * phone recording); the real duration limit is enforced after decoding in
 * audio-chunker.ts.
 */

import { AUDIO_LIMITS } from "./constants";

export type AudioSizeCategory = "small" | "medium" | "large" | "too-large";

export type AudioValidationResult = {
  valid: boolean;
  category: AudioSizeCategory;
  sizeMB: number;
  estimatedMinutes: number;
  estimatedProcessingTime: { min: number; max: number };
  message: string;
  requiresConfirmation: boolean;
};

const MB_PER_MINUTE = 1;

export function validateAudioFile(file: File): AudioValidationResult {
  const sizeMB = file.size / (1024 * 1024);
  const estimatedMinutes = Math.max(1, Math.round(sizeMB / MB_PER_MINUTE));
  const base = { sizeMB, estimatedMinutes, requiresConfirmation: false };

  if (sizeMB > AUDIO_LIMITS.ABSOLUTE_MAX_MB) {
    return {
      ...base,
      valid: false,
      category: "too-large",
      estimatedProcessingTime: { min: 0, max: 0 },
      message: `El archivo pesa ${sizeMB.toFixed(0)} MB y el límite es ${AUDIO_LIMITS.ABSOLUTE_MAX_MB} MB.`,
    };
  }

  if (estimatedMinutes > AUDIO_LIMITS.MAX_DURATION_MIN) {
    return {
      ...base,
      valid: true,
      category: "large",
      estimatedProcessingTime: { min: 2, max: 5 },
      message: `Parece durar más de ${AUDIO_LIMITS.MAX_DURATION_MIN} minutos, el máximo de la demo. Si es así, se va a rechazar al procesarlo.`,
      requiresConfirmation: true,
    };
  }

  if (sizeMB > AUDIO_LIMITS.PASSTHROUGH_MAX_MB) {
    return {
      ...base,
      valid: true,
      category: "medium",
      estimatedProcessingTime: { min: 1, max: 3 },
      message: "Se divide en partes en tu navegador antes de transcribir.",
    };
  }

  return {
    ...base,
    valid: true,
    category: "small",
    estimatedProcessingTime: { min: 1, max: 1 },
    message: "Se transcribe en una sola parte.",
  };
}

export function getAudioSizeLabel(sizeMB: number): string {
  if (sizeMB < 1) return `${(sizeMB * 1024).toFixed(0)} KB`;
  if (sizeMB < 100) return `${sizeMB.toFixed(1)} MB`;
  return `${sizeMB.toFixed(0)} MB`;
}

export function getProcessingDescription(category: AudioSizeCategory): string {
  switch (category) {
    case "small":
      return "Se transcribe en una sola parte";
    case "medium":
      return "Se divide en partes de ~100 s en tu navegador";
    case "large":
      return "Probablemente supere los 30 minutos de la demo";
    case "too-large":
      return "Supera el tamaño máximo";
  }
}
