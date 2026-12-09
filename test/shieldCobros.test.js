/**
 * Shield H08: cifrado de los datos de cobro (rutas/cobros.js) y su migración (scripts/shield/migrar-cobros.js).
 * Compatibilidad, corrupción, claves erróneas, fallo cerrado, rotación, interrupción, conflicto y rollback.
 * Claves y datos sintéticos generados aquí; MongoDB en memoria. Autónomo: `node test/shieldCobros.test.js`.
 */
'use strict';
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1/no-se-usa';
const assert = require('assert');
const crypto = require('crypto');
const { MongoClient } = require('mongodb');
const { MongoMemoryServer } = require('mongodb-memory-server');
const shield = require('../modulos/shield/cripto');
const cobros = require('../rutas/cobros');
const migrar = require('../scripts/shield/migrar-cobros');

const k = () => crypto.randomBytes(32).toString('base64');
const K1 = k(), K2 = k(), H1 = k();
const JWT = 'jwt-de-pruebas-h08', CC = 'clave-cobros-de-pruebas';
const ENV0 = { ...process.env };
function entorno(extra) {   // reemplaza las variables relevantes y reinicia la instancia de Shield
    for (const v of ['SHIELD_KEYS', 'SHIELD_HMAC_KEYS', 'SHIELD_KEY_ACTIVA', 'COBROS_CLAVE', 'COBROS_SIN_JWT', 'SHIELD_KMS']) delete process.env[v];
    Object.assign(process.env, { NODE_ENV: 'test', JWT_SECRET: JWT }, extra);
    shield.reiniciar();
}
const SH1 = { SHIELD_KEYS: `k1:${K1}`, SHIELD_HMAC_KEYS: `h1:${H1}` };
const datos = { cuenta: 'sintetico@mp.test', titular: 'Titular Sintético' };
const legadoJwt = o => cobros._legado.cifrarLegado(o, crypto.createHash('sha256').update(`${JWT}:cobros`).digest());
const legadoCc = o => cobros._legado.cifrarLegado(o, crypto.createHash('sha256').update(CC).digest());
const ok = m => console.log('  ✓ ' + m);

(async () => {
    // ── 1 · Compatibilidad: sin Shield se sigue escribiendo y leyendo como antes ──
    entorno({});
    const viejo = cobros.cifrar(datos);
    assert.ok(!viejo.startsWith('sh1.'));
    assert.deepEqual(cobros.descifrar(viejo), datos);
    assert.deepEqual(cobros.descifrar(legadoJwt(datos)), datos);
    entorno({ COBROS_CLAVE: CC });
    assert.deepEqual(cobros.descifrar(cobros.cifrar(datos)), datos);
    assert.deepEqual(cobros.descifrar(legadoJwt(datos)), datos, 'con COBROS_CLAVE nueva, lo cifrado antes con JWT sigue legible');
    delete process.env.JWT_SECRET;   // lo escrito con COBROS_CLAVE no depende de JWT_SECRET
    assert.deepEqual(cobros.descifrar(legadoCc(datos)), datos);
    ok('compatibilidad: formato anterior (JWT y COBROS_CLAVE) se lee; sin Shield se escribe igual que antes');

    // ── 2 · Con Shield: escribe sh1 independiente de JWT_SECRET; sigue leyendo el formato anterior ──
    entorno(SH1);
    const sobre = cobros.cifrar(datos);
    assert.match(sobre, /^sh1\.k1\./);
    assert.ok(!sobre.includes('sintetico'));
    assert.deepEqual(cobros.descifrar(sobre), datos);
    process.env.JWT_SECRET = 'otro-jwt-rotado';
    assert.deepEqual(cobros.descifrar(sobre), datos, 'rotar JWT_SECRET no rompe los datos en sh1');
    assert.equal(cobros.descifrar(legadoJwt(datos)), null, '…y el formato anterior con el JWT viejo ya no abre (por eso se migra)');
    process.env.JWT_SECRET = JWT;
    assert.deepEqual(cobros.descifrar(legadoJwt(datos)), datos);
    ok('con Shield: sobre sh1 ligado a propósito y entorno, no a JWT_SECRET');

    // ── 3 · Corrupción y claves erróneas → null (nunca lanza ni devuelve datos falsos) ──
    const roto = sobre.slice(0, -3) + (sobre.endsWith('AAA') ? 'BBB' : 'AAA');
    for (const t of [roto, legadoJwt(datos).replace(/^./, c => c === 'A' ? 'B' : 'A'), 'basura', '', null, 'a.b.c', 'sh1.k9.x.y.z'])
        assert.equal(cobros.descifrar(t), null);
    { const [iv, tag, ct] = legadoJwt(datos).split('.'); const corta = Buffer.from(tag, 'base64').subarray(0, 4).toString('base64');
      assert.equal(cobros._legado.descifrarLegado([iv, corta, ct].join('.'), crypto.createHash('sha256').update(`${JWT}:cobros`).digest()), null, 'etiqueta GCM truncada a 4 bytes: rechazada'); }
    const otraClave = shield.crear({ NODE_ENV: 'test', SHIELD_KEYS: `k1:${K2}`, SHIELD_HMAC_KEYS: `h1:${H1}` }).encryptField(JSON.stringify(datos), { proposito: 'cobros', coleccion: 'usuarios', doc: 'cobro', campo: 'cifrado' });
    assert.equal(cobros.descifrar(otraClave), null, 'mismo kid, otra clave');
    const otroEntorno = shield.crear({ ...SH1, NODE_ENV: 'test', SHIELD_ENTORNO: 'staging' }).encryptField(JSON.stringify(datos), { proposito: 'cobros', coleccion: 'usuarios', doc: 'cobro', campo: 'cifrado' });
    assert.equal(cobros.descifrar(otroEntorno), null, 'un sobre de otro entorno no se abre');
    const otroProposito = shield().encryptField(JSON.stringify(datos), { proposito: 'totp', coleccion: 'usuarios', doc: 'cobro', campo: 'cifrado' });
    assert.equal(cobros.descifrar(otroProposito), null, 'un sobre de otro propósito no se abre');
    ok('corrupción, clave equivocada, otro entorno u otro propósito → null');

    // ── 4 · Fallo cerrado solo de esta función (COBROS_SIN_JWT=1 sin Shield ni COBROS_CLAVE) ──
    entorno({ COBROS_SIN_JWT: '1' });
    assert.throws(() => cobros.cifrar(datos), e => e.status === 503);
    assert.equal(cobros.descifrar(legadoJwt(datos)), null, 'tampoco se usa la clave derivada de JWT para leer');
    const m = cobros.metodoDe({ paypalEmail: 'pp@pp.test' });
    assert.equal(m.cifrado, '', 'PayPal antiguo: el retiro sigue con paypalEmail, sin lanzar');
    assert.equal(m.tipo, 'paypal');
    entorno({ COBROS_SIN_JWT: '1', COBROS_CLAVE: CC });
    assert.deepEqual(cobros.descifrar(cobros.cifrar(datos)), datos, 'con COBROS_CLAVE funciona sin JWT');
    entorno({ ...SH1, COBROS_SIN_JWT: '1' });
    assert.match(cobros.cifrar(datos), /^sh1\./);
    ok('COBROS_SIN_JWT=1: sin clave propia la función falla cerrada (503) y el resto sigue');

    // ── 5 · Migración sobre MongoDB ──
    const mongo = await MongoMemoryServer.create();
    const cli = await MongoClient.connect(mongo.getUri());
    const db = cli.db('h08');
    try {
        entorno({});
        const N = 12;
        const usuarios = Array.from({ length: N }, (_, i) => ({ usuario: `u${i}`, cobro: { tipo: 'mercadopago', cifrado: i % 2 ? legadoJwt({ ...datos, i }) : cobros.cifrar({ ...datos, i }), resumen: 'MP · x' } }));
        usuarios.push({ usuario: 'pend', solicitudPagoCreacion: { datosCobro: legadoJwt({ ...datos, i: 'p' }) } });
        usuarios.push({ usuario: 'roto', cobro: { cifrado: 'corrupto.no.vale' } }, { usuario: 'vacio', cobro: { cifrado: '' } });
        await db.collection('usuarios').insertMany(usuarios);
        await db.collection('pagos').insertMany(Array.from({ length: 5 }, (_, i) => ({ usuario: `u${i}`, datosCobro: legadoJwt({ ...datos, pago: i }) })));
        const instantanea = async () => JSON.stringify([await db.collection('usuarios').find().sort({ _id: 1 }).toArray(), await db.collection('pagos').find().sort({ _id: 1 }).toArray()]);
        const original = await instantanea();
        const todos = async () => {
            const u = await db.collection('usuarios').find().toArray(), p = await db.collection('pagos').find().toArray();
            return [...u.map(x => x.cobro?.cifrado || x.solicitudPagoCreacion?.datosCobro), ...p.map(x => x.datosCobro)].filter(Boolean);
        };

        entorno(SH1);
        // Dry-run: no escribe nada
        const seco = await migrar(db);
        assert.equal(seco.modo, 'dry-run');
        assert.equal(seco.aConvertir, N + 1 + 5);
        assert.equal(seco.ilegibles, 1);
        assert.equal(await instantanea(), original, 'dry-run no escribe');
        ok(`dry-run: ${seco.aConvertir} por convertir, 1 ilegible, 0 escrituras`);

        // Interrupción: falla a mitad; lo convertido y lo pendiente se leen igual; la segunda pasada termina
        const real = db.collection.bind(db);
        let cuenta = 0;
        const conCorte = { collection: n => { const c = real(n); return new Proxy(c, { get: (o, p) => p === 'updateOne' ? async (...a) => { if (++cuenta === 7) throw new Error('corte simulado'); return o.updateOne(...a); } : (typeof o[p] === 'function' ? o[p].bind(o) : o[p]) }); } };
        const parcial = await migrar(conCorte, { modo: 'apply' });
        assert.equal(parcial.errores, 1);
        assert.equal(parcial.escritos, seco.aConvertir - 1);
        const mezcla = await todos();
        assert.ok(mezcla.some(t => !t.startsWith('sh1.')) && mezcla.some(t => t.startsWith('sh1.')));
        for (const t of mezcla) if (t !== 'corrupto.no.vale') assert.ok(cobros.descifrar(t), 'estado intermedio legible');
        ok('interrupción a mitad: estado mixto legible, sin pérdida');

        // Conflicto: el usuario cambia su método entre la lectura y la escritura → no se pisa su cambio
        const nuevoDelUsuario = cobros.cifrar({ ...datos, nuevo: true });
        const enCarrera = { collection: n => { const c = real(n); return new Proxy(c, { get: (o, p) => p === 'updateOne' ? async (f, u) => {
            await o.updateOne({ _id: f._id }, { $set: { 'cobro.cifrado': nuevoDelUsuario } }); return o.updateOne(f, u); } : (typeof o[p] === 'function' ? o[p].bind(o) : o[p]) }); } };
        const r2 = await migrar(enCarrera, { modo: 'apply' });
        assert.equal(r2.aConvertir, 1);
        assert.equal(r2.conflictos, 1);
        assert.equal(r2.escritos, 0);
        assert.ok((await db.collection('usuarios').find({ 'cobro.cifrado': nuevoDelUsuario }).toArray()).length >= 1, 'gana el cambio del usuario');
        ok('conflicto: CAS sobre el texto anterior, el cambio del usuario se conserva');

        const fin = await migrar(db, { modo: 'apply' });
        assert.equal(fin.escritos + fin.conflictos, fin.aConvertir);
        const tras = await todos();
        assert.ok(tras.filter(t => t !== 'corrupto.no.vale').every(t => t.startsWith('sh1.k1.')));
        assert.ok(tras.includes('corrupto.no.vale'), 'lo ilegible queda intacto');
        assert.equal((await migrar(db, { modo: 'apply' })).escritos, 0, 'idempotente');
        // Ya no depende de JWT_SECRET
        process.env.JWT_SECRET = 'jwt-rotado-tras-migrar';
        for (const t of tras) if (t !== 'corrupto.no.vale') assert.ok(cobros.descifrar(t));
        process.env.JWT_SECRET = JWT;
        ok('apply: todo en sh1, idempotente, independiente de JWT_SECRET');

        // Rotación: k2 activa con k1 aún en el llavero → se recifra; después k1 puede retirarse
        entorno({ SHIELD_KEYS: `k1:${K1},k2:${K2}`, SHIELD_KEY_ACTIVA: 'k2', SHIELD_HMAC_KEYS: `h1:${H1}` });
        const rot = await migrar(db, { modo: 'apply' });
        assert.ok(rot.escritos > 0 && rot.errores === 0);
        entorno({ SHIELD_KEYS: `k2:${K2}`, SHIELD_HMAC_KEYS: `h1:${H1}` });
        const rotados = (await todos()).filter(t => t !== 'corrupto.no.vale');
        assert.ok(rotados.every(t => t.startsWith('sh1.k2.') && cobros.descifrar(t)));
        ok(`rotación de clave: ${rot.escritos} sobres a k2; k1 retirable`);

        // Rollback: sh1 → formato anterior con COBROS_CLAVE (nunca con JWT)
        await assert.rejects(migrar(db, { modo: 'revertir' }), /COBROS_CLAVE/);
        entorno({ SHIELD_KEYS: `k2:${K2}`, SHIELD_HMAC_KEYS: `h1:${H1}`, COBROS_CLAVE: CC });
        const rev = await migrar(db, { modo: 'revertir' });
        assert.equal(rev.errores, 0);
        entorno({ COBROS_CLAVE: CC, COBROS_SIN_JWT: '1' });   // sin Shield y sin JWT: todo legible con COBROS_CLAVE
        const revertidos = (await todos()).filter(t => t !== 'corrupto.no.vale');
        assert.ok(revertidos.every(t => !t.startsWith('sh1.') && cobros.descifrar(t)));
        ok(`rollback: ${rev.escritos} sobres vuelven al formato anterior con COBROS_CLAVE; sin Shield se leen`);
    } finally {
        await cli.close(); await mongo.stop();
        for (const v of Object.keys(process.env)) if (!(v in ENV0)) delete process.env[v];
        Object.assign(process.env, ENV0); shield.reiniciar();
    }
    console.log('shieldCobros: OK');
})().catch(e => { console.error(e); process.exit(1); });
