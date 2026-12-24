import {
  ALLOWED_TEMPOS,
  ALLOWED_VOICES,
  createGeminiClient,
  extractGeminiErrorMessage,
  jsonResponse,
} from './_shared';
import type { PagesContext } from './_shared';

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

    let body: Record<string, unknown>;
    try {
      body = (await context.request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'Format JSON tidak valid.' }, 400);
    }

    const rawText = typeof body?.text === 'string' ? body.text.trim() : '';
    if (!rawText) {
      return jsonResponse({ error: 'Teks narasi tidak boleh kosong.' }, 400);
    }
    if (rawText.length > 2000) {
      return jsonResponse(
        { error: 'Teks narasi terlalu panjang (maksimal 2000 karakter per segmen).' },
        400
      );
    }

    const rawVoice = typeof body?.voice === 'string' ? body.voice : 'Kore';
    const voice = ALLOWED_VOICES.has(rawVoice) ? rawVoice : 'Kore';
    const tone =
      typeof body?.tone === 'string' ? body.tone.trim().slice(0, 80) : '';
    const tempo =
      typeof body?.tempo === 'string' && ALLOWED_TEMPOS.has(body.tempo)
        ? body.tempo
        : 'normal';

    const paceHint =
      tempo === 'santai'
        ? 'relaxed, measured pacing'
        : tempo === 'cepat'
          ? 'brisk, energetic pacing'
          : 'natural conversational pacing';

    const stylePrompt = tone
      ? `Indonesian voiceover narrator, ${tone} tone, ${paceHint}, crisp studio diction`
      : `Indonesian voiceover narrator, warm and clear delivery, ${paceHint}`;

    const audioAi = createGeminiClient(apiKey, 'v1beta');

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

    return jsonResponse({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      voice,
    });
  } catch (err) {
    const mapped = extractGeminiErrorMessage(err);
    return jsonResponse({ error: mapped.message }, mapped.status);
  }
}
