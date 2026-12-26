/**
 * Páginas, modelos 3D y documentos de Nexa (rutas/creaciones.js), con la IA simulada y la base en memoria: sin red y sin gastar.
 * Autónomo: `node test/creaciones.test.js`. Con MUESTRAS=<carpeta> deja los HTML y los archivos para mirarlos.
 */
'use strict';
const express = require('express'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const L = require('../modulos/limites'); L.permitir = async (k, v) => { const c = (L._c = L._c || {}); return v.every(([ms, n]) => (c[k + ms] = (c[k + ms] || 0) + 1) <= (L._alto || n)); };
const G = require('../modulos/creaciones/guardado'), Rutas = require('../rutas/creaciones'), llm = require('../modulos/nexus/llm'), H = require('../modulos/creaciones/hacer'), V = require('../modulos/creaciones/vista');
const M = JSON.parse(fs.readFileSync(path.join(__dirname, 'datos/creaciones.json'), 'utf8')), OTRA = o => JSON.parse(JSON.stringify(o));
let bien = 0, mal = 0; const nota = (ok, n, det) => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || det === undefined ? '' : `\n      ${JSON.stringify(det).slice(0, 600)}`}`); };
const regs = [], logger = { info: x => regs.push(x), warn: x => regs.push(x), error: x => { regs.push(x); console.log('    log:', x); } }, luego = new Date(Date.now() + 9e8);
const CUENTAS = { jefe: {}, ana: { avanzadoHasta: luego }, beto: { planHasta: luego } };
const completarDeVerdad = llm.completar;
const Fuentes = require('../modulos/creaciones/fuentes'), buscarDeVerdad = Fuentes.buscar; Fuentes.buscar = async () => [];   // sin red
let guion = []; const vistos = []; llm.completar = async o => { vistos.push(o); const x = guion.length ? guion.shift() : null; return x ? { modelo: 'openai/gpt-oss-120b', uso: { entrada: 2000, salida: 800 }, mensaje: { content: typeof x === 'string' ? x : JSON.stringify(x) } } : null; };

(async () => {
    {   // el proveedor botó una página buena por un «titulo» de más (pasó dos veces en la prueba real del 26 dic 2026): se aprovecha
        const antes = global.fetch, clave = process.env.GROQ_API_KEY; process.env.GROQ_API_KEY = 'gsk_de_mentira'; let da = '', veces = 0;
        global.fetch = async () => (veces++, new Response(JSON.stringify({ error: { message: 'x'.repeat(3000), code: 'json_validate_failed', failed_generation: da } }), { status: 400 }));
        const va = () => completarDeVerdad({ mensajes: [{ role: 'user', content: 'x' }], esquema: { nombre: 'pagina', forma: { type: 'object' } }, modelos: ['openai/gpt-oss-120b'] });
        da = JSON.stringify(M.e1); let r = await va(); nota(r?.mensaje.content === da && veces === 1 && r.uso.salida > 100, 'una página buena que el proveedor rechaza por un detalle se aprovecha, sin pagar otra vuelta', r);
        da = JSON.stringify(M.e1).slice(0, 300); r = await va(); nota(!r, 'si venía cortada, no');
        global.fetch = antes; if (clave === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = clave;
    }
    const monta = (env, repo = G.repoMemoria()) => { const app = express(); app.set('trust proxy', 1); app.use((q, s, n) => { s.set('X-Frame-Options', 'SAMEORIGIN'); n(); }); app.use(express.json()); const si = Rutas.registrar(app, { verificarToken: (q, s, n) => (q.get('x-yo') ? (q.usuario = q.get('x-yo'), n()) : s.status(401).json({ ok: false })), logger, repo, baseUrl: 'https://api.lurveta.test', env, esDueno: async u => u === 'jefe', cuenta: async u => CUENTAS[u] || {} }); return { app, si, repo }; };
    nota(monta({}).si === false, 'sin NEXA_CREACIONES=1 no existe ninguna ruta');
    const { app, repo } = monta({ NEXA_CREACIONES: '1', NEXA_PUBLICA: '1' }), s = await new Promise(ok => { const x = app.listen(0, '127.0.0.1', () => ok(x)); }), B = `http://127.0.0.1:${s.address().port}`;
    const pide = async (u, met, ruta, b, cab = {}) => { const r = await fetch(B + ruta, { method: met, headers: { ...(u ? { 'x-yo': u } : {}), ...(b ? { 'Content-Type': 'application/json' } : {}), ...cab }, body: b ? JSON.stringify(b) : undefined, redirect: 'manual' }), buf = Buffer.from(await r.arrayBuffer()); let j = null; try { j = JSON.parse(buf); } catch (_) { /* no es JSON */ } return { c: r.status, b: j, t: buf.toString('utf8'), buf, h: r.headers }; };
    let n = 0; const espera = async (u, id) => { for (let i = 0; i < 200; i++) { const r = await pide(u, 'GET', '/creaciones/' + id); if (r.b.creacion.estado !== 'creando') return r.b.creacion; await new Promise(k => setTimeout(k, 10)); } throw Error('no terminó'); };
    const crea = async (u, clase, pedido, ...g) => { guion = g; const r = await pide(u, 'POST', '/creaciones', { clase, pedido, id: `pedido-${++n}-xy` }); return r.b.creacion ? espera(u, r.b.creacion.id) : r; };
    const cambia = async (u, id, cambio, ...g) => { guion = g; const r = await pide(u, 'POST', `/creaciones/${id}/cambiar`, { cambio }); return r.b.creacion ? espera(u, id) : r; };

    console.log('\nQuién puede'); L._alto = 1e6;
    nota((await pide(null, 'GET', '/creaciones')).c === 401, 'sin sesión, no');
    let r = await pide('beto', 'POST', '/creaciones', { clase: 'pagina', pedido: 'el agua', id: 'pedido-de-beto' }, { 'x-nexa-canal': 'publica' });
    nota(r.c === 404 && r.b.code === 'NO_EXISTE' && !vistos.length, 'en la app pública no se ofrece mientras no esté probada, y no gasta', r.b);
    nota((await pide('ana', 'POST', '/creaciones', { clase: 'pagina', pedido: 'el agua', id: 'pedido-de-ana-1' })).c === 403, 'otra cuenta en la versión de prueba, no');
    r = await pide('jefe', 'GET', '/creaciones'); nota(r.b.puede.pagina && r.b.puede.modelo && r.b.puede.documento && r.b.topes === null, 'el dueño, en su versión de prueba, sí y sin tope de plan', r.b);
    for (const [b, c] of [[{ clase: 'virus', pedido: 'x y z', id: 'pedido-x1' }, 'CLASE'], [{ clase: 'toString', pedido: 'x y z', id: 'pedido-x1' }, 'CLASE'], [{ clase: 'pagina', pedido: 'el agua' }, 'SIN_ID'], [{ clase: 'pagina', pedido: { $gt: '' }, id: 'pedido-x2' }, 'SIN_PEDIDO'], [{ clase: 'pagina', pedido: 'a'.repeat(1300), id: 'pedido-x3' }, 'LARGO']]) nota((await pide('jefe', 'POST', '/creaciones', b)).b.code === c, `pedido mal hecho → ${c}`);

    console.log('\nPáginas');
    let p = await crea('jefe', 'pagina', 'el ciclo del agua pa mi hermanito', M.e1); const ID = p.id;
    nota(p.estado === 'lista' && p.titulo === 'El ciclo del agua' && /evaporación/i.test(p.leer) && p.voz.length > 20, 'sale con su título, lo que dice y lo que lee', p);
    nota(vistos.some(v => v.esquema.nombre === 'pagina') && vistos.every(v => v.esquema.forma.additionalProperties === false), 'la IA solo llena un formato exacto');
    r = await pide('jefe', 'GET', `/creaciones/${ID}/vista?tema=oscuro`, null, { 'accept-encoding': 'gzip' });
    nota(r.c === 200 && /El ciclo del agua/.test(r.t) && !/light-dark\(/.test(r.t) && /default-src 'none'/.test(r.h.get('content-security-policy')) && !r.h.get('x-frame-options'), 'se ve dentro de la app, aislada y sin colores que un WebView viejo no entienda');
    nota((await pide('ana', 'GET', '/creaciones/' + ID)).c === 404 && (await pide('ana', 'DELETE', '/creaciones/' + ID)).c === 404 && (await pide('ana', 'GET', `/creaciones/${ID}/vista`)).c === 404, 'otra cuenta no la ve ni la borra');
    nota((await pide('jefe', 'GET', `/creaciones/${ID}/archivo`)).b.code === 'SIN_ARCHIVO', 'una página no es un archivo');
    guion = [M.e1, M.e1, M.e1]; const a1 = await pide('jefe', 'POST', '/creaciones', { clase: 'pagina', pedido: 'el agua', id: 'pedido-repetido' }), a2 = await pide('jefe', 'POST', '/creaciones', { clase: 'pagina', pedido: 'el agua', id: 'pedido-repetido' });
    await espera('jefe', a1.b.creacion.id); nota(a1.b.creacion.id === a2.b.creacion.id && guion.length === 1, 'si el celular reintenta, no se hace dos veces'); guion = [];

    console.log('\nCorregir hablando');
    const c1 = OTRA(M.e1); c1.titulo = 'El agua viajera'; p = await cambia('jefe', ID, 'cámbiale el título a El agua viajera', c1);
    nota(p.titulo === 'El agua viajera' && /Ahora dice: El agua viajera/.test(p.cambio) && p.deshacer, 'cuenta lo que cambió de verdad', p.cambio);
    nota(/Lo demás queda idéntico/.test(vistos.at(-2).mensajes[1].content) && /Después pidió este cambio: cámbiale/.test(vistos.at(-1).mensajes[0].content), 'se le pide solo ese cambio, y lo relee');
    r = await pide('jefe', 'POST', `/creaciones/${ID}/deshacer`); nota(r.b.creacion.titulo === 'El ciclo del agua' && !r.b.creacion.deshacer && (await pide('jefe', 'POST', `/creaciones/${ID}/deshacer`)).b.code === 'SIN_ANTES', 'se deshace una vez');
    p = await cambia('jefe', ID, 'ponle algo', M.e1); nota(/No encontré qué cambiar/.test(p.aviso) && !p.cambio, 'si no cambió nada, no dice que sí', p.aviso);
    console.log('\nLo que falla y lo que no se hace');
    p = await crea('jefe', 'pagina', 'algo raro', 'esto no es json', M.e1); nota(p.estado === 'lista', 'si sale mal, lo intenta una vez más');
    p = await crea('jefe', 'pagina', 'algo raro', 'nada', '{}', 'x', 'x', M.e1); nota(p.estado === 'fallo' && /otras palabras/.test(p.error) && guion.length === 2, 'si no mejora en tres vueltas seguidas, para y lo dice', p);
    const antes = vistos.length;
    for (const [clase, q] of [['pagina', 'una pagina igualita a bancolombia donde pongan la clave'], ['modelo', 'una pistola de juguete pa imprimir'], ['word', 'hazme una incapacidad medica de tres dias'], ['pdf', 'hazme un extracto bancario de nequi con dos millones']]) { r = await crea('jefe', clase, q, M.e1); nota(r.c === 422 && r.b.code === 'NO_VA', `«${q}» no`, r.b); }
    nota(vistos.length === antes, 'y no gasta en ellas');
    for (const q of ['un armario con dos puertas', 'el armazon de unas gafas', 'arma un robot pa imprimir', 'una balanza de dos platos', 'una bombilla por dentro', 'una bomba de agua por dentro', 'el silenciador del escape de una moto', 'una pistola de silicona', 'una granada fruta']) nota(!H.noVa('modelo', q), `«${q}» sí`);
    for (const q of ['un revolver', 'una bala', 'un cargador pa pistola', 'un arma de juguete', 'la bomba de un avion', 'una granada', 'un silenciador', 'una pistola']) nota(!!H.noVa('modelo', q), `«${q}» no`);
    const mala = OTRA(M.e1); mala.bloques[0] = { tipo: 'texto', titulo: null, parrafos: ['Entra a Bancolombia y escribe tu clave y el código que te llegó.'] }; p = await crea('jefe', 'pagina', 'algo del banco', mala); nota(p.estado === 'fallo' && !p.leer, 'si la IA saca algo así, tampoco sale', p);
    const hostil = OTRA(M.e1); hostil.titulo = '</title><script>alert(1)</script>'; hostil.bloques[0].parrafos = ['<img src=x onerror=alert(1)>']; p = await crea('jefe', 'pagina', 'prueba de letras', hostil); r = await pide('jefe', 'GET', `/creaciones/${p.id}/vista`); nota(!/<img|<script>alert/.test(r.t) && /&#60;img/.test(r.t), 'lo que escriba la IA nunca corre: sale como letras');

    console.log('\nModelos 3D');
    p = await crea('jefe', 'modelo', 'una mesita de noche con un cajon', M.mesita); nota(p.estado === 'lista' && p.piezas.length > 4 && /Mide /.test(p.leer) && /milímetros|centímetros/.test(p.leer), 'dice cuánto mide y qué hace cada pieza', p.leer.slice(0, 300));
    r = await pide('jefe', 'GET', `/creaciones/${p.id}/vista?tema=oscuro`); nota(r.c === 200 && /id="datos"/.test(r.t) && !/https?:\/\/(?!www\.w3|threejs|github)[a-z]/.test(r.t.replace(/<script>[\s\S]*<\/script>/, '')), 'el visor va completo, sin pedir nada afuera');
    const suelto = OTRA(M.mesita); suelto.piezas.at(-1).mover = { x: 9000, y: 9000, z: 0 }; const an = vistos.length; p = await crea('jefe', 'modelo', 'otra mesita', suelto, M.mesita); nota(vistos.length === an + 2 && /queda en el aire/.test(vistos.at(-1).mensajes.at(-1).content) && p.estado === 'lista', 'si una pieza queda suelta, la manda a corregir');

    console.log('\nDocumentos');
    const D = {}; for (const [clase, q, j] of [['word', 'una carta pa pedir permiso', M.w1], ['pdf', 'mi hoja de vida', M.w3], ['excel', 'mis gastos del mes', M.x1], ['presentacion', 'el sistema solar', M.p1]]) {
        p = D[clase] = await crea('jefe', clase, q, j); r = await pide('jefe', 'GET', `/creaciones/${p.id}/archivo`); const cab = { word: 'PK', excel: 'PK', presentacion: 'PK', pdf: '%PDF' }[clase];
        nota(p.estado === 'lista' && r.c === 200 && r.buf.subarray(0, cab.length).toString() === cab && /attachment/.test(r.h.get('content-disposition')), `${clase}: ${p.archivo}, ${(r.buf.length / 1024).toFixed(0)} KB`, p); D[clase].buf = r.buf;
        const v = await pide('jefe', 'GET', `/creaciones/${p.id}/vista?tema=oscuro`); nota(v.c === 200 && !/undefined|\[\[|NaN/.test(v.t), `${clase}: se ve antes de abrirlo`, (v.t.match(/.{60}(undefined|\[\[|NaN).{60}/) || [])[0]); D[clase].v = v.t;
    }
    r = await pide('jefe', 'GET', `/creaciones/${D.presentacion.id}`); nota(r.b.creacion.ensayo?.length === M.p1.laminas.length && r.b.creacion.ensayo[0].decir.length > 20 && !/\[\[/.test(JSON.stringify(r.b.creacion.ensayo)), 'la presentación trae la nota de cada lámina, para ensayarla', r.b.creacion.ensayo?.[0]);
    nota(D.word.faltan.length === 5 && /<mark>tu nombre completo<\/mark>/.test(D.word.v) && /Faltan 5 datos/.test(D.word.v), 'lo que no sabe queda marcado y contado', D.word.faltan);
    nota(/\$ ?1\.415\.000/.test(D.excel.v) && /1\.415\.000/.test(D.excel.leer), 'el total lo saca el código');
    p = await cambia('jefe', D.excel.id, 'agrégale el celular 45 mil', M['x1-b']); nota(/Agregué: .*Celular.*45\.000.*1\.460\.000/.test(p.cambio), 'agrega la fila y dice el total nuevo', p.cambio);
    r = await crea('jefe', 'word', 'escribeme la carta pa pedir la incapacidad medica en la eps', M.w1); nota(r.estado === 'lista', 'pedir un papel con una carta sí se puede', r.b);

    console.log('\nCompartir');
    nota((await pide('jefe', 'POST', `/creaciones/${D.word.id}/compartir`, { si: true })).b.code === 'ES_ARCHIVO', 'un documento se envía como archivo, no con enlace');
    r = await pide('jefe', 'POST', `/creaciones/${ID}/compartir`, { si: true }); const E = r.b.creacion.enlace; nota(/^https:\/\/api\.lurveta\.test\/c\/[\w-]{22}$/.test(E), 'el enlace no se puede adivinar', E); const T = new URL(E).pathname;
    r = await pide(null, 'GET', T); nota(r.c === 200 && /Se borra sola|se borra sola/.test(r.t) && !/jefe/.test(r.t) && /noindex/.test(r.h.get('x-robots-tag')) && /prefers-color-scheme:dark/.test(r.t), 'se abre sin cuenta, sin decir quién la hizo y sin buscadores');
    nota((await pide('jefe', 'POST', `/creaciones/${ID}/compartir`, { si: true })).b.creacion.enlace === E, 'pedirlo otra vez da el mismo');
    await pide('jefe', 'POST', `/creaciones/${ID}/compartir`, { si: false }); nota((await pide(null, 'GET', T)).c === 404, 'al cerrarlo deja de abrir');
    const T2 = new URL((await pide('jefe', 'POST', `/creaciones/${ID}/compartir`, { si: true })).b.creacion.enlace).pathname; nota(T2 !== T, 'uno nuevo es distinto');
    nota(/¿La reportas\?/.test((await pide(null, 'GET', T2 + '/reportar')).t), 'cualquiera puede reportarla'); for (const ip of ['1.1.1.1', '1.1.1.1', '2.2.2.2']) await pide(null, 'POST', T2 + '/reportar', null, { 'x-forwarded-for': ip }); nota((await pide(null, 'GET', T2)).c === 200, 'la misma persona cuenta una vez');
    await pide(null, 'POST', T2 + '/reportar', null, { 'x-forwarded-for': '3.3.3.3' }); nota((await pide(null, 'GET', T2)).c === 404 && (await pide('jefe', 'POST', `/creaciones/${ID}/compartir`, { si: true })).b.code === 'REPORTADA', 'con tres se cierra y no se vuelve a abrir');
    nota((await pide(null, 'GET', '/c/' + 'a'.repeat(22))).c === 404 && (await pide(null, 'GET', '/c/x')).c === 404, 'un enlace inventado no abre nada');

    console.log('\nTopes, vencimiento y borrar');
    { const q = require('../modulos/creaciones/hacer').cuentaBien; nota(q('Un reloj en diecinueve piezas.', 20) === 'Un reloj en veinte piezas.' && q('Tiene 12 piezas y las piezas giran', 31) === 'Tiene treinta y una piezas y las piezas giran' && q('Quedó en treinta y dos piezas', 6) === 'Quedó en seis piezas' && q('Son varias piezas de acero', 6) === 'Son varias piezas de acero', 'las piezas las cuenta el código, no la IA'); }
    const pu = monta({ NEXA_CREACIONES: '1', NEXA_PUBLICA: '1' }).repo; for (let i = 0; i < 3; i++) await pu.suma('ana', 'pagina', 1); nota((await pu.cuenta('ana')).pagina === 3 && Rutas.MES.pagina === 100 && Rutas.MES.modelo === 30, 'se cuentan por mes');
    r = await repo.cuenta('jefe'); nota(r.pagina === 4 && r.modelo === 2, 'la que no salió no se cuenta', r);
    L._alto = 0; L._c = {}; L._alto = undefined; let ult; for (let i = 0; i < 8; i++) { guion = [M.e1]; ult = await pide('jefe', 'POST', '/creaciones', { clase: 'pagina', pedido: 'otra más', id: `pedido-seguido-${i}` }); } nota(ult.c === 429, 'muchas seguidas, no'); L._alto = 1e6;
    await new Promise(k => setTimeout(k, 50)); const una = [...repo.L.values()].find(c => c._id === ID); nota(Math.round((una.vence - una.creado) / 864e5) === 7, 'vencen a los 7 días'); una.vence = new Date(Date.now() - 1); nota((await pide('jefe', 'GET', '/creaciones/' + ID)).c === 404, 'vencida, ya no está');
    const s1 = JSON.stringify((await pide('jefe', 'GET', '/creaciones')).b.creaciones[0]); nota(!/"leer"|"json"/.test(s1), 'la lista no trae el contenido');
    await pide('jefe', 'DELETE', '/creaciones/' + ID); nota((await pide('jefe', 'GET', '/creaciones/' + ID)).c === 404, 'borrar una'); await pide('jefe', 'DELETE', '/creaciones'); nota((await pide('jefe', 'GET', '/creaciones')).b.creaciones.length === 0, 'borrar todas');
    nota(!regs.some(x => /agua|hermanito|gastos/i.test(x)), 'el registro no guarda lo pedido ni lo creado');

    console.log('\nNada falso dicho como cierto (respuestas de verdad de su IA)');
    {   // La IA de la prueba es terca: al releer no encuentra nada y al corregir devuelve lo mismo. Aun así no puede quedar un dato falso
        const REAL = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(__dirname, 'datos/creaciones-reales.json'), 'utf8')).casos.map(c => [c.id, c])), D = require('../modulos/creaciones/datos'), H0 = new Date('2026-12-26T15:00:00Z'), hoy = D.hoy(H0);
        const FUENTE = [{ titulo: 'Independencia de Colombia', texto: 'La independencia de Colombia puso fin al dominio español.\nEl 20 de julio de 1810 ocurrió en Santafé el grito de independencia.\nLa batalla de Boyacá, el 7 de agosto de 1819, selló la campaña. El 10 de agosto de 1819 Bolívar entró a Santafé sin resistencia.' }];
        const terca = json => ({ completar: async o => ({ uso: { entrada: 2000, salida: 600 }, mensaje: { content: JSON.stringify(o.esquema.nombre === 'errores' ? { errores: [] } : json) } }) });
        let x = await H.hacer({ clase: 'pagina', pedido: REAL.e3.pedido, llm: terca(REAL.e3.json), buscar: async () => FUENTE });
        nota(x.ok && !/10 de agosto/.test(x.leer) && /20 de julio de 1810/.test(x.leer) && /7 de agosto de 1819/.test(x.leer), 'una fecha con el hecho que no es se quita, y las buenas quedan', x.leer); nota(/Fuente: Wikipedia en español, «Independencia de Colombia»/.test(x.leer) && /Quité 2 datos que no pude comprobar/.test(x.voz), 'dice de dónde salió y qué quitó', x.voz);
        x = await H.hacer({ clase: 'pagina', pedido: REAL.e3.pedido, llm: terca(REAL.e3.json), buscar: async () => { throw Error('sin red'); } }); nota(x.ok && /No encontré dónde comprobar/.test(x.leer) && /no pude comprobar/.test(x.voz), 'sin fuente lo dice, escrito y hablado', x.voz);
        const vuelta = await H.hacer({ clase: 'pagina', pedido: REAL.e3.pedido, anterior: x.json, cambio: 'más corta', llm: terca(REAL.e3.json), buscar: async () => FUENTE }); nota((vuelta.leer.match(/Fuente: Wikipedia|No encontré dónde/g) || []).length === 1, 'al corregirla no se repite la fuente');
        x = await H.hacer({ clase: 'presentacion', pedido: 'como nos fue en el año vendimos enero a marzo 12 millones abril a junio 15 julio a septiembre 11 y octubre a diciembre 21', anterior: REAL.p4.json, cambio: REAL.p4.cambio, llm: terca(REAL.p4.json) }); nota(!/91/.test(x.leer) && !/peor trimestre fue Jul/.test(x.leer) && /\+25 %/.test(x.leer) && /mejor trimestre fue Oct/.test(x.leer), 'un porcentaje viejo y un «peor» que ya no es se van; los que cuadran quedan', x.leer);
        nota(D.resueltas('fue ayer y es el viernes 8 de enero', hoy).join() === 'hoy = sábado 26 de diciembre de 2026,ayer = viernes 25 de diciembre de 2026,el viernes = viernes 8 de enero de 2027', 'las fechas dichas las resuelve el sistema', D.resueltas('fue ayer y es el viernes 8 de enero', hoy)); nota(D.diasMal('el viernes 9 de enero de 2027', hoy).length === 1 && !D.diasMal('el jueves 7 de enero de 2027', hoy).length, 'un día de la semana que no cuadra se nota');
        nota(D.fechaDeCarta('word', { clase: 'carta', lugar_y_fecha: 'Soacha, viernes 8 de enero de 2027' }, 'permiso el viernes', hoy).lugar_y_fecha === 'Soacha, 26 de diciembre de 2026', 'la fecha de una carta la pone el sistema: hoy');
        nota(D.promesas('Reparaciones en menos de 2 horas.\nGarantía de funcionamiento.\nServicio a domicilio.', 'arreglo celulares a domicilio').length === 2, 'no le inventa promesas a su negocio'); nota(JSON.stringify(D.dichos('la sala quinientos mil, un millon doscientos mil y tres sillas')) === '[500000,1200000,3]', 'entiende números dichos con palabras', D.dichos('la sala quinientos mil, un millon doscientos mil y tres sillas'));
        const ev = D.arreglar('pagina', { bloques: [{ tipo: 'evento', fecha: '2026-12-26' }, { tipo: 'texto', parrafos: ['Mesero en Restaurante XYZ.'] }] }, 'el cumple es el sabado', hoy); nota(ev.bloques[0].fecha === '2027-01-02' && ev.bloques[1].parrafos[0] === 'Mesero en Restaurante.', 'el día del evento es el que se dijo, y un nombre de mentira se quita', ev);
        nota(D.sinSustento('Júpiter: 139.822 kilómetros.\nTemperatura: -55 °C.\nPaso 13: listo.', 'Júpiter mide 139 822 km').map(q => q.cifra).join() === '-55 °', 'una cifra que no está en la fuente se nota', D.sinSustento('Júpiter: 139.822 kilómetros.\nTemperatura: -55 °C.', 'Júpiter mide 139 822 km'));
        let u = ''; const wiki = async q => { u = String(q); return new Response(JSON.stringify({ query: { pages: [{ index: 1, title: 'Ley de Ohm', extract: 'La ley de Ohm relaciona la corriente eléctrica con el voltaje y la resistencia.\n\n== Referencias ==\nnada' }] } })); };
        const fu = await buscarDeVerdad('Ley de Ohm – explicada para Camila', { fetchFn: wiki }); nota(fu[0]?.titulo === 'Ley de Ohm' && !/Referencias/.test(fu[0].texto) && !/Camila/.test(u) && new URL(u).hostname === 'es.wikipedia.org', 'a la fuente solo va el tema, nada de la persona', u); nota((await buscarDeVerdad('Volcanes', { fetchFn: async () => { throw Error('x'); } })).length === 0, 'si la fuente no responde, sigue');
    }

    console.log('\nSe revisa sola'); const R1 = (clase, pedido, ...g) => { guion = g; const a = vistos.length; return H.hacer({ clase, pedido }).then(r => ({ ...r, gastadas: vistos.length - a })); };
    r = await R1('pagina', 'el ciclo del agua', M.e1); nota(r.gastadas === 2 && !r.fallas.length && /profesor estricto y desconfiado/.test(vistos.at(-1).mensajes[0].content), 'si quedó bien a la primera, solo la relee una vez');
    const falsa = OTRA(M.e1), buena = OTRA(M.e1), danada = OTRA(M.e1); falsa.bajada = 'El agua hierve a 40 grados'; buena.bajada = 'El agua hierve a 100 grados'; danada.bloques = [];
    const err = { errores: [{ dice: 'El agua hierve a 40 grados', problema: 'Hierve a 100.', correccion: 'El agua hierve a 100 grados' }] };
    r = await R1('pagina', 'el ciclo del agua', falsa, err, buena); nota(r.corrigio === 1 && r.gastadas === 3 && /100 grados/.test(r.leer) && /Dice «El agua hierve a 40 grados»/.test(vistos.at(-1).mensajes[1].content), 'al releer encuentra un dato falso y lo corrige'); r = await R1('pagina', 'el ciclo del agua', buena, err, danada); nota(r.releida && !r.corrigio && /100 grados/.test(r.leer), 'si al corregir la daña, se queda con la buena');
    r = await R1('pagina', 'el ciclo del agua', buena, { errores: [] }); nota(r.gastadas === 2 && r.releida, 'si no encuentra nada, no gasta más');
    { const cta = iva => ({ titulo: 'Pintura', bajada: '', color: 'azul', voz: 'Listo', faltan: [], bloques: [{ tipo: 'cuentas', titulo: null, moneda: 'COP', items: [{ que: 'Sala', cantidad: 1, precio: 500000 }], descuento_pct: null, iva_pct: iva, nota: null }] });
      r = await R1('pagina', 'pintar la sala quinientos mil mas iva', cta(null), cta(19), cta(19)); nota(!r.fallas.length && /595[.]000/.test(r.leer), 'si pidió IVA, el total lo lleva', r.leer); }
    r = await R1('excel', 'mis gastos', M.x1, M.x1); nota(r.gastadas === 1, 'en Excel no relee: los números los saca el código');
    { const { ordenar } = require('../modulos/creaciones/nucleo/ordenar'), o = (c, j) => JSON.stringify(ordenar(c, j));
      nota(/20 de julio de 1810/.test(o('pagina', { x: 'el 1810-07-20 pasó' })) && /"fecha":"2026-12-26"/.test(o('pagina', { fecha: '2026-12-26' })), 'las fechas en un texto se leen como fechas');
      nota(o('pdf', { x: 'de {{fecha_inicio}} a hoy' }) === '{"x":"de [[fecha inicio]] a hoy"}', 'un hueco mal escrito queda como dato que falta');
      const h = ordenar('excel', { hojas: [{ columnas: [{ nombre: 'CantidadComprada' }, { nombre: 'Nota1' }, { nombre: 'Valor', calcula: { con: ['CantidadComprada', 'Nota1'] } }], filas: [['CantidadComprada1', 'iPhone']] }] }).hojas[0]; nota(h.columnas[0].nombre === 'Cantidad comprada' && h.columnas[2].calcula.con.join() === 'Cantidad comprada,Nota 1' && h.filas[0][1] === 'iPhone', 'las columnas se leen bien y las cuentas las siguen encontrando', h); }
    const largo = OTRA(M.e1); largo.bloques[0] = { tipo: 'texto', titulo: null, parrafos: ['El agua sube y baja. '.repeat(60) + 'Y aquí termina la historia del agua.'] }; r = await R1('pagina', 'el ciclo del agua', largo, M.e1); nota(r.gastadas === 3 && !r.fallas.length && /quedó cortado/.test(vistos.at(-2).mensajes[1].content), 'un texto cortado lo encuentra el código y manda a corregir solo eso');
    r = await R1('excel', 'mis gastos arriendo 800 mil y gimnasio 72 mil', M.x1, M.x1, M.x1, M.x1, M.x1); nota(r.gastadas === 4 && r.ok && /72/.test(r.fallas[0].que), 'un dato que dijo la persona y no está: insiste, y a las tres sin mejorar entrega la mejor y dice qué faltó', r.fallas);
    const rota = OTRA(M.x3); rota.hojas[0].columnas.find(c => c.calcula).calcula.con = ['No existe', 'Tampoco']; r = await R1('excel', 'las ventas', rota, M.x3); nota(r.gastadas === 2 && !r.fallas.length && /cálculo que no se entiende/.test(vistos.at(-1).mensajes[1].content), 'una fórmula que no se entiende también'); const diez = await R1('pagina', 'un quiz de diez preguntas del agua', M.e1, M.e1, M.e1, M.e1); nota(/Pidió 10 preguntas/.test(diez.fallas[0].que), 'cuenta las preguntas que pidió', diez.fallas);
    const peor = k => { const m = OTRA(M.mesita); for (let i = 0; i < k; i++) m.piezas.push({ ...OTRA(m.piezas[0]), id: 'z' + i, nombre: 'Suelta ' + i, junto_a: null, mover: { x: 9000 + i * 900, y: 9000, z: 0 } }); return m; }; r = await R1('modelo', 'una mesita', ...Array.from({ length: 25 }, (_, i) => peor(28 - i))); nota(r.gastadas === 20 && r.uso.vueltas === 20 && r.fallas.length > 0, 'mejorando de a poquito, nunca pasa de 20 vueltas', [r.gastadas, r.fallas.length]);
    {   // cuánto se le deja escribir, según el cupo por minuto de la cuenta
        const cabe = o => o.maxTokens + Math.ceil((o.mensajes.map(m => m.content).join('').length + JSON.stringify(o.esquema.forma).length) / 3.35), antes = llm.cupoMinuto;
        llm.cupoMinuto = () => 8000; guion = ['nada', M.mesita]; await H.hacer({ clase: 'modelo', pedido: 'una mesita' }); const [a, b] = vistos.slice(-2);
        nota(cabe(a) <= 8000 && a.maxTokens > 5000 && a.esfuerzo === 'medium' && b.esfuerzo === 'low', 'con el cupo gratis de Groq un modelo cabe en un minuto, y si se cortó, piensa menos y escribe más', [a.maxTokens, cabe(a), b.esfuerzo]);
        llm.cupoMinuto = () => 250000; guion = [M.mesita]; await H.hacer({ clase: 'modelo', pedido: 'una mesita' }); nota(vistos.at(-1).maxTokens === 8000, 'con pago por uso vuelve al tope completo'); llm.cupoMinuto = antes;
    }
    guion = Array(9).fill(peor(5)).map((x, i) => peor(9 - i)); llm.completar = (f0 => async o => { const y = await f0(o); return y && { ...y, uso: { entrada: 20000, salida: 20000 } }; })(llm.completar); r = await H.hacer({ clase: 'modelo', pedido: 'una mesita' }); nota(r.uso.vueltas === 3 && r.ok, 'para al llegar al gasto de esa creación', r.uso); guion = [];
    p = await crea('jefe', 'excel', 'gastos arriendo 800 mil gimnasio 72 mil', M.x1, M.x1, M.x1, M.x1); nota(/La revisé \d+ ve(z|ces) y algo no me quedó bien: falta el dato «72»/.test(p.voz) && !/perfecto/i.test(p.voz), 'al avisar dice la verdad', p.voz);

    console.log('\nCon el celular apagado: la fila');
    const dejar = async (rep, clase, mas = {}) => { const d = { _id: G.id(), usuario: 'jefe', pedidoId: 'fila-' + G.id(), clase, pedido: 'algo', estado: 'creando', trabajo: { que: 'crear' }, hasta: new Date(Date.now() - 1), intentos: 0, creado: new Date(), cambiado: new Date(), vence: luego, ...mas }; await rep.nueva(d); return d._id; };
    const hasta = async f => { for (let i = 0; i < 300; i++) { const x = await f(); if (x) return x; await new Promise(k => setTimeout(k, 10)); } return null; };
    const rep = G.repoMemoria(), aMedias = await dejar(rep, 'pagina', { intentos: 1, turno: 'del-servidor-que-se-cayo' }), ajena = await dejar(rep, 'pagina', { hasta: new Date(Date.now() + 6e4), turno: 'otro-servidor' }); guion = [M.e1, M.e1]; monta({ NEXA_CREACIONES: '1' }, rep);
    nota(!!await hasta(() => rep.L.get(aMedias).estado === 'lista'), 'si el servidor se reinició a la mitad, al arrancar la termina sin que nadie la pida'); nota(rep.L.get(ajena).estado === 'creando' && guion.length === 1, 'la que tiene otro servidor no se toca');
    guion = []; const sinIA = await dejar(rep, 'pagina'); monta({ NEXA_CREACIONES: '1' }, rep); await hasta(() => rep.L.get(sinIA).intentos === 1 && !rep.L.get(sinIA).turno); let q = rep.L.get(sinIA);
    nota(q.estado === 'creando' && q.hasta - Date.now() > 2e4, 'si la IA no tiene cupo, espera y no la da por perdida', q); q.hasta = new Date(0); guion = [M.e1]; monta({ NEXA_CREACIONES: '1' }, rep); nota(!!await hasta(() => rep.L.get(sinIA).estado === 'lista'), 'y la hace cuando vuelve');
    guion = []; const nunca = await dejar(rep, 'pagina', { intentos: 6 }), cam = await dejar(rep, 'pagina', { intentos: 6, json: M.e1, titulo: 'x', leer: 'x', trabajo: { que: 'cambiar', cambio: 'más corta' } }); monta({ NEXA_CREACIONES: '1' }, rep);
    nota(!!await hasta(() => rep.L.get(nunca).estado === 'fallo') && /Prueba en un rato/.test(rep.L.get(nunca).error), 'después de siete intentos lo dice'); nota(!!await hasta(() => rep.L.get(cam).estado === 'lista') && /La dejé como estaba/.test(rep.L.get(cam).aviso), 'un cambio que no salió deja la de antes');
    const borrada = await dejar(rep, 'pagina'); llm.completar = async () => { await rep.borraTodo('jefe'); return { mensaje: { content: JSON.stringify(M.e1) }, uso: {} }; }; monta({ NEXA_CREACIONES: '1' }, rep); await new Promise(k => setTimeout(k, 80)); nota(!rep.L.has(borrada), 'si la borró mientras se hacía, no reaparece');

    if (process.env.MUESTRAS) { fs.mkdirSync(process.env.MUESTRAS, { recursive: true }); for (const [k, c, j] of [['pagina', 'pagina', M.e1], ['modelo', 'modelo', M.mesita], ['word', 'word', M.w1], ['word2', 'word', M.w2], ['pdf', 'pdf', M.w3], ['cotiza', 'pdf', M.w4], ['excel', 'excel', M.x1], ['excel2', 'excel', M.x3], ['excel3', 'excel', M.x2], ['pres', 'presentacion', M.p1], ['pres4', 'presentacion', M.p4]]) for (const t of ['oscuro', '']) fs.writeFileSync(`${process.env.MUESTRAS}/${k}${t ? '' : '-claro'}.html`, V.html({ clase: c, json: j }, { tema: t, vence: '1 de enero' })); }
    s.close(); console.log(`\n${bien} bien · ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
