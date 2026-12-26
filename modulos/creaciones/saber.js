/**
 * creaciones/saber.js — Lo de cultura general se consulta ANTES de escribir. La IA solo dice qué artículos hay que abrir y qué no puede
 * faltar; el código los trae de Wikipedia y ella escribe con eso a la vista. Los pasos se ordenan aparte, y un quiz lo responde otra
 * vez sin ver la clave. (Prueba real del 26 dic 2026: escribir primero y revisar después dejaba fechas falsas y borraba lo importante.)
 */
'use strict';
const Datos = require('./datos'), T = { type: 'string' }, ent = { type: 'integer' }, obj = p => ({ type: 'object', additionalProperties: false, required: Object.keys(p), properties: p }), lista = items => ({ type: 'array', items });
const PLAN = obj({ tema: T, articulos: lista(T), no_puede_faltar: lista(T) }), ORDEN = obj({ piensa: T, orden: lista(ent), cambiar: lista(obj({ paso: ent, que: T, detalle: T })) }), QUIZ = obj({ respuestas: lista(obj({ pregunta: ent, piensa: T, opcion: ent, segura: { type: 'boolean' } })) });
const parse = r => { try { return require('../nexus/llm').parsearJSON(r?.mensaje?.content); } catch (_) { return null; } };
const plan = pedido => ({ mensajes: [{ role: 'user', content: `Alguien pidió: «${pedido}».\nAntes de escribirlo hay que consultar la Wikipedia en español. Di:\n- tema: de qué se trata, en pocas palabras («Independencia de Colombia»).\n- articulos: los títulos exactos de los artículos que habría que abrir, primero el principal y después uno por cada hecho, lugar, persona o cosa que se vaya a nombrar («Batalla de Boyacá», «Mercurio (planeta)», «Nevado del Ruiz»). De 3 a 9. Si es algo de la vida diaria que no se consulta, vacío.\n- no_puede_faltar: los 3 a 5 hechos o partes que un profesor preguntaría primero de ese tema, cada uno en pocas palabras y sin cifras («grito del 20 de julio», «los ocho planetas»).` }], esquema: { nombre: 'plan', forma: PLAN }, maxTokens: 900, temperatura: 0.1, esfuerzo: 'low', timeout: 40_000 });
/** Los artículos, en pedazos que caben: del principal, lo que toca; de los demás, el comienzo. */
function contexto(arts, pedido, max = 5200) {
    if (!arts.length) return ''; const [a, ...r] = arts, otros = r.slice(0, 9), cada = Math.min(520, Math.floor(max * .6 / Math.max(1, otros.length))), corta = (t, n) => { let q = ''; for (const f of Datos.frasesDe(t)) { if (q.length + f.length > n) break; q += (q ? ' ' : '') + f; } return q || t.slice(0, n); };
    const resto = otros.map(x => `«${x.titulo}»: ${corta(x.texto, cada)}`).join('\n'), C = Datos.claves(pedido + ' ' + otros.map(x => x.titulo).join(' ')), libre = max - resto.length - 120, P = a.texto.split(/\n+/).map(x => x.trim()).filter(x => x.length > 50); let q = 0;
    const deA = P.map((x, k) => ({ x: x.length > 900 ? corta(x, 900) : x, k, n: (k < 2 ? 8 : 0) + [...Datos.claves(x)].filter(w => C.has(w)).length / Math.sqrt(1 + x.length / 500) + (/\b1\d{3}\b/.test(x) && /fecha|independ|histor|guerra|batalla|vida|quien/.test(Datos.llano(pedido)) ? 1 : 0) })).sort((u, v) => v.n - u.n).filter(p => (q += p.x.length + 1) <= libre).sort((u, v) => u.k - v.k).map(p => p.x).join('\n');
    return `«${a.titulo}»: ${deA}\n${resto}`;
}
/** Lo que el plan dijo que no podía faltar y no está. */
function faltantes(debe, leer, tema = '') { const L = Datos.claves(leer), n = Datos.llano(leer), X = Datos.claves(tema); return (debe || []).slice(0, 5).filter(d => { const todas = [...Datos.claves(d)], c = todas.some(w => !X.has(w)) ? todas.filter(w => !X.has(w)) : todas, f = /(\d{1,2}) de ([a-z]+)/.exec(Datos.llano(d)); if (f && n.includes(f[0])) return false; return c.length && c.filter(w => L.has(w)).length < c.length / 2; }); }

const PASOS = j => (j?.bloques || []).filter(b => b?.tipo === 'pasos' && b.pasos?.length > 2);
const ordenar = (pedido, b) => ({ mensajes: [{ role: 'user', content: `Pidieron: «${pedido}». Estos son los pasos que alguien escribió:\n${b.pasos.map((p, i) => `${i + 1}. ${p.que}${p.detalle ? '. ' + p.detalle : ''}`).join('\n')}\n\nImagina que los haces con tus propias manos, uno por uno, con las cosas de verdad.\n- piensa: en cada paso, ¿ya se puede hacer?, ¿lo que se toca está quieto y apoyado cuando hay que hacer fuerza?, ¿algo se cae, se quema o se daña? Di qué haría distinto una persona que lo hace todos los días.\n- orden: los números de los pasos en el orden en que esa persona los haría.\n- cambiar: solo los pasos cuyo texto quedaría mal en su nuevo lugar o que dicen algo peligroso, escritos de nuevo (paso es su número de arriba). Que quepan en una frase corta. Si ninguno, vacío.` }], esquema: { nombre: 'orden', forma: ORDEN }, maxTokens: 2500, temperatura: 0.1, esfuerzo: 'medium', timeout: 60_000 });
/** Reordena de verdad, solo si la respuesta nombra cada paso una vez. */
function conOrden(b, a) {
    const n = b.pasos.length, o = (a?.orden || []).map(Number); if (o.length !== n || new Set(o).size !== n || o.some(k => !(k >= 1 && k <= n))) return null; const c = new Map((a.cambiar || []).filter(q => q.paso >= 1 && q.paso <= n && String(q.que || '').trim().length > 5).map(q => [q.paso, q])), sin = t => String(t || '').replace(/^\s*(?:paso\s*)?\d+\s*[.:)-]\s*/i, '').trim();
    return { ...b, pasos: o.map(k => c.has(k) ? { ...b.pasos[k - 1], que: sin(c.get(k).que), detalle: sin(c.get(k).detalle) || null } : b.pasos[k - 1]) };
}
const preguntas = j => (j?.bloques || []).flatMap(b => b?.tipo === 'preguntas' || b?.preguntas ? b.preguntas || [] : []);
const responder = (Q, fuente) => ({ mensajes: [{ role: 'user', content: `Responde este examen. En piensa, razona en una frase corta; en opcion, el número de la correcta empezando en 0; segura es false si hay dos correctas, ninguna, o no lo sabes.\n${Q.map((q, i) => `${i}. ${q.pregunta} ${q.opciones.map((o, k) => `(${k}) ${o}`).join(' ')}`).join('\n')}${fuente ? `\n\nPuedes mirar esto:\n${fuente.slice(0, 3000)}` : ''}` }], esquema: { nombre: 'quiz', forma: QUIZ }, maxTokens: 2500, temperatura: 0, esfuerzo: 'low', timeout: 60_000 });
/** Las preguntas donde la clave no coincide con la respuesta, o que quedan dudosas. */
const malas = (Q, a) => Q.filter((q, i) => { const r = (a?.respuestas || []).find(z => z.pregunta === i); return r && (r.segura === false || r.opcion !== q.correcta); });
module.exports = { plan, contexto, faltantes, PASOS, ordenar, conOrden, preguntas, responder, malas, parse };
