import { GoogleGenAI } from '@google/genai';

export interface Env {
  GEMINI_API_KEY?: string;
}

export interface PagesContext<E = Env> {
  request: Request;
  env: E;
}

export const MAX_EDGE_VIDEO_BYTES = 18 * 1024 * 1024; // 18 MB safe limit on Cloudflare Free 128 MB RAM

export const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

export const ALLOWED_STYLES = new Set([
  'storytelling',
  'edukasi',
  'review',
  'sinematik',
]);

export const ALLOWED_TEMPOS = new Set(['santai', 'normal', 'cepat']);

export const ALLOWED_VOICES = new Set([
  'Kore',
  'Puck',
  'Charon',
  'Fenrir',
  'Zephyr',
]);

export const STYLE_INSTRUCTIONS: Record<string, string> = {
  storytelling:
    'Gunakan gaya storytelling yang hangat, mengalir, dan memikat seperti pencerita dokumenter ringan.',
  edukasi:
    'Gunakan gaya edukasi atau tutorial yang jernih, runtut, informatif, dan mudah dipahami.',
  review:
    'Gunakan gaya review singkat yang padat, objektif, langsung menyoroti keunggulan dan detail penting.',
  sinematik:
    'Gunakan gaya sinematik yang tenang, deskriptif, elegan, dengan ritme kalimat yang memberi ruang bernapas.',
};

export const TEMPO_GUIDANCE: Record<string, string> = {
  santai:
    'Target kecepatan bicara sekitar 1.7 hingga 2.1 kata per detik. Kalimat ringkas dan lega.',
  normal:
    'Target kecepatan bicara sekitar 2.2 hingga 2.7 kata per detik. Alami dan nyaman didengar.',
  cepat:
    'Target kecepatan bicara sekitar 2.9 hingga 3.4 kata per detik. Dinamis, padat, tanpa bertele-tele.',
};

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export function createGeminiClient(apiKey: string, apiVersion?: string) {
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

export function sanitizeNumber(value: unknown, fallback: number): number {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? Number(num.toFixed(2)) : fallback;
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000; // 32 KB chunks avoid call-stack limits
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(parts.join(''));
}

export function extractGeminiErrorMessage(err: unknown): {
  status: number;
  message: string;
} {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('api key not valid')
  ) {
    return {
      status: 401,
      message:
        'GEMINI_API_KEY tidak valid atau belum diatur di Environment Variables Cloudflare Pages.',
    };
  }
  if (
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('429')
  ) {
    return {
      status: 429,
      message:
        'Kuota Gemini API sedang penuh (429). Coba lagi beberapa saat atau pakai fallback Browser Speech.',
    };
  }
  return {
    status: 500,
    message: raw || 'Terjadi kesalahan saat memproses permintaan Gemini API.',
  };
}

export function normalizeScript(raw: unknown, fallbackDuration: number) {
  const obj =
    typeof raw === 'object' && raw !== null
      ? (raw as Record<string, unknown>)
      : {};
  const rawSegments = Array.isArray(obj.segments) ? obj.segments : [];

  const duration = Math.max(
    sanitizeNumber(obj.total_duration_sec, fallbackDuration),
    fallbackDuration,
    1
  );

  let prevEnd = 0;
  const segments = rawSegments.map((item, idx) => {
    const seg =
      typeof item === 'object' && item !== null
        ? (item as Record<string, unknown>)
        : {};
    const startRaw = sanitizeNumber(seg.start_sec, prevEnd);
    const startSec = Math.min(
      Math.max(startRaw, 0),
      Math.max(0, duration - 0.5)
    );
    const endRaw = sanitizeNumber(
      seg.end_sec,
      Math.min(duration, startSec + 5)
    );
    const endSec = Math.min(duration, Math.max(startSec + 0.5, endRaw));
    prevEnd = endSec;

    return {
      id: idx + 1,
      start_sec: Number(startSec.toFixed(2)),
      end_sec: Number(endSec.toFixed(2)),
      visual_summary:
        typeof seg.visual_summary === 'string' && seg.visual_summary.trim()
          ? seg.visual_summary.trim()
          : 'Adegan visual video',
      narration: typeof seg.narration === 'string' ? seg.narration.trim() : '',
      tone:
        typeof seg.tone === 'string' && seg.tone.trim()
          ? seg.tone.trim()
          : 'Netral',
    };
  });

  if (segments.length === 0) {
    throw new Error('Model tidak menghasilkan segmen narasi dari video tersebut.');
  }

  return {
    title:
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim()
        : 'Narasi Video Otomatis',
    total_duration_sec: Number(duration.toFixed(2)),
    language: 'id-ID',
    segments,
  };
}
