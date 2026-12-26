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
    const partes = String(titulo || '').replace(/\[\[.*?\]\]/g, ' ').split(/\s[–—|·]\s|:\s| - /).filter(x => x.trim());
    // «Repaso de Biología: La célula»: la materia no es el tema
    let t = (partes[1] && /^\s*(?:(?:repaso|quiz|taller|examen|evaluaci[oó]n|clase|tarea|trabajo|resumen|gu[ií]a)\b.*|(?:de |en )?(?:biolog[ií]a|qu[ií]mica|f[ií]sica|historia|geograf[ií]a|ciencias(?: naturales| sociales)?|sociales|naturales|matem[aá]ticas?|espa[nñ]ol))\s*$/i.test(partes[0]) ? partes[1] : partes[0] || '').replace(/[¿?¡!«»"“”()]/g, ' ');
    t = t.replace(/^\s*(?:resumen|introducci[oó]n|historia|gu[ií]a|explicaci[oó]n|importancia|informe|trabajo|presentaci[oó]n|quiz|preguntas|datos|todo|qu[eé] (?:es|son)|c[oó]mo (?:funciona|se hace)|conoce|aprende)\s+(?:(?:sobre|de|del|a|acerca de)\s+)?(?:(?:la|el|las|los|un|una)\s+)?/i, '').replace(/\s+(?:paso a paso|para niños|f[aá]cil|resumid[oa]|b[aá]sic[oa])\s*$/i, '');
    return t.replace(/\s+/g, ' ').trim().slice(0, 80);
}
// Wikipedia rechaza las ráfagas (visto el 26 dic 2026: tras diez seguidas, 429 a todo). Van de a dos, con un respiro, y si dice que no se
// insiste con calma: esto corre con el celular apagado, hay tiempo. `caidas` cuenta las que ni así respondieron.
const RITMO = { juntas: 2, respiro: 250, insiste: [2000, 6000, 15_000, 30_000] }, dormir = ms => new Promise(r => setTimeout(r, ms)); let activas = 0, frenada = 0; const fila = [], estado = { caidas: 0, rota: 0 };
const turno = async f => { while (activas >= RITMO.juntas) await new Promise(r => fila.push(r)); activas++; try { return await f(); } finally { setTimeout(() => { activas--; fila.shift()?.(); }, RITMO.respiro); } };
async function pedir(q, extra, fetchFn, ms) {
    const u = `${API}?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', redirects: '1', prop: 'extracts', explaintext: '1', ...extra, ...q })}`; let r = null;
    for (let v = 0; ; v++) {
        r = await turno(async () => { if (frenada > Date.now()) await dormir(frenada - Date.now()); return fetchFn(u, { headers: { 'User-Agent': AGENTE, Accept: 'application/json' }, signal: AbortSignal.timeout(ms) }).catch(() => null); });
        if (r?.ok || r && r.status < 500 && r.status !== 429 || v >= RITMO.insiste.length || estado.rota > Date.now()) break;   // si acaba de fallar del todo, las demás no vuelven a esperar lo mismo
        const espera = Math.min(60e3, Math.max(RITMO.insiste[v], (parseFloat(r?.headers?.get?.('retry-after')) || 0) * 1000)); if (r?.status === 429) frenada = Date.now() + espera; else await dormir(espera);
    }
    if (!r?.ok) { estado.caidas++; if (estado.rota < Date.now()) estado.rota = Date.now() + 2 * 60e3; throw Error('HTTP ' + (r?.status || 'sin red')); }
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
/**
 * Cada dato por aparte: un solo artículo trae errores (el de la independencia de Colombia pone el Discurso de Angostura un mes tarde, 26 dic
 * 2026) y no nombra todo. Se busca el artículo del hecho mismo, hasta ocho a la vez. → [{ titulo, texto, de }], `de` es el renglón.
 */
const DATO = /\d{1,2}(?:º|°|ro)? de (?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)|\b1\d{3}\b|\d[\d., ]*\s?(?:km|m|msnm|metros|kil[oó]metros|°C)\b/i;
async function hechos(renglones, tema0 = '', { fetchFn = globalThis.fetch, ms = 6000, max = 8 } = {}) {
    const van = [...new Set(renglones)].filter(l => DATO.test(l) && l.length < 260).slice(0, max), r = await Promise.all(van.map(async l => {
        const q = l.replace(/\b(?:el |del? )?\d{1,2}(?:º|°|ro)? de [a-z]+(?: (?:de|del) \d{4})?/gi, ' ').replace(/[^\p{L}\d ]+/gu, ' ').replace(/\b\d+\b/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 9).join(' '), C = claves(l); if (!C.size || q.length < 4) return [];
        const pide = `${q} ${[...claves(tema0)].some(w => C.has(w)) ? '' : tema0}`.trim(), k = 'h:' + llano(pide), g = guardadas.get(k); let a = g && Date.now() - g.t < DURA ? g.v : null;
        if (!a) try { a = pon(k, await pedir({ generator: 'search', gsrsearch: pide, gsrlimit: '2' }, { exintro: '1', exlimit: '2' }, fetchFn, ms)); } catch (_) { return []; }
        return a.filter(p => [...claves(p.titulo)].some(w => C.has(w))).map(p => ({ titulo: p.titulo, texto: p.texto.slice(0, 5000), de: l }));
    })); return r.flat();
}
/** Los artículos por su título. Los que no existen, o hablan de otra cosa («Galera» el barco, por el volcán Galeras), se buscan con el tema al lado. */
async function articulos(titulos, { fetchFn = globalThis.fetch, ms = 7000, tema: de = '' } = {}) {
    const T = [...new Set((titulos || []).map(t => String(t || '').replace(/[|«»"]/g, ' ').replace(/\s+/g, ' ').trim()).filter(t => t.length > 1 && t.length < 90))].slice(0, 10); if (!T.length) return [];
    const DE = [...claves(de)], viene = p => p && !/puede referirse a|desambiguaci[oó]n/i.test(p.texto.slice(0, 200)) && (!DE.length || DE.some(w => claves(p.titulo + ' ' + p.texto.slice(0, 6000)).has(w)));
    const uno = async t => { const k = 'a:' + llano(t + '|' + de), g = guardadas.get(k); if (g && Date.now() - g.t < DURA) return g.v; try { let p = (await pedir({ titles: t }, {}, fetchFn, ms))[0]; if (!viene(p)) p = (await pedir({ generator: 'search', gsrsearch: `${t} ${de}`.trim(), gsrlimit: '1' }, {}, fetchFn, ms)).filter(q => [...claves(q.titulo)].some(w => claves(t).has(w)) && viene(q))[0]; return pon(k, p || null); } catch (_) { return null; } };
    const r = (await Promise.all(T.map(uno))).filter(Boolean); return r.filter((x, i) => r.findIndex(y => y.titulo === x.titulo) === i);
}
/** Los pedazos de la fuente que hablan de lo escrito, en su orden y hasta `max` letras. */
function pedazos(fuentes, escrito, max = 5500) {
    const C = claves(escrito), N = new Set(numeros(escrito).filter(x => x.v > 12).map(x => x.v)), r = [];
    for (const f of fuentes) { const P = f.texto.split(/\n+/).map(x => x.trim()).filter(x => x.length > 60).map((x, k) => { const c = claves(x); let n = k < 2 ? 6 : 0; for (const w of c) if (C.has(w)) n++; for (const y of numeros(x)) if (N.has(y.v)) n += 3; return { x: x.length > 1200 ? frasesDe(x).filter((s, i) => !i || [...claves(s)].some(w => C.has(w))).join(' ').slice(0, 1200) : x, k, n: n / Math.sqrt(1 + x.length / 600) }; }); let q = 0; const s = P.sort((a, b) => b.n - a.n).filter(p => (q += p.x.length + 1) <= max / fuentes.length).sort((a, b) => a.k - b.k); if (s.length) r.push(`Wikipedia, «${f.titulo}»:\n${s.map(p => p.x).join('\n')}`); }
    return r.join('\n\n');
}
module.exports = { RITMO, estado, articulos, buscar, hechos, pedazos, tema, _guardadas: guardadas };
