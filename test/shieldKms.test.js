/**
 * Shield: abstracción de KMS y cifrado de sobre (modulos/shield/kms.js + cripto.js).
 * Sin red ni servicios externos: usa el proveedor de pruebas en memoria. `node test/shieldKms.test.js`
 */
'use strict';
const assert = require('assert');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const path = require('path');
const shield = require('../modulos/shield/cripto');
const kms = require('../modulos/shield/kms');
const kmsPrueba = require('./soporte/kmsPrueba');

const ctx = { proposito: 'totp', coleccion: 'two_factor', doc: 'abc123', campo: 'secret' };
const ok = m => console.log('  ✓ ' + m);
const rechaza = async (p, re, m) => assert.rejects(p, re, m);

(async () => {
    const P = kmsPrueba.crear();
    const env = { NODE_ENV: 'test' };

    // 1 · Sobre: la DEK solo existe envuelta; desenvolver → cifrar/descifrar con el mismo formato sh1
    const d1 = await kms.nuevaDek(P, 'd1', env), h1 = await kms.nuevaDek(P, 'h1', env);
    assert.match(d1, /^d1:[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    const envK = { ...env, SHIELD_KMS: 'x', SHIELD_KEYS_ENVUELTAS: d1, SHIELD_HMAC_KEYS_ENVUELTAS: h1 };
    const s = await shield.iniciar(envK, P);
    assert.deepEqual([s.activo, s.proveedor, s.kidActiva], [true, 'kms', 'd1']);
    const sobre = s.encryptField('JBSWY3DPEHPK3PXP', ctx);
    assert.match(sobre, /^sh1\.d1\./, 'mismo formato de sobre; el kid nombra la DEK envuelta');
    assert.equal(s.decryptField(sobre, ctx), 'JBSWY3DPEHPK3PXP');
    assert.equal(shield(), s, 'iniciar deja la instancia del proceso');
    // Otro proceso que desenvuelve las mismas variables abre lo mismo (la DEK es estable; el KMS es la custodia)
    const s2 = shield.crear(env, { llaves: { cifrado: await kms.desenvolver(d1, P, env), hmac: await kms.desenvolver(h1, P, env) } });
    assert.equal(s2.decryptField(sobre, ctx), 'JBSWY3DPEHPK3PXP');
    assert.equal(s2.lookupIndex('codigo', '123'), s.lookupIndex('codigo', '123'));
    shield.reiniciar();
    ok('DEK envueltas: se desenvuelven al iniciar y el contrato y el formato sh1 no cambian');

    // 2 · El blob está ligado a kid y entorno (contexto de cifrado)
    const blob = d1.slice(3);
    await rechaza(kms.desenvolver('otro:' + blob, P, env), /./, 'otro kid no abre el blob');
    await rechaza(kms.desenvolver(d1, P, { ...env, SHIELD_ENTORNO: 'staging' }), /./, 'otro entorno no abre el blob');
    await rechaza(kms.desenvolver(d1, kmsPrueba.crear(), env), /./, 'otra KEK no abre el blob');
    // Se alteran los BYTES (no el texto): cambiar los últimos caracteres base64url puede no cambiar nada,
    // porque el último carácter lleva bits de relleno que el decodificador ignora (fallaba ~1 de cada 160).
    const partes = blob.split('.');
    for (const [i, nombre] of [[0, 'nonce'], [1, 'DEK cifrada'], [2, 'etiqueta']]) {
        for (const pos of [0, -1]) {
            const b = Buffer.from(partes[i], 'base64url'); const j = pos < 0 ? b.length + pos : pos;
            b[j] ^= 0x01;
            const alterada = partes.map((x, k) => k === i ? b.toString('base64url') : x).join('.');
            assert.notEqual(Buffer.from(alterada.split('.')[i], 'base64url').toString('hex'), Buffer.from(partes[i], 'base64url').toString('hex'), 'la alteración cambia bytes reales');
            await rechaza(kms.desenvolver('d1:' + alterada, P, env), /./, `blob alterado (${nombre}, byte ${pos})`);
        }
    }
    const etiquetaCorta = partes.slice(0, 2).concat(Buffer.from(partes[2], 'base64url').subarray(0, 4).toString('base64url')).join('.');
    await rechaza(kms.desenvolver('d1:' + etiquetaCorta, P, env), /./, 'etiqueta GCM truncada');
    await rechaza(kms.desenvolver(`${d1},${d1}`, P, env), /repetido/);
    await rechaza(kms.desenvolver('d1:corto', P, env), /mal formada/);
    ok('fallo cerrado: otro kid, entorno o KEK, blob alterado, repetido o mal formado');

    // 3 · El proveedor de pruebas no se puede usar en producción (tres barreras)
    for (const prod of [{ NODE_ENV: 'production' }, { NODE_ENV: 'test', SHIELD_ENTORNO: 'production' }]) {
        await rechaza(kms.nuevaDek(P, 'd9', prod), /solo para pruebas/);
        await rechaza(kms.desenvolver(d1, P, prod), /solo para pruebas/);
        await rechaza(shield.iniciar({ ...prod, SHIELD_KMS: 'x', SHIELD_KEYS_ENVUELTAS: d1 }, P), /solo para pruebas/);
    }
    const sinDeclarar = { nombre: 'sin-declarar', wrapKey: P.wrapKey.bind(P), unwrapKey: P.unwrapKey.bind(P) };
    await rechaza(kms.desenvolver(d1, sinDeclarar, { NODE_ENV: 'production' }), /solo para pruebas/, 'sin soloPruebas:false explícito no entra en producción');
    for (const v of ['prueba', 'test', 'mock', 'aws', 'gcp']) assert.throws(() => kms.proveedorDeEntorno({ SHIELD_KMS: v }), /no está implementado/, 'ninguna variable selecciona el de pruebas ni simula un KMS real');
    assert.equal(kms.proveedorDeEntorno({}), null);
    const r = spawnSync(process.execPath, ['-e', `require(${JSON.stringify(path.join(__dirname, 'soporte/kmsPrueba.js'))})`], { env: { ...process.env, NODE_ENV: 'production' }, encoding: 'utf8' });
    assert.notEqual(r.status, 0); assert.match(r.stderr, /cargado en producción/);
    ok('proveedor de pruebas imposible en producción: rechazado por kms.js, no seleccionable por variable y no carga');

    // 4 · Con SHIELD_KMS configurado y sin proveedor real: el arranque falla y nada cifra con claves de entorno
    const antes = { ...process.env };
    try {
        process.env.SHIELD_KMS = 'aws';
        assert.throws(() => shield(), /no está implementado/);
        await rechaza(shield.iniciar(), /no está implementado/);
    } finally { process.env = antes; shield.reiniciar(); }
    const k = () => crypto.randomBytes(32).toString('base64');
    // Servidor real con SHIELD_KMS: termina con error antes de escuchar
    const srv = spawnSync(process.execPath, ['index.js'], { cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 30000,
        env: { ...process.env, SHIELD_KMS: 'aws', MONGODB_URI: 'mongodb://127.0.0.1:9/nada', JWT_SECRET: 'k'.repeat(40), PORT: '0', NODE_ENV: 'development', HTTPS_PROXY: '', HTTP_PROXY: '' } });
    assert.equal(srv.status, 1, 'sale con error');
    assert.match(srv.stdout + srv.stderr, /\[shield\] arranque con KMS/);
    assert.doesNotMatch(srv.stdout + srv.stderr, /SERVIDOR CORRIENDO/);
    ok('SHIELD_KMS sin proveedor real: no arranca (fallo cerrado), sin simular un KMS');

    // 5 · Migración gradual entorno → KMS: se leen ambas, se escribe con la activa, kid repetido rechazado
    const viejo = k(), hEnv = k();
    const legado = shield.crear({ NODE_ENV: 'test', SHIELD_KEYS: `e1:${viejo}`, SHIELD_HMAC_KEYS: `he:${hEnv}` });
    const sobreViejo = legado.encryptField('dato antiguo', ctx);
    const mixto = shield.crear({ NODE_ENV: 'test', SHIELD_KEYS: `e1:${viejo}`, SHIELD_HMAC_KEYS: `he:${hEnv}`, SHIELD_KEY_ACTIVA: 'd1' },
        { llaves: { cifrado: await kms.desenvolver(d1, P, env) } });
    assert.equal(mixto.proveedor, 'mixto');
    assert.equal(mixto.decryptField(sobreViejo, ctx), 'dato antiguo');
    assert.ok(mixto.necesitaRotar(sobreViejo));
    const recifrado = mixto.encryptField(mixto.decryptField(sobreViejo, ctx), ctx);
    assert.match(recifrado, /^sh1\.d1\./); assert.ok(!mixto.necesitaRotar(recifrado));
    const envueltasD1 = await kms.desenvolver(d1, P, env);
    assert.throws(() => shield.crear({ NODE_ENV: 'test', SHIELD_KEYS: `d1:${viejo}` }, { llaves: { cifrado: envueltasD1 } }), /repiten el kid d1/);
    ok('migración reversible: claves de entorno y envueltas conviven; recifrado por lotes a la DEK envuelta');

    // 6 · Producción: claves en claro siguen exigiendo la decisión explícita; solo-KMS con un proveedor declarado de producción
    const prodEnv = { NODE_ENV: 'production', SHIELD_KEYS: `e1:${viejo}`, SHIELD_HMAC_KEYS: `he:${hEnv}` };
    assert.equal(shield.crear(prodEnv).activo, false, 'sin SHIELD_ENV_EN_PRODUCCION no se activa (como antes)');
    const declarado = { ...sinDeclarar, nombre: 'declarado', soloPruebas: false };   // simula SOLO el contrato, no un KMS
    const pEnv = { NODE_ENV: 'production' };
    const dP = await kms.nuevaDek(declarado, 'p1', pEnv), hP = await kms.nuevaDek(declarado, 'q1', pEnv);
    const sp = await shield.iniciar({ ...pEnv, SHIELD_KEYS_ENVUELTAS: dP, SHIELD_HMAC_KEYS_ENVUELTAS: hP }, declarado);
    assert.deepEqual([sp.activo, sp.proveedor], [true, 'kms'], 'sin claves en claro no hace falta SHIELD_ENV_EN_PRODUCCION');
    shield.reiniciar();
    ok('producción: claves en claro siguen tras la bandera del propietario; envueltas por un proveedor declarado sí');

    console.log('shieldKms: pruebas OK');
})().catch(e => { console.error(e); process.exit(1); });
