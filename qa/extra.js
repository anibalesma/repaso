const { chromium } = require('playwright');
const Q = '/tmp/claude-0/qa/', URL = 'file:///home/user/web-estudio/index.html';
const res = []; const ok = (n, c, i = '') => res.push([c ? 'PASS' : 'FAIL', n, i]);
(async () => {
  const b = await chromium.launch();
  // gate: test hooks hidden by default
  let c = await b.newContext({ locale: 'es-ES' }); await c.route(/cdnjs|fonts/, r => r.abort()); let p = await c.newPage();
  await p.goto(URL); await p.waitForSelector('[data-f=name]');
  ok('RepasoCore hidden in normal use', await p.evaluate(() => typeof window.RepasoCore === 'undefined'));
  await c.close();
  // with test flag
  c = await b.newContext({ locale: 'es-ES' }); await c.route(/cdnjs|fonts/, r => r.abort());
  await c.addInitScript(() => localStorage.setItem('repaso-test', '1')); p = await c.newPage(); await p.goto(URL); await p.waitForSelector('[data-f=name]');
  const r = await p.evaluate(() => {
    const C = window.RepasoCore, out = [], t = (n, v) => out.push([v ? 'PASS' : 'FAIL', n]);
    const mk = i => ({ q: 'P' + i, options: ['a' + i, 'b' + i, 'c' + i, 'd' + i], correct: 0, explain: 'e' });
    let th = false; try { C.validTest({ questions: [mk(1), mk(2), mk(3)] }, 5) } catch (e) { th = e.code === 'bad_shape' } t('validTest throws when fewer than requested', th);
    t('validTest returns exactly n when more valid', C.validTest({ questions: [1, 2, 3, 4, 5, 6, 7].map(mk) }, 5).length === 5);
    const pos = new Set(C.validTest({ questions: Array.from({ length: 40 }, (_, i) => mk(i)) }, 40).map(q => q.correct)); t('correct answers spread over all 4 positions', pos.size === 4);
    const w = C.validWritten({ questions: [{ q: 'a', points: 3 }, { q: 'b', points: 3 }, { q: 'c', points: 3 }] }, 3); t('validWritten sums 10', Math.abs(w.reduce((a, q) => a + q.points, 0) - 10) < 1e-9);
    t('esc escapes html', C.esc('<img onerror=1>"') === '&lt;img onerror=1&gt;&quot;');
    t('addDays crosses year end', C.addDays('2026-12-31', 1) === '2027-01-01');
    t('addDays crosses month in leap year', C.addDays('2028-02-28', 1) === '2028-02-29');
    t('diffDays across year', C.diffDays('2026-12-30', '2027-01-02') === 3);
    let c1 = C.srs({}, 0, '2026-12-15'); t('srs fail stays due today', c1.due === '2026-12-15');
    return out;
  });
  r.forEach(x => ok(x[1], x[0] === 'PASS'));
  // local mode: unload flush writes synchronously; many quick saves keep the last value
  await p.fill('[data-f=name]', 'Marta'); await p.click('[data-act=obnext]'); await p.click('text=ESO'); await p.click('label:has-text("3º")'); await p.click('[data-act=obnext]');
  await p.fill('[data-sub="0"][data-k=name]', 'Física'); await p.waitForTimeout(100);
  await c.close();
  console.log(res.map(x => x.join(' | ')).join('\n')); const f = res.filter(x => x[0] === 'FAIL'); console.log(`\n${res.length - f.length}/${res.length} passed`); await b.close();
})().catch(e => { console.log(res.map(x => x.join(' | ')).join('\n')); console.error('CRASH', e.message.split('\n')[0]); process.exit(1) });
