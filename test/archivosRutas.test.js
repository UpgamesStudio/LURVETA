/**
 * Archivos alojados por HTTP con el servidor REAL (index.js) y MongoDB en memoria: sesión, permisos del panel admin,
 * subidas apagadas por defecto y entrega por GET /descargas/:id. El servidor recibe credenciales de R2 FALSAS y las
 * subidas apagadas: no hay ninguna llamada a Cloudflare (firmar una URL de descarga es un cálculo local).
 * El ciclo completo de subida se prueba en test/archivos.test.js. Autónomo: `node test/archivosRutas.test.js`.
 */
'use strict';
const assert = require('assert');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { spawn } = require('child_process');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { MongoClient, ObjectId } = require('mongodb');

const espera = ms => new Promise(r => setTimeout(r, ms));
const PIN = 'llave-de-prueba-archivos-1', SECRETO = 'SECRETO-R2-DE-PRUEBA-NO-REAL';
(async () => {
    const m = await MongoMemoryReplSet.create({ replSet: { count: 1 } }); const uri = m.getUri('upgames');
    const PORT = await require('./puerto').puertoLibre(), A = `http://127.0.0.1:${PORT}`;
    const srv = spawn('node', ['index.js'], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: crypto.randomBytes(24).toString('hex'), JWT_REFRESH_SECRET: crypto.randomBytes(24).toString('hex'),
        PORT: String(PORT), NODE_ENV: 'development', BUSINESS_EXPERIENCE_ENABLED: '1', ADMIN_PIN: PIN, GROQ_API_KEY: '', RESEND_API_KEY: '', HTTPS_PROXY: '', HTTP_PROXY: '', RAILWAY_PUBLIC_DOMAIN: '',
        R2_ACCOUNT_ID: 'cuenta', R2_ACCESS_KEY_ID: 'CLAVE-ID-PRUEBA', R2_SECRET_ACCESS_KEY: SECRETO, R2_ENDPOINT: 'https://cuenta.r2.cloudflarestorage.com',
        R2_BUCKET_PRODUCTION: 'lurveta-files-production', R2_BUCKET_QUARANTINE: 'lurveta-files-quarantine', R2_BUCKET_STAGING: 'lurveta-files-staging',
        STORAGE_UPLOAD_ENABLED: '', STORAGE_DOWNLOAD_ENABLED: '1', STORAGE_GLOBAL_LIMIT_BYTES: '', STORAGE_PREMIUM_GB: '' } });
    let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
    const cli = await MongoClient.connect(m.getUri());
    try {
        for (let i = 0; i < 80; i++) { try { await fetch(A + '/salud'); break; } catch (_) { await espera(500); } }
        const db = cli.db('upgames'), U = db.collection('usuarios'), J = db.collection('juegos'), F = db.collection('archivos');
        const pass = await bcrypt.hash('clave-de-prueba', 4);
        const base = { password: pass, emailVerificado: true, sesionVer: 0 };
        await U.insertMany([{ usuario: 'ana', email: 'ana@ejemplo.test', ...base }, { usuario: 'beto', email: 'beto@ejemplo.test', ...base }]);
        const entrar = async u => (await (await fetch(A + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: u, password: 'clave-de-prueba' }) })).json()).token;
        const tA = await entrar('ana'), tB = await entrar('beto');
        assert.ok(tA && tB, 'login de prueba');
        const llamar = async (t, metodo, ruta, body) => { const r = await fetch(A + ruta, { method: metodo, headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}) }, body: body && JSON.stringify(body) }); return { s: r.status, d: await r.json().catch(() => ({})), cc: r.headers.get('cache-control') || '' }; };
        for (const t of [tA, tB]) assert.equal((await llamar(t, 'PATCH', '/business/me/experience', { modo: 'business' })).s, 200);
        const wsA = (await llamar(tA, 'GET', '/business/me')).d.workspace.id, wsB = (await llamar(tB, 'GET', '/business/me')).d.workspace.id;
        const arc = `/business/ws/${wsA}/archivos`;

        // El espacio ve su cuota y por qué no puede subir todavía; subir responde 503 sin reservar
        assert.equal((await llamar(null, 'GET', arc)).s, 401);
        let r = await llamar(tA, 'GET', arc);
        assert.equal(r.s, 200); assert.match(r.cc, /no-store/);
        assert.deepEqual([r.d.archivos, r.d.almacenamiento.limiteBytes, r.d.almacenamiento.usadoBytes, r.d.almacenamiento.subidas], [[], 2e9, 0, false]);
        assert.match(r.d.almacenamiento.motivo, /enlace externo/);
        assert.match(r.d.almacenamiento.analisis, /analiza automáticamente el antivirus ClamAV.*Ningún antivirus garantiza/);
        r = await llamar(tA, 'POST', arc, { nombre: 'juego.zip', bytes: 1000 });
        assert.deepEqual([r.s, r.d.code], [503, 'ALMACENAMIENTO_NO_DISPONIBLE']);
        assert.equal(await F.countDocuments({}), 0);
        r = await llamar(tA, 'GET', `/business/ws/${wsA}`);
        assert.ok(['archivos.ver', 'archivos.subir', 'archivos.eliminar'].every(p => r.d.permisos.includes(p)), 'el propietario recibe los permisos de archivos');
        assert.equal(r.d.capacidades.limites.almacenamientoGb, 2, 'el plan base informa su cuota de alojamiento');
        // Otro espacio: ni su lista ni sus archivos
        assert.equal((await llamar(tB, 'GET', arc)).s, 404);
        console.log('  ✓ sesión obligatoria; cuota visible; subidas apagadas por defecto (503 con motivo, sin reservar); espacio ajeno 404');

        // Entrega: publicación con archivo aprobado → URL firmada de R2; en cuarentena o sin archivo → enlace externo
        const pub = extra => ({ usuario: 'ana', title: 'Juego', link: 'https://externo.test/juego.zip', status: 'aprobado', category: 'Juegos', createdAt: new Date(), ...extra });
        const [jAloj, jCuar, jExt] = Object.values((await J.insertMany([pub(), pub(), pub()])).insertedIds);
        const duenoA = (await U.findOne({ usuario: 'ana' }))._id;
        const fila = (juegoId, estado, extra = {}) => ({ _id: 'arc_' + crypto.randomBytes(12).toString('hex'), workspaceId: wsA, creadoPor: duenoA, juegoId: String(juegoId), version: 1, nombre: 'Mi juego v1.zip', bytes: 1234, tipo: 'application/zip',
            estado, cuenta: true, clave: `ws/${wsA}/q/${crypto.randomBytes(16).toString('hex')}`, partes: 1, parteBytes: 16777216, rev: 0, createdAt: new Date(), updatedAt: new Date(), ...extra });
        const aprobado = fila(jAloj, 'aprobado', { vigente: true, claveFinal: `ws/${wsA}/f/${crypto.randomBytes(16).toString('hex')}`, revision: { por: 'mod', fecha: new Date(), metodo: 'manual' } });
        const cuarentena = fila(jCuar, 'cuarentena', { etag: '"x"' });
        await F.insertMany([aprobado, cuarentena]);
        const ir = async id => { const x = await fetch(`${A}/descargas/${id}`, { redirect: 'manual' }); return { s: x.status, loc: x.headers.get('location') || '', cc: x.headers.get('cache-control'), ref: x.headers.get('referrer-policy') }; };
        r = await ir(jAloj);
        const u = new URL(r.loc);
        assert.deepEqual([r.s, r.cc, r.ref, u.host, u.pathname], [302, 'no-store', 'no-referrer', 'cuenta.r2.cloudflarestorage.com', `/lurveta-files-staging/archivos/${aprobado.claveFinal}`]);
        assert.equal(u.searchParams.get('X-Amz-Expires'), '300');
        assert.match(u.searchParams.get('response-content-disposition'), /^attachment; filename="Mi juego v1\.zip"/);
        assert.ok(!r.loc.includes(SECRETO) && !r.loc.includes('production'), 'ni el secreto ni el bucket real');
        assert.equal((await ir(jCuar)).loc, 'https://externo.test/juego.zip', 'un archivo en cuarentena no se entrega');
        assert.equal((await ir(jExt)).loc, 'https://externo.test/juego.zip');
        // Ruta antigua en caché: mismo destino y sin caché (lleva una URL firmada)
        r = await llamar(null, 'POST', '/economia/validar-descarga', { juegoId: String(jAloj) });
        assert.ok(r.d.link.includes(aprobado.claveFinal)); assert.match(r.cc, /no-store/);
        const cuenta = async id => (await J.findOne({ _id: new ObjectId(String(id)) })).descargasEfectivas || 0;
        assert.ok(await cuenta(jAloj) >= 1, 'la descarga alojada también cuenta como apertura');
        console.log('  ✓ /descargas/:id entrega el archivo aprobado con URL firmada de minutos; cuarentena y sin archivo → enlace externo');

        // Panel admin: moderación aprueba/rechaza; ver el estado no expone claves; sin motivo no se rechaza
        assert.equal((await llamar(tA, 'GET', '/admin/business/archivos')).s, 401, 'una sesión de usuario no entra al panel admin');
        const tAdm = (await (await fetch(A + '/admin/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: PIN }) })).json()).adminToken;
        assert.ok(tAdm, 'sesión admin de prueba');
        const adm = async (metodo, ruta, body) => { const x = await fetch(A + ruta, { method: metodo, headers: { 'Content-Type': 'application/json', 'x-admin-token': tAdm }, body: body && JSON.stringify(body) }); return { s: x.status, d: await x.json().catch(() => ({})) }; };
        r = await adm('GET', '/admin/business/archivos/estado');
        assert.deepEqual([r.s, r.d.configurado, r.d.entorno, r.d.subidas, r.d.descargas, r.d.limiteGlobalBytes, r.d.analisis.activo], [200, true, 'staging', false, true, 0, false]);
        assert.ok(!JSON.stringify(r.d).includes(SECRETO) && !JSON.stringify(r.d).includes('CLAVE-ID-PRUEBA'));
        r = await adm('GET', '/admin/business/archivos');
        assert.deepEqual(r.d.archivos.map(x => [x.id, x.estado]), [[cuarentena._id, 'cuarentena']]);
        assert.ok(!JSON.stringify(r.d).includes(cuarentena.clave), 'la cola no expone la clave del objeto');
        assert.equal((await adm('POST', `/admin/business/archivos/${cuarentena._id}/rechazar`, {})).d.code, 'MOTIVO');
        r = await adm('POST', `/admin/business/archivos/${cuarentena._id}/aprobar`, {});
        assert.deepEqual([r.s, r.d.code], [409, 'APROBACION_AUTOMATICA'], 'F3: nada se aprueba a mano; lo decide el antivirus');
        assert.equal((await F.findOne({ _id: cuarentena._id })).estado, 'cuarentena');
        const { permisoRequerido } = require('../rutas/adminPanel');
        assert.deepEqual(permisoRequerido('POST', `/admin/business/archivos/${cuarentena._id}/aprobar`), ['sanciones'], 'aprobar archivos es moderación, no finanzas');
        assert.ok(!permisoRequerido('POST', `/admin/business/archivos/${cuarentena._id}/rechazar`).includes('finanzas'));
        console.log('  ✓ panel admin: estado sin secretos, cola de cuarentena sin claves, rechazo con motivo obligatorio, sin aprobación manual');
        assert.ok(!log.includes(SECRETO), 'el secreto no aparece en el registro del servidor');
        assert.match(log, /\[archivos\] R2 configurado \(staging\) · subidas apagadas · descargas activas · antivirus apagado/);
        console.log('archivosRutas: pruebas OK');
    } catch (e) { console.error(log.slice(-3000)); throw e; }
    finally { srv.kill(); await cli.close(); await m.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
