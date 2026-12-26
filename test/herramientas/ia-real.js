// Pruebas con la IA real, a mano y con tope. No corre sola ni en las revisiones de GitHub: la carga un servicio temporal que le pasa `amb`.
//   repaso   las respuestas guardadas vuelven a pasar por las comprobaciones, con Wikipedia de verdad y SIN IA: no gasta.
//   noche    creaciones nuevas con la IA, con tope de pedidos, tokens y dinero; para si a Nexa le va a faltar cupo.
module.exports = async function (amb) {
const { fs, path, gzipSync, NPM, nodo, BASE, QUE, K } = amb, RAIZ = '/tmp/nx/', Cr = 'modulos/creaciones/', cache = {}, real = m => m?.default ?? m;
const ARCHIVOS = ['modulos/nexus/llm.js', ...['comprobar', 'datos', 'fuentes', 'hacer', 'moldes', 'saber', 'voz'].map(f => Cr + f + '.js'), Cr + 'armado/revisor3d.cjs', ...['documentos.js', 'esquema-3d.js', 'esquema-doc.js', 'esquema-pagina.js', 'filtro.js', 'hoja.js', 'instrucciones-3d.txt', 'instrucciones-doc.txt', 'instrucciones-molde.txt', 'instrucciones-pagina.txt', 'ordenar.js', 'pagina-navegador.js', 'pagina.css', 'pagina.js'].map(f => Cr + 'nucleo/' + f), ...['400', '500', '600', '700'].map(n => Cr + `letras/outfit-${n}.ttf`), ...['trazos.js', 'hechos-1.js', 'hechos-2.js', 'hechos-3.js', 'hechos-4.js', ...['corazon', 'escritorio', 'lampara', 'matera', 'mesita', 'motor', 'parlante', 'reloj', 'soporte', 'volcan'].map(b => `base-${b}.json`)].map(f => Cr + 'moldes/' + f)];
// Los módulos del servidor, leídos del repositorio en el commit fijo
function req(de, q) {
  if (NPM[q]) return q === 'docx' ? (NPM[q].Document ? NPM[q] : real(NPM[q])) : real(NPM[q]);
  if (!q.startsWith('.')) return nodo(q);
  let f = path.resolve(path.dirname(de), q); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = ['.js', '.cjs', '.json'].map(e => f + e).find(e => fs.existsSync(e)) || f; if (cache[f]) return cache[f].exports;
  if (!f.startsWith(RAIZ)) throw Error('fuera de la prueba'); return carga(f);
}
function carga(f) { if (cache[f]) return cache[f].exports; const m = (cache[f] = { exports: {} }), t = fs.readFileSync(f, 'utf8'); if (f.endsWith('.json')) return (m.exports = JSON.parse(t)); const r = (q) => req(f, path.isAbsolute(q) ? './' + path.relative(path.dirname(f), q) : q); new Function('module', 'exports', 'require', '__dirname', '__filename', t)(m, m.exports, r, path.dirname(f), f); return m.exports; }
const dormir = ms => new Promise(r => setTimeout(r, ms)), di = (...a) => console.log('NX', ...a), CASOS = 'test/datos/respuestas-26dic.json';
async function manda(id, o) { const b = gzipSync(JSON.stringify(o)).toString('base64'), n = Math.ceil(b.length / 6000); for (let i = 0; i < n; i++) { console.log(`NXD ${id} ${i + 1}/${n} ${b.slice(i * 6000, i * 6000 + 6000)}`); if (i % 8 === 7) await dormir(300); } await dormir(300); }
async function baja() { for (let i = 0; i < ARCHIVOS.length; i += 5) await Promise.all(ARCHIVOS.slice(i, i + 5).map(async a => { let r; for (let v = 0; v < 6; v++) { r = await fetch(BASE + a).catch(() => null); if (r?.ok) break; await dormir(3000 * (v + 1)); } if (!r?.ok) throw Error('repo ' + r?.status); fs.mkdirSync(path.dirname(RAIZ + a), { recursive: true }); fs.writeFileSync(RAIZ + a, new Uint8Array(await r.arrayBuffer())); })); }
// Lo que contestó Wikipedia: cuántas de cada clase, y los textos para poder repetirlo en casa
const W = {}, estados = {}, mira = r0 => async (u, o) => { const r = await r0(u, o); if (/wikipedia|wikidata/.test(String(u))) { estados[r.status] = (estados[r.status] || 0) + 1; if (r.ok) { let t = await r.clone().text(); if (/wikidata/.test(String(u))) try { t = JSON.stringify({ entities: Object.fromEntries(Object.entries(JSON.parse(t).entities || {}).map(([k, e]) => [k, { sitelinks: e.sitelinks, claims: Object.fromEntries(Object.entries(e.claims || {}).filter(([q]) => /^P(?:2044|2048|2386|2120|2046|2043|1082|569|570|585|571|580|582)$/.test(q)).map(([q, l]) => [q, l.map(c => ({ rank: c.rank, mainsnak: { datavalue: c.mainsnak?.datavalue } }))])) }])) }); } catch (_) { /* se guarda como vino */ } W[String(u)] = t; } } return r; };
async function repaso() {
  ARCHIVOS.push(CASOS); await baja(); globalThis.fetch = mira(globalThis.fetch);
  const H = carga(RAIZ + Cr + 'hacer.js'), F = JSON.parse(fs.readFileSync(RAIZ + CASOS, 'utf8')).casos; di('empieza', F.length);
  for (const c of F) {
    let dada = false; const llm = { MODELOS: ['guardada'], cupoMinuto: () => 8000, completar: async (o) => { const q = o.esquema?.nombre, x = q === c.clase && !dada ? (dada = true, c.json) : q === 'plan' ? c.plan : null; return x ? { uso: {}, mensaje: { content: JSON.stringify(x) } } : null; } };
    let r; try { r = await H.hacer({ clase: c.clase, pedido: c.pedido, llm }); } catch (e) { r = { ok: false, motivo: String(e?.message).slice(0, 90) }; }
    di(c.id, r.ok ? 'ok' : 'NO ' + r.motivo, 'quitó', r.quitados || 0, 'fuente', r.fuente || '-'); await manda(c.id, { id: c.id, clase: c.clase, pedido: c.pedido, o: r.json, voz: r.voz, leer: r.leer, fallas: r.fallas, quitados: r.quitados, fuente: r.fuente, pasos: [] });
  }
  await manda('wiki', W); di('fin', JSON.stringify(estados), 'consultas a Wikipedia, 0 a la IA');
}
const TOPE_USD = 0.15, TOPE_LLAMADAS = 70, TOPE_TOKENS = 170000, RAP = +(process.env.PRUEBA_PAUSA || 45000);
const dur = (v) => { let ms = 0; for (const m of String(v || '').matchAll(/([\d.]+)(ms|s|m|h)/g)) ms += +m[1] * ({ ms: 1, s: 1e3, m: 6e4, h: 36e5 })[m[2]]; return ms; };
let n = 0, usd = 0, tokens = 0, limites = 0, para = '', libre = 0, restan = ''; const usd1 = (u) => (u?.entrada || 0) * .33e-6 + (u?.salida || 0) * .71e-6;
async function noche() {
  if (!K) return di('sin clave todavía: no se hizo nada');
  await baja(); globalThis.fetch = mira(globalThis.fetch);
  process.env.GROQ_API_KEY = K; process.env.NEXA_MODELOS = 'openai/gpt-oss-120b';
  // Solo se miran los encabezados de cupo de cada respuesta, para dejarle siempre a Nexa con qué contestar
  const f0 = globalThis.fetch; (globalThis).fetch = async (u, o) => { const r = await f0(u, o); if (/\/chat\/completions$/.test(String(u))) { n++; const h = (k) => r.headers.get('x-ratelimit-' + k), quedan = h('remaining-requests'); if (r.status === 429 || r.status === 413) { limites++; const t = await r.clone().text().catch(() => ''), q = /(tokens|requests) per (day|minute) \((\w+)\): Limit (\d+), Used (\d+), Requested (\d+)/i.exec(t); di('límite', r.status, q ? q.slice(1).join(' ') : 'sin detalle', 'espera', r.headers.get('retry-after') || '-'); if (q?.[2] === 'day') para = 'se acabó el cupo del día'; if (limites >= 3) para = 'Nexa podría quedarse sin cupo'; } if (r.status === 401 || r.status === 403) para = 'clave'; if (quedan != null) restan = quedan; if (quedan != null && +quedan < 25) para = 'quedan pocas del día: ' + quedan; if (h('limit-tokens') && +(h('remaining-tokens') || 0) < +(h('limit-tokens') || 0) * .85) libre = Date.now() + dur(h('reset-tokens')) + 3000; } return r; };
  const H = carga(RAIZ + Cr + 'hacer.js'), base = carga(RAIZ + 'modulos/nexus/llm.js'); let ult = 0, pasos = [];
  const llm = { ...base, completar: async (o) => { if (para || n >= TOPE_LLAMADAS || usd >= TOPE_USD || tokens >= TOPE_TOKENS) { para = para || 'tope de la noche'; return null; } await dormir(Math.min(150000, Math.max(0, ult + RAP - Date.now(), libre - Date.now()))); ult = Date.now(); const t0 = Date.now(), r = await base.completar(o), c = usd1(r?.uso); usd += c; tokens += (r?.uso?.entrada || 0) + (r?.uso?.salida || 0); pasos.push({ que: o.esquema?.nombre, ms: Date.now() - t0, uso: r?.uso, dijo: ['plan', 'orden', 'quiz', 'ajuste', 'molde'].includes(o.esquema?.nombre) ? String(r?.mensaje?.content || '').slice(0, 5000) : undefined, nada: !r || undefined }); return r; } };
  di('empieza', NOCHE.length);
  for (const [id, clase, pedido] of NOCHE) {
    if (para) break; pasos = []; let r; try { r = await H.hacer({ clase, pedido, llm, topes: { ...H.REVISION, vueltas: 8, ms: 25 * 60e3 } }); } catch (e) { r = { ok: false, motivo: 'se cayó ' + String(e?.message).slice(0, 80) }; }
    di(id, r.ok ? 'ok' : 'NO', r.motivo || '', 'consultas', pasos.length, 'fallas', r.fallas?.length ?? '-', 'quitó', r.quitados || 0, 'fuente', r.fuente || '-', 'usd', pasos.reduce((a, p) => a + usd1(p.uso), 0).toFixed(4), 'ms', pasos.reduce((a, p) => a + p.ms, 0));
    await manda(id, { id, clase, pedido, o: r.json, voz: r.voz, leer: r.leer, fallas: r.fallas, quitados: r.quitados, corrigio: r.corrigio, fuente: r.fuente, motivo: r.motivo, cortada: r.cortada, veto: r.veto, pasos });
  }
  await manda('wiki', W); di('fin', JSON.stringify(estados), para || 'completo', 'consultas', n, 'usd', usd.toFixed(4), 'tokens', tokens, 'quedan', restan);
}
const NOCHE = [
  ['p-n2', 'pagina', 'quien fue policarpa salavarrieta resumido con las fechas'],
  ['d-n1', 'word', 'un trabajo sobre simon bolivar con introduccion y conclusion pa el colegio'],
  ['p-t2', 'pagina', 'es pa sociales las regiones de colombia en una tabla clima y comida de cada una'],
  ['p-q1', 'pagina', 'hazme un quiz de diez preguntas de capitales de suramerica'],
  ['p-n1', 'pagina', 'explicame los volcanes de colombia pa una tarea cuales son y cuanto miden'],
  ['d-n2', 'pdf', 'un informe corto sobre las abejas por que son importantes'],
  ['p-t1', 'pagina', 'tengo q entregar un trabajo sobre las abejas por que son importantes cortico con intro y conclusion'],
  ['p-c1', 'pagina', 'hazle una cotizacion a don carlos son tres relojes a ciento ochenta mil cada uno y dos correas de veinticinco y le hago el diez de descuento'],
  ['m-motor', 'modelo', 'como es un motor electrico por dentro muestrame las partes'],
  ['p-g2', 'pagina', 'que toca llevar pa sacar el pasaporte una lista'],
  ['d-w5', 'word', 'el acta de la reunion de la junta de accion comunal fue ayer hablamos del alumbrado y de arreglar la cancha quedamos en q don luis pide 2 cotizaciones pa el 15 de enero'],
  ['p-h2', 'pagina', 'una pagina pa mi negocio de arreglo de celulares cambio pantallas baterias y puertos de carga atiendo de nueve a seis'],
  ['d-p4', 'presentacion', 'como nos fue en el año vendimos enero a marzo 12 millones abril a junio 15 julio a septiembre 11 y octubre a diciembre 21 pa mostrarle a mi socio'],
  ['p-e1', 'pagina', 'nexa hazme una pagina q explique el ciclo del agua pa mi hermanito q esta en quinto'],
  ['m-casa', 'modelo', 'una casita con el techo verde'],
  ['d-x3', 'excel', 'las ventas de celulares: vendí 2 samsung a 650 q me costaron 500, un xiaomi en 480 q me costo 390 y 3 forros a 25 q me costaron 8 cada uno cuanto gane']];
await (QUE === 'noche' ? noche() : repaso());
};
