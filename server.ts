import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const MAX_VIDEO_BYTES = 200 * 1024 * 1024; // 200 MB
const INLINE_VIDEO_LIMIT_BYTES = 14 * 1024 * 1024; // 14 MB inline base64, larger uses Gemini File API

const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

const ALLOWED_STYLES = new Set([
  'storytelling',
  'edukasi',
  'review',
  'sinematik',
]);

const ALLOWED_TEMPOS = new Set(['santai', 'normal', 'cepat']);

const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

const STYLE_INSTRUCTIONS: Record<string, string> = {
  storytelling:
    'Gunakan gaya storytelling yang hangat, mengalir, dan memikat seperti pencerita dokumenter ringan.',
  edukasi:
    'Gunakan gaya edukasi atau tutorial yang jernih, runtut, informatif, dan mudah dipahami.',
  review:
    'Gunakan gaya review singkat yang padat, objektif, langsung menyoroti keunggulan dan detail penting.',
  sinematik:
    'Gunakan gaya sinematik yang tenang, deskriptif, elegan, dengan ritme kalimat yang memberi ruang bernapas.',
};

const TEMPO_GUIDANCE: Record<string, string> = {
  santai: 'Target kecepatan bicara sekitar 1.7 hingga 2.1 kata per detik. Kalimat ringkas dan lega.',
  normal: 'Target kecepatan bicara sekitar 2.2 hingga 2.7 kata per detik. Alami dan nyaman didengar.',
  cepat: 'Target kecepatan bicara sekitar 2.9 hingga 3.4 kata per detik. Dinamis, padat, tanpa bertele-tele.',
};

const UPLOAD_DIR = path.join(os.tmpdir(), 'auto-video-narrator-uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Shared server-side Gemini client for multimodal video analysis
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta client for Gemini 3.8 TTS models
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ext === '.mp4' || ext === '.webm' || ext === '.mov' ? ext : '.mp4';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_VIDEO_BYTES },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const extAllowed = ext === '.mp4' || ext === '.webm' || ext === '.mov';
    if (ALLOWED_VIDEO_MIMES.has(file.mimetype) || (file.mimetype === 'application/octet-stream' && extAllowed)) {
      cb(null, true);
      return;
    }
    cb(new Error('Format video harus MP4, WebM, atau MOV.'));
  },
});

function resolveMimeType(file: Express.Multer.File): string {
  if (ALLOWED_VIDEO_MIMES.has(file.mimetype)) return file.mimetype;
  const ext = path.extname(file.originalname).toLowerCase();
  if (ext === '.webm') return 'video/webm';
  if (ext === '.mov') return 'video/quicktime';
  return 'video/mp4';
}

function extractGeminiErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('api key not valid')) {
    return {
      status: 401,
      message: 'GEMINI_API_KEY tidak valid atau belum diatur di environment server.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('quota') || lower.includes('429')) {
    return {
      status: 429,
      message: 'Kuota Gemini API sedang penuh (429). Coba lagi beberapa saat atau periksa kuota akun.',
    };
  }
  return {
    status: 500,
    message: raw || 'Terjadi kesalahan saat memproses permintaan Gemini API.',
  };
}

function sanitizeNumber(value: unknown, fallback: number): number {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? Number(num.toFixed(2)) : fallback;
}

function normalizeScript(raw: unknown, fallbackDuration: number) {
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const rawSegments = Array.isArray(obj.segments) ? obj.segments : [];

  const duration = Math.max(
    sanitizeNumber(obj.total_duration_sec, fallbackDuration),
    fallbackDuration,
    1
  );

  let prevEnd = 0;
  const segments = rawSegments.map((item, idx) => {
    const seg = typeof item === 'object' && item !== null ? (item as Record<string, unknown>) : {};
    const startRaw = sanitizeNumber(seg.start_sec, prevEnd);
    const startSec = Math.min(Math.max(startRaw, 0), Math.max(0, duration - 0.5));
    const endRaw = sanitizeNumber(seg.end_sec, Math.min(duration, startSec + 5));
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
      tone: typeof seg.tone === 'string' && seg.tone.trim() ? seg.tone.trim() : 'Netral',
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

async function safeUnlink(filePath?: string) {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch {
    // ignore cleanup failures
  }
}

async function waitForGeminiFileActive(fileName: string): Promise<string> {
  const maxAttempts = 48; // ~120s
  for (let i = 0; i < maxAttempts; i += 1) {
    const info = await ai.files.get({ name: fileName });
    if (info.state === 'ACTIVE' && info.uri) {
      return info.uri;
    }
    if (info.state === 'FAILED') {
      throw new Error('Gemini File API gagal memproses video yang diunggah.');
    }
    await new Promise((resolve) => setTimeout(resolve, 2500));
  }
  throw new Error('Waktu pemrosesan video di Gemini File API habis.');
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Health check (exposes boolean only, never secrets)
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
    });
  });

  // Analyze uploaded video and return strict JSON narration script
  app.post('/api/analyze', upload.single('video'), async (req: Request, res: Response) => {
    const localPath = req.file?.path;
    let uploadedGeminiFileName: string | undefined;

    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'GEMINI_API_KEY belum tersedia di environment server. Atur variabel tersebut sebelum menganalisis video.',
        });
        return;
      }

      if (!req.file || !localPath) {
        res.status(400).json({ error: 'Tidak ada file video yang diunggah.' });
        return;
      }

      const rawStyle = typeof req.body.style === 'string' ? req.body.style : 'storytelling';
      const style = ALLOWED_STYLES.has(rawStyle) ? rawStyle : 'storytelling';

      const rawTempo = typeof req.body.tempo === 'string' ? req.body.tempo : 'normal';
      const tempo = ALLOWED_TEMPOS.has(rawTempo) ? rawTempo : 'normal';

      const avoidOnScreenText = String(req.body.avoidOnScreenText) === 'true';
      const durationSec = sanitizeNumber(req.body.durationSec, 0);
      const mimeType = resolveMimeType(req.file);

      let videoBlock:
        | { type: 'video'; mime_type: string; uri: string }
        | { type: 'video'; mime_type: string; data: string };

      if (req.file.size > INLINE_VIDEO_LIMIT_BYTES) {
        const uploaded = await ai.files.upload({
          file: localPath,
          config: {
            mimeType,
            displayName: path.basename(req.file.originalname).slice(0, 80),
          },
        });
        if (!uploaded.name) {
          throw new Error('Gagal mendapatkan referensi file dari Gemini File API.');
        }
        uploadedGeminiFileName = uploaded.name;
        const activeUri = await waitForGeminiFileActive(uploaded.name);
        videoBlock = {
          type: 'video',
          mime_type: mimeType,
          uri: activeUri,
        };
      } else {
        const fileBuffer = await fs.promises.readFile(localPath);
        videoBlock = {
          type: 'video',
          mime_type: mimeType,
          data: fileBuffer.toString('base64'),
        };
      }

      const systemInstruction = [
        'Anda adalah penulis naskah voiceover dan sutradara narasi profesional berbahasa Indonesia.',
        'Tugas Anda adalah menganalisis isi visual video secara cermat dari awal hingga akhir lalu menyusun segmen narasi ber-timestamp dalam Bahasa Indonesia yang alami, enak didengar, dan siap dibacakan TTS.',
        STYLE_INSTRUCTIONS[style],
        TEMPO_GUIDANCE[tempo],
        avoidOnScreenText
          ? 'PENTING: Hindari mengulang atau membacakan mentah teks/judul/caption yang sudah terlihat jelas di layar. Fokuslah menjelaskan konteks, gerak visual, insight, atau detail tambahan yang memperkaya gambar.'
          : 'Anda boleh menyebutkan informasi teks penting di layar bila membantu alur penjelasan.',
        'Pastikan setiap segmen memiliki start_sec dan end_sec yang berurutan, tidak tumpang tindih, dan sesuai durasi aktual video.',
        'Jumlah kata di setiap segmen narration HARUS proporsional dengan durasi segmennya (end_sec - start_sec) sesuai target tempo.',
      ].join('\n');

      const userPrompt = [
        `Analisis video ini dan buatkan naskah narasi ber-timestamp lengkap dalam Bahasa Indonesia.`,
        durationSec > 0 ? `Durasi aktual video adalah sekitar ${durationSec.toFixed(2)} detik.` : '',
        'Pecah menjadi segmen-segmen visual yang logis (rata-rata 4–12 detik per segmen, disesuaikan dengan pergantian adegan).',
        'Isi field: title, total_duration_sec, language ("id-ID"), dan segments[] berisi { id, start_sec, end_sec, visual_summary, narration, tone }.',
      ]
        .filter(Boolean)
        .join(' ');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: [
          videoBlock,
          { type: 'text', text: userPrompt },
        ],
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: {
                type: 'string',
                description: 'Judul ringkas video dalam Bahasa Indonesia.',
              },
              total_duration_sec: {
                type: 'number',
                description: 'Total durasi video dalam detik.',
              },
              language: {
                type: 'string',
                description: 'Kode bahasa, gunakan id-ID.',
              },
              segments: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'integer' },
                    start_sec: { type: 'number' },
                    end_sec: { type: 'number' },
                    visual_summary: {
                      type: 'string',
                      description: 'Ringkasan singkat isi visual pada segmen ini.',
                    },
                    narration: {
                      type: 'string',
                      description: 'Kalimat narasi Bahasa Indonesia siap dibacakan voiceover.',
                    },
                    tone: {
                      type: 'string',
                      description: 'Nuansa intonasi, mis. Hangat, Antusias, Tenang, Informatif, Dramatis.',
                    },
                  },
                  required: ['id', 'start_sec', 'end_sec', 'visual_summary', 'narration', 'tone'],
                },
              },
            },
            required: ['title', 'total_duration_sec', 'language', 'segments'],
          },
        },
      });

      const jsonText = interaction.output_text?.trim();
      if (!jsonText) {
        throw new Error('Gemini tidak mengembalikan output JSON.');
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(jsonText);
      } catch {
        const match = jsonText.match(/\{[\s\S]*\}/);
        if (!match) {
          throw new Error('Format JSON dari Gemini tidak dapat diparse.');
        }
        parsed = JSON.parse(match[0]);
      }

      const normalized = normalizeScript(parsed, durationSec);
      res.json(normalized);
    } catch (err) {
      const mapped = extractGeminiErrorMessage(err);
      res.status(mapped.status).json({ error: mapped.message });
    } finally {
      await safeUnlink(localPath);
      if (uploadedGeminiFileName) {
        try {
          await ai.files.delete({ name: uploadedGeminiFileName });
        } catch {
          // ignore remote file deletion error
        }
      }
    }
  });

  // Generate voiceover audio (WAV) via Gemini 3.8 Flash Lite TTS
  app.post('/api/tts', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'GEMINI_API_KEY belum tersedia di environment server.',
        });
        return;
      }

      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!rawText) {
        res.status(400).json({ error: 'Teks narasi tidak boleh kosong.' });
        return;
      }
      if (rawText.length > 2000) {
        res.status(400).json({ error: 'Teks narasi terlalu panjang (maksimal 2000 karakter per segmen).' });
        return;
      }

      const rawVoice = typeof req.body?.voice === 'string' ? req.body.voice : 'Kore';
      const voice = ALLOWED_VOICES.has(rawVoice) ? rawVoice : 'Kore';
      const tone = typeof req.body?.tone === 'string' ? req.body.tone.trim().slice(0, 80) : '';
      const tempo = typeof req.body?.tempo === 'string' && ALLOWED_TEMPOS.has(req.body.tempo) ? req.body.tempo : 'normal';

      const paceHint =
        tempo === 'santai'
          ? 'relaxed, measured pacing'
          : tempo === 'cepat'
            ? 'brisk, energetic pacing'
            : 'natural conversational pacing';

      const stylePrompt = tone
        ? `Indonesian voiceover narrator, ${tone} tone, ${paceHint}, crisp studio diction`
        : `Indonesian voiceover narrator, warm and clear delivery, ${paceHint}`;

      const runTts = async (includeLanguage: boolean) =>
        audioAi.interactions.create({
          model: 'gemini-3.8-flash-lite-tts',
          input: [
            {
              type: 'text',
              text: rawText,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: stylePrompt,
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              includeLanguage ? { language: 'id-ID', voice } : { voice },
            ],
          },
          store: false,
        });

      let interaction;
      try {
        interaction = await runTts(true);
      } catch (firstErr) {
        const msg = firstErr instanceof Error ? firstErr.message.toLowerCase() : '';
        if (msg.includes('language') || msg.includes('400') || msg.includes('invalid')) {
          interaction = await runTts(false);
        } else {
          throw firstErr;
        }
      }

      const audio = interaction.output_audio;
      if (!audio?.data) {
        throw new Error('Model TTS tidak mengembalikan data audio.');
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
        voice,
      });
    } catch (err) {
      const mapped = extractGeminiErrorMessage(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Multer & API error handler
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/')) {
      if (err instanceof multer.MulterError) {
        const message =
          err.code === 'LIMIT_FILE_SIZE'
            ? 'Ukuran video melebihi batas maksimal 200 MB.'
            : `Gagal mengunggah file: ${err.message}`;
        res.status(400).json({ error: message });
        return;
      }
      const message = err instanceof Error ? err.message : 'Terjadi kesalahan pada server.';
      res.status(400).json({ error: message });
      return;
    }
    next(err);
  });

  // Mount Vite middleware in dev, static dist in prod
  if (!IS_PROD) {
    // Vite 8 still emits a WebSocket connect attempt in /@vite/client even when hmr/ws are false.
    // Serve a clean no-WebSocket shim preserving style injection & hot context exports.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (!url.startsWith('.') && !url.startsWith('/')) return url;
  const [pathname, search] = url.split('?');
  return pathname + '?' + queryToInject + (search ? '&' + search : '');
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Auto Video Narrator berjalan di http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
