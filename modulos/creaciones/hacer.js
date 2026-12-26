/**
 * creaciones/hacer.js — De un pedido hablado a una página, un modelo 3D o un documento.
 *
 * La IA solo llena datos con un formato exacto; todo lo que se ve o se descarga lo arma el código de nucleo/. Así no puede meter
 * scripts, enlaces ni fórmulas, y los totales los saca el servidor. Lo que se niega a hacer está en nucleo/filtro.js y vetoPedido.
 */
'use strict';
const fs = require('node:fs'), path = require('node:path');
const Pagina = require('./nucleo/pagina'), { ESQUEMA } = require('./nucleo/esquema-pagina'), { ESQUEMA3D } = require('./nucleo/esquema-3d'), { ESQUEMA_DOC, ESQUEMA_HOJA, ESQUEMA_PRES } = require('./nucleo/esquema-doc');
const { revisar } = require('./nucleo/filtro'), { ordenar } = require('./nucleo/ordenar');
const CLASES = ['pagina', 'modelo', 'word', 'pdf', 'excel', 'presentacion'], DOCUMENTOS = ['word', 'pdf', 'excel', 'presentacion'];
const texto = f => fs.readFileSync(path.join(__dirname, 'nucleo', f), 'utf8');
const INSTR = { pagina: texto('instrucciones-pagina.txt'), modelo: texto('instrucciones-3d.txt'), doc: texto('instrucciones-doc.txt') }, REPASO = texto('repaso.txt');
const ESQ = { pagina: ESQUEMA, modelo: ESQUEMA3D, word: ESQUEMA_DOC, pdf: ESQUEMA_DOC, excel: ESQUEMA_HOJA, presentacion: ESQUEMA_PRES };
const T1 = { type: 'string' }, ERRORES = { type: 'object', additionalProperties: false, required: ['errores'], properties: { errores: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['dice', 'problema', 'correccion'], properties: { dice: T1, problema: T1, correccion: T1 } } } } };
const TOPE = { pagina: 3000, modelo: 8000, word: 4000, pdf: 4000, excel: 4000, presentacion: 4000 };
// Se cargan al usarlos: con la función apagada no ocupan memoria
let rev; const revisor = () => (rev = rev || require('./armado/revisor3d.cjs'));
let doc; const documentos = () => (doc = doc || require('./nucleo/documentos'));
const cifra = n => new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 }).format(n), HABLA = { mm: 'milímetros', cm: 'centímetros', m: 'metros' };

/** Lo que Nexa dice de un modelo: qué es, cuánto mide y qué hace cada pieza. */
const UNOS = 'cero una dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuna veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve'.split(' '), DIEZ = { 3: 'treinta', 4: 'cuarenta', 5: 'cincuenta', 6: 'sesenta' };
const letras = n => UNOS[n] || (DIEZ[Math.floor(n / 10)] ? DIEZ[Math.floor(n / 10)] + (n % 10 ? ' y ' + UNOS[n % 10] : '') : String(n));
/** Las piezas las cuenta el código, no la IA, con las repetidas, igual que el visor: «en treinta y nueve piezas». */
const cuentaBien = (voz, n) => String(voz || '').replace(/(?<=^|[^\p{L}\d])(?:\d{1,3}|(?:treinta|cuarenta|cincuenta|sesenta) y \p{L}+|\p{L}+)(?= piezas(?!\p{L}))/giu, v => { const k = v.toLowerCase(); return /^\d+$/.test(k) || UNOS.includes(k) || Object.values(DIEZ).includes(k) || / y /.test(k) ? letras(n) : v; });
function deModelo(j) {
    const m = revisor().armar(j), u = HABLA[m.unidad], T = m.total.isEmpty() ? null : { x: m.total.max.x - m.total.min.x, y: m.total.max.y - m.total.min.y, z: m.total.max.z - m.total.min.z };
    const piezas = m.piezas.map(p => ({ nombre: p.nombre, veces: p.veces, dice: [p.veces > 1 ? `Son ${p.veces} iguales.` : '', p.para_que && p.para_que.replace(/[.\s]*$/, '.'), p.medidas.length ? p.medidas.map(([a, v]) => `${a}: ${cifra(v)}`).join(', ') + ` ${u}.` : ''].filter(Boolean).join(' ') }));
    const leer = [m.nombre + '.', m.descripcion, T && `Mide ${cifra(T.x)} de ancho, ${cifra(T.y)} de alto y ${cifra(T.z)} de fondo, en ${u}.`, m.supuse.length ? `Supuse: ${m.supuse.join('; ')}.` : '', ...piezas.map(p => `${p.nombre}. ${p.dice}`)].filter(Boolean).join('\n');
    return { titulo: m.nombre, voz: cuentaBien(m.voz, m.piezas.reduce((a, p) => a + (p.veces || 1), 0)), leer, piezas, avisos: m.avisos, n: m.piezas.length };
}

/** Un JSON de la IA, revisado y contado. No arma el archivo de los documentos: eso se hace al descargarlo. */
async function leido(clase, j) {
    if (clase === 'pagina') { const r = Pagina.crear(j); return r.ok ? { ok: true, titulo: r.pagina.titulo, voz: r.pagina.voz, leer: Pagina.enTexto(r.pagina), faltan: r.pagina.faltan, avisos: r.problemas } : { ok: false, veto: r.veto }; }
    if (clase === 'modelo') { const r = deModelo(j), veto = revisar(r.leer, { modelo: true }); if (veto) return { ok: false, veto }; return r.n ? { ok: true, ...r, faltan: [], sueltas: r.avisos.filter(a => /^(suelta|dos piezas|pieza sin|«)/.test(a)) } : { ok: false }; }
    const r = await documentos().documento(clase, j); if (!r.ok) return { ok: false, veto: r.veto };
    return { ok: true, titulo: r.limpio.titulo.replace(/\[\[|\]\]/g, ''), voz: r.voz, leer: r.leer, faltan: r.faltan, nombre: r.nombre, laminas: r.limpio.laminas ? r.limpio.laminas.length + 1 : undefined, decir: r.limpio.laminas ? r.limpio.laminas.map(l => l.decir).join('\n') : '' };
}

/** ¿Se puede pedir esto? null, o { decir }. Se mira antes de gastar. */
function noVa(clase, pedido) { return clase === 'modelo' ? revisar(pedido, { pedido: true, modelo: true }) : DOCUMENTOS.includes(clase) ? documentos().vetoPedido(pedido) : revisar(pedido, { pedido: true }); }

// La revisión: Nexa mira lo que hizo y lo corrige hasta que quede bien, con 20 vueltas como tope, nunca como meta (dueño, 25 dic 2026).
// Para antes si lleva SIN_MEJORA vueltas sin arreglar nada, o si se acaba el tiempo o el gasto de esa creación.
const REVISION = Object.freeze({ vueltas: 20, sinMejora: 3, ms: 10 * 60e3, usd: { pagina: 0.02, modelo: 0.05, documento: 0.02 } });
const PRECIO = { entrada: 0.33e-6, salida: 0.71e-6 }, usd = u => u.entrada * PRECIO.entrada + u.salida * PRECIO.salida;   // el modelo grande, en dólares por token
const HOY = () => new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' }).format(new Date()).replace(',', '');
/**
 * → { ok, json, ...leido, uso, fallas } o { ok:false, veto?, motivo }. Con `anterior` y `cambio`, corrige lo que ya había.
 * `fallas` es lo que no logró después de revisarse: [] quiere decir que pasó todas las comprobaciones. `alVivir(vuelta)` se llama en
 * cada vuelta, para renovar el turno y mostrar en cuál va.
 */
async function hacer({ clase, pedido, anterior = null, cambio = '', llm = require('../nexus/llm'), alVivir = async () => {}, topes = REVISION }) {
    const { comprobar } = require('./comprobar'), esDoc = DOCUMENTOS.includes(clase), t0 = Date.now(), uso = { entrada: 0, salida: 0, vueltas: 0 }, tope = topes.usd[esDoc ? 'documento' : clase];
    const sistema = { role: 'system', content: INSTR[esDoc ? 'doc' : clase].replace('{HOY}', HOY()) }, quiere = (esDoc ? `Tipo de archivo: ${clase}. Pedido: ` : '') + pedido;
    let pide = anterior ? `Esto es lo que ya hay:\n${JSON.stringify(anterior)}\n\nLa persona pide este cambio: ${cambio}\n\nDevuelve todo completo con SOLO ese cambio. Lo demás queda idéntico, palabra por palabra, menos una frase que con el cambio ya sería falsa.` : quiere;
    // Groq rechaza un pedido si lo que se manda más lo que se le deja escribir pasa del cupo por minuto de la cuenta (8.000 en el plan
    // gratis, probado el 26 dic 2026): se le deja escribir lo que quepa. Con pago por uso el cupo es mucho mayor y manda TOPE.
    const cabe = pide => Math.max(2000, Math.min(TOPE[clase], (llm.cupoMinuto?.() || 8000) - Math.ceil((sistema.content.length + pide.length + JSON.stringify(ESQ[clase]).length) / 3.2) - 50));
    let mejor = null, sinMejora = 0; const peso = l => l.reduce((a, x) => a + x.peso, 0);
    const pedirle = async (pide, esfuerzo) => { const r = await llm.completar({ mensajes: [sistema, { role: 'user', content: pide }], esquema: { nombre: clase, forma: ESQ[clase] }, maxTokens: cabe(pide), temperatura: 0.3, esfuerzo, timeout: 75_000 }); if (r) { uso.vueltas++; uso.entrada += r.uso?.entrada || 0; uso.salida += r.uso?.salida || 0; } return r; };
    // Un dato roto no tumba nada: se intenta otra vez
    const mirar = async r => { const j = ordenar(clase, require('../nexus/llm').parsearJSON(r.mensaje?.content)); if (!j) return {}; try { const x = await leido(clase, j); return { x, j, fallas: x.ok ? await comprobar(clase, j, x, pedido, { doc: esDoc ? documentos() : null, vivo: !anterior }) : null }; } catch (_) { return {}; } };
    for (let v = 1; v <= topes.vueltas; v++) {
        await alVivir(v);
        const r = await pedirle(pide, clase === 'modelo' && (v === 1 || mejor) ? 'medium' : 'low');
        if (!r) return mejor || { ok: false, motivo: 'SIN_IA', uso };
        const { x, j, fallas } = await mirar(r);
        if (x?.veto) return mejor || { ok: false, veto: x.veto, motivo: 'NO_VA', uso };
        if (x?.ok && fallas && (!mejor || peso(fallas) < peso(mejor.fallas))) { mejor = { ...x, json: j, uso, fallas }; sinMejora = 0; } else sinMejora++;
        if (mejor && !mejor.fallas.length || sinMejora >= topes.sinMejora || Date.now() - t0 > topes.ms || usd(uso) >= tope) break;
        pide = mejor ? `La persona pidió: ${anterior ? cambio : quiere}\n\nEsto es lo que hiciste:\n${JSON.stringify(mejor.json)}\n\nAl revisarlo encontré esto:\n${mejor.fallas.slice(0, 8).map(q => '- ' + q.que).join('\n')}\n\nCorrige SOLO eso y devuélvelo completo. Lo demás queda idéntico.` : `${pide}\n\nEl intento anterior quedó incompleto o vacío. Devuélvelo completo y más corto.`;
    }
    // Lo que el código no puede saber (un dato falso, un invento, un porcentaje viejo, unos pasos en mal orden) lo busca ella, leyéndolo como
    // si fuera de otra persona. Primero solo buscar y después corregir: pedirle las dos cosas juntas no sirvió en la prueba real (26 dic 2026).
    // En Excel los números los saca el código, y en 3D no hay datos que releer.
    if (mejor && !['modelo', 'excel'].includes(clase) && uso.vueltas + 1 < topes.vueltas && Date.now() - t0 <= topes.ms && usd(uso) < tope) {
        await alVivir(uso.vueltas + 1); let errores = [];
        const lee = REPASO.replace('{HOY}', HOY()).replace('{PIDE}', () => `Lo que se pidió: ${quiere}${anterior ? `\nDespués pidió este cambio: ${cambio}` : ''}`).replace('{TEXTO}', () => (mejor.leer + (mejor.decir ? '\nLo que se dice en cada lámina:\n' + mejor.decir : '')).split('\n').filter(Boolean).map((l, k) => `${k + 1}. ${l}`).join('\n').slice(0, 7000));
        const r = await llm.completar({ mensajes: [{ role: 'user', content: lee }], esquema: { nombre: 'errores', forma: ERRORES }, maxTokens: 3000, temperatura: 0.2, esfuerzo: 'high', timeout: 75_000 });
        if (r) { uso.vueltas++; uso.entrada += r.uso?.entrada || 0; uso.salida += r.uso?.salida || 0; errores = (require('../nexus/llm').parsearJSON(r.mensaje?.content)?.errores || []).filter(e => e?.dice && e.correccion && e.dice !== e.correccion).slice(0, 6); mejor.releida = true; }
        if (errores.length) {
            await alVivir(uso.vueltas + 1);
            const c = await pedirle(`La persona pidió: ${quiere}${anterior ? `\nDespués pidió este cambio: ${cambio}` : ''}\n\nEsto es lo que hiciste:\n${JSON.stringify(mejor.json)}\n\nUn profesor lo revisó y encontró estos errores:\n${errores.map(e => `- Dice «${String(e.dice).slice(0, 240)}». ${String(e.problema || '').slice(0, 240)} Debe quedar: ${String(e.correccion).slice(0, 300)}`).join('\n')}\n\nCorrige esos errores en todas las partes donde salgan, también en lo que dices en voz, y devuélvelo completo. Lo demás queda idéntico.`, 'low'), q = c ? await mirar(c) : {};
            if (q.x?.ok && q.fallas && peso(q.fallas) <= peso(mejor.fallas)) mejor = { ...q.x, json: q.j, uso, fallas: q.fallas, releida: true, corrigio: errores.length };
        }
    }
    return mejor || { ok: false, motivo: 'NO_SALIO', uso };
}
/** Qué cambió de verdad, comparando lo que se lee de los dos. */
const cambios = (antes, ahora) => documentos().cambios(antes, ahora);
const documento = (clase, json) => documentos().documento(clase, json);
/** Lo que se puede decir en cada lámina, para ensayarla. */
const sinHueco = v => String(v || '').replace(/\[\[|\]\]/g, '').slice(0, 900);
const ensayo = j => documentos().limpiarPres(j).laminas.map(l => ({ titulo: sinHueco(l.titulo), decir: sinHueco(l.decir) }));
module.exports = { ensayo, REVISION, usd, CLASES, DOCUMENTOS, hacer, leido, noVa, cambios, documento, deModelo, cuentaBien };
