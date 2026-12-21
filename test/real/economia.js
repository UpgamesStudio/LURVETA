#!/usr/bin/env node
/**
 * Prueba ADVERSARIAL de la economía sin publicidad: la descarga es directa (GET /descargas/:id) y NO es dinero.
 * Intenta, como lo haría un tramposo, usar la descarga como redirección abierta, sacar dinero descargando
 * (también por las rutas antiguas del puente y de los anuncios de blogs), inflar la métrica y falsear vistas.
 * Cada intento debe fallar y el dinero total debe quedar exactamente igual.
 *
 * Dos modos:
 *  · LOCAL (por defecto): levanta el servidor real (index.js) con MongoDB en memoria, crea las cuentas y
 *    publicaciones y además comprueba saldos en la base de datos. Es el que corre en CI.
 *      node test/real/economia.js
 *  · STAGING: ataca un servidor ya desplegado, solo por HTTP (sin acceso a la base). ESCRIBE datos
 *    (cuenta descargas reales en las publicaciones que indiques), así que nunca contra producción:
 *      API=https://staging.ejemplo.app JUEGO_ID=<id aprobado> [JUEGO_ID_2=<otro id>] CONFIRMO_STAGING=si \
 *        node test/real/economia.js
 *    Se niega a correr contra lurveta.com (incluida api.lurveta.com) o upgames.games.
 *
 * Códigos de salida: 0 todo bien · 1 algún ataque funcionó (o algo no cuadra).
 */
'use strict';
const path = require('path');
const REPO = path.join(__dirname, '..', '..');
const API_REMOTA = (process.env.API || '').replace(/\/+$/, '');
const REMOTO = !!API_REMOTA;
const PROHIBIDOS = ['lurveta.com', 'upgames.games'];   // api.lurveta.com entra por lurveta.com

let ok = 0, mal = 0; const fallos = [];
const prueba = (n, c, extra = '') => { c ? ok++ : (mal++, fallos.push(n)); console.log(`${c ? '  ✓' : '  ✗'} ${n}${!c && extra ? ' → ' + extra : ''}`); };
const nota = t => console.log(`  ℹ ${t}`);
const espera = ms => new Promise(r => setTimeout(r, ms));
const hoy = () => new Date().toISOString().slice(0, 10);

(async () => {
    if (REMOTO) {
        const host = new URL(API_REMOTA).hostname;
        if (PROHIBIDOS.some(p => host === p || host.endsWith('.' + p))) { console.error(`✗ Me niego a atacar ${host}: esto escribe datos y solo es para staging.`); process.exit(2); }
        if (process.env.CONFIRMO_STAGING !== 'si') { console.error('✗ Falta CONFIRMO_STAGING=si (esta prueba cuenta descargas reales en el servidor indicado).'); process.exit(2); }
        if (!/^[a-f0-9]{24}$/i.test(process.env.JUEGO_ID || '')) { console.error('✗ Falta JUEGO_ID (id de una publicación aprobada en staging).'); process.exit(2); }
    }

    // ── Preparación ──────────────────────────────────────────────────────────────────────
    let A = API_REMOTA, cerrar = async () => {}, db = null, SECRET = null, J1 = process.env.JUEGO_ID, J2 = process.env.JUEGO_ID_2 || null, jwt = null;
    const PORT = 10078;
    const ids = {};   // entradas del blog (solo modo local)
    if (!REMOTO) {
        const { requerir } = require('./util');
        const { MongoMemoryServer } = requerir('mongodb-memory-server');
        const { spawn } = require('child_process');
        const mongoose = require(REPO + '/node_modules/mongoose'); jwt = require(REPO + '/node_modules/jsonwebtoken'); const bcrypt = require(REPO + '/node_modules/bcryptjs');
        SECRET = 'e2e-secreto-largo-para-pruebas-0123456789abcdef'; A = `http://127.0.0.1:${PORT}`;
        const m = await MongoMemoryServer.create(); const uri = m.getUri('upgames');
        const srv = spawn('node', ['index.js'], { cwd: REPO, env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: SECRET, PORT: String(PORT), NODE_ENV: 'development', GROQ_API_KEY: '', APP_URL: 'https://lurveta.com', HTTPS_PROXY: '', HTTP_PROXY: '', BLOGS_DESCARGA_CPM: '0.50' }, stdio: ['ignore', 'pipe', 'pipe'] });
        let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
        cerrar = async () => { srv.kill(); await mongoose.disconnect().catch(() => {}); await m.stop().catch(() => {}); };
        for (let i = 0; i < 60; i++) { try { await fetch(A + '/blogs/temas'); break; } catch (_) { await espera(500); } }
        await mongoose.connect(uri); db = mongoose.connection.db;
        const hash = await bcrypt.hash('x', 4);
        const mkU = (u, extra = {}) => db.collection('usuarios').insertOne({ usuario: u, email: `${u}@t.test`, password: hash, emailVerificado: true, listaSeguidores: [], seguidos: [], saldo: 0, createdAt: new Date(), ...extra });
        await Promise.all(['autor', 'duenoblog', 'tramposo'].map(u => mkU(u)));
        const mkJ = (title, usuario) => db.collection('juegos').insertOne({ title, usuario, status: 'aprobado', category: 'Mod', image: 'https://res.cloudinary.com/x/image/upload/a.jpg', link: 'https://descarga-secreta.test/archivo.apk', extraData: { nexusProject: true }, description: 'Un mod de prueba', descargasEfectivas: 0, createdAt: new Date() }).then(r => r.insertedId.toString());
        J1 = await mkJ('Mod uno', 'autor'); J2 = await mkJ('Mod dos', 'autor');
        const J3 = await mkJ('Mod del dueño del blog', 'duenoblog'); ids.J3 = J3;
        ids.pendiente = await mkJ('Sin aprobar', 'autor'); await db.collection('juegos').updateOne({ title: 'Sin aprobar' }, { $set: { status: 'pendiente' } });
        ids.video = await mkJ('Un video', 'autor'); await db.collection('juegos').updateOne({ title: 'Un video' }, { $set: { category: 'Video', link: 'https://youtu.be/abc' } });
        const blog = (await db.collection('blogs').insertOne({ usuario: 'duenoblog', direccion: 'dueno-blog', titulo: 'Blog', tema: 'neon', visibilidad: 'publico', estado: 'activo', createdAt: new Date() })).insertedId;
        const ent = (titulo, slug, estado, bloques) => db.collection('entradas').insertOne({ blog, usuario: 'duenoblog', tipo: 'entrada', titulo, slug, estado, publicadaEn: new Date(), bloques, etiquetas: [], etiquetasSlug: [], createdAt: new Date() }).then(r => r.insertedId.toString());
        ids.blog = String(blog);
        ids.buena = await ent('Reseña', 'resena', 'publicada', [{ tipo: 'descarga', id: J1 }]);
        ids.borrador = await ent('Borrador', 'borrador', 'borrador', [{ tipo: 'descarga', id: J1 }]);
        ids.otroJuego = await ent('Otro juego', 'otro', 'publicada', [{ tipo: 'descarga', id: J2 }]);
        ids.soloTarjeta = await ent('Solo tarjeta', 'tarjeta', 'publicada', [{ tipo: 'juego', id: J1 }]);
        ids.propio = await ent('Mi propio juego', 'propio', 'publicada', [{ tipo: 'descarga', id: J3 }]);
        // Autor nuevo + juego + entrada del blog por escenario: el antifraude marca al autor que recibe muchas descargas
        // seguidas y entonces (con razón) no se paga a nadie; cada escenario necesita un autor limpio.
        let nAutor = 0;
        ids.nuevoEscenario = async (variante = 'buena') => {
            const u = `autor${++nAutor}`; await mkU(u); const j = await mkJ('Mod ' + u, u), otro = J2;
            const bloques = { buena: [{ tipo: 'descarga', id: j }], borrador: [{ tipo: 'descarga', id: j }], otroJuego: [{ tipo: 'descarga', id: otro }], tarjeta: [{ tipo: 'juego', id: j }] }[variante];
            return { juego: j, via: await ent('Reseña ' + u, 'r-' + u, variante === 'borrador' ? 'borrador' : 'publicada', bloques) };
        };
    }
    const tok = u => jwt.sign({ usuario: u, email: `${u}@t.test`, sv: 0 }, SECRET, { expiresIn: '1h' });
    let ipN = 10; const ipNueva = () => `203.0.113.${ipN++}`;   // documentación TEST-NET-3: nunca es una IP real
    // XFF simula al proxy de Railway: req.ip es la ENTRADA MÁS A LA DERECHA (TRUST_PROXY_HOPS=1)
    const post = async (ruta, body, ip, extraXff = '') => {
        const r = await fetch(A + ruta, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': extraXff ? `${extraXff}, ${ip}` : ip }, body: JSON.stringify(body) });
        const t = await r.text(); let d; try { d = JSON.parse(t); } catch (_) { d = { raw: t }; } return { s: r.status, d, txt: t };
    };
    const get = async (ruta, ip, extraXff = '') => {
        const r = await fetch(A + ruta, { redirect: 'manual', headers: { 'X-Forwarded-For': extraXff ? `${extraXff}, ${ip}` : ip } });
        return { s: r.status, loc: r.headers.get('location'), h: r.headers, txt: r.status === 302 ? '' : await r.text() };
    };
    // Todo el dinero que podría haber creado una descarga: saldo + publicidad apuntada como pendiente
    const dinero = async () => db ? (await db.collection('usuarios').find({}).toArray()).reduce((n, u) => n + (u.saldo || 0) + (u.saldoRetenido || 0), 0)
        + (await db.collection('publicidad_pendiente').find({}).toArray()).reduce((n, x) => n + (x.usd || 0), 0) : 0;
    const efectivas = async j => db ? (await db.collection('juegos').findOne({ _id: new (require(REPO + '/node_modules/mongoose').Types.ObjectId)(j) })).descargasEfectivas || 0 : null;
    const cerca = (a, b) => Math.abs(a - b) < 1e-9;
    console.log(`Economía adversarial (sin publicidad) · ${REMOTO ? 'STAGING ' + A : 'local (servidor real + MongoDB en memoria)'}`);
    const dinero0 = await dinero();

    // ── 1. Descarga directa: sin espera, sin ticket, sin página intermedia ────────────────
    console.log('\n1. Descarga directa');
    let ip = ipNueva();
    let r = await get(`/descargas/${J1}`, ip);
    prueba('GET /descargas/:id → 302 inmediato al enlace guardado', r.s === 302 && /^https?:/.test(r.loc || '') && (REMOTO || r.loc === 'https://descarga-secreta.test/archivo.apk'), `${r.s} ${r.loc}`);
    prueba('la respuesta no se cachea ni filtra el origen al destino', r.h.get('cache-control') === 'no-store' && r.h.get('referrer-policy') === 'no-referrer', `${r.h.get('cache-control')} · ${r.h.get('referrer-policy')}`);
    const r1b = await get(`/descargas/${J1}?url=https://malo.test/&link=https://malo.test/&next=//malo.test&media=x&title=y`, ipNueva());
    prueba('parámetros manipulados no cambian el destino (no es una redirección abierta)', r1b.s === 302 && r1b.loc === r.loc, `${r1b.s} ${r1b.loc}`);
    for (const [n, id] of [['id con formato inválido', 'no-es-un-id'], ['id inexistente', '0'.repeat(24)], ['inyección en la ruta', encodeURIComponent('"><script>alert(1)</script>')], ...(ids.pendiente ? [['publicación sin aprobar', ids.pendiente], ['video (su enlace es el propio video)', ids.video]] : [])]) {
        const x = await get(`/descargas/${id}`, ipNueva());
        prueba(`${n} → 404 con salida al catálogo, sin redirigir ni reflejar la entrada`, x.s === 404 && !x.loc && !/<script|alert\(/i.test(x.txt) && (!/^[a-f0-9]{24}$/.test(id) || (/no está disponible/.test(x.txt) && /Volver al catálogo/.test(x.txt))), `${x.s} ${x.txt.slice(0, 80)}`);
    }

    // ── 2. Descargar no crea dinero para nadie ─────────────────────────────────────────────
    console.log('\n2. Descargar no es dinero');
    for (let i = 0; i < 12; i++) await get(`/descargas/${J1}`, ipNueva());
    if (db) {
        prueba('12 descargas desde 12 redes: ni saldo, ni retención, ni publicidad pendiente para nadie', cerca(await dinero(), dinero0), `Δ=${(await dinero()) - dinero0}`);
        prueba('no se creó ninguna transacción ni apunte publicitario', (await db.collection('publicidad_pendiente').countDocuments({})) === 0 && (await db.collection('livetxes').countDocuments({}).catch(() => 0)) === 0);
    }

    // ── 3. La métrica no se infla ──────────────────────────────────────────────────────────
    console.log('\n3. Métrica de aperturas');
    ip = ipNueva(); const e0 = await efectivas(J2 || J1), JM = J2 || J1;
    for (let i = 0; i < 5; i++) await get(`/descargas/${JM}`, ip);
    await get(`/descargas/${JM}`, ip, '8.8.8.8, 1.2.3.4');   // falsear X-Forwarded-For por la izquierda no da otra IP
    if (db) prueba('la misma red repitiendo 6 veces cuenta como máximo 2 aperturas ese día', (await efectivas(JM)) - e0 === 2, String((await efectivas(JM)) - e0));
    nota('una apertura es un clic autorizado en «Descargar»: no prueba que el archivo se descargó. Rotar IPs reales sigue contando (es solo una estadística, ya no paga)');

    // ── 4. Compatibilidad con la página puente antigua (en caché) ─────────────────────────
    console.log('\n4. Rutas antiguas del puente');
    ip = ipNueva();
    r = await post('/economia/ticket', { juegoId: J1, via: 'c'.repeat(24) }, ip);
    prueba('POST /economia/ticket → ticket vacío y espera 0 (ya no hay temporizador)', r.s === 200 && r.d.ticket === '' && r.d.esperaMs === 0, r.txt.slice(0, 120));
    const d4 = await dinero();
    r = await post('/economia/validar-descarga', { juegoId: J1, ticket: 'lo-que-sea', tieneAdBlocker: false, via: 'c'.repeat(24), anuncios: { social: 'renderizado' } }, ip);
    prueba('POST /economia/validar-descarga → enlace directo, sin acortador', r.s === 200 && /^https?:/.test(r.d.link || '') && r.d.acortador === false, r.txt.slice(0, 160));
    if (db) prueba('declarar anuncios «vistos» o venir de un blog no paga nada', cerca(await dinero(), d4), `Δ=${(await dinero()) - d4}`);
    r = await post('/economia/validar-descarga', { juegoId: { $ne: null } }, ip);
    prueba('inyección NoSQL en juegoId → 400', r.s === 400, `${r.s}`);

    // ── 5. Blogs sin publicidad ────────────────────────────────────────────────────────────
    if (!REMOTO) {
        console.log('\n5. Blogs sin publicidad');
        await db.collection('blogs').updateOne({ direccion: 'dueno-blog' }, { $set: { monetizar: true } });   // monetización antigua activada
        const pag = await (await fetch(`${A}/b/dueno-blog/e/resena`)).text();
        prueba('la entrada con bloque «Descarga» enlaza a /descargas/<id>, sin página puente', pag.includes(`/descargas/${J1}"`) && !/puente\.html/.test(pag), (pag.match(/<a class="d-boton"[^>]*>/) || [pag.match(/<title>.*?<\/title>/)?.[0]])[0]);
        prueba('la página del blog no lleva marco de anuncios aunque tuviera la monetización activada', !/_anuncio|<iframe[^>]*title="Publicidad"/.test(pag));
        const d5 = await dinero();
        const marco = await fetch(`${A}/b/dueno-blog/_anuncio`), aviso = await fetch(`${A}/b/dueno-blog/_av?t=abc.def`);
        prueba('el marco de anuncios antiguo responde 410 y el aviso de «anuncio visto» ya no paga', marco.status === 410 && aviso.status === 200 && cerca(await dinero(), d5), `${marco.status} ${aviso.status}`);
        const bl = await db.collection('blogs').findOne({ direccion: 'dueno-blog' });
        prueba('el blog no acumula anuncios ni ingresos nuevos', !(bl.anunciosVistos > 0) && !(bl.ingresos > 0) && !(bl.descargasGeneradas > 0), JSON.stringify([bl.anunciosVistos, bl.ingresos, bl.descargasGeneradas]));
    }

    // ── 6. Vistas falsas ───────────────────────────────────────────────────────────────────
    console.log('\n6. Vistas');
    ip = ipNueva();
    const v1 = await post(`/items/${J1}/vista`, {}, ip), v2 = await post(`/items/${J1}/vista`, {}, ip), v3 = await post(`/items/${J1}/vista`, {}, ip, '5.5.5.5');
    prueba('la 1.ª vista de una IP cuenta', v1.d.contada === true, v1.txt);
    prueba('la 2.ª vista el mismo día no cuenta', v2.d.contada === false, v2.txt);
    prueba('falsear X-Forwarded-For por la izquierda no da otra vista', v3.d.contada === false, v3.txt);
    prueba('una vista a un id inexistente no revienta', (await post(`/items/${'0'.repeat(24)}/vista`, {}, ip)).d.contada === false);

    // ── 7. El enlace no se filtra por los listados públicos ───────────────────────────────
    console.log('\n7. Enlace de descarga');
    const lista = await (await fetch(A + '/items?limit=50')).text(), ficha = await (await fetch(`${A}/items/${J1}`)).text();
    prueba('GET /items no trae enlaces de descarga', !/descarga-secreta/.test(lista) && !/"link"\s*:\s*"https?:/i.test(lista), lista.slice(0, 120));
    prueba('GET /items/:id no trae el enlace (solo lo entrega GET /descargas/:id)', !/descarga-secreta/.test(ficha) && !/"link"\s*:\s*"https?:/i.test(ficha), ficha.slice(0, 120));

    // ── 8. Cierre: el dinero total no cambió ───────────────────────────────────────────────
    if (db) {
        console.log('\n8. Cierre contable');
        prueba('tras todos los intentos, el dinero total del sistema es el mismo que al empezar', cerca(await dinero(), dinero0), `Δ=${(await dinero()) - dinero0}`);
        const todos = await db.collection('usuarios').find({}).toArray();
        prueba('ningún saldo quedó negativo o NaN', todos.every(u => Number.isFinite(u.saldo || 0) && (u.saldo || 0) >= 0), JSON.stringify(todos.map(u => [u.usuario, u.saldo])));

        // ── 9. Retención: un abono en revisión (liberarEn null, antifraude) no tapa la próxima fecha ──
        console.log('\n9. Retención');
        await db.collection('usuarios').insertOne({ usuario: 'retenedor', email: 'retenedor@t.test', emailVerificado: true, saldo: 0, saldoRetenido: 3, createdAt: new Date() });
        const fecha = new Date(Date.now() + 3 * 864e5);
        await db.collection('live_transacciones').insertMany([
            { ref: 'prueba-ret-1', destinatario: 'retenedor', estado: 'retenida', liberarEn: null, creadorUsd: 2, tipo: 'regalo', regaloId: 'apoyo' },
            { ref: 'prueba-ret-2', destinatario: 'retenedor', estado: 'retenida', liberarEn: fecha, creadorUsd: 1, tipo: 'regalo', regaloId: 'rosa' }]);
        const ms = await (await fetch(A + '/economia/mi-saldo', { headers: { Authorization: 'Bearer ' + tok('retenedor') } })).json();
        prueba('la próxima liberación es la primera con fecha, no la que está en revisión', new Date(ms.retencion?.proxima).getTime() === fecha.getTime() && ms.retencion.proximaUC === 50, JSON.stringify(ms.retencion));
        prueba('lo que está en revisión se informa aparte', ms.retencion?.enRevisionUC === 100 && ms.retencion.maduracionDias === 0, JSON.stringify(ms.retencion));
    }

    await cerrar();
    console.log(`\n${ok} pruebas OK, ${mal} con fallo`);
    if (mal) { console.error('\nATAQUES QUE FUNCIONARON / COSAS QUE NO CUADRAN:\n - ' + fallos.join('\n - ')); process.exit(1); }
    process.exit(0);
})().catch(e => { console.error('Error en la prueba:', e); process.exit(1); });
