// Gives the app a `window.claude` with only `sample`, backed by the Google Gemini API (free tier).
// Each student pastes their own free key; it stays in this browser and is sent only to Google.
// No `db`/`user`: the app then stores data in this browser only and says so.
(() => {
  if (window.claude) return;
  const API = 'https://generativelanguage.googleapis.com/v1beta/', KEY = 'repaso-gkey', MODEL = 'repaso-gmodel';
  const L = (es, ca, en) => ({ es, ca, en }[(navigator.language || 'es').slice(0, 2)] || en);
  const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
  const err = (code, extra) => Object.assign({ code }, extra);
  // In-page form (window.prompt is blocked or hidden in many mobile browsers)
  function report(msg) {
    console.warn('[Repaso IA]', msg);
    let b = document.getElementById('gemini-err');
    if (!b) { b = document.createElement('div'); b.id = 'gemini-err'; b.setAttribute('role', 'alert'); b.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:9999;background:#fff3cd;color:#3b2f00;border:2px solid #ffd23f;border-radius:14px;padding:10px 14px;font:14px system-ui,sans-serif;word-break:break-word'; b.onclick = () => b.remove(); document.body.appendChild(b); }
    b.textContent = msg + '  (' + L('toca para cerrar', 'toca per tancar', 'tap to close') + ')';
  }
  function askKey(why) {
    return new Promise((ok, no) => {
      const d = document.createElement('dialog');
      d.style.cssText = 'max-width:440px;width:92%;border:0;border-radius:20px;padding:22px;font:16px system-ui,sans-serif';
      d.innerHTML = `<form method="dialog"><h3 style="margin:0 0 8px">${L('Clave gratuita de Google Gemini', 'Clau gratuïta de Google Gemini', 'Free Google Gemini key')}</h3>
        ${why ? `<p style="color:#c0392b;margin:0 0 8px">${why}</p>` : ''}
        <p style="margin:0 0 10px">${L('Para usar la IA necesitas una clave gratuita: entra en', 'Per fer servir la IA necessites una clau gratuïta: entra a', 'To use the AI you need a free key: go to')} <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>, ${L('crea una clave y pégala aquí. Se guarda solo en este navegador.', 'crea una clau i enganxa-la aquí. Es desa només en aquest navegador.', 'create a key and paste it here. It is stored only in this browser.')}</p>
        <input id="gk" autocomplete="off" spellcheck="false" style="width:100%;box-sizing:border-box;padding:10px;font-size:16px;margin-bottom:12px" placeholder="AIza…">
        <div style="display:flex;gap:8px;justify-content:flex-end"><button value="no" type="submit">${L('Cancelar', 'Cancel·la', 'Cancel')}</button><button value="yes" type="submit" style="font-weight:700">${L('Guardar', 'Desa', 'Save')}</button></div></form>`;
      document.body.appendChild(d);
      d.onclose = () => { const k = d.querySelector('#gk').value.trim(); d.remove(); if (d.returnValue === 'yes' && k) { localStorage.setItem(KEY, k); ok(k); } else no(err('not_granted')); };
      d.showModal();
    });
  }
  async function g(path, key, body, signal) {
    let r;
    try { r = await fetch(API + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: body && JSON.stringify(body), signal }); }
    catch (e) { if (e?.name !== 'AbortError') report(L('No se pudo conectar con Google (red, bloqueo del navegador o extensión). ', 'No s\'ha pogut connectar amb Google. ', 'Could not reach Google (network, browser or extension block). ') + (e?.message || '')); throw e?.name === 'AbortError' ? err('cancelled') : err('upstream_error'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const gm = `Google ${r.status}: ${j.error?.message || r.statusText || ''}`.slice(0, 300); if (r.status !== 404) report(gm); else console.warn('[Repaso IA]', gm); if (r.status === 429) throw err('rate_limited'); if ([400, 401, 403].includes(r.status) && /API key|PERMISSION|UNAUTHENTICATED|API_KEY/i.test(JSON.stringify(j))) throw err('not_granted'); throw err('upstream_error', { status: r.status, message: gm }); }
    return j;
  }
  // Candidate models, newest first; plain flash before lite (quick tier: lite first). A model that Google lists
  // but refuses (404 "no longer available to new users") is skipped and the next one is tried.
  async function models(key, quick) {
    const j = await g('models?pageSize=200', key);
    const ver = n => (n.match(/(\d+(?:\.\d+)?)/) || [0, 0])[1] * 1;
    const ok = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /flash/i.test(m.name) && !/(image|tts|live|audio|thinking|preview|exp|latest|robotics|computer)/i.test(m.name))
      .map(m => m.name.replace(/^models\//, '')).sort((x, y) => ver(y) - ver(x));
    const lite = ok.filter(n => /lite/i.test(n)), full = ok.filter(n => !/lite/i.test(n));
    return quick ? [...lite, ...full] : [...full, ...lite];
  }
  async function run(input, o, json) {
    let key = localStorage.getItem(KEY) || await askKey();
    const msgs = typeof input === 'string' ? [{ role: 'user', content: input }] : input;
    const contents = msgs.map((m, i) => {
      const parts = [{ text: String(m.content) }];
      if (o.images?.length && i === msgs.length - 1) return { role: 'user', parts: [...o.images.map(b => ({ _b: b })), ...parts] };
      return { role: m.role === 'assistant' ? 'model' : 'user', parts };
    });
    for (const c of contents) c.parts = await Promise.all(c.parts.map(async p => p._b ? { inline_data: { mime_type: p._b.type || 'image/jpeg', data: await b64(p._b) } } : p));
    const body = { contents, generationConfig: { maxOutputTokens: 8000, ...(json ? { responseMimeType: 'application/json' } : {}) } };
    try {
      const tag = MODEL + (o.modelTier === 'quick' ? '-q' : ''), saved = localStorage.getItem(tag);
      const list = saved ? [saved] : await models(key, o.modelTier === 'quick');
      let j = null, last = null;
      for (let i = 0; i < list.length && !j; i++) {
        try { j = await g(`models/${list[i]}:generateContent`, key, body, o.signal); localStorage.setItem(tag, list[i]); }
        catch (e) { last = e; if (e.status === 404) { localStorage.removeItem(tag); if (saved) return run(input, o, json); continue; } report(e.message || 'Google error'); throw e; }
        if (i >= 4) break;
      }
      if (!j) { report((last && last.message) || 'No hay ningún modelo disponible con esta clave'); throw last || err('capability_disabled'); }
      const c = j.candidates?.[0], text = (c?.content?.parts || []).map(p => p.text || '').join('');
      if (!text) throw err(c?.finishReason === 'SAFETY' ? 'refused' : 'empty_completion');
      return { text, truncated: c.finishReason === 'MAX_TOKENS' };
    } catch (e) { if (e.code === 'not_granted') { const had = !!localStorage.getItem(KEY); localStorage.removeItem(KEY); if (had) { askKey(L('La clave no es válida. Prueba con otra.', 'La clau no és vàlida. Prova-ne una altra.', 'That key is not valid. Try another.')).catch(() => {}); } } throw e; }
  }
  async function sample(input, o = {}) { const r = await run(input, o, false); o.onText?.({ text: r.text, delta: r.text }); return r; }
  sample.json = async (input, o = {}) => {
    const r = await run(input, o, true), m = r.text.replace(/```(?:json)?/g, '').match(/[\[{][\s\S]*[\]}]/);
    try { return JSON.parse(m[0]); } catch (e) { throw err('invalid_json', { text: r.text }); }
  };
  sample.limits = async () => ({ maxPromptBytes: 262144, images: { maxCount: 4, maxInputBytes: 20e6, mediaTypes: ['image/jpeg', 'image/png', 'image/webp'] } });

  // Small link to replace the saved key
  addEventListener('DOMContentLoaded', () => {
    const b = document.createElement('button'); b.type = 'button';
    b.textContent = L('Cambiar clave de IA', 'Canvia la clau d\'IA', 'Change AI key');
    b.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9998;font:12px system-ui,sans-serif;padding:4px 10px;border-radius:12px;border:1px solid #ccd;background:#fff;opacity:.8;cursor:pointer';
    b.onclick = () => askKey().catch(() => {});
    document.body.appendChild(b);
  });
  window.claude = { use: async n => (n === 'sample' ? sample : null) };
})();
