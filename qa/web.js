// Web build: the app + Gemini shim, with Google's API mocked. Checks the request shapes and error mapping.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const R = []; const ok = (n, c, i = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' ' + i));
(async () => {
  const srv = http.createServer((q, s) => { const f = path.join(__dirname, '../docs', q.url === '/' ? 'index.html' : q.url.split('#')[0].split('?')[0]); if (!fs.existsSync(f)) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : 'text/html'); s.end(fs.readFileSync(f)); }).listen(0);
  const port = srv.address().port, b = await chromium.launch(), c = await b.newContext({ locale: 'es-ES' });
  await c.route(/cdnjs|fonts/, x => x.abort());
  const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  const calls = []; let mode = 'ok';
  await p.route('https://generativelanguage.googleapis.com/**', async rt => {
    const req = rt.request(), url = req.url(), key = req.headers()['x-goog-api-key']; calls.push({ url, key, body: req.postData() && JSON.parse(req.postData()) });
    if (/\/models\?/.test(url)) return rt.fulfill({ json: { models: [{ name: 'models/gemini-x-flash-lite', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-x-flash', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-x-flash-image', supportedGenerationMethods: ['generateContent'] }, { name: 'models/embed', supportedGenerationMethods: ['embedContent'] }] }, headers: { 'access-control-allow-origin': '*' } });
    if (mode === '429') return rt.fulfill({ status: 429, json: { error: { status: 'RESOURCE_EXHAUSTED' } }, headers: { 'access-control-allow-origin': '*' } });
    if (mode === 'badkey') return rt.fulfill({ status: 400, json: { error: { message: 'API key not valid' } }, headers: { 'access-control-allow-origin': '*' } });
    const json = req.postData().includes('responseMimeType');
    rt.fulfill({ json: { candidates: [{ content: { parts: [{ text: json ? '```json\n{"a":1}\n```' : 'hola' }] }, finishReason: 'STOP' }] }, headers: { 'access-control-allow-origin': '*' } });
  });
  
  await p.goto(`http://localhost:${port}/`); await p.waitForSelector('[data-f=name]');
  setTimeout(async () => { await p.waitForSelector('dialog[open] #gk'); await p.fill('#gk', 'KEY123'); await p.click('dialog[open] button[value=yes]'); }, 300);
  const r = await p.evaluate(async () => {
    const s = await window.claude.use('sample'), out = {};
    out.t = (await s([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, { role: 'user', content: 'c' }])).text;
    out.j = await s.json('dame json', { modelTier: 'quick' });
    out.i = (await s('mira', { images: [new Blob(['x'], { type: 'image/png' })] })).text;
    out.db = await window.claude.use('db'); return out;
  });
  const gen = calls.filter(x => /generateContent/.test(x.url));
  ok('asks key once and sends it in header', calls.every(x => x.key === 'KEY123'));
  ok('picks plain flash for text, skips image/embed models', /gemini-x-flash:generate/.test(gen[0].url));
  ok('quick tier picks lite', /flash-lite:generate/.test(gen[1].url));
  ok('assistant role mapped to model', gen[0].body.contents.map(x => x.role).join() === 'user,model,user');
  ok('json uses responseMimeType and fenced output parsed', gen[1].body.generationConfig.responseMimeType === 'application/json' && r.j.a === 1);
  ok('image sent as inline_data', gen[2].body.contents[0].parts.some(x => x.inline_data?.mime_type === 'image/png'));
  ok('model list fetched once', calls.filter(x => /\/models\?/.test(x.url)).length === 2); // text + quick
  ok('no db/user: local-only storage', r.db === null);
  mode = '429'; const e1 = await p.evaluate(async () => { try { await (await window.claude.use('sample'))('x'); } catch (e) { return e.code } }); ok('429 -> rate_limited', e1 === 'rate_limited', e1);
  mode = 'badkey'; await p.evaluate(() => localStorage.setItem('repaso-gkey', 'BAD')); const e2 = await p.evaluate(async () => { try { await (await window.claude.use('sample'))('x'); } catch (e) { return e.code } }); ok('bad key -> not_granted, key forgotten, form shown again', e2 === 'not_granted' && await p.evaluate(() => !localStorage.getItem('repaso-gkey')), e2);
  // Google lists a model it no longer serves to new keys: the shim must fall back to the next one
  await p.evaluate(() => { localStorage.setItem('repaso-gkey', 'KEY123'); localStorage.removeItem('repaso-gmodel'); localStorage.removeItem('repaso-gmodel-q'); document.getElementById('gemini-err')?.remove(); });
  await p.unroute('https://generativelanguage.googleapis.com/**'); const tried = [];
  await p.route('https://generativelanguage.googleapis.com/**', async rt => { const u = rt.request().url(), h = { 'access-control-allow-origin': '*' };
    if (/\/models\?/.test(u)) return rt.fulfill({ json: { models: ['gemini-2.5-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.5-flash-image'].map(n => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })) }, headers: h });
    const n = u.match(/models\/([^:]+):/)[1]; tried.push(n);
    if (n !== 'gemini-3.5-flash-lite') return rt.fulfill({ status: 404, json: { error: { message: 'This model ' + n + ' is no longer available to new users' } }, headers: h });
    rt.fulfill({ json: { candidates: [{ content: { parts: [{ text: 'ok' }] }, finishReason: 'STOP' }] }, headers: h }); });
  const fb = await p.evaluate(async () => (await (await window.claude.use('sample'))('x')).text);
  ok('falls back past refused models to the one that works', fb === 'ok' && tried.join() === 'gemini-3.5-flash,gemini-2.5-flash,gemini-3.5-flash-lite', tried.join());
  ok('no yellow banner when a fallback worked', await p.evaluate(() => !document.getElementById('gemini-err')));
  ok('working model remembered', await p.evaluate(() => localStorage.getItem('repaso-gmodel') === 'gemini-3.5-flash-lite'));
  ok('no JS errors', errs.length === 0, errs.join('|'));
  await b.close(); srv.close();
  console.log(R.join('\n')); console.log(`\n${R.filter(x => x[0] === 'P').length}/${R.length} passed`);
})().catch(e => { console.log(R.join('\n')); console.error('CRASH', e.message.split('\n')[0]); process.exit(1) });
