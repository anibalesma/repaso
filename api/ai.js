// Vercel serverless function: proxy to the Anthropic Messages API. The key never reaches the browser.
// Env: ANTHROPIC_API_KEY (required), ACCESS_CODE (recommended: only people who know it can spend your credit),
//      MODEL_DEFAULT, MODEL_QUICK, RATE_PER_MIN (per IP, default 20).
const MODELS = { default: process.env.MODEL_DEFAULT || 'claude-sonnet-5-5', quick: process.env.MODEL_QUICK || 'claude-haiku-5-5' };
const MAX_BYTES = 262144, MAX_IMAGES = 4, MAX_IMG_B64 = 2_000_000;
const hits = new Map(); // shortcut: per-instance memory, resets on cold start; use a shared store (e.g. Upstash) for real limits

function limited(ip) {
  const now = Date.now(), max = +process.env.RATE_PER_MIN || 20;
  const a = (hits.get(ip) || []).filter(t => now - t < 60000);
  a.push(now); hits.set(ip, a);
  return a.length > max;
}
const bad = (res, status, code) => res.status(status).json({ code });

module.exports = async (req, res) => {
  if (req.method !== 'POST') return bad(res, 405, 'bad_request');
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return bad(res, 500, 'capability_disabled');
  const code = process.env.ACCESS_CODE;
  if (code && req.headers['x-access-code'] !== code) return bad(res, 401, 'not_granted');
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (limited(ip)) return bad(res, 429, 'rate_limited');

  const b = req.body && typeof req.body === 'object' ? req.body : {};
  const msgs = Array.isArray(b.messages) ? b.messages : [];
  if (!msgs.length || msgs.length > 60 || JSON.stringify(msgs).length > MAX_BYTES + MAX_IMAGES * MAX_IMG_B64) return bad(res, 400, 'prompt_too_large');
  let images = 0;
  for (const m of msgs) {
    if (!['user', 'assistant'].includes(m?.role)) return bad(res, 400, 'bad_request');
    if (typeof m.content === 'string') { if (Buffer.byteLength(m.content) > MAX_BYTES) return bad(res, 400, 'prompt_too_large'); continue; }
    if (!Array.isArray(m.content)) return bad(res, 400, 'bad_request');
    for (const c of m.content) {
      if (c?.type === 'text' && typeof c.text === 'string' && Buffer.byteLength(c.text) <= MAX_BYTES) continue;
      if (c?.type === 'image' && ['image/jpeg', 'image/png', 'image/webp'].includes(c.source?.media_type) && typeof c.source.data === 'string' && c.source.data.length <= MAX_IMG_B64 && ++images <= MAX_IMAGES) continue;
      return bad(res, 400, 'image_rejected');
    }
  }
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MODELS[b.tier] || MODELS.default, max_tokens: 8000, messages: msgs }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return bad(res, r.status === 429 ? 429 : 502, r.status === 429 ? 'rate_limited' : 'upstream_error');
    const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
    if (!text) return bad(res, 502, 'empty_completion');
    return res.status(200).json({ text, truncated: j.stop_reason === 'max_tokens' });
  } catch (e) { return bad(res, 502, 'upstream_error'); }
};
