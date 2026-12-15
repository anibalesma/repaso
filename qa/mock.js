// Fake window.claude for QA: scripted AI answers + a db persisted in localStorage.
(() => {
  const LS = 'fakedb';
  const load = () => JSON.parse(localStorage.getItem(LS) || '{}');
  const store = o => localStorage.setItem(LS, JSON.stringify(o));
  window.__log = [];
  const snap = (path, data) => ({ id: path.split('/').pop(), exists: data !== undefined, data: () => data && Object.freeze(JSON.parse(JSON.stringify(data))), metadata: { fromCache: false, hasPendingWrites: false } });
  const docRef = path => ({
    path, id: path.split('/').pop(),
    async get() { return snap(path, load()[path]); },
    async set(d) { if (window.__dbFail) { window.__dbFail--; throw { code: 'unavailable', message: 'x' }; } if (JSON.stringify(d).length > 256 * 1024) throw { code: 'invalid_argument', message: 'too big' }; const o = load(); o[path] = d; store(o); },
    async delete() { localStorage.setItem('deltrace', (localStorage.getItem('deltrace')||'') + path.split('/').pop() + '@' + new Error().stack.split('\n').slice(2,4).join('>').replace(/file:[^ )]*/g,'') + ';'); const o = load(); delete o[path]; store(o); },
  });
  const db = {
    doc: docRef,
    collection: path => ({
      path,
      doc: id => docRef(path + '/' + id),
      async get() { const o = load(); const docs = Object.keys(o).filter(k => k.startsWith(path + '/') && k.split('/').length === path.split('/').length + 1).sort().map(k => snap(k, o[k])); return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false } }; },
    }),
  };
  const promptOf = i => typeof i === 'string' ? i : i[0].content + '\n' + i[i.length - 1].content;
  const allowed = p => { const m = p.match(/EXCLUSIVAMENTE estas, formato YYYY-MM-DD\): ([^.]+)\./); return m ? m[1].split(', ') : []; };
  function answer(p) {
    if (/Clasifica un documento/.test(p)) {
      if (/Nombre del archivo: historia/i.test(p)) return { subject: 'Inventada', confidence: 0.3, topic: 'Revolución francesa', summary: 'Historia.', concepts: ['Bastilla'], kind: 'teoria' };
      return { subject: 'Biología', confidence: 0.92, topic: /fotos/i.test(p) ? 'Fotosíntesis' : 'La célula', summary: 'Resumen del documento.', concepts: ['clorofila', 'ATP', 'mitocondria'], kind: 'teoria' };
    }
    if (/plan de estudio REALISTA/.test(p)) {
      const a = allowed(p); const days = a.map((d, i) => ({ date: d, sessions: [{ start: '17:00', minutes: i === 0 ? 200 : 25, task: 'Lee el apartado ' + (i + 1) + ' (10 min). Cierra los apuntes y escribe de memoria los conceptos (8 min).', method: 'recuperación activa' }, { start: '17:30', minutes: 25, task: 'Repite los fallados', method: 'repaso de errores' }, { start: '18:00', minutes: 25, task: 'Tarea extra', method: 'x' }] }));
      days.push({ date: '2020-01-01', sessions: [{ minutes: 25, task: 'fecha inválida' }] });
      return { summary: 'Estrategia de prueba' + (/cambios/.test(p) ? ' ajustada' : ''), feasibility: 'tight', priorities: 'Prioriza la fase luminosa', days, tips: ['Duerme bien'] };
    }
    if (/examen tipo test de (\d+)/.test(p)) {
      const n = +p.match(/examen tipo test de (\d+)/)[1]; const qs = [];
      for (let i = 0; i < n; i++) qs.push({ q: 'Pregunta ' + (i + 1) + ' sobre la fotosíntesis <b>x</b>', options: ['Correcta ' + i, 'Falsa A', 'Falsa B', 'Falsa C'], correct: 0, explain: 'Porque sí', concept: i % 2 ? 'fase oscura' : 'clorofila', skill: ['def', 'app', 'rel', 'data'][i % 4] });
      qs.push({ q: 'Inválida', options: ['a', 'b', 'c'], correct: 0, explain: 'x' });
      return { questions: qs };
    }
    if (/examen redactado de (\d+)/.test(p)) { const n = +p.match(/examen redactado de (\d+)/)[1]; return { questions: Array.from({ length: n }, (_, i) => ({ q: 'Explica el punto ' + (i + 1), points: 3, concept: 'ATP', skill: 'rel', keyPoints: ['idea'] })) }; }
    if (/corrige un examen/.test(p)) { const n = (p.match(/Pregunta \d+ \(/g) || []).length; return { items: Array.from({ length: n }, (_, i) => ({ score: i === 0 ? 99 : 1, good: 'Bien', missing: 'Falta X', better: 'Mejor así' })) }; }
    if (/flashcards para/.test(p)) return { title: 'Mazo prueba', cards: [{ front: '¿Qué es la clorofila?', back: 'Pigmento verde', concept: 'clorofila' }, { front: '¿Qué es la clorofila?', back: 'dup', concept: 'x' }, { front: '¿Dónde ocurre el ciclo de Calvin?', back: 'Estroma', concept: 'Calvin' }, { front: '¿Qué produce la fase luminosa?', back: 'ATP y NADPH', concept: 'fase luminosa' }] };
    if (/Eres profesor de/.test(p)) return { title: 'Resumen de fotosíntesis', sections: [{ heading: 'Concepto', points: ['Fotosíntesis: proceso que produce glucosa', 'Ocurre en cloroplastos'] }, { heading: 'Vacía', points: [] }], gaps: ['No aparece la ecuación química'] };
    return null;
  }
  const sample = async (input, opts = {}) => {
    const p = promptOf(input); window.__log.push({ p, opts: { ...opts, images: opts.images ? opts.images.length : 0 } });
    if (window.__aiFail) { const c = window.__aiFail; window.__aiFail = null; throw { code: c, message: 'fail' }; }
    await new Promise(r => setTimeout(r, 120));
    if (/Transcribe fielmente/.test(p)) return { text: '[Página 1]\nLa célula vista al microscopio. Mitocondria y núcleo. Muestra ' + (window.__n = (window.__n || 0) + 1), truncated: false };
    const txt = 'Según tus apuntes (celula.txt): la **mitocondria** produce ATP.\nExplicación adicional: es como una central eléctrica.\n¿Sabrías decir dónde está el ADN?';
    if (opts.onText) { opts.onText({ text: txt.slice(0, 20), delta: txt.slice(0, 20) }); await new Promise(r => setTimeout(r, 80)); opts.onText({ text: txt, delta: txt.slice(20) }); }
    return { text: txt, truncated: false };
  };
  sample.json = async (input, opts = {}) => {
    const p = promptOf(input); window.__log.push({ p, json: true, tier: opts.modelTier, cache: opts.cache });
    if (window.__aiFail) { const c = window.__aiFail; window.__aiFail = null; throw { code: c, message: 'fail' }; }
    await new Promise(r => setTimeout(r, 120));
    if (opts.signal?.aborted) throw { code: 'cancelled' };
    const a = answer(p); if (!a) throw { code: 'invalid_json', message: 'no', text: '' }; return a;
  };
  sample.limits = async () => ({ maxPromptBytes: 262144, images: { maxCount: 4, maxInputBytes: 20e6, mediaTypes: ['image/jpeg', 'image/png'] } });
  const user = { id: async () => 'u1' };
  window.claude = { use: async n => (n === 'sample' ? sample : n === 'db' ? db : n === 'user' ? user : null) };
})();
