/**
 * Shield H09: respaldo cifrado y autenticado (modulos/shield/respaldo.js, POST /admin/empresa/respaldo) y su
 * restauración (scripts/shield/respaldo-descifrar.js). Servidor REAL y MongoDB en memoria con datos sintéticos.
 * Autónomo: `node test/shieldRespaldo.test.js`.
 */
'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { MongoClient, ObjectId } = require('mongodb');
const { EJSON } = require('bson');
const R = require('../modulos/shield/respaldo');

const espera = ms => new Promise(r => setTimeout(r, ms));
const ok = m => console.log('  ✓ ' + m);
const FRASE = 'frase sintética de prueba ñ 123';
const cifrarTodo = (texto, trozos = 7) => { const c = R.cifrador(FRASE); const out = [c.cabecera]; const paso = Math.ceil(texto.length / trozos) || 1;
    for (let i = 0; i < texto.length; i += paso) { const b = c.escribir(texto.slice(i, i + paso)); if (b) out.push(b); } out.push(c.terminar()); return Buffer.concat(out); };

(async () => {
    // ── Unidad: ida y vuelta, frase errónea, alteraciones, corte y reordenación ──
    const grande = JSON.stringify({ x: crypto.randomBytes(300 * 1024).toString('base64'), ñ: 'áé 🚀' });   // ~6 bloques
    const sobre = cifrarTodo(grande);
    const asincrono = await R.cifradorAsync(FRASE);
    assert.equal(R.descifrar(Buffer.concat([asincrono.cabecera, asincrono.escribir(grande), asincrono.terminar()]), FRASE).datos.toString('utf8'), grande);
    await assert.rejects(R.cifradorAsync('corta'), e => e.status === 400);
    assert.ok(!sobre.includes(Buffer.from(grande.slice(10, 40))), 'no queda texto en claro');
    assert.equal(R.descifrar(sobre, FRASE).datos.toString('utf8'), grande);
    assert.equal(R.descifrar(cifrarTodo(''), FRASE).datos.length, 0, 'vacío');
    assert.throws(() => R.descifrar(sobre, FRASE + 'x'), /Frase incorrecta/);
    assert.throws(() => R.cifrador('corta'), e => e.status === 400);
    const cab = sobre.indexOf(0x0a, R.MAGIA.length) + 1;
    for (const pos of [cab + 10, Math.floor(sobre.length / 2), sobre.length - 1]) {   // un byte en cualquier bloque
        const m = Buffer.from(sobre); m[pos] ^= 1; assert.throws(() => R.descifrar(m, FRASE));
    }
    const otraCab = Buffer.from(sobre); otraCab[R.MAGIA.length + 3] ^= 1;
    assert.throws(() => R.descifrar(otraCab, FRASE), 'cabecera alterada');
    // Corte en el límite exacto de un bloque (el más difícil: lo que queda es «válido» salvo por la marca final)
    const bloques = []; for (let o = cab; o < sobre.length;) { const n = sobre.readUInt32BE(o); bloques.push(sobre.subarray(o, o + 20 + n)); o += 20 + n; }
    assert.ok(bloques.length >= 3);
    assert.throws(() => R.descifrar(Buffer.concat([sobre.subarray(0, cab), ...bloques.slice(0, -1)]), FRASE), /cortado|alterado/);
    assert.throws(() => R.descifrar(sobre.subarray(0, sobre.length - 5), FRASE), /cortado|alterado/);
    assert.throws(() => R.descifrar(Buffer.concat([sobre.subarray(0, cab), bloques[1], bloques[0], ...bloques.slice(2)]), FRASE), 'bloques reordenados');
    assert.throws(() => R.descifrar(Buffer.concat([sobre, bloques.at(-1)]), FRASE), 'bloque final repetido');
    assert.throws(() => R.descifrar(Buffer.from('{"no":"lrvb"}'), FRASE), /LRVB1/);
    ok(`unidad: ${bloques.length} bloques; frase errónea, byte alterado, cabecera, corte, reorden y repetición → rechazo`);

    // ── Servidor real: respaldo cifrado → descifrado con la herramienta → restaurado en otra base, idéntico ──
    const m = await MongoMemoryServer.create();
    const cli = await MongoClient.connect(m.getUri()); const db = cli.db('upgames');
    const PIN = 'llave-de-prueba-123456';
    const fecha = new Date('2026-01-02T03:04:05.678Z'), id = new ObjectId();
    await db.collection('sinteticos').insertMany([{ _id: id, n: 1.5, entero: 7, f: fecha, txt: 'ñandú', anidado: { a: [1, 'b'] } }, ...Array.from({ length: 300 }, (_, i) => ({ i, relleno: 'x'.repeat(400) }))]);
    const PORT = await require('./puerto').puertoLibre(), A = `http://127.0.0.1:${PORT}`;
    const srv = spawn('node', ['index.js'], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MONGODB_URI: m.getUri('upgames'), JWT_SECRET: crypto.randomBytes(24).toString('hex'),
        PORT: String(PORT), NODE_ENV: 'development', ADMIN_PIN: PIN, GROQ_API_KEY: '', RESEND_API_KEY: '', HTTPS_PROXY: '', HTTP_PROXY: '', RAILWAY_PUBLIC_DOMAIN: '' } });
    let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'h09-'));
    try {
        for (let i = 0; i < 120; i++) { try { if ((await fetch(A + '/salud')).ok) break; } catch (_) {} await espera(250); }
        const tok = (await (await fetch(A + '/admin/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: PIN }) })).json()).adminToken;
        assert.ok(tok, 'login admin');
        const pedir = body => fetch(A + '/admin/empresa/respaldo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-token': tok }, body: JSON.stringify(body) });
        assert.equal((await pedir({ frase: 'corta' })).status, 400, 'frase corta: rechazo sin generar nada');
        const r = await pedir({ frase: FRASE });
        assert.equal(r.status, 200);
        assert.match(r.headers.get('content-disposition'), /\.lrvb"/);
        const archivo = Buffer.from(await r.arrayBuffer());
        assert.ok(archivo.subarray(0, 6).toString() === R.MAGIA && !archivo.includes(Buffer.from('ñandú')) && !archivo.includes(Buffer.from('sinteticos')), 'cifrado: sin nombres ni datos en claro');
        let cfg = null; for (let i = 0; i < 40 && !cfg; i++) { cfg = await db.collection('empresa_config').findOne({ _id: 'respaldo' }); if (!cfg) await espera(100); }   // se anota tras res.end()
        assert.equal(cfg?.cifrado, true);
        assert.ok(!JSON.stringify(cfg).includes(FRASE) && !log.includes(FRASE), 'la frase no se guarda ni se registra');
        assert.equal((await pedir({ frase: FRASE })).status, 429, 'el límite de frecuencia sigue');

        // Restauración con la herramienta (frase por entorno) y comparación exacta tras importar
        // El archivo descargado va por la entrada estándar («-»): la prueba no escribe a disco datos de red
        const herr = (salida, frase, entrada = archivo) => spawnSync('node', [path.join(__dirname, '../scripts/shield/respaldo-descifrar.js'), '-', path.join(tmp, salida)], { input: entrada, env: { ...process.env, RESPALDO_FRASE: frase }, encoding: 'utf8' });
        const malo = herr('malo.json', 'otra frase equivocada');
        assert.notEqual(malo.status, 0); assert.ok(!fs.existsSync(path.join(tmp, 'malo.json')), 'frase errónea: no escribe salida');
        assert.notEqual(herr('corto.json', FRASE, archivo.subarray(0, archivo.length - 30)).status, 0);
        assert.ok(!fs.existsSync(path.join(tmp, 'corto.json')), 'cortado: no escribe salida');
        const bien = herr('r.json', FRASE);
        assert.equal(bien.status, 0, bien.stderr);
        assert.ok(!bien.stderr.includes(FRASE));
        const o = EJSON.parse(fs.readFileSync(path.join(tmp, 'r.json'), 'utf8'), { relaxed: false });
        const destino = cli.db('restaurada');
        await destino.collection('sinteticos').insertMany(o.colecciones.sinteticos);
        const a = await db.collection('sinteticos').find().sort({ _id: 1 }).toArray(), b = await destino.collection('sinteticos').find().sort({ _id: 1 }).toArray();
        assert.equal(EJSON.stringify(b, { relaxed: false }), EJSON.stringify(a, { relaxed: false }), 'restauración idéntica (ObjectId, fechas, decimales)');
        assert.ok(o.colecciones.usuarios !== undefined || Object.keys(o.colecciones).length > 1);
        ok(`servidor: respaldo cifrado (${Math.round(archivo.length / 1024)} KB), frase no guardada; herramienta rechaza frase errónea y corte; restauración idéntica (${b.length} docs)`);
    } finally {
        srv.kill(); await cli.close(); await m.stop(); fs.rmSync(tmp, { recursive: true, force: true });
    }
    console.log('shieldRespaldo: OK');
})().catch(e => { console.error(e); process.exit(1); });
