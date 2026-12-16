// Modo Matemáticas: engine unit checks + full flow with the scripted AI of mock.js.
// Usage: node qa/mates.js [path/to/index.html] [screenshot dir]
const { chromium, devices } = require('playwright');
const path = require('path');
const FILE = path.resolve(process.argv[2] || path.join(__dirname, '../index.html'));
const OUT = process.argv[3] || '/tmp/mates-qa/';
require('fs').mkdirSync(OUT, { recursive: true });
const R = []; const ok = (n, c, i = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' ' + JSON.stringify(i)));
const profile = { key: 'profile', name: 'Ana', stage: 'eso', year: 3, lang: 'es', course: '3º ESO', subjects: [{ id: 's1', name: 'Matemáticas', grade: '5', target: '7', examDate: '' }, { id: 's2', name: 'Biología', grade: '6', target: '8', examDate: '' }] };
(async () => {
  const b = await chromium.launch();
  const run = async (ctxOpts, fn) => {
    const ctx = await b.newContext({ locale: 'es-ES', ...ctxOpts });
    await ctx.route(/cdnjs|fonts/, r => r.abort());
    await ctx.addInitScript({ path: path.join(__dirname, 'mock.js') });
    await ctx.addInitScript(p => { if (!localStorage.getItem('fakedb')) localStorage.setItem('fakedb', JSON.stringify({ 'data/users/u1/profile': p })); localStorage.setItem('repaso-test', '1'); }, profile);
    const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    try { await fn(p, errs); } catch (e) { ok('crashed: ' + e.message.split('\n')[0], false, errs); await p.screenshot({ path: OUT + 'crash.png', fullPage: true }).catch(() => {}); console.log((await p.textContent('#toast').catch(() => '')) || ''); }
    await ctx.close();
  };
  // ---- pure engine and checker
  await run({}, async p => {
    await p.goto('file://' + FILE + '#inicio'); await p.waitForFunction(() => window.RepasoCore);
    const r = await p.evaluate(() => {
      const { ME, mxVerify, mxCheck, mxLines } = window.RepasoCore, out = [], ok = (n, c) => out.push([n, !!c]);
      ok('equiv 2(x+1)=2x+2', ME.equiv('2(x+1)', '2x+2')); ok('not equiv sqrt(x^2) x', !ME.equiv('sqrt(x^2)', 'x')); ok('trig identity', ME.equiv('sin(x)^2+cos(x)^2', '1'));
      ok('double root', JSON.stringify(ME.roots(ME.splitEq('x^2-4x+4=0').f, 'x')) === '[2]'); ok('pole is not a root', !ME.roots(ME.splitEq('1/x=0').f, 'x').length);
      ok('system 2 solutions', ME.solveSystem(['x^2+y^2=25', 'x+y=7'], ['x', 'y']).sols.length === 2);
      const base = { title: 't', statement: 's', concept: 'c', hints: ['a', 'b', 'c'], steps: [{ text: 'a', calc: '2*3 = 6' }, { text: 'b' }] }, V = q => mxVerify({ ...base, parts: [q] });
      const e = V({ kind: 'equation', equation: 'x^2-5x+6=0', var: 'x', answer: '2; 3' }).ex.parts[0];
      ok('set ok any order', mxCheck(e, { ans: 'x=3, x=2' }).st === 'ok'); ok('set missing -> partial', mxCheck(e, { ans: '2' }).st === 'partial'); ok('set sign', mxCheck(e, { ans: '-2;-3' }).tag === 'sign');
      ok('rejects missing root', V({ kind: 'equation', equation: 'x^2-5x+6=0', var: 'x', answer: '3' }).err); ok('rejects periodic w/o domain', V({ kind: 'equation', equation: 'sin(x)=1/2', var: 'x', answer: '30' }).err === 'part:periodic');
      ok('rejects dependent system', V({ kind: 'system', equations: ['x+y=2', '2x+2y=4'], vars: ['x', 'y'], answer: 'x=1;y=1' }).err === 'part:singular');
      ok('rejects wrong compute', V({ kind: 'compute', expr: '15*0.2', answer: '4' }).err); ok('rejects wrong derivative', V({ kind: 'derivative', f: 'sin(x^2)', var: 'x', answer: 'cos(x^2)' }).err);
      ok('rejects false arithmetic step', mxVerify({ ...base, steps: [{ text: 'a', calc: '2*3 = 7' }, { text: 'b' }], parts: [{ kind: 'compute', expr: '6', answer: '6' }] }).err === 'step_calc');
      ok('rejects 2 right options', V({ kind: 'compute', expr: '2+2', answer: '4', mode: 'choice', options: ['4', '8/2', '3', '1'], correct: 0 }).err === 'part:choice_double');
      const c = V({ kind: 'compute', expr: '1200*(1+0.03)^5', answer: '1391.13', decimals: 2 }).ex.parts[0];
      ok('decimal comma + unit', mxCheck({ ...c, unit: '€' }, { ans: '1391,13 €' }).st === 'ok'); ok('rounding partial', mxCheck(c, { ans: '1391.1' }).st === 'partial');
      const f = V({ kind: 'compute', expr: '3/4+1/6', answer: '11/12' }).ex.parts[0]; ok('unsimplified fraction ok', mxCheck(f, { ans: '22/24' }).st === 'ok'); ok('approx -> partial', mxCheck(f, { ans: '0.92' }).st === 'partial');
      const q = V({ kind: 'equivalent', expr: 'x^2-9', answer: '(x-3)(x+3)', form: 'factored' }).ex.parts[0]; ok('factored any order', mxCheck(q, { ans: '(x+3)(x-3)' }).st === 'ok'); ok('expanded -> partial form', mxCheck(q, { ans: 'x^2-9' }).why === 'mxFactored');
      const d = V({ kind: 'derivative', f: 'sin(x^2)', var: 'x', answer: '2x cos(x^2)' }).ex.parts[0]; ok('derivative equivalent form', mxCheck(d, { ans: "f'(x)=2*x*cos(x^2)" }).st === 'ok'); ok('chain rule missing -> bad', mxCheck(d, { ans: 'cos(x^2)' }).st === 'bad');
      const a = V({ kind: 'antiderivative', f: '3x^2', var: 'x', answer: 'x^3' }).ex.parts[0]; ok('antiderivative + C', mxCheck(a, { ans: 'x^3+7' }).st === 'ok');
      const s = V({ kind: 'system', equations: ['2x+y=7', 'x-y=2'], vars: ['x', 'y'], answer: 'x=3; y=1' }).ex.parts[0]; ok('tuple positional', mxCheck(s, { ans: '3; 1' }).st === 'ok'); ok('tuple partial', mxCheck(s, { ans: 'x=3, y=2' }).st === 'partial');
      ok('steps: finds wrong line', mxLines(e, 'x^2-5x=-6\n(x+2)(x-3)=0')?.line === 2); ok('steps: x-2=0 is fine', mxLines(e, '(x-2)(x-3)=0\nx-2=0\nx=2') === null);
      ok('trig in degrees', V({ kind: 'equation', equation: '2sin(x)=1', var: 'x', domain: [0, 360], answer: '30; 150' }).ex);
      ok('limit', V({ kind: 'limit', f: '(x^2-1)/(x-1)', var: 'x', at: '1', answer: '2' }).ex); ok('integral', V({ kind: 'integral', f: 'x^2', var: 'x', a: '0', b: '3', answer: '9' }).ex);
      ok('no xss in math', !/<script|onerror/.test(window.RepasoCore.mtx('$<img src=x onerror=alert(1)>$ <script>x</script>')));
      return out;
    });
    r.forEach(([n, c]) => ok('unit: ' + n, c));
  });
  // ---- practice flow, exam, history, calculator (desktop)
  await run({ viewport: { width: 1280, height: 900 } }, async (p, errs) => {
    const toast = async () => (await p.textContent('#toast')) || '';
    await p.goto('file://' + FILE + '#mates'); await p.waitForSelector('#mx-topic');
    await p.screenshot({ path: OUT + 'm-setup.png', fullPage: true });
    await p.click('[data-act=mxgen]'); ok('needs a topic', /Escribe qué/.test(await toast()));
    await p.click('[data-act=mxex][data-v="Ecuaciones de segundo grado"]'); ok('example fills topic', (await p.inputValue('#mx-topic')) === 'Ecuaciones de segundo grado');
    await p.selectOption('#mx-n', '5'); await p.click('[data-act=mxgen]');
    await p.waitForSelector('.exc', { timeout: 20000 });
    const nEx = await p.$$eval('.mxdots button', x => x.length); ok('invalid and repeated exercises dropped: 4 of 5', nEx === 4, nEx); ok('says some were discarded', /4 de 5/.test(await toast()));
    const prompt = await p.evaluate(() => window.__log.find(x => /EJERCICIOS DE MAT/.test(x.p)).p); ok('prompt has level, topic', /3º ESO/.test(prompt) && /Ecuaciones de segundo grado/.test(prompt));
    await p.screenshot({ path: OUT + 'm-ex1.png', fullPage: true });
    // ex 1: equation
    await p.fill('#mxa-0-0', 'x=3'); ok('live preview', /x/.test(await p.textContent('#pv-0-0')));
    await p.click('[data-act=mxcheck][data-i="0"]'); await p.waitForSelector('.mxres');
    ok('missing root -> partial', /Parcialmente/.test(await p.textContent('.mxres')));
    await p.waitForSelector('.mxfb', { timeout: 5000 }); ok('AI explains the mistake', /El signo/.test(await p.textContent('.mxfb')));
    await p.click('[data-act=mxretry]'); await p.fill('#mxa-0-0', '2 ; 3'); await p.press('#mxa-0-0', 'Enter');
    await p.waitForSelector('.exc.s-ok'); ok('retry correct', true);
    await p.click('[data-act=mxnav][data-d="1"]');
    // ex 2: percentage with hints
    await p.click('[data-act=mxhint]'); await p.click('[data-act=mxhint]'); ok('two progressive hints', (await p.$$('.hints li')).length === 2);
    await p.fill('#mxa-1-0', '68 €'); await p.click('[data-act=mxcheck][data-i="1"]'); await p.waitForSelector('.exc.s-ok');
    await p.click('[data-act=mxsol][data-i="1"]'); ok('solution has verified steps', (await p.$$('.sol .calc .tag.ok')).length >= 2);
    await p.screenshot({ path: OUT + 'm-sol.png', fullPage: true });
    await p.click('[data-act=mxnav][data-d="1"]');
    // ex 3: step by step factorisation
    await p.fill('#mxa-2-0', 'x^2-9'); await p.click('[data-act=mxcheck][data-i="2"]'); ok('steps needs working', /desarrollo/.test(await toast()));
    await p.fill('#mxw-2-0', 'x^2-9 = (x-3)(x+3)'); await p.click('[data-act=mxcheck][data-i="2"]'); await p.waitForSelector('.exc.s-partial');
    ok('equivalent but not factored -> partial', /factorizado/.test(await p.textContent('.mxres')));
    await p.click('[data-act=mxsol][data-i="2"]');
    await p.click('[data-act=mxnav][data-d="1"]');
    // ex 4: two parts, system + multiple choice
    await p.fill('#mxa-3-0', 'y=1, x=3'); const right = await p.evaluate(() => { const s = window.RepasoCore && document.querySelector('[name="mxc-3-1"]'); return null; });
    const opts = await p.$$eval('[name="mxc-3-1"] + span', x => x.map(s => s.textContent)); await p.check(`[name="mxc-3-1"][value="${opts.indexOf('3')}"]`);
    await p.click('[data-act=mxcheck][data-i="3"]'); await p.waitForSelector('.mxsum');
    const sum = await p.textContent('.mxsum'); ok('summary after last exercise', /Puntuación de la sesión/.test(sum) && /No es una nota oficial/.test(sum), sum.slice(0, 200));
    ok('grade 8.8 (3 ok + 1 partial)', /8,8|8\.8/.test(sum), sum.slice(0, 80));
    await p.screenshot({ path: OUT + 'm-summary.png', fullPage: true });
    const res = await p.evaluate(() => JSON.parse(localStorage.getItem('fakedb'))); const keys = Object.keys(res);
    ok('session and result saved', keys.some(k => /\/mx-/.test(k)) && keys.some(k => /\/res-/.test(k) && res[k].kind === 'math' && res[k].subject === 'Matemáticas'));
    // repeat failed
    await p.click('.mxsum [data-act=mxrepeat][data-f="1"]'); ok('repeat failed has 1 exercise', (await p.$$eval('.mxdots button', x => x.length)) === 1);
    await p.click('[data-act=mxquit]');
    // exam mode
    await p.fill('#mx-topic', 'Porcentajes'); await p.selectOption('#mx-n', '3'); await p.click('label:has(input[name=mxm][value=exam])');
    await p.click('[data-act=mxgen]'); await p.waitForSelector('#mx-timer', { timeout: 20000 });
    ok('exam: no hints or solutions', !(await p.$('[data-act=mxhint]')) && !(await p.$('[data-act=mxsol]')));
    await p.waitForTimeout(1200); ok('exam timer runs', /0:0[1-9]/.test(await p.textContent('#mx-timer')));
    const firstInput = await p.$('[data-mx=ans]'); await firstInput.fill('12345');
    await p.click('[data-act=mxsubmit]'); await p.click('dialog[open] button[value=yes]'); await p.waitForSelector('.mxsum');
    const es = await p.textContent('.mxsum'); ok('exam summary: score, unanswered, time', /Puntuación del examen/.test(es) && /Sin responder/.test(es) && /tiempo empleado/.test(es), es.slice(0, 300));
    ok('exam: solutions available after', !!(await p.$('[data-act=mxsol]')));
    await p.screenshot({ path: OUT + 'm-exam.png', fullPage: true });
    // history
    await p.click('[data-act=mxtab][data-k=hist]'); await p.waitForSelector('.mxtable');
    const h = await p.textContent('.mxtable'); ok('history: topic evolution', /Ecuaciones de segundo grado/.test(h) && /Porcentajes/.test(h));
    ok('history: sessions listed', (await p.$$('[data-act=mxopen]')).length >= 3);
    await p.screenshot({ path: OUT + 'm-hist.png', fullPage: true });
    // calculator
    await p.click('[data-act=mxtab][data-k=calc]'); await p.fill('#mx-calc', 'x^2-5x+6=0'); await p.waitForTimeout(400);
    const co = await p.textContent('#mx-calc-out'); ok('calculator solves equation', /x = 2/.test(co) && /x = 3/.test(co), co); ok('calculator plots', !!(await p.$('#mx-calc-out svg path')));
    await p.fill('#mx-calc', '1/3+1/6'); await p.waitForTimeout(400); ok('calculator fraction', /≈ 0,5/.test(await p.textContent('#mx-calc-out')) && !!(await p.$('#mx-calc-out b .fr')));
    await p.fill('#mx-calc', 'x+y=5; x-y=1'); await p.waitForTimeout(400); ok('calculator system', /x = 3/.test(await p.textContent('#mx-calc-out')));
    await p.fill('#mx-calc', 'sin(30)'); await p.waitForTimeout(400); ok('calculator degrees', /0,5/.test(await p.textContent('#mx-calc-out')));
    await p.screenshot({ path: OUT + 'm-calc.png', fullPage: true });
    // persistence
    await p.reload(); await p.click('[data-act=mxtab][data-k=hist]').catch(() => {}); await p.goto('file://' + FILE + '#mates'); await p.waitForSelector('.mxtabs');
    await p.click('[data-act=mxtab][data-k=hist]'); ok('sessions survive reload', (await p.$$('[data-act=mxopen]')).length >= 3);
    // all generated exercises wrong -> clear error, nothing saved as done
    await p.evaluate(() => { window.__mxAllBad = 1 }); await p.click('[data-act=mxtab][data-k=new]'); await p.fill('#mx-topic', 'Algo'); await p.click('[data-act=mxgen]');
    await p.waitForFunction(() => /verificación/.test(document.querySelector('#toast').textContent), null, { timeout: 20000 }); ok('all invalid -> error, no session', !(await p.$('.exc')));
    ok('no page errors', !errs.length, errs);
  });
  // ---- mobile
  await run({ ...devices['iPhone 13'] }, async (p, errs) => {
    await p.goto('file://' + FILE + '#mates'); await p.waitForSelector('#mx-topic');
    await p.screenshot({ path: OUT + 'm-mobile-setup.png', fullPage: true });
    await p.fill('#mx-topic', 'Derivadas'); await p.click('[data-act=mxgen]'); await p.waitForSelector('.exc', { timeout: 20000 });
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok('mobile: no horizontal scroll', over <= 1, over);
    await p.screenshot({ path: OUT + 'm-mobile-ex.png', fullPage: true });
    await p.click('[data-act=more]'); ok('mobile: Mates in More menu', !!(await p.$('#more a[href="#mates"]')));
    ok('mobile: no page errors', !errs.length, errs);
  });
  await b.close();
  console.log(R.join('\n')); console.log(R.filter(x => x.startsWith('FAIL')).length + ' failed of ' + R.length);
})();
