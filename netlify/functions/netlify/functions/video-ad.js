'use strict';

// Configure VIDEO_API_URL and VIDEO_API_KEY in Netlify.
// The gateway accepts POST with the ad specification and returns
// { jobId, status, progress? } or { videoUrl }. GET ?jobId=... checks a job.
const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
const reply = (statusCode, body) => ({
  statusCode, headers,
  body: JSON.stringify(body.error
    ? { jobId: null, status: 'failed', videoUrl: null, ...body }
    : body)
});
const formats = new Set(['9:16', '1:1', '16:9']);
const presenters = new Set(['hands', 'studio', 'lifestyle', 'none']);
const audioOptions = new Set(['Auto', 'Voice', 'Music', 'Silent']);

function normalizeResult(data, fallbackId) {
  if (!data || typeof data !== 'object') return {};
  const body = data.data && typeof data.data === 'object' ? data.data : data;
  const aliases = {
    created: 'queued', pending: 'queued', queued: 'queued', starting: 'processing', running: 'processing', processing: 'processing',
    in_progress: 'processing', succeeded: 'completed', done: 'completed',
    completed: 'completed', failed: 'failed', error: 'failed', cancelled: 'failed', canceled: 'failed'
  };
  const result = { jobId: null, status: fallbackId ? 'processing' : 'queued', videoUrl: null, error: null };
  const id = body.jobId || body.job_id || body.id || fallbackId;
  if (typeof id === 'string' && id.length <= 200) result.jobId = id;
  if (typeof body.status === 'string') result.status = aliases[body.status.toLowerCase()] || 'processing';
  if (Number.isFinite(body.progress)) result.progress = Math.max(0, Math.min(100, body.progress));
  const output = body.output;
  const videoUrl = body.videoUrl || body.video_url || body.video?.url
    || (typeof output === 'string' ? output : output?.videoUrl || output?.video_url || output?.url)
    || (Array.isArray(output) ? output[0] : null);
  if (typeof videoUrl === 'string' && result.status !== 'failed') {
    try {
      const url = new URL(videoUrl);
      if (url.protocol === 'https:' || url.protocol === 'http:') {
        result.videoUrl = url.href;
        result.status = 'completed';
      }
    } catch { /* An invalid URL must not be returned as a playable video. */ }
  }
  if (result.status === 'failed') result.error = 'Video generation failed. Please retry.';
  return result;
}

exports.handler = async event => {
  if (!['POST', 'GET'].includes(event.httpMethod)) {
    return reply(405, { code: 'METHOD', error: 'Use POST to generate or GET to check a job.' });
  }
  const endpoint = process.env.VIDEO_API_URL || process.env.VIDEO_AD_API_URL;
  const apiKey = process.env.VIDEO_API_KEY || process.env.VIDEO_AD_API_KEY;
  if (!endpoint || !apiKey) {
    // A handled configuration state lets the app offer its local export.
    return reply(200, { status: 'failed', code: 'UNCONFIGURED', error: 'Video API credentials are not configured on the server.' });
  }

  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:') return reply(200, { status: 'failed', code: 'UNCONFIGURED', error: 'Configure an HTTPS video gateway URL.' });
    let payload, jobId;
    if (event.httpMethod === 'GET') {
      jobId = event.queryStringParameters?.jobId;
      if (typeof jobId !== 'string' || !jobId || jobId.length > 200) {
        return reply(400, { code: 'BAD_REQUEST', error: 'A valid job ID is required.' });
      }
      url.searchParams.set('jobId', jobId);
    } else {
      let input;
      try {
        const body = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : event.body;
        if (!body || body.length > 5_500_000) return reply(413, { code: 'TOO_LARGE', error: 'Video request is too large.' });
        input = JSON.parse(body);
      } catch {
        return reply(400, { code: 'BAD_REQUEST', error: 'Invalid video request.' });
      }
      if (!input || !formats.has(input.format) || ![5, 8, 10].includes(input.duration)
        || !presenters.has(input.presenter) || !audioOptions.has(input.audio)
        || !Array.isArray(input.images) || input.images.length < 1 || input.images.length > 4
        || !input.images.every(image => typeof image === 'string' && /^data:image\/(jpeg|png);base64,[a-z0-9+/=]+$/i.test(image))
        || !Array.isArray(input.shots) || input.shots.length !== 4
        || !input.shots.every(shot => shot && Number.isFinite(shot.start) && Number.isFinite(shot.duration)
          && Number.isInteger(shot.imageIndex) && shot.imageIndex >= 0 && shot.imageIndex < input.images.length)) {
        return reply(400, { code: 'BAD_REQUEST', error: 'Check the product images and ad settings.' });
      }
      payload = {
        product: String(input.product || 'the product').slice(0, 100),
        message: String(input.message || '').slice(0, 200),
        format: input.format, duration: input.duration, presenter: input.presenter,
        audio: input.audio, images: input.images,
        shots: input.shots.map(shot => ({
          title: String(shot.title || '').slice(0, 60),
          description: String(shot.description || '').slice(0, 500),
          start: shot.start, duration: shot.duration, imageIndex: shot.imageIndex
        }))
      };
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const upstream = await fetch(url, {
        method: event.httpMethod,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: payload ? JSON.stringify(payload) : undefined,
        signal: controller.signal
      });
      if (!upstream.ok) return reply(502, { code: 'PROVIDER_ERROR', error: 'The video provider could not complete the request.' });
      const result = normalizeResult(await upstream.json(), jobId);
      if (!result.videoUrl && !result.jobId && result.status !== 'failed') {
        return reply(502, { code: 'PROVIDER_ERROR', error: 'The video provider returned an incomplete response.' });
      }
      if (result.status === 'completed' && !result.videoUrl) {
        return reply(502, { code: 'PROVIDER_ERROR', error: 'The provider completed the job without a video URL.' });
      }
      return reply(200, result);
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    return reply(502, { code: 'PROVIDER_ERROR', error: 'The video provider is unavailable. Please retry.' });
  }
};
