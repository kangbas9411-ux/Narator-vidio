import type { NarrationSegment, SegmentAudioState } from '../types/narrator';

/**
 * Converts a base64 audio string into a Blob.
 */
export function base64ToBlob(base64: string, mimeType = 'audio/wav'): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

/**
 * Reads audio blob duration using Web Audio API.
 */
export async function getAudioBlobDuration(blob: Blob): Promise<number> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    return decoded.duration;
  } finally {
    await ctx.close();
  }
}

/**
 * Encodes mono Float32 PCM samples into a standard 16-bit RIFF WAV Blob.
 */
function encodeMonoWav(samples: Float32Array, sampleRate: number): Blob {
  const numChannels = 1;
  const bitsPerSample = 16;
  const blockAlign = numChannels * (bitsPerSample / 8);
  const byteRate = sampleRate * blockAlign;
  const dataSize = samples.length * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Audio format = PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Merges per-segment WAV blobs onto a single master voiceover WAV timeline
 * aligned precisely with each segment's `start_sec`.
 */
export async function mergeSegmentAudioToMasterWav(
  segments: NarrationSegment[],
  audioMap: Record<number, SegmentAudioState>,
  totalDurationSec: number
): Promise<{ blob: Blob; durationSec: number; includedCount: number }> {
  const readySegments = segments.filter(
    (seg) => audioMap[seg.id]?.status === 'ready' && audioMap[seg.id]?.blob
  );

  if (readySegments.length === 0) {
    throw new Error('Belum ada audio WAV hasil Gemini TTS yang siap digabungkan.');
  }

  const targetSampleRate = 24000;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();

  try {
    const decodedClips: Array<{ startSec: number; buffer: AudioBuffer }> = [];
    let maxEndSec = Math.max(totalDurationSec, 1);

    for (const seg of readySegments) {
      const blob = audioMap[seg.id].blob;
      if (!blob) continue;
      const raw = await blob.arrayBuffer();
      const buffer = await ctx.decodeAudioData(raw.slice(0));
      decodedClips.push({ startSec: Math.max(0, seg.start_sec), buffer });
      maxEndSec = Math.max(maxEndSec, seg.start_sec + buffer.duration);
    }

    const totalSamples = Math.ceil(maxEndSec * targetSampleRate);
    const mixed = new Float32Array(totalSamples);

    for (const clip of decodedClips) {
      const offline = new OfflineAudioContext(
        1,
        Math.ceil(clip.buffer.duration * targetSampleRate),
        targetSampleRate
      );
      const source = offline.createBufferSource();
      source.buffer = clip.buffer;
      source.connect(offline.destination);
      source.start(0);
      const resampled = await offline.startRendering();
      const channelData = resampled.getChannelData(0);

      const startOffset = Math.floor(clip.startSec * targetSampleRate);
      for (let i = 0; i < channelData.length; i += 1) {
        const dest = startOffset + i;
        if (dest >= mixed.length) break;
        mixed[dest] += channelData[i];
      }
    }

    // Soft limiter to prevent clipping if two clips overlap slightly
    let peak = 0;
    for (let i = 0; i < mixed.length; i += 1) {
      const abs = Math.abs(mixed[i]);
      if (abs > peak) peak = abs;
    }
    if (peak > 0.98) {
      const scale = 0.96 / peak;
      for (let i = 0; i < mixed.length; i += 1) {
        mixed[i] *= scale;
      }
    }

    return {
      blob: encodeMonoWav(mixed, targetSampleRate),
      durationSec: maxEndSec,
      includedCount: decodedClips.length,
    };
  } finally {
    await ctx.close();
  }
}

/**
 * Browser Web Speech API fallback for instant voiceover preview when TTS API is disabled or offline.
 */
export function speakWithBrowserFallback(
  text: string,
  rate = 1.0,
  onEnd?: () => void
): SpeechSynthesisUtterance | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return null;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'id-ID';
  utterance.rate = Math.max(0.75, Math.min(1.4, rate));

  const voices = window.speechSynthesis.getVoices();
  const indonesianVoice = voices.find((v) => v.lang.toLowerCase().startsWith('id'));
  if (indonesianVoice) {
    utterance.voice = indonesianVoice;
  }

  if (onEnd) {
    utterance.onend = onEnd;
    utterance.onerror = onEnd;
  }

  window.speechSynthesis.speak(utterance);
  return utterance;
}

export function stopBrowserSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
