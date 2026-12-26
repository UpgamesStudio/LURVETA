/**
 * creaciones/fuentes.js — Dónde comprueba Nexa lo de cultura general: la Wikipedia en español (abierta, sin clave y sin costo).
 * Solo sale el tema («Independencia de Colombia»), nunca lo que dijo la persona ni nada de ella. Si no responde en unos segundos se
 * sigue sin fuente, y entonces la creación dice que no se pudo comprobar.
 */
'use strict';
const { claves, frasesDe, llano, numeros } = require('./datos');
const API = 'https://es.wikipedia.org/w/api.php', AGENTE = 'Nexa/0.7 (comprobador de datos)', guardadas = new Map(), DURA = 24 * 3600e3;
const pon = (k, v) => { guardadas.set(k, { v, t: Date.now() }); if (guardadas.size > 200) guardadas.delete(guardadas.keys().next().value); return v; };
/** «Independencia de Colombia – Fechas clave» → «Independencia de Colombia». */
function tema(titulo) {
    let t = String(titulo || '').replace(/\[\[.*?\]\]/g, ' ').split(/\s[–—|·]\s|:\s| - /)[0].replace(/[¿?¡!«»"“”()]/g, ' ');
    t = t.replace(/^\s*(?:resumen|introducci[oó]n|historia|gu[ií]a|explicaci[oó]n|importancia|informe|trabajo|presentaci[oó]n|quiz|preguntas|datos|todo|qu[eé] (?:es|son)|c[oó]mo (?:funciona|se hace)|conoce|aprende)\s+(?:(?:sobre|de|del|a|acerca de)\s+)?(?:(?:la|el|las|los|un|una)\s+)?/i, '').replace(/\s+(?:paso a paso|para niños|f[aá]cil|resumid[oa]|b[aá]sic[oa])\s*$/i, '');
    return t.replace(/\s+/g, ' ').trim().slice(0, 80);
}
async function pedir(q, extra, fetchFn, ms) {
    const u = `${API}?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', redirects: '1', prop: 'extracts', explaintext: '1', ...extra, ...q })}`;
    const r = await fetchFn(u, { headers: { 'User-Agent': AGENTE, Accept: 'application/json' }, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw Error('HTTP ' + r.status);
    return ((await r.json()).query?.pages || []).filter(p => p?.extract).sort((a, b) => (a.index || 0) - (b.index || 0)).map(p => ({ titulo: String(p.title).slice(0, 120), texto: String(p.extract).replace(/\n={2,}\s*(?:Véase también|Referencias|Bibliografía|Enlaces externos|Notas)[\s\S]*$/i, '').replace(/={2,}/g, '').slice(0, 90_000) }));
}
/** → [{ titulo, texto }] o [] si no hay o no respondió. */
async function buscar(titulo, { fetchFn = globalThis.fetch, ms = 6000 } = {}) {
    const q = tema(titulo); if (q.length < 3) return []; const k = llano(q), g = guardadas.get(k); if (g && Date.now() - g.t < DURA) return g.v;
    try {
        let r = await pedir({ generator: 'search', gsrsearch: q, gsrlimit: '1' }, {}, fetchFn, ms);
        // Que sea de lo que se habla: si no comparten ni una palabra clave, no sirve de fuente
        const mio = [...claves(q)]; r = r.filter(p => !mio.length || mio.some(w => claves(p.titulo + ' ' + p.texto.slice(0, 1500)).has(w)));
        return pon(k, r);
    } catch (_) { return []; }   // sin internet o sin respuesta: no se guarda, la próxima se vuelve a intentar
}
/** Los pedazos de la fuente que hablan de lo escrito, en su orden y hasta `max` letras. */
function pedazos(fuentes, escrito, max = 5500) {
    const C = claves(escrito), N = new Set(numeros(escrito).filter(x => x.v > 12).map(x => x.v)), r = [];
    for (const f of fuentes) { const P = f.texto.split(/\n+/).map(x => x.trim()).filter(x => x.length > 60).map((x, k) => { const c = claves(x); let n = k < 2 ? 6 : 0; for (const w of c) if (C.has(w)) n++; for (const y of numeros(x)) if (N.has(y.v)) n += 3; return { x: x.length > 1200 ? frasesDe(x).filter((s, i) => !i || [...claves(s)].some(w => C.has(w))).join(' ').slice(0, 1200) : x, k, n: n / Math.sqrt(1 + x.length / 600) }; }); let q = 0; const s = P.sort((a, b) => b.n - a.n).filter(p => (q += p.x.length + 1) <= max / fuentes.length).sort((a, b) => a.k - b.k); if (s.length) r.push(`Wikipedia, «${f.titulo}»:\n${s.map(p => p.x).join('\n')}`); }
    return r.join('\n\n');
}
module.exports = { buscar, pedazos, tema, _guardadas: guardadas };
