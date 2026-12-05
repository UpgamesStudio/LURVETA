/**
 * Lurveta Shield: motor criptográfico (modulos/shield/cripto.js) y su uso en 2FA.
 * Claves de prueba generadas aquí; MongoDB en memoria. Autónomo: `node test/shield.test.js`.
 */
'use strict';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'secreto-de-pruebas-shield';
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1/no-se-usa';
const assert = require('assert');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const shield = require('../modulos/shield/cripto');

const k = () => crypto.randomBytes(32).toString('base64');
const K1 = k(), K2 = k(), H1 = k(), H2 = k();
const base = { NODE_ENV: 'test', SHIELD_KEYS: `k1:${K1}`, SHIELD_HMAC_KEYS: `h1:${H1}` };
const ctx = { proposito: 'totp', coleccion: 'two_factor', doc: 'abc123', campo: 'secret' };
const lanza = (fn, re, msg) => assert.throws(fn, re, msg);

// ── Motor ──────────────────────────────────────────────────────────────
{
    const s = shield.crear(base);
    assert.equal(s.activo, true);
    const a = s.encryptField('JBSWY3DPEHPK3PXP', ctx), b = s.encryptField('JBSWY3DPEHPK3PXP', ctx);
    assert.notEqual(a, b, 'nonce aleatorio: el mismo texto da sobres distintos');
    assert.ok(!a.includes('JBSWY3DP'));
    assert.equal(s.decryptField(a, ctx), 'JBSWY3DPEHPK3PXP');
    const uni = 'ñandú 🚀 \u0000 fin';
    assert.equal(s.decryptField(s.encryptField(uni, ctx), ctx), uni, 'Unicode y NUL intactos');
    assert.equal(s.decryptField(s.encryptField('', ctx), ctx), '', 'texto vacío');

    // Formato documentado: se puede abrir a mano con node:crypto (vector cruzado)
    const [v, kid, n, ct, tag] = a.split('.');
    const d = crypto.createDecipheriv('aes-256-gcm', Buffer.from(K1, 'base64'), Buffer.from(n, 'base64url'));
    d.setAAD(Buffer.from(JSON.stringify([v, kid, 'test', 'totp', 'two_factor', 'abc123', 'secret'])));
    d.setAuthTag(Buffer.from(tag, 'base64url'));
    assert.equal(Buffer.concat([d.update(Buffer.from(ct, 'base64url')), d.final()]).toString(), 'JBSWY3DPEHPK3PXP');
    console.log('  ✓ round trip, sobres aleatorios, Unicode y formato abrible con node:crypto');

    // AAD: otro documento, campo, propósito, colección o entorno no abren el sobre
    for (const otro of [{ doc: 'otro' }, { campo: 'email' }, { proposito: 'cobros' }, { coleccion: 'usuarios' }])
        lanza(() => s.decryptField(a, { ...ctx, ...otro }), /auth|Unsupported state/i, `AAD distinto: ${Object.keys(otro)}`);
    lanza(() => shield.crear({ ...base, SHIELD_ENTORNO: 'staging' }).decryptField(a, ctx), /auth|Unsupported state/i, 'otro entorno');
    lanza(() => s.decryptField(a, { ...ctx, doc: undefined }), /falta doc/);
    lanza(() => s.encryptField('x', { ...ctx, campo: '' }), /falta campo/);

    // Manipular cada parte del sobre falla cerrado
    const partes = a.split('.');
    const voltear = t => { const buf = Buffer.from(t, 'base64url'); buf[0] ^= 1; return buf.toString('base64url'); };
    for (const i of [2, 3, 4]) { const p = partes.slice(); p[i] = voltear(p[i]); lanza(() => s.decryptField(p.join('.'), ctx), /auth|Unsupported state|inválido/i, `parte ${i} alterada`); }
    lanza(() => s.decryptField(['sh2', ...partes.slice(1)].join('.'), ctx), /inválido/, 'versión desconocida');
    lanza(() => s.decryptField([partes[0], 'k9', ...partes.slice(2)].join('.'), ctx), /no disponible/, 'kid inexistente');
    lanza(() => s.decryptField(partes.slice(0, 4).join('.'), ctx), /inválido/, 'sobre truncado');
    lanza(() => s.decryptField([...partes.slice(0, 4), partes[4].slice(0, 10)].join('.'), ctx), /inválido/, 'tag corto');
    lanza(() => s.decryptField('JBSWY3DPEHPK3PXP', ctx), /inválido/, 'texto en claro no se acepta como sobre');
    lanza(() => s.decryptField('sh1.k1.' + 'A'.repeat(70000), ctx), /inválido/, 'sobre gigante');
    lanza(() => shield.crear({ ...base, SHIELD_KEYS: `k1:${K2}` }).decryptField(a, ctx), /auth|Unsupported state/i, 'clave equivocada con el mismo kid');
    console.log('  ✓ AAD ligado a entorno/propósito/colección/documento/campo; manipulación y clave equivocada fallan cerrado');

    // Rotación: se escribe con la activa, se leen las antiguas
    const rot = shield.crear({ ...base, SHIELD_KEYS: `k2:${K2},k1:${K1}`, SHIELD_KEY_ACTIVA: 'k2' });
    assert.equal(rot.decryptField(a, ctx), 'JBSWY3DPEHPK3PXP', 'la clave antigua sigue leyendo');
    assert.equal(rot.necesitaRotar(a), true);
    const nuevo = rot.encryptField('x', ctx);
    assert.equal(nuevo.split('.')[1], 'k2'); assert.equal(rot.necesitaRotar(nuevo), false);
    lanza(() => s.decryptField(nuevo, ctx), /no disponible/, 'quien no tiene k2 no la inventa');
    console.log('  ✓ rotación: escribe con la clave activa y lee las autorizadas');

    // HMAC con clave separada y candidatos durante una rotación
    const h = s.hashRecoveryCode('2fa-respaldo', 'id:ABCD1234');
    assert.match(h, /^h1:[0-9a-f]{64}$/);
    assert.notEqual(h, s.hashRecoveryCode('2fa-respaldo', 'id:ABCD1235'));
    assert.notEqual(h, s.hashRecoveryCode('otro', 'id:ABCD1234'), 'el propósito separa dominios');
    const hr = shield.crear({ ...base, SHIELD_HMAC_KEYS: `h2:${H2},h1:${H1}` });
    assert.ok(hr.lookupCandidatos('2fa-respaldo', 'id:ABCD1234').includes(h));
    console.log('  ✓ HMAC: clave propia, dominios separados, candidatos con la clave antigua');

    // Configuración: errores al arrancar, modo apagado y puerta de producción
    lanza(() => shield.crear({ ...base, SHIELD_KEYS: 'k1:' + crypto.randomBytes(16).toString('base64') }), /32 bytes/);
    lanza(() => shield.crear({ ...base, SHIELD_KEYS: `k1:${K1},k1:${K2}` }), /repite el kid/);
    lanza(() => shield.crear({ ...base, SHIELD_KEYS: `k/1:${K1}` }), /kid inválido/);
    lanza(() => shield.crear({ ...base, SHIELD_KEY_ACTIVA: 'zz' }), /no está en/);
    lanza(() => shield.crear({ ...base, SHIELD_HMAC_KEYS: `h1:${K1}` }), /repite una clave de cifrado/, 'cifrado y HMAC con la misma clave');
    const apagado = shield.crear({ NODE_ENV: 'test' });
    assert.equal(apagado.activo, false); lanza(() => apagado.encryptField('x', ctx), /no configurado/);
    assert.deepEqual(apagado.lookupCandidatos('p', 'v'), []);
    assert.equal(shield.crear({ ...base, NODE_ENV: 'production' }).activo, false, 'producción sin decisión explícita: apagado');
    assert.equal(shield.crear({ ...base, NODE_ENV: 'production', SHIELD_ENV_EN_PRODUCCION: '1' }).activo, true);
    console.log('  ✓ configuración validada; sin claves (o en producción sin permiso explícito) el modo protegido no se activa');
}

// ── 2FA con Shield ─────────────────────────────────────────────────────
(async () => {
    Object.assign(process.env, base);
    shield.reiniciar();
    const tfa = require('../modulos/twoFactor');
    const migrar = require('../scripts/shield/migrar-2fa');
    const mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri('shield'));
    try {
        const T = tfa.TwoFactor;
        // Alta nueva: en la BD no queda la semilla ni los códigos
        const { secret, backupCodes } = await tfa.iniciarSetup('ana', 'ana');
        let doc = await T.findOne({ usuario: 'ana' }).lean();
        assert.ok(doc.secret.startsWith('sh1.k1.'), 'semilla cifrada');
        assert.ok(!JSON.stringify(doc).includes(secret) && !backupCodes.some(c => JSON.stringify(doc).includes(c)), 'sin semilla ni códigos en claro');
        assert.ok(doc.backupCodes.every(b => /^h1:[0-9a-f]{64}$/.test(b.h) && !b.code));
        assert.ok((await tfa.confirmarActivacion('ana', tfa.generarTOTP(secret))).ok);
        assert.equal((await tfa.verificar('ana', tfa.generarTOTP(secret))).usado, true, 'anti-replay intacto');
        const dos = await Promise.all([tfa.verificar('ana', backupCodes[0]), tfa.verificar('ana', backupCodes[0].toLowerCase())]);
        assert.equal(dos.filter(r => r.ok).length, 1, 'código de respaldo HMAC: un solo uso en paralelo');
        assert.equal((await tfa.estado('ana')).backupCodesDisponibles, 9);
        console.log('  ✓ alta nueva: semilla cifrada, respaldo como HMAC, un solo uso y anti-replay');

        // Renombrar (rutas/perfil.js cambia `usuario` en todas las colecciones): el AAD usa el _id
        await T.updateMany({ usuario: 'ana' }, { $set: { usuario: 'ana2' } });
        await T.updateOne({ usuario: 'ana2' }, { $set: { ultimoPaso: 0 } });
        assert.ok((await tfa.verificar('ana2', tfa.generarTOTP(secret, 1))).ok, 'sigue valiendo tras cambiar el nombre');
        const nuevos = await tfa.regenerarBackupCodes('ana2', backupCodes[1]);
        assert.ok(nuevos.ok && nuevos.backupCodes.length === 10);
        assert.ok((await T.findOne({ usuario: 'ana2' }).lean()).backupCodes.every(b => b.h && !b.code));
        assert.ok((await tfa.verificar('ana2', nuevos.backupCodes[3])).ok);
        assert.equal((await tfa.verificar('ana2', backupCodes[2])).ok, false, 'los códigos anteriores dejan de valer');
        console.log('  ✓ cambio de nombre y regeneración de códigos');

        // Registro anterior a Shield (en claro): se sigue leyendo y la migración lo protege sin reemitir nada
        const viejo = tfa.base32Encode(crypto.randomBytes(20));
        await T.collection.insertOne({ usuario: 'leo', secret: viejo, activado: true, backupCodes: [{ code: 'AAAA1111', usado: true }, { code: 'BBBB2222', usado: false }, { code: 'CCCC3333', usado: false }], ultimoPaso: 0, intentosFallidos: 0, updatedAt: new Date() });
        assert.ok((await tfa.verificar('leo', 'cccc3333')).ok, 'código en claro antiguo funciona antes de migrar');
        const seco = await migrar();
        assert.deepEqual([seco.modo, seco.revisados, seco.semillas, seco.codigos, seco.escritos], ['dry-run', 1, 1, 3, 0]);
        assert.equal((await T.findOne({ usuario: 'leo' }).lean()).secret, viejo, 'dry-run no escribe');
        const hecho = await migrar({ aplicar: true });
        assert.deepEqual([hecho.escritos, hecho.conflictos, hecho.errores], [1, 0, 0]);
        doc = await T.findOne({ usuario: 'leo' }).lean();
        assert.ok(doc.secret.startsWith('sh1.') && doc.backupCodes.every(b => b.h && !b.code));
        assert.deepEqual(doc.backupCodes.map(b => b.usado), [true, false, true], 'se conserva qué códigos estaban usados');
        assert.ok((await tfa.verificar('leo', tfa.generarTOTP(viejo))).ok, 'el autenticador existente sigue valiendo');
        assert.ok((await tfa.verificar('leo', 'BBBB2222')).ok, 'código pendiente sigue valiendo');
        assert.equal((await tfa.verificar('leo', 'AAAA1111')).ok, false, 'código ya usado sigue usado');
        assert.equal((await migrar({ aplicar: true })).revisados, 0, 'idempotente: nada pendiente');
        console.log('  ✓ registro antiguo: compatible antes de migrar; migración dry-run/apply conserva semilla y estado de los códigos');

        // CAS: si el registro cambió entre la lectura y la escritura, no se pisa
        const otro = tfa.base32Encode(crypto.randomBytes(20));
        await T.collection.insertOne({ usuario: 'eva', secret: otro, activado: true, backupCodes: [], ultimoPaso: 0, updatedAt: new Date(1) });
        const orig = T.updateOne.bind(T);
        T.updateOne = async (f, u) => { await T.collection.updateOne({ usuario: 'eva' }, { $set: { updatedAt: new Date() } }); T.updateOne = orig; return orig(f, u); };
        const cas = await migrar({ aplicar: true });
        assert.deepEqual([cas.escritos, cas.conflictos], [0, 1]);
        assert.equal((await T.findOne({ usuario: 'eva' }).lean()).secret, otro, 'el conflicto no escribe');
        assert.equal((await migrar({ aplicar: true })).escritos, 1, 'la siguiente pasada lo completa');
        console.log('  ✓ migración con CAS: un cambio concurrente no se sobrescribe y se reanuda');

        // Fallo cerrado: sobre alterado o clave ausente → error, nunca acceso concedido
        await T.updateOne({ usuario: 'leo' }, { $set: { secret: doc.secret.replace(/\.(.)/, (_, c) => '.' + (c === 'A' ? 'B' : 'A')) } });
        await assert.rejects(() => tfa.verificar('leo', tfa.generarTOTP(viejo, 1)), /shield/, 'sobre alterado: lanza');
        Object.assign(process.env, { SHIELD_KEYS: `k2:${K2}` }); shield.reiniciar();
        await assert.rejects(() => tfa.verificar('ana2', tfa.generarTOTP(secret, 1)), /no disponible/, 'clave retirada: lanza');
        delete process.env.SHIELD_KEYS; delete process.env.SHIELD_HMAC_KEYS; shield.reiniciar();
        await assert.rejects(() => migrar({ aplicar: true }), /no está configurado/, 'la migración no corre sin claves');
        const sin = await tfa.iniciarSetup('sol', 'sol');
        assert.equal((await T.findOne({ usuario: 'sol' }).lean()).secret, sin.secret, 'sin Shield se conserva el formato anterior');
        console.log('  ✓ fallo cerrado ante sobre alterado o clave retirada; sin Shield el comportamiento previo no cambia');
        console.log('shield: pruebas OK');
    } finally {
        await mongoose.disconnect(); await mongo.stop();
    }
})().catch(e => { console.error(e); process.exit(1); });
