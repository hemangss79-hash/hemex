'use strict';

const API_ROOT = 'https://generativelanguage.googleapis.com/v1beta/models';
const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store'
};

function reply(statusCode, payload) {
  return { statusCode, headers: JSON_HEADERS, body: JSON.stringify(payload) };
}

function parseImageDataUrl(value) {
  if (typeof value !== 'string') return null;
  const match = value.match(/^data:(image\/(?:png|jpeg|webp));base64,([a-z0-9+/=]+)$/i);
  if (!match) return null;
  return { mimeType: match[1].toLowerCase(), data: match[2] };
}

async function callGemini(model, contents, generationConfig) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const error = new Error('AI is not configured. Set GEMINI_API_KEY in your Netlify environment variables.');
    error.statusCode = 503;
    throw error;
  }

  const endpoint = `${API_ROOT}/${encodeURIComponent(model)}:generateContent`;
  const upstream = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({ contents, generationConfig })
  });
  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const error = new Error(`Gemini request failed (${upstream.status}). Check GEMINI_API_KEY and model access.`);
    error.statusCode = 502;
    throw error;
  }
  return data;
}

function getParts(data) {
  return data?.candidates?.[0]?.content?.parts || [];
}

exports.handler = async event => {
  if (event.httpMethod !== 'POST') {
    return reply(405, { error: 'Use POST for Gemini requests.' });
  }

  let input;
  try {
    input = JSON.parse(event.body || '{}');
  } catch {
    return reply(400, { error: 'Request body must be valid JSON.' });
  }

  const action = String(input.action || 'chat').toLowerCase();
  const prompt = String(input.prompt || input.message || '').trim();
  if (!prompt) return reply(400, { error: 'Add a message or image prompt first.' });
  if (prompt.length > 12000) return reply(413, { error: 'Please keep prompts under 12,000 characters.' });

  try {
    if (['image', 'generate', 'edit', 'generate-image'].includes(action)) {
      const imageModel = process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-image';
      const parts = [{ text: prompt }];
      if (action === 'edit' && input.image) {
        const image = parseImageDataUrl(input.image);
        if (!image) return reply(400, { error: 'Image edits need a PNG, JPEG, or WebP data URL.' });
        if (image.data.length > 12_000_000) return reply(413, { error: 'That image is too large to send for editing.' });
        parts.unshift({ inlineData: image });
      }
      const data = await callGemini(imageModel, [{ role: 'user', parts }], {
        responseModalities: ['TEXT', 'IMAGE']
      });
      const imagePart = getParts(data).find(part => part.inlineData?.data || part.inline_data?.data);
      const image = imagePart?.inlineData || imagePart?.inline_data;
      if (!image?.data) return reply(502, { error: 'Gemini did not return an image. Try a different prompt.' });
      const mimeType = /^image\/(png|jpeg|webp)$/i.test(image.mimeType || image.mime_type || '')
        ? (image.mimeType || image.mime_type).toLowerCase()
        : 'image/png';
      return reply(200, { image: `data:${mimeType};base64,${image.data}`, mimeType });
    }

    const textModel = process.env.GEMINI_TEXT_MODEL || 'gemini-3.8-flash';
    const data = await callGemini(textModel, [{ role: 'user', parts: [{ text: prompt }] }], {
      temperature: 0.7,
      maxOutputTokens: 900
    });
    const text = getParts(data).map(part => part.text || '').join('').trim();
    if (!text) return reply(502, { error: 'Gemini returned no text. Please try again.' });
    return reply(200, { reply: text });
  } catch (error) {
    return reply(error.statusCode || 502, {
      error: error.statusCode
        ? error.message
        : 'The Gemini service is unavailable. Check the server API key and try again.'
    });
  }
};
