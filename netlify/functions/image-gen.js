'use strict';

const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store'
};
const reply = (statusCode, payload) => ({
  statusCode, headers,
  body: JSON.stringify({ imageUrl: null, base64Data: null, provider: null, error: null, ...payload })
});
const sizes = {
  '1:1': '1024x1024', '16:9': '1536x864', '9:16': '864x1536',
  '4:3': '1344x1008', '3:4': '1008x1344', '3:2': '1536x1024', '2:3': '1024x1536'
};

function parseReference(value) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || value.length > 4_500_000) throw new Error('Reference photo is too large.');
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/i.exec(value);
  if (!match || match[2].length % 4 !== 0) throw new Error('Use a PNG, JPEG, or WebP reference photo.');
  return { mimeType: match[1].toLowerCase(), data: match[2], url: value };
}

async function geminiImage(prompt, ratio, reference, key, signal) {
  const model = process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-image';
  if (!/^[a-zA-Z0-9._-]+$/.test(model)) throw new Error('Invalid server image model.');
  const parts = [{ text: prompt }];
  if (reference) parts.push({ inlineData: { mimeType: reference.mimeType, data: reference.data } });
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: ratio } }
    })
  });
  if (!response.ok) return { status: response.status };
  const data = await response.json();
  const part = data.candidates?.flatMap(candidate => candidate.content?.parts || [])
    .find(item => !item.thought && (item.inlineData?.data || item.inline_data?.data));
  const image = part?.inlineData || part?.inline_data;
  return { data: image?.data, mimeType: image?.mimeType || image?.mime_type || 'image/png' };
}

async function openaiImage(prompt, ratio, reference, key, signal) {
  const model = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2.5-sunburst';
  const body = { model, prompt, size: sizes[ratio], output_format: 'jpeg', output_compression: 85 };
  if (reference) body.images = [{ image_url: reference.url }];
  const response = await fetch('https://api.openai.com/v1/images/' + (reference ? 'edits' : 'generations'), {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify(body)
  });
  if (!response.ok) return { status: response.status };
  const data = await response.json();
  return { data: data.data?.[0]?.b64_json, mimeType: 'image/jpeg' };
}

exports.handler = async event => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Use POST to generate an image.' });
  if ((event.body || '').length > 4_600_000) return reply(413, { error: 'Reference photo is too large.' });
  let input;
  try {
    const body = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : event.body;
    input = JSON.parse(body || '{}');
  } catch {
    return reply(400, { error: 'Request body must be valid JSON.' });
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) return reply(400, { error: 'Invalid request.' });
  const prompt = typeof input.prompt === 'string' ? input.prompt.trim() : '';
  const ratio = input.aspectRatio || '1:1';
  if (!prompt || prompt.length > 12000) return reply(400, { error: 'Enter a prompt under 12,001 characters.' });
  if (!Object.hasOwn(sizes, ratio)) return reply(400, { error: 'Choose a supported aspect ratio.' });
  let reference;
  try { reference = parseReference(input.referenceImage); }
  catch (error) { return reply(400, { error: error.message }); }

  const provider = (process.env.IMAGE_PROVIDER || (process.env.GEMINI_API_KEY ? 'gemini' : 'openai')).toLowerCase();
  const key = provider === 'gemini' ? process.env.GEMINI_API_KEY : provider === 'openai' ? process.env.OPENAI_API_KEY : '';
  if (!key) return reply(503, { error: 'Image API not configured on this server.', provider: ['gemini', 'openai'].includes(provider) ? provider : null });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 55000);
  try {
    const image = await (provider === 'gemini' ? geminiImage : openaiImage)(prompt, ratio, reference, key, controller.signal);
    if (image.status) {
      const status = image.status === 429 ? 429 : image.status === 400 ? 422 : 502;
      return reply(status, { provider, error: status === 429 ? 'Image service is busy or quota is exhausted. Try again later.' : 'Image generation failed. Check the server model configuration or try another prompt.' });
    }
    if (!image.data) return reply(422, { provider, error: 'The provider returned no image. Try a different prompt.' });
    if (image.data.length > 5_700_000) return reply(502, { provider, error: 'The generated image exceeds the server response limit. Try a simpler image.' });
    const mimeType = /^image\/(png|jpeg|webp)$/i.test(image.mimeType) ? image.mimeType : 'image/png';
    return reply(200, { provider, base64Data: image.data, mimeType });
  } catch {
    return reply(502, { provider, error: controller.signal.aborted ? 'Image generation timed out. Please try again.' : 'Image service is unavailable. Please try again.' });
  } finally {
    clearTimeout(timer);
  }
};
