// Tests the web build: API handler (Anthropic call mocked) and the browser shim against it.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
process.env.ANTHROPIC_API_KEY = 'test-key'; process.env.ACCESS_CODE = 'abc'; process.env.RATE_PER_MIN = '1000';
const handler = require('../api/ai.js');
const R = []; const ok = (n, c) => R.push((c ? 'PASS ' : 'FAIL ') + n);
let upstream = null;
global.fetch = async (u, o) => { upstream = JSON.parse(o.body); upstream.key = o.headers['x-api-key']; return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: '{"a":1}' }], stop_reason: 'end_turn' }) }; };
const call = async (body, h = {}) => { let st, out; await handler({ method: 'POST', headers: h, body }, { status: s => (st = s, { json: j => (out = j) }) }); return { st, out }; };
(async () => {
  let r = await call({ messages: [{ role: 'user', content: 'hola' }] }); ok('no access code -> 401', r.st === 401 && r.out.code === 'not_granted');
  r = await call({ messages: [{ role: 'user', content: 'hola' }], tier: 'quick' }, { 'x-access-code': 'abc' }); ok('valid -> 200 and quick model', r.st === 200 && r.out.text === '{"a":1}' && /haiku/.test(upstream.model) && upstream.key === 'test-key');
  r = await call({ messages: [{ role: 'system', content: 'x' }] }, { 'x-access-code': 'abc' }); ok('bad role rejected', r.st === 400);
  r = await call({ messages: [{ role: 'user', content: 'x'.repeat(300000) }] }, { 'x-access-code': 'abc' }); ok('oversize rejected', r.st === 400);
  r = await call({ messages: [{ role: 'user', content: [{ type: 'image', source: { media_type: 'text/html', data: 'x' } }] }] }, { 'x-access-code': 'abc' }); ok('non-image rejected', r.st === 400);
  // browser shim
  const srv = http.createServer((q, s) => { const f = path.join(__dirname, '../public', q.url === '/' ? 'index.html' : q.url.split('#')[0]); if (!fs.existsSync(f)) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : 'text/html'); s.end(fs.readFileSync(f)); }).listen(0);
  const port = srv.address().port, b = await chromium.launch(), c = await b.newContext({ locale: 'es-ES' });
  await c.route(/cdnjs|fonts/, x => x.abort());
  const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  let seen = null; await p.route('**/api/ai', async rt => { seen = rt.request().headers()['x-access-code'] || null; const body = JSON.parse(rt.request().postData()); if (seen !== 'abc') return rt.fulfill({ status: 401, json: { code: 'not_granted' } }); rt.fulfill({ json: { text: 'Respuesta de ' + body.messages.length + ' mensajes', truncated: false } }); });
  p.on('dialog', d => d.accept('abc'));
  await p.goto(`http://localhost:${port}/`); await p.waitForSelector('[data-f=name]');
  const o = await p.evaluate(async () => { const s = await window.claude.use('sample'), t = await s('hola'); localStorage.removeItem('repaso-access'); return { t: t.text, none: await window.claude.use('db') }; });
  ok('shim answers and asks code once', /Respuesta/.test(o.t) && seen === 'abc'); ok('shim offers no db/user (local storage mode)', o.none === null);
  await p.fill('[data-f=name]', 'Leo'); await p.click('[data-act=obnext]'); await p.click('text=ESO'); await p.click('label:has-text("3º")'); await p.click('[data-act=obnext]'); await p.fill('[data-sub="0"][data-k=name]', 'Física');
  ok('app says data is only in this browser', /Solo en este navegador/.test(await p.textContent('#sync')));
  ok('no JS errors', errs.length === 0);
  await b.close(); srv.close();
  console.log(R.join('\n')); console.log(`\n${R.filter(x => x[0] === 'P').length}/${R.length} passed`);
})().catch(e => { console.log(R.join('\n')); console.error('CRASH', e.message.split('\n')[0]); process.exit(1) });
