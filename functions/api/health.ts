import { jsonResponse } from './_shared';
import type { PagesContext } from './_shared';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const key = context.env.GEMINI_API_KEY;
  return jsonResponse({
    ok: true,
    geminiConfigured: Boolean(key && key.trim().length > 0),
  });
}
