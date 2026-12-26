/**
 * La app 0.6 (0.6.9 y 0.6.10, la que el dueño usa hoy) contra el servidor de la 0.7: las mismas rutas, con las cabeceras que manda
 * Red.java y los campos que lee su código. No manda canal ni sabe nada de planes. MongoDB en memoria e IA simulada, sin red.
 * Autónomo: `node test/nexaApp06.test.js`, y `DIA_SALIDA=1 node test/nexaApp06.test.js`.
 */
'use strict';
process.env.OWNER_EMAIL = 'dueno@lurveta.test';
// DIA_SALIDA=1: lo mismo con lo que se enciende ese día («Tu uso de Nexa», creaciones y Mercado Pago). Sin eso, todo apagado
const SALIDA = process.env.DIA_SALIDA === '1', ENCIENDE = ['NEXA_BOLSA', 'NEXA_CREACIONES', 'NEXA_CREACIONES_PLANES', 'TIENDA_PSE'];
for (const k of ['NEXA_PUBLICA', 'NEXA_MANOS_TODOS', 'NEXA_CASA', 'NEXA_STREAM', ...ENCIENDE]) delete process.env[k];
if (SALIDA) for (const k of ENCIENDE) process.env[k] = '1';
const express = require('express'), mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const llm = require('../modulos/nexus/llm'), cerebro = require('../modulos/nexus/cerebro'), V = require('../modulos/nexus/versionApp');
let bien = 0, mal = 0;
const nota = (ok, t, det) => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${t}${ok || det === undefined ? '' : `\n      ${JSON.stringify(det)}`}`); };
const JPG = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from('ffd8ffe0', 'hex'), Buffer.alloc(2000, 7)]).toString('base64');

(async () => {
    const m = await MongoMemoryServer.create(); await mongoose.connect(m.getUri('nexaapp06'));
    const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, email: String, iaCreditos: Number, iaUso: Object, iaReservas: { type: Array, select: false } }, { strict: false }));
    await Usuario.create([{ usuario: 'jhonatan', email: 'dueno@lurveta.test' }, { usuario: 'otra', email: 'otra@x.test' }]);
    const app = express(); app.use(express.json({ limit: '5mb' }));
    const verificarToken = (q, s, n) => { const u = /^Bearer (\w+)$/.exec(q.get('authorization') || '')?.[1]; if (!u) return s.status(401).json({ error: 'sesión' }); q.usuario = u; n(); };
    const errores = [], logger = { info() {}, warn() {}, error: x => errores.push(x) };
    const repo = V.repoMemoria(), versionApp = V.crear({ repo, almacen: () => ({ urlDescarga: async k => 'https://cuenta.r2.cloudflarestorage.com/' + k }), logger, env: process.env });
    // Como en index.js: el bloqueo de versiones viejas y después las rutas
    app.use(V.RUTAS_APP, versionApp.exigir);
    const deps = { verificarToken, usuarioOpcional: q => /^Bearer (\w+)$/.exec(q.get('authorization') || '')?.[1], Juego: null, Usuario, logger };
    require('../rutas/nexus').registrar(app, deps); require('../rutas/nexusManos').registrar(app, { verificarToken, Usuario, logger, versionApp });
    const casa = require('../rutas/casa').registrar(app, { verificarToken, Usuario, logger }), crea = require('../rutas/creaciones').registrar(app, { verificarToken, Usuario, logger, mongoose });
    const s = await new Promise(ok => { const x = app.listen(0, '127.0.0.1', () => ok(x)); }), B = `http://127.0.0.1:${s.address().port}`;
    const pide = async (met, ruta, cuerpo, { u = 'jhonatan', version = '15' } = {}) => {
        const r = await fetch(B + ruta, { method: met, headers: { Accept: 'application/json', 'User-Agent': 'NexaAndroid', 'X-Nexa-Version': version, Authorization: `Bearer ${u}`, 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
        return { c: r.status, b: await r.json().catch(() => null) };
    };
    let dice = null; const vistos = [];
    llm.disponible = () => true; llm.completar = async o => { vistos.push(o); return dice === null ? null : { modelo: 'x', uso: { entrada: 10, salida: 5 }, mensaje: { content: typeof dice === 'string' ? dice : JSON.stringify(dice) } }; };
    const usados = async () => (await Usuario.findOne({ usuario: 'jhonatan' }).lean()).iaUso?.usados || 0;

    console.log(`\nLa app 0.6 con el servidor de la 0.7${SALIDA ? ', como el día de la salida' : ''}`);
    await repo.guardarVersion({ codigo: 15, nombre: '0.6.9', sha256: 'a'.repeat(64), bytes: 9000, cambios: 'x', clave: 'nexa-app/nexa-15' });
    await repo.canal('publica').guardarVersion({ codigo: 20, nombre: '0.7.0', sha256: 'b'.repeat(64), bytes: 9000, clave: 'nexa-app/publica/nexa-20' });
    let r = await pide('GET', '/nexus/app/version'); nota(r.c === 200 && r.b.ok && r.b.version.codigo === 15 && r.b.version.nombre === '0.6.9' && r.b.version.sha256.length === 64 && r.b.version.bytes === 9000 && r.b.version.minimo === 0 && r.b.version.cambios === 'x', 'actualizar: ve su canal, no la pública 0.7', r.b);
    r = await pide('GET', '/nexus/app/apk/15'); nota(r.c === 200 && r.b.url.startsWith('https://cuenta.r2.cloudflarestorage.com/'), 'y recibe la dirección para bajarla'); nota((await pide('GET', '/nexus/app/apk/20')).c === 404, 'la APK pública no se cuela en su canal');

    dice = { pasos: [{ tipo: 'brillo', direccion: 'bajar' }] }; r = await pide('POST', '/nexus/plan', { frase: 'bájale el brillo', contexto: {}, acciones: ['brillo', 'app'], version: 3 }); nota(r.c === 200 && r.b.ok && r.b.pasos[0].tipo === 'brillo', 'plan: ok y pasos', r);
    dice = { accion: { tipo: 'tocar', i: 0, nota: 'Abro el chat' } }; r = await pide('POST', '/nexus/manos', { tarea: 'abre el chat de mamá', paso: 0, pantalla: { paquete: 'com.whatsapp', ancho: 1080, alto: 2400, nodos: [{ i: 0, t: 'Mamá', k: 1, r: [0, 0, 10, 10] }] }, historial: [], apps: [] }); nota(r.c === 200 && r.b.accion.tipo === 'tocar' && r.b.accion.i === 0, 'manos: accion.tipo', r);
    dice = { texto: 'Nati, si te parece lo del sábado, avísame.' }; r = await pide('POST', '/nexus/redactar', { dicho: 'dile a nati que si le parece lo del sábado que me avise', trato: 'tu', tipo: 'recado' }); nota(r.c === 200 && r.b.ok && /^Nati/.test(r.b.texto), 'redactar: ok y texto', r);

    dice = 'Es un chat con mamá.'; const antes = await usados();
    r = await pide('POST', '/nexus/pantalla', { imagen: JPG, modo: 'describir', paquete: 'com.whatsapp' }); nota(r.c === 200 && r.b.ok && r.b.texto, 'pantalla: ok y texto, sin mandar canal', r); r = await pide('POST', '/nexus/pantalla', { imagen: JPG, modo: 'preguntar', pregunta: '¿qué es esto?', origen: 'camara', zona: 'America/Bogota' }); nota(r.c === 200 && r.b.texto, 'cámara: igual', r);
    nota(await usados() === antes, 'y ya no gastan sus mensajes'); r = await pide('POST', '/nexus/pantalla', { imagen: JPG, paquete: 'com.nequi.MobileApp' }); nota(r.c === 403 && r.b.code === 'APP_VETADA' && r.b.error, 'los bancos siguen vetados', r);
    dice = null; r = await pide('POST', '/nexus/pantalla', { imagen: JPG }); nota(r.c === 503, 'si la IA no ve, 503: la app sigue con el texto', r);

    r = await pide('POST', '/nexus/ausencia', { encendida: true, hasta: Date.now() + 36e5, canales: { business: true, lurveta: true }, familia: [{ usuario: 'mama', nombre: 'Mamá' }] }); nota(r.c === 200 && r.b.ok && r.b.encendida, '«Contesto por ti»: se enciende sin plan, como hoy', r);
    r = await pide('POST', '/nexus/atender', { canal: 'business', voz: 'clientes', nombre: 'Pedro', conversacion: [{ quien: 'ellos', texto: 'es urgente' }], deNexa: 0 }); nota(r.c === 200 && r.b.ok && r.b.urgente === true && /Jhonatan/.test(r.b.respuesta) && /123/.test(r.b.respuesta) && typeof r.b.fin === 'boolean' && 'motivo' in r.b && 'resumen' in r.b, 'atender: sus textos aprobados y los campos que lee', r);
    r = await pide('GET', '/nexus/ausencia/resumen'); nota(r.c === 200 && Array.isArray(r.b.personas), 'el resumen', r); r = await pide('POST', '/nexus/ausencia', { encendida: false }); nota(r.c === 200 && r.b.ok, 'y se apaga', r);
    r = await pide('POST', '/nexus/atender', { canal: 'business', conversacion: [{ quien: 'ellos', texto: 'hola' }] }); nota(r.c === 409, 'apagado contesta 409, como espera la app', r);

    cerebro.responder = async () => ({ texto: 'Hola. ¿Qué necesitas?', items: [], acciones: [], fuente: 'ia', uso: {} });
    r = await pide('POST', '/nexus/chat', { mensaje: 'hola', contexto: { pestana: 'app' } }); nota(r.c === 200 && r.b.ok && r.b.texto && Array.isArray(r.b.items) && Array.isArray(r.b.acciones) && r.b.cuota.gratisDia === (SALIDA ? 55 : 10), 'chat: texto, items, acciones y cuota.gratisDia', r); nota(await usados() === antes + 1, 'el chat sí cuenta, como siempre');
    await new Promise(k => setTimeout(k, 100)); r = await pide('GET', '/nexus/historial'); nota(r.c === 200 && r.b.historial.map(x => x.rol).join() === 'user,assistant' && r.b.historial[0].texto === 'hola', 'historial: rol y texto', r.b); r = await pide('GET', '/nexus/cuota'); nota(r.c === 200 && r.b.gratisDia === (SALIDA ? 55 : 10), 'cuota', r.b); nota((await pide('DELETE', '/nexus/historial')).c === 200, 'empezar de cero');

    for (const [met, ruta, b] of [['POST', '/nexus/plan', { frase: 'x' }], ['POST', '/nexus/manos', { tarea: 'x' }], ['POST', '/nexus/redactar', { dicho: 'x' }], ['POST', '/nexus/pantalla', { imagen: JPG }], ['POST', '/nexus/ausencia', { encendida: true, canales: { lurveta: true } }], ['POST', '/nexus/atender', {}], ['GET', '/nexus/app/version'], ['GET', '/nexus/app/apk/15']]) { r = await pide(met, ruta, b, { u: 'otra' }); nota(r.c === 403, `otra cuenta no entra a ${ruta}`, r); }
    nota(casa === false && (await pide('GET', '/casa')).c === 404 && (SALIDA ? crea === true : crea === false && (await pide('GET', '/creaciones')).c === 404), SALIDA ? 'los encargos no existen mientras estén apagados' : 'los encargos y las creaciones no existen mientras estén apagados');
    await repo.guardarAjuste({ minimo: 15, historial: [], pendiente: null }); versionApp.olvidar(); r = await pide('POST', '/nexus/plan', { frase: 'x' }, { version: '14' }); nota(r.c === 426 && r.b.code === 'ACTUALIZACION_REQUERIDA', 'el bloqueo de versiones viejas sigue igual', r); nota((await pide('POST', '/nexus/plan', { frase: 'bájale el brillo' })).c !== 426, 'y la suya pasa');
    nota(!errores.length, 'sin errores en el servidor', errores);
    s.close(); await mongoose.disconnect(); await m.stop(); console.log(`\nAPP 0.6 CON EL SERVIDOR 0.7: ${bien} bien · ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
