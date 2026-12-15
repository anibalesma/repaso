// Gives the app a `window.claude` with only the `sample` capability, backed by /api/ai.
// No `db`/`user`: the app then stores data in this browser only and says so.
(() => {
  if (window.claude) return;
  const KEY = 'repaso-access';
  const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
  async function call(messages, o) {
    const hdr = { 'content-type': 'application/json' };
    for (let attempt = 0; attempt < 2; attempt++) {
      const code = localStorage.getItem(KEY); if (code) hdr['x-access-code'] = code;
      let r;
      try { r = await fetch('/api/ai', { method: 'POST', headers: hdr, body: JSON.stringify({ messages, tier: o.modelTier }), signal: o.signal }); }
      catch (e) { throw e?.name === 'AbortError' ? { code: 'cancelled' } : { code: 'upstream_error' }; }
      const j = await r.json().catch(() => ({}));
      if (r.status === 401 && attempt === 0) { const c = prompt('Código de acceso de Repaso / Codi d\'accés / Access code'); if (!c) throw { code: 'not_granted' }; localStorage.setItem(KEY, c.trim()); continue; }
      if (r.status === 401) localStorage.removeItem(KEY);
      if (!r.ok) throw { code: j.code || 'upstream_error' };
      return j;
    }
  }
  async function sample(input, o = {}) {
    let msgs = typeof input === 'string' ? [{ role: 'user', content: input }] : input.map(m => ({ ...m }));
    if (o.images?.length) {
      const imgs = await Promise.all(o.images.map(async b => ({ type: 'image', source: { type: 'base64', media_type: b.type || 'image/jpeg', data: await b64(b) } })));
      const last = msgs[msgs.length - 1]; msgs[msgs.length - 1] = { role: 'user', content: [...imgs, { type: 'text', text: String(last.content) }] };
    }
    const j = await call(msgs, o);
    o.onText?.({ text: j.text, delta: j.text });
    return { text: j.text, truncated: !!j.truncated };
  }
  sample.json = async (input, o = {}) => {
    const j = await sample(input, o);
    const m = j.text.replace(/```(?:json)?/g, '').match(/[\[{][\s\S]*[\]}]/);
    try { return JSON.parse(m[0]); } catch (e) { throw { code: 'invalid_json', text: j.text }; }
  };
  sample.limits = async () => ({ maxPromptBytes: 262144, images: { maxCount: 4, maxInputBytes: 20e6, mediaTypes: ['image/jpeg', 'image/png', 'image/webp'] } });
  window.claude = { use: async n => (n === 'sample' ? sample : null) };
})();
