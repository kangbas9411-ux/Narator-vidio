import type {
  GeminiVoice,
  NarrationScript,
  NarrationSettings,
} from '../types/narrator';
import { base64ToBlob, getAudioBlobDuration } from '../utils/audioExport';

export interface ServerHealthResponse {
  ok: boolean;
  geminiConfigured: boolean;
}

export interface AnalyzeVideoParams {
  file: File;
  durationSec: number;
  settings: NarrationSettings;
  onProgress?: (label: string) => void;
}

export interface SynthesizeSpeechResult {
  blob: Blob;
  blobUrl: string;
  durationSec: number;
  voice: GeminiVoice;
}

export async function checkServerHealth(): Promise<ServerHealthResponse> {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new Error('Tidak dapat menghubungi server backend.');
  }
  return (await res.json()) as ServerHealthResponse;
}

/**
 * Mengirim file video mentah ke endpoint backend `/api/analyze` untuk dianalisis
 * secara visual oleh Gemini API dan mengembalikan naskah JSON terstruktur.
 */
export async function analyzeVideoWithGemini(
  params: AnalyzeVideoParams
): Promise<NarrationScript> {
  const { file, durationSec, settings, onProgress } = params;
  const formData = new FormData();
  formData.append('video', file);
  formData.append('durationSec', String(durationSec || 0));
  formData.append('style', settings.style);
  formData.append('tempo', settings.tempo);
  formData.append('avoidOnScreenText', String(settings.avoidOnScreenText));

  onProgress?.(
    file.size > 14 * 1024 * 1024
      ? 'Mengunggah video ke server & Gemini File API...'
      : 'Mengirim video untuk dianalisis Gemini...'
  );

  const response = await fetch('/api/analyze', {
    method: 'POST',
    body: formData,
  });

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Server mengembalikan respons tidak valid (${response.status}).`);
  }

  if (!response.ok) {
    const errMsg =
      typeof payload === 'object' &&
      payload !== null &&
      'error' in payload &&
      typeof (payload as { error: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : `Analisis video gagal (HTTP ${response.status}).`;
    throw new Error(errMsg);
  }

  return payload as NarrationScript;
}

/**
 * Menghasilkan audio voiceover WAV dari teks narasi Bahasa Indonesia melalui
 * endpoint backend `/api/tts` (Gemini 3.8 Flash Lite TTS).
 */
export async function synthesizeNarrationSpeech(
  text: string,
  voice: GeminiVoice,
  tone?: string,
  tempo?: NarrationSettings['tempo']
): Promise<SynthesizeSpeechResult> {
  const response = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice, tone, tempo }),
  });

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Gagal membaca respons audio TTS (${response.status}).`);
  }

  if (!response.ok) {
    const errMsg =
      typeof payload === 'object' &&
      payload !== null &&
      'error' in payload &&
      typeof (payload as { error: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : `Pembuatan audio TTS gagal (HTTP ${response.status}).`;
    throw new Error(errMsg);
  }

  const data = payload as { audioBase64?: string; mimeType?: string; voice?: GeminiVoice };
  if (!data.audioBase64) {
    throw new Error('Server tidak mengembalikan data audio.');
  }

  const blob = base64ToBlob(data.audioBase64, data.mimeType ?? 'audio/wav');
  const blobUrl = URL.createObjectURL(blob);
  let durationSec = 0;
  try {
    durationSec = await getAudioBlobDuration(blob);
  } catch {
    durationSec = 0;
  }

  return {
    blob,
    blobUrl,
    durationSec,
    voice: data.voice ?? voice,
  };
}
