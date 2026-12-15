// Gives the app a `window.claude` with only `sample`, backed by the Google Gemini API (free tier).
// Each student pastes their own free key; it stays in this browser and is sent only to Google.
// No `db`/`user`: the app then stores data in this browser only and says so.
(() => {
  if (window.claude) return;
  const API = 'https://generativelanguage.googleapis.com/v1beta/', KEY = 'repaso-gkey', MODEL = 'repaso-gmodel';
  const L = (es, ca, en) => ({ es, ca, en }[(navigator.language || 'es').slice(0, 2)] || en);
  const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
  const err = (code, extra) => Object.assign({ code }, extra);
  function askKey() {
    const k = prompt(L('Pega tu clave gratuita de Google Gemini (se consigue en aistudio.google.com/apikey). Se guarda solo en este navegador.',
      'Enganxa la teva clau gratuïta de Google Gemini (aistudio.google.com/apikey). Es desa només en aquest navegador.',
      'Paste your free Google Gemini key (get it at aistudio.google.com/apikey). It is stored only in this browser.'));
    if (!k) throw err('not_granted'); localStorage.setItem(KEY, k.trim()); return k.trim();
  }
  async function g(path, key, body, signal) {
    let r;
    try { r = await fetch(API + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: body && JSON.stringify(body), signal }); }
    catch (e) { throw e?.name === 'AbortError' ? err('cancelled') : err('upstream_error'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { if (r.status === 429) throw err('rate_limited'); if ([400, 401, 403].includes(r.status) && /API key|PERMISSION|UNAUTHENTICATED|API_KEY/i.test(JSON.stringify(j))) throw err('not_granted'); throw err('upstream_error'); }
    return j;
  }
  async function model(key, quick) {
    const saved = localStorage.getItem(MODEL + (quick ? '-q' : ''));
    if (saved) return saved;
    const j = await g('models?pageSize=200', key);
    const ok = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /flash/i.test(m.name) && !/(image|tts|live|audio|thinking|preview|exp|latest)/i.test(m.name) || false);
    const lite = ok.filter(m => /lite/i.test(m.name)), full = ok.filter(m => !/lite/i.test(m.name));
    const pick = (quick ? lite[0] || full[0] : full[0] || lite[0]) || ok[0];
    if (!pick) throw err('capability_disabled');
    const name = pick.name.replace(/^models\//, ''); localStorage.setItem(MODEL + (quick ? '-q' : ''), name); return name;
  }
  async function run(input, o, json) {
    let key = localStorage.getItem(KEY) || askKey();
    const msgs = typeof input === 'string' ? [{ role: 'user', content: input }] : input;
    const contents = msgs.map((m, i) => {
      const parts = [{ text: String(m.content) }];
      if (o.images?.length && i === msgs.length - 1) return { role: 'user', parts: [...o.images.map(b => ({ _b: b })), ...parts] };
      return { role: m.role === 'assistant' ? 'model' : 'user', parts };
    });
    for (const c of contents) c.parts = await Promise.all(c.parts.map(async p => p._b ? { inline_data: { mime_type: p._b.type || 'image/jpeg', data: await b64(p._b) } } : p));
    const body = { contents, generationConfig: { maxOutputTokens: 8000, ...(json ? { responseMimeType: 'application/json' } : {}) } };
    try {
      const j = await g(`models/${await model(key, o.modelTier === 'quick')}:generateContent`, key, body, o.signal);
      const c = j.candidates?.[0], text = (c?.content?.parts || []).map(p => p.text || '').join('');
      if (!text) throw err(c?.finishReason === 'SAFETY' ? 'refused' : 'empty_completion');
      return { text, truncated: c.finishReason === 'MAX_TOKENS' };
    } catch (e) { if (e.code === 'not_granted') localStorage.removeItem(KEY); throw e; }
  }
  async function sample(input, o = {}) { const r = await run(input, o, false); o.onText?.({ text: r.text, delta: r.text }); return r; }
  sample.json = async (input, o = {}) => {
    const r = await run(input, o, true), m = r.text.replace(/```(?:json)?/g, '').match(/[\[{][\s\S]*[\]}]/);
    try { return JSON.parse(m[0]); } catch (e) { throw err('invalid_json', { text: r.text }); }
  };
  sample.limits = async () => ({ maxPromptBytes: 262144, images: { maxCount: 4, maxInputBytes: 20e6, mediaTypes: ['image/jpeg', 'image/png', 'image/webp'] } });
  window.claude = { use: async n => (n === 'sample' ? sample : null) };
})();
