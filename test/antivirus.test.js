// Cliente de clamd (modulos/antivirus.js) contra un clamd simulado por TCP: protocolo INSTREAM, respuestas y fallos.
// Con CLAMAV_TEST_HOST (p. ej. 127.0.0.1) prueba además contra un clamd real con la firma de prueba EICAR.
'use strict';
const assert = require('assert');
const net = require('net');
const { Readable } = require('stream');
const AV = require('../modulos/antivirus');

let n = 0;
const prueba = async (nombre, f) => { await f(); n++; console.log('  ✓', nombre); };

/** clamd falso: lee el comando y los trozos [uint32 BE][datos] hasta el de longitud 0, y responde con `responder(bytes)`. */
function falso(responder) {
    const recibido = [];
    const srv = net.createServer(s => {
        let buf = Buffer.alloc(0), cmd = null, total = 0, trozos = 0;
        s.on('data', d => {
            buf = Buffer.concat([buf, d]);
            if (!cmd) { const i = buf.indexOf(0); if (i < 0) return; cmd = buf.subarray(0, i).toString(); buf = buf.subarray(i + 1); }
            if (cmd === 'zPING') return s.end('PONG\0');
            if (cmd === 'zVERSION') return s.end('ClamAV 9.9.9/1/hoy\0');
            if (cmd === 'zMUDO') return;
            while (buf.length >= 4) {
                const largo = buf.readUInt32BE(0);
                if (largo === 0) { recibido.push({ total, trozos }); const r = responder(total); return r === null ? undefined : s.end(r + '\0'); }
                if (buf.length < 4 + largo) return;
                assert.ok(largo <= AV.TROZO, 'ningún trozo supera TROZO');
                total += largo; trozos++; buf = buf.subarray(4 + largo);
            }
        });
        s.on('error', () => {});
    });
    return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok({ srv, recibido, op: { host: '127.0.0.1', puerto: srv.address().port, inactividadMs: 5000 } })));
}

(async () => {
    console.log('Antivirus · cliente clamd');
    await prueba('config: solo activo con STORAGE_SCAN_ENABLED=1, proveedor clamav y host válido', async () => {
        const base = { STORAGE_SCAN_ENABLED: '1', STORAGE_SCAN_PROVIDER: 'clamav', CLAMAV_HOST: 'clamav.railway.internal' };
        assert.deepStrictEqual([AV.config(base).activo, AV.config(base).puerto, AV.config(base).inactividadMs], [true, 3310, 360e3]);
        for (const extra of [{ STORAGE_SCAN_ENABLED: '' }, { STORAGE_SCAN_ENABLED: 'true' }, { STORAGE_SCAN_PROVIDER: 'otro' }, { CLAMAV_HOST: '' }, { CLAMAV_HOST: 'http://x' }, { CLAMAV_PORT: '70000' }])
            assert.strictEqual(AV.config({ ...base, ...extra }).activo, false, JSON.stringify(extra));
        assert.strictEqual(AV.config({ ...base, CLAMAV_TIMEOUT_MS: '1' }).inactividadMs, 5e3);
    });
    await prueba('respuestas: OK = limpio, FOUND = infectado con firma, ERROR = error; lo demás lanza', async () => {
        assert.deepStrictEqual(AV.leerRespuesta('stream: OK'), { resultado: 'limpio' });
        assert.deepStrictEqual(AV.leerRespuesta('stream: Eicar-Test-Signature FOUND'), { resultado: 'infectado', firma: 'Eicar-Test-Signature' });
        assert.deepStrictEqual(AV.leerRespuesta('stream: Heuristics.Encrypted.Zip FOUND'), { resultado: 'infectado', firma: 'Heuristics.Encrypted.Zip' });
        assert.deepStrictEqual(AV.leerRespuesta('INSTREAM size limit exceeded. ERROR'), { resultado: 'error', detalle: 'INSTREAM size limit exceeded. ERROR' });
        for (const r of ['', 'stream: ok', 'UNKNOWN COMMAND']) assert.throws(() => AV.leerRespuesta(r), e => e.code === 'CLAMAV_RESPUESTA');
    });
    await prueba('INSTREAM: envía todo el contenido en trozos de 64 KiB como máximo y termina con el trozo vacío', async () => {
        const { srv, recibido, op } = await falso(() => 'stream: OK');
        const tam = 3 * AV.TROZO + 123;
        const r = await AV.escanear(Readable.from([Buffer.alloc(100), Buffer.alloc(tam - 100)]), op);
        assert.deepStrictEqual([r.resultado, r.bytes, recibido[0].total], ['limpio', tam, tam]);
        assert.ok(recibido[0].trozos >= 4);
        assert.strictEqual((await AV.escanear(Readable.from([]), op)).resultado, 'limpio', 'un archivo vacío también se analiza');
        assert.strictEqual(await AV.ping(op), true);
        assert.strictEqual(await AV.version(op), 'ClamAV 9.9.9/1/hoy');
        srv.close();
    });
    await prueba('detección y error de clamd llegan tal cual', async () => {
        const { srv, op } = await falso(t => t > 10 ? 'stream: Win.Test FOUND' : 'INSTREAM size limit exceeded. ERROR');
        assert.deepStrictEqual(await AV.escanear(Readable.from([Buffer.alloc(11)]), op), { resultado: 'infectado', firma: 'Win.Test', bytes: 11 });
        assert.strictEqual((await AV.escanear(Readable.from([Buffer.alloc(5)]), op)).resultado, 'error');
        srv.close();
    });
    await prueba('fallos de infraestructura lanzan (se reintentan): sin servicio, sin respuesta a tiempo, cierre sin respuesta', async () => {
        const { srv, op } = await falso(() => null);   // recibe todo y nunca contesta
        await assert.rejects(AV.escanear(Readable.from([Buffer.alloc(10)]), { ...op, inactividadMs: 300 }), e => e.code === 'CLAMAV_TIEMPO');
        srv.close();
        await assert.rejects(AV.escanear(Readable.from([Buffer.alloc(10)]), op), e => e.code === 'CLAMAV_RED');
        const mudo = net.createServer(s => s.end());
        await new Promise(ok => mudo.listen(0, '127.0.0.1', ok));
        await assert.rejects(AV.escanear(Readable.from([Buffer.alloc(10)]), { ...op, puerto: mudo.address().port }), e => e.code === 'CLAMAV_RED');
        mudo.close();
    });
    await prueba('autocomprobación: si ClamAV no detecta un ZIP con contraseña (imagen estándar), no se analiza nada', async () => {
        let detecta = false;
        const { srv, recibido, op } = await falso(() => detecta ? 'stream: Heuristics.Encrypted.Zip FOUND' : 'stream: OK');
        AV._reiniciar();
        await assert.rejects(AV.exigirConfiguracion(op), e => e.code === 'CLAMAV_CONFIG');
        assert.ok(recibido[0].total > 100, 'envía el ZIP de prueba');
        detecta = true;
        await assert.rejects(AV.exigirConfiguracion(op), e => e.code === 'CLAMAV_CONFIG', 'el fallo se recuerda un minuto');
        assert.strictEqual(await AV.comprobar(op, Date.now() + 61e3), true, 'pasado el minuto se vuelve a mirar');
        await AV.exigirConfiguracion(op);
        const n = recibido.length; await AV.exigirConfiguracion(op);
        assert.strictEqual(recibido.length, n, 'con la configuración verificada no repite la prueba en cada archivo');
        AV._reiniciar(); srv.close();
    });
    if (process.env.CLAMAV_TEST_HOST) await prueba('clamd real: EICAR se detecta y un archivo corriente no', async () => {
        const op = { host: process.env.CLAMAV_TEST_HOST, puerto: Number(process.env.CLAMAV_TEST_PORT || 3310), inactividadMs: 30e3 };
        const eicar = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';
        assert.deepStrictEqual((await AV.escanear(Readable.from([Buffer.from(eicar)]), op)).resultado, 'infectado');
        assert.strictEqual((await AV.escanear(Readable.from([Buffer.alloc(300e3, 1)]), op)).resultado, 'limpio');
        assert.match(await AV.version(op), /^ClamAV \d/);
        AV._reiniciar();
        assert.strictEqual(await AV.comprobar(op), process.env.CLAMAV_TEST_ESTANDAR !== '1', 'configuración de infra/clamav: el ZIP cifrado es detección');
    });
    console.log(`\nantivirus: ${n} pruebas OK${process.env.CLAMAV_TEST_HOST ? '' : ' (sin clamd real: CLAMAV_TEST_HOST vacío)'}`);
})().catch(e => { console.error(e); process.exit(1); });
