/**
 * Lurveta Academy · pruebas unitarias: corrección, validación, certificados, rutas de archivos y la
 * economía en condiciones difíciles (caída del proceso a mitad de compra, contracargos, reembolsos).
 * `node test/academyUnidad.test.js`
 */
'use strict';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'unidad-academy-secreto';
const assert = require('assert');
const mongoose = require('mongoose');
const E = require('../modulos/academy/evaluacion');
const V = require('../modulos/academy/validar');
const C = require('../modulos/academy/certificados');
const A = require('../modulos/academy/acceso');
const UC = require('../modulos/upcoins');

let ok = 0, mal = 0;
async function test(n, fn) { try { await fn(); ok++; console.log(`  ✓ ${n}`); } catch (e) { mal++; console.error(`  ✗ ${n}\n    ${e.message}`); process.exitCode = 1; } }

(async () => {
    console.log('\nLurveta Academy · unidad');
    await test('corrección: opción, múltiple (orden indiferente), número con tolerancia, texto sin tildes/mayúsculas, salida', () => {
        assert.ok(E.corregir({ tipo: 'opcion', respuesta: 'b' }, 'b').correcta);
        assert.ok(E.corregir({ tipo: 'multiple', respuesta: ['a', 'c'] }, ['c', 'a']).correcta);
        assert.ok(!E.corregir({ tipo: 'multiple', respuesta: ['a', 'c'] }, ['a']).correcta);
        assert.ok(E.corregir({ tipo: 'numero', respuesta: 3.14, tolerancia: 0.01 }, '3,145').correcta);
        assert.ok(E.corregir({ tipo: 'texto', respuesta: ['Función'] }, '  funcion ').correcta);
        assert.ok(E.corregir({ tipo: 'salida', respuesta: '0\n1' }, '0  \n1\n\n').correcta);
        assert.strictEqual(E.corregir({ tipo: 'codigo' }, 'x').revision, true);
    });
    await test('intento: nota ponderada por puntos; las de código no suman hasta la revisión', () => {
        const r = E.corregirIntento([{ id: 'a', tipo: 'opcion', respuesta: 'x', puntos: 3 }, { id: 'b', tipo: 'opcion', respuesta: 'y', puntos: 1 }, { id: 'c', tipo: 'codigo' }], { a: 'x', b: 'n' });
        assert.strictEqual(r.nota, 75); assert.ok(r.pendienteRevision);
    });
    await test('preguntas públicas: sin respuesta, explicación ni tolerancia', () => {
        const p = E.publicas([{ id: 'a', tipo: 'numero', enunciado: '¿?', respuesta: 1, explicacion: 'x', tolerancia: 1 }]);
        assert.deepStrictEqual(Object.keys(p[0]).sort(), ['codigo', 'enunciado', 'id', 'lenguaje', 'opciones', 'puntos', 'tipo']);
    });
    await test('certificado: requisitos (80 %, final aprobado, sesiones, proyectos entregados)', () => {
        const modulos = [{ clave: 'm1', p: { evaluacion: { preguntas: [{}], peso: 1 }, proyecto: {} } }, { clave: 'm2', p: { evaluacion: { preguntas: [{}], peso: 1 } } }];
        const lecciones = [{ clave: 's1' }, { clave: 's2' }];
        const progreso = { lecciones: { s1: { completadaEn: 1 }, s2: { completadaEn: 1 } }, evaluaciones: { m1: { mejor: 90, aprobado: true }, m2: { mejor: 72, aprobado: true } } };
        let st = E.estadoCertificado({ cursoP: {}, modulos, lecciones, progreso, entregas: [] });
        assert.ok(!st.cumple); assert.strictEqual(st.nota, 81);
        st = E.estadoCertificado({ cursoP: {}, modulos, lecciones, progreso, entregas: [{ moduloClave: 'm1', estado: 'pendiente', fecha: 1 }, { moduloClave: 'final', estado: 'aprobada', fecha: 1 }] });
        assert.ok(st.cumple, st.faltan.join('; '));
        progreso.evaluaciones.m2.mejor = 60;
        assert.ok(!E.estadoCertificado({ cursoP: {}, modulos, lecciones, progreso, entregas: [{ moduloClave: 'm1', estado: 'aprobada' }, { moduloClave: 'final', estado: 'aprobada' }] }).cumple);
    });
    await test('firma de certificados: código con formato, firma estable y detección de cambios', () => {
        const c = { codigo: C.codigo(), usuario: 'ana', cursoId: 'x', cursoTitulo: 'Py', version: 1, nota: 88, emitido: new Date() };
        assert.ok(C.valido(c.codigo)); c.firma = C.firmar(c);
        assert.ok(C.verificar(c)); assert.ok(!C.verificar({ ...c, nota: 99 })); assert.ok(!C.verificar({ ...c, usuario: 'eva' }));
        assert.ok(!C.verificar({ ...c, nombre: 'otro' })); assert.ok(!C.verificar({ ...c, horas: 99 })); assert.ok(!C.verificar({ ...c, cursoSlug: 'otro' }));
    });
    await test('validación: el contenido no admite tipos desconocidos, URLs javascript: ni rutas con ..', () => {
        const r = V.leccion({ titulo: 'x', bloques: [{ tipo: 'html', md: '<script>' }, { tipo: 'recursos', items: [{ titulo: 'a', url: 'javascript:alert(1)' }] }, { tipo: 'imagen', media: '../../etc/passwd', alt: 'x' }] });
        assert.ok(!r.ok); assert.strictEqual(r.errores.length, 3);
        assert.ok(V.curso({ lenguaje: 'zig', titulo: 'Zig' }).ok, 'un lenguaje nuevo no necesita cambiar el modelo');
    });
    await test('sesiones gratis: primeras N del primer módulo, con excepciones marcadas', () => {
        const l = (clave, moduloClave, gratis = null) => ({ clave, moduloClave, p: { gratis } });
        const g = A.gratuitas({ leccionesGratis: 2 }, [{ clave: 'm1' }, { clave: 'm2' }], [l('a', 'm1'), l('b', 'm1', false), l('c', 'm1'), l('d', 'm1'), l('e', 'm2', true)]);
        assert.deepStrictEqual([...g].sort(), ['a', 'e']);
    });
    await test('modo prueba: los cursos de prueba no existen en producción salvo que se fuerce', () => {
        assert.ok(!A.modoPrueba({ NODE_ENV: 'production' })); assert.ok(A.modoPrueba({ NODE_ENV: 'development' })); assert.ok(A.modoPrueba({ NODE_ENV: 'production', ACADEMY_MODO_PRUEBA: '1' }));
        assert.deepStrictEqual(A.filtroVisible({ NODE_ENV: 'production' }).prueba, { $ne: true });
    });

    await test('producción: un solo catálogo Premium (semanal sin Academy; mensual y anual con Academy), sin interruptor', () => {
        const { execFileSync } = require('child_process');
        const leer = env => JSON.parse(execFileSync('node', ['-e', "const t=require('./rutas/tienda');console.log(JSON.stringify(t.PLANES))"], { cwd: require('path').join(__dirname, '..'), env: { ...process.env, ...env } }).toString());
        const esperado = [['pase7', 5.99, 300, false], ['pase30', 13.99, 700, true], ['pase365', 99.99, 5000, true], ['avanzado30', 18.99, 950, true], ['avanzado365', 139.99, 7000, true]];   // F3
        for (const env of [{ NODE_ENV: 'production', ACADEMY_PRECIOS: '' }, { NODE_ENV: 'production', ACADEMY_PRECIOS: '0' }, { NODE_ENV: 'development' }])
            assert.deepStrictEqual(leer(env).map(p => [p.id, p.usd, p.monedas, p.academy]), esperado, JSON.stringify(env));
    });

    // ── Economía con MongoDB en memoria ──
    const { MongoMemoryServer } = require('mongodb-memory-server');
    const m = await MongoMemoryServer.create();
    await mongoose.connect(m.getUri('u'));
    const M = require('../modulos/academy/modelos');
    const Usuario = mongoose.model('Usuario', new mongoose.Schema({ usuario: String, monedas: Number, saldo: Number, solicitudPagoPendiente: Boolean, listaNegraAdmin: Boolean, suspendido: Boolean, comprasAplicadas: { type: [String], select: false }, academyReembolsos: { type: [String], select: false }, academyCobros: { type: [{ _id: false, ref: String, cancelado: Boolean, deCompradas: Number, deGanadas: Number }], select: false } }, { collection: 'usuarios' }));
    const LiveTx = mongoose.model('LiveTx', new mongoose.Schema({ tipo: String, usuario: String, monedas: Number, usd: Number, plataformaUsd: Number, planId: String, juegoId: String, metodo: String, ref: { type: String, unique: true }, estado: String, acreditada: Boolean, captureId: String }, { collection: 'live_transacciones' }));
    await Promise.all([LiveTx.init(), M.Adquisicion.init()]);
    const compras = require('../modulos/academy/compras').crear({ M, Usuario, LiveTx, logger: { info() {}, warn() {}, error() {} } });
    const curso = await M.Curso.create({ slug: 'py', estado: 'publicado', b: {}, p: { titulo: 'Py' }, version: 1 });
    try {
        await test('evaluación: caída tras registrar progreso, reintentos concurrentes sin duplicar', async () => {
            const PE = require('../modulos/academy/progresoEvaluacion');
            await Promise.all([M.Progreso.init(), M.Intento.init()]);
            const i = (await M.Intento.create({ usuario:'nota-caida', cursoId:curso._id, moduloClave:'m01', version:1, estado:'enviado', expira:new Date(), enviadoEn:new Date(), nota:95, aprobado:true, progresoPendiente:true })).toObject();
            await assert.rejects(PE.aplicar({ ...M, Intento: { updateOne: async () => { throw Error('caída simulada'); } } }, i), /caída simulada/);
            assert.strictEqual((await M.Intento.findById(i._id).lean()).progresoPendiente, true);
            await Promise.all([PE.aplicar(M,i), PE.aplicar(M,i)]);
            const p = await M.Progreso.findOne({ usuario:i.usuario, cursoId:curso._id }).lean();
            assert.strictEqual(p.evaluaciones.m01.intentos, 1);
            assert.strictEqual(p.evaluaciones.m01.mejor, 95);
            assert.strictEqual(p.evaluaciones.m01.aprobado, true);
            assert.strictEqual((await M.Intento.findById(i._id).lean()).progresoPendiente, false);
        });
        await test('evaluación: reconciliar un resultado sin progreso tras caída inicial', async () => {
            const PE = require('../modulos/academy/progresoEvaluacion');
            const i = await M.Intento.create({ usuario:'nota-sin-progreso', cursoId:curso._id, moduloClave:'m01', version:1, estado:'enviado', expira:new Date(), enviadoEn:new Date(), nota:65, aprobado:false, progresoPendiente:true });
            await PE.recuperar(M);
            const p = await M.Progreso.findOne({ usuario:i.usuario, cursoId:curso._id }).lean();
            assert.strictEqual(p.evaluaciones.m01.intentos,1);
            assert.strictEqual(p.evaluaciones.m01.mejor,65);
            assert.strictEqual((await M.Intento.findById(i._id).lean()).progresoPendiente,false);
        });
        await test('entregas: índice impide dos nuevas activas, permite reentrega y conserva históricos', async () => {
            await M.Entrega.init();
            const datos = { usuario:'proyecto-concurrente', cursoId:curso._id, cursoSlug:'py', moduloClave:'m01', url:'https://x.test' };
            const res = await Promise.allSettled([1,2].map(() => M.Entrega.create({...datos, activaUnica:true})));
            assert.strictEqual(res.filter(x=>x.status==='fulfilled').length,1);
            assert.strictEqual(res.find(x=>x.status==='rejected').reason.code,11000);
            const e = res.find(x=>x.status==='fulfilled').value;
            await M.Entrega.updateOne({_id:e._id},{$set:{estado:'rechazada',activaUnica:false}});
            await M.Entrega.create({...datos, activaUnica:true});
            await M.Entrega.create({...datos,usuario:'historico'});
            await M.Entrega.create({...datos,usuario:'historico'});
            assert.strictEqual(await M.Entrega.countDocuments({usuario:'historico'}),2);
        });
        await test('cobro con ref: la misma ref nunca se cobra dos veces (aunque se reintente)', async () => {
            await Usuario.create({ usuario: 'u1', monedas: 1000, saldo: 0 });
            const a = await UC.cobrar(Usuario, 'u1', 650, { ref: 'curso:x' }), b = await UC.cobrar(Usuario, 'u1', 650, { ref: 'curso:x' });
            assert.ok(a); assert.strictEqual(b, null);
            assert.strictEqual((await Usuario.findOne({ usuario: 'u1' }).lean()).monedas, 350);
        });
        await test('mismo curso y misma clave concurrente: solo un débito', async () => {
            await Usuario.create({ usuario: 'race-curso', monedas: 1500, saldo: 0 });
            const rs = await Promise.allSettled(Array.from({length: 8}, () => compras.comprar({usuario: 'race-curso', curso, clave: 'misma-clave'})));
            assert.strictEqual(rs.filter(x => x.status === 'fulfilled' && x.value.estado === 'adquirido').length, 1);
            assert.strictEqual((await Usuario.findOne({usuario:'race-curso'})).monedas, 850);
            assert.strictEqual(await LiveTx.countDocuments({usuario:'race-curso'}), 1);
        });
        await test('cancelar reserva antes del débito impide cobro tardío', async () => {
            await Usuario.create({usuario:'cancelada',monedas:1000,saldo:0});
            const a = await M.Adquisicion.create({usuario:'cancelada',cursoId:curso._id,cursoSlug:'py',estado:'pendiente',uc:650,ref:'curso:cancelada',fecha:new Date(Date.now()-300000)});
            await compras.resolverPendiente(a.toObject());
            assert.strictEqual(await UC.cobrar(Usuario,'cancelada',650,{ref:'curso:cancelada'}),null);
            assert.strictEqual((await Usuario.findOne({usuario:'cancelada'})).monedas,1000);
        });
        await test('recibo mixto sobrevive caída antes de guardar adquisición y permite reembolso exacto', async () => {
            await Usuario.create({usuario:'recibo-mixto',monedas:150,saldo:12});
            const a = await M.Adquisicion.create({usuario:'recibo-mixto',cursoId:curso._id,cursoSlug:'py',estado:'pendiente',uc:650,ref:'curso:recibo-mixto',fecha:new Date(Date.now()-300000)});
            await UC.cobrar(Usuario,'recibo-mixto',650,{ref:a.ref});
            await compras.resolverPendiente(a.toObject());
            const fin = await M.Adquisicion.findById(a._id).lean();
            assert.strictEqual(fin.estado,'activa'); assert.deepStrictEqual(fin.cobro,{deCompradas:150,deGanadas:500});
            await compras.reembolsar({id:a._id,por:'admin'});
            const u = await Usuario.findOne({usuario:'recibo-mixto'}).lean();
            assert.strictEqual(u.monedas,150); assert.strictEqual(Math.round(u.saldo*100)/100,12);
        });
        await test('saldo mixto: primero UpCoins comprados y luego ganados; el reembolso devuelve cada parte a su sitio', async () => {
            await Usuario.create({ usuario: 'u2', monedas: 150, saldo: 12 });   // 150 UC + US$12 (600 UC ganados)
            const r = await compras.comprar({ usuario: 'u2', curso, clave: 'k-u2-123' });
            assert.strictEqual(r.estado, 'adquirido');
            assert.deepStrictEqual({ ...r.adquisicion.cobro }, { deCompradas: 150, deGanadas: 500 });
            const u = await Usuario.findOne({ usuario: 'u2' }).lean(); assert.strictEqual(u.monedas, 0); assert.strictEqual(Math.round(u.saldo * 100) / 100, 2);
            await compras.reembolsar({ id: r.adquisicion._id, por: 'admin', nota: 'test' });
            const u2 = await Usuario.findOne({ usuario: 'u2' }).lean(); assert.strictEqual(u2.monedas, 150); assert.strictEqual(Math.round(u2.saldo * 100) / 100, 12);
        });
        await test('reembolso interrumpido después de acreditar: recuperación sin duplicar saldo', async () => {
            await Usuario.create({ usuario: 'reembolso1', monedas: 1000, saldo: 0 });
            const r = await compras.comprar({ usuario: 'reembolso1', curso, clave: 'k-reembolso1' });
            const a = r.adquisicion;
            await M.Adquisicion.updateOne({ _id: a._id }, { $set: { estado: 'reembolsoPendiente', por: 'admin', nota: 'test' } });
            await Usuario.updateOne({ usuario: 'reembolso1' }, { $inc: { monedas: 650 }, $addToSet: { academyReembolsos: 'reembolso:' + a.ref } });
            await compras.recuperar();
            assert.strictEqual((await Usuario.findOne({ usuario: 'reembolso1' }).lean()).monedas, 1000);
            assert.strictEqual((await M.Adquisicion.findById(a._id).lean()).estado, 'reembolsada');
            assert.strictEqual((await LiveTx.findOne({ ref: a.ref }).lean()).estado, 'revertida');
            assert.strictEqual(await compras.reembolsar({ id: a._id, por: 'admin' }), null);
        });
        await test('caída del proceso DESPUÉS de cobrar y antes de activar → la recuperación entrega el curso (no se pierde el dinero)', async () => {
            await Usuario.create({ usuario: 'u3', monedas: 700 });
            const adq = await M.Adquisicion.create({ usuario: 'u3', cursoId: curso._id, cursoSlug: 'py', estado: 'pendiente', uc: 650, ref: 'curso:caida1', clave: 'k', fecha: new Date(Date.now() - 5 * 60e3) });
            await UC.cobrar(Usuario, 'u3', 650, { ref: 'curso:caida1' });   // el cobro sí ocurrió
            assert.strictEqual(await compras.recuperar(), 1);
            assert.strictEqual((await M.Adquisicion.findById(adq._id).lean()).estado, 'activa');
            assert.strictEqual(await LiveTx.countDocuments({ ref: 'curso:caida1' }), 1);
            assert.strictEqual((await Usuario.findOne({ usuario: 'u3' }).lean()).monedas, 50);
        });
        await test('caída ANTES de cobrar → la recuperación libera la reserva y se puede volver a comprar', async () => {
            await Usuario.create({ usuario: 'u4', monedas: 700 });
            await M.Adquisicion.create({ usuario: 'u4', cursoId: curso._id, cursoSlug: 'py', estado: 'pendiente', uc: 650, ref: 'curso:caida2', clave: 'k', fecha: new Date(Date.now() - 5 * 60e3) });
            await compras.recuperar();
            assert.strictEqual(await M.Adquisicion.countDocuments({ usuario: 'u4' }), 0);
            assert.strictEqual((await compras.comprar({ usuario: 'u4', curso, clave: 'k-u4-12345' })).estado, 'adquirido');
            assert.strictEqual((await Usuario.findOne({ usuario: 'u4' }).lean()).monedas, 50);
        });
        await test('contracargo de un paquete de UpCoins → los cursos pagados con UpCoins comprados quedan suspendidos', async () => {
            const n = await compras.alRevertirCompra({ tipo: 'compra', usuario: 'u4', captureId: 'PP-1' });
            assert.strictEqual(n, 1);
            assert.strictEqual((await M.Adquisicion.findOne({ usuario: 'u4' }).lean()).estado, 'suspendida');
            await assert.rejects(compras.comprar({ usuario: 'u4', curso, clave: 'k-u4-otra-1' }), /suspendido/);
        });
        await test('cuenta en lista negra o suspendida no puede comprar', async () => {
            await Usuario.create({ usuario: 'u5', monedas: 5000, listaNegraAdmin: true });
            await assert.rejects(compras.comprar({ usuario: 'u5', curso, clave: 'k-u5-12345' }), /no puede/);
            assert.strictEqual((await Usuario.findOne({ usuario: 'u5' }).lean()).monedas, 5000);
        });
        await test('retiro pendiente: lo ganado está reservado y no se puede gastar en cursos', async () => {
            await Usuario.create({ usuario: 'u6', monedas: 0, saldo: 20, solicitudPagoPendiente: true });
            await assert.rejects(compras.comprar({ usuario: 'u6', curso, clave: 'k-u6-12345' }), /retiro pendiente/);
        });
    } finally {
        console.log(`\n${ok} bien · ${mal} mal`);
        await mongoose.disconnect(); await m.stop();
        process.exit(mal ? 1 : 0);
    }
})();
