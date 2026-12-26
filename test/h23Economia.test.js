/**
 * Shield H23 · solo lo ganado por publicidad es retirable (UC_RETIRO_SOLO_PUBLICIDAD), con el servidor REAL
 * (index.js) y MongoDB en memoria. Cuentas y publicaciones sintéticas; sin pagos reales.
 *  - Bandera encendida: un apoyo pagado con Lurs comprados llega al creador como Lurs NO retirables; la parte
 *    pagada con Lurs ganados sigue siendo retirable (retenida 7 días). El valor total se conserva exacto.
 *  - Reintento con la misma clave y peticiones simultáneas: un solo cobro y un solo abono.
 *  - Dos apoyos, o un apoyo y otra compra, a la vez con Lurs para uno solo: se paga uno, nunca queda en negativo.
 *  - Caída del servidor a mitad de un apoyo: se devuelve o le llega a la creadora, una sola vez, y se puede repetir.
 *  - Pase Premium (fondo de una suscripción): no retirable.
 *  - Liberación tras la retención: pasa a retirable solo la parte retirable.
 *  - Reversión (contracargo/reembolso): descuenta exactamente lo abonado de cada clase.
 *  - Bandera apagada: comportamiento anterior (todo retirable tras la retención) y la procedencia queda registrada.
 * Autónomo: `node test/h23Economia.test.js`.
 */
'use strict';
const assert = require('assert');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { spawn } = require('child_process');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { MongoClient, ObjectId } = require('mongodb');
const UC = require('../modulos/upcoins');

const espera = ms => new Promise(r => setTimeout(r, ms));
const cerca = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} ≠ ${b}`);

async function servidor(uri, extra = {}) {
    const PORT = await require('./puerto').puertoLibre(), A = `http://127.0.0.1:${PORT}`;
    const srv = spawn('node', ['index.js'], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: crypto.randomBytes(24).toString('hex'),
        PORT: String(PORT), NODE_ENV: 'development', GROQ_API_KEY: '', RESEND_API_KEY: '', HTTPS_PROXY: '', HTTP_PROXY: '', RAILWAY_PUBLIC_DOMAIN: '', LIVE_RETENCION_DIAS: '7', ...extra } });
    let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
    for (let i = 0; i < 120; i++) { try { if ((await fetch(A + '/salud')).ok) break; } catch (_) {} await espera(250); }
    const login = async usuario => (await (await fetch(A + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: 'clave-de-prueba' }) })).json()).token;
    const post = async (tok, ruta, body) => { const r = await fetch(A + ruta, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify(body || {}) }); return { s: r.status, d: await r.json().catch(() => ({})) }; };
    return { A, login, post, log: () => log, cerrar: () => srv.kill() };
}

(async () => {
    // ── Unidad: reparto por clase, conservación y redondeo ──
    const on = { UC_RETIRO_SOLO_PUBLICIDAD: '1' }, off = { UC_RETIRO_SOLO_PUBLICIDAD: '0' };
    assert.deepEqual(UC.claseCreador(1, { deCompradas: 60, deGanadas: 40 }, off), { retirableUsd: 1, noRetirableUc: 0 }, 'apagada: igual que antes');
    assert.deepEqual(UC.claseCreador(1, { deCompradas: 60, deGanadas: 40 }, on), { retirableUsd: 0.4, noRetirableUc: 30 });
    assert.deepEqual(UC.claseCreador(1, { deCompradas: 0, deGanadas: 100 }, on), { retirableUsd: 1, noRetirableUc: 0 });
    assert.deepEqual(UC.claseCreador(0.01, null, on), { retirableUsd: 0, noRetirableUc: 0.5 }, 'tarjeta o pase: nada retirable');
    // F3: con la bandera apagada, la parte pagada con Lurs de regalo/promoción tampoco es retirable
    assert.deepEqual(UC.claseCreador(1.8, { deCompradas: 60, deGanadas: 40, dePromo: 60 }, off), { retirableUsd: 0.72, noRetirableUc: 54 });
    assert.deepEqual(UC.claseCreador(1.8, { deCompradas: 60, deGanadas: 40, dePromo: 0 }, off), { retirableUsd: 1.8, noRetirableUc: 0 });
    assert.deepEqual(UC.claseCreador(1.8, { deCompradas: 100, deGanadas: 0, dePromo: 25 }, off), { retirableUsd: 1.35, noRetirableUc: 22.5 });
    assert.equal(UC.saldoUC({ monedas: 80.5 }).compradas, 80.5, 'el saldo conserva los Lurs fraccionarios');
    assert.equal(UC.saldoUC({ monedas: 80.5 }).total, 80.5);
    for (let i = 0; i < 500; i++) {   // conservación del valor con importes y mezclas variadas
        const total = 1 + Math.floor(Math.random() * 300), dc = Math.floor(Math.random() * (total + 1)), creador = Math.round(total * 0.02 * 0.9 * 10000) / 10000;
        const c = UC.claseCreador(creador, { deCompradas: dc, deGanadas: total - dc }, on);
        assert.ok(c.retirableUsd >= 0 && c.noRetirableUc >= 0);
        assert.ok(Math.abs(c.retirableUsd + c.noRetirableUc * UC.UC_USD - creador) < 1e-4, 'el creador recibe el mismo valor total');
        assert.ok(c.retirableUsd <= creador * (total - dc) / total + 1e-4, 'nunca más retirable que lo pagado con ganados');
    }
    console.log('  ✓ unidad: reparto por clase sin crear ni destruir valor; apagada = comportamiento anterior');

    const m = await MongoMemoryServer.create(); const uri = m.getUri('upgames');
    const cli = await MongoClient.connect(m.getUri()); const db = cli.db('upgames');
    const U = db.collection('usuarios'), J = db.collection('juegos'), T = db.collection('live_transacciones');
    const pass = await bcrypt.hash('clave-de-prueba', 4);
    const cuenta = (usuario, extra = {}) => U.insertOne({ usuario, email: `${usuario}@ejemplo.test`, password: pass, sesionVer: 0, emailVerificado: true, aceptoTerminos: true, monedas: 0, saldo: 0, ucv: 2, fecha: new Date(), createdAt: new Date(), ...extra });
    const u = n => U.findOne({ usuario: n });
    await cuenta('creadora'); await cuenta('compradora', { monedas: 60, saldo: 0.8 }); await cuenta('ganadora', { saldo: 2 });
    await cuenta('masiva', { monedas: 1000 }); await cuenta('premium', { planHasta: new Date(Date.now() + 864e5), planId: 'pase7', paseFondoUsd: 1 });
    const { insertedId: juego } = await J.insertOne({ usuario: 'creadora', title: 'Juego sintético', status: 'aprobado', link: 'https://ejemplo.test/archivo', category: 'Juegos', createdAt: new Date() });
    const apoyo = (S, tok, clave, monto = 100) => S.post(tok, `/items/${juego}/apoyar`, { monto, clave });

    let S;
    try {
        // ═════ Bandera encendida ═════
        S = await servidor(uri, on);
        const [tc, tg, tm, tp] = await Promise.all(['compradora', 'ganadora', 'masiva', 'premium'].map(S.login));
        // Pago mixto: 60 comprados + 40 ganados → creador (90 %) US$1,80 = US$0,72 retirable (retenido) + 54 Lurs no retirables
        let r = await apoyo(S, tc, 'apoyo-mixto-01');
        assert.equal(r.s, 200, JSON.stringify(r.d));
        let c = await u('creadora'), pagador = await u('compradora');
        assert.deepEqual([pagador.monedas, pagador.saldo], [0, 0], 'el pagador pagó con comprados primero y después ganados');
        cerca(c.saldoRetenido, 0.72, 'retenido = parte pagada con ganados'); cerca(c.monedas, 54, 'no retirable = parte pagada con comprados'); cerca(c.saldo || 0, 0, 'nada retirable de inmediato');
        let tx = await T.findOne({ ref: 'apoyo:compradora:apoyo-mixto-01' });
        assert.deepEqual([tx.pagoUc.compradas, tx.pagoUc.ganadas, tx.retirableUsd, tx.creadorUc, tx.creadorUsd], [60, 40, 0.72, 54, 1.8], 'procedencia y clase registradas');
        // Reintento con la misma clave: sin segundo cobro ni abono
        r = await apoyo(S, tc, 'apoyo-mixto-01');
        assert.equal(r.s, 200);
        c = await u('creadora'); cerca(c.monedas, 54, 'reintento idempotente'); cerca(c.saldoRetenido, 0.72, 'reintento idempotente');
        // Solo ganados → todo retirable
        r = await apoyo(S, tg, 'apoyo-ganados-1');
        assert.equal(r.s, 200);
        c = await u('creadora'); cerca(c.saldoRetenido, 2.52, 'pagado con ganados: retirable'); cerca(c.monedas, 54, 'sin Lurs no retirables');
        // Simultáneas con la misma clave (doble clic): un solo cobro y un solo abono
        const res = await Promise.all(Array.from({ length: 6 }, () => apoyo(S, tm, 'apoyo-doble-001')));
        // Al menos una responde bien. La que llega justo mientras otra cobra puede recibir «se está procesando» (409)
        assert.ok(res.some(x => x.s === 200) && res.every(x => x.s === 200 || (x.s === 409 && /se está procesando/.test(x.d.error))), JSON.stringify(res));
        const unaVez = async cuando => {
            assert.equal((await u('masiva')).monedas, 900, `un solo cobro ${cuando}`);
            c = await u('creadora'); cerca(c.monedas, 144, `un solo abono no retirable ${cuando}`); cerca(c.saldoRetenido, 2.52, `nada retirable de comprados ${cuando}`);
            assert.equal(await T.countDocuments({ ref: 'apoyo:masiva:apoyo-doble-001' }), 1, `un solo registro ${cuando}`);
        };
        await unaVez('entre las seis');
        r = await apoyo(S, tm, 'apoyo-doble-001'); assert.equal(r.s, 200, JSON.stringify(r.d));
        await unaVez('al repetirla después');
        // F3: la ruta heredada del pase Premium ya no existe (sin fondo Premium desde los Términos v8.6)
        r = await S.post(tp, `/acceso-directo/${juego}/pase`);
        assert.equal(r.s, 404, 'ruta del pase retirada');
        c = await u('creadora'); cerca(c.monedas, 144, 'el pase no abona nada'); cerca(c.saldoRetenido, 2.52, 'el pase no abona nada');
        assert.equal(await T.countDocuments({ ref: `pase:premium:${juego}` }), 0);
        assert.equal((await u('premium')).paseFondoUsd, 1, 'el histórico del fondo no se toca');
        console.log('  ✓ encendida: comprados/suscripción → no retirables, ganados → retirables; idempotente y sin dobles abonos');

        // Conservación: lo que salió de los pagadores = parte del creador + parte de Lurveta
        const txs = await T.find({ destinatario: 'creadora' }).toArray();
        for (const t of txs) cerca(UC.retirableDe(t) + (t.creadorUc || 0) * UC.UC_USD, t.creadorUsd, `conservación en ${t.ref}`);

        // ── Varios pagos a la vez de la misma persona: se comprueba cómo queda la cuenta, no quién llega primero ──
        await cuenta('autora');
        const { insertedId: deAutora } = await J.insertOne({ usuario: 'autora', title: 'Juego de la autora', status: 'aprobado', link: 'https://ejemplo.test/c', category: 'Juegos', createdAt: new Date() });
        const apoyar = (tok, clave) => S.post(tok, `/items/${deAutora}/apoyar`, { monto: 100, clave });
        const tiene = x => (x.monedas || 0) * UC.UC_USD + (x.saldo || 0) + (x.saldoRetenido || 0);   // todo lo suyo, en US$
        const enCurso = x => x.s === 409 && /se está procesando/.test(x.d.error);
        let apoyos = 0;   // los que la autora debe haber recibido: ni uno de más ni uno de menos
        const revisar = async (n, queda, pagos, cuando) => {
            const x = await u(n);
            assert.ok((x.monedas || 0) >= 0 && (x.saldo || 0) >= 0, `${n}: nunca queda en negativo ${cuando}`);
            cerca(tiene(x), queda * UC.UC_USD, `${n}: lo que queda ${cuando}`);
            assert.equal((x.ucAbiertos || []).length, 0, `${n}: ningún cobro a medias ${cuando}`);
            assert.equal(await T.countDocuments({ usuario: n }), pagos, `${n}: registros ${cuando}`);
            cerca(tiene(await u('autora')), apoyos * 1.8, `la autora recibe cada apoyo una sola vez ${cuando}`);
        };
        // Dos apoyos distintos y Lurs para uno solo, cada uno enviado dos veces: se paga uno, el otro no
        const mezclas = [{ monedas: 100 }, { saldo: 2 }, { monedas: 60, saldo: 0.8 }, { monedas: 199 }, { monedas: 99, saldo: 1.98 }];
        for (const [i, lurs] of mezclas.entries()) {
            const n = `justa${i}`, tenia = Math.round(tiene(lurs) / UC.UC_USD); await cuenta(n, lurs);
            const tok = await S.login(n), claves = ['apoyo-uno-0001', 'apoyo-dos-0002'];
            const rs = await Promise.all([0, 1, 1, 0].map(k => apoyar(tok, claves[(k + i) % 2]).then(x => ({ ...x, clave: claves[(k + i) % 2] }))));
            const bien = new Set(rs.filter(x => x.s === 200).map(x => x.clave));
            assert.equal(bien.size, 1, `${n}: alcanza para uno solo: ${JSON.stringify(rs)}`);
            const [pagado] = bien, otro = claves.find(k => k !== pagado);
            assert.ok(rs.every(x => x.clave === pagado ? x.s === 200 || enCurso(x) : x.s === 402), JSON.stringify(rs));
            apoyos++; await revisar(n, tenia - 100, 1, 'con dos apoyos a la vez');
            assert.equal((await apoyar(tok, pagado)).s, 200); assert.equal((await apoyar(tok, otro)).s, 402);
            await revisar(n, tenia - 100, 1, 'al repetir los dos');
        }
        // Un apoyo y otra compra (promocionar lo propio) con Lurs para una sola de las dos
        for (let i = 0; i < 4; i++) {
            const n = `mixta${i}`; await cuenta(n, i % 2 ? { monedas: 100 } : { monedas: 30, saldo: 1.4 });
            const { insertedId: suyo } = await J.insertOne({ usuario: n, title: 'Lo suyo', status: 'aprobado', link: 'https://ejemplo.test/d', category: 'Juegos', createdAt: new Date() });
            const tok = await S.login(n), pedir = [() => apoyar(tok, 'apoyo-mixta-01'), () => S.post(tok, '/tienda/pagar', { producto: `impulso:${suyo}`, metodo: 'upcoins', clave: 'compra-mixta-01' })];
            const rs = await Promise.all((i < 2 ? pedir : [...pedir].reverse()).map(f => f())), [ap, co] = i < 2 ? rs : [rs[1], rs[0]];
            assert.deepEqual([ap.s, co.s].sort(), [200, 402], `${n}: una de las dos: ${JSON.stringify(rs)}`);
            if (ap.s === 200) apoyos++;
            await revisar(n, ap.s === 200 ? 0 : 100 - co.d.cobradoUC, 1, 'con un apoyo y una compra a la vez');
            assert.equal(!!(await J.findOne({ _id: suyo })).destacadoHasta, co.s === 200, `${n}: la promoción solo si se pagó`);
        }
        console.log('  ✓ a la vez: dos apoyos, o un apoyo y otra compra, con Lurs para uno solo → se paga uno, el otro no, nunca en negativo');

        // ── El servidor se cae a mitad de un apoyo: así queda la cuenta en cada punto (se sigue al arrancar otra vez, más abajo) ──
        const aMedias = (n, t) => [{ ref: `apoyo:${n}:apoyo-caida-01`, c: 100, g: 0, p: 0, t }], hace = min => new Date(Date.now() - min * 60000);
        const registro = n => T.insertOne({ tipo: 'regalo', usuario: n, destinatario: 'autora', monedas: 100, usd: 2, regaloId: 'apoyo', juegoId: String(deAutora), creadorUsd: 1.8, plataformaUsd: 0.2, metodo: 'upcoins', ref: `apoyo:${n}:apoyo-caida-01`,
            estado: 'retenida', liberarEn: new Date(Date.now() + 7 * 864e5), pagoUc: { compradas: 100, ganadas: 0 }, retirableUsd: 0, creadorUc: 90, creadorEstado: 'pendiente', creadorPendiente: true, fecha: new Date() });
        await cuenta('caida1', { monedas: 100, ucAbiertos: aMedias('caida1', new Date()) });   // cobrado, sin registro; le quedan Lurs para otro
        const tCaida = await S.login('caida1');
        r = await apoyar(tCaida, 'apoyo-caida-01');
        assert.ok(enCurso(r), 'cobrado y sin registro: se está procesando'); assert.equal((await u('caida1')).monedas, 100, 'y no se cobra otra vez');
        await U.updateOne({ usuario: 'caida1' }, { $set: { ucAbiertos: aMedias('caida1', hace(3)) } });
        await cuenta('caida2', { ucAbiertos: aMedias('caida2', hace(3)) }); await registro('caida2');   // con registro, sin cerrar ni abonar
        await cuenta('caida3'); await registro('caida3');                                              // cerrado, sin abonar
        apoyos += 2;

        // Liberación: solo pasa a retirable la parte retirable
        await T.updateMany({ destinatario: 'creadora', estado: 'retenida' }, { $set: { liberarEn: new Date(Date.now() - 1000) } });
        for (let i = 0; i < 90 && await T.countDocuments({ destinatario: 'creadora', estado: 'retenida' }); i++) await espera(500);
        c = await u('creadora');
        assert.equal(await T.countDocuments({ destinatario: 'creadora', estado: 'retenida' }), 0, 'liberadas');
        cerca(c.saldo, 2.52, 'liberado = solo lo retirable'); cerca(c.saldoRetenido, 0, 'retención vacía'); cerca(c.monedas, 144, 'los no retirables no cambian');
        console.log('  ✓ liberación tras la retención: solo la parte retirable pasa a saldo');

        // Reversión (mismas expresiones que los webhooks de contracargo): descuenta exactamente cada clase
        await U.updateOne({ usuario: 'creadora' }, { $set: { saldoRetenido: 0.4, monedas: 30 } });
        const rev = { retirableUsd: 0.4, creadorUc: 30, creadorUsd: 1 };
        await U.updateOne({ usuario: 'creadora' }, [{ $set: { saldoRetenido: { $max: [0, { $subtract: [{ $ifNull: ['$saldoRetenido', 0] }, UC.retirableDe(rev)] }] }, ...UC.restarNoRetirable(rev) } }]);
        c = await u('creadora'); cerca(c.saldoRetenido, 0, 'reversión: retenido'); cerca(c.monedas, 0, 'reversión: no retirables');
        await U.updateOne({ usuario: 'creadora' }, { $set: { monedas: 10 } });   // ya gastó parte: nunca baja de 0
        await U.updateOne({ usuario: 'creadora' }, [{ $set: UC.restarNoRetirable(rev) }]);
        assert.equal((await u('creadora')).monedas, 0);
        const viejo = { creadorUsd: 0.7 };   // registro anterior a H23: se comporta como antes
        assert.deepEqual([UC.retirableDe(viejo), UC.restarNoRetirable(viejo)], [0.7, {}]);
        console.log('  ✓ reversión: descuenta lo abonado de cada clase sin bajar de 0; registros anteriores sin cambios');
        S.cerrar(); S = null;

        // ═════ Bandera apagada: igual que antes ═════
        await U.updateOne({ usuario: 'creadora' }, { $set: { saldo: 0, saldoRetenido: 0, monedas: 0 } });
        await U.updateOne({ usuario: 'compradora' }, { $set: { monedas: 60, saldo: 0.8 } });
        S = await servidor(uri);
        // Lo que quedó a medias se resuelve solo: lo que no llegó a registrarse se devuelve; lo registrado le llega a la autora, una vez
        const quedan = async () => await U.countDocuments({ 'ucAbiertos.0': { $exists: true } }) + await T.countDocuments({ creadorPendiente: true });
        for (let i = 0; i < 180 && await quedan(); i++) await espera(500);
        await revisar('caida1', 200, 0, 'tras la caída, sin registro: devuelto'); await revisar('caida2', 0, 1, 'tras la caída, con registro'); await revisar('caida3', 0, 1, 'tras la caída, sin abonar');
        // Y «se está procesando» no se queda para siempre: el mismo apoyo ya se puede repetir, y se cobra una vez
        for (let i = 0; i < 2; i++) { r = await apoyar(await S.login('caida1'), 'apoyo-caida-01'); assert.equal(r.s, 200, JSON.stringify(r.d)); if (!i) apoyos++; await revisar('caida1', 100, 1, 'al repetir el apoyo'); }
        console.log('  ✓ caída a mitad de un apoyo: se devuelve o le llega a la autora, una sola vez, y el mismo apoyo se puede repetir');
        r = await apoyo(S, await S.login('compradora'), 'apoyo-sinbandera');
        assert.equal(r.s, 200);
        c = await u('creadora'); cerca(c.saldoRetenido, 1.8, 'apagada: todo retirable tras la retención'); cerca(c.monedas || 0, 0, 'apagada: sin Lurs no retirables');
        tx = await T.findOne({ ref: 'apoyo:compradora:apoyo-sinbandera' });
        assert.deepEqual([tx.pagoUc.compradas, tx.pagoUc.ganadas, tx.retirableUsd, tx.creadorUc], [60, 40, undefined, undefined], 'procedencia registrada; sin campos de clase');
        console.log('  ✓ apagada: comportamiento anterior; la procedencia del pago queda registrada');

        // F3 · Lurs de regalo/promoción: se gastan primero y nunca llegan como dinero al creador (tampoco al regalarlos otra vez)
        await U.updateOne({ usuario: 'creadora' }, { $set: { saldo: 0, saldoRetenido: 0, monedas: 0 }, $unset: { ucPromo: '' } });
        await U.updateOne({ usuario: 'compradora' }, { $set: { monedas: 80, ucPromo: 30, saldo: 0.4 } });   // 50 comprados + 30 promo + 20 ganados
        r = await apoyo(S, await S.login('compradora'), 'apoyo-promo-001');
        assert.equal(r.s, 200, JSON.stringify(r.d));
        pagador = await u('compradora'); c = await u('creadora');
        assert.deepEqual([pagador.monedas, pagador.ucPromo ?? 0, pagador.saldo], [0, 0, 0], 'la promo se gastó primero, luego el resto');
        tx = await T.findOne({ ref: 'apoyo:compradora:apoyo-promo-001' });
        assert.deepEqual([tx.pagoUc.compradas, tx.pagoUc.ganadas, tx.pagoUc.promo, tx.retirableUsd, tx.creadorUc], [80, 20, 30, 1.26, 27], 'el 90 % de lo pagado con promo llega no retirable');
        cerca(c.saldoRetenido, 1.26, 'retirable = lo pagado con comprados y ganados'); cerca(c.monedas, 27, 'no retirable = lo pagado con promo'); cerca(c.ucPromo, 27, 'y queda marcado como promo');
        // La creadora regala esos 27 Lurs a otra cuenta: siguen sin ser dinero
        await U.updateOne({ usuario: 'ganadora' }, { $set: { saldo: 0, saldoRetenido: 0, monedas: 0 } });
        const { insertedId: juego2 } = await J.insertOne({ usuario: 'ganadora', title: 'Otro juego', status: 'aprobado', link: 'https://ejemplo.test/b', category: 'Juegos', createdAt: new Date() });
        r = await S.post(await S.login('creadora'), `/items/${juego2}/apoyar`, { monto: 10, clave: 'apoyo-promo-002' });
        assert.equal(r.s, 200, JSON.stringify(r.d));
        const g = await u('ganadora');
        cerca(g.saldoRetenido || 0, 0, 'lo regalado otra vez no se vuelve retirable'); cerca(g.monedas, 9, 'llega como Lurs no retirables'); cerca(g.ucPromo, 9, 'marcados promo');
        c = await u('creadora'); cerca(c.monedas, 17); cerca(c.ucPromo, 17, 'la promo de la creadora baja con lo gastado');
        console.log('  ✓ promo: se gasta primero; el creador la recibe como Lurs no retirables, también si la regala otra vez');

        // Diagnóstico histórico (solo lectura): cifras agregadas, sin usuarios; no escribe nada
        const antes = JSON.stringify(await U.find({}, { projection: { _id: 0, saldo: 1, monedas: 1, saldoRetenido: 1 } }).toArray());
        await T.insertOne({ tipo: 'regalo', usuario: 'compradora', destinatario: 'creadora', monedas: 50, creadorUsd: 0.5, estado: 'liberada', ref: 'legado-sin-procedencia', fecha: new Date() });
        const dg = await require('../scripts/diagnostico-h23').diagnostico(db);
        assert.equal(dg.soloLectura, true); assert.equal(dg.reclasificacion.ejecutada, false);
        assert.equal(dg.procedencia.sinProcedencia, 1, 'un registro anterior sin procedencia');
        assert.equal(dg.procedencia.conProcedencia, dg.procedencia.registros - 1);
        assert.ok(!JSON.stringify(dg).includes('creadora') && !JSON.stringify(dg).includes('compradora'), 'sin nombres de usuario');
        assert.equal(JSON.stringify(await U.find({}, { projection: { _id: 0, saldo: 1, monedas: 1, saldoRetenido: 1 } }).toArray()), antes, 'el diagnóstico no cambia saldos');
        console.log('  ✓ diagnóstico histórico: solo lectura, agregado y separa registros sin procedencia');
        console.log('h23Economia: pruebas OK');
    } catch (e) { if (S) console.error(S.log().slice(-3000)); throw e; }
    finally { if (S) S.cerrar(); await cli.close(); await m.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
