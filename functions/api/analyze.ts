import {
  ALLOWED_STYLES,
  ALLOWED_TEMPOS,
  ALLOWED_VIDEO_MIMES,
  MAX_EDGE_VIDEO_BYTES,
  STYLE_INSTRUCTIONS,
  TEMPO_GUIDANCE,
  arrayBufferToBase64,
  createGeminiClient,
  extractGeminiErrorMessage,
  jsonResponse,
  normalizeScript,
  sanitizeNumber,
} from './_shared';
import type { PagesContext } from './_shared';

function resolveMimeType(file: File): string {
  if (ALLOWED_VIDEO_MIMES.has(file.type)) return file.type;
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  return 'video/mp4';
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  try {
    const apiKey = context.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return jsonResponse(
        {
          error:
            'GEMINI_API_KEY belum diatur di Environment Variables Cloudflare Pages.',
        },
        500
      );
    }

    const formData = await context.request.formData();
    const videoEntry = formData.get('video');
    if (!(videoEntry instanceof File)) {
      return jsonResponse(
        { error: 'Tidak ada file video yang diunggah.' },
        400
      );
    }

    const lowerName = videoEntry.name.toLowerCase();
    const validExt =
      lowerName.endsWith('.mp4') ||
      lowerName.endsWith('.webm') ||
      lowerName.endsWith('.mov');
    if (!ALLOWED_VIDEO_MIMES.has(videoEntry.type) && !validExt) {
      return jsonResponse(
        { error: 'Format video harus MP4, WebM, atau MOV.' },
        400
      );
    }

    if (videoEntry.size > MAX_EDGE_VIDEO_BYTES) {
      return jsonResponse(
        {
          error:
            'Pada Cloudflare Pages gratis, ukuran maksimal video adalah 18 MB agar tidak melewati batas memori. Kompres atau potong video terlebih dahulu.',
        },
        413
      );
    }

    const rawStyle = String(formData.get('style') ?? 'storytelling');
    const style = ALLOWED_STYLES.has(rawStyle) ? rawStyle : 'storytelling';

    const rawTempo = String(formData.get('tempo') ?? 'normal');
    const tempo = ALLOWED_TEMPOS.has(rawTempo) ? rawTempo : 'normal';

    const avoidOnScreenText = String(formData.get('avoidOnScreenText')) === 'true';
    const durationSec = sanitizeNumber(formData.get('durationSec'), 0);
    const mimeType = resolveMimeType(videoEntry);

    const videoBuffer = await videoEntry.arrayBuffer();
    const base64Data = arrayBufferToBase64(videoBuffer);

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
      'Analisis video ini dan buatkan naskah narasi ber-timestamp lengkap dalam Bahasa Indonesia.',
      durationSec > 0
        ? `Durasi aktual video adalah sekitar ${durationSec.toFixed(2)} detik.`
        : '',
      'Pecah menjadi segmen-segmen visual yang logis (rata-rata 4–12 detik per segmen, disesuaikan dengan pergantian adegan).',
      'Isi field: title, total_duration_sec, language ("id-ID"), dan segments[] berisi { id, start_sec, end_sec, visual_summary, narration, tone }.',
    ]
      .filter(Boolean)
      .join(' ');

    const ai = createGeminiClient(apiKey);
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: [
        { type: 'video', mime_type: mimeType, data: base64Data },
        { type: 'text', text: userPrompt },
      ],
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            total_duration_sec: { type: 'number' },
            language: { type: 'string' },
            segments: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'integer' },
                  start_sec: { type: 'number' },
                  end_sec: { type: 'number' },
                  visual_summary: { type: 'string' },
                  narration: { type: 'string' },
                  tone: { type: 'string' },
                },
                required: [
                  'id',
                  'start_sec',
                  'end_sec',
                  'visual_summary',
                  'narration',
                  'tone',
                ],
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

    return jsonResponse(normalizeScript(parsed, durationSec));
  } catch (err) {
    const mapped = extractGeminiErrorMessage(err);
    return jsonResponse({ error: mapped.message }, mapped.status);
  }
}
