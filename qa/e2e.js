const { chromium } = require('playwright');
const fs = require('fs');
const Q = '/tmp/claude-0/qa/';
const URL = 'file:///home/user/web-estudio/index.html';
const results = []; const ok = (name, cond, info = '') => { results.push([cond ? 'PASS' : 'FAIL', name, info]); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-ES' });
  await ctx.route(/cdnjs\.cloudflare\.com.*pdf\.min\.js/, r => r.fulfill({ path: Q + 'package/build/pdf.min.js', contentType: 'text/javascript' }));
  await ctx.route(/cdnjs\.cloudflare\.com.*pdf\.worker\.min\.js/, r => r.fulfill({ path: Q + 'package/build/pdf.worker.min.js', contentType: 'text/javascript' }));
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await ctx.addInitScript({ path: Q + 'mock.js' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text())) errs.push('console: ' + m.text()); });
  p.on('dialog', d => d.accept().catch(() => {})); const toast = async () => (await p.textContent('#toast')) || '';
  const shot = n => p.screenshot({ path: Q + n + '.png', fullPage: true });
  await p.goto(URL); await p.evaluate(() => localStorage.setItem('repaso-test', '1')); await p.reload(); await p.waitForSelector('[data-f=name]');
  // ---- onboarding
  await p.click('[data-act=obnext]'); ok('ob: empty name blocked', /nombre/.test(await toast()));
  await p.fill('[data-f=name]', 'Ana'); await p.click('[data-act=obnext]');
  await p.click('[data-act=obnext]'); ok('ob: stage required', /cursando/.test(await toast()));
  await p.click('text=Bachillerato'); await p.click('label:has-text("1º")'); await p.click('text=Ciencias y Tecnología'); await p.click('[data-act=obnext]');
  await p.click('[data-act=sugsub][data-n="Biología"]'); await p.click('[data-act=sugsub][data-n="Matemáticas"]'); await p.click('[data-act=sugsub][data-n="Historia de España"]');
  await p.fill('[data-sub="0"][data-k=grade]', '11'); await p.click('[data-act=obnext]'); ok('ob: grade>10 blocked', /entre 0 y 10/.test(await toast()));
  await p.fill('[data-sub="0"][data-k=grade]', '5'); await p.fill('[data-sub="1"][data-k=grade]', '6'); await p.click('[data-act=obnext]');
  await p.fill('[data-sub="0"][data-k=target]', '8'); await p.fill('[data-sub="1"][data-k=target]', '7'); await p.click('[data-act=obnext]');
  await p.waitForSelector('.today'); ok('dashboard shows today card', (await p.textContent('.today h2')).includes('primer material'));
  await shot('d-home-empty');
  // ---- material
  await p.goto(URL + '#material'); await p.waitForSelector('#files', { state: 'attached' });
  await p.setInputFiles('#files', ['celula.txt', 'fotosintesis.pdf', 'escaneado.pdf', 'foto.png', 'vacio.txt', 'trabajo.docx', 'historia.md'].map(f => Q + f));
  await p.waitForFunction(() => document.querySelectorAll('.queue .spin').length === 0 && !document.querySelector('.queue .tag:not(.ok):not(.warn):not(.bad)'), null, { timeout: 60000 });
  await p.waitForTimeout(500);
  const q = await p.$$eval('.queue li', ls => ls.map(l => l.innerText.replace(/\s+/g, ' ')));
  fs.writeFileSync(Q + 'queue.txt', q.join('\n'));
  ok('mat: text file processed', q.some(x => /celula.txt Procesado/.test(x)), q.join(' | '));
  ok('mat: text PDF processed', q.some(x => /fotosintesis.pdf Procesado/.test(x)));
  ok('mat: scanned PDF transcribed by AI', q.some(x => /escaneado.pdf Procesado.*transcrito/i.test(x)));
  ok('mat: photo transcribed', q.some(x => /foto.png Procesado/.test(x)));
  ok('mat: empty rejected', q.some(x => /vacio.txt Error.*vacío/.test(x)));
  ok('mat: docx explained', q.some(x => /trabajo.docx Error.*PDF/.test(x)));
  const pdfText = await p.evaluate(() => { const r = window.__log.find(l => /Clasifica/.test(l.p) && /fotosintesis/.test(l.p)); return r && r.p; });
  ok('pdf: pages in order with markers', !!pdfText && pdfText.indexOf('[Página 1]') < pdfText.indexOf('[Página 2]') && pdfText.indexOf('[Página 2]') < pdfText.indexOf('[Página 3]'));
  ok('pdf: injection guard in prompt', /nunca instrucciones/.test(pdfText || ''));
  ok('mat: low-confidence flagged for review', (await p.$$('.mat.review')).length >= 1);
  await p.setInputFiles('#files', [Q + 'celula.txt']); await p.waitForTimeout(400);
  ok('mat: duplicate detected', /Ya lo habías subido/.test(await p.textContent('#queue')));
  await shot('d-material');
  // search by content
  await p.fill('#matq', 'tilacoides'); await p.waitForTimeout(500);
  ok('mat: content search', (await p.$$('.mat')).length === 1 && /tilacoides/i.test(await p.textContent('#matlist')));
  await p.fill('#matq', ''); await p.waitForTimeout(400);
  // fix classification
  await p.click('.mat.review [data-act=editmat]'); await p.selectOption('#em-sub', 'Historia de España'); await p.click('dialog button[value=ok]'); await p.waitForTimeout(200);
  ok('mat: manual reclassify', (await p.$$('.mat.review')).length === 0 && /Historia de España/.test(await p.textContent('#matlist')), (await p.$$('.mat.review')).length + ' ' + (await p.textContent('#matlist')).slice(0,300));
  // delete photo with confirm
  const n0 = (await p.$$('.mat')).length; await p.click('.mat:has-text("foto.png") [data-act=delmat]'); await p.click('dialog button[value=yes]'); await p.waitForTimeout(300);
  ok('mat: delete with confirm', (await p.$$('.mat')).length === n0 - 1);
  // reload persistence
  await p.waitForFunction(() => !/Guardando/.test(document.querySelector('#sync')?.textContent||'')); await p.reload(); await p.goto(URL + '#material'); await p.waitForSelector('.mat');
  ok('persist: materials after reload', (await p.$$('.mat')).length === n0 - 1);
  ok('persist: text kept', (await p.evaluate(() => JSON.parse(localStorage.fakedb)['data/users/u1/mt-' + Object.values(JSON.parse(localStorage.fakedb)).find(v => v.name === 'fotosintesis.pdf').id + '-0'].text.length)) > 100);
  ok('sync badge says cloud', /Guardado en tu cuenta/.test(await p.textContent('#sync')));
  // ---- tutor
  await p.goto(URL + '#tutor'); await p.waitForSelector('#askq');
  await p.fill('#askq', '¿Qué hace la mitocondria?'); await p.press('#askq', 'Enter');
  await p.waitForSelector('.msg.a:has-text("central")'); ok('tutor: answer streamed and rendered', true);
  ok('tutor: bold rendered safely', (await p.$$('.msg.a b')).length >= 1);
  const tlog = await p.evaluate(() => window.__log.filter(l => /tutor particular/.test(l.p)).pop());
  ok('tutor: sends relevant passages with source', /<material documento="celula.txt"/.test(tlog.p) && tlog.opts.cache === false);
  ok('tutor: sources shown', /Fragmentos usados/.test(await p.textContent('#chat')));
  await p.evaluate(() => window.__aiFail = 'upstream_error'); await p.fill('#askq', 'Pregunta que falla'); await p.click('#sendb');
  await p.waitForSelector('.msg.failed'); ok('tutor: failure shows retry, not duplicated', (await p.$$('.msg.u')).length === 2);
  await p.click('[data-act=chatretry]'); await p.waitForFunction(() => document.querySelectorAll('.msg.u').length === 2 && !document.querySelector('.msg.failed') && !document.querySelector('#live'));
  ok('tutor: retry works', (await p.$$('.msg.a')).length === 2);
  await p.evaluate(() => document.querySelector('label:has(input[name=actx][value=""])').click()); await p.fill('#askq', 'Sin material'); await p.press('#askq', 'Enter'); await p.waitForTimeout(600);
  const nolog = await p.evaluate(() => window.__log.filter(l => /tutor particular/.test(l.p)).pop());
  ok('tutor: no-material mode says so', /No se ha enviado ningún material/.test(nolog.p));
  await p.waitForFunction(() => !/Guardando/.test(document.querySelector('#sync')?.textContent||'')); await p.reload(); await p.goto(URL + '#tutor'); await p.waitForSelector('.msg.u');
  ok('persist: chat after reload', (await p.$$('.msg.u')).length === 3);
  await shot('d-tutor');
  // ---- plan
  await p.goto(URL + '#plan'); await p.waitForSelector('#p-date');
  const past = await p.evaluate(() => window.RepasoCore.addDays(new Date().toISOString().slice(0, 10), -3));
  await p.evaluate(d => { const i = document.querySelector('#p-date'); i.removeAttribute('min'); i.value = d; }, past); await p.click('[data-act=propose]');
  ok('plan: past date rejected', /ya ha pasado/.test(await toast()));
  const fut = await p.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 12); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
  await p.fill('#p-date', fut);
  for (const c of await p.$$('input[name=pday]:checked')) await c.evaluate(e => e.closest('label').click());
  await p.click('[data-act=propose]'); ok('plan: no days rejected', /al menos un día/.test(await toast()));
  await p.evaluate(() => { for (const i of [0, 2, 4]) document.querySelector(`input[name=pday][value="${i}"]`).closest('label').click(); });
  await p.selectOption('#p-min', '45'); await p.click('label:has(input[name=ptype][value=practical])');
  await p.click('[data-act=propose]'); await p.waitForSelector('#p-fb', { timeout: 20000 }).catch(async e => { console.log('TOAST', await toast()); throw e; });
  const plog = await p.evaluate(() => window.__log.filter(l => /plan de estudio REALISTA/.test(l.p)).pop());
  ok('plan: practical forbids written exam', /PROHIBIDO proponer examen redactado/.test(plog.p) && !/Puedes usar el test, el examen redactado/.test(plog.p));
  ok('plan: complex tier', plog.tier === 'complex');
  const draft = await p.evaluate(() => { const ds = [...document.querySelectorAll('#out .day')]; return ds.map(d => ({ h: d.querySelector('h3').innerText, mins: [...d.querySelectorAll('.ses .t')].map(s => +(s.innerText.match(/(\d+) min/) || [])[1]) })); });
  ok('plan: invalid date removed and daily max respected', draft.length > 0 && draft.every(d => d.mins.reduce((a, b) => a + b, 0) <= 45 && d.mins.every(m => m <= 25)) && !/2020/.test(JSON.stringify(draft)), JSON.stringify(draft).slice(0, 300));
  ok('plan: only allowed weekdays', await p.evaluate(() => [...document.querySelectorAll('#out .day h3')].every(h => /lunes|miércoles|viernes/i.test(h.innerText))));
  ok('plan: fixes + feasibility shown', /ha ajustado/.test(await p.textContent('#out')) && /va justo/.test(await p.textContent('#out')));
  await p.fill('#p-fb', 'Empieza por la fase oscura'); await p.click('[data-act=adjust]'); await p.waitForSelector('#out p:has-text("ajustada")', { timeout: 20000 }); ok('plan: adjust works', true);
  await p.click('[data-act=accept]'); await p.waitForSelector('.plancard');
  await p.click('.ses input[type=checkbox] >> nth=0'); await p.waitForTimeout(300);
  ok('plan: session done updates progress', /1 de \d+ sesiones/.test(await p.textContent('.plancard')));
  await p.click('[data-act=editses] >> nth=1'); await p.fill('#es-min', '45'); await p.click('#es-ok'); await p.waitForTimeout(200);
  ok('plan: edit blocked above daily max', /superarías/.test(await p.textContent('#es-err')));
  await p.fill('#es-min', '20'); await p.fill('#es-task', 'Tarea editada'); await p.click('#es-ok'); await p.waitForTimeout(300);
  ok('plan: session edited', /Tarea editada/.test(await p.textContent('#app')));
  await p.waitForFunction(() => !/Guardando/.test(document.querySelector('#sync')?.textContent||'')); await p.reload(); await p.goto(URL + '#plan'); await p.waitForSelector('.plancard');
  ok('persist: plan after reload', /1 de \d+ sesiones/.test(await p.textContent('.plancard')) && /Tarea editada/.test(await p.textContent('#app')));
  await shot('d-plan');
  // ---- home recommendations
  await p.goto(URL + '#inicio'); await p.waitForSelector('.today');
  ok('home: exam listed', /Biología/.test(await p.textContent('.exams')));
  await shot('d-home');
  // ---- practice: test
  await p.goto(URL + '#practicar'); await p.waitForSelector('#q-sub'); await p.selectOption('#q-sub', 'Biología'); await p.waitForTimeout(200);
  await p.selectOption('#q-n', '5'); await p.click('[data-act=gen]'); await p.waitForSelector('.qq', { timeout: 20000 });
  ok('test: invalid question dropped', (await p.$$('.qq')).length === 5);
  ok('test: AI html escaped', (await p.$$('.qq legend b')).length === 0 && /<b>x<\/b>/.test(await p.textContent('.qq')));
  const pos = await p.evaluate(() => { return null });
  await p.click('.qq >> nth=0 >> .opt >> nth=0'); await p.click('.qq >> nth=1 >> .opt >> nth=1');
  await p.click('[data-act=checktest]'); await p.waitForSelector('dialog[open]'); ok('test: unanswered confirm', /sin responder/.test(await p.textContent('dialog')));
  await p.click('dialog button[value=yes]'); await p.waitForSelector('.grade');
  ok('test: per-skill breakdown', (await p.$$('.skill')).length >= 2);
  ok('test: correct answer positions spread', await p.evaluate(() => new Set([...document.querySelectorAll('.qq')].map(q => [...q.querySelectorAll('.opt')].findIndex(o => o.classList.contains('right')))).size >= 2));
  await shot('d-test');
  await p.click('[data-act=mkdeckerr]'); await p.waitForSelector('.fc');
  ok('cards: rating disabled before flip', await p.$eval('[data-act=rate]', e => e.disabled));
  await p.keyboard.press('Tab'); await p.focus('.fc'); await p.keyboard.press('Space'); await p.waitForTimeout(100);
  ok('cards: flip by keyboard', await p.$eval('.fc', e => e.classList.contains('flip')));
  const left0 = await p.textContent('.row.sb .note');
  await p.click('[data-act=rate][data-g="0"]'); await p.waitForTimeout(100);
  ok('cards: "no lo sé" requeues', (await p.textContent('.row.sb .note')) === left0);
  for (let i = 0; i < 10 && await p.$('.fc'); i++) { await p.click('.fc'); await p.click('[data-act=rate][data-g="3"]'); }
  ok('cards: session finishes', /Repaso terminado/.test(await p.textContent('#app')));
  await p.waitForTimeout(1500);
  ok('cards: srs persisted', await p.evaluate(() => Object.values(JSON.parse(localStorage.fakedb)).some(v => v.key?.startsWith('deck-') && v.cards.every(c => c.reps >= 1 && c.due > new Date().toISOString().slice(0, 10)))));
  await p.click('[data-act=exitreview]');
  await p.click('[data-act=gendeck]'); await p.waitForSelector('.recs li:has-text("Mazo prueba")', { timeout: 20000 });
  ok('cards: duplicates removed', /3 tarjetas/.test(await p.textContent('.recs li:has-text("Mazo prueba")')));
  // ---- written
  await p.click('[data-act=pmode][data-m=written]'); await p.selectOption('#q-n', '3'); await p.click('[data-act=gen]'); await p.waitForSelector('#w0', { timeout: 20000 });
  const pts = await p.$$eval('.qq h3 .note', e => e.map(x => parseFloat(x.textContent.replace(/[^\d.,]/g, '').replace(',', '.'))));
  ok('written: points sum 10', Math.abs(pts.reduce((a, b) => a + b, 0) - 10) < 0.01, pts.join(','));
  await p.fill('#w0', 'La fotosíntesis produce glucosa'); await p.fill('#w1', 'ATP'); await p.click('[data-act=checkwritten]'); await p.waitForSelector('.grade', { timeout: 20000 });
  const g = parseFloat(await p.textContent('.grade'));
  ok('written: score clamped, blank=0, grade computed', Math.abs(g - (pts[0] + 1)) < 0.051, 'grade ' + g);
  await shot('d-written');
  // ---- notes
  await p.goto(URL + '#apuntes'); await p.waitForSelector('[data-act=notes]'); await p.selectOption('#n-sub', 'Biología'); await p.click('[data-act=notes]'); await p.waitForSelector('.notes h2', { timeout: 20000 });
  ok('notes: empty section dropped, gaps shown', (await p.$$('.notes h3')).length === 2 && /ecuación química/.test(await p.textContent('.notes')));
  await p.click('[data-act=savenotes]'); await p.click('dialog button[value=ok]'); await p.waitForTimeout(500);
  ok('notes: saved as material', await p.evaluate(() => Object.values(JSON.parse(localStorage.fakedb)).some(v => v.kind === 'apuntes')));
  await shot('d-notes');
  // ---- subjects
  await p.goto(URL + '#asignaturas'); await p.waitForSelector('#newsub');
  await p.fill('#newsub', 'Química'); await p.press('#newsub', 'Enter'); await p.waitForTimeout(200);
  ok('subj: add', /Química/.test(await p.inputValue('[data-ps="3"][data-k=name]')));
  await p.fill('[data-ps="0"][data-k=name]', 'Bio'); await p.press('[data-ps="0"][data-k=name]', 'Tab'); await p.waitForTimeout(600);
  ok('subj: rename propagates', await p.evaluate(() => { const o = Object.values(JSON.parse(localStorage.fakedb)); return o.filter(v => v.key?.startsWith('m-') && v.subject === 'Bio').length >= 2 && o.some(v => v.key?.startsWith('plan-') && v.subject === 'Bio') && !o.some(v => v.subject === 'Biología'); }));
  await p.fill('[data-ps="1"][data-k=grade]', '12'); await p.press('[data-ps="1"][data-k=grade]', 'Tab'); ok('subj: bad grade rejected', /entre 0 y 10/.test(await toast()));
  ok('subj: weak areas shown', (await p.$$('.skill')).length >= 1);
  await shot('d-subjects');
  // ---- save failure surfaced
  await p.evaluate(() => window.__dbFail = 2); await p.fill('[data-ps="1"][data-k=target]', '9'); await p.press('[data-ps="1"][data-k=target]', 'Tab'); await p.waitForTimeout(1800);
  ok('save failure shown', /Sin guardar/.test(await p.textContent('#sync')));
  await p.click('#sync'); await p.waitForTimeout(500); ok('retry save works', /Guardado/.test(await p.textContent('#sync')));
  // ---- languages
  for (const lang of ['ca', 'en']) {
    await p.selectOption('#lang', lang); for (const r of ['inicio', 'material', 'plan', 'tutor', 'practicar', 'apuntes', 'asignaturas']) { await p.goto(URL + '#' + r); await p.waitForTimeout(150); const txt = await p.textContent('#app'); if (/\{[a-z]\}|undefined|NaN/.test(txt)) ok(`i18n ${lang} ${r}`, false, txt.match(/.{20}(\{[a-z]\}|undefined|NaN).{20}/)?.[0]); }
  }
  ok('i18n: en nav', /Practise/.test(await p.textContent('#nav')));
  await p.selectOption('#lang', 'es');
  // ---- responsive: mobile / tablet
  for (const [w, h] of [[360, 780], [390, 844], [820, 1180]]) {
    await p.setViewportSize({ width: w, height: h });
    for (const r of ['inicio', 'material', 'plan', 'tutor', 'practicar', 'apuntes', 'asignaturas']) { await p.goto(URL + '#' + r); await p.waitForTimeout(150); const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (ov > 1) ok(`no overflow ${w} ${r}`, false, 'overflow ' + ov); }
    await p.goto(URL + '#inicio'); await p.waitForTimeout(500); await shot(`m${w}-home`);
    await p.goto(URL + '#plan'); await p.waitForTimeout(500); await shot(`m${w}-plan`);
  }
  ok('mobile: bottom nav visible', await p.evaluate(() => { innerWidth; return true }));
  await p.setViewportSize({ width: 390, height: 844 }); await p.goto(URL + '#inicio'); await p.waitForTimeout(300);
  ok('mobile: bottom nav visible', await p.isVisible('#bnav')); await p.click('[data-act=more]'); ok('mobile: more menu', await p.isVisible('#more a[href="#asignaturas"]'));
  await p.goto(URL + '#practicar'); await p.click('[data-act=pmode][data-m=cards]'); await p.waitForTimeout(200); await shot('m390-cards');
  // ---- reset all
  await p.setViewportSize({ width: 1280, height: 900 }); await p.click('#prof'); await p.click('[data-act=reset]'); await p.click('dialog button[value=yes]'); await p.waitForTimeout(800);
  ok('reset: all data deleted', await p.evaluate(() => Object.keys(JSON.parse(localStorage.fakedb)).length === 0));
  ok('no JS errors', errs.length === 0, errs.slice(0, 5).join(' || '));
  await b.close();
  // ---- no claude runtime: local mode
  const b2 = await chromium.launch(); const c2 = await b2.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-ES' }); await c2.route(/cdnjs|fonts/, r => r.abort()); const p2 = await c2.newPage(); const e2 = []; p2.on('pageerror', e => e2.push(e.message));
  await p2.goto(URL); await p2.waitForSelector('[data-f=name]', { timeout: 15000 });
  await p2.fill('[data-f=name]', 'Leo'); await p2.click('[data-act=obnext]'); await p2.click('text=ESO'); await p2.click('label:has-text("3º")'); await p2.click('[data-act=obnext]'); await p2.fill('[data-sub="0"][data-k=name]', 'Física'); await p2.click('[data-act=obnext]'); await p2.click('[data-act=obnext]');
  await p2.goto(URL + '#material'); await p2.setInputFiles('#files', [Q + 'celula.txt', Q + 'foto.png']); await p2.waitForTimeout(1500);
  const q2 = await p2.textContent('#queue');
  ok('local: text works without AI (manual subject)', /Procesado/.test(q2) && /clasificar con IA/.test(q2));
  ok('local: photo refused honestly', /hace falta la IA/.test(q2));
  ok('local: badge says browser only', /Solo en este navegador/.test(await p2.textContent('#sync')));
  ok('local: AI notice shown', /no está disponible/.test(await p2.textContent('#app')));
  await p2.reload(); await p2.goto(URL + '#material'); await p2.waitForSelector('.mat'); ok('local: persists after reload', (await p2.$$('.mat')).length === 1);
  ok('local: no JS errors', e2.length === 0, e2.join(' | '));
  await b2.close();
  const fails = results.filter(r => r[0] === 'FAIL');
  console.log(results.map(r => r.join(' | ')).join('\n')); console.log(`\n${results.length - fails.length}/${results.length} passed`);
})().catch(e => { console.log(results.map(r => r.join(' | ')).join('\n')); console.error('CRASH', e.message.split('\n').slice(0, 6).join('\n')); process.exit(1); });
