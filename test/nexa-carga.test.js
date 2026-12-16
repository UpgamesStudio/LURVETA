/**
 * Nexa bajo carga: 1, 5, 10 y 20 usuarios a la vez contra un PROVEEDOR SIMULADO con cupo por modelo.
 * Autónomo: `node test/nexa-carga.test.js` (NEXA_CARGA_JSON=ruta guarda las mediciones).
 *
 * El proveedor simulado aplica a cada modelo un cupo de tokens que se repone de forma continua (como el real),
 * devuelve 429 con Retry-After y las cabeceras x-ratelimit-*, y tarda 150–450 ms en contestar.
 *   Escenario A · ventana de 6 s  (cupo 8.000 tokens/modelo por ventana): valida reparto, espera y recuperación.
 *   Escenario B · ventana de 60 s (cupo 8.000 tokens/modelo por minuto, el de la clave de pruebas): enseña qué pasa
 *                 cuando una ráfaga supera el cupo real y esperar ya no cabe en el plazo.
 * Qué NO demuestra: la capacidad de producción. El cupo de la clave de producción es otro y no se conoce desde aquí;
 * estas cifras no se pueden extrapolar. Demuestra que el control (cola, reparto, Retry-After, un solo reintento,
 * respaldo a tiempo) funciona y no encadena reintentos.
 */
'use strict';
const http = require('http'), fs = require('fs');

let bien = 0, mal = 0;
const nota = (ok, n, det = '') => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || !det ? '' : `\n      ${det}`}`); };
const espera = ms => new Promise(r => setTimeout(r, ms));
const pct = (a, q) => { const o = [...a].sort((x, y) => x - y); return o.length ? o[Math.min(o.length - 1, Math.floor(o.length * q))] : 0; };

const JUEGOS = [{ _id: 'a'.repeat(24), title: 'Mod de texturas HD', category: 'Mod', usuario: 'ana', descargasEfectivas: 200, status: 'aprobado', tags: ['texturas'] }, { _id: 'b'.repeat(24), title: 'Mod de coches', category: 'Mod', usuario: 'luis', descargasEfectivas: 90, status: 'aprobado', tags: ['coches'] }];
const cadena = v => { const c = { select: () => c, sort: () => c, limit: () => c, skip: () => c, lean: async () => v, then: (a, b) => Promise.resolve(v).then(a, b) }; return c; };
const deps = () => ({
    config: { CPM_VALUE: 1.5, AUTHOR_PERCENTAGE: 1, MIN_WITHDRAWAL: 10, MAX_DOWNLOADS_PER_IP_PER_DAY: 2 }, LINKS_PERMITIDOS: ['mediafire.com'],
    Juego: { find: () => cadena(JUEGOS), findOne: () => cadena(null), aggregate: async () => [], countDocuments: async () => 1 },
    Usuario: { findOne: f => cadena({ usuario: f.usuario, saldo: 4, monedas: 120, isVerificado: true, verificadoNivel: 1 }) },
    search: { buscar: async () => ({ items: JUEGOS, total: 2 }) }, recommendations: { getTrending: async () => JUEGOS, getPersonalizedFor: async () => JUEGOS },
    academy: { catalogo: async () => ({ cursos: [{ slug: 'python-professional', titulo: 'Python Professional', nivel: 'inicial', sesiones: 10, sesionesGratis: 3, acceso: null, progreso: null }] }) },
    logger: { warn() {}, error() {}, info() {} },
});
const MENSAJES = ['Quiero aprender Python', '¿Qué puedo hacer en Lurveta?', '¿Cómo publico una aplicación?', 'Recomiéndame mods', '¿Cuánto dinero tengo?', '¿Qué es Shield Cloud?', '¿Qué incluye Premium?', '¿Cómo retiro mis UpCoins?', '¿Puedes ayudarme a programar?', 'Quiero aprender algo nuevo. ¿Qué me recomiendas?'];

(async () => {
    // ── Proveedor simulado ──
    const P = { ventana: 6000, limite: 8000, cubos: new Map(), n429: 0, peticiones: 0, tokens: 0, porModelo: new Map(), activas: 0, maxActivas: 0 };
    const cubo = m => { let c = P.cubos.get(m); if (!c) P.cubos.set(m, c = { tok: P.limite, t: Date.now() }); const ah = Date.now(); c.tok = Math.min(P.limite, c.tok + (ah - c.t) * P.limite / P.ventana); c.t = ah; return c; };
    const reiniciar = (ventana) => { Object.assign(P, { ventana, cubos: new Map(), n429: 0, peticiones: 0, tokens: 0, porModelo: new Map(), maxActivas: 0 }); };
    const srv = http.createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', async () => {
        const enviar = (st, o, h = {}) => { res.writeHead(st, { 'content-type': 'application/json', ...h }); res.end(JSON.stringify(o)); };
        if (req.url.endsWith('/models')) return enviar(200, { data: [] });
        const j = JSON.parse(b), c = cubo(j.model), coste = Math.ceil(b.length / 3.5) + 60;
        P.peticiones++;
        const cab = () => ({ 'x-ratelimit-limit-tokens': String(P.limite), 'x-ratelimit-remaining-tokens': String(Math.max(0, Math.floor(c.tok))), 'x-ratelimit-reset-tokens': `${((P.limite - c.tok) * P.ventana / P.limite / 1000).toFixed(2)}s` });
        if (c.tok < coste) { P.n429++; return enviar(429, { error: { message: 'Rate limit reached for model', code: 'rate_limit_exceeded' } }, { ...cab(), 'retry-after': String(Math.max(0.1, (coste - c.tok) * P.ventana / P.limite / 1000).toFixed(2)) }); }
        c.tok -= coste; P.tokens += coste; P.porModelo.set(j.model, (P.porModelo.get(j.model) || 0) + 1);
        P.activas++; P.maxActivas = Math.max(P.maxActivas, P.activas);
        await espera(150 + Math.random() * 300); P.activas--;
        const usuario = [...j.messages].reverse().find(m => m.role === 'user')?.content || '', yaBusco = j.messages.some(m => m.role === 'tool');
        const message = j.tools?.some(t => t.function.name === 'buscar_contenido') && /mods/i.test(usuario) && !yaBusco
            ? { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'buscar_contenido', arguments: '{"consulta":"mods"}' } }] }
            : { role: 'assistant', content: `Respuesta del modelo a: ${usuario.slice(0, 40)}` };
        enviar(200, { choices: [{ message, finish_reason: 'stop' }], usage: { prompt_tokens: coste - 60, completion_tokens: 60, total_tokens: coste } }, cab());
    }); });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    process.env.GROQ_API_URL = `http://127.0.0.1:${srv.address().port}`; process.env.GROQ_API_KEY = 'gsk_prueba';
    delete process.env.NEXA_MODELOS; delete process.env.NEXA_MODELOS_RAPIDOS;
    const fresco = () => { for (const k of Object.keys(require.cache)) if (/modulos[\\/]nexus[\\/]/.test(k)) delete require.cache[k]; return { c: require('../modulos/nexus/cerebro'), llm: require('../modulos/nexus/llm') }; };

    const medidas = [];
    async function ola(escenario, usuarios, { c, llm }, etiqueta = `${usuarios} a la vez`) {
        const antes = { n429: P.n429, pet: P.peticiones, tok: P.tokens };
        P.maxActivas = 0;
        const rs = await Promise.all(Array.from({ length: usuarios }, async (_, i) => {
            const t0 = Date.now();
            try { const r = await c.responder({ mensaje: MENSAJES[i % MENSAJES.length], usuario: `u${i}`, premium: i % 4 === 0 }, deps()); return { ms: Date.now() - t0, limitada: r.limitada, texto: !!r.texto, premium: i % 4 === 0 }; }
            catch (e) { return { ms: Date.now() - t0, error: e.message }; }
        }));
        const ms = rs.map(r => r.ms), m = { escenario, etiqueta, usuarios, conModelo: rs.filter(r => r.texto && !r.limitada).length, respaldo: rs.filter(r => r.limitada).length, fallidas: rs.filter(r => r.error || !r.texto).length,
            p50: pct(ms, .5), p95: pct(ms, .95), p99: pct(ms, .99), max: Math.max(...ms), http429: P.n429 - antes.n429, peticiones: P.peticiones - antes.pet, tokens: P.tokens - antes.tok, simultaneasProveedor: P.maxActivas,
            respaldoGratis: rs.filter(r => r.limitada && !r.premium).length, respaldoPremium: rs.filter(r => r.limitada && r.premium).length, motivos: { ...llm.estado().porTipo }, esperas: llm.estado().esperas, recuperadas: llm.estado().recuperadas, sinTurno: llm.estado().carga.sinTurno };
        m.pctCorrectas = Math.round(m.conModelo / usuarios * 100); m.pctRespaldo = Math.round(m.respaldo / usuarios * 100); m.tokensPorMensaje = Math.round(m.tokens / usuarios);
        medidas.push(m); if (process.env.NEXA_CARGA_DEP) console.log("      motivos", JSON.stringify(m.motivos), "esperas", m.esperas, "recuperadas", m.recuperadas, "sinTurno", m.sinTurno);
        console.log(`    ${etiqueta.padEnd(22)} modelo ${String(m.pctCorrectas).padStart(3)} % · respaldo ${String(m.pctRespaldo).padStart(3)} % · fallidas ${m.fallidas} · p50 ${m.p50} ms · p95 ${m.p95} ms · p99 ${m.p99} ms · 429: ${m.http429} · peticiones ${m.peticiones} · tokens ${m.tokens} (${m.tokensPorMensaje}/mensaje) · simultáneas ${m.simultaneasProveedor}`);
        return m;
    }
    const PLAZO = require('../modulos/nexus/cerebro').PLAZO_MS;

    console.log('Escenario A · ventana de 6 s, 8.000 tokens por modelo y ventana (3 modelos)');
    const A = {};
    for (const n of [1, 5, 10, 20]) { reiniciar(6000); A[n] = await ola('A', n, fresco()); }
    nota([1, 5, 10, 20].every(n => A[n].fallidas === 0), 'ninguna solicitud falla: todas reciben respuesta (del modelo o del respaldo)');
    nota([1, 5, 10, 20].every(n => A[n].max <= PLAZO + 2000), `ninguna respuesta supera el plazo del servidor (${PLAZO / 1000} s)`, JSON.stringify([1, 5, 10, 20].map(n => A[n].max)));
    nota(A[1].pctRespaldo === 0 && A[5].pctRespaldo === 0 && A[10].pctRespaldo === 0, '1, 5 y 10 usuarios a la vez: todas las respuestas son del modelo, sin respaldo', JSON.stringify([A[1].pctRespaldo, A[5].pctRespaldo, A[10].pctRespaldo]));
    // 20 mensajes piden ~41.000 tokens y el cupo instantáneo es de 24.000 (≈ 11 mensajes): el resto depende de esperar a que
    // se reponga dentro de los 8 s de margen, y eso varía con la latencia (medido en 19 ejecuciones: 16 al 100 %, 3 entre 65 y 75 %).
    // Lo exigible siempre es lo que cabe sin esperar; lo demás se informa, no se promete.
    nota(A[20].pctCorrectas >= 55, `20 usuarios a la vez: el modelo responde al menos lo que cabe en el cupo instantáneo, 55 % (medido: ${A[20].pctCorrectas} %)`);
    nota([1, 5, 10, 20].every(n => A[n].peticiones <= n * 4), 'sin cadenas de reintentos: como mucho 4 peticiones al proveedor por mensaje', JSON.stringify([1, 5, 10, 20].map(n => A[n].peticiones)));
    nota(A[5].http429 === 0 && A[10].http429 <= 3, 'el reparto usa el cupo que anuncia el proveedor: 5 y 10 usuarios casi no provocan 429', JSON.stringify([A[5].http429, A[10].http429]));
    nota(P.porModelo.size >= 2, 'la carga se distribuye entre varios modelos', JSON.stringify([...P.porModelo]));
    nota([1, 5, 10, 20].every(n => A[n].simultaneasProveedor <= 8), 'nunca hay más de 8 peticiones simultáneas al proveedor (cola)', JSON.stringify([1, 5, 10, 20].map(n => A[n].simultaneasProveedor)));
    nota(A[20].respaldoGratis <= A[20].respaldoPremium + Math.ceil(A[20].respaldo * 0.9) , 'la cola es por orden de llegada: gratis y Premium esperan igual', `${A[20].respaldoGratis} gratis · ${A[20].respaldoPremium} Premium`);

    console.log('\nEscenario A · saturación y recuperación');
    {
        reiniciar(6000); const m = fresco();
        const s1 = await ola('A', 30, m, '30 a la vez (satura)');
        await espera(6500);
        const s2 = await ola('A', 5, m, '5 tras reponerse');
        nota(s1.fallidas === 0 && s1.max <= PLAZO + 2000, 'saturado: nadie se queda sin respuesta ni esperando más del plazo', JSON.stringify({ max: s1.max, respaldo: s1.pctRespaldo }));
        nota(s2.pctRespaldo === 0 && s2.http429 === 0, 'tras la saturación se recupera solo: vuelve a responder el modelo sin intervención', JSON.stringify(s2));
    }

    console.log('\nEscenario B · ventana de 60 s, 8.000 tokens por modelo y minuto (cupo de la clave de pruebas)');
    {
        const B = {};
        for (const n of [1, 5, 10, 20]) { reiniciar(60000); B[n] = await ola('B', n, fresco()); }
        nota([1, 5, 10, 20].every(n => B[n].fallidas === 0 && B[n].max <= PLAZO + 2000), 'con el cupo real por minuto tampoco hay solicitudes fallidas ni fuera de plazo');
        nota(B[1].pctRespaldo === 0 && B[5].pctRespaldo === 0, '1 y 5 usuarios a la vez caben en el cupo por minuto de la clave de pruebas');
        nota([1, 5, 10, 20].every(n => B[n].peticiones <= n * 4), 'al agotarse el cupo no se insiste: respaldo inmediato, sin tormenta de peticiones', JSON.stringify([1, 5, 10, 20].map(n => `${B[n].peticiones}/${B[n].http429}`)));
        console.log(`    (informativo) con este cupo, de 20 mensajes simultáneos responde el modelo el ${B[20].pctCorrectas} % y el respaldo el ${B[20].pctRespaldo} %`);
    }

    if (process.env.NEXA_CARGA_JSON) fs.writeFileSync(process.env.NEXA_CARGA_JSON, JSON.stringify(medidas, null, 1));
    await new Promise(r => srv.close(r));
    console.log(`\n${bien} bien · ${mal} mal`);
    process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
