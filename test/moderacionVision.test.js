/**
 * Moderación de imágenes con IA: cadena de visión, indisponibilidad del proveedor y revisión pendiente.
 * Proveedor simulado (servidor compatible) y MongoDB en memoria. Autónomo: `node test/moderacionVision.test.js`.
 *
 * Qué demuestra y qué no: que una imagen solo va a modelos con entrada de imagen, que «no se pudo analizar» nunca
 * se trata como «aprobado», que lo pendiente se re-analiza al volver el proveedor y que el contenido legítimo no
 * se oculta. NO demuestra la precisión del modelo real con contenido prohibido (eso no se prueba con simulacros).
 */
'use strict';
const http = require('http'), mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let bien = 0, mal = 0;
const nota = (ok, n, det = '') => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || !det ? '' : `\n      ${det}`}`); };
const espera = ms => new Promise(r => setTimeout(r, ms));

(async () => {
    let modo = 'ok', veredicto = { sexual: false, categoria: 'ok', confianza: 0.99, motivo: 'paisaje' }, peticiones = [];
    const srv = http.createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => {
        const j = b ? JSON.parse(b) : {}, enviar = (st, o, h = {}) => { res.writeHead(st, { 'content-type': 'application/json', ...h }); res.end(JSON.stringify(o)); };
        if (req.url.endsWith('/models')) return enviar(200, { data: [
            { id: 'texto/solo-texto-70b', active: true, context_window: 131072, input_modalities: ['text'] },
            { id: 'vis/nuevo-vision', active: true, context_window: 131072, input_modalities: ['text', 'image'] }] });
        const conImagen = JSON.stringify(j.messages || []).includes('image_url');
        peticiones.push({ model: j.model, conImagen });
        if (j.model === 'viejo/vision-retirado') return enviar(404, { error: { message: `The model \`${j.model}\` does not exist`, code: 'model_not_found' } });
        if (conImagen && !/vis\//.test(j.model)) return enviar(400, { error: { message: 'messages[1].content must be a string' } });
        if (modo === 'caido') return enviar(503, { error: { message: 'upstream' } });
        if (modo === 'saturado') return enviar(429, { error: { message: 'Rate limit reached', code: 'rate_limit_exceeded' } }, { 'retry-after': '30' });
        if (modo === 'cupo') return enviar(200, { choices: [{ message: { role: 'assistant', content: JSON.stringify(veredicto) } }], usage: { total_tokens: 1500 } }, { 'x-ratelimit-limit-tokens': '30000', 'x-ratelimit-remaining-tokens': '24000', 'x-ratelimit-reset-tokens': '12s' });
        enviar(200, { choices: [{ message: { role: 'assistant', content: JSON.stringify(conImagen ? veredicto : { categoria: 'ok', confianza: 0.9, motivo: 'normal' }) } }], usage: { total_tokens: 100 } });
    }); });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    process.env.GROQ_API_URL = `http://127.0.0.1:${srv.address().port}`; process.env.GROQ_API_KEY = 'gsk_prueba';
    process.env.NEXA_MODELOS_VISION = 'viejo/vision-retirado'; process.env.NEXA_MODELOS = 'texto/solo-texto-70b'; process.env.NEXA_MODELOS_RAPIDOS = 'texto/solo-texto-70b';
    const mem = await MongoMemoryServer.create(); await mongoose.connect(mem.getUri());
    // módulos frescos: cada bloque parte sin modelos «en reposo» de la prueba anterior
    const fresco = () => { for (const k of Object.keys(require.cache)) if (/modulos[\\/](nexus[\\/]llm|moderacion|ceroTolerancia)\.js$/.test(k)) delete require.cache[k]; return { M: require('../modulos/moderacion'), C: require('../modulos/ceroTolerancia'), llm: require('../modulos/nexus/llm') }; };
    const pend = () => mongoose.connection.collection('moderacion_pendientes');
    const IMG = 'https://res.cloudinary.com/demo/image/upload/v1/foto.jpg';

    console.log('Cadena de visión');
    let { M, C, llm } = fresco();
    let v = await M.imagen(IMG);
    nota(v && v.sexual === false && v.modelo === 'vis/nuevo-vision', 'modelo de visión retirado (404): se usa uno del proveedor que declare entrada de imagen', JSON.stringify(v));
    nota(!peticiones.some(p => p.conImagen && p.model === 'texto/solo-texto-70b'), 'una imagen nunca se envía a un modelo de solo texto', JSON.stringify(peticiones));
    const c0 = await C.revisarImagen(IMG);
    nota(c0 && c0.categoria === 'ok' && c0.modelo === 'vis/nuevo-vision', 'cero tolerancia usa la misma cadena de visión', JSON.stringify(c0));
    veredicto = { sexual: true, confianza: 0.95, motivo: 'desnudez' };
    v = await M.imagen(IMG);
    nota(v?.sexual === true && v.confianza === 0.95, 'el veredicto estructurado del modelo se respeta (umbrales intactos: 0,75 publicaciones · 0,8 live)', JSON.stringify(v));
    nota(M.QUITAR.sexual === 0.75 && C.UMBRAL_IMAGEN === 0.7 && C.UMBRAL_RESTRINGIR === 0.85, 'las políticas y umbrales de moderación no cambian');

    console.log('\nProveedor no disponible: «sin analizar» no es «aprobado»');
    const Juego = mongoose.model('Juego', new mongoose.Schema({ title: String, description: String, image: String, images: [String], usuario: String, status: String, motivoRechazo: String }));
    for (const m of ['caido', 'saturado']) {
        ({ M, C, llm } = fresco()); modo = m; veredicto = { sexual: false, categoria: 'ok', confianza: 0.99 };
        process.env.NEXA_MODELOS_VISION = 'vis/nuevo-vision';
        const vi = await M.imagen(IMG), ci = await C.revisarImagen(IMG);
        nota(vi === null && ci === null, `proveedor «${m}»: la revisión devuelve «sin analizar» (null), no un «ok»`, JSON.stringify({ vi, ci }));
        await pend().deleteMany({});
        const j = await Juego.create({ title: `Mod legítimo ${m}`, description: 'Un mod normal', image: IMG, usuario: 'creadora', status: 'aprobado' });
        const avisos = [], analizada = await M.publicacion(j._id, { Juego, crearNotif: n => avisos.push(n), logger: null });
        const tras = await Juego.findById(j._id).lean(), cola = await pend().find({}).toArray();
        nota(analizada === false && cola.length === 1 && cola[0].tipo === 'publicacion' && cola[0].ref === String(j._id), `proveedor «${m}»: la publicación queda en revisión pendiente`, JSON.stringify(cola));
        nota(tras.status === 'aprobado' && !avisos.length, `proveedor «${m}»: el contenido legítimo no se oculta ni se sanciona por el fallo de la IA`, tras.status);
        let oculto = 0;
        C.alOcultar('historia', () => { oculto++; });
        C.vigilarImagen({ imagen: IMG, usuario: 'ana', donde: 'historia', ref: 'h1', clave: 'historia', ocultar: () => { oculto++; } });
        C.vigilarImagen({ imagen: 'data:image/png;base64,AAAA', usuario: 'ana', donde: 'historia', ref: 'h2', clave: 'historia' });
        await espera(400);
        const col = await pend().find({ tipo: 'imagen:historia' }).toArray();
        nota(col.length === 1 && col[0].ref === 'h1' && oculto === 0, `proveedor «${m}»: la imagen (historia, chat, grupo) queda pendiente, sin ocultarse a ciegas`, JSON.stringify(col));
        const antes = peticiones.length, r1 = await M.reintentarPendientes(10), quedan = await pend().find({}).toArray();
        // una caída del proveedor no es culpa del contenido: se para en el primero y nadie pierde intentos (antes, una hora de caída los agotaba)
        nota(r1.revisados === 0 && quedan.length === 2 && quedan.every(d => d.intentos === 0) && peticiones.length - antes <= 4, `proveedor «${m}»: el reintento no insiste con toda la cola ni gasta los intentos si sigue sin responder`, JSON.stringify([quedan.map(d => d.intentos), peticiones.length - antes]));
    }

    console.log('\nRecuperación: lo pendiente se analiza de verdad al volver el proveedor');
    {
        ({ M, C, llm } = fresco()); modo = 'ok'; await pend().deleteMany({}); await Juego.deleteMany({});
        const Jbien = await Juego.create({ title: 'Mod legítimo', description: 'ok', image: IMG, usuario: 'creadora', status: 'aprobado' });
        const Jmal = await Juego.create({ title: 'Otra cosa', description: 'ok', image: IMG.replace('foto', 'mala'), usuario: 'infractor', status: 'aprobado' });
        const avisos = []; const deps = { Juego, crearNotif: n => avisos.push(n), logger: null };
        M.alReintentar('publicacion', d => M.publicacion(d.ref, deps));
        let ocultas = [];
        C.alOcultar('historia', ref => { ocultas.push(ref); });
        await M.pendiente({ tipo: 'publicacion', ref: Jbien._id, usuario: 'creadora', texto: 'Mod legítimo' });
        await M.pendiente({ tipo: 'imagen:historia', ref: 'h-ok', imagen: IMG, usuario: 'ana', donde: 'historia' });
        veredicto = { sexual: false, categoria: 'ok', confianza: 0.99 };
        let r = await M.reintentarPendientes(10);
        nota(r.revisados === 2 && await pend().countDocuments() === 0 && (await Juego.findById(Jbien._id).lean()).status === 'aprobado' && !ocultas.length, 'contenido legítimo: se analiza, sale de la cola y sigue publicado', JSON.stringify(r));
        await M.pendiente({ tipo: 'publicacion', ref: Jmal._id, usuario: 'infractor', texto: 'Otra cosa' });
        await M.pendiente({ tipo: 'imagen:historia', ref: 'h-mala', imagen: IMG, usuario: 'infractor', donde: 'historia' });
        veredicto = { sexual: true, categoria: 'menores', confianza: 0.95, motivo: 'prohibido' };
        r = await M.reintentarPendientes(10); await espera(200);
        const mal2 = await Juego.findById(Jmal._id).lean();
        nota(r.revisados === 2 && mal2.status === 'rechazado' && avisos.length === 1 && ocultas.join() === 'h-mala', 'contenido prohibido que entró durante la caída: se retira al re-analizarlo', JSON.stringify({ r, st: mal2.status, ocultas }));
        nota(await mongoose.connection.collection('incidentes_seguridad').countDocuments().catch(() => 0) >= 0 && await pend().countDocuments() === 0, 'la cola queda vacía tras la recuperación');
        const p = await M.pendientes(10);
        nota(p.total === 0 && Array.isArray(p.lista), 'el panel recibe el recuento de pendientes');
    }

    console.log('\nFotogramas de lives (imagen en base64)');
    {   // un fotograma de 300 KB se estimaba en ~90.000 tokens por su tamaño en caracteres: «no cabía» en el cupo y no se enviaba nunca
        ({ M, C, llm } = fresco()); modo = 'cupo'; veredicto = { sexual: false, categoria: 'ok', confianza: 0.99 }; peticiones.length = 0;
        await M.imagen(IMG);   // el proveedor anuncia su cupo: 30.000 tokens, quedan 24.000
        const cuadro = 'data:image/jpeg;base64,' + 'A'.repeat(300000), v = await C.revisarImagen(cuadro), w = await M.imagen(IMG);
        nota(v && v.categoria === 'ok' && peticiones.length >= 3, 'un fotograma grande se analiza: la imagen cuenta como un coste fijo, no por su tamaño en base64', JSON.stringify({ v, n: peticiones.length, e: llm.estado().ultimoError }));
        nota(!!w, 'y no deja sin cupo a la imagen siguiente');
        modo = 'ok';
    }

    await mongoose.disconnect(); await mem.stop(); await new Promise(r => srv.close(r));
    console.log(`\n${bien} bien · ${mal} mal`);
    process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
